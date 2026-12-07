import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeDate } from './clinicStore.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_DATA_DIR = path.resolve(__dirname, '..', 'data');
const KV_HOTEL_RECEPTION_KEY = 'kuraldesk:hotel_reception_db:v1';

function getDbPath() {
  if (process.env.HOTEL_RECEPTION_DB_PATH) return process.env.HOTEL_RECEPTION_DB_PATH;
  if (process.env.VERCEL === '1') {
    return path.join(os.tmpdir(), 'hotel-reception-db.json');
  }
  return path.join(LOCAL_DATA_DIR, 'hotel-reception-db.json');
}

function getKvConfig() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url, token } : null;
}

export const ROOM_TYPES = [
  {
    id: 'room-deluxe',
    name: 'Deluxe AC Room',
    nameTa: 'டீலக்ஸ் ஏசி அறை',
    nameMl: 'ഡീലക്സ് എസി റൂം',
    bedType: 'Queen Bed',
    maxGuests: 2,
    view: 'Garden & City View',
    amenities: ['Complimentary Breakfast', 'High-Speed Wi-Fi', 'Smart TV', 'Work Desk'],
    roomNumbers: ['101', '102', '103'],
  },
  {
    id: 'room-executive',
    name: 'Executive Balcony Suite',
    nameTa: 'எக்ஸிகியூட்டிவ் பால்கனி சூட்',
    nameMl: 'എക്സിക്യൂട്ടീവ് ബാൽക്കണി സ്യൂട്ട്',
    bedType: 'King Bed',
    maxGuests: 3,
    view: 'Courtyard Balcony',
    amenities: ['Breakfast Included', 'Private Balcony', 'Airport Transfer Discount', 'Wi-Fi'],
    roomNumbers: ['201', '202'],
  },
  {
    id: 'room-family',
    name: 'Family Heritage Suite',
    nameTa: 'ஃபேமிலி ஹெரிடேஜ் சூட்',
    nameMl: 'ഫാമിലി ഹെറിറ്റേജ് സ്യൂട്ട്',
    bedType: '2 Queen Beds',
    maxGuests: 4,
    view: 'Heritage Courtyard',
    amenities: ['Breakfast for 4', 'Separate Living Lounge', 'Kids Play Kit', 'Wi-Fi'],
    roomNumbers: ['301', '302'],
  },
  {
    id: 'room-villa',
    name: 'Poolside Villa Cottage',
    nameTa: 'பூல்சைடு வில்லா',
    nameMl: 'പൂൾസൈഡ് വില്ല',
    bedType: 'King Bed',
    maxGuests: 3,
    view: 'Private Pool Patio',
    amenities: ['Breakfast & Evening Tea', 'Private Patio', 'Priority Early Check-In', 'Wi-Fi'],
    roomNumbers: ['401'],
  },
];

function addDays(dateStr, days) {
  const base = new Date(`${dateStr}T00:00:00Z`);
  base.setUTCDate(base.getUTCDate() + days);
  return base.toISOString().slice(0, 10);
}

function createInitialDb() {
  const today = normalizeDate('today');
  const tomorrow = normalizeDate('tomorrow');
  return {
    nextReservationSeq: 303,
    nextServiceSeq: 502,
    reservations: [
      {
        id: 'RES-301',
        guestName: 'Arjun Krishnan',
        phone: '9840223344',
        roomTypeId: 'room-deluxe',
        roomTypeName: 'Deluxe AC Room',
        roomNumber: '101',
        checkInDate: today,
        checkOutDate: addDays(today, 2),
        guests: 2,
        specialRequests: 'Vegetarian breakfast preference',
        language: 'ta',
        status: 'confirmed',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'RES-302',
        guestName: 'Lakshmi Menon',
        phone: '9895667788',
        roomTypeId: 'room-family',
        roomTypeName: 'Family Heritage Suite',
        roomNumber: '301',
        checkInDate: tomorrow,
        checkOutDate: addDays(tomorrow, 3),
        guests: 4,
        specialRequests: 'Airport pickup at 3 PM',
        language: 'ml',
        status: 'confirmed',
        createdAt: new Date().toISOString(),
      },
    ],
    services: [
      {
        id: 'SRV-501',
        reservationId: 'RES-301',
        roomNumber: 'Room 101',
        serviceType: 'Extra Pillows & Towels',
        notes: 'Deliver by 7:30 PM',
        status: 'open',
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
    const res = await fetch(`${kv.url}/get/${encodeURIComponent(KV_HOTEL_RECEPTION_KEY)}`, {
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
    await fetch(`${kv.url}/set/${encodeURIComponent(KV_HOTEL_RECEPTION_KEY)}`, {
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

export function resolveRoomType(query) {
  if (!query) return null;
  const raw = String(query).trim();
  const q = raw.toLowerCase();
  return (
    ROOM_TYPES.find((r) => r.id.toLowerCase() === q) ||
    ROOM_TYPES.find((r) => r.name.toLowerCase() === q) ||
    ROOM_TYPES.find((r) => r.name.toLowerCase().includes(q)) ||
    ROOM_TYPES.find((r) => q.includes('deluxe') && r.id === 'room-deluxe') ||
    ROOM_TYPES.find((r) => (q.includes('executive') || q.includes('balcony')) && r.id === 'room-executive') ||
    ROOM_TYPES.find((r) => (q.includes('family') || q.includes('heritage')) && r.id === 'room-family') ||
    ROOM_TYPES.find((r) => (q.includes('villa') || q.includes('pool')) && r.id === 'room-villa') ||
    ROOM_TYPES.find((r) => r.nameTa.includes(raw) || r.nameMl.includes(raw)) ||
    null
  );
}

function datesOverlap(startA, endA, startB, endB) {
  return startA < endB && startB < endA;
}

export async function listRoomTypes() {
  return {
    checkInPolicy: '2:00 PM',
    checkOutPolicy: '11:00 AM',
    facilities: [
      '24/7 Front Desk',
      'Complimentary Valet Parking',
      'Airport Shuttle (on request)',
      'Anbu Chettinad Dining & Room Service',
    ],
    roomTypes: ROOM_TYPES,
  };
}

export async function checkRoomAvailability({
  roomQuery,
  checkInDate,
  checkOutDate,
  guests = 1,
} = {}) {
  const start = normalizeDate(checkInDate || 'today');
  const end = checkOutDate ? normalizeDate(checkOutDate) : addDays(start, 1);
  if (end <= start) {
    return { success: false, error: 'Check-out date must be after check-in date.' };
  }

  const db = await readDb();
  const guestCount = Math.max(1, Number(guests || 1));
  const matched = roomQuery ? resolveRoomType(roomQuery) : null;
  const candidates = matched
    ? [matched]
    : ROOM_TYPES.filter((r) => r.maxGuests >= guestCount);

  const available = candidates.map((room) => {
    const occupied = new Set(
      db.reservations
        .filter(
          (res) =>
            res.status === 'confirmed' &&
            res.roomTypeId === room.id &&
            datesOverlap(start, end, res.checkInDate, res.checkOutDate)
        )
        .map((res) => res.roomNumber)
    );
    const openRooms = room.roomNumbers.filter((num) => !occupied.has(num));
    return {
      roomTypeId: room.id,
      roomTypeName: room.name,
      nameTa: room.nameTa,
      nameMl: room.nameMl,
      bedType: room.bedType,
      maxGuests: room.maxGuests,
      view: room.view,
      amenities: room.amenities,
      availableCount: openRooms.length,
      availableRoomNumbers: openRooms,
    };
  });

  return {
    success: true,
    checkInDate: start,
    checkOutDate: end,
    guests: guestCount,
    rooms: available,
  };
}

export async function bookHotelRoom({
  guestName,
  phone,
  roomQuery = 'Deluxe AC Room',
  checkInDate,
  checkOutDate,
  guests = 2,
  specialRequests = '',
  language = 'ta',
} = {}) {
  return serialize(async () => {
    if (!guestName || !String(guestName).trim()) {
      return { success: false, error: 'Guest name is required.' };
    }
    const cleanPhone = String(phone || '').replace(/\D/g, '');
    if (cleanPhone.length < 7) {
      return { success: false, error: 'Valid phone number (at least 7 digits) is required.' };
    }

    const room = resolveRoomType(roomQuery);
    if (!room) {
      return {
        success: false,
        error: `Room type "${roomQuery}" not found. Available types: ${ROOM_TYPES.map((r) => r.name).join(', ')}`,
      };
    }

    const guestCount = Math.max(1, Number(guests || 1));
    if (guestCount > room.maxGuests) {
      return {
        success: false,
        error: `${room.name} accommodates up to ${room.maxGuests} guests. Recommend Family Heritage Suite (up to 4 guests).`,
      };
    }

    const start = normalizeDate(checkInDate || 'today');
    const end = checkOutDate ? normalizeDate(checkOutDate) : addDays(start, 1);
    if (end <= start) {
      return { success: false, error: 'Check-out date must be after check-in date.' };
    }

    const db = await readDb();
    const occupied = new Set(
      db.reservations
        .filter(
          (res) =>
            res.status === 'confirmed' &&
            res.roomTypeId === room.id &&
            datesOverlap(start, end, res.checkInDate, res.checkOutDate)
        )
        .map((res) => res.roomNumber)
    );

    const assignedRoom = room.roomNumbers.find((num) => !occupied.has(num));
    if (!assignedRoom) {
      return {
        success: false,
        error: `No ${room.name} rooms are available from ${start} to ${end}. Please check other room types.`,
      };
    }

    const id = `RES-${db.nextReservationSeq}`;
    db.nextReservationSeq += 1;

    const reservation = {
      id,
      guestName: String(guestName).trim().slice(0, 80),
      phone: cleanPhone,
      roomTypeId: room.id,
      roomTypeName: room.name,
      roomNumber: assignedRoom,
      checkInDate: start,
      checkOutDate: end,
      guests: guestCount,
      specialRequests: String(specialRequests || '').trim().slice(0, 200),
      language,
      status: 'confirmed',
      createdAt: new Date().toISOString(),
    };

    db.reservations.push(reservation);
    await writeDb(db);

    return {
      success: true,
      reservation,
      message: `Reservation ${id} confirmed! ${room.name} (Room ${assignedRoom}) for ${reservation.guestName} from ${start} to ${end} (${guestCount} guests).`,
    };
  });
}

export async function findReservations({ phone, reservationId, guestName } = {}) {
  const db = await readDb();
  const cleanId = reservationId ? String(reservationId).trim().toUpperCase() : '';
  const cleanPhone = phone ? String(phone).replace(/\D/g, '') : '';
  const cleanName = guestName ? String(guestName).trim().toLowerCase() : '';

  const matches = db.reservations.filter((r) => {
    if (cleanId && r.id.toUpperCase() === cleanId) return true;
    if (cleanPhone && r.phone.replace(/\D/g, '').endsWith(cleanPhone.slice(-8))) return true;
    if (cleanName && r.guestName.toLowerCase().includes(cleanName)) return true;
    return false;
  });

  return { count: matches.length, reservations: matches };
}

export async function modifyOrCancelReservation({
  reservationId,
  action = 'update_requests',
  newCheckInDate,
  newCheckOutDate,
  specialRequests,
} = {}) {
  return serialize(async () => {
    const db = await readDb();
    const cleanId = String(reservationId || '').trim().toUpperCase();
    const idx = db.reservations.findIndex(
      (r) => r.id.toUpperCase() === cleanId && r.status === 'confirmed'
    );
    if (idx === -1) {
      return { success: false, error: `Active reservation ${reservationId} not found.` };
    }

    const resItem = db.reservations[idx];

    if (action === 'cancel') {
      resItem.status = 'cancelled';
      resItem.cancelledAt = new Date().toISOString();
      await writeDb(db);
      return {
        success: true,
        reservation: resItem,
        message: `Reservation ${resItem.id} for ${resItem.guestName} has been cancelled.`,
      };
    }

    if (action === 'update_dates') {
      const start = newCheckInDate ? normalizeDate(newCheckInDate) : resItem.checkInDate;
      const end = newCheckOutDate ? normalizeDate(newCheckOutDate) : addDays(start, 1);
      if (end <= start) {
        return { success: false, error: 'Check-out date must be after check-in date.' };
      }

      const room = resolveRoomType(resItem.roomTypeId);
      const occupied = new Set(
        db.reservations
          .filter(
            (other) =>
              other.id !== resItem.id &&
              other.status === 'confirmed' &&
              other.roomTypeId === room.id &&
              datesOverlap(start, end, other.checkInDate, other.checkOutDate)
          )
          .map((other) => other.roomNumber)
      );

      const newRoom = !occupied.has(resItem.roomNumber)
        ? resItem.roomNumber
        : room.roomNumbers.find((n) => !occupied.has(n));

      if (!newRoom) {
        return {
          success: false,
          error: `No ${room.name} available for ${start} to ${end}.`,
        };
      }

      resItem.checkInDate = start;
      resItem.checkOutDate = end;
      resItem.roomNumber = newRoom;
    }

    if (specialRequests) {
      resItem.specialRequests = String(specialRequests).trim().slice(0, 200);
    }

    resItem.updatedAt = new Date().toISOString();
    await writeDb(db);

    return {
      success: true,
      reservation: resItem,
      message: `Reservation ${resItem.id} updated (${resItem.checkInDate} to ${resItem.checkOutDate}, Room ${resItem.roomNumber}).`,
    };
  });
}

export async function requestGuestService({
  reservationId,
  roomNumber = 'Front Desk',
  serviceType,
  notes = '',
} = {}) {
  return serialize(async () => {
    if (!serviceType || !String(serviceType).trim()) {
      return { success: false, error: 'Please specify the service requested.' };
    }
    const db = await readDb();
    const id = `SRV-${db.nextServiceSeq}`;
    db.nextServiceSeq += 1;

    const service = {
      id,
      reservationId: reservationId ? String(reservationId).trim().toUpperCase() : '',
      roomNumber: String(roomNumber || 'Front Desk').trim().slice(0, 32),
      serviceType: String(serviceType).trim().slice(0, 80),
      notes: String(notes || '').trim().slice(0, 180),
      status: 'open',
      createdAt: new Date().toISOString(),
    };

    db.services.push(service);
    await writeDb(db);

    return {
      success: true,
      service,
      message: `Service request ${id} (${service.serviceType}) logged for ${service.roomNumber}. Housekeeping/concierge will attend shortly.`,
    };
  });
}

export async function getAllReservations() {
  const db = await readDb();
  return db.reservations
    .slice()
    .sort((a, b) => a.checkInDate.localeCompare(b.checkInDate));
}

export async function getAllGuestServices() {
  const db = await readDb();
  return db.services.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
