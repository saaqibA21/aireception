import 'dotenv/config';
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import express from 'express';
import { getBot, launchMeetBot, listBots } from './meetBot.js';

const execFileAsync = promisify(execFile);

const PORT = Number(process.env.PORT || 10000);
const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));

function requireWorkerAuth(req, res, next) {
  const secret = process.env.MEET_WORKER_SECRET?.trim();
  if (!secret) return next();

  const provided = String(req.headers['x-worker-secret'] || '');
  const a = Buffer.from(provided);
  const b = Buffer.from(secret);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return res.status(401).json({ success: false, error: 'Unauthorized worker request.' });
  }
  return next();
}

app.get('/', (_req, res) => {
  res.json({
    ok: true,
    service: 'kuraldesk-meet-worker',
    message: 'KuralDesk Google Meet Worker is running. Use the Vercel website to dispatch bots.',
    health: '/health',
  });
});

app.get('/health', async (_req, res) => {
  let pulseAudio = false;
  if (process.platform === 'linux') {
    try {
      await execFileAsync('pactl', ['info'], { timeout: 2000 });
      pulseAudio = true;
    } catch {
      pulseAudio = false;
    }
  }

  res.json({
    ok: true,
    service: 'kuraldesk-meet-worker',
    hasGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    hasGoogleAuth: Boolean(process.env.GOOGLE_STORAGE_STATE_B64?.trim()),
    pulseAudio,
    uptimeSec: Math.round(process.uptime()),
    memoryMb: Math.round(process.memoryUsage().rss / 1024 / 1024),
    platform: process.platform,
  });
});

app.get('/bots', requireWorkerAuth, (_req, res) => {
  res.json({ ok: true, bots: listBots() });
});

app.post('/bots', requireWorkerAuth, async (req, res) => {
  try {
    const {
      meetingUrl,
      botName,
      language,
      voice,
      model,
      toolApiUrl,
    } = req.body || {};

    if (!meetingUrl) {
      return res.status(400).json({ success: false, error: 'meetingUrl is required.' });
    }

    const fallbackToolUrl = process.env.PUBLIC_APP_URL
      ? `${process.env.PUBLIC_APP_URL.replace(/\/+$/, '')}/api/clinic/tool`
      : null;

    const bot = await launchMeetBot({
      meetingUrl,
      botName,
      language,
      voice,
      model,
      toolApiUrl: toolApiUrl || fallbackToolUrl,
      workerSecret: process.env.MEET_WORKER_SECRET?.trim(),
    });

    return res.status(201).json({ success: true, ...bot });
  } catch (err) {
    return res.status(err.statusCode || 500).json({
      success: false,
      error: err.message || 'Failed to launch Google Meet bot.',
    });
  }
});

app.get('/bots/:id', requireWorkerAuth, (req, res) => {
  const bot = getBot(req.params.id);
  if (!bot) {
    return res.status(404).json({ success: false, error: 'Bot not found.' });
  }
  return res.json({
    success: true,
    botId: bot.botId,
    status: bot.status,
    subCode: bot.subCode,
    statusMessage: bot.statusMessage,
    lastTranscript: bot.lastTranscript,
  });
});

app.post('/bots/:id/leave', requireWorkerAuth, async (req, res) => {
  const bot = getBot(req.params.id);
  if (!bot) {
    return res.status(404).json({ success: false, error: 'Bot not found.' });
  }
  await bot.cleanup?.();
  return res.json({ success: true, botId: bot.botId, status: bot.status });
});

app.listen(PORT, () => {
  console.log(`KuralDesk Meet Worker listening on port ${PORT}`);
});
