import crypto from 'node:crypto';
import { chromium } from 'playwright';
import { startMeetGeminiBridge } from './geminiBridge.js';

const bots = new Map();

function loadStorageState() {
  const b64 = process.env.GOOGLE_STORAGE_STATE_B64?.trim();
  if (!b64) return undefined;
  try {
    return JSON.parse(Buffer.from(b64, 'base64').toString('utf8'));
  } catch (err) {
    console.warn('[MeetBot] Invalid GOOGLE_STORAGE_STATE_B64:', err.message);
    return undefined;
  }
}

async function tryClickFirst(page, selectors, timeoutMs = 1500) {
  for (const selector of selectors) {
    try {
      const loc = page.locator(selector).first();
      if (await loc.isVisible({ timeout: timeoutMs })) {
        await loc.click();
        return true;
      }
    } catch {
      // Try next selector
    }
  }
  return false;
}

export async function launchMeetBot({
  meetingUrl,
  botName = 'Meera AI Receptionist',
  language = 'auto',
  voice = 'Kore',
  model = process.env.GEMINI_LIVE_MODEL || 'gemini-4-live',
  toolApiUrl,
  workerSecret,
}) {
  // Limit to 1 concurrent call on compact containers so RAM stays stable
  for (const existing of bots.values()) {
    if (!['call_ended', 'done', 'fatal'].includes(existing.status)) {
      const err = new Error(
        'Another Google Meet bot call is currently active on this worker. Please end it first.'
      );
      err.statusCode = 409;
      throw err;
    }
  }

  const botId = `meet-${crypto.randomUUID()}`;
  const state = {
    botId,
    meetingUrl,
    botName,
    status: 'joining_call',
    subCode: null,
    statusMessage: 'Launching browser for Google Meet...',
    lastTranscript: '',
    createdAt: new Date().toISOString(),
    cleanup: null,
  };
  bots.set(botId, state);

  runBotLifecycle(state, {
    meetingUrl,
    botName,
    language,
    voice,
    model,
    toolApiUrl,
    workerSecret,
  }).catch((err) => {
    console.error(`[MeetBot ${botId}] Fatal:`, err);
    state.status = 'fatal';
    state.statusMessage = err?.message || 'Failed to join Google Meet.';
  });

  return {
    botId: state.botId,
    meetingUrl: state.meetingUrl,
    botName: state.botName,
    status: state.status,
  };
}

async function runBotLifecycle(
  state,
  { meetingUrl, botName, language, voice, model, toolApiUrl, workerSecret }
) {
  let browser = null;
  let context = null;
  let geminiBridge = null;
  let pollTimer = null;
  let maxTimer = null;
  let closed = false;

  const cleanup = async (finalStatus = 'call_ended', reason = 'Bot left Google Meet.') => {
    if (closed) return;
    closed = true;
    clearInterval(pollTimer);
    clearTimeout(maxTimer);
    geminiBridge?.close();
    try {
      await context?.close();
    } catch {
      // Ignore
    }
    try {
      await browser?.close();
    } catch {
      // Ignore
    }
    if (state.status !== 'fatal') {
      state.status = finalStatus;
      state.statusMessage = reason;
    }
  };

  state.cleanup = () => cleanup('call_ended', 'Left meeting on user request.');

  const storageState = loadStorageState();

  browser = await chromium.launch({
    headless: false, // Runs inside Xvfb :99 on Docker to reduce Meet bot blocks
    ignoreDefaultArgs: ['--enable-automation'],
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-blink-features=AutomationControlled',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
      '--window-size=1280,720',
    ],
  });

  context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    userAgent:
      'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
    locale: 'en-US',
    permissions: ['microphone', 'camera'],
    ...(storageState ? { storageState } : {}),
  });

  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
  });

  const page = await context.newPage();
  await page.goto(meetingUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
  await page
    .waitForSelector(
      'input[aria-label="Your name"], input[placeholder*="name"], button:has-text("Ask to join"), button:has-text("Join now"), button:has-text("Continue without"), text=/You can.t join|Sign in/i',
      { timeout: 12000 }
    )
    .catch(() => {});
  await page.waitForTimeout(1000);

  // Dismiss "Continue without camera" / "Got it" / consent prompts if shown
  await tryClickFirst(page, [
    'button:has-text("Continue without camera")',
    'button:has-text("Use microphone without camera")',
    'button:has-text("Continue without microphone and camera")',
    'button:has-text("Got it")',
    'button:has-text("Dismiss")',
    'button:has-text("Allow")',
  ]);
  await page.waitForTimeout(800);

  // Turn off camera if on (saves bandwidth & CPU)
  try {
    const camBtn = page.locator('[aria-label*="Turn off camera"]').first();
    if (await camBtn.isVisible({ timeout: 1500 })) {
      await camBtn.click();
    }
  } catch {
    // Ignore
  }

  // Ensure microphone is NOT muted in Meet pre-join UI
  try {
    const micOffBtn = page.locator('[aria-label*="Turn on microphone"]').first();
    if (await micOffBtn.isVisible({ timeout: 1500 })) {
      await micOffBtn.click();
    }
  } catch {
    // Ignore
  }

  // Fill guest display name if Meet asks for name
  const nameSelectors = [
    'input[aria-label="Your name"]',
    'input[placeholder*="Your name"]',
    'input[placeholder*="name"]',
  ];
  for (const sel of nameSelectors) {
    try {
      const input = page.locator(sel).first();
      if (await input.isVisible({ timeout: 1500 })) {
        await input.fill(botName);
        break;
      }
    } catch {
      // Try next
    }
  }

  // Check if Google Meet blocked anonymous access with sign-in wall
  const blockedText = await page.locator('text=/You can.t join this video call|Sign in/i').first().isVisible({ timeout: 1000 }).catch(() => false);
  const joinVisible = await page
    .locator('button:has-text("Ask to join"), button:has-text("Join now")')
    .first()
    .isVisible({ timeout: 2000 })
    .catch(() => false);

  if (!joinVisible && blockedText) {
    state.status = 'fatal';
    state.statusMessage =
      'Google Meet requires a signed-in Google account for this room. Set GOOGLE_STORAGE_STATE_B64 on Render.';
    await cleanup('fatal', state.statusMessage);
    return;
  }

  const clickedJoin = await tryClickFirst(
    page,
    [
      'button:has-text("Ask to join")',
      'button:has-text("Join now")',
      'span:has-text("Ask to join")',
      'span:has-text("Join now")',
    ],
    4000
  );

  if (!clickedJoin) {
    const visibleSnippet = await page
      .evaluate(() => (document.body?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 260))
      .catch(() => '');
    const title = await page.title().catch(() => '');
    state.status = 'fatal';
    state.statusMessage = visibleSnippet
      ? `Could not join Google Meet (${title}): "${visibleSnippet}"`
      : 'Could not find "Ask to join" or "Join now" button on Google Meet.';
    console.error(`[MeetBot ${state.botId}] Join failed:`, state.statusMessage);
    await cleanup('fatal', state.statusMessage);
    return;
  }

  state.status = 'in_waiting_room';
  state.statusMessage = 'Waiting for host to admit Meera AI in Google Meet...';

  const maxSec = Number(process.env.MEET_MAX_DURATION_SECONDS || 600);
  maxTimer = setTimeout(() => {
    cleanup('call_ended', 'Meeting duration limit reached.');
  }, maxSec * 1000);

  let enteredRoom = false;

  pollTimer = setInterval(async () => {
    if (closed) return;
    try {
      const inCall = await page
        .locator('button[aria-label*="Leave call"], [aria-label*="Leave call"]')
        .first()
        .isVisible({ timeout: 500 })
        .catch(() => false);

      if (inCall && !enteredRoom) {
        enteredRoom = true;
        state.status = 'in_call_recording';
        state.statusMessage = 'Meera AI is inside Google Meet and speaking!';

        geminiBridge = await startMeetGeminiBridge({
          language,
          voice,
          model,
          toolApiUrl,
          workerSecret,
          onTranscript: (speaker, text) => {
            state.lastTranscript = `${speaker}: ${text}`.slice(-240);
          },
          onError: (msg) => {
            state.statusMessage = `Voice error: ${msg}`;
          },
        });
        return;
      }

      if (enteredRoom && !inCall) {
        await cleanup('call_ended', 'Google Meet call ended.');
        return;
      }

      const denied = await page
        .locator('text=/No one responded|You can.t join|denied your request/i')
        .first()
        .isVisible({ timeout: 300 })
        .catch(() => false);

      if (denied) {
        state.status = 'fatal';
        state.statusMessage = 'Join request was denied or timed out in the Google Meet lobby.';
        await cleanup('fatal', state.statusMessage);
      }
    } catch {
      // Ignore transient page check errors during navigation
    }
  }, 2000);
}

export function getBot(botId) {
  return bots.get(botId) || null;
}

export function listBots() {
  return Array.from(bots.values()).map((b) => ({
    botId: b.botId,
    meetingUrl: b.meetingUrl,
    botName: b.botName,
    status: b.status,
    statusMessage: b.statusMessage,
    createdAt: b.createdAt,
  }));
}
