import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureLocation, validateLocation } from '../location.mjs';
test('captures real coordinates including zero without inventing a postal code', () => {
  assert.deepEqual(captureLocation({ latitude: 0, longitude: 0, accuracy: 12 }), { gpsLatitude: 0, gpsLongitude: 0, gpsAccuracy: 12 });
});
test('accepts either a manually entered GPS code or a complete valid current location', () => {
  assert.doesNotThrow(() => validateLocation({ gpsAddress: 'GA-123-4567' }));
  assert.doesNotThrow(() => validateLocation({ gpsLatitude: 5.5, gpsLongitude: -0.2 }));
  for (const data of [{}, { gpsLatitude: 0 }, { gpsLatitude: NaN, gpsLongitude: 0 }, { gpsLatitude: 91, gpsLongitude: 0 }]) assert.throws(() => validateLocation(data));
});
test('rejects invalid browser location readings', () => {
  for (const coords of [{ latitude: 91, longitude: 0, accuracy: 1 }, { latitude: 0, longitude: 181, accuracy: 1 }, { latitude: 0, longitude: 0, accuracy: -1 }]) assert.throws(() => captureLocation(coords));
});
