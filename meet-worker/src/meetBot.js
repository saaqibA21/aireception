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

async function tryClickFirst(page, selectors, timeoutMs = 400) {
  for (const selector of selectors) {
    try {
      const loc = page.locator(selector).first();
      if (await loc.isVisible({ timeout: timeoutMs })) {
        await loc.click({ timeout: 1500 });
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
  // Ensure only 1 Chromium instance runs at a time by cleanly stopping any previous active bot
  for (const existing of bots.values()) {
    if (!['call_ended', 'done', 'fatal'].includes(existing.status)) {
      console.log(`[MeetBot] Replacing previous active bot ${existing.botId} (${existing.status})`);
      existing.aborted = true;
      await existing.cleanup?.('call_ended', 'Replaced by a newer Google Meet bot request.');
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
    aborted: false,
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
    state.aborted = true;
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

  state.cleanup = (finalStatus = 'call_ended', reason = 'Left meeting on user request.') =>
    cleanup(finalStatus, reason);

  const storageState = loadStorageState();

  state.statusMessage = 'Launching Chromium browser...';
  browser = await chromium.launch({
    headless: false, // Runs inside Xvfb :99 on Docker to reduce Meet bot blocks
    timeout: 30000,
    ignoreDefaultArgs: ['--enable-automation'],
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-blink-features=AutomationControlled',
      '--use-fake-ui-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
      '--disable-gpu',
      '--window-size=1280,720',
    ],
  });

  if (state.aborted) {
    await cleanup('call_ended', 'Replaced before navigation.');
    return;
  }

  context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    locale: 'en-US',
    permissions: ['microphone', 'camera'],
    ...(storageState ? { storageState } : {}),
  });

  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
  });

  state.statusMessage = 'Opening Google Meet link...';
  const page = await context.newPage();
  await page.goto(meetingUrl, { waitUntil: 'domcontentloaded', timeout: 25000 });

  let clickedJoin = false;
  let blockedReason = '';
  const joinDeadline = Date.now() + 35000;

  // Wait up to 35s wall-clock for Meet pre-join screen & Join button
  while (Date.now() < joinDeadline) {
    if (closed || state.aborted) return;

    const snippet = await page
      .evaluate(() => (document.body?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 140))
      .catch(() => '');
    if (snippet) {
      state.statusMessage = `In Meet pre-join: "${snippet}"`;
    }

    await tryClickFirst(
      page,
      [
        'button:has-text("Accept all")',
        'button:has-text("I agree")',
        'button:has-text("Accept")',
        'button:has-text("Continue without camera")',
        'button:has-text("Use microphone without camera")',
        'button:has-text("Continue without microphone and camera")',
        'button:has-text("Got it")',
        'button:has-text("Dismiss")',
      ],
      250
    );

    // Fill guest display name if shown
    for (const sel of [
      'input[aria-label="Your name"]',
      'input[placeholder*="Your name"]',
      'input[placeholder*="name"]',
    ]) {
      try {
        const input = page.locator(sel).first();
        if (await input.isVisible({ timeout: 200 })) {
          const val = await input.inputValue({ timeout: 500 }).catch(() => '');
          if (!val) await input.fill(botName, { timeout: 1000 });
          break;
        }
      } catch {
        // Ignore
      }
    }

    // Turn off camera & ensure mic is unmuted in pre-join screen
    try {
      const camBtn = page.locator('[aria-label*="Turn off camera"]').first();
      if (await camBtn.isVisible({ timeout: 200 })) await camBtn.click({ timeout: 1000 });
    } catch {
      // Ignore
    }
    try {
      const micOffBtn = page.locator('[aria-label*="Turn on microphone"]').first();
      if (await micOffBtn.isVisible({ timeout: 200 })) await micOffBtn.click({ timeout: 1000 });
    } catch {
      // Ignore
    }

    clickedJoin = await tryClickFirst(
      page,
      [
        'button:has-text("Ask to join")',
        'button:has-text("Join now")',
        'button:has-text("Switch here")',
        'span:has-text("Ask to join")',
        'span:has-text("Join now")',
      ],
      300
    );
    if (clickedJoin) break;

    const hardBlock = await page
      .locator('text=/You can.t join this video call|Check your meeting code|No one can join/i')
      .first()
      .isVisible({ timeout: 200 })
      .catch(() => false);
    if (hardBlock) {
      blockedReason = await page
        .evaluate(() => (document.body?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 260))
        .catch(() => 'Blocked by Google Meet.');
      break;
    }

    await page.waitForTimeout(1000);
  }

  if (!clickedJoin) {
    const signedOut = await page
      .locator('a:has-text("Sign in"), button:has-text("Sign in")')
      .first()
      .isVisible({ timeout: 300 })
      .catch(() => false);
    const visibleSnippet =
      blockedReason ||
      (await page
        .evaluate(() => (document.body?.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 260))
        .catch(() => ''));
    const title = await page.title().catch(() => '');
    state.status = 'fatal';
    state.statusMessage = visibleSnippet
      ? `Could not join Google Meet (${title}, signedIn=${!signedOut}): "${visibleSnippet}"`
      : `Could not find Join button on Google Meet (signedIn=${!signedOut}).`;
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
