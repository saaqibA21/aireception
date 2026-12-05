import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMeetLaunchToken,
  validateGoogleMeetUrl,
  verifyMeetLaunchToken,
} from '../server/recallMeet.js';

test('validateGoogleMeetUrl accepts valid Meet URLs and rejects invalid/non-Meet URLs', () => {
  const ok = validateGoogleMeetUrl('https://meet.google.com/abc-defg-hij?authuser=0');
  assert.equal(ok.valid, true);
  assert.equal(ok.normalizedUrl, 'https://meet.google.com/abc-defg-hij');

  assert.equal(validateGoogleMeetUrl('http://meet.google.com/abc-defg-hij').valid, false);
  assert.equal(validateGoogleMeetUrl('https://evil.example.com/abc-defg-hij').valid, false);
  assert.equal(validateGoogleMeetUrl('https://meet.google.com/').valid, false);
});

test('createMeetLaunchToken and verifyMeetLaunchToken sign and verify payloads securely', () => {
  const token = createMeetLaunchToken({
    language: 'ta',
    voice: 'Kore',
    model: 'gemini-4-live',
    botName: 'Meera AI',
  });
  const verified = verifyMeetLaunchToken(token);
  assert.equal(verified.valid, true);
  assert.equal(verified.payload.language, 'ta');
  assert.equal(verified.payload.botName, 'Meera AI');

  // Tampering with token must fail verification
  const tampered = `${token.slice(0, -2)}xx`;
  assert.equal(verifyMeetLaunchToken(tampered).valid, false);
});
