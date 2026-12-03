import { test } from 'node:test';
import assert from 'node:assert/strict';
import { COMETS, activeCometSet, cometHelioEqjAu, cometMagnitude, cometCoverage } from '../js/core/comets.js';

// JPL Horizons Sun-centred ICRF vectors (AU) — fetched once via scripts/fetch-comet-data.mjs
// (EPHEM_TYPE=VECTORS, CENTER='500@10', REF_PLANE=FRAME, OUT_UNITS=AU-D), fetched 2026-06-11.
// Two instants per element set: at its epoch (tolEpoch) and 120 days later (tolDrift).
// (Encke's sets other than 1997 and 2023 were added, and fetched, on 2026-12-03.)
const TOL_EPOCH = 2e-4, TOL_DRIFT = 0.01; // AU
const FIXTURES = [
  { id: '1P', setIndex: 0, jdTdb: 2446480.5, xyzAu: [7.943340152665264E-02, -6.046832115174712E-01, -1.290236846873692E-01], tol: TOL_EPOCH },
  { id: '1P', setIndex: 0, jdTdb: 2446600.5, xyzAu: [-2.230714260536646E+00, -3.003941792937741E-02, -6.293006889847671E-01], tol: TOL_DRIFT },
  { id: '1P', setIndex: 1, jdTdb: 2474060.5, xyzAu: [-3.617539574114182E-01, -6.770533985363930E-01, -2.722259952376361E-01], tol: TOL_EPOCH },
  { id: '1P', setIndex: 1, jdTdb: 2474180.5, xyzAu: [-2.438674497903611E+00, 7.232611036791493E-02, -6.768773616709186E-01], tol: TOL_DRIFT },
  { id: '2P', setIndex: 0, jdTdb: 2448150.5, xyzAu: [7.215448790364396E-01, 5.421285711535383E-01, 4.468093163090868E-01], tol: TOL_EPOCH },
  { id: '2P', setIndex: 0, jdTdb: 2448270.5, xyzAu: [6.696483068637128E-01, -1.163435572168324E+00, -7.209397781134260E-01], tol: TOL_DRIFT },
  { id: '2P', setIndex: 1, jdTdb: 2449350.5, xyzAu: [7.194110522956464E-01, 5.423259900667914E-01, 4.466522827747391E-01], tol: TOL_EPOCH },
  { id: '2P', setIndex: 1, jdTdb: 2449470.5, xyzAu: [6.711713118865110E-01, -1.164052288430122E+00, -7.210041695352852E-01], tol: TOL_DRIFT },
  { id: '2P', setIndex: 2, jdTdb: 2450600.5, xyzAu: [-3.348096080666196E-01, -1.648006565076518E-01, -1.481241696181571E-01], tol: TOL_EPOCH },
  { id: '2P', setIndex: 2, jdTdb: 2450720.5, xyzAu: [1.303158548732328E+00, -1.440730396277288E+00, -8.413819935120244E-01], tol: TOL_DRIFT },
  { id: '2P', setIndex: 3, jdTdb: 2451760.5, xyzAu: [5.750289262974533E-01, 5.482128625134675E-01, 4.318765097833566E-01], tol: TOL_EPOCH },
  { id: '2P', setIndex: 3, jdTdb: 2451880.5, xyzAu: [7.297795776027542E-01, -1.209756908373946E+00, -7.413085582264186E-01], tol: TOL_DRIFT },
  { id: '2P', setIndex: 4, jdTdb: 2452960.5, xyzAu: [7.122514282643205E-01, 5.545570153598796E-01, 4.510046688573964E-01], tol: TOL_EPOCH },
  { id: '2P', setIndex: 4, jdTdb: 2453080.5, xyzAu: [6.481973218838040E-01, -1.164972300535170E+00, -7.198895910211005E-01], tol: TOL_DRIFT },
  { id: '2P', setIndex: 5, jdTdb: 2454170.5, xyzAu: [6.340121982156521E-01, 5.522281941450787E-01, 4.408515791304773E-01], tol: TOL_EPOCH },
  { id: '2P', setIndex: 5, jdTdb: 2454290.5, xyzAu: [6.950054217391552E-01, -1.191253533948970E+00, -7.323044486336242E-01], tol: TOL_DRIFT },
  { id: '2P', setIndex: 6, jdTdb: 2455375.5, xyzAu: [6.445504478281691E-01, 5.484141486133145E-01, 4.399484114766971E-01], tol: TOL_EPOCH },
  { id: '2P', setIndex: 6, jdTdb: 2455495.5, xyzAu: [7.016947584060833E-01, -1.188137561929931E+00, -7.300596373572193E-01], tol: TOL_DRIFT },
  { id: '2P', setIndex: 7, jdTdb: 2456580.5, xyzAu: [6.043466105008971E-01, 5.461727730150759E-01, 4.340718423756729E-01], tol: TOL_EPOCH },
  { id: '2P', setIndex: 7, jdTdb: 2456700.5, xyzAu: [7.253347332518080E-01, -1.200952944053104E+00, -7.361686425175477E-01], tol: TOL_DRIFT },
  { id: '2P', setIndex: 8, jdTdb: 2457780.5, xyzAu: [7.001839436655692E-01, 5.511112568472470E-01, 4.476048313193710E-01], tol: TOL_EPOCH },
  { id: '2P', setIndex: 8, jdTdb: 2457900.5, xyzAu: [6.664169504602586E-01, -1.169544695296564E+00, -7.210821708324987E-01], tol: TOL_DRIFT },
  { id: '2P', setIndex: 9, jdTdb: 2458985.5, xyzAu: [6.720405717800512E-01, 5.510492223509529E-01, 4.443162839247350E-01], tol: TOL_EPOCH },
  { id: '2P', setIndex: 9, jdTdb: 2459105.5, xyzAu: [6.811600129806002E-01, -1.179083112893073E+00, -7.256554211646914E-01], tol: TOL_DRIFT },
  { id: '2P', setIndex: 10, jdTdb: 2460200.5, xyzAu: [6.358961902963940E-01, 5.585073331682420E-01, 4.378825363627586E-01], tol: TOL_EPOCH },
  { id: '2P', setIndex: 10, jdTdb: 2460320.5, xyzAu: [6.958230740470909E-01, -1.193087282778489E+00, -7.220964788987276E-01], tol: TOL_DRIFT },
  { id: '2P', setIndex: 11, jdTdb: 2461405.5, xyzAu: [6.745941088441845E-01, 5.592870640503783E-01, 4.426422337542080E-01], tol: TOL_EPOCH },
  { id: '2P', setIndex: 11, jdTdb: 2461525.5, xyzAu: [6.752629169385345E-01, -1.180427296212680E+00, -7.160201024525727E-01], tol: TOL_DRIFT },
  { id: '2P', setIndex: 12, jdTdb: 2462610.5, xyzAu: [7.128720678692188E-01, 5.620017371573477E-01, 4.481797801721497E-01], tol: TOL_EPOCH },
  { id: '2P', setIndex: 12, jdTdb: 2462730.5, xyzAu: [6.481320272059469E-01, -1.167017451486214E+00, -7.095163009852482E-01], tol: TOL_DRIFT },
  { id: '2P', setIndex: 13, jdTdb: 2463820.5, xyzAu: [6.240257996994146E-01, 5.560444108895976E-01, 4.351654629844582E-01], tol: TOL_EPOCH },
  { id: '2P', setIndex: 13, jdTdb: 2463940.5, xyzAu: [7.081030931848230E-01, -1.197179833709287E+00, -7.235570008254845E-01], tol: TOL_DRIFT },
  { id: '2P', setIndex: 14, jdTdb: 2465025.5, xyzAu: [6.586909103371059E-01, 5.615123778620918E-01, 4.417067185541497E-01], tol: TOL_EPOCH },
  { id: '2P', setIndex: 14, jdTdb: 2465145.5, xyzAu: [6.780198969127096E-01, -1.185570975948030E+00, -7.181363886444954E-01], tol: TOL_DRIFT },
  { id: '55P', setIndex: 0, jdTdb: 2450870.5, xyzAu: [4.086392247888209E-01, 7.917057651171489E-01, 4.014234287935450E-01], tol: TOL_EPOCH },
  { id: '55P', setIndex: 0, jdTdb: 2450990.5, xyzAu: [1.630968133039227E+00, -6.937122152254761E-01, -9.614139986091917E-01], tol: TOL_DRIFT },
  { id: '55P', setIndex: 1, jdTdb: 2462990.5, xyzAu: [8.112193713653033E-02, 8.465023265019327E-01, 5.353067452365354E-01], tol: TOL_EPOCH },
  { id: '55P', setIndex: 1, jdTdb: 2463110.5, xyzAu: [1.568957962085288E+00, -5.209465509068416E-01, -8.244917687801182E-01], tol: TOL_DRIFT },
  { id: '109P', setIndex: 0, jdTdb: 2448980.5, xyzAu: [7.766794258755866E-01, -5.891943367190682E-01, -7.633606117214700E-02], tol: TOL_EPOCH },
  { id: '109P', setIndex: 0, jdTdb: 2449100.5, xyzAu: [-3.584983579241352E-02, -2.165704988701833E-01, -2.220277990797049E+00], tol: TOL_DRIFT },
  { id: '109P', setIndex: 1, jdTdb: 2497560.5, xyzAu: [-1.239514300155485E+00, 1.187809284187473E+00, 2.454737477884090E+00], tol: TOL_EPOCH },
  { id: '109P', setIndex: 1, jdTdb: 2497680.5, xyzAu: [6.553242905569370E-02, 1.218332124419993E-01, 1.576708660874543E+00], tol: TOL_DRIFT },
  { id: 'C/1995 O1', setIndex: 0, jdTdb: 2450539.5, xyzAu: [-1.211145519395226E-01, 2.548681938409467E-01, 8.695315190021796E-01], tol: TOL_EPOCH },
  { id: 'C/1995 O1', setIndex: 0, jdTdb: 2450659.5, xyzAu: [-3.179919116256172E-01, 1.889021161408616E+00, -9.280462692774171E-01], tol: TOL_DRIFT },
  { id: 'C/2020 F3', setIndex: 0, jdTdb: 2459036.5, xyzAu: [2.200839683613764E-01, -1.775828091488398E-02, 2.084362287542257E-01], tol: TOL_EPOCH },
  { id: 'C/2020 F3', setIndex: 0, jdTdb: 2459156.5, xyzAu: [-1.108356607708764E+00, -2.043658038319095E+00, -7.682484295975281E-01], tol: TOL_DRIFT },
  { id: 'C/2023 A3', setIndex: 0, jdTdb: 2460588.5, xyzAu: [3.689186827738107E-01, 2.350270484849886E-01, 3.006952743560795E-02], tol: TOL_EPOCH },
  { id: 'C/2023 A3', setIndex: 0, jdTdb: 2460708.5, xyzAu: [1.015129406387468E+00, -2.071605833009110E+00, 8.317879324181028E-01], tol: TOL_DRIFT },
  { id: '1I', setIndex: 0, jdTdb: 2458059.5, xyzAu: [1.429214878711522E+00, 5.095679218458040E-01, 3.153756575533933E-01], tol: TOL_EPOCH },
  { id: '1I', setIndex: 0, jdTdb: 2458179.5, xyzAu: [3.774407875780946E+00, 5.123908500652280E-01, 1.339409660007642E+00], tol: TOL_DRIFT },
  { id: '2I', setIndex: 0, jdTdb: 2458826.5, xyzAu: [-1.636854720100353E+00, 1.131785452980355E+00, -2.569095956224782E-01], tol: TOL_EPOCH },
  { id: '2I', setIndex: 0, jdTdb: 2458946.5, xyzAu: [-1.875969309554346E+00, -4.307412154391843E-01, -2.699154840575518E+00], tol: TOL_DRIFT },
  { id: '3I', setIndex: 0, jdTdb: 2460978.5, xyzAu: [-1.317919208541847E+00, -3.190279625848774E-01, -4.024762615527163E-02], tol: TOL_EPOCH },
  { id: '3I', setIndex: 0, jdTdb: 2461098.5, xyzAu: [-1.905394832880574E+00, 3.822312101035846E+00, 1.465194655516428E+00], tol: TOL_DRIFT },
];

// The interstellar visitors get looser sanity bounds: hyperbolic e (Borisov 3.36, 3I/ATLAS 6.14),
// Borisov's q of 2.0 AU, and 'Oumuamua's asteroid-H standing in as M1 (22.08 — no coma).
const INTERSTELLAR = new Set(['1I', '2I', '3I']);

test('catalogue covers the 7 comets + 3 interstellar visitors with sane fields', () => {
  assert.equal(COMETS.length, 10);
  const ids = new Set(COMETS.map((c) => c.id));
  assert.equal(ids.size, 10, 'unique ids');
  for (const c of COMETS) {
    const iso = INTERSTELLAR.has(c.id);
    assert.ok(c.name && c.blurb && c.color, c.id);
    assert.ok(Number.isFinite(c.M1) && c.M1 > -3 && c.M1 < (iso ? 23 : 16), `${c.id} M1`);
    assert.ok(Number.isFinite(c.K1) && c.K1 >= 2 && c.K1 <= 25, `${c.id} K1`);
    assert.ok(c.sets.length >= 1, c.id);
    for (const s of c.sets) {
      assert.ok(s.q_au > 0.1 && s.q_au < (iso ? 2.5 : 1.2), `${c.id} q`);
      assert.ok(s.e > 0.5 && s.e < (iso ? 7 : 1.05), `${c.id} e`);
      assert.notEqual(s.e, 1, `${c.id} e: exactly-parabolic rows hit the hyperbolic branch's a=q/(1-e) singularity`);
      assert.ok(s.validFromJd < s.validToJd, `${c.id} window ordered`);
      assert.ok(Number.isFinite(s.tpJd) && Number.isFinite(s.i_deg) && Number.isFinite(s.node_deg) && Number.isFinite(s.peri_deg), c.id);
    }
  }
});

test('activeCometSet honors validity windows and picks the nearest epoch', () => {
  const comet = { sets: [
    { epochJd: 1000, validFromJd: 500, validToJd: 1500 },
    { epochJd: 2000, validFromJd: 1400, validToJd: 2500 },
  ] };
  assert.equal(activeCometSet(comet, 400), null, 'before all windows');
  assert.equal(activeCometSet(comet, 3000), null, 'after all windows');
  assert.equal(activeCometSet(comet, 900).epochJd, 1000);
  assert.equal(activeCometSet(comet, 1450).epochJd, 1000, 'overlap: nearest epoch wins');
  assert.equal(activeCometSet(comet, 2400).epochJd, 2000);
});

test('propagator: r equals q exactly at perihelion, elliptic and hyperbolic', () => {
  const base = { i_deg: 0, node_deg: 0, peri_deg: 0, tpJd: 2451545.0 };
  for (const e of [0.0, 0.848, 0.967, 0.9992, 1.0001, 1.05]) {
    const set = { ...base, q_au: 0.6, e };
    const r = Math.hypot(...cometHelioEqjAu(set, 2451545.0));
    assert.ok(Math.abs(r - 0.6) < 1e-9, `e=${e}: r=${r}`);
  }
});

test('propagator: high-e orbits are symmetric about perihelion and recede (both branches)', () => {
  for (const e of [0.9992, 1.0001]) {
    const set = { q_au: 0.6, e, i_deg: 45, node_deg: 30, peri_deg: 60, tpJd: 2451545.0 };
    const rBefore = Math.hypot(...cometHelioEqjAu(set, 2451545.0 - 200));
    const rAfter = Math.hypot(...cometHelioEqjAu(set, 2451545.0 + 200));
    assert.ok(Math.abs(rBefore - rAfter) < 1e-9, `e=${e}: time-symmetric distance`);
    assert.ok(rAfter > 0.6 && rAfter < 10, `e=${e}: recedes sensibly: ${rAfter}`);
  }
});

test('propagator: elliptic orbit is periodic across multiple revolutions (mean-anomaly wrap)', () => {
  // Encke-like: a = q/(1-e), period P = 2π/n days; r at tp+3P must equal r at tp (= q).
  const set = { q_au: 0.33, e: 0.85, i_deg: 12, node_deg: 334, peri_deg: 187, tpJd: 2451545.0 };
  const a = set.q_au / (1 - set.e);
  const periodDays = (2 * Math.PI) / (0.01720209894846 * Math.pow(a, -1.5));
  const r = Math.hypot(...cometHelioEqjAu(set, 2451545.0 + 3 * periodDays));
  assert.ok(Math.abs(r - set.q_au) < 1e-9, `r at tp+3P: ${r}`);
});

test('oracle: propagator matches JPL Horizons heliocentric vectors', () => {
  for (const f of FIXTURES) {
    const comet = COMETS.find((c) => c.id === f.id);
    const p = cometHelioEqjAu(comet.sets[f.setIndex], f.jdTdb); // TT vs TDB < 2 ms — irrelevant
    const err = Math.hypot(p[0] - f.xyzAu[0], p[1] - f.xyzAu[1], p[2] - f.xyzAu[2]);
    assert.ok(err < f.tol, `${f.id}[${f.setIndex}] @ ${f.jdTdb}: ${err.toExponential(2)} AU off (tol ${f.tol})`);
  }
});

test('cometMagnitude reduces to M1 at r = delta = 1 AU and dims with distance', () => {
  assert.ok(Math.abs(cometMagnitude(5.5, 8, 1, 1) - 5.5) < 1e-12);
  assert.ok(cometMagnitude(5.5, 8, 10, 10) > cometMagnitude(5.5, 8, 1, 1));
});

test('cometCoverage spans the outermost validity windows as years', () => {
  const comet = { sets: [
    { validFromJd: 2415020.5, validToJd: 2459945.5 },   // 1900 -> 2023
    { validFromJd: 2459945.5, validToJd: 2491721.5 },   // 2023 -> 2110
  ] };
  assert.equal(cometCoverage(comet), '1900–2110');
});

// The rule from the comets.js header: a window never spans a perihelion passage other than its
// own apparition's. Two-body timing error grows with every passage the fit did not cover.
test('each elliptic element set covers at most one perihelion passage', () => {
  for (const c of COMETS) {
    for (const [i, s] of c.sets.entries()) {
      if (s.e >= 1) continue; // hyperbolic: a single pass, nothing to repeat
      const periodDays = 365.25 * (s.q_au / (1 - s.e)) ** 1.5;
      const kLo = Math.ceil((s.validFromJd - s.tpJd) / periodDays);
      const kHi = Math.floor((s.validToJd - s.tpJd) / periodDays);
      const passages = Math.max(0, kHi - kLo + 1);
      assert.ok(passages <= 1,
        `${c.id}[${i}]: window holds ${passages} perihelion passages (period ${(periodDays / 365.25).toFixed(1)} yr)`);
    }
  }
});
