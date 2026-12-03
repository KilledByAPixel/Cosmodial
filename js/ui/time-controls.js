import { attachPopover } from './popover.js';

const HOUR = 3.6e6;
const DAY = 24 * HOUR;
const pad = (n) => String(n).padStart(2, '0');
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// 24h local HH:MM.
export function formatClock(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}
// 24h local HH:MM:SS (for the live ticking readout).
export function formatClockSeconds(date) {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
// Short local date, e.g. "Sun Jun 7" (fixed labels so it's deterministic and locale-independent).
export function formatDate(date) {
  return `${WEEKDAYS[date.getDay()]} ${MONTHS[date.getMonth()]} ${date.getDate()}`;
}
// Value string for an <input type="datetime-local"> (local, minute precision).
export function toLocalInputValue(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

// Position 0..1 of `instant` within [start,end] (clamped).
export function scrubFraction(instant, start, end) {
  const a = start.getTime(), b = end.getTime();
  if (b <= a) return 0;
  return Math.min(1, Math.max(0, (instant.getTime() - a) / (b - a)));
}
// Instant (Date) at fraction 0..1 within [start,end] (fraction clamped).
export function scrubInstant(fraction, start, end) {
  const a = start.getTime(), b = end.getTime();
  const f = Math.min(1, Math.max(0, fraction));
  return new Date(a + f * (b - a));
}

// Local midnight (00:00:00.000) of the day containing `date`.
export function startOfDay(date) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}
// The local midnight that ENDS the day starting at `start` (a local midnight). Not start + 24 h:
// a daylight-saving change makes the day 23 or 25 hours long, so step a day and a half ahead
// (inside the next day either way) and snap back to that day's midnight.
function nextMidnight(start) {
  return startOfDay(new Date(start.getTime() + 1.5 * DAY));
}
// Where `instant` sits within its local day, as 0..1 (00:00 -> 0, the next midnight -> 1).
export function dayFraction(instant) {
  const start = startOfDay(instant);
  return scrubFraction(instant, start, nextMidnight(start));
}
// Instant at `fraction` of the day that `refDay` falls on.
export function instantOnDay(fraction, refDay) {
  const start = startOfDay(refDay);
  return scrubInstant(fraction, start, nextMidnight(start));
}

// The scrubber's top end must stay INSIDE the shown day: fraction 1.0 is midnight of the NEXT
// day, so setting it moved the panel onto that day, the slider re-read as 0, and a still-held
// pointer at the right edge walked the clock forward a day per input event (a runaway). The
// slider therefore tops out at 23:59 — the last minute of the day it is scrubbing.
export const MAX_DAY_FRACTION = 1 - 60000 / DAY;

// Day-roll for the scrubber's ARROW KEYS: a deliberate keypress at a rail crosses into the
// neighbouring day — right at 23:59 lands on the next day's 00:00, left at 00:00 on the previous
// day's 23:59 — which a held drag deliberately never does (see MAX_DAY_FRACTION). Returns the
// new instant, or null when not at the matching rail (the range input steps normally then).
// The ±half-day reference before startOfDay/instantOnDay keeps DST-odd days (23/25 h) honest.
// dir: +1 = right/up, -1 = left/down.
export function dayRollInstant(dir, instant) {
  const f = dayFraction(instant);
  const start = startOfDay(instant).getTime();
  if (dir > 0 && f >= MAX_DAY_FRACTION - 1e-9) return startOfDay(new Date(start + 1.5 * DAY));
  if (dir < 0 && f <= 1e-9) return instantOnDay(MAX_DAY_FRACTION, new Date(start - 0.5 * DAY));
  return null;
}

// Build the time control: a compact chip (live clock / paused date+time) that opens a popover with
// Play/Pause, the 24h day scrubber, and a datetime field. Drives store.setTime; ticks the clock.
export function buildTimeControls(store) {
  const el = document.createElement('div');
  el.className = 'ctrl ctrl-time';
  el.innerHTML = `
    <button type="button" class="time-chip" data-chip title="Time controls"></button>
    <div class="popover time-panel" hidden>
      <div class="time-row">
        <button type="button" data-playpause></button>
        <span class="now-badge" data-status></span>
      </div>
      <input type="range" data-scrub min="0" max="1000" value="0" title="Scrub through the day" />
      <input type="datetime-local" data-datetime title="Jump to a date/time" />
    </div>`;

  const chip = el.querySelector('[data-chip]');
  const panel = el.querySelector('.time-panel');
  const status = el.querySelector('[data-status]');
  const scrub = el.querySelector('[data-scrub]');
  const playpause = el.querySelector('[data-playpause]');
  const datetime = el.querySelector('[data-datetime]');

  // The instant currently shown (real now when live, else the paused instant).
  const shownInstant = () => {
    const t = store.getState().time;
    return t.live ? new Date() : new Date(t.instant);
  };

  // Play/Pause: pause freezes at the current instant; play returns to live "now".
  playpause.addEventListener('click', () => {
    if (store.getState().time.live) store.setTime(new Date(), false);
    else store.setTime(null, true);
  });

  // Scrubber: jump to a time within the currently-shown day (grabbing it pauses live mode).
  // The fraction is clamped below 1.0 so the far right edge means "end of THIS day", not
  // "midnight of the next" (see MAX_DAY_FRACTION).
  scrub.addEventListener('input', () => {
    store.setTime(instantOnDay(Math.min(Number(scrub.value) / 1000, MAX_DAY_FRACTION), shownInstant()), false);
  });

  // Arrow keys roll ACROSS days at the rails (see dayRollInstant). preventDefault is essential:
  // the range input's own step would otherwise fire 'input' after the roll and re-scrub the
  // freshly-landed day right back toward the rail.
  scrub.addEventListener('keydown', (e) => {
    const dir = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? 1
      : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? -1 : 0;
    const roll = dir && dayRollInstant(dir, shownInstant());
    if (!roll) return;
    e.preventDefault();
    store.setTime(roll, false);
  });

  // Explicit date/time entry.
  datetime.addEventListener('change', (e) => {
    const d = new Date(e.target.value);
    if (!Number.isNaN(d.getTime())) store.setTime(d, false);
  });

  const update = () => {
    const live = store.getState().time.live;
    const d = shownInstant();
    // The chip alone always shows whether you're live (green ●) or time-travelling (⏸ + date).
    chip.textContent = live ? `● ${formatClock(d)}` : `⏸ ${formatDate(d)} · ${formatClock(d)}`;
    chip.classList.toggle('live', live);
    playpause.textContent = live ? '⏸ Pause' : '▶ Live';
    playpause.setAttribute('aria-pressed', String(!live));
    status.textContent = live
      ? `● ${formatDate(d)} · ${formatClockSeconds(d)}`
      : `⏸ ${formatDate(d)} · ${formatClock(d)}`;
    status.classList.toggle('live', live);
    scrub.value = String(Math.round(dayFraction(d) * 1000));
    // Keep the date field reflecting the active instant, but don't fight the user while editing it.
    if (typeof document === 'undefined' || document.activeElement !== datetime) {
      datetime.value = toLocalInputValue(d);
    }
  };
  store.subscribe(update);
  setInterval(update, 1000); // ticks the live clock readout (display only; sky recompute is in main.js)
  update();
  attachPopover(chip, panel); // stays open while scrubbing; outside-tap / Escape closes
  return el;
}
