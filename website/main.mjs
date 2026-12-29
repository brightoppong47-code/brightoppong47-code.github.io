import { config } from './config.mjs';
import { sendApplication, submissionKey } from './api.mjs';
import { captureLocation } from './location.mjs';

const $ = selector => document.querySelector(selector);
const form = $('#creditForm');
const status = $('#formStatus');
const submit = form.querySelector('[type="submit"]');
const video = $('#selfiePreview');
const preview = $('#selfieCaptured');
const cameraMessage = $('#selfieStatus');
const gpsMessage = $('#gpsStatus');
$('#gpsAddress').addEventListener('input', () => {
  for (const name of ['gpsLatitude', 'gpsLongitude', 'gpsAccuracy']) $('#' + name).value = '';
  gpsMessage.textContent = $('#gpsAddress').value.trim() ? 'GPS code entered manually. Current-location coordinates are not used.' : '';
});
let stream = null;
let selfie = '';
let busy = false;
let inMemoryAttempt = null;
const memoryStorage = new Map();
const safeStorage = {
  getItem(key) { try { return sessionStorage.getItem(key) ?? memoryStorage.get(key) ?? null; } catch { return memoryStorage.get(key) ?? null; } },
  setItem(key, value) { memoryStorage.set(key, value); try { sessionStorage.setItem(key, value); } catch { /* memory fallback */ } },
  removeItem(key) { memoryStorage.delete(key); try { sessionStorage.removeItem(key); } catch { /* memory fallback */ } },
};

for (const link of document.querySelectorAll('.staffPortal')) link.href = config.staffPortalUrl;
$('.menu').addEventListener('click', () => {
  const open = $('#navigation').classList.toggle('menuOpen');
  $('.menu').setAttribute('aria-expanded', String(open));
});
$('#navigation').addEventListener('click', event => {
  if (event.target.closest('a')) { $('#navigation').classList.remove('menuOpen'); $('.menu').setAttribute('aria-expanded', 'false'); }
});
function showMessage(message, error = false) {
  status.textContent = message;
  status.className = 'formStatus ' + (error ? 'error' : 'success');
}
function stopCamera() {
  stream?.getTracks().forEach(track => track.stop()); stream = null; video.srcObject = null;
}
function resetSelfie() {
  stopCamera(); selfie = ''; preview.removeAttribute('src'); preview.classList.add('hidden');
  video.classList.add('hidden'); $('#captureSelfie').classList.add('hidden');
  $('#retakeSelfie').classList.add('hidden'); $('#startSelfieCamera').classList.remove('hidden');
  cameraMessage.textContent = 'No selfie captured yet.';
}
async function openCamera() {
  if (busy) return;
  stopCamera();
  try {
    if (!navigator.mediaDevices?.getUserMedia) throw new Error('unavailable');
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    video.srcObject = stream; video.classList.remove('hidden'); await video.play();
    preview.classList.add('hidden'); $('#captureSelfie').classList.remove('hidden');
    $('#startSelfieCamera').classList.add('hidden'); $('#retakeSelfie').classList.add('hidden');
    cameraMessage.textContent = 'Centre your face and tap Take Selfie.';
  } catch {
    stopCamera(); cameraMessage.textContent = 'Please allow camera access and try again, or contact our team for help.';
  }
}
$('#startSelfieCamera').addEventListener('click', () => void openCamera());
$('#retakeSelfie').addEventListener('click', () => { resetSelfie(); void openCamera(); });
$('#captureSelfie').addEventListener('click', () => {
  if (busy || !video.videoWidth) return;
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 640 / video.videoWidth, 640 / video.videoHeight);
  canvas.width = Math.round(video.videoWidth * scale); canvas.height = Math.round(video.videoHeight * scale);
  canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
  let quality = 0.8;
  do { selfie = canvas.toDataURL('image/jpeg', quality); quality -= 0.1; } while (selfie.length > 265000 && quality > 0.2);
  if (selfie.length > 265000) { selfie = ''; cameraMessage.textContent = 'Please retake the photo in good lighting.'; return; }
  preview.src = selfie; preview.classList.remove('hidden'); video.classList.add('hidden');
  $('#captureSelfie').classList.add('hidden'); $('#retakeSelfie').classList.remove('hidden');
  cameraMessage.textContent = 'Selfie captured for manual review.'; stopCamera();
});
window.addEventListener('pagehide', stopCamera);
$('#getGps').addEventListener('click', () => {
  if (busy) return;
  if (!navigator.geolocation) { gpsMessage.textContent = 'Enter your digital address instead.'; return; }
  const button = $('#getGps'); button.disabled = true; gpsMessage.textContent = 'Getting your location…';
  navigator.geolocation.getCurrentPosition(position => {
    try {
      const location = captureLocation(position.coords);
      for (const [name, value] of Object.entries(location)) $('#' + name).value = String(value);
      $('#gpsAddress').value = '';
      gpsMessage.textContent = `Location captured: ${location.gpsLatitude.toFixed(6)}, ${location.gpsLongitude.toFixed(6)} (accuracy ${Math.round(location.gpsAccuracy)} m). This is your current position, not a GhanaPost GPS code.`;
    } catch (error) { gpsMessage.textContent = error.message; }
    finally { button.disabled = false; }
  }, () => { gpsMessage.textContent = 'Location could not be captured. Enter your digital address instead.'; button.disabled = false; }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
});

if (!config.applicationsEnabled) {
  showMessage('Online applications are being prepared. Please call 054 973 7374 or contact us on WhatsApp.');
  submit.disabled = true;
}
form.addEventListener('submit', async event => {
  event.preventDefault();
  if (busy || !form.reportValidity()) return;
  const fields = new FormData(form);
  const get = name => String(fields.get(name) || '').trim();
  const data = {
    fullName: get('fullName'), phone: get('phone'), businessName: get('businessName'),
    vehicleType: get('vehicleType'), vehicleNumber: get('vehicleNumber'), location: get('location'),
    gpsAddress: get('gpsAddress'), creditAmount: Number(get('creditAmount')),
    fuelFrequency: get('fuelFrequency'), notes: get('notes'), companyWebsite: get('companyWebsite'),
    consent: fields.get('consent') === 'on', verificationConsent: fields.get('verificationConsent') === 'on',
    selfieDataUrl: selfie,
    ...(get('gpsLatitude') && get('gpsLongitude') ? { gpsLatitude: Number(get('gpsLatitude')), gpsLongitude: Number(get('gpsLongitude')), gpsAccuracy: Number(get('gpsAccuracy')) } : {}),
  };
  busy = true;
  const controls = [...form.elements].filter(el => 'disabled' in el);
  const previous = controls.map(el => el.disabled); controls.forEach(el => { el.disabled = true; });
  submit.textContent = 'Submitting…'; status.className = 'formStatus'; status.textContent = 'Submitting your application…';
  try {
    const fingerprint = JSON.stringify(data);
    const requestId = inMemoryAttempt?.fingerprint === fingerprint ? inMemoryAttempt.requestId : await submissionKey(data, safeStorage);
    inMemoryAttempt = { fingerprint, requestId };
    const reference = await sendApplication({ ...data, requestId }, config);
    form.reset(); resetSelfie(); gpsMessage.textContent = ''; inMemoryAttempt = null;
    safeStorage.removeItem('bbv-application-attempt');
    showMessage(`Application received. Reference: ${reference}. Our team will contact you after review.`);
  } catch (error) { showMessage(error.message || 'Could not submit. Please try again or contact our team.', true); }
  finally { busy = false; controls.forEach((el, i) => { el.disabled = previous[i]; }); submit.disabled = !config.applicationsEnabled; submit.textContent = 'Submit Application'; }
});
