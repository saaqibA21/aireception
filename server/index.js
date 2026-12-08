import http from 'node:http';
import { WebSocketServer } from 'ws';
import { createApp } from './app.js';
import { createGeminiVoiceBridge, DEFAULT_LIVE_VOICE } from './geminiSession.js';

const PORT = Number(process.env.PORT || 3000);
const app = createApp();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function broadcastBookingsUpdate() {
  const payload = JSON.stringify({ type: 'bookings_updated' });
  for (const client of wss.clients) {
    if (client.readyState === client.OPEN) {
      client.send(payload);
    }
  }
}

wss.on('connection', (ws) => {
  let bridge = null;

  ws.on('message', async (data, isBinary) => {
    if (isBinary) {
      bridge?.sendAudioPcm16(data);
      return;
    }

    let msg;
    try {
      msg = JSON.parse(data.toString('utf8'));
    } catch {
      return;
    }

    if (msg.type === 'start_call') {
      bridge?.close();
      bridge = null;
      try {
        bridge = await createGeminiVoiceBridge({
          ws,
          language: msg.language || 'auto',
          voice: msg.voice || process.env.GEMINI_VOICE_NAME || DEFAULT_LIVE_VOICE,
          model: msg.model || process.env.GEMINI_LIVE_MODEL,
          onBookingsUpdated: broadcastBookingsUpdate,
        });
      } catch (err) {
        ws.send(
          JSON.stringify({
            type: 'error',
            code: process.env.GEMINI_API_KEY?.trim() ? 'CONNECT_FAILED' : 'MISSING_API_KEY',
            message: err.message || 'Failed to start Gemini Live voice session.',
          })
        );
      }
      return;
    }

    if (msg.type === 'audio_chunk' && msg.data) {
      bridge?.sendAudioPcm16(Buffer.from(msg.data, 'base64'));
      return;
    }

    if (msg.type === 'audio_end') {
      bridge?.sendAudioEnd();
      return;
    }

    if (msg.type === 'text_input' && msg.text) {
      bridge?.sendText(msg.text);
      return;
    }

    if (msg.type === 'end_call') {
      bridge?.close();
      bridge = null;
      ws.send(JSON.stringify({ type: 'call_ended', reason: 'Ended by caller' }));
    }
  });

  ws.on('close', () => {
    bridge?.close();
    bridge = null;
  });
});

server.listen(PORT, () => {
  console.log(`KuralDesk AI Voice Receptionist listening at http://localhost:${PORT}`);
  if (!process.env.GEMINI_API_KEY?.trim()) {
    console.warn(
      '[Warning] GEMINI_API_KEY is not set. Copy .env.example to .env and add your Gemini API key to enable live voice calls.'
    );
  }
});
