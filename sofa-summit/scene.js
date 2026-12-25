/* Sofa Summit: everything you see. Three.js room, track, cars, camera, particles. */
(function () {
  'use strict';
  const T = window.Track, V3 = THREE.Vector3, PI = Math.PI;
  const v3 = a => new V3(a[0], a[1], a[2]);
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (rate, dt) => 1 - Math.exp(-rate * dt);
  // Same "random" look every time
  const seeded = seed => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

  const PAINTS = {
    sunflower: { name: 'Sunflower', floor: '#ffd21f', trim: '#fffbe9' },
    raspberry: { name: 'Raspberry', floor: '#e3315f', trim: '#ffd9e0' },
    mint: { name: 'Mint', floor: '#35c9a0', trim: '#e6fff6' },
    sky: { name: 'Sky', floor: '#45a9ee', trim: '#ffffff' },
    grape: { name: 'Grape', floor: '#8a55d6', trim: '#ffe27a' }
  };

  function paintTexture(w, h, draw, repeat) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
    return t;
  }
  const mat = (color, rough = 0.75, more) => new THREE.MeshStandardMaterial(Object.assign({ color, roughness: rough }, more));

  // Closed shape through points, with its corners rounded off
  function roundShape(pts, r) {
    const s = new THREE.Shape(), n = pts.length;
    pts.forEach((p, i) => {
      const a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
      const cut = (q) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, k = Math.min(r, l * 0.45) / l; return [p[0] + dx * k, p[1] + dy * k]; };
      const i0 = cut(a), i1 = cut(b);
      if (i) s.lineTo(i0[0], i0[1]); else s.moveTo(i0[0], i0[1]);
      s.quadraticCurveTo(p[0], p[1], i1[0], i1[1]);
    });
    s.closePath();
    return s;
  }
  function slab(pts, width, r = 0.05, bevel = 0.03) {
    const g = new THREE.ExtrudeGeometry(roundShape(pts, r), { depth: Math.max(0.001, width - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 5 });
    g.translate(0, 0, -(width - bevel * 2) / 2);
    return g;
  }
  const rbox = (w, h, d, r = 0.4) => slab([[-w / 2 + r, r], [w / 2 - r, r], [w / 2 - r, h - r], [-w / 2 + r, h - r]], d, r, r);

  function mesh(geo, material, x, y, z, parent, shadow = true) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  /* ---------- cars ---------- */
  function makeCar(id) {
    const g = new THREE.Group(), wheels = [];
    const paint = c => mat(c, 0.22, { metalness: 0.15 });
    const glass = mat('#17323a', 0.08, { metalness: 0.5 }), dark = mat('#20262b', 0.6), chrome = mat('#dfe6ea', 0.2, { metalness: 0.85 });
    const lamp = new THREE.MeshStandardMaterial({ color: '#fff6cf', emissive: '#ffe9a0', emissiveIntensity: 0.9 });
    const red = new THREE.MeshStandardMaterial({ color: '#ff3b30', emissive: '#c01010', emissiveIntensity: 0.6 });
    const wheel = (x, z, r, w, hub) => {
      const p = new THREE.Group(); p.position.set(x, r, z); g.add(p);
      const tyre = mesh(new THREE.CylinderGeometry(r, r, w, 20), dark, 0, 0, 0, p); tyre.rotation.x = PI / 2;
      const h = mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, w + 0.015, 6), hub, 0, 0, 0, p); h.rotation.x = PI / 2;
      wheels.push({ p, r });
    };
    const four = (xf, xb, z, rf, rb, w, hub) => { wheel(xf, z, rf, w, hub); wheel(xf, -z, rf, w, hub); wheel(xb, z, rb, w, hub); wheel(xb, -z, rb, w, hub); };
    const box = (w, h, d, m, x, y, z) => mesh(new THREE.BoxGeometry(w, h, d), m, x, y, z, g);
    const pair = (w, h, d, m, x, y, z) => { box(w, h, d, m, x, y, z); box(w, h, d, m, x, y, -z); };

    if (id === 'comet') {
      const p = [[-0.64, 0.1], [-0.67, 0.36], [-0.45, 0.42], [0.12, 0.37], [0.64, 0.22], [0.68, 0.1]];
      mesh(slab(p, 0.66, 0.06), paint('#e8264f'), 0, 0, 0, g);
      mesh(slab([[-0.46, 0.38], [-0.3, 0.57], [0, 0.57], [0.28, 0.33]], 0.5, 0.06), glass, 0, 0, 0, g);
      const st = mesh(slab(p, 0.13, 0.06, 0.01), paint('#ffffff'), 0, 0.006, 0, g); st.scale.set(1.012, 1.012, 1);
      box(0.12, 0.03, 0.66, paint('#ffffff'), -0.62, 0.56, 0); pair(0.05, 0.18, 0.03, dark, -0.6, 0.47, 0.22);
      pair(0.03, 0.05, 0.13, lamp, 0.65, 0.2, 0.2); pair(0.03, 0.05, 0.14, red, -0.68, 0.3, 0.2);
      four(0.4, -0.4, 0.33, 0.15, 0.17, 0.12, chrome);
    } else if (id === 'biscuit') {
      const p = [[-0.65, 0.1], [-0.65, 0.76], [0.16, 0.76], [0.4, 0.48], [0.63, 0.42], [0.65, 0.1]];
      mesh(slab(p, 0.66, 0.09), paint('#45cdb0'), 0, 0, 0, g);
      mesh(slab([[-0.62, 0.3], [-0.62, 0.4], [0.6, 0.4], [0.6, 0.3]], 0.69, 0.02, 0.01), paint('#fff4dc'), 0, -0.02, 0, g);
      mesh(slab([[-0.02, 0.48], [-0.02, 0.68], [0.17, 0.68], [0.34, 0.48]], 0.68, 0.03, 0.01), glass, 0, 0, 0, g);
      const ws = box(0.02, 0.27, 0.52, glass, 0.31, 0.62, 0); ws.rotation.z = 0.71;
      const roof = mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.07, 20), paint('#e0a55f'), -0.3, 0.85, 0, g); roof.castShadow = true;   // the biscuit
      for (const [x, z] of [[-0.36, 0.06], [-0.24, 0.08], [-0.28, -0.08], [-0.4, -0.04], [-0.22, -0.02]]) mesh(new THREE.SphereGeometry(0.025, 8, 6), dark, x, 0.885, z, g);
      pair(0.03, 0.08, 0.1, lamp, 0.65, 0.3, 0.22); pair(0.03, 0.1, 0.06, red, -0.66, 0.5, 0.26);
      four(0.38, -0.38, 0.33, 0.16, 0.16, 0.12, chrome);
    } else if (id === 'needle') {
      const p = [[-0.7, 0.1], [-0.72, 0.3], [-0.2, 0.33], [0.74, 0.15], [0.78, 0.08]];
      mesh(slab(p, 0.3, 0.05), paint('#7a45d1'), 0, 0, 0, g);
      const b = mesh(new THREE.SphereGeometry(0.15, 18, 12), glass, -0.16, 0.3, 0, g); b.scale.set(1.5, 0.9, 0.85);
      box(0.2, 0.03, 0.74, paint('#ffd23c'), -0.68, 0.62, 0); pair(0.05, 0.34, 0.03, dark, -0.66, 0.45, 0.1);
      pair(0.3, 0.05, 0.05, chrome, -0.4, 0.38, 0.15);
      pair(0.03, 0.04, 0.05, lamp, 0.76, 0.13, 0.08);
      wheel(0.6, 0.2, 0.1, 0.06, chrome); wheel(0.6, -0.2, 0.1, 0.06, chrome); wheel(-0.48, 0.29, 0.22, 0.2, chrome); wheel(-0.48, -0.29, 0.22, 0.2, chrome);
    } else if (id === 'mudpie') {
      const p = [[-0.58, 0.28], [-0.62, 0.52], [-0.1, 0.55], [0.52, 0.47], [0.58, 0.28]];
      mesh(slab(p, 0.46, 0.06), paint('#2f7fe0'), 0, 0, 0, g);
      mesh(slab([[-0.4, 0.52], [-0.3, 0.76], [0.04, 0.76], [0.2, 0.5]], 0.4, 0.05), glass, 0, 0, 0, g);
      box(0.42, 0.04, 0.44, paint('#ffd23c'), -0.13, 0.79, 0);
      for (const z of [-0.15, -0.05, 0.05, 0.15]) box(0.05, 0.07, 0.07, lamp, 0.1, 0.84, z);
      pair(0.03, 0.08, 0.1, lamp, 0.58, 0.42, 0.14); box(0.06, 0.09, 0.5, dark, 0.62, 0.3, 0);
      four(0.38, -0.4, 0.33, 0.24, 0.24, 0.17, paint('#ffd23c'));
    } else {
      const p = [[-0.6, 0.1], [-0.62, 0.44], [-0.1, 0.44], [0.5, 0.36], [0.62, 0.24], [0.62, 0.1]];
      const fox = paint('#e2682a'), cream = paint('#fff2df');
      mesh(slab(p, 0.66, 0.08), fox, 0, 0, 0, g);
      mesh(slab([[-0.58, 0.42], [-0.5, 0.68], [0, 0.68], [0.22, 0.38]], 0.52, 0.07), glass, 0, 0, 0, g);
      box(0.44, 0.04, 0.5, fox, -0.25, 0.715, 0);
      for (const z of [0.17, -0.17]) {
        const e = mesh(new THREE.ConeGeometry(0.09, 0.2, 4), fox, -0.12, 0.82, z, g); e.rotation.y = PI / 4;
        const d = mesh(new THREE.ConeGeometry(0.05, 0.12, 4), dark, -0.085, 0.8, z, g); d.rotation.y = PI / 4;
      }
      const muzzle = mesh(new THREE.SphereGeometry(0.16, 16, 10), cream, 0.56, 0.2, 0, g); muzzle.scale.set(0.8, 0.6, 1.4);
      mesh(new THREE.SphereGeometry(0.045, 10, 8), dark, 0.7, 0.24, 0, g);
      const tail = mesh(new THREE.SphereGeometry(0.13, 14, 10), fox, -0.76, 0.42, 0, g); tail.scale.set(1.6, 0.9, 0.9); tail.rotation.z = -0.5;
      const tip = mesh(new THREE.SphereGeometry(0.09, 12, 8), cream, -0.92, 0.5, 0, g); tip.scale.set(1.3, 0.9, 0.9); tip.rotation.z = -0.5;
      pair(0.03, 0.07, 0.1, lamp, 0.58, 0.32, 0.23);
      four(0.38, -0.36, 0.33, 0.16, 0.16, 0.13, cream);
    }
    g.userData.wheels = wheels;
    return g;
  }

  /* ---------- the room ---------- */
  function makeRoom(scene) {
    const R = T.ROOM, H = 74, room = new THREE.Group(), rnd = seeded(7);
    scene.add(room);

    const planks = paintTexture(1024, 1024, (c, w, h) => {
      const tones = ['#c98d52', '#c1844a', '#d1975c', '#bd7f46', '#cb9158'];
      for (let r = 0; r < 8; r++) for (let k = -1; k < 3; k++) {
        const x = k * 512 + (r % 3) * 170, y = r * 128;
        c.fillStyle = tones[(r * 3 + k + 5) % 5]; c.fillRect(x, y, 512, 128);
        c.strokeStyle = 'rgba(90,48,18,.13)'; c.lineWidth = 2;
        for (let i = 0; i < 7; i++) { const yy = y + 10 + rnd() * 108; c.beginPath(); c.moveTo(x, yy); c.bezierCurveTo(x + 170, yy + rnd() * 14 - 7, x + 340, yy + rnd() * 14 - 7, x + 512, yy); c.stroke(); }
        c.fillStyle = 'rgba(70,34,10,.5)'; c.fillRect(x, y, 512, 3); c.fillRect(x, y, 3, 128);
      }
    }, [5, 4]);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(R.x * 2, R.z * 2), mat('#ffffff', 0.55, { map: planks }));
    floor.rotation.x = -PI / 2; floor.receiveShadow = true; room.add(floor);

    const rug = paintTexture(1536, 1024, (c, w, h) => {
      c.fillStyle = '#f6e6cd'; c.fillRect(0, 0, w, h);
      c.fillStyle = '#c93a5d'; c.fillRect(36, 36, w - 72, h - 72);
      c.fillStyle = '#f6e6cd'; c.fillRect(70, 70, w - 140, h - 140);
      c.fillStyle = '#1f6f70'; c.fillRect(84, 84, w - 168, h - 168);
      // tone-on-tone scallops, quiet enough to build on
      const step = 96, tones = ['#217273', '#1d6a6b', '#267a7a'];
      c.save(); c.beginPath(); c.rect(84, 84, w - 168, h - 168); c.clip();
      for (let y = 0; y < 20; y++) for (let x = -1; x < 16; x++) {
        const cx = 84 + x * step + (y % 2) * step / 2, cy = 84 + y * step / 2;
        [0.5, 0.36, 0.2, 0.07].forEach((k, i) => { c.fillStyle = i === 3 ? '#e9c98a' : tones[i]; c.beginPath(); c.arc(cx, cy, step * k, 0, PI * 2); c.fill(); });
      }
      c.restore(); c.globalAlpha = 1;
    });
    const rugM = new THREE.Mesh(rbox(96, 0.12, 62, 0.06), mat('#f6e6cd', 0.95)); rugM.position.y = -0.06; room.add(rugM);
    const rugT = new THREE.Mesh(new THREE.PlaneGeometry(96, 62), mat('#ffffff', 0.95, { map: rug }));
    rugT.rotation.x = -PI / 2; rugT.position.y = 0.075; rugT.receiveShadow = true; room.add(rugT);

    // Walls are seen from inside only, so the camera can look in from anywhere
    const stripes = paintTexture(256, 64, (c, w, h) => { c.fillStyle = '#1f7274'; c.fillRect(0, 0, w, h); c.fillStyle = '#257d7e'; for (let x = 0; x < w; x += 64) c.fillRect(x, 0, 32, h); }, [14, 1]);
    const wallM = mat('#ffffff', 0.95, { map: stripes }), skirt = mat('#fff4e2', 0.7);
    [[0, -R.z, 0, R.x], [0, R.z, PI, R.x], [-R.x, 0, PI / 2, R.z], [R.x, 0, -PI / 2, R.z]].forEach(([x, z, ry, half]) => {
      const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = ry; room.add(g);
      const w = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, H), wallM); w.position.y = H / 2; w.receiveShadow = true; g.add(w);
      for (const [y, h] of [[2.6, 5.2], [H - 1.6, 3.2]]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(half * 2, h), skirt); s.position.set(0, y, 0.06); s.receiveShadow = true; g.add(s); }
    });
    const ceil = new THREE.Mesh(new THREE.PlaneGeometry(R.x * 2, R.z * 2), mat('#fff6e6', 1)); ceil.rotation.x = PI / 2; ceil.position.y = H; room.add(ceil);

    /* sofa, along the back wall */
    const sofa = new THREE.Group(); sofa.position.set(-8, 0, -R.z + 9.5); room.add(sofa);
    const cloth = mat('#d8587a', 0.95), cloth2 = mat('#e36f8d', 0.95), wood = mat('#8a4f2c', 0.6);
    mesh(rbox(54, 5, 15, 1), cloth, 0, 2, 0, sofa);
    mesh(rbox(54, 15, 5, 1.6), cloth, 0, 5, -6, sofa);
    for (const s of [-1, 1]) {
      mesh(rbox(6, 12, 16, 1.6), cloth, s * 27, 2, 0.4, sofa);
      mesh(rbox(23, 4, 13, 1.2), cloth2, s * 11.8, 6.6, 1.4, sofa);
      const b = mesh(rbox(22, 11, 4, 1.6), cloth2, s * 11.8, 10, -3.4, sofa); b.rotation.x = -0.14;
      for (const z of [-6, 6]) mesh(new THREE.CylinderGeometry(0.8, 0.5, 2.4, 12), wood, s * 26, 1.2, z, sofa);
    }
    const c1 = mesh(rbox(9, 9, 3, 1.3), mat('#f1b93a', 0.95), -19, 10, 0, sofa); c1.rotation.set(-0.25, 0.3, 0.12);
    const c2 = mesh(rbox(8, 8, 3, 1.3), mat('#f6e6cd', 0.95), 20, 10, 0, sofa); c2.rotation.set(-0.25, -0.35, -0.1);

    /* a plush fox who watches every run */
    const fox = new THREE.Group(); fox.position.set(3, 10.4, 1.5); fox.scale.setScalar(1.35); sofa.add(fox);
    const fur = mat('#e0692b', 1), cream = mat('#fff1dc', 1), ink = mat('#2a1c1a', 0.4);
    const ball = (r, m, x, y, z, sx, sy, sz, p) => { const b = mesh(new THREE.SphereGeometry(r, 22, 16), m, x, y, z, p); b.scale.set(sx, sy, sz); return b; };
    ball(2.6, fur, 0, 2.4, 0, 1, 1.1, 0.9, fox); ball(1.8, cream, 0, 2.3, 1.1, 0.9, 1.1, 0.8, fox);
    for (const s of [-1, 1]) { ball(0.95, fur, s * 1.6, 0.6, 2.4, 0.9, 0.8, 1.7, fox); ball(0.75, ink, s * 1.6, 0.6, 3.7, 0.95, 0.85, 0.7, fox); ball(0.7, fur, s * 2.3, 2.6, 0.8, 0.8, 1.8, 0.8, fox).rotation.z = s * 0.5; }
    const tail = ball(1.4, fur, 3.6, 1.4, -0.4, 1.7, 0.9, 0.9, fox); tail.rotation.z = 0.35; ball(0.95, cream, 5.4, 2.1, -0.4, 1.2, 0.9, 0.9, fox);
    const head = new THREE.Group(); head.position.set(0, 6.3, 0.3); fox.add(head);
    ball(2.4, fur, 0, 0, 0, 1.12, 0.95, 0.95, head); ball(1.25, cream, 0, -0.65, 1.7, 0.95, 0.7, 1.15, head); ball(0.36, ink, 0, -0.3, 3.05, 1.1, 0.85, 0.8, head);
    for (const s of [-1, 1]) {
      ball(1.1, cream, s * 1.35, -0.55, 1.2, 0.9, 0.8, 0.9, head); ball(0.32, ink, s * 0.95, 0.45, 2.02, 0.9, 1.15, 0.6, head); ball(0.1, cream, s * 0.95 + 0.1, 0.62, 2.22, 1, 1, 0.5, head);
      const e = mesh(new THREE.ConeGeometry(0.95, 2.3, 20), fur, s * 1.55, 2.45, 0, head); e.scale.z = 0.55; e.rotation.z = -s * 0.32;
      const n = mesh(new THREE.ConeGeometry(0.55, 1.5, 20), ink, s * 1.53, 2.35, 0.28, head); n.scale.z = 0.5; n.rotation.z = -s * 0.32;
    }

    /* bookcase on the right-hand wall */
    const bc = new THREE.Group(); bc.position.set(R.x - 5.5, 0, -20); bc.rotation.y = -PI / 2; room.add(bc);
    const oak = mat('#a8693a', 0.7);
    for (const x of [-18, 18]) mesh(new THREE.BoxGeometry(1.4, 54, 10), oak, x, 27, 0, bc);
    mesh(new THREE.BoxGeometry(37, 54, 0.8), mat('#7f4b28', 0.8), 0, 27, -4.6, bc);
    for (let i = 0; i < 6; i++) mesh(new THREE.BoxGeometry(36, 1.2, 10), oak, 0, 1.6 + i * 10.2, 0, bc);
    const spines = ['#e3315f', '#f1b93a', '#1f6f70', '#f6e6cd', '#45a9ee', '#7a4fb8', '#e2682a', '#35a884'], rows = [];
    for (let i = 0; i < 5; i++) for (let x = -16.6; x < 15;) {
      if (rnd() < 0.08) { x += 3 + rnd() * 3; continue; }
      const w = 0.9 + rnd() * 1.4, h = 5.6 + rnd() * 2.8;
      rows.push([x + w / 2, 2.2 + i * 10.2 + h / 2, 0.6, w * 0.94, h, 6 + rnd() * 1.5, spines[Math.floor(rnd() * 8)]]); x += w;
    }
    const books = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat('#ffffff', 0.8), rows.length), m4 = new THREE.Matrix4(), col = new THREE.Color();
    rows.forEach((b, i) => { m4.makeScale(b[3], b[4], b[5]).setPosition(b[0], b[1], b[2]); books.setMatrixAt(i, m4); books.setColorAt(i, col.set(b[6])); });
    books.castShadow = books.receiveShadow = true; bc.add(books);

    /* window on the left-hand wall, where the sun comes from */
    const win = new THREE.Group(); win.position.set(-R.x + 0.4, 36, -6); win.rotation.y = PI / 2; room.add(win);
    const view = paintTexture(512, 384, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#8fd3f0'); g.addColorStop(0.7, '#fdeec4'); c.fillStyle = g; c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffffff'; for (const [x, y, r] of [[110, 100, 30], [146, 90, 40], [188, 104, 28], [360, 150, 24], [390, 140, 34], [424, 152, 22]]) { c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
      c.fillStyle = '#7fbf8e'; c.beginPath(); c.moveTo(0, 300); c.bezierCurveTo(140, 220, 260, 330, 512, 250); c.lineTo(512, 384); c.lineTo(0, 384); c.fill();
      c.fillStyle = '#4f9d78'; c.beginPath(); c.moveTo(0, 350); c.bezierCurveTo(180, 290, 340, 360, 512, 310); c.lineTo(512, 384); c.lineTo(0, 384); c.fill();
    });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(44, 34), new THREE.MeshBasicMaterial({ map: view })); win.add(pane);
    for (const x of [-22, 0, 22]) mesh(new THREE.BoxGeometry(1.8, 36, 1.6), skirt, x, 0, 0.4, win, false);
    for (const y of [-17, 0, 17]) mesh(new THREE.BoxGeometry(45, 1.8, 1.6), skirt, 0, y, 0.4, win, false);
    mesh(new THREE.BoxGeometry(50, 1.4, 5), skirt, 0, -18.4, 2, win, false);
    const curtain = mat('#f1b93a', 0.95, { side: THREE.DoubleSide });
    for (const s of [-1, 1]) {
      const g = new THREE.PlaneGeometry(13, 46, 40, 1), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) p.setZ(i, 2.2 + Math.sin(p.getX(i) * 2.6) * 0.8);
      g.computeVertexNormals(); mesh(g, curtain, s * 27, -1, 0, win, false);
    }
    const rod = mesh(new THREE.CylinderGeometry(0.5, 0.5, 72, 12), wood, 0, 22.4, 2.4, win, false); rod.rotation.z = PI / 2;
    const beam = paintTexture(256, 256, (c, w) => {
      c.filter = 'blur(5px)'; c.fillStyle = '#fff'; for (const x of [22, 134]) for (const y of [22, 134]) c.fillRect(x, y, 100, 100);
    });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(58, 46), new THREE.MeshBasicMaterial({ map: beam, color: '#ffe3a1', transparent: true, opacity: 0.2, depthWrite: false }));
    glow.rotation.set(-PI / 2, 0, 0.35); glow.position.set(-36, 0.11, 6); room.add(glow);

    /* lamp, plant, toy chest, pictures */
    const lampG = new THREE.Group(); lampG.position.set(36, 0, -R.z + 9); room.add(lampG);
    mesh(new THREE.CylinderGeometry(4.4, 4.8, 1, 32), wood, 0, 0.5, 0, lampG); mesh(new THREE.CylinderGeometry(0.45, 0.45, 40, 12), wood, 0, 20, 0, lampG);
    mesh(new THREE.CylinderGeometry(4.6, 8, 11, 36, 1, true), new THREE.MeshStandardMaterial({ color: '#fff0cc', emissive: '#ffcf7a', emissiveIntensity: 0.55, side: THREE.DoubleSide }), 0, 43, 0, lampG, false);
    const pot = new THREE.Group(); pot.position.set(-R.x + 12, 0, -R.z + 12); room.add(pot);
    mesh(new THREE.CylinderGeometry(6, 4.4, 10, 28), mat('#f6e6cd', 0.8), 0, 5, 0, pot); mesh(new THREE.CylinderGeometry(5.5, 5.5, 0.4, 28), mat('#4a2e1e', 1), 0, 9.9, 0, pot);
    const leafG = new THREE.SphereGeometry(1, 14, 8), leaf = [mat('#3f9c6a', 0.7), mat('#2f8059', 0.7)];
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4, up = 0.35 + (i % 4) * 0.24, L = 9 + rnd() * 5, g = new THREE.Group(); g.position.y = 10; g.rotation.set(0, a, up + 0.25); pot.add(g);
      const l = mesh(leafG, leaf[i % 2], L * 0.95, 0, 0, g); l.scale.set(L * 0.62, 0.35, 2.5);
      const st = mesh(new THREE.CylinderGeometry(0.16, 0.22, L * 0.6, 6), leaf[1], L * 0.28, 0, 0, g); st.rotation.z = PI / 2;
    }
    const chest = new THREE.Group(); chest.position.set(R.x - 9, 0, 26); chest.rotation.y = -PI / 2; room.add(chest);
    mesh(rbox(26, 12, 13, 0.6), mat('#45a9ee', 0.7), 0, 0, 0, chest); mesh(rbox(27, 2, 14, 0.6), mat('#fff4e2', 0.7), 0, 12, 0, chest);
    ball(4.4, mat('#e3315f', 0.35), -6, 18.4, 0, 1, 1, 1, chest); mesh(rbox(6, 6, 6, 0.5), mat('#f1b93a', 0.6), 5, 14, 1, chest).rotation.y = 0.5;
    const frames = [], frame = (x, y, w, h, bg, draw) => {
      const g = new THREE.Group(); g.position.set(x, y, -R.z + 0.5); room.add(g); frames.push(g);
      mesh(new THREE.BoxGeometry(w + 2, h + 2, 1), oak, 0, 0, 0, g, false);
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat('#ffffff', 0.9, { map: paintTexture(256, Math.round(256 * h / w), (c, W, HH) => { c.fillStyle = bg; c.fillRect(0, 0, W, HH); draw(c, W, HH); }) })); p.position.z = 0.55; g.add(p);
    };
    frame(-26, 42, 18, 22, '#f6e6cd', (c, w, h) => { c.fillStyle = '#e3315f'; c.beginPath(); c.arc(w / 2, h * 0.4, 62, 0, 7); c.fill(); c.fillStyle = '#1f6f70'; c.beginPath(); c.moveTo(0, h * 0.75); c.lineTo(w * 0.4, h * 0.45); c.lineTo(w * 0.7, h * 0.8); c.lineTo(w, h * 0.6); c.lineTo(w, h); c.lineTo(0, h); c.fill(); });
    frame(2, 45, 26, 17, '#45a9ee', (c, w, h) => { c.fillStyle = '#fff'; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(20 + i * 58, h * 0.7); c.lineTo(60 + i * 58, h * 0.7); c.lineTo(40 + i * 58, h * 0.25); c.fill(); } c.fillStyle = '#1b5a8c'; c.fillRect(0, h * 0.76, w, h); });
    return { foxHead: head, sides: [[0, 1, R.x - 11, [bc, chest]], [0, -1, R.x - 3, [win]], [2, -1, R.z - 18, [sofa, lampG, pot, ...frames]]] };
  }

  /* ---------- the stage ---------- */
  function createStage(canvas) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    const small = Math.min(window.innerWidth, window.innerHeight) < 600;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2));
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.LinearToneMapping; renderer.toneMappingExposure = 0.73;   // keeps the toy colours true in shade
    const scene = new THREE.Scene(); scene.background = new THREE.Color('#16494b');
    const camera = new THREE.PerspectiveCamera(46, 1, 0.08, 500);

    // Soft room light for reflections on the plastic
    {
      const env = new THREE.Scene(), put = (c, w, h, d, x, y, z, k = 1) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), side: THREE.DoubleSide })); m.position.set(x, y, z); env.add(m); };
      put('#2c7071', 20, 10, 20, 0, 2, 0, 0.55); put('#b57f4b', 19, 0.2, 19, 0, -2.5, 0, 0.6); put('#fff3d6', 0.2, 5, 7, -9, 3, 0, 9); put('#ffffff', 9, 0.2, 9, 0, 6.6, 0, 1.6);
      const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, 0.035).texture; pm.dispose();
    }
    scene.add(new THREE.HemisphereLight('#fff8ea', '#c3b09c', 1.5));
    const sun = new THREE.DirectionalLight('#ffedcf', 2.6); sun.castShadow = true;
    sun.shadow.mapSize.set(small ? 1536 : 2048, small ? 1536 : 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.09; sun.shadow.radius = 3;
    scene.add(sun, sun.target);
    const room = makeRoom(scene);

    const trackG = new THREE.Group(), planG = new THREE.Group(), carG = new THREE.Group();
    scene.add(trackG, planG, carG);
    let L = null, body = null, triPiece = [], wheelsSpin = [], blocks = new Map(), paintKey = 'sunflower';

    const tmpM = new THREE.Matrix4(), tmpQ = new THREE.Quaternion(), tmpC = new THREE.Color(), ONE = new V3(1, 1, 1);
    const basis = q => new THREE.Matrix4().makeBasis(v3(q.t), v3(q.u), v3(q.r)).setPosition(q.p[0], q.p[1], q.p[2]);
    const at = (group, q) => { const g = new THREE.Group(); g.matrixAutoUpdate = false; g.matrix.copy(basis(q)); group.add(g); return g; };
    const clear = g => { g.traverse(o => { if (o.geometry && !o.geometry.userData.keep) o.geometry.dispose(); if (o.isInstancedMesh) o.dispose(); }); g.clear(); };
    const M = {
      track: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, side: THREE.DoubleSide }),
      ribbon: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      clip: mat('#163f42', 0.5), white: mat('#fff7e8', 0.6), metal: mat('#cfd6d8', 0.3, { metalness: 0.7 }), rubber: mat('#f08fa4', 0.9), plain: mat('#ffffff', 0.55), pink: mat('#e3315f', 0.4), dark: mat('#23292d', 0.8),
      tube: mat('#c99e6a', 0.95, { side: THREE.DoubleSide })
    };
    const check = paintTexture(256, 64, (c, w, h) => { for (let x = 0; x < 16; x++) for (let y = 0; y < 4; y++) { c.fillStyle = (x + y) % 2 ? '#1b2226' : '#ffffff'; c.fillRect(x * 16, y * 16, 16, 16); } });
    const chev = paintTexture(256, 64, (c, w, h) => { c.fillStyle = '#e3315f'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 12; for (let x = -10; x < w; x += 52) { c.beginPath(); c.moveTo(x, 6); c.lineTo(x + 26, 32); c.lineTo(x, 58); c.stroke(); } });
    const banner = paintTexture(512, 128, (c, w, h) => {
      for (let x = 0; x < 32; x++) for (let y = 0; y < 8; y++) if (y < 2 || y > 5) { c.fillStyle = (x + y) % 2 ? '#1b2226' : '#ffffff'; c.fillRect(x * 16, y * 16, 16, 16); }
      c.fillStyle = '#e3315f'; c.fillRect(0, 32, w, 64); c.fillStyle = '#fff'; c.font = '700 54px "Lilita One", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('FINISH', w / 2, 66);
    });
    const markG = new THREE.Group();   // shows where the next piece will go
    { const c = mesh(new THREE.ConeGeometry(0.5, 0.9, 24), M.pink, 0, 0, 0, markG, false); c.rotation.x = PI; mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.9, 16), M.pink, 0, 0.85, 0, markG, false); }
    scene.add(markG);

    /* cross-section of the track, as [z, y], going round the outside */
    const H = T.HALF, SEC = [[-H, 0.2], [-H + 0.09, 0.2], [-H + 0.09, 0], [H - 0.09, 0], [H - 0.09, 0.2], [H, 0.2], [H, -0.09], [-H, -0.09]];
    const point = (q, z, y) => [q.p[0] + q.u[0] * y + q.r[0] * z * q.flare, q.p[1] + q.u[1] * y + q.r[1] * z * q.flare, q.p[2] + q.u[2] * y + q.r[2] * z * q.flare];

    function trackMesh(selected) {
      const S = L.S, pos = [], nor = [], col = [], idx = [], paint = PAINTS[paintKey] || PAINTS.sunflower;
      triPiece = [];
      const floorC = new THREE.Color(paint.floor), trimC = new THREE.Color(paint.trim), bad = new THREE.Color('#ff2a1a'), pickC = new THREE.Color(paintKey === 'sky' ? '#ffc414' : '#1f9bff');
      L.pieces.forEach((pc, n) => {
        const tint = (c) => { const k = c.clone(); if (n % 2) k.multiplyScalar(0.86); if (n === selected) k.lerp(pickC, 0.85); if (pc.bad) k.lerp(bad, 0.8); return k; };
        const cf = tint(floorC), ct = tint(trimC);
        // Solid stretches of this piece, thinned out where it is straight
        const runs = []; let run = null;
        for (let i = pc.i0; i <= pc.i1; i++) { if (S[i].gap) { run = null; continue; } if (!run) runs.push(run = []); run.push(i); }
        for (const full of runs) {
          const r = full.filter((_, k) => k % 2 === 0 || k === full.length - 1);
          if (r.length < 2) continue;
          for (let e = 0; e < SEC.length; e++) {
            const a = SEC[e], b = SEC[(e + 1) % SEC.length], nz = -(b[1] - a[1]), ny = b[0] - a[0], nl = Math.hypot(nz, ny), c = e === 0 || e === 4 ? ct : cf;
            const base = pos.length / 3;
            for (const i of r) {
              const q = S[i];
              pos.push(...point(q, a[0], a[1]), ...point(q, b[0], b[1]));
              const nn = [0, 1, 2].map(k => (q.u[k] * ny + q.r[k] * nz) / nl);
              nor.push(...nn, ...nn); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
            }
            for (let k = 0; k < r.length - 1; k++) { const o = base + k * 2; idx.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); triPiece.push(n, n); }
          }
          for (const [i, s] of [[r[0], -1], [r[r.length - 1], 1]]) {
            const q = S[i];
            for (const [z0, z1, y0, y1] of [[-H, H, -0.09, 0], [-H, -H + 0.09, 0, 0.2], [H - 0.09, H, 0, 0.2]]) {
              const o = pos.length / 3;
              pos.push(...point(q, z0, y0), ...point(q, z1, y0), ...point(q, z1, y1), ...point(q, z0, y1));
              for (let k = 0; k < 4; k++) { nor.push(q.t[0] * s, q.t[1] * s, q.t[2] * s); col.push(cf.r, cf.g, cf.b); }
              if (s > 0) idx.push(o, o + 2, o + 1, o, o + 3, o + 2); else idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
              triPiece.push(n, n);
            }
          }
        }
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
      body = mesh(g, M.track, 0, 0, 0, trackG);
    }

    function props() {
      const S = L.S, st = L.design.items[0], rnd = seeded(41);
      wheelsSpin = []; blocks = new Map();
      /* the book tower under the start */
      const tower = new THREE.Group(); tower.position.set(L.pieces[0].from.p[0], 0, L.pieces[0].from.p[2]); tower.rotation.y = -L.pieces[0].from.yaw; trackG.add(tower);
      const cols = ['#e3315f', '#2f8f8c', '#f1b93a', '#7a4fb8', '#45a9ee', '#f6e6cd', '#e2682a'];
      let y = 0, i = 0; const top = st.h + T.BASE - 0.1;
      while (y < top - 0.05) {
        const t = Math.min(top - y, 0.7 + rnd() * 0.6), left = top - y - t, th = left < 0.5 ? top - y : t, w = 4.6 + rnd() * 0.8, d = 3.5 + rnd() * 0.6;
        const b = new THREE.Group(); b.position.set(-0.4, y, 0); b.rotation.y = (rnd() - 0.5) * 0.3; tower.add(b);
        const m = mat(cols[i++ % cols.length], 0.7);
        mesh(new THREE.BoxGeometry(w, 0.1, d), m, 0, 0.05, 0, b); mesh(new THREE.BoxGeometry(w, 0.1, d), m, 0, th - 0.05, 0, b);
        mesh(new THREE.BoxGeometry(w, th, 0.12), m, 0, th / 2, d / 2 - 0.06, b); mesh(new THREE.BoxGeometry(w - 0.2, Math.max(0.05, th - 0.2), d - 0.3), M.white, 0, th / 2, -0.02, b);
        y += th;
      }
      const gate = at(trackG, S[0]);
      mesh(new THREE.BoxGeometry(0.16, 0.7, 1.3), M.pink, 0, 0.25, 0, gate); for (const z of [-0.68, 0.68]) mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.5, 12), M.pink, 0.1, 0.6, z, gate);

      /* clips at the joints, pencils underneath */
      const joints = L.pieces.slice(0, -1).map(p => S[p.i1]);
      const clips = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.12, 1.24), M.clip, Math.max(1, joints.length)); clips.count = joints.length;
      joints.forEach((q, n) => clips.setMatrixAt(n, basis(q).multiply(tmpM.makeTranslation(0, -0.1, 0)))); clips.castShadow = true; trackG.add(clips);

      const posts = []; let last = -9;
      const under = q => S.some(o => !o.gap && o.p[1] < q.p[1] - 0.6 && Math.abs(o.p[0] - q.p[0]) < 1.1 && Math.abs(o.p[2] - q.p[2]) < 1.1);
      for (let n = 0; n < S.length; n++) {
        const q = S[n], edge = S[n + 1]?.gap;
        if (q.gap || q.piece === 0 || q.p[1] < 0.75 || q.u[1] < 0.82) continue;
        if (q.s - last < (edge ? 1 : 5.5) || under(q)) continue;
        last = q.s; posts.push(q);
      }
      const inst = (geo, m, n) => { const x = new THREE.InstancedMesh(geo, m, Math.max(1, n)); x.count = n; x.castShadow = x.receiveShadow = true; trackG.add(x); return x; };
      const pen = inst(new THREE.CylinderGeometry(0.2, 0.2, 1, 6), M.plain, posts.length), fer = inst(new THREE.CylinderGeometry(0.21, 0.21, 0.22, 14), M.metal, posts.length), rub = inst(new THREE.CylinderGeometry(0.2, 0.2, 0.24, 14), M.rubber, posts.length);
      const rim = inst(new THREE.CylinderGeometry(0.62, 0.62, 0.12, 20), M.white, posts.length * 2), reel = inst(new THREE.CylinderGeometry(0.46, 0.46, 0.42, 18), M.plain, posts.length);
      posts.forEach((q, n) => {
        const x = q.p[0], z = q.p[2], topY = q.p[1] - 0.09, h = Math.max(0.05, topY - 0.46), k = tmpC.set(cols[n % 5]);
        pen.setMatrixAt(n, tmpM.compose(new V3(x, h / 2, z), tmpQ.identity(), new V3(1, h, 1))); pen.setColorAt(n, k); reel.setColorAt(n, tmpC.set(cols[(n + 2) % 5]));
        fer.setMatrixAt(n, tmpM.makeTranslation(x, topY - 0.35, z)); rub.setMatrixAt(n, tmpM.makeTranslation(x, topY - 0.12, z));
        const f = Math.min(1, topY / 1.2);
        reel.setMatrixAt(n, tmpM.compose(new V3(x, 0.38 * f, z), tmpQ, new V3(1, f, 1)));
        rim.setMatrixAt(n * 2, tmpM.makeTranslation(x, 0.14 * f, z)); rim.setMatrixAt(n * 2 + 1, tmpM.makeTranslation(x, 0.62 * f, z));
      });

      /* what makes each piece special */
      const strip = (pc, map, wide) => {   // a printed label laid along the running surface
        const a = S[pc.i0], b = S[pc.i1], g = at(trackG, a), len = b.s - a.s, m = map.clone(); m.needsUpdate = true; m.wrapS = THREE.RepeatWrapping; m.repeat.x = len / 4;
        const p = new THREE.Mesh(new THREE.PlaneGeometry(len, wide), mat('#ffffff', 0.5, { map: m, polygonOffset: true, polygonOffsetFactor: -1 })); p.rotation.x = -PI / 2; p.position.set(len / 2, 0.012, 0); p.receiveShadow = true; g.add(p);
        return g;
      };
      L.pieces.forEach((pc, n) => {
        const o = pc.o;
        if (o.k === 'boost') {
          const g = strip(pc, chev, 0.9);
          for (const z of [-1, 1]) {
            mesh(rbox(2.6, 0.75, 0.6, 0.12), M.pink, 2, -0.1, z * 0.95, g);
            const w = mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.2, 24), M.dark, 2, 0.32, z * 0.88, g); wheelsSpin.push({ m: w, dir: z });
            const cap = mesh(new THREE.BoxGeometry(0.7, 0.24, 0.12), M.white, 2, 0.35, z * 0.88, g); wheelsSpin.push({ m: cap, dir: z });
          }
        } else if (o.k === 'brake') {
          const g = at(trackG, S[pc.i0]);
          for (let x = 0.4; x < 4.8; x += 0.34) mesh(new THREE.BoxGeometry(0.14, 0.05, 0.9), M.dark, x, 0.015, 0, g, false);
          for (const z of [-1, 1]) mesh(new THREE.BoxGeometry(4.6, 0.1, 0.1), M.pink, 2.5, 0.24, z * (H - 0.045), g);
        } else if (o.k === 'tunnel') {
          const g = at(trackG, S[pc.i0]), t = mesh(new THREE.CylinderGeometry(0.98, 0.98, o.len - 0.6, 30, 1, true, -PI * 1.18, PI * 1.36), M.tube, o.len / 2, 0.3, 0, g);
          t.rotation.z = -PI / 2;
          for (const x of [0.36, o.len - 0.36]) { const e = mesh(new THREE.TorusGeometry(0.98, 0.07, 8, 30, PI * 1.36), M.pink, x, 0.3, 0, g); e.rotation.set(0, PI / 2, 0); e.rotateZ(PI / 2 - PI * 0.68); }
        } else if (o.k === 'wall') {
          const g = at(trackG, S[pc.i0]), list = []; blocks.set(n, { g, list });
          const w = 0.29;
          for (let r = 0; r < o.rows; r++) for (let k = 0; k < 3; k++) list.push(mesh(new THREE.BoxGeometry(w * 0.94, w * 0.94, w * 0.94), mat(cols[(r * 2 + k) % 5], 0.7), 2, w / 2 + r * w, (k - 1) * w, g));
        } else if (o.k === 'jump') {
          const lip = S.slice(pc.i0, pc.i1).findIndex((q, k) => S[pc.i0 + k + 1].gap);
          if (lip > 0) { const g = at(trackG, S[pc.i0 + lip]), p = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.5), mat('#ffffff', 0.5, { map: check, polygonOffset: true, polygonOffsetFactor: -1 })); p.rotation.set(-PI / 2, 0, PI / 2); p.position.set(-0.26, 0.014, 0); g.add(p); }
        }
      });
      const f = at(trackG, L.end);
      for (const z of [-1, 1]) { mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.6, 12), M.white, -0.15, 1.2, z * 0.86, f); mesh(new THREE.SphereGeometry(0.17, 14, 10), M.pink, -0.15, 2.55, z * 0.86, f); }
      for (const s of [-1, 1]) { const b = new THREE.Mesh(new THREE.PlaneGeometry(1.72, 0.62), mat('#ffffff', 0.7, { map: banner })); b.position.set(-0.15 + s * 0.02, 2.1, 0); b.rotation.y = s * PI / 2; f.add(b); }
      const line = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.46), mat('#ffffff', 0.5, { map: check, polygonOffset: true, polygonOffsetFactor: -1 })); line.rotation.set(-PI / 2, 0, PI / 2); line.position.set(-0.24, 0.014, 0); f.add(line);
    }

    const pin = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, map: paintTexture(128, 160, c => { c.fillStyle = '#fff'; c.beginPath(); c.arc(64, 62, 60, 0, 7); c.fill(); c.beginPath(); c.moveTo(30, 104); c.lineTo(64, 158); c.lineTo(98, 104); c.fill(); c.fillStyle = '#e3315f'; c.beginPath(); c.arc(64, 62, 50, 0, 7); c.fill(); c.fillStyle = '#fff'; c.fillRect(56, 28, 16, 44); c.fillRect(56, 80, 16, 16); }) }));
    pin.center.set(0.5, 0); pin.scale.set(2, 2.5, 1); pin.renderOrder = 5;

    function showPlan(fc) {
      clear(planG);
      if (!fc) return;
      const S = L.S, pos = [], col = [], idx = [], slow = new THREE.Color('#1767d8'), mid = new THREE.Color('#ffffff'), fast = new THREE.Color('#e0184f'), none = new THREE.Color('#6d6a66'), c = new THREE.Color();
      let v = -1;
      for (let i = 0; i < S.length; i++) {
        const q = S[i]; if (fc.speeds[i] >= 0) v = fc.speeds[i]; else if (i > 0 && fc.speeds.slice(i, i + 12).every(x => x < 0)) v = -1;
        const k = v / 34; if (v < 0) c.copy(none); else if (k < 0.5) c.copy(slow).lerp(mid, k * 2); else c.copy(mid).lerp(fast, Math.min(1, k * 2 - 1));
        const o = pos.length / 3; pos.push(...point(q, -0.13, 0.02), ...point(q, 0.13, 0.02)); col.push(c.r, c.g, c.b, c.r, c.g, c.b);
        if (i && !q.gap && !S[i - 1].gap) idx.push(o - 2, o - 1, o, o - 1, o + 1, o);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
      planG.add(new THREE.Mesh(g, M.ribbon));
      const dots = fc.arcs.flat();
      if (dots.length) { const d = new THREE.InstancedMesh(new THREE.SphereGeometry(0.11, 10, 8), M.pink, dots.length); dots.forEach((p, i) => d.setMatrixAt(i, tmpM.makeTranslation(p[0], p[1] + 0.3, p[2]))); planG.add(d); }
      if (fc.fail) { pin.position.set(fc.at[0], fc.at[1] + 0.5, fc.at[2]); planG.add(pin); }
    }

    function build(layout, opts) {
      L = layout; paintKey = opts.paint;
      clear(trackG); trackMesh(opts.selected); props(); showPlan(opts.forecast);
      const q = L.S[L.pieces[opts.selected].i1]; markG.userData.y = q.p[1] + 1.1; markG.position.set(q.p[0], q.p[1] + 1.1, q.p[2]);
      // Light the track, and only the track, so shadows stay sharp
      const b = L.box, c = [0, 1, 2].map(i => (b.min[i] + b.max[i]) / 2), r = Math.max(24, Math.hypot(b.max[0] - b.min[0], b.max[1], b.max[2] - b.min[2]) / 2 + 6);
      sun.target.position.set(c[0], 0, c[2]); sun.position.set(c[0] - 55, 82, c[2] + 38);
      const s = sun.shadow.camera; s.left = s.bottom = -r; s.right = s.top = r; s.near = 10; s.far = 220; s.updateProjectionMatrix();
    }

    /* ---------- loose bits: blocks, confetti, dust ---------- */
    const MAXP = 320, bits = [], bitM = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), mat('#ffffff', 0.7), MAXP);
    bitM.instanceMatrix.setUsage(THREE.DynamicDrawUsage); bitM.setColorAt(0, tmpC.set('#fff')); bitM.frustumCulled = false; bitM.castShadow = true; bitM.count = 0; scene.add(bitM);
    const bit = b => { if (bits.length >= MAXP) bits.shift(); bits.push(Object.assign({ q: new THREE.Quaternion().random(), w: new V3().randomDirection().multiplyScalar(4 + Math.random() * 9), life: 3, drag: 0 }, b)); };
    const FEST = ['#e3315f', '#ffc414', '#35c9a0', '#45a9ee', '#ffffff'];
    const fx = {
      confetti(p) { for (let i = 0; i < 130; i++) bit({ p: new V3(p[0], p[1] + 1.6, p[2]), v: new V3((Math.random() - 0.5) * 20, 7 + Math.random() * 15, (Math.random() - 0.5) * 20), s: new V3(0.22, 0.02, 0.13), c: FEST[i % 5], drag: 2.2, life: 4 + Math.random() * 1.5 }); },
      dust(p, n) { for (let i = 0; i < n; i++) { const s = 0.05 + Math.random() * 0.07; bit({ p: v3(p), v: new V3((Math.random() - 0.5) * 9, 2 + Math.random() * 6, (Math.random() - 0.5) * 9), s: new V3(s, s, s), c: i % 2 ? '#fff3d1' : '#ffc414', life: 0.7 }); } },
      smash(n, vel) {
        const w = blocks.get(n); if (!w) return;
        w.list.forEach(m => { m.visible = false; const p = m.getWorldPosition(new V3()), s = 0.27; bit({ p, v: v3(vel).multiplyScalar(0.35 + Math.random() * 0.45).add(new V3((Math.random() - 0.5) * 10, 3 + Math.random() * 7, (Math.random() - 0.5) * 10)), s: new V3(s, s, s), c: '#' + m.material.color.getHexString(), life: 9 }); });
      }
    };
    function moveBits(dt) {
      for (let i = bits.length - 1; i >= 0; i--) {
        const b = bits[i]; b.life -= dt; if (b.life <= 0) { bits.splice(i, 1); continue; }
        b.v.y -= T.G * dt * (b.drag ? 0.45 : 1); if (b.drag) b.v.multiplyScalar(Math.exp(-b.drag * dt));
        b.p.addScaledVector(b.v, dt);
        const low = b.s.y / 2 + 0.09; if (b.p.y < low) { b.p.y = low; b.v.y *= -0.35; b.v.x *= 0.7; b.v.z *= 0.7; b.w.multiplyScalar(0.6); }
        const w = b.w.length(); if (w > 0.05) b.q.premultiply(tmpQ.setFromAxisAngle(b.w.clone().divideScalar(w), w * dt));
      }
      bits.forEach((b, i) => { const k = Math.min(1, b.life * 3); bitM.setMatrixAt(i, tmpM.compose(b.p, b.q, new V3(b.s.x * k, b.s.y * k, b.s.z * k))); bitM.setColorAt(i, tmpC.set(b.c)); });
      bitM.count = bits.length; bitM.instanceMatrix.needsUpdate = true; if (bitM.instanceColor) bitM.instanceColor.needsUpdate = true;
    }

    /* ---------- cars on show ---------- */
    const garage = {}, live = [];
    function setCars(ids) {   // one mesh per run, in order
      carG.clear(); live.length = 0;
      for (const id of ids) { const m = garage[id] || (garage[id] = makeCar(id)); m.matrixAutoUpdate = false; carG.add(m); live.push(m); }
    }
    function placeCar(m, r, dt, slot = 0) {
      const p = v3(r.p); if (slot) p.addScaledVector(v3(r.t), -slot);
      m.matrix.makeBasis(v3(r.t), v3(r.u), v3(r.r)).setPosition(p.x, p.y, p.z);
      if (r.mode === 'tumble' || (r.mode === 'done' && r.fail)) m.matrix.multiply(tmpM.makeTranslation(0, -0.28, 0));
      const roll = r.speed * dt; for (const w of m.userData.wheels) w.p.rotation.z -= roll / w.r;
    }

    /* ---------- camera ---------- */
    const cam = { target: new V3(0, 5, 0), dist: 48, az: window.innerWidth < 620 ? 1.2 : 0.62, el: 0.5, to: { target: new V3(0, 5, 0), dist: 48 }, pos: new V3(), look: new V3(), up: new V3(0, 1, 0), yaw: 0, wide: 0, lens: 0, spot: null, mode: 'orbit', snap: true };
    let inset = { l: 0, r: 0, t: 0, b: 0 }, insetTo = inset, W = 1, Hh = 1;
    function resize(ins) {
      if (ins) { insetTo = ins; if (cam.fresh !== false) { inset = Object.assign({}, ins); cam.fresh = false; } }
      W = Math.max(1, canvas.clientWidth); Hh = Math.max(1, canvas.clientHeight); renderer.setSize(W, Hh, false);
      camera.aspect = W / Hh; camera.fov = (W < Hh ? 58 : 46) + cam.lens; aim();
    }
    // Centre the picture in the part of the screen that the panels leave free
    function aim() { camera.setViewOffset(W, Hh, (inset.r - inset.l) / 2, (inset.b - inset.t) / 2, W, Hh); camera.updateProjectionMatrix(); }
    function fit() {
      if (!L) return;
      const b = L.box, c = new V3((b.min[0] + b.max[0]) / 2, b.max[1] * 0.45, (b.min[2] + b.max[2]) / 2);
      const inset = insetTo, ty = Math.tan((W < Hh ? 58 : 46) * PI / 360), tx = ty * (W - inset.l - inset.r - 36) / Hh, tyy = ty * (Hh - inset.t - inset.b - 24) / Hh;
      const ce = Math.cos(cam.el), se = Math.sin(cam.el), sa = Math.sin(cam.az), ca = Math.cos(cam.az);
      const back = new V3(ce * sa, se, ce * ca), right = new V3(ca, 0, -sa), up = new V3(-se * sa, ce, -se * ca), d = new V3();
      let dist = 14;
      const need = (x, y, z) => { d.set(x, y, z).sub(c); dist = Math.max(dist, d.dot(back) + Math.abs(d.dot(right)) / tx, d.dot(back) + Math.abs(d.dot(up)) / tyy); };
      for (let i = 0; i < L.S.length; i += 6) { const p = L.S[i].p; need(p[0], p[1] + 0.6, p[2]); need(p[0], 0, p[2]); }
      need(L.end.p[0], L.end.p[1] + 2.8, L.end.p[2]);
      cam.to.target.copy(c); cam.to.dist = Math.min(150, dist);
    }
    function focus(i) { const q = L.S[Math.round((L.pieces[i].i0 + L.pieces[i].i1) / 2)]; cam.to.target.set(q.p[0], q.p[1] * 0.8, q.p[2]); cam.to.dist = Math.min(cam.to.dist, 34); }
    function shift(dx, dz) { for (const t of [cam.target, cam.to.target]) { t.x += dx; t.z += dz; } }
    function setMode(m) { cam.mode = m; cam.spot = null; cam.snap = true; }

    function moveCamera(dt, run) {
      const m = run ? cam.mode : 'orbit';
      let slide = 0; for (const k in inset) { const d = insetTo[k] - inset[k]; slide += Math.abs(d); inset[k] = Math.abs(d) < 0.5 ? insetTo[k] : inset[k] + d * ease(7, dt); }
      if (slide > 0) aim();
      if (m === 'orbit') {
        const k = ease(7, dt); cam.target.lerp(cam.to.target, k); cam.dist = lerp(cam.dist, cam.to.dist, k);
        const c = Math.cos(cam.el); cam.pos.set(cam.target.x + cam.dist * c * Math.sin(cam.az), cam.target.y + cam.dist * Math.sin(cam.el), cam.target.z + cam.dist * c * Math.cos(cam.az));
        cam.pos.y = Math.max(0.6, cam.pos.y); cam.look.copy(cam.target); cam.up.set(0, 1, 0); cam.snap = true;
      } else {
        const p = v3(run.p), sp = Math.hypot(run.vel[0], run.vel[2]);
        const want = run.mode === 'track' ? run.yaw : (sp > 2 ? Math.atan2(run.vel[2], run.vel[0]) : cam.yaw);
        let d = want - cam.yaw; d -= Math.round(d / (2 * PI)) * 2 * PI; if (cam.snap) cam.yaw = want; else cam.yaw += d * ease(run.mode === 'tumble' ? 1.2 : 5, dt);
        const f = new V3(Math.cos(cam.yaw), 0, Math.sin(cam.yaw)), k = cam.snap ? 1 : 0;
        if (m === 'board') {
          cam.pos.copy(p).addScaledVector(v3(run.u), 1.05).addScaledVector(v3(run.t), -1.5); cam.look.copy(p).addScaledVector(v3(run.t), 3.5).addScaledVector(v3(run.u), 0.35);
          cam.up.lerp(v3(run.u), k || ease(16, dt)).normalize();
        } else if (m === 'side') {
          const far = cam.spot ? cam.spot.distanceTo(p) : 1e9;
          if (!cam.spot || far > 17 && !(run.mode === 'tumble' || run.finished)) {
            const S = L.S, q = S[Math.min(S.length - 1, run.i + 45)], s = Math.random() < 0.5 ? 1 : -1;
            const n = new V3(-Math.sin(q.yaw), 0, Math.cos(q.yaw));
            cam.spot = v3(q.p).addScaledVector(n, s * 6.5); cam.spot.y = Math.max(0.9, q.p[1] + 1.3);
            cam.spot.x = T.clamp(cam.spot.x, -T.ROOM.x + 3, T.ROOM.x - 3); cam.spot.z = T.clamp(cam.spot.z, -T.ROOM.z + 3, T.ROOM.z - 3); cam.look.copy(p);
          }
          cam.pos.copy(cam.spot); cam.look.lerp(p, k || ease(14, dt)); cam.up.set(0, 1, 0);
        } else {
          // Swing out to the side for loops and rolls, or the track hides the car
          const o = L.pieces[L.S[Math.min(L.S.length - 1, run.i + 22)].piece].o, now = L.pieces[run.piece].o, big = [now, o].find(q => q.k === 'loop' || q.k === 'cork');
          cam.wide = lerp(cam.wide, big && run.mode !== 'roll' ? -big.dir * (big.k === 'loop' ? 3.5 + big.r * 1.3 : 4) : 0, k || ease(4.5, dt));
          const goal = p.clone().addScaledVector(f, -6.6 - Math.abs(cam.wide) * 0.25).addScaledVector(new V3(-f.z, 0, f.x), cam.wide); goal.y += 2.9; goal.y = Math.max(0.8, goal.y);
          if (k) cam.pos.copy(goal); else { const e = ease(9, dt); cam.pos.x = lerp(cam.pos.x, goal.x, e); cam.pos.z = lerp(cam.pos.z, goal.z, e); cam.pos.y = lerp(cam.pos.y, goal.y, ease(5, dt)); }
          const l = p.clone().addScaledVector(f, 1.6); l.y += 0.5; cam.look.lerp(l, k || ease(15, dt)); cam.up.set(0, 1, 0);
        }
        cam.snap = false;
      }
      const lens = m === 'orbit' || m === 'side' ? 0 : (m === 'board' ? 18 : 4) + (run ? Math.min(12, run.speed * 0.3) : 0);
      if (Math.abs(lens - cam.lens) > 0.05) { cam.lens = lerp(cam.lens, lens, m === 'orbit' ? 1 : ease(5, dt)); camera.fov = (W < Hh ? 58 : 46) + cam.lens; camera.updateProjectionMatrix(); }
      camera.position.copy(cam.pos); camera.up.copy(cam.up); camera.lookAt(cam.look);
    }

    /* ---------- fingers and mouse ---------- */
    const pts = new Map(); let moved = 0, wasTwo = false, onTap = () => {}, pinch = 0;
    const pan = (dx, dy) => { const k = cam.dist * 0.0016, c = Math.cos(cam.az), s = Math.sin(cam.az), t = cam.to.target; t.x += (-dx * c - dy * s) * k; t.z += (dx * s - dy * c) * k; t.x = T.clamp(t.x, -70, 70); t.z = T.clamp(t.z, -50, 50); cam.target.copy(t); };
    const zoom = f => { cam.to.dist = T.clamp(cam.to.dist * f, 6, 150); };
    canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); if (!pts.size) { moved = 0; wasTwo = false; } pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size > 1) wasTwo = true; pinch = 0; });
    canvas.addEventListener('pointermove', e => {
      const was = pts.get(e.pointerId); if (!was) return;
      const dx = e.clientX - was[0], dy = e.clientY - was[1]; moved += Math.abs(dx) + Math.abs(dy); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 1) {
        if (moved < 6) return;
        if (e.buttons & 6 || e.shiftKey) pan(dx, dy); else { cam.az -= dx * 0.006; cam.el = T.clamp(cam.el + dy * 0.005, 0.04, 1.5); }
      } else {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; pan(dx / 2, dy / 2);
      }
    });
    const lift = e => { if (!pts.delete(e.pointerId)) return; pinch = 0; if (e.type === 'pointerup' && !pts.size && moved < 8 && !wasTwo) onTap(pick(e.clientX, e.clientY)); };
    canvas.addEventListener('pointerup', lift); canvas.addEventListener('pointercancel', lift);
    canvas.addEventListener('wheel', e => { e.preventDefault(); zoom(Math.exp(T.clamp(e.deltaY, -120, 120) * 0.0016)); }, { passive: false });
    canvas.addEventListener('contextmenu', e => e.preventDefault());

    const ray = new THREE.Raycaster();
    function pick(x, y) {   // tries a few points round the finger so thin track is easy to hit
      const r = canvas.getBoundingClientRect(); if (!body) return null;
      for (const [ox, oy] of [[0, 0], [0, -9], [0, 9], [-9, 0], [9, 0], [-14, -14], [14, 14], [14, -14], [-14, 14]]) {
        ray.setFromCamera(new THREE.Vector2(((x + ox - r.left) / r.width) * 2 - 1, -((y + oy - r.top) / r.height) * 2 + 1), camera);
        const h = ray.intersectObject(body, false)[0]; if (h) return triPiece[h.faceIndex];
      }
      return null;
    }

    let clock = 0;
    function frame(dt, runs, lead, slow) {
      clock += dt;
      runs.forEach((r, i) => { if (live[i]) placeCar(live[i], r, dt * slow, r.slot || 0); });
      moveBits(dt * slow);
      for (const w of wheelsSpin) w.m.rotation.y += w.dir * dt * slow * 22;
      markG.visible = !lead; markG.position.y = (markG.userData.y || 0) + Math.abs(Math.sin(clock * 3.2)) * 0.45; markG.rotation.y = clock;
      planG.visible = !lead;
      moveCamera(dt, lead);
      // The fox turns its head to follow the action
      const h = room.foxHead, goal = lead ? v3(lead.p) : cam.target.clone(), q0 = h.quaternion.clone(); h.lookAt(goal.x, Math.max(goal.y, 3), goal.z + 6); const q1 = h.quaternion.clone(); h.quaternion.copy(q0).slerp(q1, ease(5, dt));
      for (const [axis, sign, lim, things] of room.sides) { const inside = camera.position.getComponent(axis) * sign < lim; for (const g of things) g.visible = inside; }
      renderer.render(scene, camera);
    }

    // Little portraits for the garage
    function portraits() {
      const out = {}, r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(360, 220); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15;
      const c = new THREE.PerspectiveCamera(24, 360 / 220, 0.1, 50); c.position.set(2.7, 1.7, 3.3); c.lookAt(0, 0.33, 0);
      for (const id in T.CARS) {
        const s = new THREE.Scene(); s.add(new THREE.HemisphereLight('#ffffff', '#c7b299', 2.6)); const d = new THREE.DirectionalLight('#fff4dd', 3); d.position.set(3, 5, 4); s.add(d, makeCar(id));
        r.render(s, c); out[id] = r.domElement.toDataURL('image/png');
      }
      r.dispose(); r.forceContextLoss(); return out;
    }

    return { build, showPlan, setCars, frame, resize, fit, focus, shift, setMode, pick, fx, portraits, zoom, clearBits: () => { bits.length = 0; }, restoreBlocks: () => blocks.forEach(b => b.list.forEach(m => { m.visible = true; })), onTap: f => { onTap = f; }, get mode() { return cam.mode; }, cam, renderer };
  }

  window.Stage = { create: createStage, PAINTS };
})();
