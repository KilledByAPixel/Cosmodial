import { deviceToCamera } from '../core/orientation.js';
import { wrap360 } from '../core/angles.js';

// True when the browser exposes device-orientation events AT ALL. NOTE: desktop Chrome/Edge define
// the constructor too (events just never carry sensor data), so this alone cannot decide whether to
// show the AR toggle — that's detectGyro()'s job. Kept as the cheap precondition both use.
export function isGyroSupported() {
  return typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
}

// Does this orientation event carry real sensor data? Desktop browsers that define the API fire
// either nothing or a single all-null event; a sensor device sends finite angles.
export function isRealOrientationSample(e) {
  return !!e && (Number.isFinite(e.alpha) || Number.isFinite(e.beta) || Number.isFinite(e.gamma)
    || Number.isFinite(e.webkitCompassHeading));
}

// Decide whether the device REALLY has orientation sensors. Calls onResult(true|false) exactly once:
//   - iOS 13+: the requestPermission gate exists only on sensor devices -> true immediately.
//   - Android: events stream freely (no permission needed) -> true on the first real sample.
//   - Desktop: the constructor may exist, but no real sample ever arrives -> false at the timeout.
export function detectGyro(onResult, { timeoutMs = 2500 } = {}) {
  if (!isGyroSupported()) { onResult(false); return; }
  if (typeof window.DeviceOrientationEvent.requestPermission === 'function') { onResult(true); return; }
  let done = false;
  const finish = (ok) => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    window.removeEventListener('deviceorientation', onEvent, true);
    window.removeEventListener('deviceorientationabsolute', onEvent, true);
    onResult(ok);
  };
  const onEvent = (e) => { if (isRealOrientationSample(e)) finish(true); };
  const timer = setTimeout(() => finish(false), timeoutMs);
  window.addEventListener('deviceorientation', onEvent, true);   // both names: iOS/Firefox vs
  window.addEventListener('deviceorientationabsolute', onEvent, true); // Android Chrome
}

// iOS 13+ gates the sensor behind a permission prompt that MUST be triggered from a user gesture
// (call this synchronously inside the toggle's click handler). Returns 'granted' | 'denied' |
// 'unsupported'. Android/desktop have no prompt -> 'granted' when supported.
export async function requestGyroPermission() {
  if (!isGyroSupported()) return 'unsupported';
  const req = window.DeviceOrientationEvent.requestPermission;
  if (typeof req !== 'function') return 'granted';
  try {
    return (await req.call(window.DeviceOrientationEvent)) === 'granted' ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

// Shortest-path angular interpolation (degrees), so azimuth smooths across the 0/360 seam. The
// double modulo keeps the delta in [-180, 180) for ANY a, including one that has run past ±360
// (JS % keeps the sign of the dividend, so a single modulo goes wrong once b - a < -540).
export function lerpAngle(a, b, t) {
  return a + (((((b - a + 540) % 360) + 360) % 360) - 180) * t;
}

// Resolve one device-orientation sample into camera { az, alt, roll } (degrees).
// `alt` and `roll` come from the device tilt (beta/gamma) and are independent of the yaw zero-point,
// so the matrix supplies them. The azimuth source is platform-specific:
//   - Android's `deviceorientationabsolute` gives a north-referenced `alpha`, so the matrix azimuth
//     is already a true bearing — use it.
//   - iOS has no absolute alpha; it provides `compass` (webkitCompassHeading), a tilt-compensated
//     true-north heading. Use it as the aim azimuth — but it's reported in the device's NATIVE
//     (portrait) frame, so in landscape it trails the true aim by the screen-orientation angle; add
//     `screen` back. (Feeding `360 - compass` into the Euler `alpha` instead was wrong off-portrait —
//     the heading is tilt-compensated, the Euler alpha is not — which flipped the view in landscape.)
export function sampleToCamera({ alpha, beta, gamma, compass, screen }) {
  const sc = screen || 0;
  const s = deviceToCamera({ alpha: Number.isFinite(alpha) ? alpha : 0, beta: beta || 0, gamma: gamma || 0, screen: sc });
  const az = Number.isFinite(compass) ? wrap360(compass + sc) : s.az;
  return { az, alt: s.alt, roll: s.roll };
}

// Stream device orientation into store.setOrientation(az, alt, roll). Picks the heading source
// (iOS webkitCompassHeading, else the absolute event's north-referenced alpha), corrects for screen
// orientation, and low-pass smooths to kill jitter. Returns detach() removing the listener.
// opts.onNoData: called once if no real sample arrives within opts.noDataMs (default 3000 ms) —
// lets the UI say the sensor is silent instead of leaving a dead-looking toggle.
export function attachGyro(store, opts = {}) {
  const smoothing = opts.smoothing ?? 0.2; // 0..1; higher = snappier but noisier
  const screenAngle = () => {
    if (typeof window === 'undefined') return 0;
    const a = window.screen && window.screen.orientation && window.screen.orientation.angle;
    return Number.isFinite(a) ? a : (window.orientation || 0); // angle 0 (portrait) is valid, not a fallthrough
  };
  let prev = null;

  const onOrient = (e) => {
    const s = sampleToCamera({ alpha: e.alpha, beta: e.beta, gamma: e.gamma, compass: e.webkitCompassHeading, screen: screenAngle() });
    prev = prev
      ? { // az is re-wrapped so it never accumulates turns; altitude has no seam, so it lerps linearly
        az: wrap360(lerpAngle(prev.az, s.az, smoothing)),
        alt: prev.alt + (s.alt - prev.alt) * smoothing,
        roll: lerpAngle(prev.roll, s.roll, smoothing),
      }
      : s;
    store.setOrientation(prev.az, prev.alt, prev.roll);
  };

  // Listen to BOTH event names, exactly like detectGyro (which is what revealed the AR button):
  // Chrome defines ondeviceorientationabsolute even on devices whose compass fusion never fires
  // it, so attaching to the absolute name alone left the aim frozen there. Plain samples drive
  // the aim until the first REAL absolute sample arrives; from then on the absolute event
  // (north-referenced) owns it, so the two sources never fight.
  let sawAbsolute = false;
  let gotData = false;
  const noDataTimer = opts.onNoData
    ? setTimeout(() => { if (!gotData) opts.onNoData(); }, opts.noDataMs ?? 3000)
    : null;
  const seen = () => { gotData = true; };
  const onAbs = (e) => { if (isRealOrientationSample(e)) { seen(); sawAbsolute = true; onOrient(e); } };
  const onPlain = (e) => { if (isRealOrientationSample(e)) { seen(); if (!sawAbsolute) onOrient(e); } };
  window.addEventListener('deviceorientationabsolute', onAbs, true);
  window.addEventListener('deviceorientation', onPlain, true);
  return function detach() {
    if (noDataTimer) clearTimeout(noDataTimer);
    window.removeEventListener('deviceorientationabsolute', onAbs, true);
    window.removeEventListener('deviceorientation', onPlain, true);
  };
}
