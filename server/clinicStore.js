import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '..', 'data');
const KV_CLINIC_KEY = 'kuraldesk:clinic_db:v1';

function getDbPath() {
  if (process.env.CLINIC_DB_PATH) return process.env.CLINIC_DB_PATH;
  if (process.env.VERCEL === '1') {
    return path.join(os.tmpdir(), 'clinic-db.json');
  }
  return path.join(DATA_DIR, 'clinic-db.json');
}

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

export const DOCTORS = [
  {
    id: 'dr-kavitha',
    name: 'Dr. Kavitha Ramanathan',
    nameTa: 'டாக்டர் கவிதா ராமநாதன்',
    nameMl: 'ഡോ. കവിത രാമനാഥൻ',
    specialty: 'General Medicine',
    specialtyTa: 'பொது மருத்துவம்',
    specialtyMl: 'ജനറൽ മെഡിസിൻ',
    languages: ['Tamil', 'English'],
    feeInr: 500,
    slots: [
      '09:00', '09:30', '10:00', '10:30', '11:00', '11:30',
      '14:00', '14:30', '15:00', '15:30', '16:00', '16:30',
      '17:30', '18:00', '18:30', '19:00',
    ],
  },
  {
    id: 'dr-arun',
    name: 'Dr. Arunachalam S.',
    nameTa: 'டாக்டர் அருணாச்சலம்',
    nameMl: 'ഡോ. അരുണാചലം',
    specialty: 'Dental & Oral Surgery',
    specialtyTa: 'பல் மருத்துவம்',
    specialtyMl: 'ദന്തചികിത്സ',
    languages: ['Tamil', 'English', 'Malayalam'],
    feeInr: 600,
    slots: [
      '09:30', '10:00', '10:30', '11:00', '11:30', '12:00',
      '15:00', '15:30', '16:00', '16:30', '17:00', '18:00', '18:30',
    ],
  },
  {
    id: 'dr-meenakshi',
    name: 'Dr. Meenakshi Nair',
    nameTa: 'டாக்டர் மீனாட்சி நாயர்',
    nameMl: 'ഡോ. മീനാക്ഷി നായർ',
    specialty: 'Pediatrics & Family Care',
    specialtyTa: 'குழந்தை நல மருத்துவம்',
    specialtyMl: 'പീഡിയാട്രിക്സ് & ഫാമിലി കെയർ',
    languages: ['Malayalam', 'Tamil', 'English'],
    feeInr: 550,
    slots: [
      '09:00', '09:30', '10:00', '10:30', '11:30', '12:00',
      '16:00', '16:30', '17:00', '17:30', '18:00', '19:00', '19:30',
    ],
  },
  {
    id: 'dr-karthik',
    name: 'Dr. Karthik Subramanian',
    nameTa: 'டாக்டர் கார்த்திக் சுப்ரமணியன்',
    nameMl: 'ഡോ. കാർത്തിക് സുബ്രഹ്മണ്യൻ',
    specialty: 'Orthopedics & Physio',
    specialtyTa: 'எலும்பியல் மருத்துவம்',
    specialtyMl: 'ഓർത്തോപീഡിക്സ്',
    languages: ['Tamil', 'English'],
    feeInr: 700,
    slots: [
      '10:00', '10:30', '11:00', '11:30', '12:00',
      '15:30', '16:00', '16:30', '17:00', '17:30',
    ],
  },
];

function getTodayDateString() {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function createInitialDb() {
  const today = getTodayDateString();
  return {
    nextSequence: 1004,
    appointments: [
      {
        id: 'APT-1001',
        patientName: 'Senthil Kumar',
        phone: '9840112233',
        doctorId: 'dr-kavitha',
        doctorName: 'Dr. Kavitha Ramanathan',
        specialty: 'General Medicine',
        date: today,
        time: '10:00',
        reason: 'Fever and throat checkup',
        language: 'ta',
        status: 'confirmed',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'APT-1002',
        patientName: 'Anjali Menon',
        phone: '9895445566',
        doctorId: 'dr-meenakshi',
        doctorName: 'Dr. Meenakshi Nair',
        specialty: 'Pediatrics & Family Care',
        date: today,
        time: '11:30',
        reason: 'Child vaccination consultation',
        language: 'ml',
        status: 'confirmed',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'APT-1003',
        patientName: 'Praveen Raj',
        phone: '9790778899',
        doctorId: 'dr-arun',
        doctorName: 'Dr. Arunachalam S.',
        specialty: 'Dental & Oral Surgery',
        date: today,
        time: '16:00',
        reason: 'Toothache and scaling',
        language: 'en',
        status: 'confirmed',
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

let writeQueue = Promise.resolve();

function serialize(fn) {
  const run = writeQueue.then(fn, fn);
  writeQueue = run.catch(() => {});
  return run;
}

async function readDb() {
  const kv = getKvConfig();
  if (kv) {
    const res = await fetch(`${kv.url}/get/${encodeURIComponent(KV_CLINIC_KEY)}`, {
      headers: { Authorization: `Bearer ${kv.token}` },
    });
    if (res.ok) {
      const payload = await res.json();
      if (payload.result) {
        return JSON.parse(payload.result);
      }
    }
    const initial = createInitialDb();
    await writeDb(initial);
    return initial;
  }

  const dbPath = getDbPath();
  await fs.mkdir(path.dirname(dbPath), { recursive: true });
  try {
    const raw = await fs.readFile(dbPath, 'utf8');
    return JSON.parse(raw);
  } catch (err) {
    if (err.code === 'ENOENT') {
      const initial = createInitialDb();
      await writeDb(initial);
      return initial;
    }
    throw err;
  }
}

async function writeDb(db) {
  const kv = getKvConfig();
  if (kv) {
    await fetch(`${kv.url}/set/${encodeURIComponent(KV_CLINIC_KEY)}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${kv.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(JSON.stringify(db)),
    });
    return;
  }

  const dbPath = getDbPath();
  await fs.mkdir(path.dirname(dbPath), { recursive: true });
  const tmpPath = `${dbPath}.tmp`;
  await fs.writeFile(tmpPath, JSON.stringify(db, null, 2), 'utf8');
  await fs.rename(tmpPath, dbPath);
}

export function resolveDoctor(query) {
  if (!query) return null;
  const q = String(query).trim().toLowerCase();
  return (
    DOCTORS.find((d) => d.id.toLowerCase() === q) ||
    DOCTORS.find((d) => d.name.toLowerCase().includes(q)) ||
    DOCTORS.find((d) => d.specialty.toLowerCase().includes(q)) ||
    DOCTORS.find((d) => d.nameTa.includes(query) || d.nameMl.includes(query)) ||
    DOCTORS.find((d) => d.specialtyTa.includes(query) || d.specialtyMl.includes(query)) ||
    null
  );
}

export function normalizeDate(input) {
  if (!input) return getTodayDateString();
  const str = String(input).trim().toLowerCase();
  const base = new Date();
  if (str === 'today' || str === 'இன்று' || str === 'ഇന്ന്') {
    return getTodayDateString();
  }
  if (str === 'tomorrow' || str === 'நாளை' || str === 'നാളെ') {
    const t = new Date(base.getTime() + 86400000);
    return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(t.getDate()).padStart(2, '0')}`;
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return str;
  }
  const parsed = new Date(input);
  if (!Number.isNaN(parsed.getTime())) {
    return `${parsed.getFullYear()}-${String(parsed.getMonth() + 1).padStart(2, '0')}-${String(parsed.getDate()).padStart(2, '0')}`;
  }
  return getTodayDateString();
}

export function normalizeTime(input) {
  if (!input) return null;
  const str = String(input).trim().toLowerCase();
  // Match HH:MM (24h) or H:MM am/pm or H am/pm
  const amPmMatch = str.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/);
  if (amPmMatch) {
    let hour = Number(amPmMatch[1]);
    const min = Number(amPmMatch[2] || '0');
    const period = amPmMatch[3];
    if (period === 'pm' && hour < 12) hour += 12;
    if (period === 'am' && hour === 12) hour = 0;
    return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
  const h24Match = str.match(/^(\d{1,2}):(\d{2})$/);
  if (h24Match) {
    const hour = Number(h24Match[1]);
    const min = Number(h24Match[2]);
    if (hour >= 0 && hour <= 23 && min >= 0 && min <= 59) {
      return `${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
    }
  }
  return null;
}

export function formatTime12h(hhmm) {
  const [hStr, mStr] = hhmm.split(':');
  let h = Number(hStr);
  const suffix = h >= 12 ? 'PM' : 'AM';
  if (h === 0) h = 12;
  else if (h > 12) h -= 12;
  return `${h}:${mStr} ${suffix}`;
}

export async function listDoctors() {
  return DOCTORS.map((d) => ({
    id: d.id,
    name: d.name,
    nameTa: d.nameTa,
    nameMl: d.nameMl,
    specialty: d.specialty,
    specialtyTa: d.specialtyTa,
    specialtyMl: d.specialtyMl,
    languages: d.languages,
    feeInr: d.feeInr,
  }));
}

export async function checkAvailability({ doctorQuery, date }) {
  const targetDate = normalizeDate(date);
  const db = await readDb();
  const activeBookings = db.appointments.filter(
    (a) => a.date === targetDate && a.status === 'confirmed'
  );

  const matched = doctorQuery ? resolveDoctor(doctorQuery) : null;
  const targetDoctors = matched ? [matched] : DOCTORS;

  const availability = targetDoctors.map((doc) => {
    const bookedTimes = new Set(
      activeBookings.filter((b) => b.doctorId === doc.id).map((b) => b.time)
    );
    const availableSlots = doc.slots.filter((s) => !bookedTimes.has(s));
    return {
      doctorId: doc.id,
      doctorName: doc.name,
      specialty: doc.specialty,
      languages: doc.languages,
      feeInr: doc.feeInr,
      date: targetDate,
      availableSlots: availableSlots.map((s) => ({
        time24: s,
        time12: formatTime12h(s),
      })),
      bookedCount: bookedTimes.size,
    };
  });

  return {
    date: targetDate,
    doctors: availability,
  };
}

export async function getAllAppointments({ date } = {}) {
  const db = await readDb();
  let items = db.appointments;
  if (date) {
    const d = normalizeDate(date);
    items = items.filter((a) => a.date === d);
  }
  return items
    .slice()
    .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`));
}

export async function findAppointments({ phone, appointmentId, patientName }) {
  const db = await readDb();
  const cleanPhone = phone ? String(phone).replace(/\D/g, '') : '';
  const cleanId = appointmentId ? String(appointmentId).trim().toUpperCase() : '';
  const cleanName = patientName ? String(patientName).trim().toLowerCase() : '';

  const matches = db.appointments.filter((a) => {
    if (cleanId && a.id.toUpperCase() === cleanId) return true;
    if (cleanPhone && a.phone.replace(/\D/g, '').endsWith(cleanPhone.slice(-8))) return true;
    if (cleanName && a.patientName.toLowerCase().includes(cleanName)) return true;
    return false;
  });

  return { count: matches.length, appointments: matches };
}

export async function bookAppointment({
  patientName,
  phone,
  doctorQuery,
  date,
  time,
  reason = 'General consultation',
  language = 'ta',
}) {
  return serialize(async () => {
    if (!patientName || !String(patientName).trim()) {
      return { success: false, error: 'Patient name is required.' };
    }
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    if (cleanPhone.length < 7) {
      return { success: false, error: 'Valid phone number (at least 7 digits) is required.' };
    }

    const doc = resolveDoctor(doctorQuery);
    if (!doc) {
      return {
        success: false,
        error: `Doctor or department "${doctorQuery}" not found. Available doctors: ${DOCTORS.map((d) => `${d.name} (${d.specialty})`).join(', ')}`,
      };
    }

    const targetDate = normalizeDate(date);
    const targetTime = normalizeTime(time);
    if (!targetTime) {
      return {
        success: false,
        error: `Could not understand time "${time}". Please provide a time like "10:30" or "4:00 PM".`,
      };
    }

    const db = await readDb();
    const bookedForDoc = db.appointments.filter(
      (a) => a.doctorId === doc.id && a.date === targetDate && a.status === 'confirmed'
    );
    const bookedTimes = new Set(bookedForDoc.map((a) => a.time));

    if (!doc.slots.includes(targetTime)) {
      const openSlots = doc.slots.filter((s) => !bookedTimes.has(s)).map(formatTime12h);
      return {
        success: false,
        error: `${doc.name} does not have a ${formatTime12h(targetTime)} slot. Available slots on ${targetDate}: ${openSlots.join(', ') || 'None'}`,
      };
    }

    if (bookedTimes.has(targetTime)) {
      const openSlots = doc.slots.filter((s) => !bookedTimes.has(s)).map(formatTime12h);
      return {
        success: false,
        error: `The ${formatTime12h(targetTime)} slot with ${doc.name} on ${targetDate} is already booked. Available slots: ${openSlots.join(', ') || 'None'}`,
      };
    }

    const id = `APT-${db.nextSequence}`;
    db.nextSequence += 1;

    const appointment = {
      id,
      patientName: String(patientName).trim(),
      phone: cleanPhone,
      doctorId: doc.id,
      doctorName: doc.name,
      specialty: doc.specialty,
      date: targetDate,
      time: targetTime,
      time12: formatTime12h(targetTime),
      reason: String(reason || 'Consultation').trim(),
      language,
      status: 'confirmed',
      createdAt: new Date().toISOString(),
    };

    db.appointments.push(appointment);
    await writeDb(db);

    return {
      success: true,
      appointment,
      message: `Appointment ${id} confirmed with ${doc.name} on ${targetDate} at ${formatTime12h(targetTime)}. Consultation fee: Rs. ${doc.feeInr}.`,
    };
  });
}

export async function cancelAppointment({ appointmentId, phone }) {
  return serialize(async () => {
    const db = await readDb();
    const cleanId = appointmentId ? String(appointmentId).trim().toUpperCase() : '';
    const cleanPhone = phone ? String(phone).replace(/\D/g, '') : '';

    const idx = db.appointments.findIndex((a) => {
      if (a.status === 'cancelled') return false;
      if (cleanId && a.id.toUpperCase() === cleanId) return true;
      if (!cleanId && cleanPhone && a.phone.replace(/\D/g, '').endsWith(cleanPhone.slice(-8))) {
        return true;
      }
      return false;
    });

    if (idx === -1) {
      return { success: false, error: 'No active matching appointment found to cancel.' };
    }

    db.appointments[idx].status = 'cancelled';
    db.appointments[idx].cancelledAt = new Date().toISOString();
    await writeDb(db);

    return {
      success: true,
      appointment: db.appointments[idx],
      message: `Appointment ${db.appointments[idx].id} for ${db.appointments[idx].patientName} has been cancelled.`,
    };
  });
}

export async function rescheduleAppointment({ appointmentId, newDate, newTime }) {
  return serialize(async () => {
    const db = await readDb();
    const cleanId = String(appointmentId || '').trim().toUpperCase();
    const idx = db.appointments.findIndex(
      (a) => a.id.toUpperCase() === cleanId && a.status === 'confirmed'
    );
    if (idx === -1) {
      return { success: false, error: `Confirmed appointment ${appointmentId} not found.` };
    }

    const existing = db.appointments[idx];
    const doc = resolveDoctor(existing.doctorId);
    const targetDate = normalizeDate(newDate || existing.date);
    const targetTime = normalizeTime(newTime);
    if (!targetTime || !doc.slots.includes(targetTime)) {
      return {
        success: false,
        error: `Invalid slot "${newTime}" for ${doc.name}. Valid slots: ${doc.slots.map(formatTime12h).join(', ')}`,
      };
    }

    const conflict = db.appointments.some(
      (a) =>
        a.id !== existing.id &&
        a.doctorId === doc.id &&
        a.date === targetDate &&
        a.time === targetTime &&
        a.status === 'confirmed'
    );
    if (conflict) {
      return {
        success: false,
        error: `Slot ${formatTime12h(targetTime)} on ${targetDate} is already taken.`,
      };
    }

    existing.date = targetDate;
    existing.time = targetTime;
    existing.time12 = formatTime12h(targetTime);
    existing.updatedAt = new Date().toISOString();
    await writeDb(db);

    return {
      success: true,
      appointment: existing,
      message: `Appointment ${existing.id} rescheduled to ${targetDate} at ${formatTime12h(targetTime)}.`,
    };
  });
}
