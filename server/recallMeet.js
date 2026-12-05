import crypto from 'node:crypto';
import { mintLiveEphemeralToken } from './geminiSession.js';

const ALLOWED_RECALL_REGIONS = new Set([
  'us-west-2',
  'us-east-1',
  'eu-central-1',
  'ap-northeast-1',
]);

export function getRecallBaseUrl() {
  const region = (process.env.RECALL_REGION || 'us-west-2').trim();
  const safeRegion = ALLOWED_RECALL_REGIONS.has(region) ? region : 'us-west-2';
  return `https://${safeRegion}.recall.ai/api/v1`;
}

export function validateGoogleMeetUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') {
    return { valid: false, error: 'Please enter a Google Meet link.' };
  }
  const trimmed = rawUrl.trim();
  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { valid: false, error: 'Invalid URL format. Example: https://meet.google.com/abc-defg-hij' };
  }

  if (parsed.protocol !== 'https:' || parsed.hostname.toLowerCase() !== 'meet.google.com') {
    return {
      valid: false,
      error: 'Only https://meet.google.com/... links are supported.',
    };
  }

  // Google Meet codes look like /abc-defg-hij (letters/numbers/hyphens)
  const code = parsed.pathname.replace(/^\/+|\/+$/g, '');
  if (!/^[a-zA-Z0-9-]{6,40}$/.test(code)) {
    return {
      valid: false,
      error: 'Invalid Google Meet room code. Example: https://meet.google.com/abc-defg-hij',
    };
  }

  return {
    valid: true,
    normalizedUrl: `https://meet.google.com/${code}`,
  };
}

function getSigningSecret() {
  return (
    process.env.MEET_LAUNCH_SECRET ||
    process.env.RECALL_API_KEY ||
    process.env.GEMINI_API_KEY ||
    'dev-meet-launch-secret'
  );
}

export function createMeetLaunchToken({ language = 'auto', voice = 'Kore', model, botName }) {
  const payload = {
    language,
    voice,
    model,
    botName,
    exp: Date.now() + 15 * 60 * 1000, // 15 min window for bot to join + open page
    nonce: crypto.randomBytes(8).toString('hex'),
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifyMeetLaunchToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) {
    return { valid: false, error: 'Missing or invalid Meet launch token.' };
  }
  const [encoded, sig] = token.split('.');
  if (!encoded || !sig) {
    return { valid: false, error: 'Malformed Meet launch token.' };
  }
  const expectedSig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return { valid: false, error: 'Invalid Meet launch token signature.' };
  }

  let payload;
  try {
    payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
  } catch {
    return { valid: false, error: 'Corrupt Meet launch token.' };
  }

  if (!payload.exp || Date.now() > payload.exp) {
    return { valid: false, error: 'Meet launch token has expired.' };
  }

  return { valid: true, payload };
}

export function getMeetProvider() {
  if (process.env.MEET_WORKER_URL?.trim()) return 'render';
  if (process.env.RECALL_API_KEY?.trim()) return 'recall';
  return null;
}

function getWorkerBaseUrl() {
  return process.env.MEET_WORKER_URL?.trim().replace(/\/+$/, '') || '';
}

function getWorkerHeaders() {
  const headers = { 'Content-Type': 'application/json' };
  const secret = process.env.MEET_WORKER_SECRET?.trim();
  if (secret) headers['x-worker-secret'] = secret;
  return headers;
}

export async function dispatchMeetBot({
  meetingUrl,
  botName = 'Meera AI Receptionist',
  language = 'auto',
  voice = process.env.GEMINI_VOICE_NAME || 'Kore',
  model = process.env.GEMINI_LIVE_MODEL,
  publicOrigin,
}) {
  const provider = getMeetProvider();
  if (!provider) {
    const err = new Error(
      'Google Meet bot is not configured. Set MEET_WORKER_URL (Render worker) or RECALL_API_KEY in Vercel environment variables.'
    );
    err.statusCode = 503;
    throw err;
  }

  const check = validateGoogleMeetUrl(meetingUrl);
  if (!check.valid) {
    const err = new Error(check.error);
    err.statusCode = 400;
    throw err;
  }

  const safeBotName = String(botName || 'Meera AI Receptionist').trim().slice(0, 48);

  if (provider === 'render') {
    const toolApiUrl = publicOrigin
      ? `${publicOrigin.replace(/\/+$/, '')}/api/clinic/tool`
      : undefined;

    const res = await fetch(`${getWorkerBaseUrl()}/bots`, {
      method: 'POST',
      headers: getWorkerHeaders(),
      body: JSON.stringify({
        meetingUrl: check.normalizedUrl,
        botName: safeBotName,
        language,
        voice,
        model,
        toolApiUrl,
      }),
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      const err = new Error(data.error || `Meet worker returned HTTP ${res.status}`);
      err.statusCode = res.status >= 400 && res.status < 500 ? res.status : 502;
      throw err;
    }

    return {
      botId: data.botId,
      meetingUrl: data.meetingUrl || check.normalizedUrl,
      botName: data.botName || safeBotName,
      status: data.status || 'joining_call',
      provider: 'render',
    };
  }

  // Fallback: Recall.ai Output Media
  const recallKey = process.env.RECALL_API_KEY?.trim();
  if (!publicOrigin || !publicOrigin.startsWith('https://')) {
    const err = new Error(
      'Recall.ai requires a public HTTPS website URL (such as your Vercel deployment URL).'
    );
    err.statusCode = 400;
    throw err;
  }

  const launchToken = createMeetLaunchToken({
    language,
    voice,
    model,
    botName: safeBotName,
  });

  const webpageUrl = `${publicOrigin.replace(/\/+$/, '')}/meet-bot.html?launch=${encodeURIComponent(
    launchToken
  )}`;

  const res = await fetch(`${getRecallBaseUrl()}/bot/`, {
    method: 'POST',
    headers: {
      Authorization: `Token ${recallKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      meeting_url: check.normalizedUrl,
      bot_name: safeBotName,
      variant: {
        google_meet: 'web_4_core',
      },
      output_media: {
        camera: {
          kind: 'webpage',
          config: {
            url: webpageUrl,
          },
        },
      },
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.detail || data?.message || `Recall.ai returned HTTP ${res.status}`;
    const err = new Error(msg);
    err.statusCode = res.status >= 400 && res.status < 500 ? 400 : 502;
    throw err;
  }

  const latestStatus = Array.isArray(data.status_changes) && data.status_changes.length
    ? data.status_changes[data.status_changes.length - 1]
    : null;

  return {
    botId: data.id,
    meetingUrl: check.normalizedUrl,
    botName: safeBotName,
    status: latestStatus?.code || 'joining_call',
    subCode: latestStatus?.sub_code || null,
    provider: 'recall',
  };
}

export async function getMeetBotStatus(botId) {
  const provider = getMeetProvider();
  if (!provider) {
    const err = new Error('Meet bot provider is not configured.');
    err.statusCode = 503;
    throw err;
  }
  if (!/^[a-zA-Z0-9-]{8,80}$/.test(String(botId || ''))) {
    const err = new Error('Invalid bot ID.');
    err.statusCode = 400;
    throw err;
  }

  if (provider === 'render') {
    const res = await fetch(`${getWorkerBaseUrl()}/bots/${encodeURIComponent(botId)}`, {
      headers: getWorkerHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Failed to fetch worker status (${res.status})`);
      err.statusCode = res.status === 404 ? 404 : 502;
      throw err;
    }
    return {
      botId: data.botId,
      status: data.status || 'unknown',
      subCode: data.subCode || null,
      statusMessage: data.statusMessage || null,
      lastTranscript: data.lastTranscript || '',
    };
  }

  const recallKey = process.env.RECALL_API_KEY?.trim();
  const res = await fetch(`${getRecallBaseUrl()}/bot/${encodeURIComponent(botId)}/`, {
    headers: {
      Authorization: `Token ${recallKey}`,
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.detail || `Failed to fetch bot status (${res.status})`);
    err.statusCode = res.status === 404 ? 404 : 502;
    throw err;
  }

  const latestStatus = Array.isArray(data.status_changes) && data.status_changes.length
    ? data.status_changes[data.status_changes.length - 1]
    : null;

  return {
    botId: data.id,
    status: latestStatus?.code || 'unknown',
    subCode: latestStatus?.sub_code || null,
    statusMessage: latestStatus?.message || null,
  };
}

export async function leaveMeetBotCall(botId) {
  const provider = getMeetProvider();
  if (!provider) {
    const err = new Error('Meet bot provider is not configured.');
    err.statusCode = 503;
    throw err;
  }
  if (!/^[a-zA-Z0-9-]{8,80}$/.test(String(botId || ''))) {
    const err = new Error('Invalid bot ID.');
    err.statusCode = 400;
    throw err;
  }

  if (provider === 'render') {
    const res = await fetch(`${getWorkerBaseUrl()}/bots/${encodeURIComponent(botId)}/leave`, {
      method: 'POST',
      headers: getWorkerHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || `Failed to remove worker bot (${res.status})`);
      err.statusCode = res.status === 404 ? 404 : 502;
      throw err;
    }
    return { success: true, botId };
  }

  const recallKey = process.env.RECALL_API_KEY?.trim();
  const res = await fetch(`${getRecallBaseUrl()}/bot/${encodeURIComponent(botId)}/leave_call/`, {
    method: 'POST',
    headers: {
      Authorization: `Token ${recallKey}`,
      'Content-Type': 'application/json',
    },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    const err = new Error(data?.detail || `Failed to remove bot (${res.status})`);
    err.statusCode = res.status === 404 ? 404 : 502;
    throw err;
  }

  return { success: true, botId };
}

export async function createBotLiveSession(launchToken) {
  const verified = verifyMeetLaunchToken(launchToken);
  if (!verified.valid) {
    const err = new Error(verified.error);
    err.statusCode = 403;
    throw err;
  }

  const { language, voice, model, botName } = verified.payload;
  const sessionInfo = await mintLiveEphemeralToken({
    language,
    voice,
    model,
    noisyMode: false,
  });

  return {
    ...sessionInfo,
    botName: botName || 'Meera AI Receptionist',
  };
}
