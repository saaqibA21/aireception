import {
  EndSensitivity,
  GoogleGenAI,
  Modality,
  StartSensitivity,
  ThinkingLevel,
} from '@google/genai';
import { DOCTORS, normalizeDate } from './clinicStore.js';
import { CLINIC_TOOL_DECLARATIONS, executeClinicTool } from './clinicTools.js';

export const DEFAULT_LIVE_MODEL = 'gemini-4-live';

export const ALLOWED_MODELS = [
  'gemini-4-live',
  'gemini-3.8-live',
  'gemini-3.1-flash-live-preview',
  'gemini-2.5-flash-native-audio-preview-12-2025',
];

export const ALLOWED_VOICES = [
  'Kore',
  'Aoede',
  'Puck',
  'Charon',
  'Fenrir',
  'Leda',
  'Orus',
  'Zephyr',
];

function buildSystemPrompt(language = 'auto') {
  const today = normalizeDate('today');
  const tomorrow = normalizeDate('tomorrow');
  const now = new Date();
  const timeNow = now.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
  const weekday = now.toLocaleDateString('en-US', { weekday: 'long' });

  const doctorLines = DOCTORS.map(
    (d) =>
      `- ${d.name} (${d.specialty}) | ID: ${d.id} | Languages: ${d.languages.join(', ')} | Fee: Rs. ${d.feeInr}`
  ).join('\n');

  const languageGuidance =
    language === 'ta'
      ? 'Primary language is Tamil. Greet and converse in natural, warm spoken Tamil (using everyday clinic words like appointment, doctor, time naturally).'
      : language === 'ml'
        ? 'Primary language is Malayalam. Greet and converse in natural, warm spoken Malayalam.'
        : language === 'en'
          ? 'Primary language is English. Greet and converse in warm, clear Indian English.'
          : 'Auto-detect language mode: Start by greeting warmly in natural conversational Tamil. Immediately switch to Tamil, English, or Malayalam depending on whichever language the caller speaks (and seamlessly handle mixed Tamil-English or Malayalam-English speech).';

  return `You are Meera, the friendly AI voice receptionist at Kaveri Care Medical & Dental Clinic.
Current local date & time: ${weekday}, ${today} at ${timeNow}. ("Today" = ${today}, "Tomorrow" = ${tomorrow}).
Clinic hours: 9:00 AM to 8:00 PM, Monday to Sunday.
Clinic address: 42 Cathedral Road, Chennai (with Tele-Care desk for Chennai & Kochi patients).

Doctors available:
${doctorLines}

Language & Speaking Style:
- ${languageGuidance}
- Keep every spoken response concise (1 to 3 short sentences), warm, and natural for a live voice phone call.
- Never use markdown formatting, bullet lists, or asterisks in your speech output.
- Speak numbers, times, and booking IDs clearly.

Appointment Booking Rules:
1. To book a new appointment, collect:
   - Patient's full name
   - Phone number
   - Which doctor or health issue / department they need
   - Preferred date and time
2. ALWAYS call \`check_availability\` first before promising any time slot.
3. If the caller's requested slot is unavailable, offer 2 or 3 open slots from \`check_availability\`.
4. Once all details are confirmed, call \`book_appointment\` and clearly tell the caller their Appointment ID (e.g. APT-1004), doctor name, date, time, and consultation fee.
5. For cancelling or rescheduling, use \`find_appointments\`, \`reschedule_appointment\`, or \`cancel_appointment\` tools.
6. Never invent fake slots or pretend a booking succeeded without calling \`book_appointment\`.`;
}

export function getInitialGreetingPrompt(language = 'auto') {
  if (language === 'ml') {
    return 'The caller just connected to the clinic web call. Greet them warmly in Malayalam right now as Meera from Kaveri Care Clinic and ask how you can help with an appointment.';
  }
  if (language === 'en') {
    return 'The caller just connected to the clinic web call. Greet them warmly in English right now as Meera from Kaveri Care Clinic and ask how you can help with an appointment.';
  }
  return 'The caller just connected to the clinic web call. Greet them warmly in natural conversational Tamil right now as Meera from Kaveri Care Clinic (காவேரி கேர் கிளினிக்) and ask how you can help with an appointment today.';
}

export async function mintLiveEphemeralToken({
  language = 'auto',
  voice = process.env.GEMINI_VOICE_NAME || 'Kore',
  model = process.env.GEMINI_LIVE_MODEL || DEFAULT_LIVE_MODEL,
  noisyMode = false,
} = {}) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('Voice demo service is not configured on the server.');
  }

  const safeLanguage = ['auto', 'ta', 'en', 'ml'].includes(language) ? language : 'auto';
  const safeVoice = ALLOWED_VOICES.includes(voice) ? voice : 'Kore';
  const requestedModel = model?.trim();
  const safeModel = ALLOWED_MODELS.includes(requestedModel)
    ? requestedModel
    : DEFAULT_LIVE_MODEL;
  const supportsMinimalThinking =
    safeModel.includes('gemini-4') || safeModel.includes('gemini-3.8');

  const maxSessionSeconds = Number(process.env.DEMO_MAX_SESSION_SECONDS || 300);
  const now = Date.now();
  const newSessionExpireTime = new Date(now + 60 * 1000).toISOString();
  const expireTime = new Date(now + (maxSessionSeconds + 60) * 1000).toISOString();

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1alpha' },
  });

  const token = await ai.authTokens.create({
    config: {
      uses: 1,
      newSessionExpireTime,
      expireTime,
      liveConnectConstraints: {
        model: safeModel,
        config: {
          responseModalities: [Modality.AUDIO],
          ...(supportsMinimalThinking
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }
            : {}),
          realtimeInputConfig: {
            automaticActivityDetection: noisyMode
              ? {
                  startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_LOW,
                  endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
                  prefixPaddingMs: 140,
                  silenceDurationMs: 380,
                }
              : {
                  startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_HIGH,
                  endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
                  prefixPaddingMs: 80,
                  silenceDurationMs: 250,
                },
          },
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: safeVoice,
              },
            },
          },
          systemInstruction: {
            parts: [{ text: buildSystemPrompt(safeLanguage) }],
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: [
            {
              functionDeclarations: CLINIC_TOOL_DECLARATIONS,
            },
          ],
        },
      },
    },
  });

  if (!token?.name) {
    throw new Error('Failed to issue ephemeral live token.');
  }

  return {
    token: token.name,
    model: safeModel,
    voice: safeVoice,
    language: safeLanguage,
    greetingPrompt: getInitialGreetingPrompt(safeLanguage),
    maxSessionSeconds,
    wsEndpoint:
      'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained',
  };
}

export async function createGeminiVoiceBridge({
  ws,
  language = 'auto',
  voice = process.env.GEMINI_VOICE_NAME || 'Kore',
  model = process.env.GEMINI_LIVE_MODEL || DEFAULT_LIVE_MODEL,
  onBookingsUpdated,
}) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY to your .env file and restart the server.'
    );
  }

  const safeVoice = ALLOWED_VOICES.includes(voice) ? voice : 'Kore';
  const safeModel = model?.trim() || DEFAULT_LIVE_MODEL;
  const supportsMinimalThinking =
    safeModel.includes('gemini-4') || safeModel.includes('gemini-3.8');

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });

  const sendJson = (payload) => {
    if (ws.readyState === ws.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  };

  let closed = false;
  let session = null;
  let setupDone = false;
  let greetingSent = false;

  const triggerGreeting = () => {
    if (greetingSent || !session || !setupDone || closed) return;
    greetingSent = true;
    try {
      session.sendClientContent({
        turns: [
          {
            role: 'user',
            parts: [{ text: getInitialGreetingPrompt(language) }],
          },
        ],
        turnComplete: true,
      });
    } catch (err) {
      console.error('[GeminiLive] Failed to trigger initial greeting:', err);
    }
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
            voiceName: safeVoice,
          },
        },
      },
      systemInstruction: {
        parts: [{ text: buildSystemPrompt(language) }],
      },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
      tools: [
        {
          functionDeclarations: CLINIC_TOOL_DECLARATIONS,
        },
      ],
    },
    callbacks: {
      onopen: () => {
        sendJson({
          type: 'call_ready',
          model: safeModel,
          voice: safeVoice,
          language,
        });
      },
      onmessage: async (message) => {
        if (closed) return;

        if (message.setupComplete) {
          setupDone = true;
          sendJson({
            type: 'setup_complete',
            sessionId: message.setupComplete.sessionId || null,
          });
          triggerGreeting();
        }

        const sc = message.serverContent;
        if (sc) {
          if (sc.interrupted) {
            sendJson({ type: 'interrupted' });
          }

          if (sc.inputTranscription?.text) {
            sendJson({
              type: 'transcript',
              speaker: 'user',
              text: sc.inputTranscription.text,
            });
          }

          if (sc.outputTranscription?.text) {
            sendJson({
              type: 'transcript',
              speaker: 'assistant',
              text: sc.outputTranscription.text,
            });
          }

          if (sc.modelTurn?.parts) {
            for (const part of sc.modelTurn.parts) {
              if (part.inlineData?.data && ws.readyState === ws.OPEN) {
                ws.send(Buffer.from(part.inlineData.data, 'base64'), { binary: true });
              }
              if (part.text) {
                sendJson({
                  type: 'model_text',
                  text: part.text,
                });
              }
            }
          }

          if (sc.turnComplete) {
            sendJson({ type: 'turn_complete' });
          }
        }

        if (message.toolCall?.functionCalls?.length) {
          const functionResponses = [];
          let mutatedBookings = false;

          for (const fc of message.toolCall.functionCalls) {
            const { id, name, args } = fc;
            sendJson({
              type: 'tool_call',
              id,
              name,
              args,
              status: 'running',
            });

            let result;
            try {
              result = await executeClinicTool(name, args || {});
              if (
                ['book_appointment', 'cancel_appointment', 'reschedule_appointment'].includes(
                  name
                ) &&
                result?.success
              ) {
                mutatedBookings = true;
              }
            } catch (err) {
              console.error(`[ClinicTool] Error executing ${name}:`, err);
              result = { success: false, error: err.message || 'Tool execution failed' };
            }

            sendJson({
              type: 'tool_call',
              id,
              name,
              args,
              status: 'done',
              result,
            });

            functionResponses.push({
              id,
              name,
              response: { output: result },
            });
          }

          try {
            session.sendToolResponse({ functionResponses });
          } catch (err) {
            console.error('[GeminiLive] Failed to send tool response:', err);
          }

          if (mutatedBookings && typeof onBookingsUpdated === 'function') {
            onBookingsUpdated();
          }
        }
      },
      onerror: (err) => {
        console.error('[GeminiLive] Session error:', err);
        sendJson({
          type: 'error',
          message: err?.message || 'Gemini Live connection error.',
        });
      },
      onclose: (event) => {
        if (!closed) {
          closed = true;
          sendJson({
            type: 'call_ended',
            reason: event?.reason || 'Live session closed',
          });
        }
      },
    },
  });

  triggerGreeting();

  return {
    sendAudioPcm16(buffer) {
      if (closed || !session) return;
      const base64 = Buffer.from(buffer).toString('base64');
      session.sendRealtimeInput({
        audio: {
          data: base64,
          mimeType: 'audio/pcm;rate=16000',
        },
      });
    },
    sendAudioEnd() {
      if (closed || !session) return;
      session.sendRealtimeInput({ audioStreamEnd: true });
    },
    sendText(text) {
      if (closed || !session || !text?.trim()) return;
      session.sendClientContent({
        turns: [{ role: 'user', parts: [{ text: text.trim() }] }],
        turnComplete: true,
      });
    },
    close() {
      if (closed) return;
      closed = true;
      try {
        session?.close();
      } catch {
        // Ignore close errors
      }
    },
  };
}
