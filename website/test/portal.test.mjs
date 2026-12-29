import { test } from 'node:test';
import assert from 'node:assert/strict';
import { portalCall } from '../portal.mjs';
const config = { membersEnabled: true, convexUrl: 'https://example.convex.cloud' };
test('customer calls require activation and a valid Convex HTTPS host', async () => {
  const never = () => { throw new Error('must not send'); };
  await assert.rejects(portalCall({ ...config, membersEnabled: false }, 'action', 'requestCode', {}, never), /being prepared/);
  await assert.rejects(portalCall({ ...config, convexUrl: 'https://example.com' }, 'action', 'requestCode', {}, never), /unavailable/);
});
test('customer SMS requests use the separate customer endpoint without cookies', async () => {
  const result = await portalCall(config, 'action', 'requestCode', { phone: '0541234567' }, async (url, request) => {
    assert.equal(url.href, 'https://example.convex.cloud/api/action');
    assert.equal(request.credentials, 'omit');
    assert.deepEqual(JSON.parse(request.body), { path: 'websiteMembers:requestCode', format: 'json', args: { phone: '0541234567' } });
    return { ok: true, json: async () => ({ status: 'success', value: { challengeId: 'test' } }) };
  });
  assert.equal(result.challengeId, 'test');
});
test('an uncertain SMS request is not automatically sent again', async () => {
  let sends = 0;
  await assert.rejects(portalCall(config, 'action', 'requestCode', {}, async () => { sends++; throw new Error('network'); }), /could not be confirmed/);
  assert.equal(sends, 1);
});
