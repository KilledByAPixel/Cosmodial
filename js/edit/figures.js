const EPS = 1e-3; // deg; clicked stars use exact catalog coords, so a tiny epsilon is plenty.
const samePt = (a, b) => Math.abs(a[0] - b[0]) < EPS && Math.abs(a[1] - b[1]) < EPS;
const sameEdge = (seg, a, b) =>
  (samePt(seg[0], a) && samePt(seg[1], b)) || (samePt(seg[0], b) && samePt(seg[1], a));

// Normalize each figure's polylines into 2-point segments (one edge each). Preserves name + abbr.
export function splitSegments(figures) {
  return figures.map((f) => {
    const lines = [];
    for (const poly of f.lines) {
      for (let i = 0; i + 1 < poly.length; i++) lines.push([poly[i], poly[i + 1]]);
    }
    return { name: f.name, abbr: f.abbr, lines };
  });
}

// Toggle edge A-B (each [ra,dec]) in an array of 2-point segments: remove if present, else append.
export function toggleEdge(lines, a, b) {
  const idx = lines.findIndex((seg) => sameEdge(seg, a, b));
  if (idx >= 0) return lines.filter((_, i) => i !== idx);
  return [...lines, [a, b]];
}

// Nearest item to (x,y) within maxDist px among projected points [{x,y,visible,ref,r?}]. Returns ref|null.
// r (default 0) is a point's on-screen footprint radius: distance is measured from the footprint's
// edge and goes negative inside it, so a disc beats a point object peeking out from behind it.
export function pickNearest(projected, x, y, maxDist) {
  let best = null, bd = maxDist;
  for (const p of projected) {
    if (!p.visible) continue;
    const d = Math.hypot(p.x - x, p.y - y) - (p.r || 0);
    if (d <= bd) { bd = d; best = p.ref; }
  }
  return best;
}

// pickNearest, plus one exception for small objects drawn ON TOP of a disc (a moon crossing its
// planet's face): points flagged onTop win over a disc whose footprint contains the tap, provided
// the tap is within topDist px of them. Without it the disc's negative edge distance always
// beats the moon in front of it. Everywhere else the result is plain pickNearest.
export function pickNearestOnTop(projected, x, y, maxDist, topDist = 10) {
  const best = pickNearest(projected, x, y, maxDist);
  const disc = projected.find((p) => p.ref === best && p.visible);
  const insideDisc = !!disc && (disc.r || 0) > 0 && Math.hypot(disc.x - x, disc.y - y) < disc.r;
  if (!insideDisc) return best;
  const top = pickNearest(projected.filter((p) => p.onTop), x, y, topDist);
  return top !== null ? top : best;
}

// Circular-mean RA + plain-mean Dec of [ra,dec] points (label position; handles 0/360 wrap).
export function circularCentroid(pts) {
  if (!pts.length) return [0, 0]; // no points: a defined label position rather than NaN
  const r = Math.PI / 180;
  let sin = 0, cos = 0, dec = 0;
  for (const [ra, d] of pts) { sin += Math.sin(ra * r); cos += Math.cos(ra * r); dec += d; }
  const round = (v) => Math.round(v * 100) / 100;
  const ra = ((Math.atan2(sin, cos) / r) + 360) % 360;
  return [round(ra) % 360, round(dec / pts.length)]; // 359.999 rounds up to 360, which is 0
}

// Serialize figures to the constellations.json shape (drops empties, recomputes labels). Keeps abbr.
export function exportFigures(figures) {
  return figures
    .filter((f) => f.lines.length > 0)
    .map((f) => ({ name: f.name, abbr: f.abbr, label: circularCentroid(f.lines.flat()), lines: f.lines }));
}
