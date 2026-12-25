// Run with: node --test sofa-summit/test/*.test.js
const test = require('node:test'), assert = require('node:assert/strict');
const T = require('../track.js'), P = T.piece;
const build = (...items) => T.layout(T.center({ name: 't', x: 0, z: 0, items }));
const run = (L, car = 'comet') => T.forecast(L, car);
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} is not close to ${b}`);

test('every piece starts and ends level, joins up, and keeps a true frame', () => {
  for (const kind of T.KINDS) {
    const L = build(P('start', { h: 16 }), P('straight', { len: 14 }), P(kind), P('straight'));
    assert.deepEqual(L.pieces.map(p => p.bad), [null, null, null, null], kind);
    for (const p of L.pieces) for (const q of [L.S[p.i0], L.S[p.i1]]) { near(q.t[1], 0, 2e-3); near(q.u[1], 1, 2e-3); }
    L.S.forEach((q, i) => {
      for (const [a, b] of [[q.t, q.u], [q.u, q.r], [q.r, q.t]]) near(a[0] * b[0] + a[1] * b[1] + a[2] * b[2], 0, 1e-6);
      if (i) assert.ok(q.s - L.S[i - 1].s < 0.5, `${kind} has a hole at sample ${i}`);
    });
  }
});

test('a loop needs speed', () => {
  assert.equal(run(build(P('start', { h: 14 }), P('slope', { drop: 12 }), P('loop', { r: 3 }), P('straight'))).ok, true);
  const slow = run(build(P('start', { h: 14 }), P('slope', { drop: 5 }), P('loop', { r: 3 }), P('straight')));
  assert.equal(slow.fail.why, 'upside'); assert.equal(slow.fail.piece, 2);
});

test('banking a tight curve keeps a fast car on', () => {
  const at = bank => run(build(P('start', { h: 14 }), P('slope', { drop: 12 }), P('curve', { r: 4, bank }), P('straight')));
  assert.equal(at(0).fail.why, 'curve'); assert.equal(at(50).ok, true);
});

test('jumps: cleared with speed, short without, and longer when faster', () => {
  const at = (drop, gap) => run(build(P('start', { h: 20 }), P('slope', { drop, len: 16 }), P('jump', { gap }), P('straight', { len: 20 })));
  assert.equal(at(8, 6).ok, true); assert.equal(at(2, 10).fail.why, 'short'); assert.ok(at(14, 6).air > at(8, 6).air);
});

test('climbing higher than the start stalls, and a booster fixes it', () => {
  const up = P('slope', { drop: -8, len: 14 });
  assert.equal(run(build(P('start', { h: 5 }), P('slope', { drop: 5 }), up)).fail.why, 'slow');
  assert.equal(run(build(P('start', { h: 5 }), P('slope', { drop: 5 }), P('boost', { power: 4 }), up)).ok, true);
});

test('brakes slow a car down and block walls stop a slow one', () => {
  const v = to => { const L = build(P('start', { h: 16 }), P('slope', { drop: 14, len: 16 }), P('brake', { to }), P('straight')), f = run(L); return f.speeds[L.pieces[3].i1 - 3]; };
  assert.ok(v(8) < v(20)); assert.ok(v(8) < 12);
  assert.equal(run(build(P('start', { h: 4, push: 1 }), P('wall', { rows: 4 }))).fail.why, 'wall');
});

test('track in the floor, in itself or in the book tower is flagged and crashes the car', () => {
  const low = build(P('start', { h: 4 }), P('slope', { drop: 9 })); assert.equal(low.pieces[1].bad, 'floor'); assert.equal(run(low).fail.why, 'clash:floor');
  const ring = [1, 2, 3, 4].map(() => P('curve', { r: 6, bank: 0 }));
  assert.ok(['tower', 'track'].includes(build(P('start', { h: 6 }), ...ring).pieces.at(-1).bad));
  const over = build(P('start', { h: 14 }), P('slope', { drop: 3, len: 12 }), P('spiral', { turns: 2, drop: 0, bank: 0 })); assert.equal(over.pieces[2].bad, 'track');
});

test('energy is never created without a booster', () => {
  const L = build(P('start', { h: 18, push: 1 }), P('slope', { drop: 10, len: 14 }), P('loop'), P('hill'), P('curve'), P('slope'), P('straight')), r = new T.Run(L, 'needle');
  const e = () => r.v * r.v / 2 + T.G * r.p[1]; let last = Infinity;
  while (!r.done && !r.finished) { r.step(); if (r.mode === 'track') { assert.ok(e() < last + 0.6, `gained energy at ${r.s}`); last = Math.min(last, e()); } }
});

test('the live run matches the forecast exactly', () => {
  for (const d of T.PRESETS) for (const car in T.CARS) {
    const L = T.layout(d), f = T.forecast(L, car), r = new T.Run(L, car); let n = 0;
    while (!r.done && n++ < 40000) r.step();
    assert.ok(r.done, 'run never ended'); assert.equal(r.finished, f.ok); if (f.ok) { assert.equal(r.finishTime, f.time); assert.equal(r.points, f.points); }
  }
});

test('the tracks in the box are clean and at least four cars finish each', () => {
  for (const d of T.PRESETS) {
    const L = T.layout(d); assert.deepEqual(L.pieces.filter(p => p.bad), [], d.name); assert.equal(run(L).ok, true, d.name);
    assert.ok(Object.keys(T.CARS).filter(c => run(L, c).ok).length >= 4, d.name);
  }
});

test('share codes survive a round trip and junk is refused', () => {
  for (const d of T.PRESETS) { const b = T.decode(T.encode({ ...d, name: 'Zoë; <b>1,2</b> 🦊' })); assert.deepEqual(b.items, d.items); assert.equal(b.name, 'Zoë; <b>1,2</b> 🦊'); }
  for (const junk of ['', 'hello', 'SOFA1-', 'SOFA1-!!!', 'SOFA1-' + btoa('x;99,1'), 'SOFA1-' + btoa('x;1,4'), null]) assert.equal(T.decode(junk), null, String(junk));
  const wild = T.clean({ items: [{ k: 'start', h: 1e9, yaw: 'x' }, { k: 'loop', r: -5, dir: 7 }] });
  assert.equal(wild.items[0].h, 26); assert.equal(wild.items[0].yaw, 0); assert.equal(wild.items[1].r, 1.5); assert.equal(wild.items[1].dir, 1);
  assert.equal(T.clean({ items: [{ k: 'constructor' }] }), null); assert.equal(T.clean({ items: [{ k: 'start' }, { k: 'start' }] }), null);
});

test('random tracks never hang, break or produce bad numbers', () => {
  let s = 99; const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
  for (let n = 0; n < 150; n++) {
    const pick = k => { const o = P(k); for (const [key, , lo, hi, st] of T.PIECES[k].params) o[key] = lo + Math.floor(rnd() * ((hi - lo) / st + 1)) * st; return o; };
    const L = build(pick('start'), ...Array.from({ length: 1 + Math.floor(rnd() * 14) }, () => pick(T.KINDS[Math.floor(rnd() * T.KINDS.length)])));
    const r = new T.Run(L, Object.keys(T.CARS)[n % 5]); let k = 0;
    while (!r.done && k++ < 24000) { r.step(); if (k % 50 === 0) assert.ok([...r.p, ...r.t, ...r.u, r.speed].every(Number.isFinite), 'bad number'); }
    assert.ok(r.done, 'run never ended'); assert.ok(r.finished || r.fail, 'run ended with no reason');
  }
});
