import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import {
  bookAppointment,
  cancelAppointment,
  checkAvailability,
  getAllAppointments,
  listDoctors,
  normalizeDate,
} from './clinicStore.js';
import { CLINIC_TOOL_DECLARATIONS, executeClinicTool } from './clinicTools.js';
import { createDemoRequest } from './demoStore.js';
import {
  ALLOWED_MODELS,
  ALLOWED_VOICES,
  DEFAULT_LIVE_MODEL,
  mintLiveEphemeralToken,
} from './geminiSession.js';
import {
  createRateLimiter,
  requireSameOrigin,
  securityHeaders,
} from './security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const ALLOWED_TOOL_NAMES = new Set(CLINIC_TOOL_DECLARATIONS.map((t) => t.name));

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.use(securityHeaders);
  app.use(express.json({ limit: '64kb' }));
  app.use(express.static(PUBLIC_DIR));

  const tokenLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    maxRequests: Number(process.env.RATE_LIMIT_LIVE_TOKENS || 10),
    keyPrefix: 'live-token',
  });

  const demoLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: Number(process.env.RATE_LIMIT_DEMO_FORM || 6),
    keyPrefix: 'demo-form',
  });

  const apiWriteLimiter = createRateLimiter({
    windowMs: 5 * 60 * 1000,
    maxRequests: 60,
    keyPrefix: 'api-write',
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
      defaultModel: process.env.GEMINI_LIVE_MODEL || DEFAULT_LIVE_MODEL,
      defaultVoice: process.env.GEMINI_VOICE_NAME || 'Kore',
      allowedModels: ALLOWED_MODELS,
      allowedVoices: ALLOWED_VOICES,
      today: normalizeDate('today'),
      tomorrow: normalizeDate('tomorrow'),
      maxDemoCallSeconds: Number(process.env.DEMO_MAX_SESSION_SECONDS || 300),
    });
  });

  app.post('/api/live-token', requireSameOrigin, tokenLimiter, async (req, res) => {
    if (!process.env.GEMINI_API_KEY?.trim()) {
      return res.status(503).json({
        success: false,
        code: 'MISSING_API_KEY',
        error: 'Live voice demo is temporarily unavailable (API key not configured on server).',
      });
    }

    try {
      const { language, voice, model, noisyMode } = req.body || {};
      const sessionInfo = await mintLiveEphemeralToken({
        language,
        voice,
        model,
        noisyMode: Boolean(noisyMode),
      });
      return res.json({ success: true, ...sessionInfo });
    } catch (err) {
      console.error('[LiveToken] Failed to mint ephemeral token:', err?.message || err);
      return res.status(500).json({
        success: false,
        error: 'Unable to start voice demo session right now. Please try again.',
      });
    }
  });

  app.post('/api/clinic/tool', requireSameOrigin, apiWriteLimiter, async (req, res) => {
    const { name, args } = req.body || {};
    if (!name || !ALLOWED_TOOL_NAMES.has(name)) {
      return res.status(400).json({ success: false, error: 'Invalid clinic tool name.' });
    }
    try {
      const result = await executeClinicTool(name, args && typeof args === 'object' ? args : {});
      return res.json({ success: true, result });
    } catch (err) {
      console.error('[ClinicTool] Error:', err?.message || err);
      return res.status(500).json({ success: false, error: 'Failed to run clinic tool.' });
    }
  });

  app.post('/api/demo-requests', requireSameOrigin, demoLimiter, async (req, res) => {
    try {
      const result = await createDemoRequest(req.body || {});
      if (!result.success) {
        return res.status(400).json(result);
      }
      return res.status(201).json(result);
    } catch (err) {
      console.error('[DemoRequest] Error:', err?.message || err);
      return res.status(500).json({
        success: false,
        error: 'Unable to submit demo request right now. Please try again.',
      });
    }
  });

  app.get('/api/doctors', async (_req, res) => {
    res.json({ doctors: await listDoctors() });
  });

  app.get('/api/availability', async (req, res) => {
    const date = req.query.date ? String(req.query.date) : 'today';
    const doctorQuery = req.query.doctor ? String(req.query.doctor) : undefined;
    const result = await checkAvailability({ doctorQuery, date });
    res.json(result);
  });

  app.get('/api/appointments', async (req, res) => {
    const date = req.query.date ? String(req.query.date) : undefined;
    const appointments = await getAllAppointments({ date });
    res.json({ appointments });
  });

  app.post('/api/appointments', requireSameOrigin, apiWriteLimiter, async (req, res) => {
    const result = await bookAppointment(req.body || {});
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(201).json(result);
  });

  app.delete('/api/appointments/:id', requireSameOrigin, apiWriteLimiter, async (req, res) => {
    const result = await cancelAppointment({ appointmentId: req.params.id });
    if (!result.success) {
      return res.status(404).json(result);
    }
    return res.json(result);
  });

  // Safe catch-all error handler (never leaks stack traces or env vars)
  app.use((err, _req, res, _next) => {
    console.error('[ServerError]', err?.message || err);
    res.status(500).json({ success: false, error: 'Internal server error.' });
  });

  return app;
}
