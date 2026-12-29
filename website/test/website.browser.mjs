import { test, expect } from '@playwright/test';

async function fixture(page) {
  const calls = [];
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') return route.continue();
    if (url.href === 'https://example.convex.cloud/api/action') {
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' } });
      calls.push(JSON.parse(route.request().postData()));
      if (calls.length === 1) return route.abort('timedout');
      return route.fulfill({ contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ status: 'success', value: { reference: 'BBV-WEB-test-reference' } }) });
    }
    return route.abort();
  });
  await page.route('**/config.mjs', route => route.fulfill({ contentType: 'text/javascript', body: "export const config={applicationsEnabled:true,convexUrl:'https://example.convex.cloud',staffPortalUrl:'https://example.test/staff'};" }));
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async () => {
      const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 480;
      const context = canvas.getContext('2d'); context.fillStyle = '#835134'; context.fillRect(0, 0, 640, 480);
      return canvas.captureStream(1);
    } });
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { value: success => success({ coords: { latitude: 5.5, longitude: -0.2, accuracy: 10 } }) });
  });
  return calls;
}

test('public homepage works on a phone, keeps financial details private and opens navigation', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('FUEL TODAY.');
  await expect(page.getByRole('button', { name: 'Submit Application' })).toBeDisabled();
  await expect(page.getByText('Outstanding (GH₵)')).toHaveCount(0);
  await page.getByRole('button', { name: 'Open menu' }).click();
  await expect(page.getByRole('link', { name: 'Staff sign in' })).toBeVisible();
  await page.getByRole('link', { name: 'Contact', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open menu' })).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
});

test('captures a selfie and GPS, retains the form after a timeout and retries with the same request key', async ({ page }) => {
  const calls = await fixture(page);
  await page.goto('/');
  await page.getByLabel('Full name', { exact: false }).fill('Kojo Driver');
  await page.getByLabel('Phone / WhatsApp', { exact: false }).fill('0541234567');
  await page.getByLabel('Vehicle type', { exact: false }).selectOption('Taxi');
  await page.getByLabel('Vehicle registration', { exact: false }).fill('GW 1234-26');
  await page.getByLabel('Operating area', { exact: false }).fill('Swedru');
  await page.getByLabel('Fuel credit requested', { exact: false }).fill('200');
  await page.getByRole('button', { name: 'Use My Current Location' }).click();
  await expect(page.locator('#gpsStatus')).toContainText('Location captured');
  await page.getByRole('button', { name: 'Open Selfie Camera' }).click();
  await expect(page.locator('#selfieStatus')).toContainText('Centre your face');
  await expect.poll(() => page.locator('#selfiePreview').evaluate(video => video.videoWidth)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Take Selfie', exact: true }).click();
  await expect(page.locator('#selfieStatus')).toContainText('Selfie captured');
  await page.locator('#verificationConsent').check(); await page.locator('#consent').check();
  await page.getByRole('button', { name: 'Submit Application' }).click();
  await expect(page.locator('#formStatus')).toContainText('We could not confirm your application');
  expect(calls).toHaveLength(1);
  await expect(page.locator('#fullName')).toHaveValue('Kojo Driver');
  await page.getByRole('button', { name: 'Submit Application' }).click();
  await expect(page.locator('#formStatus')).toContainText('BBV-WEB-test-reference');
  expect(calls).toHaveLength(2); expect(calls[0].args.requestId).toBe(calls[1].args.requestId);
  expect(calls[1].args.gpsLatitude).toBe(5.5); expect(calls[1].args.selfieDataUrl).toMatch(/^data:image\/jpeg;base64,/);
  await expect(page.locator('#fullName')).toHaveValue('');
  expect(await page.evaluate(() => sessionStorage.getItem('bbv-application-attempt'))).toBeNull();
});
