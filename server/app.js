import 'dotenv/config';
import crypto from 'node:crypto';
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
import {
  getAllOrders,
  getMenu,
  placeOrder,
  updateOrderStatus,
} from './hotelStore.js';
import { HOTEL_TOOL_DECLARATIONS, executeHotelTool } from './hotelTools.js';
import {
  bookHotelRoom,
  checkRoomAvailability,
  getAllGuestServices,
  getAllReservations,
  listRoomTypes,
  modifyOrCancelReservation,
} from './hotelReceptionStore.js';
import {
  HOTEL_RECEPTION_TOOL_DECLARATIONS,
  executeHotelReceptionTool,
} from './hotelReceptionTools.js';
import { createDemoRequest } from './demoStore.js';
import {
  ALLOWED_MODELS,
  ALLOWED_VOICES,
  DEFAULT_LIVE_MODEL,
  DEFAULT_LIVE_VOICE,
  mintLiveEphemeralToken,
} from './geminiSession.js';
import {
  createBotLiveSession,
  dispatchMeetBot,
  getMeetBotStatus,
  getMeetProvider,
  leaveMeetBotCall,
} from './recallMeet.js';
import {
  createRateLimiter,
  requireSameOrigin,
  securityHeaders,
} from './security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '..', 'public');
const ALLOWED_TOOL_NAMES = new Set(CLINIC_TOOL_DECLARATIONS.map((t) => t.name));
const ALLOWED_HOTEL_TOOL_NAMES = new Set(HOTEL_TOOL_DECLARATIONS.map((t) => t.name));
const ALLOWED_HOTEL_RECEPTION_TOOL_NAMES = new Set(
  HOTEL_RECEPTION_TOOL_DECLARATIONS.map((t) => t.name)
);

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

  const meetJoinLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    maxRequests: Number(process.env.RATE_LIMIT_MEET_BOTS || 4),
    keyPrefix: 'meet-join',
  });

  const botSessionLimiter = createRateLimiter({
    windowMs: 10 * 60 * 1000,
    maxRequests: Number(process.env.RATE_LIMIT_MEET_BOTS || 8),
    keyPrefix: 'meet-bot-session',
  });

  function allowWorkerOrSameOrigin(req, res, next) {
    const workerSecret = process.env.MEET_WORKER_SECRET?.trim();
    const provided = req.headers['x-worker-secret'];
    if (workerSecret && typeof provided === 'string') {
      const a = Buffer.from(provided);
      const b = Buffer.from(workerSecret);
      if (a.length === b.length && crypto.timingSafeEqual(a, b)) {
        return next();
      }
    }
    return requireSameOrigin(req, res, next);
  }

  app.get('/api/health', (_req, res) => {
    const meetProvider = getMeetProvider();
    res.json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
      hasMeetBot: Boolean(meetProvider),
      meetProvider,
      hasRecallKey: Boolean(process.env.RECALL_API_KEY?.trim()),
      requiresMeetPasscode: Boolean(process.env.MEET_ADMIN_KEY?.trim()),
      defaultModel: DEFAULT_LIVE_MODEL,
      defaultVoice: DEFAULT_LIVE_VOICE,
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
      const { mode, language, noisyMode, tableNumber } = req.body || {};
      const sessionInfo = await mintLiveEphemeralToken({
        mode,
        language,
        voice: DEFAULT_LIVE_VOICE,
        model: DEFAULT_LIVE_MODEL,
        noisyMode: Boolean(noisyMode),
        tableNumber,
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

  app.post('/api/clinic/tool', allowWorkerOrSameOrigin, apiWriteLimiter, async (req, res) => {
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

  app.post('/api/hotel/tool', allowWorkerOrSameOrigin, apiWriteLimiter, async (req, res) => {
    const { name, args } = req.body || {};
    if (!name || !ALLOWED_HOTEL_TOOL_NAMES.has(name)) {
      return res.status(400).json({ success: false, error: 'Invalid hotel waiter tool name.' });
    }
    try {
      const result = await executeHotelTool(name, args && typeof args === 'object' ? args : {});
      return res.json({ success: true, result });
    } catch (err) {
      console.error('[HotelTool] Error:', err?.message || err);
      return res.status(500).json({ success: false, error: 'Failed to run hotel waiter tool.' });
    }
  });

  app.get('/api/hotel/menu', async (req, res) => {
    const category = req.query.category ? String(req.query.category) : undefined;
    const diet = req.query.diet ? String(req.query.diet) : undefined;
    const specialsOnly = req.query.specials === 'true' || req.query.specials === '1';
    res.json(await getMenu({ category, diet, specialsOnly }));
  });

  app.get('/api/hotel/orders', async (req, res) => {
    const tableNumber = req.query.table ? String(req.query.table) : undefined;
    const orders = await getAllOrders({ tableNumber });
    res.json({ orders });
  });

  app.post('/api/hotel/orders', requireSameOrigin, apiWriteLimiter, async (req, res) => {
    const result = await placeOrder(req.body || {});
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.status(201).json(result);
  });

  app.patch('/api/hotel/orders/:id/status', requireSameOrigin, apiWriteLimiter, async (req, res) => {
    const result = await updateOrderStatus({
      orderId: req.params.id,
      status: req.body?.status,
    });
    if (!result.success) {
      return res.status(400).json(result);
    }
    return res.json(result);
  });

  app.post(
    '/api/hotel-reception/tool',
    allowWorkerOrSameOrigin,
    apiWriteLimiter,
    async (req, res) => {
      const { name, args } = req.body || {};
      if (!name || !ALLOWED_HOTEL_RECEPTION_TOOL_NAMES.has(name)) {
        return res
          .status(400)
          .json({ success: false, error: 'Invalid hotel receptionist tool name.' });
      }
      try {
        const result = await executeHotelReceptionTool(
          name,
          args && typeof args === 'object' ? args : {}
        );
        return res.json({ success: true, result });
      } catch (err) {
        console.error('[HotelReceptionTool] Error:', err?.message || err);
        return res
          .status(500)
          .json({ success: false, error: 'Failed to run hotel receptionist tool.' });
      }
    }
  );

  app.get('/api/hotel-reception/rooms', async (_req, res) => {
    res.json(await listRoomTypes());
  });

  app.get('/api/hotel-reception/availability', async (req, res) => {
    const checkInDate = req.query.checkIn ? String(req.query.checkIn) : 'today';
    const checkOutDate = req.query.checkOut ? String(req.query.checkOut) : undefined;
    const roomQuery = req.query.room ? String(req.query.room) : undefined;
    const guests = req.query.guests ? Number(req.query.guests) : 1;
    res.json(await checkRoomAvailability({ roomQuery, checkInDate, checkOutDate, guests }));
  });

  app.get('/api/hotel-reception/reservations', async (_req, res) => {
    res.json({ reservations: await getAllReservations() });
  });

  app.post(
    '/api/hotel-reception/reservations',
    requireSameOrigin,
    apiWriteLimiter,
    async (req, res) => {
      const result = await bookHotelRoom(req.body || {});
      if (!result.success) {
        return res.status(400).json(result);
      }
      return res.status(201).json(result);
    }
  );

  app.delete(
    '/api/hotel-reception/reservations/:id',
    requireSameOrigin,
    apiWriteLimiter,
    async (req, res) => {
      const result = await modifyOrCancelReservation({
        reservationId: req.params.id,
        action: 'cancel',
      });
      if (!result.success) {
        return res.status(404).json(result);
      }
      return res.json(result);
    }
  );

  app.get('/api/hotel-reception/services', async (_req, res) => {
    res.json({ services: await getAllGuestServices() });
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

  app.post('/api/meet/join', requireSameOrigin, meetJoinLimiter, async (req, res) => {
    if (!process.env.GEMINI_API_KEY?.trim()) {
      return res.status(503).json({
        success: false,
        error: 'GEMINI_API_KEY is not configured on the server.',
      });
    }
    if (!getMeetProvider()) {
      return res.status(503).json({
        success: false,
        code: 'MISSING_MEET_PROVIDER',
        error:
          'Google Meet bot is not configured. Set MEET_WORKER_URL (Render) or RECALL_API_KEY in Vercel environment variables.',
      });
    }

    const adminKey = process.env.MEET_ADMIN_KEY?.trim();
    if (adminKey) {
      const provided = String(req.body?.passcode || req.headers['x-meet-key'] || '');
      const a = Buffer.from(provided);
      const b = Buffer.from(adminKey);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        return res.status(401).json({
          success: false,
          error: 'Invalid Meet passcode.',
        });
      }
    }

    const forwardedHost = req.headers['x-forwarded-host'] || req.headers.host;
    const forwardedProto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
    const inferredOrigin = forwardedHost ? `${forwardedProto}://${forwardedHost}` : '';
    const publicOrigin =
      process.env.PUBLIC_APP_URL?.trim() ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : '') ||
      (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '') ||
      inferredOrigin;

    try {
      const { meetingUrl, botName, language, voice, model } = req.body || {};
      const bot = await dispatchMeetBot({
        meetingUrl,
        botName,
        language,
        voice,
        model,
        publicOrigin,
      });
      return res.status(201).json({ success: true, ...bot });
    } catch (err) {
      const status = err.statusCode || 500;
      return res.status(status).json({
        success: false,
        error: err.message || 'Failed to dispatch Google Meet bot.',
      });
    }
  });

  app.post('/api/meet/bot-session', requireSameOrigin, botSessionLimiter, async (req, res) => {
    try {
      const { launch } = req.body || {};
      const sessionInfo = await createBotLiveSession(launch);
      return res.json({ success: true, ...sessionInfo });
    } catch (err) {
      const status = err.statusCode || 500;
      return res.status(status).json({
        success: false,
        error: err.message || 'Unauthorized bot session.',
      });
    }
  });

  app.get('/api/meet/status/:botId', requireSameOrigin, async (req, res) => {
    try {
      const status = await getMeetBotStatus(req.params.botId);
      return res.json({ success: true, ...status });
    } catch (err) {
      const status = err.statusCode || 500;
      return res.status(status).json({
        success: false,
        error: err.message || 'Could not fetch bot status.',
      });
    }
  });

  app.post('/api/meet/leave/:botId', requireSameOrigin, apiWriteLimiter, async (req, res) => {
    try {
      const result = await leaveMeetBotCall(req.params.botId);
      return res.json(result);
    } catch (err) {
      const status = err.statusCode || 500;
      return res.status(status).json({
        success: false,
        error: err.message || 'Could not remove bot from meeting.',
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
