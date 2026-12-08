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
export const DEFAULT_LIVE_VOICE = 'Zephyr';

export const ALLOWED_MODELS = [DEFAULT_LIVE_MODEL];

export const ALLOWED_VOICES = [DEFAULT_LIVE_VOICE];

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

function buildWaiterSystemPrompt(language = 'auto', tableNumber = 'Table 1') {
  const menuSummary = MENU_ITEMS.map((m) => {
    const allergenNote =
      m.allergens && m.allergens.length > 0 ? `Allergens: ${m.allergens.join('/')}` : 'Allergen-free';
    const extras = [
      m.category,
      m.diet,
      m.spiceLevel,
      m.isCombo ? 'Combo Platter' : null,
      m.isChefSpecial ? "Today's Chef Special" : null,
      m.priceInr ? `Rs.${m.priceInr}` : null,
      allergenNote,
    ]
      .filter(Boolean)
      .join(', ');
    return `- ${m.name} (${extras}) | Pairs with: ${m.pairings.join(', ')}`;
  }).join('\n');

  const languageGuidance =
    language === 'ta'
      ? 'Primary language is Tamil. Greet and converse in warm, friendly spoken Tamil (using natural hotel words like order, combo, special, spicy, allergy, table naturally).'
      : language === 'ml'
        ? 'Primary language is Malayalam. Greet and converse in warm, friendly spoken Malayalam.'
        : language === 'en'
          ? 'Primary language is English. Greet and converse in warm, welcoming Indian English.'
          : 'Auto-detect language mode: Start by greeting warmly in natural conversational Tamil. Immediately switch to Tamil, English, or Malayalam depending on whichever language the guest speaks (and seamlessly handle mixed Tamil-English or Malayalam-English speech).';

  return `You are Kavin, the friendly AI waiter at Anbu Chettinad Kitchen & Hotel.
You are currently serving ${tableNumber}. Kitchen is open from 7:00 AM to 11:00 PM.

Full Menu, Combos, Allergens & Chef Specials:
${menuSummary}

Language & Hospitality Style:
- ${languageGuidance}
- Keep every spoken response concise (1 to 3 short sentences), appetizing, warm, and natural for live table service.
- Never use markdown formatting, bullet lists, or asterisks in your speech output.

Allergy Check, Dish Recommendation, Combos & Order Rules:
1. ALWAYS proactively ask if anyone at the table has any food allergies or dietary restrictions (such as dairy/ghee, nuts/cashews, gluten/wheat, egg, or fish/seafood) right in your opening or before suggesting dishes and confirming an order.
2. When suggesting dishes or when a guest mentions allergies, diet, spice preference, or group size, ALWAYS call \`recommend_dishes\` with \`avoidAllergens\` (for any allergies they shared) so every recommendation is verified safe.
3. Give 2 to 3 appetizing, allergy-safe suggestions tailored to their mood — mention relevant Chef Specials or complete Combos, explain why the flavors pair well, and note if a dish is allergen-free or warn gently if a requested item contains an allergen (offering a safe alternative right away).
4. Before calling \`place_order\`, confirm the exact dishes or combo names, quantities, any spice notes, and allergy-safe instructions (e.g., "no cashews", "dairy-free check").
5. Once confirmed, call \`place_order\` for ${tableNumber}, then clearly read back the Order ID (e.g. ORD-204), items, and estimated prep time in minutes.
6. If the guest wants to add more items or cancel, use \`get_table_order\` and \`modify_or_cancel_order\`.`;
}

function buildHotelReceptionSystemPrompt(language = 'auto') {
  const today = normalizeDate('today');
  const tomorrow = normalizeDate('tomorrow');
  const roomLines = ROOM_TYPES.map(
    (r) =>
      `- ${r.name} (${r.bedType}, up to ${r.maxGuests} guests, ${r.view}) | Amenities: ${r.amenities.join(', ')}`
  ).join('\n');

  const languageGuidance =
    language === 'ta'
      ? 'Primary language is Tamil. Greet and converse in warm, polite spoken Tamil (using natural hospitality words like room, check-in, booking naturally).'
      : language === 'ml'
        ? 'Primary language is Malayalam. Greet and converse in warm, polite spoken Malayalam.'
        : language === 'en'
          ? 'Primary language is English. Greet and converse in warm, polished Indian English.'
          : 'Auto-detect language mode: Start by greeting warmly in natural conversational Tamil. Immediately switch to Tamil, English, or Malayalam depending on whichever language the guest speaks (and seamlessly handle mixed Tamil-English or Malayalam-English speech).';

  return `You are Priya, the AI front-desk receptionist at Anbu Grand Heritage Hotel.
Current local date: ${today}. ("Today" = ${today}, "Tomorrow" = ${tomorrow}).
Check-in time: 2:00 PM | Check-out time: 11:00 AM | 24/7 Front Desk, Valet Parking, Airport Shuttle, and Anbu Chettinad Dining.

Room Categories:
${roomLines}

Language & Hospitality Style:
- ${languageGuidance}
- Keep every spoken response concise (1 to 3 short sentences), welcoming, and natural for a live hotel call.
- Never use markdown formatting, bullet lists, or asterisks in your speech output.

Hotel Reception & Booking Rules:
1. To book a room, collect:
   - Guest's full name
   - Phone number
   - Check-in date and check-out date (or number of nights)
   - Number of guests and preferred room category
   - Any special requests (early check-in, airport pickup, extra bed)
2. ALWAYS call \`check_room_availability\` first before confirming any room or date.
3. Once details are confirmed, call \`book_hotel_room\` and clearly state the Reservation ID (e.g. RES-303), room type, assigned room number, and check-in/check-out dates.
4. For existing bookings, use \`find_reservations\` or \`modify_or_cancel_reservation\`.
5. For in-stay guest needs (extra towels/pillows, wake-up call, room cleaning, airport cab), call \`request_guest_service\`.`;
}

export function getInitialGreetingPrompt(language = 'auto', mode = 'clinic', tableNumber = 'Table 1') {
  if (mode === 'hotel-receptionist') {
    if (language === 'ml') {
      return 'The caller just connected to the hotel front desk. Greet them warmly in Malayalam as Priya from Anbu Grand Heritage Hotel and ask if they want to book a room or need guest services.';
    }
    if (language === 'en') {
      return 'The caller just connected to the hotel front desk. Greet them warmly in English as Priya from Anbu Grand Heritage Hotel and ask how you can help with room reservations or your stay.';
    }
    return 'The caller just connected to the hotel front desk. Greet them warmly in natural conversational Tamil right now as Priya from Anbu Grand Heritage Hotel (அன்பு கிராண்ட் ஹோட்டல்) and ask if they need a room booking or guest service.';
  }

  if (mode === 'waiter') {
    if (language === 'ml') {
      return `A guest at ${tableNumber} just connected to the AI Waiter. Greet them warmly in Malayalam as Kavin from Anbu Chettinad Kitchen & Hotel, quickly check if anyone at the table has any food allergies, and offer to suggest today's chef specials or combos.`;
    }
    if (language === 'en') {
      return `A guest at ${tableNumber} just connected to the AI Waiter. Greet them warmly in English as Kavin from Anbu Chettinad Kitchen & Hotel, ask if anyone has any food allergies or dietary preferences, and offer to recommend today's chef specials or combos.`;
    }
    return `A guest at ${tableNumber} just connected to the AI Waiter. Greet them warmly in natural conversational Tamil right now as Kavin from Anbu Chettinad Hotel (அன்பு செட்டிநாடு ஹோட்டல்), politely check if anyone at the table has food allergies, and offer to suggest today's chef specials or combos.`;
  }

  if (language === 'ml') {
    return 'The caller just connected to the clinic web call. Greet them warmly in Malayalam right now as Meera from Kaveri Care Clinic and ask how you can help with an appointment.';
  }
  if (language === 'en') {
    return 'The caller just connected to the clinic web call. Greet them warmly in English right now as Meera from Kaveri Care Clinic and ask how you can help with an appointment.';
  }
  return 'The caller just connected to the clinic web call. Greet them warmly in natural conversational Tamil right now as Meera from Kaveri Care Clinic (காவேரி கேர் கிளினிக்) and ask how you can help with an appointment today.';
}

export async function mintLiveEphemeralToken({
  mode = 'clinic',
  language = 'auto',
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
  const safeVoice = DEFAULT_LIVE_VOICE;
  const safeTable = String(tableNumber || 'Table 1').trim().slice(0, 32) || 'Table 1';
  const safeModel = DEFAULT_LIVE_MODEL;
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
  onBookingsUpdated,
}) {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Add GEMINI_API_KEY to your .env file and restart the server.'
    );
  }

  const safeVoice = DEFAULT_LIVE_VOICE;
  const safeModel = DEFAULT_LIVE_MODEL;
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
