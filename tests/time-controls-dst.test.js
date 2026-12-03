// DST-change days are 23 or 25 hours long. The zone is pinned BEFORE anything touches Date; each
// test file runs in its own process, so this does not leak into the other suites.
process.env.TZ = 'America/Chicago';

import { test } from 'node:test';
import assert from 'node:assert/strict';

const { dayFraction, instantOnDay, MAX_DAY_FRACTION, dayRollInstant } = await import('../js/ui/time-controls.js');

test('spring-forward day (23 h): the slider top stays on the same date', () => {
  const noon = new Date(2026, 2, 8, 12);
  assert.equal(instantOnDay(MAX_DAY_FRACTION, noon).getDate(), 8);
  assert.equal(instantOnDay(1, noon).getTime(), new Date(2026, 2, 9).getTime());
});

test('fall-back day (25 h): 23:30 is reachable and round-trips', () => {
  const late = new Date(2026, 10, 1, 23, 30);
  const f = dayFraction(late);
  assert.ok(f < MAX_DAY_FRACTION);
  assert.equal(instantOnDay(f, late).getTime(), late.getTime());
});

test('arrow-key day roll on the 23 h day lands on the next midnight', () => {
  const top = instantOnDay(MAX_DAY_FRACTION, new Date(2026, 2, 8, 12));
  assert.equal(dayRollInstant(+1, top).getTime(), new Date(2026, 2, 9).getTime());
});
