import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'clinic-tools-test-'));
process.env.CLINIC_DB_PATH = path.join(tempDir, 'clinic-db.json');

const { CLINIC_TOOL_DECLARATIONS, executeClinicTool } = await import(
  '../server/clinicTools.js'
);

test.after(async () => {
  await fs.rm(tempDir, { recursive: true, force: true });
});

test('CLINIC_TOOL_DECLARATIONS covers all supported clinic tools', async () => {
  const names = CLINIC_TOOL_DECLARATIONS.map((d) => d.name);
  assert.deepEqual(names, [
    'list_doctors',
    'check_availability',
    'book_appointment',
    'find_appointments',
    'reschedule_appointment',
    'cancel_appointment',
  ]);

  const docs = await executeClinicTool('list_doctors', {});
  assert.equal(docs.doctors.length, 4);

  const avail = await executeClinicTool('check_availability', {
    doctorQuery: 'Pediatrics',
    date: 'tomorrow',
  });
  assert.equal(avail.doctors.length, 1);
  const slot = avail.doctors[0].availableSlots[0].time24;

  const booked = await executeClinicTool('book_appointment', {
    patientName: 'Aravind',
    phone: '9876501234',
    doctorQuery: 'Pediatrics',
    date: 'tomorrow',
    time: slot,
    reason: 'Fever',
    language: 'ml',
  });
  assert.equal(booked.success, true);

  const found = await executeClinicTool('find_appointments', {
    phone: '9876501234',
  });
  assert.equal(found.count, 1);

  const unknown = await executeClinicTool('non_existent_tool', {});
  assert.equal(unknown.success, false);
});
