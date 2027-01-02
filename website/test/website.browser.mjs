import { test, expect } from '@playwright/test';

async function fixture(page) {
  const calls = [], state = { status: 'new', failRegistration: true };
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.hostname === '127.0.0.1') return route.continue();
    if (url.hostname === 'example.convex.cloud' && url.pathname.startsWith('/api/')) {
      const headers = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'POST, OPTIONS', 'access-control-allow-headers': 'content-type' };
      if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
      const call = JSON.parse(route.request().postData()); calls.push(call);
      const name = call.path.split(':')[1];
      let value;
      if (call.path.startsWith('websitePayments:')) {
        if (name === 'options') value = {enabled:!!state.paymentsEnabled,credits:[{reference:'credit1',dueAt:'2027-01-03T12:00:00Z',remainingGhs:150}]};
        else if (name === 'recent') value = state.onlineRows || [];
        else if (name === 'start') value = {reference:'BBV-PAY-'+ 'a'.repeat(32)};
        else if (name === 'check') { state.onlineRows = [{reference:call.args.reference,creditReference:'credit1',amountGhs:150,appliedGhs:150,unallocatedGhs:0,status:'applied',paidAt:'2027-01-02T18:00:00Z'}]; value = {status:'applied'}; }
        else if (name === 'receipt') value = {company:'BEST BRYT VENTURES',receiptNumber:'BBV-ONLINE-FIXTURE',customerName:'Kojo Driver',accountNumber:'BBV-SW-001',amountGhs:150,appliedGhs:150,unallocatedGhs:0,reference:call.args.reference,creditReference:'credit1',status:'applied',paidAt:'2027-01-02T18:00:00Z',method:'Paystack online payment'};
        else throw new Error('Unexpected payment request: '+name);
      } else if (name === 'publicBranches') value = [{ id: 'branch-test', name: 'Swedru' }];
      else if (name === 'requestCode') value = { challengeId: 'challenge-test', expiresIn: 300 };
      else if (name === 'verifyCode') value = { sessionToken: 'a'.repeat(64) };
      else if (name === 'myProfile') value = { phone: '0541234567', status: state.status, latestRequest: state.latestRequest || null };
      else if (name === 'register') {
        state.status = 'pending';
        if (state.failRegistration) { state.failRegistration = false; return route.abort('timedout'); }
        value = { status: 'pending' };
      } else if (name === 'requestFuel') { value = { reference: 'fuel-test', token: 'BBV-AB12-CD34-EF56-7890', status: 'pending' }; state.latestRequest = { ...value, amountGhs: 200 };  }
      else if (name === 'accountOverview' && state.historyUnavailable) return route.fulfill({contentType:'application/json',headers,body:JSON.stringify({status:'error',errorData:'Please sign in again.'})});
      else if (name === 'accountOverview') value = state.status !== 'verified' ? {ready:false,status:state.status} : {ready:true,status:'verified',generatedAt:'2026-12-31T12:00:00Z',customer:{name:'Kojo Driver',accountNumber:'BBV-SW-001',branch:'Swedru',vehiclePlate:'GW123',active:true},outstandingGhs:150,overdueGhs:150,overdueCount:1,nextDueAt:'2026-12-30T12:00:00Z',repaymentsGhs:50,creditCount:2,paidCount:1};
      else if (name === 'accountHistory') value = {page:call.args.section === 'credits' ? [{kind:'credit',reference:'credit1',principalGhs:200,interestGhs:10,interestCollectedUpfront:true,penaltyGhs:0,paidGhs:50,remainingGhs:150,status:'overdue',issuedAt:'2026-12-29T12:00:00Z',dueAt:'2026-12-30T12:00:00Z'}] : call.args.section === 'payments' ? [{kind:'payment',reference:'RECEIPT-1',amountGhs:50,recordedAt:'2026-12-30T10:00:00Z',method:'cash',creditReference:'credit1'}] : [{kind:'request',reference:'request1',amountGhs:200,status:'pending',createdAt:1798632000000,token:'BBV-1234-5678-ABCD-EF01'}],isDone:true,continueCursor:''};
      else if (name === 'logout') value = null;
      else throw new Error('Unexpected external request: ' + call.path);
      return route.fulfill({ contentType: 'application/json', headers, body: JSON.stringify({ status: 'success', value }) });
    }
    return route.abort();
  });
  await page.route('**/config*.mjs', route => route.fulfill({ contentType: 'text/javascript', body: "export const config={membersEnabled:true,convexUrl:'https://example.convex.cloud',staffPortalUrl:'https://example.test/staff'};" }));
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { value: async () => {
      const canvas = document.createElement('canvas'); canvas.width = 640; canvas.height = 480;
      const context = canvas.getContext('2d'); context.fillStyle = '#835134'; context.fillRect(0, 0, 640, 480);
      return canvas.captureStream(1);
    } });
    Object.defineProperty(navigator.geolocation, 'getCurrentPosition', { value: success => success({ coords: { latitude: 5.5, longitude: -0.2, accuracy: 10 } }) });
  });
  return { calls, state };
}
async function signIn(page, url = '/') {
  await page.goto(url);
  await page.getByLabel('Phone number', { exact: true }).fill('0541234567');
  await page.getByRole('button', { name: 'Send SMS code' }).click();
  await page.getByLabel('Six-digit SMS code').fill('123456');
  await page.getByRole('button', { name: 'Verify code', exact: true }).click();
}
test('public homepage works on a phone and keeps unactivated accounts disabled', async ({ page }) => {
  await page.route('**/config*.mjs', route => route.fulfill({ contentType: 'text/javascript', body: "export const config={membersEnabled:false,convexUrl:'https://example.convex.cloud',staffPortalUrl:'https://example.test/staff'};" }));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('FUEL TODAY.');
  await expect(page.getByRole('button', { name: 'Send SMS code' })).toBeDisabled();
  await expect(page.locator('#fuelRequestForm')).toBeHidden();
  await page.getByRole('button', { name: 'Open menu' }).click();
  await expect(page.getByRole('link', { name: 'Staff sign in' })).toBeVisible();
  await page.getByRole('link', { name: 'Contact', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Open menu' })).toHaveAttribute('aria-expanded', 'false');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
});
test('SMS sign-in, GPS and selfie registration recover a lost response through account refresh; verification unlocks fuel', async ({ page }) => {
  const { calls, state } = await fixture(page);
  await signIn(page);
  await expect(page.locator('#creditForm')).toBeVisible();
  await expect(page.locator('#fuelRequestForm')).toBeHidden();
  await expect(page.locator('#smsCode')).toHaveValue('');
  await page.getByLabel('Full name', { exact: false }).fill('Kojo Driver');
  await page.getByLabel('Preferred branch', { exact: false }).selectOption('branch-test');
  await page.getByLabel('Vehicle type', { exact: false }).selectOption('Taxi');
  await page.getByLabel('Vehicle registration', { exact: false }).fill('GW 1234-26');
  await page.getByLabel('Operating area', { exact: false }).fill('Swedru');
  await page.getByRole('button', { name: 'Use My Current Location' }).click();
  await expect(page.locator('#gpsStatus')).toContainText('Location captured');
  await page.getByRole('button', { name: 'Open Selfie Camera' }).click();
  await expect.poll(() => page.locator('#selfiePreview').evaluate(video => video.videoWidth)).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Take Selfie', exact: true }).click();
  await page.locator('#verificationConsent').check(); await page.locator('#consent').check();
  await page.getByRole('button', { name: 'Submit registration', exact: false }).click();
  await expect(page.locator('#accountStatus')).toContainText('connection could not be confirmed');
  await expect(page.locator('#fullName')).toHaveValue('Kojo Driver');
  expect(calls.filter(c => c.path.endsWith(':register'))).toHaveLength(1);
  const registration = calls.find(c => c.path.endsWith(':register')).args;
  expect(registration.gpsLatitude).toBe(5.5); expect(registration.gpsAddress).toBe('');
  expect(registration.selfieDataUrl).toMatch(/^data:image\/jpeg;base64,/);
  await page.locator('#refreshAccount').click();
  await expect(page.locator('#accountStatus')).toContainText('Waiting for admin');
  await expect(page.locator('#creditForm')).toBeHidden();
  await expect(page.locator('#fuelRequestForm')).toBeHidden();
  state.status = 'verified';
  await page.locator('#refreshAccount').click();
  await expect(page.locator('#fuelRequestForm')).toBeVisible();
  await page.locator('#fuelAmount').fill('200');
  await page.getByRole('button', { name: 'Request fuel', exact: true }).click();
  await expect(page.locator('#fuelRequestStatus')).toContainText('fuel-test');
  await expect(page.locator('#fuelTokenValue')).toHaveText('BBV-AB12-CD34-EF56-7890');
  await expect(page.locator('#fuelTokenBox')).toBeVisible();
  await page.locator('#refreshAccount').click();
  await expect(page.locator('#fuelTokenValue')).toHaveText('BBV-AB12-CD34-EF56-7890');
  await page.getByRole('button', { name: 'Request fuel', exact: true }).click();
  await expect.poll(() => calls.filter(c => c.path.endsWith(':requestFuel')).length).toBe(2);
  const fuel = calls.filter(c => c.path.endsWith(':requestFuel'));
  expect(fuel[0].args.requestId).toBe(fuel[1].args.requestId);
  state.latestRequest = { ...state.latestRequest, status: 'fulfilled', note: 'Issued at branch' };
  await page.locator('#refreshAccount').click();
  await expect(page.locator('#fuelRequestStatus')).toContainText('fulfilled');
  await expect(page.locator('#fuelTokenBox')).toBeHidden();
  await page.getByRole('button', { name: 'Request fuel', exact: true }).click();
  await expect.poll(() => calls.filter(c => c.path.endsWith(':requestFuel')).length).toBe(3);
  expect(calls.filter(c => c.path.endsWith(':requestFuel'))[2].args.requestId).not.toBe(fuel[0].args.requestId);
  await page.locator('#customerLogout').click();
  await expect(page.locator('#smsSignIn')).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('bbv-customer-session'))).toBeNull();
});
test('a manual GPS code clears captured coordinates', async ({ page }) => {
  await fixture(page); await signIn(page);
  await page.getByRole('button', { name: 'Use My Current Location' }).click();
  await expect(page.locator('#gpsLatitude')).toHaveValue('5.5');
  await page.locator('#gpsAddress').fill('GA-123-4567');
  await expect(page.locator('#gpsLatitude')).toHaveValue('');
  await expect(page.locator('#gpsLongitude')).toHaveValue('');
  await page.locator('#fullName').fill('Private unfinished registration');
  await page.locator('#customerLogout').click();
  await expect(page.locator('#fullName')).toHaveValue('');
  await expect(page.locator('#gpsAddress')).toHaveValue('');
  await expect(page.locator('#signInPhone')).toHaveValue('');
  await expect(page.locator('#smsSignIn')).toBeVisible();
});

test('poster design loads its images and remains usable across phone, tablet and desktop widths', async ({ page }) => {
  await page.route('**/config*.mjs', route => route.fulfill({ contentType: 'text/javascript', body: "export const config={membersEnabled:false,convexUrl:'https://example.convex.cloud',staffPortalUrl:'https://example.test/staff'};" }));
  for (const width of [390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 950 });
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('MOVE');
    await expect(page.locator('.heroPhoto')).toBeVisible();
    await expect.poll(() => page.locator('.heroPhoto').evaluate(img => img.complete && img.naturalWidth > 1000)).toBeTruthy();
    await expect.poll(() => page.locator('.siteHeader .brand img').evaluate(img => img.complete && img.naturalWidth > 0)).toBeTruthy();
    await page.locator('.customerVisualGrid').scrollIntoViewIfNeeded();
    await expect.poll(() => page.locator('.customerVisualGrid img').evaluateAll(imgs => imgs.length === 4 && imgs.every(img => img.complete && img.naturalWidth > 0))).toBeTruthy();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBeTruthy();
    await expect(page.locator('.quickActions a')).toHaveCount(4);
    await expect(page.getByRole('link', { name: 'Register Online', exact: false })).toHaveAttribute('href', '#online-application');
    await expect(page.locator('#smsSignIn')).toBeVisible();
    await expect(page.locator('#fuelRequestForm')).toBeHidden();
    if (width === 390 || width === 1440) {
      await page.screenshot({ path: `browser-results/design-${width}.png`, fullPage: true });
    }
  }
});

test('verified customers can inspect balances, due dates, payments and request tokens then clear private history on sign-out', async ({ page }) => {
 const {state,calls}=await fixture(page);state.status='verified';await page.setViewportSize({width:390,height:844});await signIn(page);
 await expect(page.locator('#customer-history')).toBeVisible();
 await expect(page.locator('#historySummary')).toContainText('GH₵ 150.00');
 await expect(page.locator('#historySummary')).toContainText('overdue');
 await expect(page.locator('#historyEntries')).toContainText('30 Dec 2026');
 await expect(page.locator('#historyEntries')).toContainText('collected upfront');
 await page.getByRole('button',{name:'Payments',exact:true}).click();await expect(page.locator('#historyEntries')).toContainText('RECEIPT-1');
 await page.getByRole('button',{name:'Online requests',exact:true}).click();await expect(page.locator('#historyEntries')).toContainText('BBV-1234-5678-ABCD-EF01');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBeTruthy();
 for(const c of calls.filter(c=>c.path.endsWith(':accountHistory')))expect(c.args).not.toHaveProperty('driverId');
 state.historyUnavailable=true; await page.getByRole('button',{name:'Refresh my history',exact:true}).click();
 await expect(page.locator('#historyStatus')).toContainText('Please sign in again.');
 await expect(page.locator('#historySummary')).toBeEmpty();await expect(page.locator('#historyEntries')).toBeEmpty();
 await page.locator('#customerLogout').click();await expect(page.locator('#customer-history')).toBeHidden();
 await expect(page.locator('#historySummary')).toBeEmpty();await expect(page.locator('#historyEntries')).toBeEmpty();
});


test('online checkout stays unavailable before activation', async ({page}) => {
 const f = await fixture(page); f.state.status='verified'; await signIn(page);
 await expect(page.locator('#onlinePayments')).toBeVisible();
 await expect(page.getByRole('button',{name:'Pay securely with Paystack'})).toHaveCount(0);
 await expect(page.locator('#onlinePayments')).toContainText('Online checkout is being prepared');
});
test('private customer checkout sends the selected amount once and keeps a stable retry ID', async ({page}) => {
 const f=await fixture(page); f.state.status='verified'; f.state.paymentsEnabled=true; await signIn(page);
 await page.getByLabel('Email for payment receipt').fill('kojo@example.com');
 await page.getByLabel('Payment amount (GH₵)').fill('50');
 await page.getByRole('button',{name:'Pay securely with Paystack'}).click();
 await expect.poll(()=>f.calls.filter(c=>c.path==='websitePayments:start').length).toBe(1);
 const start=f.calls.find(c=>c.path==='websitePayments:start');
 expect(start.args).toMatchObject({transactionId:'credit1',amountGhs:50,email:'kojo@example.com',sessionToken:'a'.repeat(64)});
 expect(start.args.requestId).toBeTruthy();
});
test('a return URL never confirms payment without server verification and the receipt is downloadable', async ({page}) => {
 const f=await fixture(page); f.state.status='verified'; const reference='BBV-PAY-'+ 'a'.repeat(32);
 await signIn(page,'/?payment=return&reference='+reference);
 await expect(page.getByRole('button',{name:'Check returned payment'})).toBeVisible();
 expect(f.calls.filter(c=>c.path==='websitePayments:check')).toHaveLength(0);
 await page.getByRole('button',{name:'Check returned payment'}).click();
 await expect(page.locator('#onlinePayments')).toContainText('Payment applied');
 const downloadEvent=page.waitForEvent('download'); await page.getByRole('button',{name:'Download receipt',exact:true}).click();
 const download=await downloadEvent; expect(download.suggestedFilename()).toBe('BBV-ONLINE-FIXTURE.txt');
 await page.getByRole('button',{name:'Sign out',exact:true}).click(); await expect(page.locator('#onlinePayments')).toBeHidden();
 await expect(page.getByText('BBV-ONLINE-FIXTURE',{exact:true})).toHaveCount(0);
});
