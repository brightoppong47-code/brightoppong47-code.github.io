import { test } from 'node:test';
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { sendApplication, submissionKey, validateApplication } from '../api.mjs';

const data = () => ({ requestId: webcrypto.randomUUID(), fullName: 'Kojo Driver', phone: '0541234567', businessName: '', vehicleType: 'Taxi', vehicleNumber: 'GW 1234-26', location: 'Swedru', gpsAddress: 'GA-123-4567', creditAmount: 200, fuelFrequency: 'Daily', notes: '', consent: true, verificationConsent: true, selfieDataUrl: 'test-selfie', companyWebsite: '' });
const config = { convexUrl: 'https://example.convex.cloud', applicationsEnabled: true };

test('requires identity, location, selfie, consent and valid money before sending', () => {
  for (const change of [{ fullName: '' }, { consent: false }, { verificationConsent: false }, { selfieDataUrl: '' }, { gpsAddress: '' }, { creditAmount: -1 }, { creditAmount: 1.234 }, { companyWebsite: 'spam' }]) assert.throws(() => validateApplication({ ...data(), ...change }));
  assert.doesNotThrow(() => validateApplication({ ...data(), gpsAddress: '', gpsLatitude: 5.5, gpsLongitude: -0.2 }));
});

test('calls only the Convex intake action and returns a verified reference', async () => {
  const payload = data(); let calls = 0;
  const reference = await sendApplication(payload, config, async (url, options) => {
    calls++; assert.equal(url, 'https://example.convex.cloud/api/action');
    assert.equal(options.credentials, 'omit'); assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), { path: 'websiteApplications:submit', format: 'json', args: payload });
    return { ok: true, json: async () => ({ status: 'success', value: { reference: 'BBV-WEB-reference' } }) };
  });
  assert.equal(reference, 'BBV-WEB-reference'); assert.equal(calls, 1);
});

test('blocks intake until activated and rejects an untrusted endpoint', async () => {
  let calls = 0; const fake = async () => { calls++; };
  await assert.rejects(sendApplication(data(), { ...config, applicationsEnabled: false }, fake), /being prepared/);
  await assert.rejects(sendApplication(data(), { ...config, convexUrl: 'https://example.org' }, fake), /temporarily unavailable/);
  assert.equal(calls, 0);
});

test('handles network failure without an automatic second submission', async () => {
  let calls = 0;
  await assert.rejects(sendApplication(data(), config, async () => { calls++; throw new Error('timeout'); }), /retry safely/);
  assert.equal(calls, 1);
});

test('shows a backend validation error and rejects missing success references', async () => {
  await assert.rejects(sendApplication(data(), config, async () => ({ ok: false, json: async () => ({ status: 'error', errorData: 'Enter a valid Ghana phone number.' }) })), /Ghana phone/);
  await assert.rejects(sendApplication(data(), config, async () => ({ ok: true, json: async () => ({ status: 'success', value: {} }) })), /confirm your reference/);
});

test('reuses the retry key for identical data and changes it when data changes', async () => {
  const values = new Map(); const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const payload = data(); delete payload.requestId;
  const first = await submissionKey(payload, storage, webcrypto);
  assert.equal(await submissionKey(payload, storage, webcrypto), first);
  assert.notEqual(await submissionKey({ ...payload, creditAmount: 300 }, storage, webcrypto), first);
  const saved = [...values.values()].join('');
  assert.ok(!saved.includes('Kojo')); assert.ok(!saved.includes('0541234567')); assert.ok(!saved.includes('test-selfie'));
});
