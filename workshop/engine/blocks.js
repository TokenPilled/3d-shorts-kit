// Picture building blocks: the picture vocabulary of the workshop (see workshop/SCRIPT.md).
// Every block is a factory: block(o) -> { g: THREE.Group, set(...) }.
// set() depends only on the numbers passed in, never on a clock or randomness.
// Try a block in isolation with an object module and workshop/accept.js.
import { THREE, canvasTex, rrect, mat, glow, box, blob, contact, lightCone, hash, clamp, lerp, ease, easeOut, back, win, pulse, V } from './core.js';
import * as K from './core.js';
import { drawText, textCells, hudPlane, showHud } from './font.js';

export const PAL = {
  gold: '#ffcf4a', yellow: '#ffd447', red: '#ff3a4f', green: '#3dff8a', blue: '#4a8cff', purple: '#9a5cff', pink: '#ff4fd8',
  white: '#f2f4ff', gray: '#8b93b8', dark: '#0c1030', panel: 'rgba(10,12,34,0.94)',
  rarity: ['#4b69ff', '#8847ff', '#d32ce6', '#eb4b4b', '#e4ae39'],          // blue, purple, pink, red, gold (rarity)
};

// ---------- Helpers ----------
// state(t, [[t, value], ...]): a value over time, smooth between the keys. For "same shot, different state".
export function state(t, keys, f = ease) {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) if (t <= keys[i][0]) {
    const [a, va] = keys[i - 1], [b, vb] = keys[i]; return lerp(va, vb, f((t - a) / (b - a)));
  }
  return keys[keys.length - 1][1];
}
// damped swing-out from t0 (signs, scales, pendulums)
export const swing = (t, t0, A = 0.35, w = 9, d = 3.2) => t < t0 ? 0 : A * Math.exp(-d * (t - t0)) * Math.sin(w * (t - t0));
export const rail = (w, h, d, c, x, y, z, p) => box(w, h, d, glow(c), x, y, z, p);
// count a number up from text: "$30,000" at u=0.5 -> "$15,000"
export function tally(text, u) {
  const m = text.match(/[\d,.]+/); if (!m) return text;
  const n = Number(m[0].replace(/,/g, '')); if (!isFinite(n)) return text;
  const dec = (m[0].split('.')[1] || '').length;
  const v = n * easeOut(u);
  const s = v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  return text.replace(m[0], s);
}
// canvas surface that is only redrawn on change
export function panel(wPx, hPx, wM, o = {}) {
  const cv = document.createElement('canvas'); cv.width = wPx; cv.height = hPx;
  const ctx = cv.getContext('2d'); const tex = canvasTex(cv);
  if (o.smooth) tex.magFilter = THREE.LinearFilter;
  const hM = wM * hPx / wPx;
  const mm = o.light
    ? new THREE.MeshLambertMaterial({ map: tex, transparent: !!o.transparent, side: o.twosided ? THREE.DoubleSide : THREE.FrontSide })
    : new THREE.MeshBasicMaterial({ map: tex, transparent: !!o.transparent, toneMapped: false, side: o.twosided ? THREE.DoubleSide : THREE.FrontSide });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(wM, hM), mm);
  let key = null;
  return { mesh: m, cv, ctx, tex, w: wM, h: hM, draw(k, fn) { if (k === key) return; key = k; ctx.clearRect(0, 0, wPx, hPx); fn(ctx, wPx, hPx); tex.needsUpdate = true; } };
}
const center = (ctx, s, cx, y, cell, col, sh) => drawText(ctx, s, cx - textCells(s) * cell / 2, y, cell, col, sh);

// ---------- Hero object: base and ray wreath ----------
export function base(o = {}) {
  const g = new THREE.Group(), r = o.r || 0.7, f = o.color || PAL.blue;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.08, 0.28, 40), mat(o.body || '#141a3a')); foot.position.y = 0.14; g.add(foot);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 1.0, 0.03, 8, 64), glow(f)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.285; g.add(ring);
  const ring2 = new THREE.Mesh(new THREE.TorusGeometry(r * 1.08, 0.018, 8, 64), glow(f)); ring2.rotation.x = Math.PI / 2; ring2.position.y = 0.02; g.add(ring2);
  const sheen = blob(f, r * 3.2, 0.35); sheen.position.y = 0.6; g.add(sheen);
  contact(r * 3, r * 3, g);
  const B = { g, top: 0.3 };
  B.set = (t, k = 1) => { const p = 0.75 + 0.25 * Math.sin(t * 3); ring.material.color.set(f).multiplyScalar(lerp(0.3, 1.6, k) * p); sheen.material.opacity = 0.35 * k * p; };
  return B;
}
export function rays(o = {}) {
  const n = o.n || 16, cv = document.createElement('canvas'); cv.width = cv.height = 512; const c = cv.getContext('2d');
  const gr = c.createRadialGradient(256, 256, 10, 256, 256, 256); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = gr;
  for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, d = Math.PI / n * 0.55; c.beginPath(); c.moveTo(256, 256); c.arc(256, 256, 256, a - d, a + d); c.closePath(); c.fill(); }
  const tex = new THREE.CanvasTexture(cv);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(o.r * 2 || 12, o.r * 2 || 12), new THREE.MeshBasicMaterial({ map: tex, color: o.color || '#2f6bff', transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
  m.userData.noDepth = true;
  const B = { g: m, mesh: m };
  B.set = (t, k = 1) => { m.rotation.z = t * (o.tempo ?? 0.12); m.material.opacity = (o.strength ?? 0.28) * k; m.visible = k > 0.001; };
  return B;
}

// ---------- Light cone from above (makes figures readable on a stage) ----------
// Spot plus visible cone plus a bright patch on the floor. Without it, dark pants disappear into the dark floor.
export function lightcone(o = {}) {
  const g = new THREE.Group(), h = o.height || 4.5, r = o.r || 1.3, f = o.color || '#bcd0ff';
  const spot = new THREE.SpotLight(f, o.strength ?? 40, h * 2, Math.atan(r * 1.3 / h), 0.55, 1.6);
  spot.position.set(0, h, 0.4); spot.target.position.set(0, 0, 0); g.add(spot, spot.target);
  // visible cone only on request (o.cone): the reference shows cones in ≈10 % of the frames, at most 2 per frame
  const cone = lightCone(f, h, r, o.cone ?? 0); cone.position.y = h; cone.visible = (o.cone ?? 0) > 0; g.add(cone);
  const patch = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshBasicMaterial({ color: f, map: K.blobTex, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  patch.rotation.x = -Math.PI / 2; patch.position.y = 0.008; patch.userData.noDepth = true; g.add(patch);
  return { g, spot, set: (k = 1) => { spot.intensity = (o.strength ?? 40) * k; cone.material.opacity = (o.cone ?? 0) * k; cone.visible = cone.material.opacity > 0; patch.material.opacity = 0.22 * k; } };
}

// ---------- Slot machine (probability, a chain of conditions) ----------
// Every condition is a row with a running tile strip that stops on the target tile under the marker.
// o.rows: [{ name: 'KNIFE', quote: '1/400', tiles: [{ color, text }], target: 0 }], o.title, o.border
export function automat(o) {
  const g = new THREE.Group(), R = o.rows, nR = R.length;
  const height = 1.5 + nR * 0.62, wide = 2.4;
  box(wide, height, 0.6, o.body || '#1b1240', 0, height / 2, 0, g);
  box(wide + 0.12, 0.12, 0.7, o.border || '#2a1a5c', 0, height + 0.06, 0, g);
  box(wide + 0.16, 0.1, 0.72, '#120c2c', 0, 0.05, 0, g);
  contact(wide * 1.6, 1.6, g);
  // chaser lights around the front
  const bulbs = [], ux = wide / 2 - 0.08, uy0 = 0.18, uy1 = height - 0.08;
  for (let x = -ux; x <= ux + 1e-6; x += 0.16) { bulbs.push([x, uy1]); bulbs.push([x, uy0]); }
  for (let y = uy0 + 0.16; y < uy1 - 0.08; y += 0.16) { bulbs.push([-ux, y]); bulbs.push([ux, y]); }
  const bm = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), bulbs.length);
  const M4 = new THREE.Matrix4(); bulbs.forEach(([x, y], i) => { M4.makeTranslation(x, y, 0.32); bm.setMatrixAt(i, M4); bm.setColorAt(i, new THREE.Color(PAL.gold)); });
  g.add(bm);
  // head with title and total odds
  const head = panel(640, 220, wide - 0.3); head.mesh.position.set(0, height - 0.5, 0.305); g.add(head.mesh);
  const drawHead = (title, quote) => head.draw(title + quote, (c, w, h) => {
    rrect(c, 6, 6, w - 12, h - 12, 24); c.fillStyle = '#100a26'; c.fill(); c.lineWidth = 8; c.strokeStyle = o.borderGlow || '#ff4fd8'; c.stroke();
    center(c, title, w / 2, 34, 12, '#ffe6a8', 'rgba(0,0,0,0.6)');
    if (quote) { center(c, 'ODDS', w / 2, 132, 4, '#9fb0e8', null); center(c, quote, w / 2, 168, 5, PAL.yellow, null); }
  });
  // rows
  const V4 = 4, N = 24, Z = 20, TPX = 96, rows = [];
  R.forEach((r, i) => {
    const y = height - 1.15 - i * 0.62;
    const lab = panel(256, 128, 0.62); lab.mesh.position.set(-0.82, y, 0.305); g.add(lab.mesh);
    const cv = document.createElement('canvas'); cv.width = N * TPX; cv.height = TPX; const c = cv.getContext('2d');
    for (let j = 0; j < N; j++) {
      const k = j === Z ? r.tiles[r.target] : r.tiles[Math.floor(hash(j * 7.7 + i * 3.1) * r.tiles.length)];
      c.fillStyle = '#0d0b22'; c.fillRect(j * TPX, 0, TPX, TPX);
      rrect(c, j * TPX + 5, 6, TPX - 10, TPX - 12, 10); c.fillStyle = k.color; c.fill();
      c.fillStyle = 'rgba(0,0,0,0.28)'; c.fillRect(j * TPX + 5, TPX * 0.62, TPX - 10, TPX * 0.32);
      if (k.text) drawText(c, k.text, j * TPX + TPX / 2 - textCells(k.text) * 3 / 2, TPX * 0.66, 3, '#ffffff', null);
      if (k.draw) k.draw(c, j * TPX + 5, 6, TPX - 10, TPX * 0.55);
    }
    const tex = canvasTex(cv); tex.wrapS = THREE.RepeatWrapping; tex.repeat.x = V4 / N; tex.magFilter = THREE.LinearFilter;
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(1.36, 0.34), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
    strip.position.set(0.3, y, 0.335); g.add(strip);
    box(1.44, 0.42, 0.02, '#07061a', 0.3, y, 0.31, g);          // front side at 0.32, strip in front of it (no coplanar surfaces)
    const mark = rail(0.025, 0.46, 0.02, PAL.yellow, 0.3, y, 0.35, g);
    const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.08, 3), glow(PAL.yellow)); arrow.rotation.z = Math.PI; arrow.position.set(0.3, y + 0.27, 0.35); g.add(arrow);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.03), glow('#333a55')); lamp.position.set(1.08, y, 0.33); g.add(lamp);
    rows.push({ r, lab, tex, lamp, mark });
  });
  // lever
  const lever = new THREE.Group(); lever.position.set(wide / 2 + 0.08, height * 0.55, 0); g.add(lever);
  box(0.1, 0.24, 0.16, '#3a2b70', 0.02, 0, 0, lever);
  const rod = new THREE.Group(); lever.add(rod);
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 10), mat('#c9cede')); st.position.y = 0.35; rod.add(st);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), mat('#e53b4f', 0.25)); ball.position.y = 0.72; rod.add(ball);
  rod.position.x = 0.09;

  const B = { g, height, wide, rows };
  // set(t, starts, o): starts[i] = start time of row i (undefined = still shows ?), duration = run time per row
  B.set = (t, starts = [], so = {}) => {
    const D = so.duration || 1.5;
    const bright = new THREE.Color();
    for (let i = 0; i < bulbs.length; i++) { const lit = (i + Math.floor(t * 9)) % 3 === 0; bm.setColorAt(i, bright.set(PAL.gold).multiplyScalar(lit ? 2.2 : 0.35)); }
    bm.instanceColor.needsUpdate = true;
    drawHead(o.title || 'UNBOX', so.quote || '');
    rows.forEach((R2, i) => {
      const s = starts[i], u = s === undefined ? -1 : (t - s) / D;
      const pEnd = Z + 0.5;
      const p = u < 0 ? pEnd - 2 * N - 0.5 : pEnd - 2 * N * (1 - easeOut(u));
      R2.tex.offset.x = (p - V4 / 2) / N;
      const done = u >= 1;
      R2.lamp.material.color.set(done ? PAL.green : '#333a55').multiplyScalar(done ? 1 + pulse(t, s + D, 0.4) : 1);
      R2.lab.draw(R2.r.name + (done ? 1 : 0), (c, w, h) => {
        rrect(c, 4, 4, w - 8, h - 8, 12); c.fillStyle = done ? '#0e2a1c' : '#140f2e'; c.fill(); c.lineWidth = 5; c.strokeStyle = done ? PAL.green : '#4a3f8a'; c.stroke();
        center(c, R2.r.name, w / 2, 22, 5, done ? PAL.green : '#d9dcf5', null);
        center(c, R2.r.quote || '', w / 2, 76, 4, '#9fb0e8', null);
      });
    });
    const pull = starts[0] === undefined ? 0 : pulse(t, starts[0] - 0.1, 0.5);
    rod.rotation.x = pull * 1.1;
  };
  return B;
}

// ---------- Checklist (ticking off conditions) ----------
export function checklist(items, o = {}) {
  const T = panel(720, 120 + items.length * 92, o.width || 1.8);
  const g = new THREE.Group(); g.add(T.mesh);
  box(T.w + 0.08, T.h + 0.08, 0.05, '#0a0c22', 0, 0, -0.03, g);
  const B = { g, w: T.w, h: T.h };
  // set(n, kNew): the first n points are ticked, the last one appears with kNew (0..1)
  B.set = (n, kNew = 1) => {
    const kq = Math.round(clamp(kNew) * 6) / 6;
    T.draw(n + '|' + kq, (c, w, h) => {
      rrect(c, 6, 6, w - 12, h - 12, 20); c.fillStyle = PAL.panel; c.fill(); c.lineWidth = 6; c.strokeStyle = o.border || '#3c4aa0'; c.stroke();
      if (o.title) center(c, o.title, w / 2, 28, 5, '#9fb0e8', null);
      items.forEach((it, i) => {
        const y = (o.title ? 92 : 50) + i * 92, lit = i < n, k = i === n - 1 ? kq : 1;
        c.lineWidth = 6; c.strokeStyle = lit ? PAL.green : '#5a628f'; c.strokeRect(40, y, 52, 52);
        if (lit && k > 0) {
          c.strokeStyle = PAL.green; c.lineWidth = 11; c.lineCap = 'round'; c.beginPath();
          const p1 = [50, y + 26], p2 = [64, y + 42], p3 = [104, y - 6];
          c.moveTo(...p1);
          if (k < 0.4) c.lineTo(lerp(p1[0], p2[0], k / 0.4), lerp(p1[1], p2[1], k / 0.4));
          else { c.lineTo(...p2); const u = (k - 0.4) / 0.6; c.lineTo(lerp(p2[0], p3[0], u), lerp(p2[1], p3[1], u)); }
          c.stroke();
        }
        drawText(c, it, 128, y + 4, 6, lit ? '#ffffff' : '#7a82ad', null);
      });
    });
  };
  B.set(0, 0);
  return B;
}

// ---------- Price tag (value) ----------
// Yellow hang tag on a cord. The hanging point is g itself (to hang it on something: put g on the holder).
export function pricetag(o = {}) {
  const g = new THREE.Group(), L = o.cord ?? 0.45;
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, L, 6), mat('#d8d2c0')); cord.position.y = -L / 2; g.add(cord);
  const T = panel(512, 256, o.width || 0.9, { transparent: true, twosided: true }); T.mesh.position.y = -L - T.h / 2 + 0.03; g.add(T.mesh);
  const halo = blob(PAL.gold, 1.6, 0); halo.position.set(0, T.mesh.position.y, -0.05); g.add(halo);
  const B = { g };
  B.set = (t, t0, text, so = {}) => {
    if (t < t0) { g.visible = false; return; }
    g.visible = true;
    const k = back((t - t0) / 0.3); T.mesh.scale.setScalar(Math.max(0.001, k));
    g.rotation.z = swing(t, t0, so.momentum ?? 0.4, 8, 2.6);
    const zt = so.count === false ? text : tally(text, (t - t0) / (so.duration || 0.6));
    T.draw(zt + (so.color || ''), (c, w, h) => {
      c.fillStyle = so.color || PAL.yellow; c.beginPath(); c.moveTo(70, 8); c.lineTo(w - 10, 8); c.lineTo(w - 10, h - 8); c.lineTo(70, h - 8); c.lineTo(8, h / 2); c.closePath(); c.fill();
      c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 6; c.stroke();
      c.fillStyle = '#2a2010'; c.beginPath(); c.arc(56, h / 2, 14, 0, Math.PI * 2); c.fill();
      const cell = Math.min(12, Math.floor((w - 120) / Math.max(1, textCells(zt))));
      drawText(c, zt, 90 + (w - 110 - textCells(zt) * cell) / 2, h / 2 - 3.5 * cell, cell, '#1d1608', null);
    });
    halo.material.opacity = 0.5 * pulse(t, t0, 0.6);
  };
  return B;
}

// ---------- Offer card (price, decision) ----------
export function offer(o = {}) {
  const T = panel(640, 400, o.width || 1.5);
  const g = new THREE.Group(); g.add(T.mesh);
  const halo = blob(PAL.gold, 2.0, 0.12); halo.position.z = -0.1; g.add(halo);
  const crack = Array.from({ length: 9 }, (_, i) => [320 + (hash(i + 1) - 0.5) * 300, 60 + i * 38]);
  const B = { g };
  // set(kNum, pick, kCrack): pick 'yes' | 'no' | '' ; kCrack 0..1 tears the card
  B.set = (kNum = 1, pick = '', kCrack = 0) => {
    const amount = tally(o.amount || '$1,200,000', kNum), kr = Math.round(clamp(kCrack) * 8) / 8;
    T.draw(amount + pick + kr, (c, w, h) => {
      rrect(c, 8, 8, w - 16, h - 16, 26); c.fillStyle = '#16122e'; c.fill(); c.lineWidth = 12; c.strokeStyle = PAL.gold; c.stroke();
      center(c, o.head || 'OFFER', w / 2, 40, 6, PAL.gold, null);
      center(c, amount, w / 2, 112, Math.min(11, Math.floor(560 / textCells(amount))), '#ffffff', 'rgba(0,0,0,0.6)');
      center(c, o.question || 'ACCEPT?', w / 2, 220, 5, '#9fb0e8', null);
      const button = (x, txt, color, lit) => { rrect(c, x, 280, 200, 80, 14); c.fillStyle = lit ? color : 'rgba(255,255,255,0.08)'; c.fill(); c.lineWidth = 5; c.strokeStyle = color; c.stroke(); center(c, txt, x + 100, 300, 6, lit ? '#101010' : color, null); };
      button(90, 'YES', PAL.green, pick === 'yes'); button(350, 'NO', PAL.red, pick === 'no');
      if (kr > 0) {
        c.strokeStyle = '#e8f1ff'; c.lineWidth = 5; c.shadowColor = '#9fd0ff'; c.shadowBlur = 14; c.beginPath();
        const n = Math.max(2, Math.round(crack.length * kr)); c.moveTo(...crack[0]); for (let i = 1; i < n; i++) c.lineTo(...crack[i]); c.stroke(); c.shadowBlur = 0;
      }
    });
  };
  B.set(0);
  return B;
}

// ---------- Curve on a screen (price over time) ----------
// o.points: values 0..1 (height), o.color (otherwise green when rising, red when falling), o.label
export function curve(o) {
  const g = new THREE.Group(), bw = o.width || 2.4;
  const T = panel(960, 600, bw); T.mesh.position.z = 0.051; g.add(T.mesh);
  box(bw + 0.16, T.h + 0.16, 0.1, '#15172e', 0, 0, 0, g);
  rail(bw + 0.18, 0.02, 0.11, o.border || '#3c4aa0', 0, -T.h / 2 - 0.08, 0, g);
  const P = o.points, rises = P[P.length - 1] >= P[0], color = o.color || (rises ? PAL.green : PAL.red);
  const B = { g, w: bw, h: T.h };
  B.set = (k, label = '') => {
    const kq = Math.round(clamp(k) * 90) / 90;
    T.draw(kq + label, (c, w, h) => {
      c.fillStyle = '#070a18'; c.fillRect(0, 0, w, h);
      c.strokeStyle = 'rgba(80,100,180,0.25)'; c.lineWidth = 2;
      for (let x = 60; x < w; x += 90) { c.beginPath(); c.moveTo(x, 30); c.lineTo(x, h - 40); c.stroke(); }
      for (let y = 40; y < h - 30; y += 80) { c.beginPath(); c.moveTo(40, y); c.lineTo(w - 30, y); c.stroke(); }
      const X = i => 60 + i / (P.length - 1) * (w - 120), Y = v => h - 60 - v * (h - 140);
      const fl = kq * (P.length - 1), n = Math.floor(fl), fr = fl - n;
      const pts = []; for (let i = 0; i <= n && i < P.length; i++) pts.push([X(i), Y(P[i])]);
      if (n < P.length - 1) pts.push([X(n + fr), Y(lerp(P[n], P[n + 1], fr))]);
      if (pts.length > 1) {
        const grad = c.createLinearGradient(0, 0, 0, h); grad.addColorStop(0, color + '55'); grad.addColorStop(1, color + '00');
        c.fillStyle = grad; c.beginPath(); c.moveTo(pts[0][0], h - 40); pts.forEach(p => c.lineTo(...p)); c.lineTo(pts[pts.length - 1][0], h - 40); c.fill();
        c.strokeStyle = color; c.lineWidth = 9; c.lineJoin = 'round'; c.shadowColor = color; c.shadowBlur = 22;
        c.beginPath(); pts.forEach((p, i) => i ? c.lineTo(...p) : c.moveTo(...p)); c.stroke();
        const e = pts[pts.length - 1]; c.fillStyle = '#ffffff'; c.beginPath(); c.arc(e[0], e[1], 13, 0, 7); c.fill(); c.shadowBlur = 0;
        if (label) { const cell = 6, tw = textCells(label) * cell + 30, lx = clamp(e[0] - tw / 2, 10, w - tw - 10), ly = Math.max(10, e[1] - 90);
          rrect(c, lx, ly, tw, 66, 10); c.fillStyle = color; c.fill(); drawText(c, label, lx + 15, ly + 12, cell, '#08101a', null); }
      }
      if (o.title) drawText(c, o.title, 40, 16, 4, '#9fb0e8', null);
    });
  };
  B.set(0);
  return B;
}

// ---------- Scales (comparison) ----------
// B.left / B.right: groups on the pans (y = 0 is the pan surface). set(tilt): +1 = left is heavier.
export function scale(o = {}) {
  const g = new THREE.Group(), gold = mat(o.color || '#c9952f', 0.08), arm = o.arm || 1.0, up = o.height || 2.1, sr = o.shell || 0.45;
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 0.18, 32), gold); foot.position.y = 0.09; g.add(foot);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, up, 16), gold); pillar.position.y = up / 2 + 0.1; g.add(pillar);
  const kn = new THREE.Mesh(new THREE.SphereGeometry(0.12, 20, 14), gold); kn.position.y = up + 0.1; g.add(kn);
  const bar = new THREE.Group(); bar.position.y = up + 0.1; g.add(bar);
  box(arm * 2 + 0.1, 0.07, 0.1, gold, 0, 0, 0, bar);
  const pointer = box(0.04, 0.5, 0.04, gold, 0, -0.3, 0.07, bar);
  contact(arm * 2.4, 1.2, g);
  const shell = () => {
    const s = new THREE.Group(); g.add(s);
    const plate = new THREE.Mesh(new THREE.CylinderGeometry(sr, sr * 0.78, 0.08, 32), gold); s.add(plate);
    const L = 0.85, threads = [];
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * Math.PI * 2 + 0.5, x = Math.cos(a) * sr * 0.92, z = Math.sin(a) * sr * 0.92;
      const len = Math.hypot(x, L, z); const f = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, len, 5), mat('#e8dcc0'));
      f.position.set(x / 2, L / 2, z / 2); f.quaternion.setFromUnitVectors(V(0, 1, 0), V(-x, L, -z).normalize()); s.add(f);
    }
    const onTop = new THREE.Group(); onTop.position.y = 0.04; s.add(onTop);
    return { s, onTop, L };
  };
  const SL = shell(), SR = shell();
  const B = { g, left: SL.onTop, right: SR.onTop };
  B.set = (tilt = 0) => {
    const a = clamp(tilt, -1, 1) * 0.3; bar.rotation.z = a;
    for (const [S, sx] of [[SL, -1], [SR, 1]]) S.s.position.set(sx * arm * Math.cos(a), up + 0.1 + sx * arm * Math.sin(a) - S.L, 0);
  };
  B.set(0);
  return B;
}

// ---------- Tear-off calendar (date) ----------
export function calendar(o = {}) {
  const g = new THREE.Group(), bw = o.width || 1.5, color = o.color || '#7a3fe0';
  const cache = {};
  const side = (m, d) => cache[m + d] ||= (() => {
    const cv = document.createElement('canvas'); cv.width = 400; cv.height = 480; const c = cv.getContext('2d');
    c.fillStyle = '#f3f0ea'; c.fillRect(0, 0, 400, 480);
    c.fillStyle = color; c.fillRect(0, 0, 400, 120);
    center(c, m, 200, 32, 8, '#ffffff', null);
    center(c, String(d), 200, 190, 26, '#1a1626', null);
    c.fillStyle = 'rgba(0,0,0,0.08)'; c.fillRect(0, 470, 400, 10);
    return canvasTex(cv);
  })();
  const ph = bw * 1.2;
  box(bw + 0.1, ph + 0.15, 0.06, '#2a2440', 0, ph / 2, -0.04, g);
  const bottom = new THREE.Mesh(new THREE.PlaneGeometry(bw, ph), new THREE.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: 0.25 }));
  bottom.position.set(0, ph / 2, 0); g.add(bottom);
  const flap = new THREE.Group(); flap.position.set(0, ph, 0.012); g.add(flap);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(bw, ph), new THREE.MeshLambertMaterial({ emissive: '#ffffff', emissiveIntensity: 0.25, side: THREE.DoubleSide }));
  top.position.y = -ph / 2; flap.add(top);
  for (const x of [-bw * 0.3, bw * 0.3]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 8, 16), mat('#b8bccc')); r.position.set(x, ph + 0.02, 0.03); g.add(r); }
  const put = (m, tex) => { if (m.material.map !== tex) { m.material.map = tex; m.material.emissiveMap = tex; m.material.needsUpdate = true; } };
  const B = { g, height: ph };
  // set(old, added, k): old/added = ['FEB', 11]; k 0..1 flips the old sheet up and away
  B.set = (old, added = old, k = 0) => {
    put(bottom, side(...added)); put(top, side(...old));
    flap.visible = k < 0.999; flap.rotation.x = -ease(k) * Math.PI * 0.92; flap.position.z = 0.012 + Math.sin(ease(k) * Math.PI) * 0.05;
  };
  B.set(o.start || ['JAN', 1]);
  return B;
}

// ---------- Wall clock (time passes) ----------
export function clock(o = {}) {
  const g = new THREE.Group(), r = o.r || 0.8;
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const c = cv.getContext('2d');
  c.fillStyle = '#f5f2ea'; c.beginPath(); c.arc(256, 256, 256, 0, 7); c.fill();
  c.fillStyle = '#1b1828';
  for (let i = 0; i < 60; i++) { const a = i / 60 * Math.PI * 2, gr = i % 5 === 0; c.save(); c.translate(256, 256); c.rotate(a); c.fillRect(-(gr ? 7 : 3), -236, gr ? 14 : 6, gr ? 42 : 18); c.restore(); }
  const leaf = new THREE.Mesh(new THREE.CircleGeometry(r, 64), new THREE.MeshLambertMaterial({ map: canvasTex(cv), emissive: '#ffffff', emissiveIntensity: 0.2 }));
  leaf.material.emissiveMap = leaf.material.map; g.add(leaf);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r + 0.04, 0.07, 12, 64), mat(o.rim || '#3b3552')); g.add(rim);
  const pointer = (len, br, col, z) => { const p = new THREE.Group(); p.position.z = z; g.add(p); box(br, len, 0.025, col, 0, len / 2 - 0.06, 0, p); return p; };
  const hz = pointer(r * 0.55, 0.07, '#1b1828', 0.03), mz = pointer(r * 0.82, 0.045, '#1b1828', 0.06), sz = pointer(r * 0.85, 0.018, PAL.red, 0.09);
  const mean = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 16), mat(PAL.red)); mean.rotation.x = Math.PI / 2; mean.position.z = 0.08; g.add(mean);
  const B = { g };
  // set(hours): 0..24, decimals = minutes. Fast-forward: let hours count up over time.
  B.set = (h, sec = 0) => { hz.rotation.z = -(h % 12) / 12 * Math.PI * 2; mz.rotation.z = -(h % 1) * Math.PI * 2; sz.rotation.z = -(sec % 60) / 60 * Math.PI * 2; };
  B.set(10.1);
  return B;
}

// ---------- Shelf (many, thousands) ----------
// o.geo: geometry of one item (default: crate), o.colors: list, o.rows, o.columns
export function shelf(o = {}) {
  const g = new THREE.Group(), num = o.rows || 4, ns = o.columns || 6, fx = o.slot?.[0] || 0.62, fy = o.slot?.[1] || 0.55, deep = o.depth || 0.45;
  const bw = ns * fx, bh = num * fy, neon = o.neon || PAL.purple;
  for (let r = 0; r <= num; r++) { box(bw + 0.08, 0.04, deep, '#1a1838', 0, r * fy, 0, g); rail(bw + 0.08, 0.015, 0.015, neon, 0, r * fy + 0.012, deep / 2 + 0.01, g); }
  for (const s of [-1, 1]) box(0.05, bh + 0.04, deep, '#1a1838', s * (bw / 2 + 0.04), bh / 2, 0, g);
  box(bw + 0.1, bh + 0.04, 0.03, '#0d0c22', 0, bh / 2, -deep / 2, g);
  const geo = o.geo || new THREE.BoxGeometry(fx * 0.72, fy * 0.6, deep * 0.6);
  const n = num * ns, im = new THREE.InstancedMesh(geo, o.mat || new THREE.MeshLambertMaterial({ emissive: '#222244' }), n);
  const pos = [], cols = o.colors || PAL.rarity;
  for (let r = 0; r < num; r++) for (let s = 0; s < ns; s++) pos.push(V((s - (ns - 1) / 2) * fx, (num - 1 - r) * fy + 0.02 + fy * 0.3, 0));
  pos.forEach((p, i) => im.setColorAt(i, new THREE.Color(cols[Math.floor(hash(i * 1.37 + 2) * cols.length)])));
  g.add(im);
  const border = new THREE.Group(); g.add(border);
  const rw = fx * 0.9, rh = fy * 0.8;
  for (const [w, h, x, y] of [[rw, 0.03, 0, rh / 2], [rw, 0.03, 0, -rh / 2], [0.03, rh, -rw / 2, 0], [0.03, rh, rw / 2, 0]]) rail(w, h, 0.02, PAL.gold, x, y, deep / 2 + 0.02, border);
  const sheen = blob(PAL.gold, 1.3, 0); sheen.position.z = deep / 2; border.add(sheen);
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(1, 1, 1);
  const B = { g, width: bw, height: bh, n, pos };
  // set(t, share, highlight, kH): share 0..1 of the slots filled (in reading order), highlight = index with a gold frame
  B.set = (t, share = 1, highlight = -1, kH = 0) => {
    for (let i = 0; i < n; i++) {
      const k = i < share * n ? back(clamp((share * n - i) / 1.5)) : 0;
      S.setScalar(Math.max(0.0001, k)); M4.compose(pos[i], Q, S); im.setMatrixAt(i, M4);
    }
    im.instanceMatrix.needsUpdate = true;
    border.visible = highlight >= 0 && kH > 0;
    if (border.visible) { border.position.copy(pos[highlight]); border.scale.setScalar(back(kH)); sheen.material.opacity = 0.5 * (0.7 + 0.3 * Math.sin(t * 5)); }
  };
  B.set(0, 1);
  return B;
}

// ---------- Padlock (scarcity, locked) ----------
export function lock(o = {}) {
  const g = new THREE.Group(), gold = mat(o.color || '#d4a020', 0.12);
  const body = box(0.9, 0.78, 0.34, gold, 0, 0.39, 0, g);
  box(0.94, 0.06, 0.38, mat('#b8861a', 0.1), 0, 0.74, 0, g);
  const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.02, 20), mat('#1a1208')); hole.rotation.x = Math.PI / 2; hole.position.set(0, 0.46, 0.18); g.add(hole);
  box(0.06, 0.16, 0.02, '#1a1208', 0, 0.34, 0.18, g);
  // shackle: turns around the left leg
  const pivot = new THREE.Group(); pivot.position.set(-0.27, 0.74, 0); g.add(pivot);
  const hanger = new THREE.Group(); hanger.position.x = 0.27; pivot.add(hanger);
  const steel = mat('#b9c0d4', 0.05);
  const sheet = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.055, 12, 28, Math.PI), steel); sheet.position.y = 0.3; hanger.add(sheet);
  for (const x of [-0.27, 0.27]) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.36, 12), steel); b.position.set(x, 0.12, 0); hanger.add(b); }
  contact(1.4, 0.8, g);
  const B = { g };
  B.set = (open = 0) => { const k = clamp(open); pivot.position.y = 0.74 + ease(clamp(k * 2)) * 0.2; pivot.rotation.y = ease(clamp(k * 2 - 1)) * -1.6; };
  B.set(0);
  return B;
}

// ---------- Note with a calculation ----------
// Lies in its own xy plane (a sheet); turn g to lay it on a table. The pen always touches the sheet.
export function note(lines, o = {}) {
  const g = new THREE.Group(), bw = o.width || 1.3;
  const T = panel(600, 760, bw, { smooth: true, light: true }); T.mesh.position.z = 0.002; g.add(T.mesh);
  T.mesh.material.emissive = new THREE.Color('#ffffff'); T.mesh.material.emissiveIntensity = 0.18; T.mesh.material.emissiveMap = T.tex;
  const typeface = `${o.size || 60}px "Segoe Print", "Comic Sans MS", cursive`;
  const total = lines.join('').length;
  // pen
  const pen = new THREE.Group(); g.add(pen);
  const long = 0.9;
  const wood = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, long, 6), mat('#f2c230', 0.05)); wood.position.y = long / 2 + 0.07; pen.add(wood);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.08, 6), mat('#e8c9a0')); tip.rotation.x = Math.PI; tip.position.y = 0.04; pen.add(tip);
  const mine = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.03, 6), mat('#222')); mine.rotation.x = Math.PI; mine.position.y = 0.012; pen.add(mine);
  const eraser = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.08, 6), mat('#ff8fa8')); eraser.position.y = long + 0.11; pen.add(eraser);
  pen.rotation.set(0.55, 0, -0.5);   // slanted as if held in a hand
  const B = { g, w: bw, h: T.h };
  B.set = (k = 1, t = 0) => {
    const nz = Math.round(clamp(k) * total);
    let tipPx = [80, 120];
    T.draw(nz, (c, w, h) => {
      c.fillStyle = '#fbf8ef'; c.fillRect(0, 0, w, h);
      c.strokeStyle = '#b9cdea'; c.lineWidth = 2; for (let y = 120; y < h; y += 90) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
      c.strokeStyle = '#ef9a9a'; c.beginPath(); c.moveTo(60, 0); c.lineTo(60, h); c.stroke();
      c.font = typeface; c.fillStyle = '#26324d'; c.textBaseline = 'alphabetic';
      let rest = nz;
      lines.forEach((z, i) => {
        const y = 110 + i * 90, result = o.result === i;
        if (result) { c.strokeStyle = '#26324d'; c.lineWidth = 4; c.beginPath(); c.moveTo(80, y - 72); c.lineTo(w - 60, y - 72); c.stroke(); }
        const s = z.slice(0, Math.max(0, rest)); rest -= z.length;
        c.fillStyle = result ? (o.resultColor || '#c2185b') : '#26324d';
        c.fillText(s, 80, y);
        if (s.length && s.length <= z.length) tipPx = [80 + c.measureText(s).width, y - 8];
      });
    });
    // remember the tip position from drawing (draw only runs on change, so compute it again here)
    if (B._px === undefined || B._nz !== nz) {
      const c = T.ctx; c.font = typeface; let rest = nz, px = [80, 120];
      lines.forEach((z, i) => { const s = z.slice(0, Math.max(0, rest)); rest -= z.length; if (s.length) px = [80 + c.measureText(s).width, 110 + i * 90 - 8]; });
      B._px = px; B._nz = nz;
    }
    const [px, py] = B._px, writes = k > 0 && k < 1;
    pen.position.set((px / 600 - 0.5) * bw + (writes ? Math.sin(t * 40) * 0.008 : 0), (0.5 - py / 760) * T.h + (writes ? Math.sin(t * 31) * 0.01 : 0), 0.002);
  };
  B.set(0);
  return B;
}

// ---------- Cut into the inside (mechanism) ----------
// slice(hull): the hull is cut away from the front (direction +z of the hull) to the middle. Do NOT pass the inner parts.
export function slice(hull, o = {}) {
  K.renderer.localClippingEnabled = true;
  const plane = new THREE.Plane(V(0, 0, -1), 0);
  hull.traverse(m => { if (m.isMesh) { m.material = m.material.clone(); m.material.clippingPlanes = [plane]; m.material.side = THREE.DoubleSide; } });
  const depth = o.depth || 1, wp = new THREE.Vector3(), q = new THREE.Quaternion(), n = new THREE.Vector3();
  const B = { g: hull };
  // set(k): 0 = whole, 1 = front half gone. Must be called every frame after positioning (the plane is in world coordinates).
  B.set = (k = 0) => {
    hull.updateWorldMatrix(true, false); hull.getWorldPosition(wp); hull.getWorldQuaternion(q);
    n.set(0, 0, -1).applyQuaternion(q);
    const front = depth * (1 - ease(k)) + 0.0001 + (k <= 0 ? 10 : 0);
    plane.normal.copy(n); plane.constant = -n.dot(wp) + front;
  };
  B.set(0);
  return B;
}

// ---------- Decay (spectacle: collapse, explosion) ----------
// A body made of cubes that flies apart from ts = 0 and stays lying on the floor (y = 0 local).
export function decay(o = {}) {
  const g = new THREE.Group(), s = o.cube || 0.18, [W2, H2, D2] = o.dims || [1.6, 2.2, 1.2];
  const nx = Math.round(W2 / s), ny = Math.round(H2 / s), nz = Math.round(D2 / s), cols = o.colors || ['#c9c2b0', '#b3ab98', '#d8d1bf'];
  const p0 = [], v = [], ax = [];
  for (let x = 0; x < nx; x++) for (let y = 0; y < ny; y++) for (let z = 0; z < nz; z++) {
    if (!(x === 0 || y === 0 || z === 0 || x === nx - 1 || y === ny - 1 || z === nz - 1)) continue;   // only the hull
    const p = V((x - (nx - 1) / 2) * s, (y + 0.5) * s, (z - (nz - 1) / 2) * s); p0.push(p);
    const i = p0.length;
    const dir = V(p.x, 0.3 + hash(i * 2.1) * 0.8, p.z).normalize();
    v.push(dir.multiplyScalar((o.force || 3.2) * (0.5 + hash(i * 1.7)) * (0.6 + p.y / H2)));
    ax.push(V(hash(i * 3.3) - 0.5, hash(i * 4.4) - 0.5, hash(i * 5.5) - 0.5).normalize());
  }
  const n = p0.length, geo = new THREE.BoxGeometry(s * 0.96, s * 0.96, s * 0.96);
  const im = new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial(), n); g.add(im);
  p0.forEach((p, i) => im.setColorAt(i, new THREE.Color(cols[Math.floor(hash(i * 0.91) * cols.length)])));
  const dust = []; for (let i = 0; i < 10; i++) { const b = blob(o.dust || '#b8b0a0', 1, 0); b.material.blending = THREE.NormalBlending; g.add(b); dust.push(b); }
  contact(W2 * 1.8, D2 * 1.8, g);
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = V(1, 1, 1), P = V(0, 0, 0), G9 = 9.8;
  const B = { g, n };
  B.set = (ts) => {
    for (let i = 0; i < n; i++) {
      if (ts <= 0) { Q.identity(); M4.compose(p0[i], Q, S); im.setMatrixAt(i, M4); continue; }
      const vy = v[i].y, y0 = p0[i].y - s / 2;
      const tl = (vy + Math.sqrt(vy * vy + 2 * G9 * y0)) / G9;      // landing time
      const tt = Math.min(ts, tl);
      P.set(p0[i].x + v[i].x * tt, p0[i].y + vy * tt - 0.5 * G9 * tt * tt, p0[i].z + v[i].z * tt);
      if (ts > tl) { const to = ts - tl; P.y = s / 2 + Math.abs(Math.sin(to * 9)) * Math.exp(-to * 6) * 0.25 * Math.abs(vy); }
      Q.setFromAxisAngle(ax[i], tt * 7 * (0.5 + hash(i)));
      M4.compose(P, Q, S); im.setMatrixAt(i, M4);
    }
    im.instanceMatrix.needsUpdate = true;
    dust.forEach((b, i) => {
      const u = clamp(ts / 2.2), a = i / dust.length * Math.PI * 2;
      b.visible = ts > 0; b.position.set(Math.cos(a) * (0.4 + u * 2.2), 0.3 + u * (0.6 + hash(i) * 1.2), Math.sin(a) * (0.4 + u * 1.5));
      b.scale.setScalar(0.8 + u * 3.5); b.material.opacity = 0.55 * Math.sin(Math.PI * clamp(ts / 3));
    });
  };
  B.set(0);
  return B;
}

// ---------- Value in the picture (what-if: stopwatch, x10, 30 cm) ----------
export function value(o = {}) {
  const cv = document.createElement('canvas'); cv.width = 420; cv.height = 300; const c = cv.getContext('2d');
  const m = hudPlane(cv); m.material.map.magFilter = THREE.LinearFilter;
  let key = null;
  const B = { mesh: m };
  // show(t, t0, t1, x, y, text, share): the ring fills with share (0..1), text in the middle
  B.show = (t, t0, t1, x, y, text, share = 1, color = o.color || PAL.yellow) => {
    const aq = Math.round(clamp(share) * 100) / 100;
    if (key !== text + aq + color) {
      key = text + aq + color; c.clearRect(0, 0, 420, 300);
      c.lineWidth = 16; c.strokeStyle = 'rgba(255,255,255,0.18)'; c.beginPath(); c.arc(210, 130, 100, 0, 7); c.stroke();
      c.strokeStyle = color; c.lineCap = 'round'; c.beginPath(); c.arc(210, 130, 100, -Math.PI / 2, -Math.PI / 2 + aq * Math.PI * 2); c.stroke();
      c.fillStyle = 'rgba(255,255,255,0.9)'; c.fillRect(196, 8, 28, 18);
      const cell = Math.min(8, Math.floor(170 / Math.max(1, textCells(text))));
      drawText(c, text, 210 - textCells(text) * cell / 2, 130 - 3.5 * cell, cell, color, 'rgba(0,0,0,0.7)');
      if (o.label) drawText(c, o.label, 210 - textCells(o.label) * 2, 262, 4, '#d9dcf5', 'rgba(0,0,0,0.7)');
      m.material.map.needsUpdate = true;
    }
    showHud(m, t, t0, t1, x, y);
  };
  return B;
}

// ---------- Subtitles from word times ----------
// words: [[t0, t1, 'word'], ...] (transcript format). style 'word' = one big word (bright cartoon style), 'pixel' = 1–3 words of pixel font (box-figure style).
// Measure of the style (from the reference sheet): capital letters 34–36 px at 1920 height, center at 50 % of the frame height,
// up to 3 words, white with a hard black outline (4 px), no glow, numbers and stressed words yellow.
// o.yellow: words that turn yellow (e.g. stress() from the narration, *asterisk* words), o.cell: pixel size (default 5 = 35 px).
// Placement: fixed at 64 % of the height, no more dodging (it used to jump between heights).
// Dodging only happens when a style explicitly sets a list dodge: [...].
export const SUB_STYLE = { cell: 5, y: 0.64, outline: 4, white: '#dcdcdc', words: 3, char: 20, dodge: false };
// screen rectangles of all visible text areas (K.FRAME.texts) for the current camera, in px from the top left
const _tv = new THREE.Vector3();
export function textRects() {
  K.cam.updateMatrixWorld(true); const out = [];
  for (const m of K.FRAME.texts) {
    let x = m, lit = true; while (x) { if (!x.visible) { lit = false; break; } x = x.parent; } if (!lit) continue;
    m.updateWorldMatrix(true, false); let bb; if (m.isInstancedMesh) { m.computeBoundingBox(); bb = m.boundingBox; } else { m.geometry.boundingBox || m.geometry.computeBoundingBox(); bb = m.geometry.boundingBox; }
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, n = 0;
    for (let i = 0; i < 8; i++) { _tv.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(m.matrixWorld).project(K.cam); if (_tv.z > 1) continue; n++;
      x0 = Math.min(x0, _tv.x); x1 = Math.max(x1, _tv.x); y0 = Math.min(y0, _tv.y); y1 = Math.max(y1, _tv.y); }
    if (!n || x1 < -1 || x0 > 1 || y1 < -1 || y0 > 1) continue;
    out.push([(x0 + 1) / 2 * K.W, (1 - y1) / 2 * K.H, (x1 + 1) / 2 * K.W, (1 - y0) / 2 * K.H, m]);
  }
  return out;
}
export function subtitle(words, o = {}) {
  const style = o.style || 'word', norm = w => w.toLowerCase().replace(/[^a-z0-9%$€'-]/g, '');
  const yellow = new Set((o.yellow ? [...o.yellow] : []).map(norm));
  const ST = { ...SUB_STYLE, ...(o.styleValues || {}) };   // the style pack (style.js SUBTITLE) overrides SUB_STYLE
  const cv = document.createElement('canvas'); cv.width = 1000; cv.height = 240; const c = cv.getContext('2d');
  const m = hudPlane(cv); m.material.map.magFilter = style === 'word' ? THREE.LinearFilter : THREE.NearestFilter; m.renderOrder = 20;
  const maxW = o.words ?? ST.words, maxZ = o.char ?? ST.char;
  // build groups
  const groups = [];
  if (style === 'word') words.forEach(w => groups.push({ t0: w[0], t1: w[1], text: w[2] }));
  else { let cur = null; for (const w of words) {
    if (!cur || cur.n >= maxW || (cur.text + ' ' + w[2]).length > maxZ || /[.,?!:]$/.test(cur.text) || w[0] - cur.t1 > 0.4) { cur = { t0: w[0], t1: w[1], text: w[2], n: 1 }; groups.push(cur); }
    else { cur.text += ' ' + w[2]; cur.t1 = w[1]; cur.n++; }
  } }
  groups.forEach((gr, i) => { gr.to = i + 1 < groups.length ? Math.min(groups[i + 1].t0, gr.t1 + 0.6) : gr.t1 + 0.6; });
  let key = null, curCell = 0, curW = 0, curY = ST.y;
  const B = { mesh: m, groups };
  // rectangle of the subtitle at height y (share from the top), px
  B.rect = (y = curY) => { const h = curCell * 7 + 2 * ST.outline + 12, w = curW + 2 * ST.outline + 16; return [K.W / 2 - w / 2, y * K.H - h / 2, K.W / 2 + w / 2, y * K.H + h / 2]; };
  B.overText = () => { const r = B.rect(); return textRects().some(q => q[0] < r[2] && q[2] > r[0] && q[1] < r[3] && q[3] > r[1]); };
  B.px = () => curCell * 7;                      // height of the capital letters in frame px after popping in (for checks.js)
  B.placement = () => 1 - m.position.y / K.H;        // center as a share of the frame height from the top
  K.FRAME.subtitle = B;
  // set(t, y): y (0..1 from the top) moves the subtitle for a moment
  B.set = (t, yNew) => {
    const gr = groups.find(g2 => t >= g2.t0 && t < g2.to);
    if (!gr) { m.visible = false; return; }
    const txt = gr.text.replace(/^[^\w$€]+|[^\w$€%]+$/g, '');
    if (key !== txt) {
      key = txt; c.clearRect(0, 0, 1000, 240);
      const hl = /\d/.test(txt) || txt.split(/\s+/).some(w => yellow.has(norm(w)));
      if (style === 'word') {
        c.font = `900 ${o.size || 120}px "Arial Black", Arial, sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.lineJoin = 'round'; c.lineWidth = 22; c.strokeStyle = '#000000'; c.strokeText(txt, 500, 120);
        c.fillStyle = hl ? (ST.yellow || PAL.yellow) : ST.white; c.fillText(txt, 500, 120);   // #dcdcdc is just below the glow threshold 0.72, otherwise the text blurs
      } else {
        // cells: ST.cellX x ST.cellY (style pack) or square ST.cell; groups that are too long shrink in the same ratio
        const zx0 = o.cell ?? ST.cellX ?? ST.cell, zy0 = o.cell ?? ST.cellY ?? ST.cell, n = Math.max(1, textCells(txt));
        const f = Math.min(1, 960 / (n * zx0)), zx = Math.max(1, Math.floor(zx0 * f)), zy = Math.max(1, Math.round(zy0 * f));
        curCell = zy; curW = n * zx;
        const x = 500 - n * zx / 2, y = 120 - 3.5 * zy, k = o.outline ?? ST.outline;
        for (const [dx, dy] of [[-k, 0], [k, 0], [0, -k], [0, k], [-k, -k], [k, -k], [-k, k], [k, k]]) drawText(c, txt, x + dx, y + dy, [zx, zy], '#000000', null);   // hard outline, no blur
        drawText(c, txt, x, y, [zx, zy], hl ? (ST.yellow || PAL.yellow) : ST.white, null);
      }
      m.material.map.needsUpdate = true;
    }
    // never over sign text or screens: take the first free height starting from the middle.
    curY = yNew ?? o.y ?? ST.y;
    if (yNew == null && o.dodge !== false && Array.isArray(ST.dodge) && style !== 'word') {
      const T = textRects();
      const free = y => { const r = B.rect(y); return !T.some(q => q[0] < r[2] && q[2] > r[0] && q[1] < r[3] && q[3] > r[1]); };
      const deck = y => { const r = B.rect(y); return T.reduce((a, q) => a + Math.max(0, Math.min(q[2], r[2]) - Math.max(q[0], r[0])) * Math.max(0, Math.min(q[3], r[3]) - Math.max(q[1], r[1])), 0); };
      const cand = [curY, ...ST.dodge];
      curY = cand.find(free) ?? cand.reduce((a, y) => (deck(y) < deck(a) ? y : a), curY);
    }
    showHud(m, t, gr.t0, gr.to, o.x ?? 0.5, curY, { noOut: true });
  };
  return B;
}

// ---------- Ink outlines (bright cartoon style) ----------
// Black back-face hull around every mesh of a group (inverted hull). Thickness in meters.
// Excluded: instances, sprites, glowing decor (noDepth) and surfaces without volume.
export function inkwash(group, thickness = 0.015, color = '#141018') {
  const m0 = new THREE.MeshBasicMaterial({ color: color, side: THREE.BackSide });
  const items = []; group.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.userData.noDepth && !o.userData.inkwash && o.geometry.type !== 'PlaneGeometry' && o.geometry.type !== 'CircleGeometry') items.push(o); });
  for (const o of items) {
    o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox, gs = bb.getSize(new THREE.Vector3()), center = bb.getCenter(new THREE.Vector3());
    const h = new THREE.Mesh(o.geometry, m0); h.userData.inkwash = true;
    const ws = o.getWorldScale(new THREE.Vector3());
    h.scale.set(1 + 2 * thickness / Math.max(1e-3, gs.x * ws.x), 1 + 2 * thickness / Math.max(1e-3, gs.y * ws.y), 1 + 2 * thickness / Math.max(1e-3, gs.z * ws.z));
    h.position.copy(center).multiply(new THREE.Vector3(1 - h.scale.x, 1 - h.scale.y, 1 - h.scale.z));   // scale around the geometry center
    o.add(h);
  }
  return group;
}
// Environments: dark (box-figure style) and bright (cartoon style). env(name) switches background, fog, glow and final pass.
export const ENV = {
  dark: { background: '#070a1c', fog: '#0a0e26', density: 0.045, bloom: 0.5, sat: 1.3, shadow: 0.9, vig: 0.62, exposure: 1.05 },
  bright: { background: '#8fcfff', fog: '#bfe3ff', density: 0.018, bloom: 0.12, sat: 1.15, shadow: 0, vig: 0.22, exposure: 1.0 },
};
export function env(name) {
  const U = ENV[name]; const S = K.scene;
  S.background.set(U.background); if (S.fog) { S.fog.color.set(U.fog); S.fog.density = U.density; }
  if (K.bloom) K.bloom.strength = U.bloom;
  K.fin.uniforms.uSat.value = U.sat; K.fin.uniforms.uShadowK.value = U.shadow; K.fin.uniforms.uVig.value = U.vig;
  K.renderer.toneMappingExposure = U.exposure;
}

// ---------- Atmosphere: light rays across the room, colored haze, dust ----------
// All additive and without depth write (noDepth), so the depth of field is not disturbed.
export function atmosphere(o = {}) {
  const g = new THREE.Group(), f = o.color || '#8a6cff', n = o.rays ?? 6, width = o.width || 8, height = o.height || 6;
  const rayTex = (() => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 4; const c = cv.getContext('2d'); const gr = c.createLinearGradient(0, 0, 64, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = gr; c.fillRect(0, 0, 64, 4); return new THREE.CanvasTexture(cv); })();
  const rays = [];
  for (let i = 0; i < n; i++) {
    const L = height * 2.2, m = new THREE.Mesh(new THREE.PlaneGeometry(0.12 + hash(i * 3) * 0.2, L), new THREE.MeshBasicMaterial({ map: rayTex, color: i % 3 === 0 ? '#ffffff' : f, transparent: true, opacity: 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
    m.userData.noDepth = true; m.position.set((hash(i) - 0.5) * width, height * 0.6, -1.5 - hash(i * 2) * 3); m.rotation.z = (hash(i * 5) - 0.5) * 1.2; g.add(m); rays.push(m);
  }
  const haze = []; for (let i = 0; i < 5; i++) { const b = blob(f, 4 + hash(i) * 4, 0.12); b.position.set((hash(i * 7) - 0.5) * width, 1 + hash(i * 9) * height * 0.6, -3 - hash(i * 4) * 3); g.add(b); haze.push(b); }
  const dust = K.dust ? null : null;
  const B = { g };
  B.set = (t, k = 1) => {
    rays.forEach((m, i) => { m.material.opacity = (o.strength ?? 0.09) * k * (0.6 + 0.4 * Math.sin(t * 0.7 + i * 2)); m.rotation.z += 0; });
    haze.forEach((b, i) => { b.material.opacity = 0.1 * k * (0.7 + 0.3 * Math.sin(t * 0.4 + i)); });
  };
  B.set(0);
  return B;
}

// ---------- Stage: a filled environment for abstract sets ("everything looks a bit empty") ----------
// As in the reference style: never black nothing. A floor with structure (wooden planks or metal plates), a back wall with panels,
// shelves and small lights, lights in the blur (bokeh), dust, a warm glow ring under the hero object.
// Every set gets its own base color (o.color). stage({ color, floor: 'wood'|'metal', width, depth, wall, ring })
// Four back walls (the reference has ≈22 different backgrounds in 30 frames), in turn per stage of a film,
// so that no room looks like another: 'panels' (light strips, shelves), 'brick' (brick, neon sign), 'city' (window front
// with city lights), 'industry' (pipes, warning stripes). o.wallKind forces one. Plus props in the foreground and middle ground
// (crates, barrel, cable reel) that give depth in the blur (o.props = false switches them off). Light darker than before:
// empty space stays dark instead of lit in color (reference 40–50 % dark).
let STAGE_NUM = 0;
export const WALLTYPES = ['panels', 'brick', 'city', 'industry'];
export function stage(o = {}) {
  const g = new THREE.Group(), f = new THREE.Color(o.color || '#2fd2ff'), width = o.width || 16, depth = o.depth || 14, wallZ = -(o.wall ?? 4.5);
  const kind = o.wallKind || WALLTYPES[STAGE_NUM++ % WALLTYPES.length];
  // floor
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d');
  if ((o.floor || 'wood') === 'wood') {
    for (let i = 0; i < 8; i++) { const l = 22 + hash(i * 3.1) * 14; c.fillStyle = `hsl(${24 + hash(i) * 8},${38 + hash(i * 2) * 12}%,${l}%)`; c.fillRect(0, i * 32, 256, 32);
      c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(0, i * 32, 256, 2); const seam = (hash(i * 7) * 256) | 0; c.fillRect(seam, i * 32, 2, 32);
      for (let k = 0; k < 6; k++) { c.fillStyle = `rgba(0,0,0,${0.06 + hash(i * 11 + k) * 0.08})`; c.fillRect(0, i * 32 + 4 + k * 4.5, 256, 1.5); } }
  } else {
    c.fillStyle = '#20263e'; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4; i++) for (let k = 0; k < 4; k++) { c.fillStyle = `hsl(228,18%,${15 + hash(i * 4 + k) * 6}%)`; c.fillRect(i * 64 + 2, k * 64 + 2, 60, 60);
      c.fillStyle = 'rgba(255,255,255,0.18)'; for (const [x, y] of [[8, 8], [54, 8], [8, 54], [54, 54]]) c.fillRect(i * 64 + x, k * 64 + y, 3, 3); }
  }
  const tex = canvasTex(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(width / 3, depth / 3);
  tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 8;   // otherwise the floor flickers in the distance
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(width, depth), new THREE.MeshPhongMaterial({ map: tex, shininess: 40, specular: '#3a3a4a' }));
  floor.rotation.x = -Math.PI / 2; floor.position.z = wallZ + depth / 2; g.add(floor);
  // back wall: panels with light strips, shelves with crates and small lights
  const wm = new THREE.MeshPhongMaterial({ color: f.clone().multiplyScalar(0.12).add(new THREE.Color('#0d0f1c')), shininess: 20 });
  const wall = new THREE.Mesh(new THREE.BoxGeometry(width, 7, 0.2), wm); wall.position.set(0, 3.5, wallZ - 0.1); g.add(wall);
  wallKind(kind, g, f, width, wallZ);
  if (kind === 'panels') for (let i = -Math.floor(width / 3); i <= Math.floor(width / 3); i++) {
    const p = new THREE.Mesh(new THREE.BoxGeometry(1.3, 5.2, 0.08), new THREE.MeshPhongMaterial({ color: wm.color.clone().multiplyScalar(1.6), shininess: 30 }));
    p.position.set(i * 1.5, 3.0, wallZ + 0.04); g.add(p);
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.05, 4.6, 0.02), glow(f.clone().lerp(new THREE.Color('#ffffff'), 0.2), 1)); s.material.opacity = 0.55; s.material.transparent = true;
    s.position.set(i * 1.5 + 0.72, 3.0, wallZ + 0.09); g.add(s);
  }
  const shelfM = new THREE.MeshPhongMaterial({ color: '#2a1d16', shininess: 15 }), crateF = ['#3a2a20', '#4a3a2a', '#2a3048', '#3a2440', '#24402e'];
  for (const sx of [-1, 1]) for (let r = 0; r < 3; r++) {
    const y = 0.9 + r * 1.1, x0 = sx * (width * 0.28);
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.06, 0.45), shelfM); board.position.set(x0, y, wallZ + 0.3); g.add(board);
    for (let k = 0; k < 4; k++) { const h = 0.22 + hash(sx * 7 + r * 3 + k) * 0.3, w2 = 0.3 + hash(r * 5 + k + sx) * 0.25;
      const ki = new THREE.Mesh(new THREE.BoxGeometry(w2, h, 0.3), new THREE.MeshPhongMaterial({ color: crateF[(k + r) % 5], shininess: 10 }));
      ki.position.set(x0 - 1.0 + k * 0.62, y + 0.03 + h / 2, wallZ + 0.3); g.add(ki);
      if (hash(k * 13 + r + sx * 5) > 0.5) { const led = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.01), glow(hash(k + r) > 0.5 ? f : '#ffb347')); led.position.set(ki.position.x + w2 * 0.3, ki.position.y + h * 0.25, wallZ + 0.46); g.add(led); } }
  }
  // bokeh lights far back and to the sides, dust in the room
  const bokeh = [];
  for (let i = 0; i < 26; i++) { const b = blob(i % 3 ? f : (i % 2 ? '#ffb347' : '#ffffff'), 0.25 + hash(i * 1.7) * 0.7, 0.35);
    b.position.set((hash(i * 3.3) - 0.5) * width * 0.9, 0.6 + hash(i * 5.1) * 5, wallZ + 0.5 + hash(i * 2.2) * 1.5); g.add(b); bokeh.push(b); }
  const dust = K.dust(220, 0.035, [width * 0.6, 5, depth * 0.5], f.clone().lerp(new THREE.Color('#ffffff'), 0.5).getStyle()); dust.position.z = wallZ + depth * 0.3; g.add(dust);
  // glow ring under the hero object (with o.ring = [x, z, r])
  let ring = null;
  if (o.ring) { ring = new THREE.Mesh(new THREE.RingGeometry(o.ring[2] * 0.82, o.ring[2], 48), glow(o.ringColor || '#ffc21a')); ring.rotation.x = -Math.PI / 2; ring.position.set(o.ring[0], 0.012, o.ring[1]); ring.material.transparent = true; g.add(ring);
    const sheen = blob(o.ringColor || '#ffc21a', o.ring[2] * 3.2, 0.25); sheen.position.set(o.ring[0], 0.05, o.ring[1]); g.add(sheen); }
  // own light: wall wash in the set color, a warm spot on the floor in front of the wall, grazing light across the floor
  if (o.props !== false) props(g, f, width, wallZ);
  { const flat = new THREE.SpotLight(f.clone().lerp(new THREE.Color('#ffffff'), 0.5), o.floorLight2 ?? 10, 12, 1.0, 0.8, 1.2); flat.position.set(0, 1.2, 5.5); flat.target.position.set(0, 0, -1); g.add(flat, flat.target); }   // grazing light across the floor towards the camera
  const wash = new THREE.PointLight(f, o.wallLight ?? 8, 9, 1.6); wash.position.set(0, 4.2, wallZ + 1.6); g.add(wash);
  for (const sx of [-1, 1]) { const w2 = new THREE.PointLight(f, (o.wallLight ?? 8) * 0.6, 7, 1.6); w2.position.set(sx * width * 0.28, 2.4, wallZ + 1.2); g.add(w2); }
  const spot = new THREE.SpotLight('#ffd9a8', o.floorLight ?? 28, 14, 0.75, 0.6, 1.3); spot.position.set(0, 6.5, 2.5); spot.target.position.set(0, 0, -0.5); g.add(spot, spot.target);
  const B = { g, floor, kind };
  B.set = (t) => { bokeh.forEach((b, i) => { b.material.opacity = 0.22 + 0.16 * Math.sin(t * (0.4 + hash(i) * 0.5) + i); });
    dust.position.y = Math.sin(t * 0.2) * 0.1; if (ring) ring.material.opacity = 0.7 + 0.3 * Math.sin(t * 2.2); };
  B.set(0);
  return B;
}

// Back wall kinds of the stage (flat boxes, without shadow computation). Surfaces sit with a gap in front of the wall.
function wallKind(kind, g, f, width, wallZ) {
  const ph = (c, sh = 20) => new THREE.MeshPhongMaterial({ color: c, shininess: sh });
  if (kind === 'brick') {
    const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const c = cv.getContext('2d');
    c.fillStyle = '#120c0e'; c.fillRect(0, 0, 256, 128);
    for (let r = 0; r < 8; r++) for (let k = -1; k < 5; k++) { const x = k * 64 + (r % 2) * 32; c.fillStyle = `hsl(${8 + hash(r * 9 + k) * 14},${30 + hash(k + r) * 15}%,${14 + hash(r * 3 + k * 7) * 8}%)`; c.fillRect(x + 2, r * 16 + 2, 60, 12); }
    const tex = canvasTex(cv); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(width / 2.5, 7 / 1.25); tex.generateMipmaps = true; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.anisotropy = 8;
    const z = new THREE.Mesh(new THREE.PlaneGeometry(width, 7), new THREE.MeshPhongMaterial({ map: tex, shininess: 8 })); z.position.set(0, 3.5, wallZ + 0.02); g.add(z);
    const neon = glow(f.clone().lerp(new THREE.Color('#ffffff'), 0.15));   // neon sign made of tubes
    // a readable sign: an arrow in a frame (an abstract tube shape was once mistaken for an empty box)
    for (const [w, h, x, y] of [[3.2, 0.06, 0, 4.6], [3.2, 0.06, 0, 3.4], [0.06, 1.26, -1.6, 4.0], [0.06, 1.26, 1.6, 4.0], [1.9, 0.07, -0.15, 4.0]]) box(w, h, 0.04, neon, x, y, wallZ + 0.12, g);
    for (const s of [-1, 1]) { const k = box(0.55, 0.07, 0.04, neon, 0.62, 4.0 + s * 0.19, wallZ + 0.12, g); k.rotation.z = -s * 0.75; }
    for (const sx of [-1, 1]) { box(0.3, 0.18, 0.18, ph('#2a2a30', 40), sx * width * 0.3, 2.8, wallZ + 0.12, g); const b = blob('#ffb347', 1.2, 0.4); b.position.set(sx * width * 0.3, 2.75, wallZ + 0.5); g.add(b); }
  } else if (kind === 'city') {
    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const c = cv.getContext('2d');
    const gr = c.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#05071a'); gr.addColorStop(1, '#1a1030'); c.fillStyle = gr; c.fillRect(0, 0, 512, 256);
    for (let i = 0; i < 22; i++) { const w = 18 + hash(i) * 30, h = 70 + hash(i * 3) * 160, x = hash(i * 7) * 512; c.fillStyle = '#070812'; c.fillRect(x, 256 - h, w, h);
      for (let y = 256 - h + 6; y < 250; y += 9) for (let xx = x + 4; xx < x + w - 4; xx += 7) if (hash(xx * 0.3 + y * 1.7 + i) > 0.62) { c.fillStyle = hash(xx + y) > 0.7 ? '#ffd48a' : '#8ab4ff'; c.fillRect(xx, y, 3, 4); } }
    const tex = canvasTex(cv); const z = new THREE.Mesh(new THREE.PlaneGeometry(width, 6), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false, color: '#9a9ab0' })); z.position.set(0, 3.4, wallZ + 0.02); g.add(z);
    const rm = ph('#0c0d14', 30);
    for (let i = -Math.floor(width / 3); i <= Math.floor(width / 3); i++) box(0.14, 6.2, 0.16, rm, i * 1.5 + 0.75, 3.4, wallZ + 0.12, g);
    for (const y of [0.45, 2.6, 6.45]) box(width, 0.14, 0.16, rm, 0, y, wallZ + 0.12, g);
  } else if (kind === 'industry') {
    const pipe = ph('#3a3e4a', 60), yellowM = ph('#c9a020', 30), black = ph('#141418');
    for (const [y, r] of [[5.2, 0.12], [4.6, 0.08], [1.4, 0.1]]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, width, 12), pipe); m.rotation.z = Math.PI / 2; m.position.set(0, y, wallZ + 0.3 + r); g.add(m); }
    for (let i = -3; i <= 3; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 6, 10), pipe); m.position.set(i * 2.3 + 0.4, 3.2, wallZ + 0.2); g.add(m); }
    for (let i = -Math.floor(width / 1.2); i < width / 1.2; i++) box(0.3, 0.16, 0.03, i % 2 ? yellowM : black, i * 0.3, 0.12, wallZ + 0.08, g);
    const gm = glow(f.clone().lerp(new THREE.Color('#ffffff'), 0.2)); for (const sx of [-1, 1]) { box(1.4, 0.05, 0.05, gm, sx * 3.6, 3.6, wallZ + 0.12, g); const b = blob(f.getStyle(), 1.6, 0.3); b.position.set(sx * 3.6, 3.6, wallZ + 0.6); g.add(b); }
  }
}
// Props in the foreground and middle ground: crate stack, barrel, cable reel (dark, one glowing edge in the set color)
function props(g, f, width, wallZ) {
  const wood = new THREE.MeshPhongMaterial({ color: '#3a2a1e', shininess: 12 }), dark = new THREE.MeshPhongMaterial({ color: '#22242e', shininess: 50, specular: '#555' });
  const edge = glow(f.clone().lerp(new THREE.Color('#ffffff'), 0.1));
  const stack = (x, z, n) => { let y = 0; for (let i = 0; i < n; i++) { const s = 0.55 - i * 0.1; const k = box(s, s, s, wood, x + (hash(x + i) - 0.5) * 0.08, y + s / 2, z, g); y += s + 0.002; k.rotation.y = hash(i + z) * 0.6; } };
  stack(-width * 0.22, wallZ + 2.2, 3); stack(width * 0.25, wallZ + 1.6, 2);
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.85, 16), dark); barrel.position.set(width * 0.2, 0.425, wallZ + 3.4); g.add(barrel);
  box(0.62, 0.03, 0.03, edge, width * 0.2, 0.86, wallZ + 3.4 + 0.29, g);
  const spool = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.1, 8, 20), dark); spool.rotation.x = -Math.PI / 2; spool.position.set(-width * 0.18, 0.1, wallZ + 4.2); g.add(spool);
}

// ---------- Dimension arrows (numbers only go into the picture when the picture shows what they mean) ----------
// BS.dimsArrows(obj, text, o): dimension arrows on two edges of obj (horizontal at the bottom, vertical on the left, in the front plane of obj)
// that run along from the shared corner when they appear; the number sits small in pixel font at each arrow.
// Instead of a sign "128 X 128" over the picture (which made no sense). Returns { g, set(u) } with u = 0..1.
// o.texts: [horizontal, vertical] (default both text), o.top: horizontal arrow on the top edge (if a base stands below),
// o.color, o.gap (gap to the edge, m), o.thickness, o.edge: Box3 in the local space of obj.
export function dimsArrows(obj, text, o = {}) {
  obj.updateWorldMatrix(true, true);
  const inv = new THREE.Matrix4().copy(obj.matrixWorld).invert(), bb = o.edge ? o.edge.clone() : new THREE.Box3();
  if (!o.edge) obj.traverse(m => { if (!m.isMesh || m.userData.noDepth) return; m.geometry.boundingBox || m.geometry.computeBoundingBox();
    bb.union(m.geometry.boundingBox.clone().applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, m.matrixWorld))); });
  const W = bb.max.x - bb.min.x, H = bb.max.y - bb.min.y, gap = o.gap ?? Math.max(W, H) * 0.09, d = o.thickness ?? Math.max(W, H) * 0.016;
  const color = o.color ?? PAL.yellow, M = new THREE.MeshBasicMaterial({ color: color, toneMapped: false, transparent: true });
  const g = new THREE.Group(); g.name = 'dimsArrows'; g.position.z = bb.max.z + 0.01; obj.add(g);
  const tip = (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(-d * 4, d * 2.2); s.lineTo(-d * 4, -d * 2.2); s.closePath(); return new THREE.ShapeGeometry(s); })();
  const sign = txt => { const cv = document.createElement('canvas'), cell = 6, k = 3; cv.width = (textCells(txt) * cell + 2 * k * 2) | 0; cv.height = 7 * cell + 4 * k; const c = cv.getContext('2d');
    c.fillStyle = 'rgba(8,10,24,0.85)'; c.fillRect(0, 0, cv.width, cv.height); drawText(c, txt, 2 * k, 2 * k, cell, color, null);
    const h = Math.max(W, H) * 0.1, m = new THREE.Mesh(new THREE.PlaneGeometry(h * cv.width / cv.height, h), new THREE.MeshBasicMaterial({ map: canvasTex(cv), toneMapped: false, transparent: true }));
    K.FRAME.texts.push(m); return m; };
  const texts = o.texts ?? [text, text];
  const arrow = (length, txt) => {   // runs along +x from 0 to length, tips at both ends
    const p = new THREE.Group(), line = new THREE.Mesh(new THREE.PlaneGeometry(1, d), M); line.position.x = 0.5; const lg = new THREE.Group(); lg.add(line); p.add(lg);
    const a = new THREE.Mesh(tip, M), b = new THREE.Mesh(tip, M); a.rotation.z = Math.PI; p.add(a, b);
    const s = sign(txt); s.position.set(length / 2, 0, 0.004); p.add(s);
    return { p, set(u) { const L = Math.max(1e-4, length * u); lg.scale.x = L; a.position.x = 0; b.position.x = L; a.visible = b.visible = u > 0.02; s.visible = u > 0.55; s.scale.setScalar(easeOut(clamp((u - 0.55) / 0.3)) || 1e-4); } };
  };
  const bottom = arrow(W, texts[0]); bottom.p.position.set(bb.min.x, o.top ? bb.max.y + gap : bb.min.y - gap, 0); g.add(bottom.p);
  const left = arrow(H, texts[1]); left.p.position.set(bb.min.x - gap, bb.min.y, 0); left.p.rotation.z = Math.PI / 2; g.add(left.p);
  left.p.children.at(-1).rotation.z = -Math.PI / 2;   // number at the vertical arrow, upright
  const R = { g, set(u) { u = clamp(u); g.visible = u > 0; bottom.set(ease(clamp(u / 0.7))); left.set(ease(clamp((u - 0.15) / 0.7))); } };
  R.set(0); return R;
}
