export function captureLocation(coords) {
  const latitude = Number(coords.latitude), longitude = Number(coords.longitude), accuracy = Number(coords.accuracy);
  if (!Number.isFinite(latitude) || Math.abs(latitude) > 90 || !Number.isFinite(longitude) || Math.abs(longitude) > 180 || !Number.isFinite(accuracy) || accuracy < 0) throw new Error('A valid current location could not be captured. Try again or enter your GPS code.');
  return { gpsLatitude: latitude, gpsLongitude: longitude, gpsAccuracy: accuracy };
}

export function validateLocation(data) {
  const code = String(data.gpsAddress || '').trim();
  if (code) return;
  if (data.gpsLatitude === undefined || data.gpsLongitude === undefined || !Number.isFinite(data.gpsLatitude) || Math.abs(data.gpsLatitude) > 90 || !Number.isFinite(data.gpsLongitude) || Math.abs(data.gpsLongitude) > 180) throw new Error('Enter your GPS code or capture your current location.');
}
