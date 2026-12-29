import { config } from './config.mjs';
import { setupPortal } from './portal.mjs';
import { captureLocation } from './location.mjs';

const $ = selector => document.querySelector(selector);
const form = $('#creditForm');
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
for (const link of document.querySelectorAll('.staffPortal')) link.href = config.staffPortalUrl;
$('.menu').addEventListener('click', () => {
  const open = $('#navigation').classList.toggle('menuOpen');
  $('.menu').setAttribute('aria-expanded', String(open));
});
$('#navigation').addEventListener('click', event => {
  if (event.target.closest('a')) { $('#navigation').classList.remove('menuOpen'); $('.menu').setAttribute('aria-expanded', 'false'); }
});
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

setupPortal({
  config, form, setBusy(value) { busy = value; },
  readRegistration() {
    const fields = new FormData(form), get = name => String(fields.get(name) || '').trim();
    return { fullName: get('fullName'), vehicleType: get('vehicleType'), vehicleNumber: get('vehicleNumber'), location: get('location'), gpsAddress: get('gpsAddress'), branchId: get('branchId'), selfieDataUrl: selfie, consent: fields.get('consent') === 'on' && fields.get('verificationConsent') === 'on', ...(get('gpsLatitude') && get('gpsLongitude') ? { gpsLatitude: Number(get('gpsLatitude')), gpsLongitude: Number(get('gpsLongitude')), gpsAccuracy: Number(get('gpsAccuracy')) } : {}) };
  },
  onRegistered() { form.reset(); resetSelfie(); gpsMessage.textContent = ''; },
});
