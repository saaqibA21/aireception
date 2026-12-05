import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sanitizeText } from './security.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_DATA_DIR = path.resolve(__dirname, '..', 'data');

function getDemoDbPath() {
  if (process.env.DEMO_DB_PATH) return process.env.DEMO_DB_PATH;
  if (process.env.VERCEL === '1') {
    return path.join(os.tmpdir(), 'demo-requests.json');
  }
  return path.join(LOCAL_DATA_DIR, 'demo-requests.json');
}

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

const KV_DEMO_KEY = 'kuraldesk:demo_requests:v1';
let writeQueue = Promise.resolve();

function serialize(fn) {
  const run = writeQueue.then(fn, fn);
  writeQueue = run.catch(() => {});
  return run;
}

async function readDemoDb() {
  const kv = getKvConfig();
  if (kv) {
    const res = await fetch(`${kv.url}/get/${encodeURIComponent(KV_DEMO_KEY)}`, {
      headers: { Authorization: `Bearer ${kv.token}` },
    });
    if (res.ok) {
      const payload = await res.json();
      if (payload.result) {
        return JSON.parse(payload.result);
      }
    }
    return { nextSequence: 101, requests: [] };
  }

  const dbPath = getDemoDbPath();
  await fs.mkdir(path.dirname(dbPath), { recursive: true });
  try {
    const raw = await fs.readFile(dbPath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === 'ENOENT') {
      return { nextSequence: 101, requests: [] };
    }
    throw err;
  }
}

async function writeDemoDb(db) {
  const kv = getKvConfig();
  if (kv) {
    await fetch(`${kv.url}/set/${encodeURIComponent(KV_DEMO_KEY)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${kv.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(JSON.stringify(db)),
    });
    return;
  }

  const dbPath = getDemoDbPath();
  await fs.mkdir(path.dirname(dbPath), { recursive: true });
  const tmpPath = `${dbPath}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  await fs.rename(tmpPath, dbPath);
}

export async function createDemoRequest(body = {}) {
  // Honeypot trap: if hidden "website" field is filled, pretend success without storing
  if (body.website && String(body.website).trim() !== '') {
    return {
      success: true,
      referenceId: 'DEMO-OK',
      message: 'Thank you! Our team will reach out shortly to schedule your demo.',
    };
  }

  const contactName = sanitizeText(body.contactName, 80);
  const businessName = sanitizeText(body.businessName, 100);
  const contactInfo = sanitizeText(body.contactInfo, 120);
  const businessType = sanitizeText(body.businessType || 'Clinic / Healthcare', 60);
  const languages = Array.isArray(body.languages)
    ? body.languages.map((l) => sanitizeText(l, 30)).filter(Boolean).slice(0, 5)
    : ['Tamil', 'English'];
  const notes = sanitizeText(body.notes, 400);

  if (!contactName || contactName.length < 2) {
    return { success: false, error: 'Please enter your name.' };
  }
  if (!businessName || businessName.length < 2) {
    return { success: false, error: 'Please enter your clinic or business name.' };
  }
  if (!contactInfo || contactInfo.length < 5) {
    return { success: false, error: 'Please provide a valid phone number or work email.' };
  }

  return serialize(async () => {
    const db = await readDemoDb();
    const referenceId = `DEMO-${db.nextSequence}`;
    db.nextSequence += 1;

    const record = {
      id: referenceId,
      contactName,
      businessName,
      contactInfo,
      businessType,
      languages,
      notes,
      createdAt: new Date().toISOString(),
    };

    db.requests.push(record);
    await writeDemoDb(db);

    if (process.env.DEMO_WEBHOOK_URL) {
      fetch(process.env.DEMO_WEBHOOK_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: `New AI Receptionist Demo Request (${referenceId}): ${contactName} from ${businessName} (${businessType}) — ${contactInfo}`,
          record,
        }),
      }).catch(() => {});
    }

    return {
      success: true,
      referenceId,
      message: `Demo request ${referenceId} received! Our team will contact you shortly to arrange your personalized walkthrough.`,
    };
  });
}

export async function listDemoRequestsCount() {
  const db = await readDemoDb();
  return db.requests.length;
}
