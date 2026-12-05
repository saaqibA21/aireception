import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'clinic-test-'));
process.env.CLINIC_DB_PATH = path.join(tempDir, 'clinic-db.json');

const {
  bookAppointment,
  cancelAppointment,
  checkAvailability,
  findAppointments,
  listDoctors,
  normalizeDate,
  normalizeTime,
  rescheduleAppointment,
} = await import('../server/clinicStore.js');

test.after(async () => {
  await fs.rm(tempDir, { recursive: true, force: true });
});

test('normalizeTime parses 12h and 24h strings', () => {
  assert.equal(normalizeTime('10:30'), '10:30');
  assert.equal(normalizeTime('4:00 PM'), '16:00');
  assert.equal(normalizeTime('9:30 am'), '09:30');
  assert.equal(normalizeTime('12 pm'), '12:00');
});

test('listDoctors returns all four clinic doctors', async () => {
  const docs = await listDoctors();
  assert.equal(docs.length, 4);
  assert.ok(docs.some((d) => d.specialty.includes('Dental')));
});

test('checkAvailability and full booking lifecycle work', async () => {
  const tomorrow = normalizeDate('tomorrow');
  const avail = await checkAvailability({ doctorQuery: 'Dental', date: tomorrow });
  assert.equal(avail.date, tomorrow);
  assert.equal(avail.doctors.length, 1);
  const firstSlot = avail.doctors[0].availableSlots[0].time24;

  const booked = await bookAppointment({
    patientName: 'Test Patient',
    phone: '9876543210',
    doctorQuery: 'Dental',
    date: tomorrow,
    time: firstSlot,
    reason: 'Routine checkup',
    language: 'ta',
  });
  assert.equal(booked.success, true);
  assert.ok(booked.appointment.id.startsWith('APT-'));

  const found = await findAppointments({ appointmentId: booked.appointment.id });
  assert.equal(found.count, 1);

  const rescheduled = await rescheduleAppointment({
    appointmentId: booked.appointment.id,
    newDate: tomorrow,
    newTime: '18:00',
  });
  assert.equal(rescheduled.success, true);
  assert.equal(rescheduled.appointment.time, '18:00');

  const cancelled = await cancelAppointment({ appointmentId: booked.appointment.id });
  assert.equal(cancelled.success, true);
  assert.equal(cancelled.appointment.status, 'cancelled');
});
