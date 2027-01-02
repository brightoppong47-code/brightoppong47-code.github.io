import { setupHistory } from './history.mjs';
export async function portalCall(config, type, name, args, fetcher = fetch) {
  if (!config.membersEnabled) throw new Error('Online customer registration is being prepared. Please contact our team.');
  const url = new URL(config.convexUrl);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.convex.cloud')) throw new Error('Customer accounts are temporarily unavailable.');
  let response;
  try { response = await fetcher(new URL('/api/' + type, url), { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit', signal: AbortSignal.timeout(30000), body: JSON.stringify({ path: name.startsWith('websitePayments:') ? name : 'websiteMembers:' + name, format: 'json', args }) }); }
  catch { throw new Error('The connection could not be confirmed. Refresh your account status before trying again.'); }
  let data; try { data = await response.json(); } catch { throw new Error('The response could not be confirmed. Please try again later.'); }
  if (!response.ok || data.status !== 'success') throw new Error(typeof data.errorData === 'string' ? data.errorData : data.errorData?.message || 'Could not complete this request. Please try again later.');
  return data.value;
}

export function setupPortal({ config, form, readRegistration, onRegistered, setBusy }) {
  const $ = s => document.querySelector(s), state = $('#accountStatus');
  const storageKey = 'bbv-customer-session';
  let sessionToken = '', challengeId = '', requestId = '', requestAmount = '', working = false;
  try { sessionToken = sessionStorage.getItem(storageKey) || ''; } catch { /* In-memory session remains available. */ }
  function message(text) { state.textContent = text; }
  const call = (type, name, args) => portalCall(config, type, name, args);
  const history = setupHistory({ call, getSession: () => sessionToken });
  function showFuelToken(token, status = 'pending') {
    $('#fuelTokenBox').hidden = !token || status !== 'pending';
    $('#fuelTokenValue').textContent = token || '';
    $('#fuelTokenCopyStatus').textContent = '';
  }
  async function refresh() {
    if (!sessionToken) return;
    const currentSession = sessionToken;
    const profile = await call('query', 'myProfile', { sessionToken });
    if (currentSession !== sessionToken) return;
    $('#smsSignIn').hidden = true; $('#smsVerify').hidden = true; $('#accountControls').hidden = false;
    form.hidden = !['new', 'rejected'].includes(profile.status);
    $('#fuelRequestForm').hidden = profile.status !== 'verified';
    if (profile.latestRequest) {
      let latest = profile.latestRequest;
      if (latest.status === 'pending' && !latest.token) {
        const issued = await call('mutation', 'ensureFuelToken', { sessionToken });
        if (issued) latest = { ...latest, token: issued.token };
      }
      showFuelToken(latest.token, latest.status);
      $('#fuelRequestStatus').textContent = `Latest fuel request: GH₵ ${Number(latest.amountGhs).toFixed(2)} · ${latest.status}. Reference: ${latest.reference}${latest.note ? '\n' + latest.note : ''}`;
      if (latest.status !== 'pending') { requestId = ''; requestAmount = ''; }
    }
    const labels = { new: 'Complete your customer registration below.', pending: 'Registration submitted. Waiting for admin or your assigned Risk Manager to verify your account.', verified: 'Your account is verified. You can request fuel below.', rejected: 'Your registration needs correction. Review the note and resubmit.' };
    void history.refresh();
    message(`${profile.phone}\n${labels[profile.status] || 'Please contact your branch.'}${profile.reviewNote ? '\nReview note: ' + profile.reviewNote : ''}`);
  }
  async function run(button, task) {
    if (working) return; working = true; button.disabled = true;
    try { await task(); } catch (error) { message(error.message); }
    finally { working = false; button.disabled = !config.membersEnabled; }
  }
  $('#smsSignIn').addEventListener('submit', event => {
    event.preventDefault();
    void run(event.submitter, async () => {
      const result = await call('action', 'requestCode', { phone: $('#signInPhone').value.trim() });
      challengeId = result.challengeId; $('#smsVerify').hidden = false; $('#smsCode').value = '';
      message('SMS code sent. Enter it within five minutes. Wait at least one minute before requesting another code.');
    });
  });
  $('#smsVerify').addEventListener('submit', event => {
    event.preventDefault();
    void run(event.submitter, async () => {
      const result = await call('action', 'verifyCode', { challengeId, code: $('#smsCode').value.trim() });
      sessionToken = result.sessionToken; $('#smsCode').value = '';
      try { sessionStorage.setItem(storageKey, sessionToken); } catch { /* memory only */ }
      await refresh();
    });
  });
  form.addEventListener('submit', event => {
    event.preventDefault(); if (!form.reportValidity()) return;
    void run(event.submitter, async () => {
      const data = readRegistration();
      if (!data.selfieDataUrl) throw new Error('Take your verification selfie before submitting.');
      setBusy(true);
      try { await call('action', 'register', { ...data, sessionToken }); onRegistered(); await refresh(); }
      finally { setBusy(false); }
    });
  });
  $('#refreshAccount').addEventListener('click', event => void run(event.target, refresh));
  $('#customerLogout').addEventListener('click', event => void run(event.target, async () => {
    await call('mutation', 'logout', { sessionToken }).catch(() => null); sessionToken = ''; challengeId = ''; requestId = ''; requestAmount = '';
    history.clear(); onRegistered(); showFuelToken(''); $('#fuelRequestForm').reset(); $('#fuelRequestStatus').textContent = ''; $('#smsSignIn').reset(); $('#smsVerify').reset();
    try { sessionStorage.removeItem(storageKey); } catch { /* memory only */ }
    form.hidden = true; $('#fuelRequestForm').hidden = true; $('#accountControls').hidden = true; $('#smsSignIn').hidden = false; message('Signed out.');
  }));
  $('#fuelRequestForm').addEventListener('submit', event => {
    event.preventDefault();
    void run(event.submitter, async () => {
      const amount = $('#fuelAmount').value;
      if (!requestId || requestAmount !== amount) { requestId = crypto.randomUUID(); requestAmount = amount; }
      const result = await call('mutation', 'requestFuel', { sessionToken, requestId, amountGhs: Number(amount) });
      showFuelToken(result.token, result.status || 'pending');
      $('#fuelRequestStatus').textContent = result.status && result.status !== 'pending' ? 'This fuel request was already processed. Refresh your account status.' : 'Fuel request submitted. Show the token below to admin or your branch secretary. Reference: ' + result.reference;
      // Keep the key until the amount changes so a repeat tap cannot create another request.
    });
  });
  $('#copyFuelToken').addEventListener('click', async () => {
    try { await navigator.clipboard.writeText($('#fuelTokenValue').textContent); $('#fuelTokenCopyStatus').textContent = 'Token copied.'; }
    catch { $('#fuelTokenCopyStatus').textContent = 'Copy the token shown above or take a screenshot to show your branch.'; }
  });
  if (!config.membersEnabled) { message('Online customer registration is being prepared. Please contact our team.'); $('#smsSignIn button').disabled = true; return; }
  void call('query', 'publicBranches', {}).then(branches => {
    const select = $('#branchId'); select.replaceChildren(new Option('Select your branch', ''));
    for (const branch of branches) select.add(new Option(branch.name, branch.id));
  }).catch(error => message(error.message));
  if (sessionToken) void refresh().catch(() => { sessionToken = ''; history.clear(); try { sessionStorage.removeItem(storageKey); } catch { /* memory only */ } message('Please sign in with a new SMS code.'); });
}
