import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitSegments, toggleEdge, pickNearest, pickNearestOnTop, circularCentroid, exportFigures } from '../js/edit/figures.js';

test('splitSegments turns polylines into 2-point edges', () => {
  const out = splitSegments([{ name: 'X', abbr: 'X', lines: [[[0, 0], [1, 1], [2, 2]]] }]);
  assert.equal(out[0].lines.length, 2);
  assert.deepEqual(out[0].lines[0], [[0, 0], [1, 1]]);
  assert.deepEqual(out[0].lines[1], [[1, 1], [2, 2]]);
  assert.equal(out[0].abbr, 'X');
});

test('toggleEdge adds an absent edge and removes a present one (either orientation)', () => {
  const a = [10, 20], b = [30, 40];
  let lines = [];
  lines = toggleEdge(lines, a, b);
  assert.equal(lines.length, 1);
  lines = toggleEdge(lines, b, a); // present in reverse orientation -> removed
  assert.equal(lines.length, 0);
});

test('pickNearest returns the nearest visible point within maxDist, else null', () => {
  const projected = [
    { x: 100, y: 100, visible: true, ref: 'A' },
    { x: 105, y: 102, visible: true, ref: 'B' },
    { x: 50, y: 50, visible: false, ref: 'C' },
  ];
  assert.equal(pickNearest(projected, 103, 101, 12), 'B');
  assert.equal(pickNearest(projected, 300, 300, 12), null);
  assert.equal(pickNearest(projected, 50, 50, 12), null); // C is not visible
});

test('pickNearest measures from the footprint edge, so a disc beats a nearer point centre', () => {
  const projected = [
    { x: 100, y: 100, visible: true, ref: 'star' },
    { x: 115, y: 100, visible: true, r: 12, ref: 'sun' }, // disc edge reaches x=103
  ];
  // Tap inside the disc: the sun wins even though the star's centre is nearer (4px vs 11px).
  assert.equal(pickNearest(projected, 104, 100, 18), 'sun');
  // Tap clear of the disc on the star's side: the plain nearest point wins again.
  assert.equal(pickNearest(projected, 95, 100, 18), 'star');
});

test('circularCentroid handles the RA 0/360 wrap', () => {
  const [ra, dec] = circularCentroid([[359, 10], [1, 20]]);
  assert.ok(ra < 5 || ra > 355, `ra ${ra} should be near 0`);
  assert.ok(Math.abs(dec - 15) < 1e-6);
});

test('exportFigures drops empty figures and recomputes labels', () => {
  const out = exportFigures([
    { name: 'Orion', abbr: 'Ori', lines: [[[80, 0], [82, 2]]] },
    { name: 'Empty', abbr: 'Emp', lines: [] },
  ]);
  assert.equal(out.length, 1);
  assert.equal(out[0].name, 'Orion');
  assert.ok(Array.isArray(out[0].label) && out[0].label.length === 2);
  assert.deepEqual(out[0].lines, [[[80, 0], [82, 2]]]);
});

test('circularCentroid of no points is [0, 0], not NaN', () => {
  assert.deepEqual(circularCentroid([]), [0, 0]);
});

test('circularCentroid never reports RA 360 (rounding wraps to 0)', () => {
  const [ra] = circularCentroid([[359.999, 0]]);
  assert.ok(ra >= 0 && ra < 360, `ra ${ra} in [0, 360)`);
  assert.equal(ra, 0);
});

test('pickNearestOnTop: a small object drawn over a disc is tappable; elsewhere on the disc the disc wins', () => {
  const planet = { x: 200, y: 200, visible: true, r: 90, ref: 'Jupiter' };
  const moon = { x: 230, y: 205, visible: true, onTop: true, ref: 'Io' };      // transiting the disc
  const far = { x: 400, y: 200, visible: true, onTop: true, ref: 'Callisto' }; // well off the limb
  const star = { x: 500, y: 500, visible: true, ref: 'star' };
  const pts = [planet, moon, far, star];
  assert.equal(pickNearest(pts, 232, 206, 18), 'Jupiter', 'plain nearest: the disc swallows the moon');
  assert.equal(pickNearestOnTop(pts, 232, 206, 18), 'Io', 'a tap on the moon picks the moon');
  assert.equal(pickNearestOnTop(pts, 160, 180, 18), 'Jupiter', 'a tap elsewhere on the disc picks the planet');
  assert.equal(pickNearestOnTop(pts, 398, 201, 18), 'Callisto', 'off the disc it is ordinary nearest-pick');
  assert.equal(pickNearestOnTop(pts, 503, 498, 18), 'star');
  assert.equal(pickNearestOnTop(pts, 700, 700, 18), null);
  assert.equal(pickNearestOnTop([planet, { ...moon, visible: false }], 232, 206, 18), 'Jupiter', 'a hidden moon is not pickable');
});
