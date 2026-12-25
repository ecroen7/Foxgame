/* Sofa Summit: track geometry and car physics.
 *
 * No drawing and no DOM in here, so the whole thing also runs under Node
 * (see test/track.test.js). The game replays exactly what the forecast
 * predicted because both use Run with the same fixed step.
 *
 * Units: 1 unit = 5 cm of living room. A car is about 1.3 units long.
 * Axes: x forward, y up, z right for a track that starts with yaw 0.
 */
(function (root) {
  'use strict';

  const G = 30;            // toy gravity: slow enough to watch
  const DS = 0.2;          // spacing between track samples
  const HALF = 0.55;       // half the width of the track
  const BASE = 0.2;        // height of the running surface when track lies on the floor
  const STEP = 1 / 240;    // physics step
  const STICK = 2.6;       // how many g of lift the lips resist before a car hops off a crest
  const ROOM = { x: 84, z: 62 };    // half extents of the room
  const BUILD = { x: 62, z: 40 };   // half extents of the clear floor
  const MAX_PIECES = 120;
  const MAX_TIME = 90;

  /* ---------- small helpers ---------- */
  const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
  const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const mul = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const len = a => Math.hypot(a[0], a[1], a[2]);
  const norm = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
  const RAD = Math.PI / 180;

  // 0 to 1 with no jerk at either end
  const smooth = t => t * t * t * (t * (6 * t - 15) + 10);
  // Rises over the first `a`, holds at 1, falls over the last `a`
  const plateau = (t, a) => smooth(clamp(Math.min(t, 1 - t) / a, 0, 1));
  // Integral of plateau, scaled to run 0 to 1: steady in the middle, gentle at the ends
  const steady = (t, a) => {
    const rise = u => u * u * u * u * (u * (u - 3) + 2.5);   // integral of smooth
    const area = x => x <= a ? a * rise(x / a)
      : x <= 1 - a ? a * 0.5 + (x - a)
      : a * 0.5 + (1 - 2 * a) + a * (0.5 - rise((1 - x) / a));
    return area(t) / (1 - a);
  };

  /* ---------- piece catalogue ----------
   * params: [key, label, min, max, step, default, unit]
   * path(o): { len, at(t) -> {x, y, z, roll, yaw, gap, flare}, turn }
   * Every piece starts and ends level, so any piece fits after any other. */
  const DIR = ['dir', 'Side', -1, 1, 2, 1, 'side'];
  // A curve that tightens gradually, reaches radius r, then opens out again. The bank
  // builds at the same rate, so it is there when the sideways push arrives.
  const arc = (r, turn, dir, bank, drop, ease) => {
    const flat = r * turn / (1 - ease), n = Math.ceil(flat / 0.1), head = t => turn * steady(t, ease);
    const X = [0], Z = [0], hop = (i, t) => { const t0 = i / n, f = head((t0 + t) / 2), d = flat * (t - t0); return [X[i] + d * Math.cos(f), Z[i] + d * Math.sin(f)]; };
    for (let i = 0; i < n; i++) { const p = hop(i, (i + 1) / n); X.push(p[0]); Z.push(p[1]); }
    return {
      len: Math.hypot(flat, drop), turn: turn * dir,
      at: t => {
        const p = hop(Math.min(n - 1, Math.floor(t * n)), t), b = bank * plateau(t, ease);
        const lift = HALF * Math.sin(b);   // keeps the low edge off the floor
        return {
          x: p[0], z: dir * p[1], y: lift - drop * steady(t, 0.12), lift,
          yaw: head(t) * dir, roll: b * dir
        };
      }
    };
  };

  const PIECES = {
    start: {
      name: 'Start tower',
      params: [['h', 'Height', 2, 26, 1, 12, 'cm'], ['push', 'Push', 1, 10, 1, 4, 'x'], ['yaw', 'Facing', -180, 180, 15, 0, 'deg']],
      path: () => ({ len: 3, at: t => ({ x: 3 * t, y: 0, z: 0 }) })
    },
    straight: {
      name: 'Straight', params: [['len', 'Length', 2, 20, 1, 6, 'cm']],
      path: o => ({ len: o.len, at: t => ({ x: o.len * t, y: 0, z: 0 }) })
    },
    slope: {
      name: 'Slope', params: [['drop', 'Drop', -10, 20, 1, 5, 'drop'], ['len', 'Length', 4, 24, 1, 12, 'cm']],
      path: o => ({ len: Math.hypot(o.len, o.drop) * 1.08, at: t => ({ x: o.len * t, y: -o.drop * smooth(t), z: 0 }) })
    },
    curve: {
      name: 'Curve', flip: true,
      params: [['ang', 'Turn', 15, 180, 15, 90, 'deg'], ['r', 'Radius', 3, 14, 1, 6, 'cm'], ['bank', 'Bank', 0, 60, 5, 25, 'deg'], DIR],
      path: o => arc(o.r, o.ang * RAD, o.dir, o.bank * RAD, 0, 0.35)
    },
    spiral: {
      name: 'Spiral', flip: true,
      params: [['turns', 'Turns', 1, 4, 0.5, 2, 'x'], ['drop', 'Drop', -12, 20, 1, 5, 'drop'], ['r', 'Radius', 3, 10, 1, 5, 'cm'], ['bank', 'Bank', 0, 60, 5, 40, 'deg'], DIR],
      path: o => arc(o.r, o.turns * 2 * Math.PI, o.dir, o.bank * RAD, o.drop, 0.16 / o.turns)
    },
    loop: {
      name: 'Loop', flip: true, params: [['r', 'Radius', 1.5, 6, 0.5, 2.5, 'cm'], DIR],
      path: o => ({
        len: 2 * Math.PI * o.r,
        at: t => {
          const f = 2 * Math.PI * t;
          return { x: o.r * Math.sin(f), y: o.r * (1 - Math.cos(f)), z: o.dir * 1.4 * smooth(t) };
        }
      })
    },
    cork: {
      name: 'Corkscrew', flip: true, params: [['len', 'Length', 8, 24, 1, 14, 'cm'], DIR],
      path: o => ({
        len: Math.hypot(o.len, 2 * Math.PI * 1.1),
        at: t => {
          const f = 2 * Math.PI * steady(t, 0.4);
          return { x: o.len * t, y: 1.1 * (1 - Math.cos(f)), z: -o.dir * 1.1 * Math.sin(f), roll: f * o.dir };
        }
      })
    },
    hill: {
      name: 'Hill', params: [['h', 'Height', 1, 8, 1, 3, 'cm'], ['len', 'Length', 6, 26, 1, 14, 'cm']],
      path: o => ({
        len: o.len + o.h * o.h * 2 / o.len,
        at: t => ({ x: o.len * t, y: o.h * 64 * Math.pow(t * (1 - t), 3), z: 0 })
      })
    },
    jump: {
      name: 'Jump', params: [['gap', 'Gap', 2, 20, 1, 6, 'cm'], ['ang', 'Ramp', 10, 40, 5, 20, 'deg']],
      path: o => {
        const up = 4, down = 6, k = Math.tan(o.ang * RAD), L = up + o.gap + down, top = k * up / 2, land = top * 0.8;   // the catcher sits lower than the lip
        return {
          len: L, breaks: [up / L, (up + o.gap) / L],
          at: t => {
            const x = L * t;
            if (x <= up) return { x, y: k * x * x / (2 * up), z: 0 };
            const w = L - x;
            if (w <= down) return { x, y: land * (w / down) * (w / down), z: 0, flare: 1 + 0.7 * smooth(clamp(w / down, 0, 1)) };
            const g = (x - up) / o.gap;   // only the camera and the preview use the gap itself
            return { x, y: top + (land - top) * g + k * o.gap * g * (1 - g), z: 0, gap: true };
          }
        };
      }
    },
    boost: {
      name: 'Booster', params: [['power', 'Power', 1, 5, 1, 3, 'x']],
      path: () => ({ len: 4, at: t => ({ x: 4 * t, y: 0, z: 0 }) })
    },
    brake: {
      name: 'Brake', params: [['to', 'Slow to', 6, 24, 2, 12, 'speed']],
      path: () => ({ len: 5, at: t => ({ x: 5 * t, y: 0, z: 0 }) })
    },
    wall: {
      name: 'Block wall', params: [['rows', 'Rows', 1, 4, 1, 3, 'x']],
      path: () => ({ len: 4, at: t => ({ x: 4 * t, y: 0, z: 0 }) })
    },
    tunnel: {
      name: 'Tunnel', params: [['len', 'Length', 4, 16, 1, 8, 'cm']],
      path: o => ({ len: o.len, at: t => ({ x: o.len * t, y: 0, z: 0 }) })
    }
  };
  const KINDS = Object.keys(PIECES).filter(k => k !== 'start');

  const CARS = {
    comet: { name: 'Comet', note: 'Does everything well', drag: 0.0012, roll: 0.015, hold: 175, land: 20 },
    biscuit: { name: 'Biscuit', note: 'Heavy van that keeps its speed', drag: 0.0007, roll: 0.017, hold: 140, land: 18 },
    needle: { name: 'Needle', note: 'Fastest, but slides out of curves', drag: 0.0006, roll: 0.011, hold: 120, land: 17 },
    mudpie: { name: 'Mudpie', note: 'Big tyres grip curves and soak up landings', drag: 0.0020, roll: 0.018, hold: 240, land: 27 },
    foxtrot: { name: 'Foxtrot', note: 'Nimble, and lands on its paws', drag: 0.0014, roll: 0.014, hold: 190, land: 24 }
  };

  /* ---------- designs ---------- */
  function piece(kind, over) {
    const o = { k: kind };
    for (const p of PIECES[kind].params) o[p[0]] = p[5];
    return Object.assign(o, over);
  }

  // Accepts anything, returns a design that is safe to build, or null
  function clean(raw) {
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.items)) return null;
    const num = v => typeof v === 'number' && isFinite(v);
    const items = [];
    for (const it of raw.items.slice(0, MAX_PIECES)) {
      if (!it || typeof it !== 'object' || !Object.prototype.hasOwnProperty.call(PIECES, it.k)) return null;
      if ((it.k === 'start') !== (items.length === 0)) return null;
      const o = piece(it.k);
      for (const [key, , lo, hi, step] of PIECES[it.k].params) {
        if (num(it[key])) o[key] = clamp(lo + Math.round((it[key] - lo) / step) * step, lo, hi);
      }
      items.push(o);
    }
    if (!items.length) return null;
    return {
      name: String(raw.name || 'Untitled track').slice(0, 40),
      x: num(raw.x) ? clamp(raw.x, -ROOM.x, ROOM.x) : 0,
      z: num(raw.z) ? clamp(raw.z, -ROOM.z, ROOM.z) : 0,
      items
    };
  }

  // Share codes are short: each piece is its kind's index and its values in order
  const CODE = 'SOFA1-';
  function encode(d) {
    const all = Object.keys(PIECES);
    const rows = d.items.map(it => [all.indexOf(it.k), ...PIECES[it.k].params.map(p => it[p[0]])].join(','));
    const text = [encodeURIComponent(d.name), ...rows].join(';');
    return CODE + btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }
  function decode(code) {
    try {
      const m = String(code).trim().match(/^SOFA1-([\w-]+)$/);
      if (!m) return null;
      const all = Object.keys(PIECES);
      const [name, ...rows] = atob(m[1].replace(/-/g, '+').replace(/_/g, '/')).split(';');
      const items = rows.map(r => {
        const [i, ...v] = r.split(',').map(Number), k = all[i], o = { k };
        PIECES[k].params.forEach((p, j) => { o[p[0]] = v[j]; });
        return o;
      });
      return clean({ name: decodeURIComponent(name), items });
    } catch (e) { return null; }
  }

  /* ---------- layout: design -> samples ---------- */
  function layout(design) {
    const S = [], pieces = [];
    const first = design.items[0];
    let pos = [design.x, first.h + BASE, design.z], yaw = first.yaw * RAD, s = 0;

    design.items.forEach((o, index) => {
      const path = PIECES[o.k].path(o), n = Math.max(4, Math.ceil(path.len / DS));
      const c = Math.cos(yaw), q = Math.sin(yaw);
      const toWorld = v => [v[0] * c - v[2] * q, v[1], v[0] * q + v[2] * c];
      const i0 = S.length ? S.length - 1 : 0, from = { p: pos, yaw };
      // Make sure samples land exactly on the lip and the catcher of a jump
      const ts = [];
      for (let i = index ? 1 : 0; i <= n; i++) ts.push(i / n);
      for (const b of path.breaks || []) {
        let best = 0;
        ts.forEach((t, i) => { if (Math.abs(t - b) < Math.abs(ts[best] - b)) best = i; });
        ts[best] = b;
      }
      for (const t of ts) {
        const e = 1e-4, at = path.at(t);
        let a = path.at(Math.max(0, t - e)), b = path.at(Math.min(1, t + e));
        // At a lip, look back along the ramp and not across the gap
        if (path.breaks && t === path.breaks[0]) b = at;
        if (path.breaks && t === path.breaks[1]) a = at;
        const lyaw = at.yaw || 0;
        const T = norm([b.x - a.x, b.y - a.y, b.z - a.z]);
        // The path a car feels: its wheels soak up the small lift that banking adds
        const feel = norm([b.x - a.x, (b.y - (b.lift || 0)) - (a.y - (a.lift || 0)), b.z - a.z]);
        const side0 = [-Math.sin(lyaw), 0, Math.cos(lyaw)];
        let U = norm(cross(side0, T)), R = cross(T, U);
        const roll = at.roll || 0;
        if (roll) {
          const cr = Math.cos(roll), sr = Math.sin(roll), u0 = U;
          U = add(mul(u0, cr), R, sr); R = add(mul(R, cr), u0, -sr);
        }
        const p = add(pos, toWorld([at.x, at.y, at.z]));
        if (S.length) s += len(sub(p, S[S.length - 1].p));
        S.push({ p, t: toWorld(T), feel: toWorld(feel), u: toWorld(U), r: toWorld(R), s, yaw: yaw + lyaw, piece: index, gap: !!at.gap, flare: at.flare || 1, k: [0, 0, 0], clash: null });
      }
      const end = path.at(1);
      pos = add(pos, toWorld([end.x, end.y, end.z]));
      yaw += path.turn || 0;
      pieces.push({ o, i0, i1: S.length - 1, from, to: { p: pos, yaw }, bad: null });
    });

    // Curvature, used for the forces on the car. Never measured across a gap.
    for (let i = 0; i < S.length; i++) {
      const a = S[Math.max(0, i - 1)], b = S[Math.min(S.length - 1, i + 1)], ds = b.s - a.s;
      if (ds > 1e-6 && !a.gap && !b.gap && !S[i].gap) S[i].k = mul(sub(b.feel, a.feel), 1 / ds);
    }

    const box = { min: [1e9, 1e9, 1e9], max: [-1e9, -1e9, -1e9] };
    for (const q of S) for (let i = 0; i < 3; i++) { box.min[i] = Math.min(box.min[i], q.p[i]); box.max[i] = Math.max(box.max[i], q.p[i]); }
    const L = { design, S, pieces, length: s, end: S[S.length - 1], box };
    findClashes(L);
    return L;
  }

  // Marks samples where a car would hit the floor, a wall, the book tower or other track
  function findClashes(L) {
    const { S, pieces } = L, cell = 1.5, grid = new Map();
    const key = (x, z) => Math.floor(x / cell) + ':' + Math.floor(z / cell);
    S.forEach((q, i) => {
      if (q.gap) return;
      const k = key(q.p[0], q.p[2]);
      if (!grid.has(k)) grid.set(k, []);
      grid.get(k).push(i);
    });
    const st = pieces[0].from, h = L.design.items[0].h, c = Math.cos(st.yaw), n = Math.sin(st.yaw);
    S.forEach((q, i) => {
      if (q.gap) return;
      const mark = why => { if (!q.clash) q.clash = why; const pc = pieces[q.piece]; if (!pc.bad) pc.bad = why; };
      if (q.p[1] - Math.abs(q.r[1]) * HALF < BASE - 0.12) mark('floor');
      if (Math.abs(q.p[0]) > ROOM.x - 1 || Math.abs(q.p[2]) > ROOM.z - 1) mark('room');
      if (q.piece > 0) {
        const dx = q.p[0] - st.p[0], dz = q.p[2] - st.p[2], a = dx * c + dz * n, b = -dx * n + dz * c;
        if (a > -3 && a < 2.4 && Math.abs(b) < 2.3 && q.p[1] < h + 0.9) mark('tower');
      }
      const cx = Math.floor(q.p[0] / cell), cz = Math.floor(q.p[2] / cell);
      for (let gx = cx - 1; gx <= cx + 1; gx++) for (let gz = cz - 1; gz <= cz + 1; gz++) {
        for (const j of grid.get(gx + ':' + gz) || []) {
          const o = S[j];
          if (Math.abs(o.s - q.s) < 3) continue;
          const d = sub(o.p, q.p), up = dot(d, q.u);
          if (up > -0.3 && up < 0.85 && Math.abs(dot(d, q.r)) < 1.05 && Math.abs(dot(d, q.t)) < 0.35) mark('track');
        }
      }
    });
  }

  // Slides the start so the track stays on the clear floor. Returns the shift it made.
  function nudge(design) {
    const { box } = layout(design), out = [0, 0];
    [[0, BUILD.x, 'x'], [2, BUILD.z, 'z']].forEach(([i, lim, key], n) => {
      const lo = box.min[i], hi = box.max[i];
      let d = 0;
      if (hi - lo > lim * 2) d = -(lo + hi) / 2;
      else if (lo < -lim) d = -lim - lo;
      else if (hi > lim) d = lim - hi;
      design[key] += d; out[n] = d;
    });
    return out;
  }

  // Moves the start so the whole track sits in the middle of the room
  function center(design) {
    const { box } = layout(design);
    design.x -= (box.min[0] + box.max[0]) / 2; design.z -= (box.min[2] + box.max[2]) / 2;
    return design;
  }

  /* ---------- tracks in the box ---------- */
  const PRESETS = [
    { name: 'The grand tour', note: 'One of nearly everything', items: [piece('start', { h: 20 }), piece('slope', { drop: 13, len: 18 }), piece('loop', { r: 4 }), piece('straight'), piece('curve', { ang: 180, r: 8, bank: 40 }), piece('cork', { len: 16, dir: -1 }), piece('hill', { h: 2 }), piece('curve', { bank: 35, dir: -1 }), piece('boost'), piece('spiral', { turns: 1.5, r: 7, bank: 50, dir: -1 }), piece('jump', { gap: 8 }), piece('straight', { len: 12 }), piece('wall'), piece('tunnel'), piece('straight', { len: 4 })] },
    { name: 'First flick', note: 'Short and easy to change', items: [piece('start', { h: 10 }), piece('slope', { drop: 7 }), piece('loop'), piece('curve', { ang: 180, r: 7 }), piece('straight'), piece('hill', { h: 2, len: 12 }), piece('slope', { drop: 3, len: 9 }), piece('straight', { len: 8 })] },
    { name: 'Triple loop', note: 'Three loops and a corkscrew', items: [piece('start', { h: 16 }), piece('slope', { drop: 16, len: 18 }), piece('loop', { r: 4.5 }), piece('loop', { r: 3.5 }), piece('loop'), piece('straight'), piece('curve', { ang: 180, r: 8, bank: 35 }), piece('cork', { len: 16 }), piece('wall'), piece('straight', { len: 8 })] },
    { name: 'Staircase spiral', note: 'A long way down', items: [piece('start', { h: 22, yaw: 180 }), piece('slope', { drop: 4, len: 9 }), piece('spiral', { turns: 3, drop: 12, r: 6, bank: 45 }), piece('brake', { to: 16 }), piece('curve', { r: 5, bank: 30, dir: -1 }), piece('tunnel'), piece('slope', { drop: 6 }), piece('curve', { r: 7, bank: 40, dir: -1 }), piece('straight', { len: 10 })] },
    { name: 'Rug jumper', note: 'Two big jumps', items: [piece('start', { h: 18 }), piece('slope', { drop: 14, len: 18 }), piece('jump', { gap: 12, ang: 25 }), piece('straight', { len: 12 }), piece('curve', { ang: 180, r: 8, bank: 40 }), piece('boost'), piece('jump', { gap: 9 }), piece('straight', { len: 14 }), piece('slope', { drop: 4 }), piece('wall', { rows: 4 }), piece('straight')] }
  ].map(p => Object.assign(center({ name: p.name, x: 0, z: 0, items: p.items }), { note: p.note }));

  /* ---------- one car running down one track ---------- */
  class Run {
    constructor(L, carId, shared) {
      this.L = L; this.carId = carId; this.car = CARS[carId];
      this.shared = shared || { smashed: new Set() };
      const S = L.S;
      this.mode = 'track';           // track, air, tumble, roll, done
      this.i = 4; this.s = S[4].s;   // sits just inside the launch gate
      this.v = 1.5 + L.design.items[0].push * 1.4;
      this.p = S[4].p; this.t = S[4].t; this.u = S[4].u; this.r = S[4].r; this.yaw = S[4].yaw;
      this.vel = mul(this.t, this.v);
      this.time = 0; this.after = 0; this.still = 0;
      this.finished = false; this.fail = null; this.finishTime = 0;
      this.top = 0; this.bestAir = 0; this.airFrom = null; this.airTime = 0;
      this.stunts = []; this.events = [];
      this.pieceClean = false; this.piece = 0;
      this.spin = [0, 0, 0];
    }

    get speed() { return this.mode === 'track' ? Math.abs(this.v) : len(this.vel); }
    get done() { return this.mode === 'done'; }

    emit(type, more) { this.events.push(Object.assign({ type, p: this.p, speed: this.speed }, more)); }
    stunt(name, points) { this.stunts.push({ name, points: Math.round(points) }); this.emit('stunt', { name, points: Math.round(points) }); }

    crash(why, vel, spin) {
      if (!this.fail && !this.finished) this.fail = { why, piece: this.piece, speed: this.speed };
      this.mode = 'tumble'; this.vel = vel; this.after = 0; this.still = 0;
      this.spin = spin || [vel[2] * 0.4, 1.5, -vel[0] * 0.4];
      this.emit('crash', { why });
    }

    step(dt = STEP) {
      if (this.mode === 'done') return;
      this.time += dt;
      if (this.mode === 'track') this.onTrack(dt);
      else if (this.mode === 'air') this.inAir(dt);
      else this.loose(dt);
      if (!this.finished && !this.fail) this.top = Math.max(this.top, this.speed);
      if (this.time > MAX_TIME) { if (!this.finished && !this.fail) this.fail = { why: 'slow', piece: this.piece, speed: 0 }; this.mode = 'done'; }
    }

    onTrack(dt) {
      const S = this.L.S, car = this.car;
      const a = S[this.i], b = S[this.i + 1], f = clamp((this.s - a.s) / (b.s - a.s || 1), 0, 1);
      const t = norm(mix(a.t, b.t, f)), u = norm(mix(a.u, b.u, f)), r = cross(t, u), k = mix(a.k, b.k, f);
      this.t = t; this.u = u; this.r = r; this.p = mix(a.p, b.p, f); this.yaw = a.yaw + (b.yaw - a.yaw) * f;

      const v = this.v, v2 = v * v;
      const press = v2 * dot(k, u) + G * u[1];       // how hard the track pushes up on the car
      const sideways = v2 * dot(k, r) + G * r[1];    // how hard the side lip pushes
      this.vel = mul(t, v);

      if (press < -STICK * G * Math.max(0, u[1])) {
        if (u[1] < 0.35) return this.crash(v < 0 ? 'back' : 'upside', this.vel, mul(r, 2));
        this.takeOff(); return;
      }
      // The lips wrap further round on a corkscrew, so it holds on harder
      const grip = this.L.pieces[b.piece].o.k === 'cork' ? 2 : 1;
      if (Math.abs(sideways) > car.hold * grip) {
        const out = mul(r, -Math.sign(sideways));
        return this.crash('curve', add(add(this.vel, out, 3), [0, 5, 0]), add(mul(t, Math.sign(sideways) * 9), [0, 2, 0]));
      }

      const o = this.L.pieces[b.piece].o;
      let acc = -G * t[1] - Math.sign(v) * car.roll * (Math.abs(press) + 0.4 * Math.abs(sideways)) - car.drag * v * Math.abs(v);
      if (o.k === 'boost' && v < 62) acc += 22 * o.power;
      if (o.k === 'brake' && v > o.to) acc -= Math.min(110, (v - o.to) * 30 + 10);
      this.v = v + acc * dt;
      this.s += this.v * dt;

      if (this.s < 0.5) { this.s = 0.5; this.v = Math.abs(this.v) * 0.3; }
      while (this.i < S.length - 2 && this.s >= S[this.i + 1].s) { this.i++; if (this.enter(this.i, 1)) return; }
      while (this.i > 0 && this.s < S[this.i].s) { this.i--; if (this.enter(this.i, -1)) return; }
      if (this.s >= this.L.length) { this.finish(); return; }

      // Out of puff: rolling back, or stopped
      if (!this.fail && this.v < -0.6) { this.fail = { why: 'slow', piece: this.piece, speed: 0 }; this.emit('stall'); }
      this.still = Math.abs(this.v) < 0.12 ? this.still + dt : 0;
      if (this.still > 0.5) { if (!this.fail) { this.fail = { why: 'slow', piece: this.piece, speed: 0 }; this.emit('stall'); } this.mode = 'done'; }
      if (this.fail) { this.after += dt; if (this.after > 2.6) this.mode = 'done'; }
    }

    // The car reaches sample i. True if it left the track there.
    enter(i, way) {
      const S = this.L.S, q = S[i], pc = q.piece;
      if (way > 0 && pc !== this.piece) {
        this.completed(this.piece);
        this.piece = pc; this.pieceClean = true;
        this.emit('joint');
        if (this.L.pieces[pc].o.k === 'boost') this.emit('boost');
        if (this.L.pieces[pc].o.k === 'brake') this.emit('brake');
      }
      if (q.clash) {
        this.piece = pc;
        this.crash('clash:' + q.clash, add(mul(this.t, -this.v * 0.25), [0, 5, 0]), mul(this.r, -10));
        return true;
      }
      if (S[Math.min(S.length - 1, i + 1)].gap && !q.gap && way > 0) { this.takeOff(); this.jumping = pc; return true; }
      if (q.gap) { this.crash(way < 0 ? 'slow' : 'short', this.vel, mul(this.r, 3)); return true; }
      const o = this.L.pieces[pc].o;
      if (way > 0 && o.k === 'wall' && !this.shared.smashed.has(pc) && this.s > (S[this.L.pieces[pc].i0].s + 1.4)) {
        const need = 4 + o.rows * 2;
        if (this.v < need) {
          this.crash('wall', add(mul(this.t, -this.v * 0.4), [0, 3, 0]), mul(this.r, -6));
          return true;
        }
        this.shared.smashed.add(pc);
        this.emit('smash', { piece: pc });
        this.v *= 1 - 0.05 * o.rows;
        this.stunt('Block wall', 60 * o.rows);
      }
      return false;
    }

    completed(n) {
      if (!this.pieceClean) return;
      const o = this.L.pieces[n].o;
      if (o.k === 'loop') this.stunt('Loop', 200 + 80 * o.r);
      if (o.k === 'cork') this.stunt('Corkscrew', 380);
      if (o.k === 'spiral') this.stunt('Spiral', 120 * o.turns);
      if (o.k === 'curve' && this.v > 24) this.stunt('Fast curve', o.ang);
    }

    takeOff() {
      this.vel = mul(this.t, this.v); this.mode = 'air'; this.airFrom = this.p; this.airTime = 0;
      this.pieceClean = false; this.jumping = null;
      this.p = add(this.p, this.u, 0.01);
      this.emit('air');
    }

    finish() {
      if (this.finished || this.fail) { this.takeOff(); return; }
      this.completed(this.piece);
      const vel = this.vel;
      this.finished = true; this.finishTime = this.time;
      this.stunt('Finish', 500);
      this.stunt('Top speed', this.top * 10);
      this.emit('finish');
      if (this.mode === 'track') this.takeOff(); else this.vel = vel;
    }

    inAir(dt) {
      const before = this.p;
      this.airTime += dt;
      this.vel = add(this.vel, [0, -G * dt, 0]);
      this.p = add(this.p, this.vel, dt);
      // The nose follows the flight path
      const fwd = norm(this.vel), side = norm(mix(this.r, norm(cross(fwd, [0, 1, 0])), Math.min(1, dt * 6)));
      this.t = norm(mix(this.t, fwd, Math.min(1, dt * 7)));
      this.u = norm(cross(side, this.t)); this.r = cross(this.t, this.u);

      if (!this.finished) {
        // Sailing through the finish arch counts
        const e = this.L.end, d0 = sub(before, e.p), d1 = sub(this.p, e.p);
        if (dot(d0, e.t) < 0 && dot(d1, e.t) >= 0 && Math.abs(dot(d1, e.r)) < 1.1 && d1[1] > -0.1 && d1[1] < 2.6) {
          this.noteAir(); this.finish(); return;
        }
      }
      const hit = this.airTime > 0.02 ? this.surface(before, this.p) : null;
      if (hit) return this.touchDown(hit);
      if (this.p[1] < 0.05) {
        this.p = [this.p[0], 0.05, this.p[2]];
        if (this.finished) { this.mode = 'roll'; this.after = 0; this.vel = [this.vel[0], 0, this.vel[2]]; this.emit('land', { hard: 6 }); return; }
        this.crash(this.jumping != null ? 'short' : 'flew', [this.vel[0] * 0.6, -this.vel[1] * 0.35, this.vel[2] * 0.6]);
      }
      this.walls();
    }

    // First bit of track that the move from a to b passes down through
    surface(a, b) {
      const S = this.L.S;
      for (let i = 0; i < S.length; i++) {
        const q = S[i];
        if (q.gap) continue;
        const d1 = sub(b, q.p);
        if (Math.abs(d1[0]) > 1.2 || Math.abs(d1[2]) > 1.2 || Math.abs(d1[1]) > 1.2) continue;
        const h1 = dot(d1, q.u);
        if (h1 > 0 || h1 < -0.6 || Math.abs(dot(d1, q.t)) > 0.16 || Math.abs(dot(d1, q.r)) > (HALF + 0.12) * q.flare) continue;
        if (dot(sub(a, q.p), q.u) >= -0.02) return i;
      }
      return null;
    }

    noteAir() {
      const from = this.airFrom, dist = Math.hypot(this.p[0] - from[0], this.p[2] - from[2]);
      if (dist > 2.5) { this.bestAir = Math.max(this.bestAir, dist); this.stunt('Air ' + Math.round(dist * 5) + ' cm', dist * 30); }
      return dist;
    }

    touchDown(i) {
      const q = this.L.S[i], down = -dot(this.vel, q.u), along = dot(this.vel, q.t);
      if (this.finished) { this.p = add(this.p, q.u, 0.02); this.vel = add(this.vel, q.u, down * 1.3); return; }
      this.piece = q.piece;
      if (down > this.car.land) return this.crash('landing', add(this.vel, q.u, down * 1.35));
      if (along < 0.55 * len(this.vel) || dot(this.u, q.u) < 0.4) return this.crash('across', add(this.vel, q.u, down * 1.35));
      const dist = this.noteAir();
      this.mode = 'track'; this.i = Math.min(i, this.L.S.length - 2); this.s = this.L.S[this.i].s + 0.01;
      this.v = along - Math.max(0, down) * 0.18; this.pieceClean = false; this.jumping = null;
      this.emit('land', { hard: down, dist });
    }

    // Off the track for good: bounce, slide, stop
    loose(dt) {
      this.after += dt;
      if (this.mode === 'roll') {
        const sp = len(this.vel), next = Math.max(0, sp - 16 * dt);
        this.vel = mul(norm(this.vel), next);
        this.p = add(this.p, this.vel, dt);
        const flat = sp > 0.2 ? norm(this.vel) : this.t;
        this.t = norm(mix(this.t, [flat[0], 0, flat[2]], Math.min(1, dt * 12)));
        this.r = norm(cross(this.t, [0, 1, 0])); this.u = cross(this.r, this.t);
        this.walls();
        if (next === 0 && this.after > 1.2) this.mode = 'done';
        return;
      }
      const before = this.p;
      this.vel = add(this.vel, [0, -G * dt, 0]);
      this.p = add(this.p, this.vel, dt);
      const w = len(this.spin);
      if (w > 0.01) {
        const ax = mul(this.spin, 1 / w), an = w * dt, c = Math.cos(an), s = Math.sin(an);
        const turn = v => add(add(mul(v, c), cross(ax, v), s), ax, dot(ax, v) * (1 - c));
        this.t = norm(turn(this.t)); this.u = norm(turn(this.u)); this.r = cross(this.t, this.u);
        this.u = cross(this.r, this.t);
      }
      const hit = this.after > 0.2 ? this.surface(before, this.p) : null;
      if (hit) {
        const q = this.L.S[hit], down = -dot(this.vel, q.u);
        if (down > 0) this.vel = add(mul(add(this.vel, q.u, down), 0.75), q.u, down * 0.35 + 0.6);
        this.p = add(this.p, q.u, 0.05); this.spin = mul(this.spin, 0.7);
        if (down > 2) this.emit('knock', { hard: down });
      }
      if (this.p[1] < 0.28) {
        const down = -this.vel[1];
        this.p = [this.p[0], 0.28, this.p[2]];
        if (down > 2.5) this.emit('knock', { hard: down });
        const slide = Math.exp(-dt * 60 * (down > 2.5 ? 0.6 : 0.09));
        this.vel = [this.vel[0] * slide, down > 1.2 ? down * 0.38 : 0, this.vel[2] * slide];
        this.spin = mul(this.spin, down > 2.5 ? 0.72 : 0.9);
        // Settle on wheels or roof, whichever is nearer
        if (down < 2.5) {
          const flat = norm([this.t[0], 0, this.t[2]]), sgn = this.u[1] >= 0 ? 1 : -1, m = Math.min(1, dt * 14);
          this.t = norm(mix(this.t, flat, m)); this.u = norm(mix(this.u, [0, sgn, 0], m)); this.r = cross(this.t, this.u);
        }
      }
      this.walls();
      this.still = len(this.vel) < 0.8 ? this.still + dt : 0;
      if (this.still > 0.7 || this.after > 5) this.mode = 'done';
    }

    walls() {
      [[0, ROOM.x - 0.8], [2, ROOM.z - 0.8]].forEach(([i, lim]) => {
        if (Math.abs(this.p[i]) > lim) {
          this.p = this.p.slice(); this.vel = this.vel.slice();
          this.p[i] = Math.sign(this.p[i]) * lim; this.vel[i] *= -0.4;
        }
      });
    }

    get points() { return this.stunts.reduce((n, s) => n + s.points, 0); }
  }

  // Runs the car to the end at once: what will happen, how fast, and where it flies
  function forecast(L, carId) {
    const run = new Run(L, carId), speeds = new Float32Array(L.S.length).fill(-1), arcs = [];
    let arc = null, n = 0;
    while (!run.done && !run.finished && !(run.fail && run.mode !== 'track')) {
      run.step(); n++;
      if (run.mode === 'track') { speeds[run.i] = Math.max(speeds[run.i], Math.abs(run.v)); arc = null; }
      else if (run.mode === 'air') {
        if (!arc) arcs.push(arc = [run.airFrom]);
        if (n % 6 === 0) arc.push(run.p);
      }
      if (run.fail && run.mode === 'track') break;
    }
    if (arc) arc.push(run.p);
    return { ok: run.finished, fail: run.fail, time: run.finishTime, top: run.top, air: run.bestAir, points: run.points, stunts: run.stunts, speeds, arcs, at: run.p };
  }

  root.Track = { G, DS, HALF, BASE, STEP, ROOM, BUILD, MAX_PIECES, PIECES, KINDS, CARS, RAD, clamp, piece, clean, encode, decode, layout, nudge, center, PRESETS, forecast, Run };
  if (typeof module !== 'undefined' && module.exports) module.exports = root.Track;
})(typeof window !== 'undefined' ? window : globalThis);
