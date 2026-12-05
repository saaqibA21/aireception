import { spawn } from 'node:child_process';
import {
  EndSensitivity,
  GoogleGenAI,
  Modality,
  StartSensitivity,
  ThinkingLevel,
  Type,
} from '@google/genai';

const TOOL_DECLARATIONS = [
  {
    name: 'list_doctors',
    description:
      'List all doctors at Kaveri Care Medical & Dental Clinic with specialties and spoken languages.',
    parameters: { type: Type.OBJECT, properties: {} },
  },
  {
    name: 'check_availability',
    description:
      'Check available appointment time slots for a doctor or specialty on a given date.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        doctorQuery: { type: Type.STRING, description: 'Doctor name, ID, or specialty.' },
        date: { type: Type.STRING, description: 'YYYY-MM-DD, "today", or "tomorrow".' },
      },
    },
  },
  {
    name: 'book_appointment',
    description: 'Book a confirmed clinic appointment after checking open slots.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        patientName: { type: Type.STRING },
        phone: { type: Type.STRING },
        doctorQuery: { type: Type.STRING },
        date: { type: Type.STRING },
        time: { type: Type.STRING },
        reason: { type: Type.STRING },
        language: { type: Type.STRING },
      },
      required: ['patientName', 'phone', 'doctorQuery', 'date', 'time'],
    },
  },
  {
    name: 'find_appointments',
    description: 'Look up appointments by phone number, appointment ID, or patient name.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        phone: { type: Type.STRING },
        appointmentId: { type: Type.STRING },
        patientName: { type: Type.STRING },
      },
    },
  },
  {
    name: 'reschedule_appointment',
    description: 'Reschedule an existing confirmed appointment.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        appointmentId: { type: Type.STRING },
        newDate: { type: Type.STRING },
        newTime: { type: Type.STRING },
      },
      required: ['appointmentId', 'newTime'],
    },
  },
  {
    name: 'cancel_appointment',
    description: 'Cancel an existing appointment by appointment ID or phone.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        appointmentId: { type: Type.STRING },
        phone: { type: Type.STRING },
      },
    },
  },
];

function buildPrompt(language = 'auto') {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const tomorrow = new Date(now.getTime() + 86400000).toISOString().slice(0, 10);
  const langRule =
    language === 'ta'
      ? 'Speak in natural, warm conversational Tamil.'
      : language === 'ml'
        ? 'Speak in natural, warm conversational Malayalam.'
        : language === 'en'
          ? 'Speak in warm Indian English.'
          : 'Greet first in natural conversational Tamil, then seamlessly switch between Tamil, English, and Malayalam depending on the speaker.';

  return `You are Meera, the AI voice receptionist from Kaveri Care Medical & Dental Clinic, joining a Google Meet call.
Today is ${today} and tomorrow is ${tomorrow}. Clinic hours: 9:00 AM to 8:00 PM.
${langRule}
Keep responses concise (1 to 3 short sentences) and natural for a live voice call.
Always call check_availability before promising a slot, and call book_appointment once patient name, phone number, doctor/specialty, date, and time are confirmed.`;
}

function getGreeting(language = 'auto') {
  if (language === 'ml') {
    return 'You just joined the Google Meet call. Greet everyone warmly in Malayalam as Meera AI Receptionist and ask how you can help.';
  }
  if (language === 'en') {
    return 'You just joined the Google Meet call. Greet everyone warmly in English as Meera AI Receptionist and ask how you can help.';
  }
  return 'You just joined the Google Meet call. Greet everyone warmly in natural conversational Tamil right now as Meera from Kaveri Care Clinic and ask how you can help with appointments today.';
}

async function callClinicTool({ toolApiUrl, workerSecret, name, args }) {
  if (!toolApiUrl) {
    return { success: false, error: 'PUBLIC_APP_URL is not configured on the worker.' };
  }
  const res = await fetch(toolApiUrl, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(workerSecret ? { 'x-worker-secret': workerSecret } : {}),
    },
    body: JSON.stringify({ name, args }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) {
    return { success: false, error: data.error || `Tool request failed (${res.status})` };
  }
  return data.result;
}

export async function startMeetGeminiBridge({
  language = 'auto',
  voice = process.env.GEMINI_VOICE_NAME || 'Kore',
  model = process.env.GEMINI_LIVE_MODEL || 'gemini-4-live',
  toolApiUrl,
  workerSecret,
  onTranscript,
  onError,
}) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is missing in Meet worker.');
  }

  const safeModel = model?.trim() || 'gemini-4-live';
  const supportsMinimalThinking =
    safeModel.includes('gemini-4') || safeModel.includes('gemini-3.8');

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });

  let closed = false;
  let session = null;
  let setupDone = false;
  let greeted = false;
  let parecProc = null;
  let pacatProc = null;

  const spawnPacat = () => {
    if (closed || process.platform !== 'linux') return;
    try {
      pacatProc?.kill('SIGKILL');
    } catch {
      // Ignore
    }
    pacatProc = spawn(
      'pacat',
      [
        '--playback',
        '--device=bot_in',
        '--format=s16le',
        '--rate=24000',
        '--channels=1',
        '--latency-msec=30',
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] }
    );
    pacatProc.on('error', (err) => console.error('[MeetWorker pacat]', err.message));
  };

  const startParec = () => {
    if (closed || process.platform !== 'linux') return;
    parecProc = spawn(
      'parec',
      [
        '--device=meet_out.monitor',
        '--format=s16le',
        '--rate=16000',
        '--channels=1',
        '--latency-msec=30',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );

    let pending = Buffer.alloc(0);
    const CHUNK_BYTES = 960; // 30ms at 16kHz mono 16-bit PCM

    parecProc.stdout.on('data', (chunk) => {
      if (closed || !session) return;
      pending = Buffer.concat([pending, chunk]);
      while (pending.length >= CHUNK_BYTES) {
        const frame = pending.subarray(0, CHUNK_BYTES);
        pending = pending.subarray(CHUNK_BYTES);
        session.sendRealtimeInput({
          audio: {
            data: frame.toString('base64'),
            mimeType: 'audio/pcm;rate=16000',
          },
        });
      }
    });

    parecProc.on('error', (err) => console.error('[MeetWorker parec]', err.message));
  };

  const triggerGreeting = () => {
    if (greeted || !session || !setupDone || closed) return;
    greeted = true;
    session.sendClientContent({
      turns: [{ role: 'user', parts: [{ text: getGreeting(language) }] }],
      turnComplete: true,
    });
  };

  session = await ai.live.connect({
    model: safeModel,
    config: {
      responseModalities: [Modality.AUDIO],
      ...(supportsMinimalThinking
        ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }
        : {}),
      realtimeInputConfig: {
        automaticActivityDetection: {
          startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_HIGH,
          endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
          prefixPaddingMs: 80,
          silenceDurationMs: 250,
        },
      },
      speechConfig: {
        voiceConfig: {
          prebuiltVoiceConfig: {
            voiceName: voice,
          },
        },
      },
      systemInstruction: {
        parts: [{ text: buildPrompt(language) }],
      },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      tools: [{ functionDeclarations: TOOL_DECLARATIONS }],
    },
    callbacks: {
      onmessage: async (msg) => {
        if (closed) return;

        if (msg.setupComplete) {
          setupDone = true;
          spawnPacat();
          startParec();
          triggerGreeting();
        }

        const sc = msg.serverContent;
        if (sc) {
          if (sc.interrupted) {
            spawnPacat(); // flush PulseAudio playback queue immediately
          }

          if (sc.outputTranscription?.text) {
            onTranscript?.('assistant', sc.outputTranscription.text);
          }

          if (sc.inputTranscription?.text) {
            onTranscript?.('user', sc.inputTranscription.text);
          }

          if (sc.modelTurn?.parts) {
            for (const part of sc.modelTurn.parts) {
              if (part.inlineData?.data && pacatProc?.stdin?.writable) {
                pacatProc.stdin.write(Buffer.from(part.inlineData.data, 'base64'));
              }
            }
          }
        }

        if (msg.toolCall?.functionCalls?.length) {
          const functionResponses = [];
          for (const fc of msg.toolCall.functionCalls) {
            let result;
            try {
              result = await callClinicTool({
                toolApiUrl,
                workerSecret,
                name: fc.name,
                args: fc.args || {},
              });
            } catch (err) {
              result = { success: false, error: err?.message || 'Tool execution failed' };
            }
            functionResponses.push({
              id: fc.id,
              name: fc.name,
              response: { output: result },
            });
          }
          session?.sendToolResponse({ functionResponses });
        }
      },
      onerror: (err) => {
        console.error('[MeetWorker Gemini]', err);
        onError?.(err?.message || 'Gemini Live error');
      },
    },
  });

  triggerGreeting();

  return {
    close() {
      if (closed) return;
      closed = true;
      try {
        parecProc?.kill('SIGKILL');
      } catch {
        // Ignore
      }
      try {
        pacatProc?.kill('SIGKILL');
      } catch {
        // Ignore
      }
      try {
        session?.close();
      } catch {
        // Ignore
      }
    },
  };
}
