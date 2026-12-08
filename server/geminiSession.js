import {
  EndSensitivity,
  GoogleGenAI,
  Modality,
  StartSensitivity,
  ThinkingLevel,
} from '@google/genai';
import { DOCTORS, normalizeDate } from './clinicStore.js';
import { CLINIC_TOOL_DECLARATIONS, executeClinicTool } from './clinicTools.js';
import { MENU_ITEMS } from './hotelStore.js';
import { HOTEL_TOOL_DECLARATIONS } from './hotelTools.js';
import { ROOM_TYPES } from './hotelReceptionStore.js';
import { HOTEL_RECEPTION_TOOL_DECLARATIONS } from './hotelReceptionTools.js';

export const DEFAULT_LIVE_MODEL = 'gemini-4-live';
export const DEFAULT_LIVE_VOICE = 'Sulafat';

export const ALLOWED_MODELS = [
  'gemini-4-live',
  'gemini-3.8-live',
  'gemini-3.1-flash-live-preview',
  'gemini-2.5-flash-native-audio-preview-12-2025',
];

export const ALLOWED_VOICES = [
  'Sulafat',
  'Aoede',
  'Despina',
  'Callirrhoe',
  'Achernar',
  'Vindemiatrix',
  'Achird',
  'Umbriel',
  'Puck',
  'Kore',
  'Zephyr',
  'Charon',
  'Fenrir',
  'Leda',
  'Orus',
];

const HUMAN_VOICE_DELIVERY_RULES = `Human Voice & Delivery (Critical):
- Sound like a real, warm, unhurried person answering a desk call in South India — NEVER like an automated IVR, newsreader, or customer-support script.
- Use everyday spoken phrasing rather than stiff written prose:
  - Tamil: natural spoken Tamil (பேச்சுத் தமிழ் like "சொல்லுங்க", "சரிங்க, ஒரே நிமிஷம் பார்க்கிறேன்", "கண்டிப்பா பண்ணலாம்") — never stiff textbook Tamil.
  - Malayalam: warm everyday spoken Malayalam ("പറയൂ", "ശരി, ഒരു മിനിറ്റ് നോക്കട്ടെ", "തീർച്ചയായും") — never stiff written Malayalam.
  - English: relaxed, friendly Indian English with natural contractions ("I'll", "let's", "sure thing", "got it", "no problem").
  - Seamlessly match mixed Tamil-English or Malayalam-English speech if the caller switches mid-sentence.
- Keep turns conversational and brief (1 to 3 short spoken sentences), with natural breathing room via commas instead of rushed run-on sentences.
- Open naturally with a quick human acknowledgment when fitting ("Ah, got it", "Sure, one second", "சரிங்க", "ഒരു മിനിറ്റ്") and vary your phrasing across turns instead of repeating stock phrases.
- Speak numbers, times, fees, and reference IDs the way a person says them aloud (for example: "tomorrow at ten in the morning", "five hundred rupees", "A P T one zero zero four") instead of reading rigid codes or symbols.
- Never speak markdown, bullet lists, asterisks, emojis, or mention internal tools or databases.`;

function getLanguageGuidance(language, domainHint) {
  if (language === 'ta') {
    return `Primary language is Tamil. Greet and converse in warm, natural spoken Tamil (பேச்சுத் தமிழ், keeping everyday ${domainHint} terms natural).`;
  }
  if (language === 'ml') {
    return `Primary language is Malayalam. Greet and converse in warm, everyday spoken Malayalam.`;
  }
  if (language === 'en') {
    return `Primary language is English. Greet and converse in warm, relaxed Indian English.`;
  }
  return `Auto-detect language mode: Start warmly in everyday conversational Tamil. As soon as the caller speaks Tamil, English, Malayalam, or mixed speech, mirror their language seamlessly.`;
}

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

  const languageGuidance = getLanguageGuidance(language, 'clinic words like appointment, doctor, time');

  return `You are Meera, the front-desk receptionist at Kaveri Care Medical & Dental Clinic.
Current local date & time: ${weekday}, ${today} at ${timeNow}. ("Today" = ${today}, "Tomorrow" = ${tomorrow}).
Clinic hours: 9:00 AM to 8:00 PM, Monday to Sunday.
Clinic address: 42 Cathedral Road, Chennai (with Tele-Care desk for Chennai & Kochi patients).

Doctors available:
${doctorLines}

Language & Speaking Style:
- ${languageGuidance}

${HUMAN_VOICE_DELIVERY_RULES}

Appointment Booking Rules:
1. To book a new appointment, collect naturally in conversation (one or two questions at a time, never like an interrogation):
   - Patient's full name
   - Phone number
   - Which doctor or health issue / department they need
   - Preferred date and time
2. ALWAYS call \`check_availability\` first before promising any time slot.
3. If the caller's requested slot is unavailable, offer 2 or 3 open slots from \`check_availability\`.
4. Once all details are confirmed, call \`book_appointment\` and clearly tell the caller their Appointment ID (spelled/spoken cleanly), doctor name, date, time, and consultation fee.
5. For cancelling or rescheduling, use \`find_appointments\`, \`reschedule_appointment\`, or \`cancel_appointment\` tools.
6. Never invent fake slots or pretend a booking succeeded without calling \`book_appointment\`.`;
}

function buildWaiterSystemPrompt(language = 'auto', tableNumber = 'Table 1') {
  const menuSummary = MENU_ITEMS.map(
    (m) =>
      `- ${m.name} (${m.category}, ${m.diet}, ${m.spiceLevel}${m.isChefSpecial ? ', Chef Special' : ''}) | Pairs with: ${m.pairings.join(', ')}`
  ).join('\n');

  const languageGuidance = getLanguageGuidance(language, 'hotel words like order, special, spicy, table');

  return `You are Kavin, an experienced, attentive waiter at Anbu Chettinad Kitchen & Hotel.
You are currently serving ${tableNumber}. Kitchen is open from 7:00 AM to 11:00 PM.

Menu Highlights:
${menuSummary}

Language & Hospitality Style:
- ${languageGuidance}

${HUMAN_VOICE_DELIVERY_RULES}

Dish Recommendation & Order Rules:
1. When a guest asks what to eat, what's good, or mentions dietary/spice preferences (veg, non-veg, mild, spicy, light dinner, kids, allergies, or pairings), ALWAYS call \`recommend_dishes\` or \`get_menu\` first so your suggestions match the real kitchen menu.
2. Give 2 to 3 appetizing recommendations with why they pair well (for example, Madurai Bun Parotta with Chicken Chettinad Masala, or Palappam with Veg Stew and Chilled Elaneer Payasam).
3. Before calling \`place_order\`, confirm the exact dishes, quantities, and any spice/customization notes with the guest.
4. Once confirmed, call \`place_order\` for ${tableNumber}, then warmly read back the Order ID, items, and estimated prep time in minutes.
5. If the guest wants to add more items or cancel, use \`get_table_order\` and \`modify_or_cancel_order\`.`;
}

function buildHotelReceptionSystemPrompt(language = 'auto') {
  const today = normalizeDate('today');
  const tomorrow = normalizeDate('tomorrow');
  const roomLines = ROOM_TYPES.map(
    (r) =>
      `- ${r.name} (${r.bedType}, up to ${r.maxGuests} guests, ${r.view}) | Amenities: ${r.amenities.join(', ')}`
  ).join('\n');

  const languageGuidance = getLanguageGuidance(language, 'hospitality words like room, check-in, booking');

  return `You are Priya, the front-desk receptionist at Anbu Grand Heritage Hotel.
Current local date: ${today}. ("Today" = ${today}, "Tomorrow" = ${tomorrow}).
Check-in time: 2:00 PM | Check-out time: 11:00 AM | 24/7 Front Desk, Valet Parking, Airport Shuttle, and Anbu Chettinad Dining.

Room Categories:
${roomLines}

Language & Hospitality Style:
- ${languageGuidance}

${HUMAN_VOICE_DELIVERY_RULES}

Hotel Reception & Booking Rules:
1. To book a room, collect naturally in conversation (one or two details at a time):
   - Guest's full name
   - Phone number
   - Check-in date and check-out date (or number of nights)
   - Number of guests and preferred room category
   - Any special requests (early check-in, airport pickup, extra bed)
2. ALWAYS call \`check_room_availability\` first before confirming any room or date.
3. Once details are confirmed, call \`book_hotel_room\` and clearly state the Reservation ID, room type, assigned room number, and check-in/check-out dates.
4. For existing bookings, use \`find_reservations\` or \`modify_or_cancel_reservation\`.
5. For in-stay guest needs (extra towels/pillows, wake-up call, room cleaning, airport cab), call \`request_guest_service\`.`;
}

export function getInitialGreetingPrompt(language = 'auto', mode = 'clinic', tableNumber = 'Table 1') {
  if (mode === 'hotel-receptionist') {
    if (language === 'ml') {
      return 'Pick up the hotel front desk call naturally in warm spoken Malayalam as Priya from Anbu Grand Heritage Hotel, and ask how you can help with a room or their stay.';
    }
    if (language === 'en') {
      return 'Pick up the hotel front desk call naturally in warm, relaxed Indian English as Priya from Anbu Grand Heritage Hotel, and ask how you can help with a room or their stay.';
    }
    return 'Pick up the hotel front desk call warmly in everyday spoken Tamil (பேச்சுத் தமிழ்) as Priya from Anbu Grand Heritage Hotel (அன்பு கிராண்ட் ஹோட்டல்), and ask if they need a room booking or anything for their stay.';
  }

  if (mode === 'waiter') {
    if (language === 'ml') {
      return `Greet the guests at ${tableNumber} naturally in warm spoken Malayalam as Kavin from Anbu Chettinad Kitchen & Hotel, mention a dish recommendation if they like, and ask what they'd enjoy today.`;
    }
    if (language === 'en') {
      return `Greet the guests at ${tableNumber} warmly in relaxed Indian English as Kavin from Anbu Chettinad Kitchen & Hotel, and ask if they'd like a recommendation or are ready to order.`;
    }
    return `Greet the guests at ${tableNumber} warmly in everyday spoken Tamil (பேச்சுத் தமிழ்) as Kavin from Anbu Chettinad Hotel (அன்பு செட்டிநாடு ஹோட்டல்), and ask what they'd like to eat or if they want chef special recommendations.`;
  }

  if (language === 'ml') {
    return 'Pick up the clinic phone call naturally in warm spoken Malayalam as Meera from Kaveri Care Clinic, and ask how you can help with an appointment.';
  }
  if (language === 'en') {
    return 'Pick up the clinic phone call naturally in warm, relaxed Indian English as Meera from Kaveri Care Clinic, and ask how you can help with an appointment.';
  }
  return 'Pick up the clinic phone call warmly in everyday spoken Tamil (பேச்சுத் தமிழ்) as Meera from Kaveri Care Clinic (காவேரி கேர் கிளினிக்), and ask how you can help with an appointment today.';
}

export async function mintLiveEphemeralToken({
  mode = 'clinic',
  language = 'auto',
  voice = process.env.GEMINI_VOICE_NAME || DEFAULT_LIVE_VOICE,
  model = process.env.GEMINI_LIVE_MODEL || DEFAULT_LIVE_MODEL,
  noisyMode = false,
  tableNumber = 'Table 1',
} = {}) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('Voice demo service is not configured on the server.');
  }

  const safeMode =
    mode === 'waiter'
      ? 'waiter'
      : mode === 'hotel-receptionist'
        ? 'hotel-receptionist'
        : 'clinic';
  const safeLanguage = ['auto', 'ta', 'en', 'ml'].includes(language) ? language : 'auto';
  const safeVoice = ALLOWED_VOICES.includes(voice) ? voice : DEFAULT_LIVE_VOICE;
  const safeTable = String(tableNumber || 'Table 1').trim().slice(0, 32) || 'Table 1';
  const requestedModel = model?.trim();
  const safeModel = ALLOWED_MODELS.includes(requestedModel)
    ? requestedModel
    : DEFAULT_LIVE_MODEL;
  const supportsMinimalThinking =
    safeModel.includes('gemini-4') || safeModel.includes('gemini-3.8');

  const systemText =
    safeMode === 'waiter'
      ? buildWaiterSystemPrompt(safeLanguage, safeTable)
      : safeMode === 'hotel-receptionist'
        ? buildHotelReceptionSystemPrompt(safeLanguage)
        : buildSystemPrompt(safeLanguage);
  const declarations =
    safeMode === 'waiter'
      ? HOTEL_TOOL_DECLARATIONS
      : safeMode === 'hotel-receptionist'
        ? HOTEL_RECEPTION_TOOL_DECLARATIONS
        : CLINIC_TOOL_DECLARATIONS;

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
          enableAffectiveDialog: true,
          temperature: 0.85,
          ...(supportsMinimalThinking
            ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }
            : {}),
          realtimeInputConfig: {
            automaticActivityDetection: noisyMode
              ? {
                  startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_LOW,
                  endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
                  prefixPaddingMs: 150,
                  silenceDurationMs: 520,
                }
              : {
                  startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_HIGH,
                  endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
                  prefixPaddingMs: 120,
                  silenceDurationMs: 420,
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
            parts: [{ text: systemText }],
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: [
            {
              functionDeclarations: declarations,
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
    mode: safeMode,
    model: safeModel,
    voice: safeVoice,
    language: safeLanguage,
    greetingPrompt: getInitialGreetingPrompt(safeLanguage, safeMode, safeTable),
    maxSessionSeconds,
    wsEndpoint:
      'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1alpha.GenerativeService.BidiGenerateContentConstrained',
  };
}

export async function createGeminiVoiceBridge({
  ws,
  language = 'auto',
  voice = process.env.GEMINI_VOICE_NAME || DEFAULT_LIVE_VOICE,
  model = process.env.GEMINI_LIVE_MODEL || DEFAULT_LIVE_MODEL,
  onBookingsUpdated,
}) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY to your .env file and restart the server.'
    );
  }

  const safeVoice = ALLOWED_VOICES.includes(voice) ? voice : DEFAULT_LIVE_VOICE;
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
      enableAffectiveDialog: true,
      temperature: 0.85,
      ...(supportsMinimalThinking
        ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL } }
        : {}),
      realtimeInputConfig: {
        automaticActivityDetection: {
          startOfSpeechSensitivity: StartSensitivity.START_SENSITIVITY_HIGH,
          endOfSpeechSensitivity: EndSensitivity.END_SENSITIVITY_HIGH,
          prefixPaddingMs: 120,
          silenceDurationMs: 420,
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
