// Pixel graphics: weapon and knife sprites, paint patterns, voxel models made from them and 3D pixel numbers.
// All shapes are our own rough silhouettes (no third-party graphics).
import { THREE, canvasTex, hash, clamp, back, easeOut, FRAME } from './core.js';
import { G, glyph } from './font.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// ---------- Sprites as rectangle lists: [color, x, y, w, h]; k = main color (rarity), d = dark metal, b = blade, w = wood/accent ----------
const R = (...l) => l;
export const SPRITES = {
  ak: { w: 30, h: 11, r: R(['k', 0, 2, 3, 3], ['k', 3, 2, 4, 2], ['k', 1, 5, 2, 1], ['k', 7, 1, 11, 3], ['w', 18, 2, 5, 2], ['d', 23, 2, 7, 1], ['d', 28, 1, 1, 1], ['d', 10, 4, 2, 3], ['d', 9, 6, 2, 1], ['d', 14, 4, 2, 2], ['d', 15, 6, 2, 2], ['d', 16, 8, 2, 2], ['d', 17, 10, 1, 1]) },
  awp: { w: 36, h: 10, r: R(['k', 0, 3, 3, 4], ['k', 3, 3, 6, 2], ['k', 3, 5, 2, 1], ['k', 9, 3, 12, 2], ['d', 11, 0, 10, 2], ['d', 10, 0, 1, 1], ['d', 21, 0, 1, 1], ['d', 15, 2, 2, 1], ['d', 21, 3, 15, 1], ['d', 12, 5, 2, 3], ['d', 11, 7, 2, 1], ['d', 17, 5, 2, 2], ['k', 21, 4, 3, 1]) },
  pistol: { w: 15, h: 10, r: R(['k', 0, 1, 14, 3], ['d', 14, 2, 1, 1], ['d', 2, 4, 9, 1], ['k', 1, 5, 3, 5], ['k', 2, 4, 2, 1], ['d', 5, 5, 4, 1], ['d', 8, 6, 1, 1]) },
  smg: { w: 21, h: 12, r: R(['d', 0, 2, 4, 1], ['d', 0, 3, 1, 2], ['k', 4, 1, 12, 3], ['d', 16, 2, 5, 1], ['d', 6, 4, 2, 3], ['d', 5, 6, 2, 1], ['k', 10, 4, 2, 7], ['k', 12, 1, 2, 1]) },
  bayonet: { w: 22, h: 6, r: R(['k', 0, 1, 7, 3], ['d', 1, 2, 5, 1], ['d', 7, 0, 1, 6], ['b', 8, 1, 12, 2], ['b', 8, 3, 9, 1], ['b', 20, 2, 1, 1], ['b', 20, 1, 1, 1], ['b', 21, 2, 1, 1]) },
  butterfly: { w: 22, h: 6, r: R(['k', 0, 1, 8, 1], ['k', 0, 3, 8, 1], ['d', 8, 1, 1, 3], ['b', 9, 2, 11, 1], ['b', 9, 1, 9, 1], ['b', 20, 2, 1, 1], ['k', 0, 2, 1, 1]) },
  huntsman: { w: 22, h: 7, r: R(['k', 0, 2, 7, 3], ['d', 7, 1, 1, 5], ['b', 8, 2, 11, 2], ['b', 8, 4, 10, 1], ['b', 19, 2, 2, 1], ['b', 21, 1, 1, 1], ['b', 16, 1, 3, 1]) },
};
// the karambit is computed (curved blade, ring)
SPRITES.karambit = (() => {
  const w = 20, h = 16, px = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const cx = x + 0.5, cy = y + 0.5;
    const dRing = Math.hypot(cx - 3.5, cy - 12.5);
    if (dRing > 1.3 && dRing < 3.0) { px.push(['d', x, y, 1, 1]); continue; }
    // grip: segment (5,10.5) -> (9.5,6.5)
    const ax = 5.2, ay = 10.6, bx = 9.6, by = 6.4, t = clamp(((cx - ax) * (bx - ax) + (cy - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2));
    if (Math.hypot(cx - (ax + t * (bx - ax)), cy - (ay + t * (by - ay))) < 1.35) { px.push(['k', x, y, 1, 1]); continue; }
    // blade: crescent between two circles
    const inA = Math.hypot(cx - 11.5, cy - 10.5) < 8.2, inB = Math.hypot(cx - 10.2, cy - 12.2) < 6.6;
    if (inA && !inB && cx > 9 && cy < 11.5) px.push(['b', x, y, 1, 1]);
  }
  return { w, h, r: px };
})();
export const WEAPONS = ['ak', 'awp', 'pistol', 'smg'], KNIFE = ['karambit', 'bayonet', 'butterfly', 'huntsman'];

const RASTER = {};
export function raster(name) {
  if (RASTER[name]) return RASTER[name];
  const S = SPRITES[name], g = Array.from({ length: S.h }, () => Array(S.w).fill(null));
  for (const [c, x, y, w, h] of S.r) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (j < S.h && i < S.w) g[j][i] = c;
  return RASTER[name] = { w: S.w, h: S.h, g };
}
const DARK = { d: '#2b2f3f', b: '#dfe7f2', w: '#8a5a2b' };
// draw a sprite into a canvas. color = main color, o.plain draws everything in color (silhouette)
export function drawSprite(ctx, name, x, y, cell, color, o = {}) {
  const { w, h, g } = raster(name);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = g[j][i]; if (!c) continue;
    let col = o.plain ? color : (c === 'k' ? color : (o.colors?.[c] || DARK[c]));
    ctx.fillStyle = col; ctx.fillRect(x + i * cell, y + j * cell, cell, cell);
    if (!o.flat) { ctx.fillStyle = 'rgba(255,255,255,0.18)'; if (!g[j - 1]?.[i]) ctx.fillRect(x + i * cell, y + j * cell, cell, Math.max(1, cell * 0.25)); }
  }
}
export const spriteSize = name => { const { w, h } = raster(name); return [w, h]; };

// ---------- Paint patterns (FINISH row) ----------
// Case hardened, as known from shooter game skins: tempered steel with soft patches of gold, purple and blue.
// blue 0..1 = share of blue (in such games the pattern number decides it; "Blue Gem" means almost all blue).
const vnoise = (x, y, s) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const h = (a, b) => hash(a * 157.1 + b * 311.7 + s * 13.3);
  return (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) + (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v; };
const fbm = (x, y, s) => { let a = 0, f = 1, amp = 0.55; for (let o = 0; o < 5; o++) { a += amp * vnoise(x * f, y * f, s + o * 7); f *= 2.1; amp *= 0.5; } return a / 1.05; };
export function hardened(ctx, x0, y0, w, h, seed = 1, blue = 0.35) {
  const id = ctx.createImageData(w, h), C = { steel: [168, 174, 186], bright: [210, 214, 222], gold: [214, 168, 62], bronze: [160, 104, 48], purple: [104, 64, 170], blue: [34, 74, 204], deep: [16, 36, 128] };
  const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t), st = (a, b, t) => Math.min(1, Math.max(0, (t - a) / (b - a)));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const n = fbm(i / w * 5, j / h * 5, seed), m = fbm(i / w * 2.4 + 9, j / h * 2.4, seed + 3), f = fbm(i / w * 14, j / h * 14, seed + 9);
    let c = mix(C.steel, C.bright, st(0.45, 0.8, f) * 0.5);                        // steel with a fine brushed finish
    c = mix(c, C.gold, st(0.5, 0.36, n));                                          // golden patches
    c = mix(c, C.bronze, st(0.3, 0.2, n) * 0.7);
    const b = st(1 - blue - 0.08, 1 - blue + 0.08, m * 0.7 + n * 0.45);           // blue field, share via blue
    c = mix(c, C.purple, st(0.0, 0.35, b) * (1 - st(0.6, 1, b)) * 0.8);              // purple at the edge of the blue
    c = mix(c, C.blue, st(0.3, 0.75, b));
    c = mix(c, C.deep, st(0.7, 1, b) * st(0.45, 0.75, n));
    const k = (j * w + i) * 4; id.data[k] = c[0]; id.data[k + 1] = c[1]; id.data[k + 2] = c[2]; id.data[k + 3] = 255;
  }
  ctx.putImageData(id, x0, y0);
}
export const PATTERN = ['gradient', 'camo', 'red', 'hardened', 'bluegem', 'scratches', 'net'];
export function drawPattern(ctx, name, x, y, w, h, seed = 1) {
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  if (name === 'gradient') { const g = ctx.createLinearGradient(x, y, x, y + h); g.addColorStop(0, '#ffd23f'); g.addColorStop(0.45, '#ff5fa2'); g.addColorStop(1, '#8a3cff'); ctx.fillStyle = g; ctx.fillRect(x, y, w, h); }
  else if (name === 'camo') { ctx.fillStyle = '#6b7a2e'; ctx.fillRect(x, y, w, h); const c = ['#4a5520', '#8c9a45', '#3a4418', '#a3b060']; for (let i = 0; i < 40; i++) { ctx.fillStyle = c[i % 4]; const s = 4 + hash(i * 3 + seed) * 10; ctx.fillRect(x + hash(i + seed) * w, y + hash(i * 7 + seed) * h, s, s * 0.8); } }
  else if (name === 'red') { ctx.fillStyle = '#c8202c'; ctx.fillRect(x, y, w, h); for (let i = 0; i < 60; i++) { ctx.fillStyle = hash(i + seed) > 0.5 ? '#e0353f' : '#a3161f'; ctx.fillRect(x + hash(i * 3.1 + seed) * w, y + hash(i * 5.3 + seed) * h, 3, 3); } }
  else if (name === 'hardened' || name === 'bluegem') hardened(ctx, x, y, w, h, seed, name === 'bluegem' ? 0.8 : 0.35);
  else if (name === 'scratches') { ctx.fillStyle = '#9aa0ac'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5; for (let i = 0; i < 14; i++) { ctx.beginPath(); ctx.moveTo(x, y + hash(i + seed) * h); ctx.lineTo(x + w, y + hash(i * 3 + seed) * h); ctx.stroke(); } }
  else if (name === 'net') { ctx.fillStyle = '#8c1d24'; ctx.fillRect(x, y, w, h); ctx.strokeStyle = '#1a0a0c'; ctx.lineWidth = 2; for (let i = 0; i < 8; i++) { ctx.beginPath(); ctx.moveTo(x + w / 2, y + h / 2); ctx.lineTo(x + w / 2 + Math.cos(i) * w, y + h / 2 + Math.sin(i) * h); ctx.stroke(); } for (let r = 8; r < w; r += 10) { ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, r, 0, 7); ctx.stroke(); } }
  ctx.restore();
}

// ---------- Voxel model from a sprite ----------
// Returns a geometry with color attributes: k = white (tinted via instance or material color), d/b/w fixed.
const VOX = {};
export function voxelGeo(name, cell = 0.03, depth = 2) {
  const key = name + cell + depth; if (VOX[key]) return VOX[key];
  const { w, h, g } = raster(name), parts = [];
  const color = { k: new THREE.Color('#ffffff'), d: new THREE.Color('#3a3f52'), b: new THREE.Color('#d7e0ee'), w: new THREE.Color('#9a6634') };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const c = g[j][i]; if (!c) continue;
    const d = c === 'k' ? depth : Math.max(1, depth - (c === 'b' ? 1 : 0));
    const b = new THREE.BoxGeometry(cell, cell, cell * d);
    b.translate((i - w / 2 + 0.5) * cell, (h / 2 - j - 0.5) * cell, 0);
    const n = b.attributes.position.count, col = new Float32Array(n * 3);
    for (let v = 0; v < n; v++) color[c].toArray(col, v * 3);
    b.setAttribute('color', new THREE.BufferAttribute(col, 3)); b.deleteAttribute('uv');
    parts.push(b);
  }
  const m = mergeGeometries(parts); parts.forEach(t => t.dispose());
  return VOX[key] = m;
}
export const voxelMat = (o = {}) => new THREE.MeshLambertMaterial({ vertexColors: true, emissive: new THREE.Color(o.glowing || '#000000') });
export function voxelModel(name, color, o = {}) {
  const m = new THREE.Mesh(voxelGeo(name, o.cell || 0.03, o.depth || 2), voxelMat(o));
  m.material.color.set(color); return m;
}

// ---------- Numbers and text as 3D pixels (golden "1 / 400" style) ----------
const pixGeo = new THREE.BoxGeometry(1, 1, 1);
export function pixelText3D(text, o = {}) {
  const cell = o.cell || 0.06, depth = o.depth || 1.4, gap = 0.9, cells = [];
  let cx = 0;
  [...text.toUpperCase()].forEach((ch, gi) => {
    const gl = glyph(ch);
    if (gl.rows) for (let r = 0; r < 7; r++) for (let c = 0; c < gl.w; c++) if (gl.rows[r][c + gl.l] === '#') cells.push([cx + c, 6 - r, gi]);
    cx += gl.w + 1;
  });
  const width = (cx - 1) * cell;
  const mat = new THREE.MeshPhongMaterial({ color: o.color || '#ffc21a', emissive: new THREE.Color(o.color || '#ffc21a').multiplyScalar(o.glowing ?? 0.35), shininess: 60, specular: '#fff3c0' });
  const im = new THREE.InstancedMesh(pixGeo, mat, cells.length);
  const g = new THREE.Group(); g.add(im); FRAME.texts.push(im);   // text area for subtitles and framing
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3();
  const B = { g, width, height: 7 * cell };
  // set(t, t0): every character pops up one after another with overshoot
  B.set = (t, t0 = -1e9) => {
    cells.forEach(([x, y, gi], i) => {
      const k = back((t - t0 - gi * 0.05) / 0.3);
      P.set((x + 0.5) * cell - width / 2, (y + 0.5) * cell - 3.5 * cell, 0);
      S.set(cell * gap * k, cell * gap * k, cell * depth * k);
      M4.compose(P, Q, S.set(Math.max(1e-4, S.x), Math.max(1e-4, S.y), Math.max(1e-4, S.z))); im.setMatrixAt(i, M4);
    });
    im.instanceMatrix.needsUpdate = true;
  };
  B.set(1e9);
  return B;
}
