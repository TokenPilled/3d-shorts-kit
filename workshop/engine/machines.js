// Machines in detail quality:
// a slot machine with slots, pixel weapons and number reels, a floating karambit with sparkle, an offer card as a block,
// a weapon rack and a crowd of voxel weapons. Every factory returns { g, set(...) }, set depends only on numbers.
import { THREE, canvasTex, rrect, mat, glow, box, blob, contact, hash, clamp, lerp, ease, easeOut, back, pulse, V } from './core.js';
import * as K from './core.js';
import { drawText, textCells } from './font.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { drawSprite, spriteSize, drawPattern, voxelGeo, pixelText3D } from './pixel.js';
import { PAL, panel, tally } from './blocks.js';
import * as M from './models.js';

const center = (ctx, s, cx, y, cell, col, sh = null) => drawText(ctx, s, cx - textCells(s) * cell / 2, y, cell, col, sh);
const rbox = (w, h, d, r, m, x = 0, y = 0, z = 0, p) => { const b = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), m); b.position.set(x, y, z); if (p) p.add(b); return b; };
const phong = (c, e = 0, sh = 40) => new THREE.MeshPhongMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(e), shininess: sh, specular: '#555566' });
const GOLD = () => new THREE.MeshPhongMaterial({ color: '#e5ac1e', emissive: '#4a3000', shininess: 80, specular: '#fff1b8' });

// chaser lights as instances; pattern: (i, t) -> brightness
function stringlights(points, color = PAL.gold, r = 0.03) {
  const im = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), points.length);
  const M4 = new THREE.Matrix4(), c = new THREE.Color();
  points.forEach((p, i) => { M4.makeTranslation(...p); im.setMatrixAt(i, M4); im.setColorAt(i, c.set(color)); });
  return { im, set: (t, f) => { for (let i = 0; i < points.length; i++) im.setColorAt(i, c.set(color).multiplyScalar(f(i, t))); im.instanceColor.needsUpdate = true; } };
}

// ---------- Tile graphics ----------
const TILE = {};
function tileTex(k, gold, blurry) {
  const key = JSON.stringify(k) + gold + blurry; if (TILE[key]) return TILE[key];
  const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
  c.fillStyle = gold ? '#e6ad1c' : '#0f0d22'; c.fillRect(0, 0, 128, 128);
  if (!gold) { const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(255,255,255,0.05)'); g.addColorStop(1, 'rgba(0,0,0,0.25)'); c.fillStyle = g; c.fillRect(0, 0, 128, 128); }
  if (blurry) c.filter = 'blur(5px)';
  if (k.pattern) drawPattern(c, k.pattern, 14, 8, 100, 104, k.seed || 1);
  else if (k.model) {
    const io = k.white ? { lacquer: '#dfe3ea', grip: '#aeb4c2', blade: '#eef1f6' } : { lacquer: k.color, pattern: k.paintpattern, grip: k.grip, rep: 2.5 };
    if (gold) io.outline = [60, 36, 0];
    M.drawIcon(c, k.model, io, 6, 6, 116, 100);
  }
  else if (k.sprite) {
    const [sw, sh] = spriteSize(k.sprite), cell = Math.max(2, Math.floor(Math.min(112 / sw, 70 / sh)));
    drawSprite(c, k.sprite, 64 - sw * cell / 2, 58 - sh * cell / 2, cell, gold ? '#2a1a00' : (k.white ? '#cfd6e6' : k.color), { plain: !!k.white || gold, flat: false });
  }
  c.filter = 'none';
  if (!k.pattern && k.color) { c.fillStyle = gold ? '#7a5200' : k.color; c.fillRect(6, 112, 116, 9); }
  const t = canvasTex(cv); t.magFilter = THREE.NearestFilter;
  return TILE[key] = t;
}

// ---------- Slot machine ----------
// o.rows: [{ name, quote, tiles: [{ sprite, color } | { sprite, white: true } | { pattern }], target, call: 'KNIFE!' }]
// o.pattern: '387' (number reels, optional), o.wear: 'WEAR' (display, optional), o.title
// set(t, { starts: [], duration, quote, reelsStart, reelsDuration, wear })
export function automat(o) {
  K.renderer.localClippingEnabled = true;
  const g = new THREE.Group(), W = 1.7, nR = o.rows.length;
  const hMarq = 0.5, hOdds = 0.38, hRow = 0.56, hWear = o.wear ? 0.26 : 0, hPattern = o.pattern ? 0.78 : 0, hSlot = 0.75, rim = 0.12, air = 0.06;
  const H = rim + hMarq + hOdds + nR * hRow + hWear + hPattern + hSlot + rim + air * (4 + nR);
  const borderMat = phong('#cfcbe0', 0.05, 30), dark = phong('#151129', 0.02, 10), moduleMat = phong('#0e0c1f', 0, 20);
  // frame (front at z = 0.36), housing set back (front at z = 0.26)
  rbox(W, rim, 0.72, 0.03, borderMat, 0, H - rim / 2, 0, g); rbox(W, rim, 0.72, 0.03, borderMat, 0, rim / 2, 0, g);
  for (const s of [-1, 1]) rbox(rim, H, 0.72, 0.03, borderMat, s * (W / 2 - rim / 2), H / 2, 0, g);
  box(W - 2 * rim + 0.02, H - 2 * rim + 0.02, 0.5, dark, 0, H / 2, 0.01, g);
  box(W + 0.1, 0.08, 0.8, '#0c0a18', 0, 0.04, 0, g);
  contact(W * 1.8, 1.6, g);
  // lights on the frame
  const lp = []; for (let y = 0.25; y < H - 0.15; y += 0.14) for (const s of [-1, 1]) lp.push([s * (W / 2 - rim / 2), y, 0.37]);
  for (let x = -W / 2 + 0.15; x < W / 2 - 0.1; x += 0.14) lp.push([x, H - rim / 2, 0.37]);
  const LK = stringlights(lp, '#ffd27a', 0.026); g.add(LK.im);
  // modules from top to bottom
  let y = H - rim - air;
  const module = (h, mw = W - 2 * rim - 0.1) => { const m = rbox(mw, h, 0.08, 0.015, moduleMat, 0, y - h / 2, 0.3, g); const ym = y - h / 2; y -= h + air; return ym; };
  // illuminated sign
  const ym = module(hMarq);
  const marq = panel(640, 180, W - 2 * rim - 0.2); marq.mesh.position.set(0, ym, 0.345); g.add(marq.mesh);
  marq.draw(1, (c, w, h) => { c.fillStyle = '#1d0b26'; c.fillRect(0, 0, w, h); c.strokeStyle = '#ff4fd8'; c.lineWidth = 6; c.strokeRect(8, 8, w - 16, h - 16); center(c, o.title || 'UNBOX', w / 2, 46, 13, '#fff0fb', 'rgba(255,60,200,0.5)'); });
  const sparks = stringlights(Array.from({ length: 14 }, (_, i) => [(hash(i) - 0.5) * (W - 0.5), ym + (hash(i * 3) - 0.5) * (hMarq - 0.12), 0.35]), '#ffffff', 0.01); g.add(sparks.im);
  // ODDS
  const yo = module(hOdds);
  const odds = panel(640, 150, W - 2 * rim - 0.2); odds.mesh.position.set(0, yo, 0.345); g.add(odds.mesh);
  const drawOdds = q => odds.draw(q, (c, w, h) => {
    c.fillStyle = '#0d0b1d'; c.fillRect(0, 0, w, h); c.fillStyle = '#1b1836'; c.fillRect(0, 0, 150, h);
    [[20, 26, 110], [32, 50, 86], [44, 74, 62], [56, 98, 38], [64, 118, 22]].forEach(([x, yy, ww], i) => { c.fillStyle = q.includes('?') ? '#3b3760' : ['#ffcf4a', '#ffb02e', '#ff8a2e', '#ff5a3a', '#e53b4f'][i]; c.fillRect(x, yy, ww, 14); });
    center(c, 'ODDS', 395, 20, 4, '#7d7aa8'); center(c, q, 395, 64, Math.min(8, Math.floor(440 / textCells(q))), q.includes('?') ? '#a9a6d0' : PAL.yellow);
  });
  // rows
  const N = 16, Z = 12, pitch = 0.26, winW = 1.0, winH = hRow - 0.12, rows = [];
  o.rows.forEach((r, i) => {
    const yr = module(hRow);
    const lab = panel(160, 220, 0.3); lab.mesh.position.set(-W / 2 + rim + 0.22, yr, 0.345); g.add(lab.mesh);
    const fx = 0.2;   // window center
    const window = new THREE.Group(); window.position.set(fx, yr, 0.33); g.add(window);   // tiles lie at 0.37, module front at 0.34 (same plane before: flicker)
    box(winW + 0.04, winH + 0.04, 0.02, '#05040e', 0, 0, 0.025, window);                                  // window back wall (front at 0.03)
    for (const s of [-1, 1]) box(winW + 0.06, 0.035, 0.1, phong('#2a2550', 0.05), 0, s * (winH / 2 + 0.017), 0.06, window);   // lips top/bottom
    const planes = [new THREE.Plane(), new THREE.Plane()];
    const cells = [];
    for (let j = 0; j < N; j++) {
      const k = j === Z ? r.tiles[r.target] : r.tiles[Math.floor(hash(j * 7.7 + i * 3.1 + 1) * r.tiles.length)];
      const z = new THREE.Group(); window.add(z);
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(pitch - 0.02, winH - 0.02), new THREE.MeshBasicMaterial({ map: tileTex(k, false, false), toneMapped: false, clippingPlanes: planes }));
      frame.position.z = 0.04; z.add(frame);
      const sep = new THREE.Mesh(new THREE.BoxGeometry(0.018, winH, 0.07), new THREE.MeshLambertMaterial({ color: '#2a2648', clippingPlanes: planes }));
      sep.position.set(pitch / 2, 0, 0.07); z.add(sep);
      cells.push({ z, frame, k, gold: j === Z });
    }
    // pointer
    const pointer = new THREE.Group(); pointer.position.set(fx, yr, 0.47); g.add(pointer);
    box(0.016, hRow + 0.02, 0.012, glow('#ffd23a'), 0, 0, 0, pointer);
    const triangle = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.06, 3), glow('#ffd23a')); triangle.rotation.z = Math.PI; triangle.position.y = hRow / 2 + 0.02; pointer.add(triangle);
    const call = panel(512, 48, 0.62, { transparent: true }); call.mesh.position.set(fx, yr - winH / 2 + 0.05, 0.49); g.add(call.mesh);
    call.draw(r.call || '', (c, w, h) => { if (r.call) center(c, r.call, w / 2, 6, Math.min(5, Math.floor(480 / textCells(r.call))), '#ffffff', 'rgba(0,0,0,0.9)'); });
    rows.push({ r, lab, window, planes, cells, call });
  });
  // WEAR
  let wearT = null;
  if (o.wear) { const yw = module(hWear); wearT = panel(640, 90, W - 2 * rim - 0.24); wearT.mesh.position.set(0, yw, 0.345); g.add(wearT.mesh); }
  // number reels (PATTERN)
  const reels = []; let patternY = null;
  if (o.pattern) {
    const yp = y - hPattern / 2; patternY = yp - 0.06; y -= hPattern + air;
    const pw = W - 2 * rim - 0.16;
    rbox(pw, hPattern, 0.1, 0.02, phong('#c4222e', 0.12, 50), 0, yp, 0.31, g);
    rbox(pw - 0.12, hPattern - 0.26, 0.06, 0.01, phong('#0b0a16'), 0, yp - 0.06, 0.345, g);
    const pl = []; for (let x = -pw / 2 + 0.06; x < pw / 2 - 0.03; x += 0.09) { pl.push([x, yp + hPattern / 2 - 0.035, 0.37]); pl.push([x, yp - hPattern / 2 + 0.035, 0.37]); }
    const PLK = stringlights(pl, '#ffd27a', 0.02); g.add(PLK.im); reels.lk = PLK;
    const title = panel(320, 48, 0.5, { transparent: true }); title.mesh.position.set(0, yp + hPattern / 2 - 0.1, 0.37); g.add(title.mesh);
    title.draw(1, (c, w) => center(c, 'PATTERN', w / 2, 4, 5, PAL.yellow, 'rgba(0,0,0,0.8)'));
    const digit = {};
    const zTex = (d, lit) => digit[d + lit] ||= (() => { const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64; const c = cv.getContext('2d'); c.fillStyle = lit ? '#dfeaff' : '#d4d6e2'; c.fillRect(0, 0, 64, 64); center(c, String(d), 32, 11, 6, lit ? '#1d5bff' : '#23222e'); c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(0, 0, 64, 6); c.fillRect(0, 58, 64, 6); return canvasTex(cv); })();
    const rW = 0.17, wheel = 0.15;
    [...o.pattern].forEach((dz, i) => {
      const w = new THREE.Group(); w.position.set((i - 1) * (rW + 0.04), yp - 0.06, 0.29); g.add(w);
      const areas = [];
      for (let k = 0; k < 10; k++) {
        const a = k / 10 * Math.PI * 2, f = new THREE.Mesh(new THREE.PlaneGeometry(rW, 2 * wheel * Math.tan(Math.PI / 10) + 0.002), new THREE.MeshBasicMaterial({ map: zTex(k, false), toneMapped: false }));
        f.position.set(0, wheel * Math.sin(a), wheel * Math.cos(a)); f.rotation.x = -a; w.add(f); areas.push(f);
      }
      for (const s2 of [-1, 1]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(wheel * 1.12, wheel * 1.12, 0.018, 32), phong('#c9ced9', 0.05, 110)); cap.rotation.z = Math.PI / 2; cap.position.x = s2 * (rW / 2 + 0.01); w.add(cap); }
      const axis = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, rW + 0.12, 12), phong('#2a2c33')); axis.rotation.z = Math.PI / 2; w.add(axis);
      reels.push({ w, target: Number(dz), areas, zTex });
    });
    const line = box(pw - 0.2, 0.012, 0.01, glow('#ff3040'), 0, yp - 0.06, 0.45, g);
  }
  // slot with a glow ring at the bottom
  const yf = y - hSlot / 2;
  box(W - 2 * rim - 0.04, 0.1, 0.62, borderMat, 0, yf - hSlot / 2 + 0.12, 0.08, g);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.022, 8, 48), glow('#3d7bff')); ring.rotation.x = Math.PI / 2; ring.position.set(0, yf - hSlot / 2 + 0.18, 0.31); g.add(ring);   // in front of the housing front (0.26), otherwise the knife sticks in the wall
  const ringSheen = blob('#3d7bff', 1.0, 0.35); ringSheen.position.copy(ring.position).add(V(0, 0.08, 0)); g.add(ringSheen);
  const slotPoint = ring.position.clone();
  const slotLight = new THREE.PointLight('#a8c4ff', 0.9, 1.4); slotLight.position.copy(ring.position).add(V(0, 0.7, 0.4)); g.add(slotLight);   // makes dark grips in the slot visible
  // lever
  const lever = new THREE.Group(); lever.position.set(W / 2 + 0.03, H * 0.62, 0); g.add(lever);
  rbox(0.1, 0.26, 0.2, 0.02, phong('#3a3560'), 0.03, 0, 0, lever);
  const rod = new THREE.Group(); rod.position.x = 0.1; lever.add(rod);
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.62, 10), phong('#d8dce8', 0, 90)); st.position.y = 0.31; rod.add(st);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(0.075, 20, 14), phong('#e23246', 0.25, 90)); ball.position.y = 0.64; rod.add(ball);

  const B = { g, height: H, width: W, slot: slotPoint, patternY, rowsY: rows.map(R2 => R2.window.position.y) };
  const tmpP = new THREE.Vector3(), tmpN = new THREE.Vector3(), Q = new THREE.Quaternion();
  B.set = (t, so = {}) => {
    const starts = so.starts || [], D = so.duration || 1.4;
    LK.set(t, (i, tt) => ((i + Math.floor(tt * 10)) % 4 === 0 ? 2.4 : 0.45));
    sparks.set(t, (i, tt) => 0.6 + 1.8 * Math.max(0, Math.sin(tt * 4 + i * 1.7)));
    drawOdds(so.quote || '1/???');
    g.updateMatrixWorld(true); g.getWorldQuaternion(Q);
    rows.forEach((R2, i) => {
      // clip planes left and right of the window (world coordinates)
      tmpN.set(1, 0, 0).applyQuaternion(Q); R2.window.localToWorld(tmpP.set(-winW / 2, 0, 0)); R2.planes[0].setFromNormalAndCoplanarPoint(tmpN, tmpP);
      tmpN.multiplyScalar(-1); R2.window.localToWorld(tmpP.set(winW / 2, 0, 0)); R2.planes[1].setFromNormalAndCoplanarPoint(tmpN, tmpP);
      const s = starts[i], u = s === undefined ? -1 : (t - s) / D, done = u >= 1;
      const p = u < 0 ? Z - 2.4 : Z - 2 * N * (1 - easeOut(u));
      const tempo = u > 0 && u < 1 ? 2 * N * 3 * (1 - u) ** 2 / D : 0;       // tiles per second
      R2.cells.forEach((Zc, j) => {
        let d = ((j - p) % N + N) % N; if (d > N / 2) d -= N;
        Zc.z.position.x = d * pitch; Zc.z.visible = Math.abs(d * pitch) < winW / 2 + pitch * 0.6;   // only tiles in the window (also for the depth test)
        Zc.frame.material.map = tileTex(Zc.k, Zc.gold && done, tempo > 7);
      });
      R2.lab.draw(R2.r.name + done, (c, w, h) => {
        c.fillStyle = done ? '#155c2c' : '#151231'; c.fillRect(0, 0, w, h);
        if (done) { c.strokeStyle = '#7dffa8'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(38, 92); c.lineTo(66, 120); c.lineTo(118, 64); c.stroke(); }
        drawText(c, R2.r.name, 14, done ? 18 : 40, Math.min(4, Math.floor(140 / textCells(R2.r.name))), done ? '#9dffbe' : '#b9b6dc', null);
        drawText(c, R2.r.quote || '', 14, 172, 4, done ? '#9dffbe' : '#6f6c99', null);
      });
      const kr = done ? back((t - s - D) / 0.25) : 0;
      R2.call.mesh.scale.setScalar(Math.max(0.001, kr)); R2.call.mesh.visible = kr > 0.01;
    });
    if (wearT) wearT.draw(so.wear || '???', (c, w, h) => { c.fillStyle = '#0d0b1d'; c.fillRect(0, 0, w, h); drawText(c, 'WEAR', 24, 24, 6, '#6f6c99', null); const v = so.wear || '???'; drawText(c, v, w - 24 - textCells(v) * 6, 24, 6, so.wear ? PAL.yellow : '#6f6c99', null); });
    if (reels.length) {
      reels.lk.set(t, (i, tt) => ((i + Math.floor(tt * 8)) % 3 === 0 ? 2.2 : 0.5));
      reels.forEach((Wz, i) => {
        const s = (so.reelsStart ?? 1e9) + i * 0.35, u = (t - s) / (so.reelsDuration || 1.3);
        const a = Wz.target / 10 * Math.PI * 2;
        Wz.w.rotation.x = u < 0 ? 0.3 : a + 3 * Math.PI * 2 * (1 - easeOut(u));
        const lit = u >= 1;
        Wz.areas.forEach((f, k) => { f.material.map = Wz.zTex(k, lit && k === Wz.target); });
      });
    }
    const pull = starts[0] === undefined ? 0 : pulse(t, starts[0] - 0.15, 0.5);
    rod.rotation.x = pull * 1.15;
  };
  B.set(0);
  return B;
}

// ---------- Karambit as a hero object (model from models.js, patterns as in the game) ----------
// o.pattern: 'bluegem' (pattern 387, almost all blue) | 'hardened' | ... ; o.seed: pattern variant
export function karambit(o = {}) {
  const g = new THREE.Group(), s = o.size || 1;
  const m = M.model('karambit', { pattern: o.pattern || 'bluegem', seed: o.seed || 4, rep: 2.5, glowing: o.glowing ?? 0.16, grip: o.grip }); g.add(m);
  g.scale.setScalar(s);
  const star = sparkle({ size: 0.45 * s }); star.g.position.set(0.3, 0.12, 0.04); g.add(star.g);
  if (o.sheen !== false) { const sheen = blob(o.sheen || '#3d7bff', 1.4 * s, 0.4); sheen.position.set(0.12, 0.05, -0.05); g.add(sheen); }
  const B = { g, star };
  B.set = (t, tf = -1e9) => {
    g.position.y = (o.y || 0) + Math.sin(t * 1.8) * 0.04 * s;
    g.rotation.set(0.15 + Math.sin(t * 0.7) * 0.06, Math.sin(t * 0.5) * 0.5 + (o.turn || 0), -0.35 + Math.sin(t * 0.9) * 0.05);
    star.set(t, tf);
  };
  B.set(0);
  return B;
}
export function sparkle(o = {}) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d');
  const g0 = c.createRadialGradient(128, 128, 0, 128, 128, 60); g0.addColorStop(0, 'rgba(255,255,255,1)'); g0.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g0; c.fillRect(0, 0, 256, 256);
  for (const [w, l] of [[6, 128], [4, 90]]) for (let k = 0; k < (l === 128 ? 2 : 2); k++) {
    c.save(); c.translate(128, 128); c.rotate(k * Math.PI / 2 + (l === 128 ? 0 : Math.PI / 4));
    const gr = c.createLinearGradient(-l, 0, l, 0); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.5, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.beginPath(); c.moveTo(-l, 0); c.lineTo(0, -w); c.lineTo(l, 0); c.lineTo(0, w); c.fill(); c.restore();
  }
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(cv), color: o.color || '#dfe9ff', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, toneMapped: false }));
  sp.userData.noDepth = true; sp.renderOrder = 30;
  const B = { g: sp };
  B.set = (t, t0 = -1e9) => { const k = Math.max(pulse(t, t0, 0.7), 0.25 + 0.15 * Math.sin(t * 5)); sp.scale.setScalar((o.size || 1) * k); sp.material.rotation = (t - t0) * 0.8; sp.material.opacity = Math.min(1, k * 1.3); };
  return B;
}

// ---------- Offer card as a block ----------
export function offer(o = {}) {
  const g = new THREE.Group(), w = o.width || 0.9, h = w * 0.64, rb = w * 0.07, d = 0.07, gold = GOLD();
  rbox(w, rb, d, 0.012, gold, 0, h / 2 - rb / 2, 0, g); rbox(w, rb, d, 0.012, gold, 0, -h / 2 + rb / 2, 0, g);
  for (const s of [-1, 1]) rbox(rb, h - 2 * rb + 0.01, d, 0.012, gold, s * (w / 2 - rb / 2), 0, 0, g);
  box(w - 2 * rb + 0.01, h - 2 * rb + 0.01, 0.03, phong('#16132c', 0.03, 20), 0, 0, -0.012, g);       // front side at z = 0.003, frame front at 0.035
  const T = panel(512, 300, (w - 2 * rb) * 0.86, { transparent: true }); T.mesh.position.set(0, (h - 2 * rb) * 0.1, 0.005); g.add(T.mesh);   // the text stays inside the frame
  const button = (x, color, text) => {
    const k = new THREE.Group(); k.position.set(x, -h / 2 + rb + 0.06 * w / 0.9, 0.012); g.add(k);
    const m = phong(color, 0.15, 60); rbox(w * 0.25, w * 0.085, 0.022, 0.008, m, 0, 0, 0, k);
    const tt = panel(128, 44, w * 0.2, { transparent: true }); tt.mesh.position.z = 0.0125; k.add(tt.mesh);
    tt.draw(1, (c, cw) => center(c, text, cw / 2, 8, 4, '#0b0b10'));
    return { k, m, color };
  };
  const yes = button(-w * 0.17, '#34d06a', 'YES'), no = button(w * 0.17, '#e8354a', 'NO');
  const crackT = panel(512, 330, w - 2 * rb, { transparent: true }); crackT.mesh.position.z = 0.03; g.add(crackT.mesh);
  const crack = Array.from({ length: 10 }, (_, i) => [256 + (hash(i + 1) - 0.5) * 260 + (i % 2 ? 30 : -30), 10 + i * 34]);
  const halo = blob(PAL.gold, w * 2.2, 0.1); halo.position.z = -0.1; g.add(halo);
  const B = { g, width: w, height: h };
  B.set = (kNum = 1, pick = '', kCrack = 0) => {
    const amount = tally(o.amount || '$1,200,000', kNum);
    T.draw(amount, (c, cw, ch) => {
      center(c, o.head || 'OFFER', cw / 2, 30, 6, '#ffcf4a');
      center(c, amount, cw / 2, 100, Math.min(10, Math.floor(480 / textCells(amount))), '#ffffff', 'rgba(0,0,0,0.5)');
      center(c, o.question || 'ACCEPT?', cw / 2, 194, 4, '#a9b4e0');
    });
    for (const [K2, lit] of [[yes, pick === 'yes'], [no, pick === 'no']]) { K2.m.emissive.set(K2.color).multiplyScalar(lit ? 0.9 : 0.12); K2.k.position.z = lit ? 0.006 : 0.012; K2.m.color.set(pick && !lit ? '#5a5a66' : K2.color); }
    const kr = Math.round(clamp(kCrack) * 9) / 9;
    crackT.draw(kr, (c) => {
      if (kr <= 0) return;
      c.strokeStyle = '#eaf4ff'; c.lineWidth = 4; c.shadowColor = '#9fd0ff'; c.shadowBlur = 12; c.beginPath();
      const n = Math.max(2, Math.round(crack.length * kr)); c.moveTo(...crack[0]); for (let i = 1; i < n; i++) c.lineTo(...crack[i]);
      for (let i = 2; i < n; i += 3) { c.moveTo(...crack[i]); c.lineTo(crack[i][0] + (hash(i) - 0.5) * 120, crack[i][1] + 20); } c.stroke();
    });
  };
  B.set(0);
  return B;
}

// ---------- Weapon rack and crowd (real models as instances) ----------
export function weaponrack(o = {}) {
  const g = new THREE.Group(), num = o.rows || 5, ns = o.columns || 2, fx = o.slot?.[0] || 1.05, fy = o.slot?.[1] || 0.5, deep = 0.4, neon = o.neon || PAL.purple;
  const bw = ns * fx, bh = num * fy, housing = phong('#1a1838', 0.02, 30);
  for (let r = 0; r <= num; r++) { rbox(bw + 0.08, 0.04, deep, 0.008, housing, 0, r * fy, 0, g); box(bw + 0.08, 0.012, 0.012, glow(neon), 0, r * fy + 0.02, deep / 2 + 0.006, g); }
  for (let s2 = 0; s2 <= ns; s2++) rbox(0.04, bh + 0.04, deep, 0.008, housing, (s2 - ns / 2) * fx, bh / 2, 0, g);
  box(bw + 0.1, bh - 0.01, 0.03, '#0d0c22', 0, bh / 2, -deep / 2, g);   // back wall not flush with the top and bottom boards
  for (let r = 0; r < num; r++) for (let s2 = 0; s2 < ns; s2++) { const b = blob(neon, 0.55, 0.1); b.position.set((s2 - (ns - 1) / 2) * fx, r * fy + 0.1, deep / 2 - 0.12); g.add(b); }
  const kinds = o.models || M.WEAPONS3D, cols = o.colors || PAL.rarity;
  const spots = [];
  for (let r = 0; r < num; r++) for (let s2 = 0; s2 < ns; s2++) spots.push({ p: V((s2 - (ns - 1) / 2) * fx, (num - 1 - r) * fy + fy * 0.45, 0.02), kind: kinds[(r * ns + s2) % kinds.length], c: cols[Math.floor(hash((r * ns + s2) * 1.37 + 2) * cols.length)], mu: (o.pattern || [null, 'gradient', 'camo', 'net', 'hardened'])[(r * 3 + s2 * 2) % (o.pattern || [0, 0, 0, 0, 0]).length] });
  const groups = {}; spots.forEach((P, i) => (groups[P.kind + '|' + (P.mu || '')] ||= []).push(i));   // one instance group per model and paint pattern
  const LENGTH = { ak: 0.94, awp: 1.22, pistol: 0.22, smg: 0.47, karambit: 0.6, bayonet: 0.43, flip: 0.37, butterfly: 0.4 };
  const sets = Object.entries(groups).map(([key, idx]) => { const [kind, mu] = key.split('|'); const I = M.instances(kind, idx.length, { pattern: mu || undefined, rep: 3 }); idx.forEach((i, n) => I.color(n, mu ? '#ffffff' : spots[i].c)); I.done(); g.add(I.g); return { I, idx, sk: Math.min(1.6, fx * 0.82 / (LENGTH[kind] || 0.8)) }; });
  const border = new THREE.Group(); g.add(border);
  const rw = fx * 0.94, rh = fy * 0.84;
  for (const [w, h, x, y] of [[rw, 0.025, 0, rh / 2], [rw, 0.025, 0, -rh / 2], [0.025, rh, -rw / 2, 0], [0.025, rh, rw / 2, 0]]) box(w, h, 0.02, glow(PAL.gold), x, y, deep / 2 + 0.02, border);
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), P = V();
  const B = { g, width: bw, height: bh, n: spots.length };
  B.set = (t, share = 1, highlight = -1, kH = 0) => {
    const n = spots.length;
    for (const { I, idx, sk } of sets) { idx.forEach((i, m) => {
      const k = i < share * n ? back(clamp((share * n - i) / 1.5)) : 0;
      E.set(0, 0.35 + Math.sin(t * 0.8 + i) * 0.12, 0); Q.setFromEuler(E);
      P.copy(spots[i].p); P.y += Math.sin(t * 1.5 + i * 1.3) * 0.012;
      S.setScalar(Math.max(1e-4, k * sk)); M4.compose(P, Q, S); I.set(m, M4);
    }); I.done(); }
    border.visible = highlight >= 0 && kH > 0;
    if (border.visible) { border.position.copy(spots[highlight].p); border.position.z = 0; border.scale.setScalar(back(kH)); }
  };
  B.set(0, 1);
  return B;
}
// crowd: many real karambits (or other models) in rows going into the depth
export function qty(o = {}) {
  const g = new THREE.Group(), kind = o.model || 'karambit', nx = o.nx || 9, nz = o.nz || 14, start = o.gap || 0.55;
  const n = nx * nz, cols = o.colors || ['#5a8cff', '#e0b04a', '#9a78e8', '#e8ecf4', '#ff7a5a'];
  const I = M.instances(kind, n, { pattern: o.pattern || 'hardened', rep: 2.5, tint: 'blade' });
  const pos = [];
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { pos.push(V((x - (nx - 1) / 2) * start + (z % 2) * start * 0.5, z * 0.12, -z * start)); I.color(pos.length - 1, cols[Math.floor(hash(pos.length * 2.3) * cols.length)]); }
  g.add(I.g);
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), S = V(), P = V();
  const B = { g, n };
  B.set = (t, share = 1) => {
    pos.forEach((p, i) => {
      const row = Math.floor(i / nx), k = back(clamp((share * nz - row) / 1.2));
      E.set(0.25, Math.sin(t * 0.9 + i * 0.7) * 0.5, -0.4 + Math.sin(t + i) * 0.1); Q.setFromEuler(E);
      P.copy(p); P.y += Math.sin(t * 1.6 + i * 0.9) * 0.04;
      S.setScalar(Math.max(1e-4, k * (o.size || 0.8))); M4.compose(P, Q, S); I.set(i, M4);
    });
    I.done();
  };
  B.set(0, 1);
  return B;
}
// ---------- Market wall: tiles with weapon icons and prices (a "MARKET" screen) ----------
// o.entries: [{ model, color, price, paintpattern }], o.columns, o.title
export function marketwall(o = {}) {
  const g = new THREE.Group(), E = o.entries, ns = o.columns || 3, num = Math.ceil(E.length / ns), kw = o.tile || 0.62, kh = kw * 0.78, gap = 0.06;
  const bw = ns * (kw + gap) + gap, bh = num * (kh + gap) + gap;
  rbox(bw + 0.12, bh + 0.12, 0.12, 0.02, phong('#121426', 0.02, 30), 0, bh / 2, -0.06, g);
  box(bw + 0.14, 0.02, 0.02, glow(o.neon || '#3aa8ff'), 0, bh + 0.07, 0.01, g);
  const title = panel(1024, 200, bw * 0.9, { transparent: true }); title.mesh.position.set(0, bh + 0.32, 0.02); g.add(title.mesh);
  title.draw(1, (c, w, h) => { center(c, o.title || 'MARKET', w / 2, 30, 20, '#7fd4ff', 'rgba(20,80,160,0.6)'); });
  const tiles = E.map((e, i) => {
    const r = Math.floor(i / ns), s2 = i % ns, k = new THREE.Group();
    k.position.set((s2 - (ns - 1) / 2) * (kw + gap), bh - gap - kh / 2 - r * (kh + gap), 0.02); g.add(k);
    const color = new THREE.Color(e.color);
    rbox(kw, kh, 0.04, 0.012, phong('#1a1830', 0.02, 30), 0, 0, 0, k);
    const T = panel(256, 200, kw - 0.03); T.mesh.position.z = 0.021; k.add(T.mesh);
    T.draw(1, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#15142a'); gr.addColorStop(1, '#' + color.clone().multiplyScalar(0.45).getHexString()); c.fillStyle = gr; c.fillRect(0, 0, w, h);
      M.drawIcon(c, e.model, { lacquer: e.color, pattern: e.paintpattern, grip: e.grip, rep: 2.5 }, 10, 8, w - 20, 110);
      const price = e.price || '$' + Math.round(100 + hash(i * 3.3) * 900);
      center(c, price, w / 2, 132, 6, '#ffd447', 'rgba(0,0,0,0.6)');
      c.fillStyle = e.color; c.fillRect(0, h - 12, w, 12);
    });
    const sheen = blob(e.color, kw * 1.3, 0); sheen.position.z = 0.05; k.add(sheen);
    return { k, sheen };
  });
  const B = { g, width: bw, height: bh + 0.5 };
  // set(t, share, highlight, kH): tiles appear one after another, one lights up
  B.set = (t, share = 1, highlight = -1, kH = 0) => {
    tiles.forEach((K2, i) => { const k = back(clamp((share * tiles.length - i) / 1.5)); K2.k.scale.setScalar(Math.max(1e-4, k)); K2.sheen.material.opacity = i === highlight ? 0.5 * kH : 0; K2.k.position.z = 0.02 + (i === highlight ? 0.08 * kH : 0); });
  };
  B.set(0, 1);
  return B;
}
export { pixelText3D };
