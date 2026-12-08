import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import WebSocket from 'ws';

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'clinic-http-test-'));
const dbPath = path.join(tempDir, 'clinic-db.json');
const hotelDbPath = path.join(tempDir, 'hotel-db.json');
const hotelReceptionDbPath = path.join(tempDir, 'hotel-reception-db.json');
const demoDbPath = path.join(tempDir, 'demo-requests.json');

let serverProc;
const port = 3457;

test.before(async () => {
  serverProc = spawn(process.execPath, ['server/index.js'], {
    env: {
      ...process.env,
      PORT: String(port),
      CLINIC_DB_PATH: dbPath,
      HOTEL_DB_PATH: hotelDbPath,
      HOTEL_RECEPTION_DB_PATH: hotelReceptionDbPath,
      DEMO_DB_PATH: demoDbPath,
      GEMINI_API_KEY: '',
      MEET_WORKER_SECRET: 'test-worker-secret-123',
      RATE_LIMIT_LIVE_TOKENS: '2',
      RATE_LIMIT_DEMO_FORM: '3',
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Server start timeout')), 12000);
    serverProc.stdout.on('data', (chunk) => {
      if (chunk.toString().includes(`http://localhost:${port}`)) {
        clearTimeout(timeout);
        resolve();
      }
    });
    serverProc.stderr.on('data', (chunk) => {
      const text = chunk.toString();
      if (text.includes('EADDRINUSE')) {
        clearTimeout(timeout);
        reject(new Error(text));
      }
    });
  });
});

test.after(async () => {
  serverProc?.kill('SIGTERM');
  await fs.rm(tempDir, { recursive: true, force: true });
});

test('REST endpoints, security headers, and static assets respond properly', async () => {
  const healthRes = await fetch(`http://localhost:${port}/api/health`);
  assert.equal(healthRes.status, 200);
  assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(healthRes.headers.get('x-frame-options'), 'DENY');
  const health = await healthRes.json();
  assert.equal(health.ok, true);
  assert.equal(health.hasApiKey, false);

  const htmlRes = await fetch(`http://localhost:${port}/`);
  assert.equal(htmlRes.status, 200);
  const html = await htmlRes.text();
  assert.ok(html.includes('KuralDesk AI'));
  assert.ok(html.includes('Book a Demo'));
  assert.ok(!html.includes('AQ.Ab8'));
  assert.ok(!html.includes('AIza'));

  const workletRes = await fetch(`http://localhost:${port}/worklets/pcm-capture.js`);
  assert.equal(workletRes.status, 200);

  const playbackWorkletRes = await fetch(`http://localhost:${port}/worklets/pcm-playback.js`);
  assert.equal(playbackWorkletRes.status, 200);

  const meetBotHtmlRes = await fetch(`http://localhost:${port}/meet-bot.html`);
  assert.equal(meetBotHtmlRes.status, 200);
  assert.equal(meetBotHtmlRes.headers.get('x-frame-options'), null);

  const waiterHtmlRes = await fetch(`http://localhost:${port}/waiter.html`);
  assert.equal(waiterHtmlRes.status, 200);
  const waiterHtml = await waiterHtmlRes.text();
  assert.ok(waiterHtml.includes('Kavin'));

  const hotelRecHtmlRes = await fetch(`http://localhost:${port}/hotel-receptionist.html`);
  assert.equal(hotelRecHtmlRes.status, 200);
  const hotelRecHtml = await hotelRecHtmlRes.text();
  assert.ok(hotelRecHtml.includes('Priya'));

  const hotelRecToolRes = await fetch(`http://localhost:${port}/api/hotel-reception/tool`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'check_room_availability',
      args: { checkInDate: 'tomorrow', guests: 2 },
    }),
  });
  assert.equal(hotelRecToolRes.status, 200);
  const hotelRecToolData = await hotelRecToolRes.json();
  assert.equal(hotelRecToolData.success, true);
  assert.ok(hotelRecToolData.result.rooms.length >= 4);

  const menuRes = await fetch(`http://localhost:${port}/api/hotel/menu?diet=veg`);
  assert.equal(menuRes.status, 200);
  const menuData = await menuRes.json();
  assert.ok(menuData.count >= 5);

  const combosRes = await fetch(`http://localhost:${port}/api/hotel/menu?category=Combos`);
  assert.equal(combosRes.status, 200);
  const combosData = await combosRes.json();
  assert.ok(combosData.count >= 5);

  const specialsRes = await fetch(`http://localhost:${port}/api/hotel/menu?specials=true`);
  assert.equal(specialsRes.status, 200);
  const specialsData = await specialsRes.json();
  assert.ok(specialsData.count >= 10);

  const hotelToolRes = await fetch(`http://localhost:${port}/api/hotel/tool`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'recommend_dishes',
      args: { diet: 'veg', spicePreference: 'mild' },
    }),
  });
  assert.equal(hotelToolRes.status, 200);
  const hotelToolData = await hotelToolRes.json();
  assert.equal(hotelToolData.success, true);
  assert.ok(hotelToolData.result.recommendations.length > 0);

  const docsRes = await fetch(`http://localhost:${port}/api/doctors`);
  const docsData = await docsRes.json();
  assert.equal(docsData.doctors.length, 4);

  const postRes = await fetch(`http://localhost:${port}/api/appointments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      patientName: 'Lakshmi Devi',
      phone: '9840998877',
      doctorQuery: 'Dr. Kavitha',
      date: 'tomorrow',
      time: '10:30 AM',
      reason: 'Checkup',
      language: 'ta',
    }),
  });
  assert.equal(postRes.status, 201);
  const created = await postRes.json();
  assert.equal(created.success, true);
  assert.ok(created.appointment.id.startsWith('APT-'));
});

test('Security: cross-origin requests are blocked, invalid tools rejected, and rate limiting enforces limits', async () => {
  const evilTokenRes = await fetch(`http://localhost:${port}/api/live-token`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://evil-attacker.example',
    },
    body: JSON.stringify({ language: 'ta' }),
  });
  assert.equal(evilTokenRes.status, 403);

  const evilDemoRes = await fetch(`http://localhost:${port}/api/demo-requests`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://evil-attacker.example',
    },
    body: JSON.stringify({
      contactName: 'Attacker',
      businessName: 'Test',
      contactInfo: 'test@example.com',
    }),
  });
  assert.equal(evilDemoRes.status, 403);

  const badToolRes = await fetch(`http://localhost:${port}/api/clinic/tool`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'drop_database', args: {} }),
  });
  assert.equal(badToolRes.status, 400);

  const badBotSessionRes = await fetch(`http://localhost:${port}/api/meet/bot-session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ launch: 'forged.token' }),
  });
  assert.equal(badBotSessionRes.status, 403);

  const missingRecallRes = await fetch(`http://localhost:${port}/api/meet/join`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ meetingUrl: 'https://meet.google.com/abc-defg-hij' }),
  });
  assert.equal(missingRecallRes.status, 503);

  // Worker secret allows cross-origin tool execution from Render worker, invalid secret is blocked
  const workerToolBad = await fetch(`http://localhost:${port}/api/clinic/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://evil-attacker.example',
      'x-worker-secret': 'wrong-secret',
    },
    body: JSON.stringify({ name: 'list_doctors', args: {} }),
  });
  assert.equal(workerToolBad.status, 403);

  const workerToolOk = await fetch(`http://localhost:${port}/api/clinic/tool`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Origin: 'https://kuraldesk-meet-worker.onrender.com',
      'x-worker-secret': 'test-worker-secret-123',
    },
    body: JSON.stringify({ name: 'list_doctors', args: {} }),
  });
  assert.equal(workerToolOk.status, 200);
  const workerToolData = await workerToolOk.json();
  assert.equal(workerToolData.result.doctors.length, 4);

  // Rate limit on /api/live-token (configured to 2 per 10m in test env)
  const r1 = await fetch(`http://localhost:${port}/api/live-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(r1.status, 503); // no key configured
  const r2 = await fetch(`http://localhost:${port}/api/live-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(r2.status, 503);
  const r3 = await fetch(`http://localhost:${port}/api/live-token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
  assert.equal(r3.status, 429);
});

test('Book a Demo endpoint validates and saves requests', async () => {
  const badRes = await fetch(`http://localhost:${port}/api/demo-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contactName: 'A' }),
  });
  assert.equal(badRes.status, 400);

  const okRes = await fetch(`http://localhost:${port}/api/demo-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      contactName: 'Karthik Sundaram',
      businessName: 'Sri Murugan Dental',
      contactInfo: '+91 98400 12345',
      businessType: 'Medical / Dental Clinic',
      languages: ['Tamil', 'English'],
      notes: 'Appointment booking demo',
    }),
  });
  assert.equal(okRes.status, 201);
  const data = await okRes.json();
  assert.equal(data.success, true);
  assert.ok(data.referenceId.startsWith('DEMO-'));
});

test('Vercel serverless entry point exports Express app cleanly', async () => {
  const mod = await import('../api/index.js');
  assert.equal(typeof mod.default, 'function');
});

test('WebSocket returns MISSING_API_KEY error cleanly when key is unset', async () => {
  const ws = new WebSocket(`ws://localhost:${port}/ws`);
  await new Promise((resolve) => ws.on('open', resolve));

  const reply = await new Promise((resolve) => {
    ws.on('message', (raw) => resolve(JSON.parse(raw.toString())));
    ws.send(JSON.stringify({ type: 'start_call', language: 'ta' }));
  });

  assert.equal(reply.type, 'error');
  assert.equal(reply.code, 'MISSING_API_KEY');
  ws.close();
});
