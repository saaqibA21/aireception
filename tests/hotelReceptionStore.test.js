import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'hotel-rec-test-'));
process.env.HOTEL_RECEPTION_DB_PATH = path.join(tempDir, 'hotel-reception-db.json');

const {
  bookHotelRoom,
  checkRoomAvailability,
  findReservations,
  listRoomTypes,
  modifyOrCancelReservation,
  requestGuestService,
} = await import('../server/hotelReceptionStore.js');
const { HOTEL_RECEPTION_TOOL_DECLARATIONS, executeHotelReceptionTool } = await import(
  '../server/hotelReceptionTools.js'
);

test.after(async () => {
  await fs.rm(tempDir, { recursive: true, force: true });
});

test('listRoomTypes and checkRoomAvailability return open rooms', async () => {
  const info = await listRoomTypes();
  assert.equal(info.roomTypes.length, 4);

  const avail = await checkRoomAvailability({
    roomQuery: 'Poolside Villa',
    checkInDate: 'tomorrow',
    guests: 2,
  });
  assert.equal(avail.success, true);
  assert.equal(avail.rooms.length, 1);
  assert.equal(avail.rooms[0].availableCount, 1);
});

test('bookHotelRoom, overlap check, modify, cancel, and guest service work', async () => {
  const booked = await bookHotelRoom({
    guestName: 'Vikram Aditya',
    phone: '9840123456',
    roomQuery: 'Poolside Villa',
    checkInDate: '2026-12-20',
    checkOutDate: '2026-12-22',
    guests: 2,
    specialRequests: 'Airport pickup',
    language: 'ta',
  });
  assert.equal(booked.success, true);
  assert.equal(booked.reservation.roomNumber, '401');
  assert.ok(booked.reservation.id.startsWith('RES-'));

  // Overlapping booking on the single Poolside Villa (401) must fail cleanly
  const overlap = await bookHotelRoom({
    guestName: 'Second Guest',
    phone: '9840999888',
    roomQuery: 'Poolside Villa',
    checkInDate: '2026-12-21',
    checkOutDate: '2026-12-23',
    guests: 2,
  });
  assert.equal(overlap.success, false);

  const found = await findReservations({ reservationId: booked.reservation.id });
  assert.equal(found.count, 1);

  const updated = await modifyOrCancelReservation({
    reservationId: booked.reservation.id,
    action: 'update_requests',
    specialRequests: 'Late check-out at 1 PM',
  });
  assert.equal(updated.success, true);
  assert.equal(updated.reservation.specialRequests, 'Late check-out at 1 PM');

  const srv = await requestGuestService({
    reservationId: booked.reservation.id,
    roomNumber: 'Room 401',
    serviceType: 'Airport Pickup',
    notes: 'Flight arrives 4 PM',
  });
  assert.equal(srv.success, true);
  assert.ok(srv.service.id.startsWith('SRV-'));

  const cancelled = await modifyOrCancelReservation({
    reservationId: booked.reservation.id,
    action: 'cancel',
  });
  assert.equal(cancelled.success, true);
  assert.equal(cancelled.reservation.status, 'cancelled');
});

test('HOTEL_RECEPTION_TOOL_DECLARATIONS covers all 6 front-desk tools', async () => {
  assert.deepEqual(
    HOTEL_RECEPTION_TOOL_DECLARATIONS.map((t) => t.name),
    [
      'list_room_types',
      'check_room_availability',
      'book_hotel_room',
      'find_reservations',
      'modify_or_cancel_reservation',
      'request_guest_service',
    ]
  );

  const rooms = await executeHotelReceptionTool('list_room_types', {});
  assert.equal(rooms.roomTypes.length, 4);
});
