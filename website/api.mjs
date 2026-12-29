export function validateApplication(data) {
  for (const field of ['fullName', 'phone', 'vehicleType', 'vehicleNumber', 'location']) {
    if (!String(data[field] ?? '').trim()) throw new Error('Complete all required application fields.');
  }
  if (!data.consent || !data.verificationConsent) throw new Error('Confirm both application and verification consent.');
  if (!data.gpsAddress.trim() && (data.gpsLatitude === undefined || data.gpsLongitude === undefined)) throw new Error('Enter your digital address or use My GPS.');
  if (!Number.isFinite(data.creditAmount) || data.creditAmount <= 0 || data.creditAmount > 1000000 || Math.abs(data.creditAmount * 100 - Math.round(data.creditAmount * 100)) > 0.000001) throw new Error('Enter a fuel amount with at most two decimal places.');
  if (!data.selfieDataUrl) throw new Error('Take a verification selfie before submitting.');
  if (data.companyWebsite) throw new Error('Please refresh the application form.');
}

export async function sendApplication(data, config, fetcher = fetch) {
  validateApplication(data);
  if (!config.applicationsEnabled) throw new Error('Online applications are being prepared. Please call 054 973 7374 or contact us on WhatsApp.');
  const base = new URL(config.convexUrl);
  if (base.protocol !== 'https:' || !base.hostname.endsWith('.convex.cloud')) throw new Error('Online applications are temporarily unavailable. Please contact our team.');
  let response;
  try {
    response = await fetcher(new URL('/api/action', base).href, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ path: 'websiteApplications:submit', format: 'json', args: data }),
      signal: AbortSignal.timeout(25000), credentials: 'omit',
    });
  } catch {
    throw new Error('We could not confirm your application. Keep this page open and tap Submit Application again to retry safely.');
  }
  let result;
  try { result = await response.json(); }
  catch { throw new Error('We could not confirm your application. Retry from this page or contact our team.'); }
  if (!response.ok || result.status !== 'success') {
    const message = typeof result.errorData === 'string' ? result.errorData : result.errorData?.message;
    throw new Error(message || 'We could not confirm your application. Retry from this page or contact our team.');
  }
  if (typeof result.value?.reference !== 'string' || !result.value.reference.startsWith('BBV-WEB-')) throw new Error('We could not confirm your reference. Retry from this page or contact our team.');
  return result.value.reference;
}

// Persist only the random retry token and a digest; never save personal fields or photos.
export async function submissionKey(data, storage, cryptoApi = crypto) {
  const digest = await cryptoApi.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(data)));
  const fingerprint = Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2, '0')).join('');
  let previous;
  try { previous = JSON.parse(storage.getItem('bbv-application-attempt') || 'null'); } catch { /* Private browsing may block storage. */ }
  if (previous?.fingerprint === fingerprint && /^[a-f0-9-]{36}$/i.test(previous.requestId)) return previous.requestId;
  const requestId = cryptoApi.randomUUID();
  try { storage.setItem('bbv-application-attempt', JSON.stringify({ fingerprint, requestId })); } catch { /* Keep the in-memory request usable. */ }
  return requestId;
}
