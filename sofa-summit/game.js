/* Sofa Summit: the workshop, the race, and what you keep between visits. */
{
  const T = window.Track, $ = id => document.getElementById(id), KEY = 'sofa-summit-1';
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const cm = u => Math.round(u * 5) + ' cm', kmh = v => Math.round(v * 11.5);   // 1:64 scale speed
  const show = (id, yes) => { $(id).hidden = !yes; };

  const GOALS = [
    ['finish', 'First flag', 'Get any car to the finish.'],
    ['loops', 'Three times round', 'Finish a run with three loops in it.'],
    ['flyer', 'Frequent flyer', 'Fly 100 cm through the air and land it.'],
    ['fast', 'Tiny jet', 'Hit 400 km/h scale speed and still finish.'],
    ['purist', 'No batteries', 'Finish a track over 10 metres long with no boosters.'],
    ['blocks', 'Demolition day', 'Smash four block walls in one run.'],
    ['mix', 'Showing off', 'Finish with a loop, a corkscrew, a spiral and a landed jump in one run.'],
    ['kit', 'Empty the toy box', 'Finish a track that uses every kind of piece.'],
    ['five', 'Whole garage', 'Race all five cars and get every one home.']
  ];
  const CAMS = [['chase', 'Chase'], ['side', 'Trackside'], ['board', 'On board'], ['orbit', 'Overview']];
  const ICON = {
    straight: ['M6 26H58'], slope: ['M6 11C28 11 34 35 58 35'], curve: ['M8 36C38 36 48 26 48 8'], spiral: ['M8 7H38C56 7 56 19 38 19H24C8 19 8 32 24 32H58'],
    loop: ['M5 38H59M32 38A15 15 0 1 1 32.1 38'], cork: ['M5 13C22 13 42 33 59 33', 'M5 33C22 33 42 13 59 13'], hill: ['M5 36C21 36 22 10 32 10S43 36 59 36'],
    jump: ['M5 36C15 36 20 32 25 23M43 25C46 32 52 36 59 36', '', '<path class="c" d="M29 15C32 11 36 11 39 15"/>'],
    boost: ['M5 32H59', '', '<path class="c" d="M18 10l8 7-8 7M32 10l8 7-8 7"/>'], brake: ['M5 32H59', '', '<path class="c" d="M18 12v10M28 12v10M38 12v10M48 12v10"/>'],
    wall: ['M5 36H59', '', '<path class="d" d="M26 20h12v11H26zM19 9h12v11H19zM33 9h12v11H33z"/>'], tunnel: ['M5 36H59', '', '<path class="c" d="M16 30V22a16 14 0 0 1 32 0v8"/>']
  };
  const tile = k => { const [a, b, extra] = ICON[k], line = d => d ? `<path class="a" d="${d}"/><path class="b" d="${d}"/>` : ''; return `<svg viewBox="0 0 64 46" aria-hidden="true">${line(a)}${line(b)}${extra || ''}</svg>`; };
  const TOOLS = [
    ['undo', 'Undo', 'M9 14L4 9l5-5M4 9h10a6 6 0 0 1 0 12h-3'], ['redo', 'Redo', 'M15 14l5-5-5-5M20 9H10a6 6 0 0 0 0 12h3'], ['fit', 'See the whole track', 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'],
    ['bPlan', 'Show speed and forecast', 'M3 18c5 0 5-11 9-11s4 11 9 11M12 3v1'], ['sound', 'Sound', 'M4 10v4h4l5 4V6L8 10zM17 9a4 4 0 0 1 0 6'], ['bGoals', 'Goals', 'M7 4h10v6a5 5 0 0 1-10 0zM7 6H4c0 4 1 5 3 5M17 6h3c0 4-1 5-3 5M12 15v5M8 20h8'], ['help', 'How to build', 'M9 9a3 3 0 1 1 4 3c-1 .5-1 1-1 2M12 18v.1']
  ];

  /* ---------- what we remember ---------- */
  const blank = () => ({ name: 'New track', x: 0, z: 0, items: [T.piece('start', { h: 12 }), T.piece('slope', { drop: 8 })] });
  const copy = o => JSON.parse(JSON.stringify(o));
  const me = { design: copy(T.PRESETS[0]), car: 'comet', paint: 'sunflower', plan: true, sound: true, cam: 'chase', saved: [], goals: {}, records: { top: 0, air: 0, points: 0, runs: 0 } };
  function restore(d) {
    if (!d || typeof d !== 'object') return;
    const g = T.clean(d.design); if (g) me.design = g;
    if (Object.hasOwn(T.CARS, d.car)) me.car = d.car;
    if (Object.hasOwn(Stage.PAINTS, d.paint)) me.paint = d.paint;
    if (CAMS.some(c => c[0] === d.cam)) me.cam = d.cam;
    for (const k of ['plan', 'sound']) if (typeof d[k] === 'boolean') me[k] = d[k];
    if (Array.isArray(d.saved)) me.saved = d.saved.map(T.clean).filter(Boolean).slice(0, 60);
    for (const [k] of GOALS) if (d.goals?.[k]) me.goals[k] = 1;
    for (const k in me.records) if (isFinite(d.records?.[k])) me.records[k] = Number(d.records[k]);
  }
  try { restore(JSON.parse(localStorage.getItem(KEY))); } catch (e) { /* first visit, or storage is off */ }
  const hot = window.claude?.hot;
  if (hot?.data?.design) restore(hot.data);
  hot?.snapshot?.(() => copy(me));
  let canKeep = true;
  function keep() { try { localStorage.setItem(KEY, JSON.stringify(me)); canKeep = true; } catch (e) { canKeep = false; } }

  /* ---------- the stage ---------- */
  let stage;
  try { stage = Stage.create($('view')); } catch (e) { $('loading').textContent = 'This game needs WebGL, and this browser has it turned off.'; throw e; }
  let L, fc, sel = me.design.items.length - 1, undo = [], redo = [], running = null, result = null, slow = false;

  const pieceName = o => o.k === 'slope' && o.drop < 0 ? 'Climb' : T.PIECES[o.k].name;
  const why = f => {
    const n = pieceName(L.pieces[f.piece].o).toLowerCase(), clash = { track: ['Hit another piece of track', 'Raise, lower or turn one of them so a car fits between.'], floor: ['Drove into the floor', 'Make the drop smaller or raise the start tower.'], tower: ['Hit the book tower', 'Steer the track away from the start.'], room: ['Ran into the wall of the room', 'Turn the track back towards the rug.'] };
    if (f.why.startsWith('clash:')) return clash[f.why.slice(6)];
    return {
      slow: [`Ran out of speed on the ${n}`, 'Start higher, or put a booster before it.'], back: [`Rolled back down the ${n}`, 'Start higher, or put a booster before it.'], upside: [`Dropped off the top of the ${n}`, 'Arrive faster, or make it smaller.'],
      curve: [`Slid out of the ${n}`, 'Bank it more, make it wider, or brake first.'], short: ['Fell short of the landing', 'Shrink the gap or arrive faster.'], flew: [`Flew off the ${n}`, 'Slow down first, or make it longer and gentler.'],
      landing: ['Came down too hard', 'Use a lower ramp, slow down, or try Mudpie.'], across: ['Landed badly', 'Give it a longer, straighter place to land.'], wall: ['Bounced off the blocks', 'Hit them faster, or take away a row.']
    }[f.why];
  };

  function rebuild(more = {}) {
    if (!more.still) { const [dx, dz] = T.nudge(me.design); if (dx || dz) stage.shift(dx, dz); }
    L = T.layout(me.design); sel = T.clamp(sel, 0, L.pieces.length - 1);
    fc = T.forecast(L, me.car);
    stage.build(L, { paint: me.paint, selected: sel, forecast: me.plan ? fc : null });
    const p = $('plan'), bad = L.pieces.filter(x => x.bad).length; p.classList.toggle('bad', !fc.ok); show('plan', me.plan);
    p.textContent = fc.ok ? `${T.CARS[me.car].name} should finish in ${fc.time.toFixed(1)} s, top speed ${kmh(fc.top)} km/h${bad ? '. Red track is touching something' : ''}` : `${why(fc.fail)[0]} (piece ${fc.fail.piece + 1}). ${why(fc.fail)[1]}`;
    $('trackName').textContent = me.design.name;
    if (!more.live) panel();
    $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;
  }

  // Remember how things were, change them, show the result
  function change(fn, more) { undo.push(JSON.stringify([me.design, sel])); if (undo.length > 120) undo.shift(); redo = []; fn(); rebuild(more); keep(); }
  function step(from, to) { if (!from.length) return; to.push(JSON.stringify([me.design, sel])); [me.design, sel] = JSON.parse(from.pop()); rebuild(); keep(); Sound.pull(); }

  const fmt = { cm, x: v => v, deg: v => v + '°', drop: v => v < 0 ? 'Climbs ' + cm(-v) : cm(v), speed: v => kmh(v) + ' km/h' };
  function panel() {
    const o = me.design.items[sel], def = T.PIECES[o.k];
    $('editName').innerHTML = `${esc(pieceName(o))}<small>${sel ? `Piece ${sel + 1} of ${me.design.items.length}` : 'Where every run begins'}</small>`;
    $('knobs').innerHTML = def.params.filter(p => p[0] !== 'dir').map(([k, label, lo, hi, st, , unit]) => `<label for="k-${k}">${label}<output id="o-${k}">${fmt[unit](o[k])}</output><input type="range" id="k-${k}" data-k="${k}" data-u="${unit}" min="${lo}" max="${hi}" step="${st}" value="${o[k]}"></label>`).join('');
    show('bFlip', !!def.flip); show('bCopy', sel > 0); show('bDelete', sel > 0);
    $('bPrev').disabled = sel === 0; $('bNext').disabled = sel === me.design.items.length - 1;
    measure();
  }
  function select(i, look) { sel = i; stage.build(L, { paint: me.paint, selected: sel, forecast: me.plan ? fc : null }); panel(); if (look) stage.focus(i); }

  function addPiece(kind) {
    if (me.design.items.length >= T.MAX_PIECES) { $('plan').textContent = 'The toy box is empty: a track can have 120 pieces.'; show('plan', true); return; }
    const o = T.piece(kind), from = L.pieces[sel].i1;
    // Room to drop: everything after this point moves down too
    let low = 1e9; for (let i = from; i < L.S.length; i++) low = Math.min(low, L.S[i].p[1]);
    const room = Math.floor(low - T.BASE + 0.01);
    if (kind === 'slope') { if (room >= 1) { o.drop = Math.min(5, room); o.len = Math.max(8, o.drop * 2 + 2); } else o.drop = -3; }
    if (kind === 'spiral') o.drop = room >= 3 ? Math.min(5, room) : -5;
    if ('dir' in o) { const last = me.design.items.slice(0, sel + 1).reverse().find(q => 'dir' in q); if (last) o.dir = last.dir; }
    change(() => { me.design.items.splice(sel + 1, 0, o); sel++; });
    stage.focus(sel); Sound.wake(); Sound.snap();
  }
  function remove() { if (!sel) return; change(() => { me.design.items.splice(sel, 1); sel--; }); Sound.pull(); }
  function load(d, name) { change(() => { me.design = copy(d); delete me.design.note; if (name) me.design.name = name; sel = me.design.items.length - 1; }); stage.fit(); }

  /* ---------- building ---------- */
  $('pieces').innerHTML = T.KINDS.map(k => `<button type="button" data-kind="${k}">${tile(k)}${T.PIECES[k].name}</button>`).join('');
  $('tools').innerHTML = TOOLS.map(([id, label, d]) => `<button type="button" id="${id}" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24"><path d="${d}"/></svg></button>`).join('');
  $('pieces').addEventListener('click', e => { const b = e.target.closest('[data-kind]'); if (b) addPiece(b.dataset.kind); });
  $('pieces').addEventListener('wheel', e => { if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) $('pieces').scrollLeft += e.deltaY; }, { passive: true });
  let dragging = null;   // one undo step per drag of a slider
  $('knobs').addEventListener('input', e => {
    const i = e.target, k = i.dataset.k, o = me.design.items[sel]; if (!k) return;
    if (dragging !== k) { dragging = k; undo.push(JSON.stringify([me.design, sel])); redo = []; }
    o[k] = Number(i.value); $('o-' + k).textContent = fmt[i.dataset.u](o[k]);
    if (o.k === 'slope') $('editName').firstChild.textContent = pieceName(o);
    rebuild({ live: true });
  });
  $('knobs').addEventListener('change', () => { dragging = null; keep(); });
  $('bFlip').onclick = () => { change(() => { me.design.items[sel].dir *= -1; }); Sound.snap(); };
  $('bCopy').onclick = () => { change(() => { me.design.items.splice(sel + 1, 0, copy(me.design.items[sel])); sel++; }); stage.focus(sel); Sound.snap(); };
  $('bDelete').onclick = remove;
  $('bPrev').onclick = () => select(Math.max(0, sel - 1), true); $('bNext').onclick = () => select(Math.min(L.pieces.length - 1, sel + 1), true);
  stage.onTap(i => { if (!running && i !== null) select(i); });
  $('undo').onclick = () => step(undo, redo); $('redo').onclick = () => step(redo, undo); $('fit').onclick = () => stage.fit();
  const toggles = () => { $('bPlan').setAttribute('aria-pressed', me.plan); $('sound').setAttribute('aria-pressed', me.sound); };
  $('bPlan').onclick = () => { me.plan = !me.plan; toggles(); rebuild({ still: true }); keep(); };
  $('sound').onclick = () => { me.sound = Sound.on = !me.sound; toggles(); keep(); if (me.sound) { Sound.wake(); Sound.snap(); } };
  $('bGoals').onclick = () => { goalList(); $('dGoals').showModal(); };
  $('help').onclick = () => $('dHelp').showModal();

  /* ---------- running ---------- */
  function launch(ids) {
    Sound.wake(); Sound.go();
    const shared = { smashed: new Set() };
    const order = ids.length > 1 ? ids.map(id => [id, T.forecast(L, id)]).sort((a, b) => (a[1].time || 99) - (b[1].time || 99)).map(x => x[0]) : ids;
    running = { runs: order.map((id, i) => Object.assign(new T.Run(L, id, shared), { wait: i * 0.8 })), order, acc: 0, over: 0, race: order.length > 1, follow: Math.max(0, order.indexOf(me.car)), said: false };
    stage.build(L, { paint: me.paint, selected: sel, plain: true });   // no highlight while racing
    stage.setCars(order); stage.clearBits(); stage.setMode(me.cam);
    if (me.cam === 'orbit') stage.fit();
    document.body.classList.replace('building', 'running'); show('hud', true); show('result', false); show('board', running.race); $('feed').innerHTML = ''; result = null;
    camButtons(); measure();
  }
  function stop(at) {
    if (!running) return;
    running = null; result = null; Sound.rolling(0, false);
    document.body.classList.replace('running', 'building'); show('hud', false); show('result', false);
    stage.setMode('orbit'); stage.clearBits(); ready();
    select(at ?? sel, at != null); measure();
  }
  function ready() {   // your car waits at the gate
    const r = new T.Run(L, me.car); idle = [r]; stage.setCars([me.car]);
  }
  let idle = [];

  function hear(r, e, mine) {
    if (e.type === 'smash') { stage.fx.smash(e.piece, r.vel); Sound.smash(); }
    if (e.type === 'finish') { stage.fx.confetti(L.end.p); if (mine || !running.race) Sound.finish(); }
    if (e.type === 'land' && e.hard > 5) stage.fx.dust(e.p, 14);
    if (e.type === 'crash') stage.fx.dust(e.p, 18);
    if (!mine) return;
    if (e.type === 'stunt' && !/Finish|Top speed/.test(e.name)) {
      const li = document.createElement('li'); li.innerHTML = `${esc(e.name)} <b>+${e.points}</b>`; $('feed').append(li); setTimeout(() => li.remove(), 1900);
      while ($('feed').children.length > 3) $('feed').firstChild.remove();
    }
    if (['joint', 'boost', 'brake', 'air', 'crash', 'stall'].includes(e.type)) Sound[e.type]();
    if (e.type === 'land' || e.type === 'knock') Sound[e.type](e.hard);
  }

  function goalsWon(r) {
    if (!r.finished) return [];
    const has = n => r.stunts.filter(s => s.name === n).length, kinds = new Set(me.design.items.map(o => o.k)), won = [];
    const test = {
      finish: true, loops: has('Loop') >= 3, flyer: r.bestAir >= 20, fast: kmh(r.top) >= 400, purist: L.length > 200 && !kinds.has('boost'), blocks: has('Block wall') >= 4,
      mix: has('Loop') && has('Corkscrew') && has('Spiral') && r.stunts.some(s => s.name.startsWith('Air')) && kinds.has('jump'), kit: T.KINDS.every(k => kinds.has(k)), five: running.race && running.runs.every(x => x.finished)
    };
    for (const [k, name] of GOALS) if (test[k] && !me.goals[k]) { me.goals[k] = 1; won.push(name); }
    return won;
  }
  const stat = (k, v) => `<div><dt>${k}</dt><dd>${v}</dd></div>`;
  function finishUp() {
    const w = running, r = w.runs[w.follow], rec = me.records; w.said = true; rec.runs++;
    let won = [];
    for (const x of w.runs) if (x.finished) { rec.top = Math.max(rec.top, x.top); rec.air = Math.max(rec.air, x.bestAir); rec.points = Math.max(rec.points, x.points); }
    for (const x of w.race ? w.runs : [r]) won = won.concat(goalsWon(x));
    keep();
    const list = $('rList'); list.className = w.race ? 'race' : '';
    if (w.race) {
      const rank = [...w.runs].sort((a, b) => (b.finished - a.finished) || (a.finished ? a.finishTime - b.finishTime : b.s - a.s)), home = rank.filter(x => x.finished).length;
      $('rTitle').textContent = home ? `${rank[0].car.name} wins` : 'Nobody made it home'; $('rTip').textContent = home === 5 ? 'All five cars finished. Times count from each car\'s own start.' : `${home} of 5 cars finished. Times count from each car's own start.`;
      $('rStats').innerHTML = ''; list.innerHTML = rank.map(x => `<li><span>${esc(x.car.name)}</span><span>${x.finished ? x.finishTime.toFixed(2) + ' s' : esc(why(x.fail)[0])}</span></li>`).join(''); show('bFix', false);
    } else {
      const f = r.fail && why(r.fail);
      $('rTitle').textContent = r.finished ? `Finished in ${r.finishTime.toFixed(2)} s` : f[0]; $('rTip').textContent = r.finished ? `${r.car.name} made it all the way down ${me.design.name}.` : f[1];
      $('rStats').innerHTML = (r.finished ? stat('stunt points', r.points) : '') + stat('top speed', kmh(r.top) + ' km/h') + (r.bestAir ? stat('longest flight', cm(r.bestAir)) : '');
      const sum = {}; if (r.finished) for (const s of r.stunts) { const q = sum[s.name] || (sum[s.name] = [0, 0]); q[0]++; q[1] += s.points; }
      list.innerHTML = Object.entries(sum).map(([n, [c, p]]) => `<li><span>${esc(n)}${c > 1 ? ' ×' + c : ''}</span><span>${p}</span></li>`).join(''); show('bFix', !r.finished);
    }
    $('rGoals').textContent = won.length ? 'Goal won: ' + won.join(', ') : '';
    result = r; show('result', true); measure(); $('bAgain').focus({ preventScroll: true });
  }

  function board() {
    const w = running, b = $('board');
    if (b.childElementCount !== w.runs.length) b.innerHTML = w.runs.map((r, i) => `<li><button type="button" data-i="${i}"><span>${r.car.name}</span><span></span></button></li>`).join('');
    w.runs.forEach((r, i) => { const q = b.children[i].firstChild; q.setAttribute('aria-pressed', i === w.follow); q.lastChild.textContent = r.finished ? r.finishTime.toFixed(2) + ' s' : r.fail ? 'Out' : r.wait > 0 ? 'Waiting' : Math.round(r.s / L.length * 100) + '%'; });
  }
  $('board').addEventListener('click', e => { const b = e.target.closest('[data-i]'); if (b && running) { running.follow = Number(b.dataset.i); stage.setMode(me.cam); board(); } });

  $('camModes').innerHTML = CAMS.map(([k, n]) => `<button type="button" data-cam="${k}">${n}</button>`).join('');
  function camButtons() { for (const b of $('camModes').children) b.setAttribute('aria-pressed', b.dataset.cam === me.cam); $('bSlow').setAttribute('aria-pressed', slow); }
  function setCam(k) { me.cam = k; stage.setMode(k); if (k === 'orbit') stage.fit(); camButtons(); keep(); }
  $('camModes').addEventListener('click', e => { const b = e.target.closest('[data-cam]'); if (b) setCam(b.dataset.cam); });
  $('bSlow').onclick = () => { slow = !slow; camButtons(); };
  $('bStop').onclick = $('bBuild').onclick = () => stop();
  $('bFix').onclick = () => stop(result?.fail?.piece);
  $('bAgain').onclick = () => { const ids = running.race ? Object.keys(T.CARS) : [me.car]; launch(ids); };
  $('bLaunch').onclick = () => launch([me.car]);

  /* ---------- panels ---------- */
  let pics = {};
  function garage() {
    const pct = v => Math.round(v * 100) + '%', bar = (n, v) => `<span>${n}<i style="--w:${pct(v)}"></i></span>`;
    $('cars').innerHTML = Object.entries(T.CARS).map(([id, c]) => `<button type="button" data-car="${id}" aria-pressed="${id === me.car}"><img src="${pics[id]}" alt=""><span><b>${c.name}</b><small>${c.note}</small><span class="bars">${bar('Speed', 1.34 - (c.drag * 180 + c.roll * 26))}${bar('Grip', c.hold / 250)}${bar('Landing', (c.land - 10) / 18)}</span></span></button>`).join('');
    $('paints').innerHTML = Object.entries(Stage.PAINTS).map(([id, p]) => `<button type="button" data-paint="${id}" aria-pressed="${id === me.paint}"><i style="--c:${p.floor};--t:${p.trim}"></i>${p.name}</button>`).join('');
    $('carPic').src = pics[me.car]; $('carName').textContent = T.CARS[me.car].name;
  }
  $('bGarage').onclick = () => { garage(); $('dGarage').showModal(); };
  $('cars').addEventListener('click', e => { const b = e.target.closest('[data-car]'); if (!b) return; me.car = b.dataset.car; garage(); rebuild(); ready(); keep(); Sound.wake(); Sound.snap(); $('cars').querySelector('[aria-pressed=true]').focus(); });
  $('paints').addEventListener('click', e => { const b = e.target.closest('[data-paint]'); if (!b) return; me.paint = b.dataset.paint; garage(); rebuild({ still: true }); keep(); $('paints').querySelector('[aria-pressed=true]').focus(); });
  $('bRace').onclick = () => { $('dGarage').close(); launch(Object.keys(T.CARS)); };

  function trackList(msg = '') {
    $('nameIn').value = me.design.name; $('codeIn').value = T.encode(me.design); $('codeMsg').textContent = msg;
    const row = (d, i, own) => `<li><button type="button" class="open" data-${own ? 'mine' : 'preset'}="${i}">${esc(d.name)}<small>${own ? `${d.items.length} pieces` : esc(d.note)}</small></button>${own ? `<button type="button" data-drop="${i}" aria-label="Delete ${esc(d.name)}">Delete</button>` : ''}</li>`;
    $('mine').innerHTML = me.saved.map((d, i) => row(d, i, true)).join('') || '<li>Nothing saved yet. Name this track and press Save.</li>'; $('presets').innerHTML = T.PRESETS.map((d, i) => row(d, i)).join('');
  }
  $('bTracks').onclick = () => { trackList(); $('dTracks').showModal(); };
  $('bSave').onclick = () => {
    me.design.name = $('nameIn').value.trim() || 'Untitled track'; $('trackName').textContent = me.design.name;
    const d = copy(me.design), i = me.saved.findIndex(s => s.name === d.name); if (i >= 0) me.saved[i] = d; else me.saved.unshift(d);
    me.saved.length = Math.min(60, me.saved.length); keep(); trackList(canKeep ? `Saved ${d.name} in this browser.` : 'This browser is not keeping data. Copy the code below to hold on to your track.');
  };
  $('dTracks').addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.mine) { load(me.saved[d.mine]); $('dTracks').close(); } else if (d.preset) { load(T.PRESETS[d.preset]); $('dTracks').close(); }
    else if (d.drop) { if (b.textContent === 'Delete') { b.textContent = 'Sure?'; setTimeout(() => { b.textContent = 'Delete'; }, 4000); } else { me.saved.splice(d.drop, 1); keep(); trackList(); } }
  });
  $('bBlank').onclick = () => { load(T.center(blank())); $('dTracks').close(); };
  $('codeIn').onfocus = e => e.target.select();
  $('bCopyCode').onclick = async () => { me.design.name = $('nameIn').value.trim() || me.design.name; $('codeIn').value = T.encode(me.design); try { await navigator.clipboard.writeText($('codeIn').value); $('codeMsg').textContent = 'Copied. Send it to a friend.'; } catch (e) { $('codeIn').select(); $('codeMsg').textContent = 'Press copy on your keyboard: the code is selected.'; } };
  $('bLoadCode').onclick = () => { const d = T.decode($('codeIn').value); if (!d) { $('codeMsg').textContent = 'That is not a full track code. It should start with SOFA1.'; return; } load(T.center(d)); $('dTracks').close(); };

  function goalList() {
    $('goals').innerHTML = GOALS.map(([k, n, t]) => `<li class="${me.goals[k] ? 'won' : ''}"><svg viewBox="0 0 24 24" ${me.goals[k] ? 'role="img" aria-label="Won"' : 'aria-hidden="true"'}><path d="M4 13l5 5L20 6"/></svg><span><b>${n}</b><small>${t}</small></span></li>`).join('');
    const r = me.records; $('records').innerHTML = stat('top speed', kmh(r.top) + ' km/h') + stat('longest flight', cm(r.air)) + stat('best stunt points', r.points) + stat('launches', r.runs);
  }

  /* ---------- keyboard ---------- */
  addEventListener('keydown', e => {
    if (document.querySelector('dialog[open]') || /^(text|search)$/.test(e.target.type)) return;
    const k = e.key.toLowerCase(), cmd = e.ctrlKey || e.metaKey, onControl = e.target.closest?.('button,input');
    if (cmd && k === 'z') { e.preventDefault(); if (!running) e.shiftKey ? step(redo, undo) : step(undo, redo); return; }
    if (cmd && k === 'y') { e.preventDefault(); if (!running) step(redo, undo); return; }
    if (cmd || e.altKey) return;
    if (k === ' ' && !onControl) { e.preventDefault(); running ? stop() : launch([me.car]); }
    else if (k === 'escape' && running) stop();
    else if (k === 'c' && running) setCam(CAMS[(CAMS.findIndex(c => c[0] === me.cam) + 1) % 4][0]);
    else if (k === 's' && running) $('bSlow').click();
    else if (k === 'f') stage.fit();
    else if (!running && e.target.type !== 'range') {
      if (k === 'arrowleft') $('bPrev').click(); else if (k === 'arrowright') $('bNext').click(); else if (k === 'delete' || k === 'backspace') { e.preventDefault(); remove(); }
    }
  });

  /* ---------- every frame ---------- */
  function measure() {   // tell the camera which parts of the screen are covered
    const narrow = innerWidth <= 620;
    if (running) {   // keep the car in view beside or above the result card
      const c = $('result').hidden ? null : $('result');
      stage.resize({ l: 0, t: 0, r: c && !narrow ? c.offsetWidth + 16 : 0, b: c && narrow ? c.offsetHeight + 126 : 60 }); return;
    }
    const t = $('tray').offsetHeight, e = $('edit'), b = $('bar').offsetHeight;
    stage.resize({ l: 0, t: b + (narrow ? 34 : 0), r: narrow ? 0 : e.offsetWidth + 16, b: t + (narrow ? e.offsetHeight + 12 : 0) });
  }
  let last = performance.now();
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)), rate = slow && running ? 0.28 : 1; last = now;
    if (!running) { stage.frame(dt, idle, null, 0); return; }
    const w = running; w.acc += dt * rate;
    while (w.acc >= T.STEP) { w.acc -= T.STEP; for (const r of w.runs) if (r.wait > 0) r.wait -= T.STEP; else r.step(); }
    w.runs.forEach((r, i) => { for (const e of r.events.splice(0)) hear(r, e, i === w.follow); });
    const r = w.runs[w.follow];
    Sound.rolling(r.speed * (0.4 + 0.6 * rate), r.mode === 'track' || r.mode === 'roll');
    $('speed').textContent = kmh(r.speed); $('clock').textContent = (r.finished ? r.finishTime : r.time).toFixed(1) + ' s';
    if (w.race) board();
    stage.frame(dt, w.runs, r, rate);
    const out = x => x.done || (x.finished && x.time > x.finishTime + 1.5);
    if (w.runs.every(out)) w.over += dt;
    if (w.over > 0.5 && !w.said) finishUp();
  }

  Sound.on = me.sound; toggles(); rebuild({ still: true }); ready();
  addEventListener('resize', measure); new ResizeObserver(measure).observe($('tray'));
  measure(); stage.fit(); Object.assign(stage.cam, { dist: stage.cam.to.dist * 1.25 }); stage.cam.target.copy(stage.cam.to.target);
  pics = stage.portraits(); garage(); $('loading').remove(); requestAnimationFrame(tick);
  window.__sofa = { me, stage, get running() { return running; }, get layout() { return L; }, launch, stop };
}
