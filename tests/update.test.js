import { test } from 'node:test';
import assert from 'node:assert/strict';
import { watchRegistration, initUpdates, isDevHost } from '../js/ui/update.js';

const PROD = { hostname: 'cosmodial.app' };

// Minimal fakes: objects that record listeners and let tests fire them by name.
function fakeTarget(props = {}) {
  const listeners = {};
  return {
    ...props,
    listeners,
    addEventListener(type, fn) { (listeners[type] ??= []).push(fn); },
    fire(type) { for (const fn of listeners[type] ?? []) fn(); },
  };
}

test('watchRegistration reports an already-waiting worker (page loaded mid-update)', () => {
  const waiting = { id: 'w' };
  const ready = [];
  watchRegistration(fakeTarget({ waiting }), { controller: {} }, (w) => ready.push(w));
  assert.deepEqual(ready, [waiting]);
});

test('watchRegistration reports a worker that installs while an old one controls', () => {
  const reg = fakeTarget();
  const sw = { controller: {} };
  const ready = [];
  watchRegistration(reg, sw, (w) => ready.push(w));
  const worker = fakeTarget({ state: 'installing' });
  reg.installing = worker;
  reg.fire('updatefound');
  assert.deepEqual(ready, [], 'not ready while still installing');
  worker.state = 'installed';
  worker.fire('statechange');
  assert.deepEqual(ready, [worker]);
});

test('watchRegistration stays silent on first-ever install (nothing controlling yet)', () => {
  const reg = fakeTarget();
  const ready = [];
  watchRegistration(reg, { controller: null }, (w) => ready.push(w));
  const worker = fakeTarget({ state: 'installed' });
  reg.installing = worker;
  reg.fire('updatefound');
  worker.fire('statechange');
  assert.deepEqual(ready, [], 'first install is not an "update"');
});

test('initUpdates registers ./sw.js, reloads once on controllerchange, re-checks on visibility', async () => {
  const reg = fakeTarget({ updateCalls: 0, update() { this.updateCalls += 1; return Promise.resolve(); } });
  const sw = fakeTarget({ controller: {}, register: (url) => { sw.registered = url; return Promise.resolve(reg); } });
  const doc = fakeTarget({ hidden: false });
  let reloads = 0;
  initUpdates({ serviceWorker: sw, documentRef: doc, reload: () => { reloads += 1; }, onUpdateReady: () => {}, location: PROD });
  await Promise.resolve(); await Promise.resolve(); // let register() resolve
  assert.equal(sw.registered, './sw.js');

  doc.fire('visibilitychange');
  assert.equal(reg.updateCalls, 1, 'visible tab re-checks for updates');
  doc.hidden = true;
  doc.fire('visibilitychange');
  assert.equal(reg.updateCalls, 1, 'hidden tab does not');

  sw.fire('controllerchange');
  sw.fire('controllerchange');
  assert.equal(reloads, 1, 'reload exactly once, even if the event double-fires');
});

test('initUpdates is a no-op without serviceWorker support', () => {
  assert.doesNotThrow(() => initUpdates({ serviceWorker: undefined, documentRef: fakeTarget(), reload: () => {}, onUpdateReady: () => {} }));
});

test('watchRegistration keeps watching after an already-waiting worker (long sessions see later updates)', () => {
  const reg = fakeTarget({ waiting: { id: 'w1' } });
  const sw = { controller: {} };
  const ready = [];
  watchRegistration(reg, sw, (w) => ready.push(w));
  assert.equal(ready.length, 1, 'the waiting worker is reported immediately');
  const worker = fakeTarget({ state: 'installed' });
  reg.installing = worker;
  reg.fire('updatefound');
  worker.fire('statechange');
  assert.deepEqual(ready, [reg.waiting, worker], 'a later update in the same session is reported too');
});

test('isDevHost flags developer machines but not real domains or LAN IPs', () => {
  for (const hostname of ['', 'localhost', '127.0.0.1', '[::1]']) {
    assert.equal(isDevHost({ hostname }), true, `${hostname || 'file://'} is dev`);
  }
  assert.equal(isDevHost(undefined), true, 'a missing location reads as dev (no domain)');
  for (const hostname of ['cosmodial.app', '192.168.1.42']) {
    assert.equal(isDevHost({ hostname }), false, `${hostname} is not dev`);
  }
});

// The dev page lives at http://localhost:8080/cosmodial/ here; another project is served from the
// same origin under /other-app/. Teardown must only touch what belongs to this app.
const DEV = { hostname: 'localhost', href: 'http://localhost:8080/cosmodial/index.html?obj=M31' };
const OWN_SCOPE = 'http://localhost:8080/cosmodial/';

test('initUpdates skips registration on a dev host and tears down a stuck worker + caches', async () => {
  let unregistered = 0;
  const reg = { scope: OWN_SCOPE, unregister() { unregistered += 1; } };
  const sw = fakeTarget({ controller: {}, register: () => { throw new Error('should not register in dev'); },
    getRegistrations: () => Promise.resolve([reg]) });
  const deleted = [];
  const cacheStorage = { keys: () => Promise.resolve(['cosmodial-v13', 'cosmodial-v12']), delete: (k) => { deleted.push(k); return Promise.resolve(true); } };
  initUpdates({ serviceWorker: sw, documentRef: fakeTarget({ hidden: false }), reload: () => {}, onUpdateReady: () => {}, location: DEV, cacheStorage });
  await Promise.resolve(); await Promise.resolve();
  assert.equal(sw.registered, undefined, 'no worker registered on localhost');
  assert.equal(unregistered, 1, 'the stuck Cosmodial worker is unregistered');
  assert.deepEqual(deleted, ['cosmodial-v13', 'cosmodial-v12'], 'every Cosmodial cache cleared');
});

test("dev teardown leaves another app's caches and worker on the same origin alone", async () => {
  const unregistered = [];
  const mk = (scope) => ({ scope, unregister() { unregistered.push(scope); } });
  const sw = fakeTarget({ controller: {}, register: () => { throw new Error('should not register in dev'); },
    getRegistrations: () => Promise.resolve([mk(OWN_SCOPE), mk('http://localhost:8080/other-app/'), mk('http://localhost:8080/')]) });
  const deleted = [];
  const cacheStorage = { keys: () => Promise.resolve(['cosmodial-v13', 'other-app-v1']), delete: (k) => { deleted.push(k); return Promise.resolve(true); } };
  initUpdates({ serviceWorker: sw, documentRef: fakeTarget({ hidden: false }), reload: () => {}, onUpdateReady: () => {}, location: DEV, cacheStorage });
  await Promise.resolve(); await Promise.resolve();
  assert.deepEqual(unregistered, [OWN_SCOPE], 'only the worker scoped to this page\'s directory');
  assert.deepEqual(deleted, ['cosmodial-v13'], 'only cosmodial- caches');
});

test('initUpdates survives a rejecting register() and still reloads on takeover', async () => {
  const sw = fakeTarget({ controller: {}, register: () => Promise.reject(new Error('https required')) });
  let reloads = 0;
  initUpdates({ serviceWorker: sw, documentRef: fakeTarget({ hidden: false }), reload: () => { reloads += 1; }, onUpdateReady: () => {}, location: PROD });
  await Promise.resolve(); await Promise.resolve();
  sw.fire('controllerchange');
  assert.equal(reloads, 1, 'controllerchange wiring lives outside the register() promise');
});
