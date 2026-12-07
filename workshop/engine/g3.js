// Hero objects for a film about a game texture pack. Everything in our own look, no game textures.
// Reusable: voxelIsland, pixelFrame, pictureFrame, ledDisplay, pcTower, monitor, keyboard, desk, chair,
// tube (progress), beacon, globe, magnifier, cameraCone, gamerRoom, serverHall, tileWall.
import { THREE, clamp, lerp, ease, easeOut, back, pulse, hash, V } from './core.js';
import * as K from './core.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { drawText, textCells } from './font.js';

const RB = {};
const rgeo = (w, h, d, r, s = 2) => RB[[w, h, d, r, s].join()] ||= new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
const part = (w, h, d, r, m, x, y, z, p) => { const b = new THREE.Mesh(rgeo(w, h, d, r), m); b.position.set(x, y, z); p.add(b); return b; };
const phong = (c, sh = 30, o = {}) => new THREE.MeshPhongMaterial({ color: c, shininess: sh, specular: '#333844', ...o });
const glow = c => new THREE.MeshBasicMaterial({ color: c, toneMapped: false });
const canvas = (w, h, fn) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; const c = cv.getContext('2d'); fn(c, w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.cv = cv; t.c = c; return t; };
const shadow = (o, lit = true) => { o.traverse(m => { if (m.isMesh) { m.castShadow = lit; m.receiveShadow = true; } }); return o; };

// ================= Voxel island =================
// Hill with a cliff and a waterfall, beach, trees. Own colors, blocks with slightly rounded edges (no game look).
// set({ grow: 0..1, cut: z limit in blocks (everything in front of it hidden) }), water(t) makes the waterfall run.
export const VOX = { grass: '#62b04a', grass2: '#4f9a3c', earth: '#7a5434', stone: '#80848f', sand: '#e0c98c', wood: '#6a4529', foliage: '#3c8a3a', foliage2: '#2f7531', brook: '#58b8f0' };
export function voxelIsland(o = {}) {
  const N = o.n || 22, b = o.block || 0.25, seed = o.seed || 3, zc = Math.round(N * 0.55), xw = Math.round(N * 0.42);
  const height = (x, z) => {
    const dx = (x - N * 0.36) / (N * 0.3), dz = (z - N * 0.34) / (N * 0.3);
    let h = 2.2 + 8 * Math.exp(-(dx * dx + dz * dz)) + (hash(x * 13.1 + z * 7.7 + seed) - 0.5) * 0.9;
    if (z >= zc) h = Math.min(h, 3.2);                                           // cliff: flat meadow in front of it
    const rim = Math.min(x, z, N - 1 - x, N - 1 - z); if (rim < 3) h = Math.min(h, 1 + rim * 0.55);
    return Math.max(1, Math.round(h));
  };
  const bl = [];   // [x, y, z, typ]
  const H = []; for (let x = 0; x < N; x++) { H[x] = []; for (let z = 0; z < N; z++) H[x][z] = height(x, z); }
  for (let x = 0; x < N; x++) for (let z = 0; z < N; z++) {
    const h = H[x][z], rim = Math.min(x, z, N - 1 - x, N - 1 - z), sand = h <= 2 && rim < 4, brook = x === xw && z >= zc && h > 1;
    for (let y = 0; y < h; y++) bl.push([x, y, z, y === h - 1 ? (brook ? 'brook' : sand ? 'sand' : 'grass') : y >= h - 3 ? (sand ? 'sand' : 'earth') : 'stone']);
  }
  // trees on grass, not at the brook
  const trees = [[3, 4], [6, 2], [14, 5], [16, 9], [4, 9], [17, 14], [2, 13]].map(([x, z]) => [Math.min(N - 4, x), Math.min(N - 4, z)]);
  for (const [x, z] of trees) {
    if (x === xw || H[x][z] < 3) continue; const y0 = H[x][z];
    for (let y = 0; y < 3; y++) bl.push([x, y0 + y, z, 'wood']);
    for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++) for (let y = 2; y < 4; y++) if (!(dx === 0 && dz === 0 && y === 2)) bl.push([x + dx, y0 + y, z + dz, (dx + dz + y) % 2 ? 'foliage' : 'foliage2']);
    bl.push([x, y0 + 4, z, 'foliage']);
  }
  const geo = new RoundedBoxGeometry(b * 0.985, b * 0.985, b * 0.985, 1, b * 0.07);
  const mat = new THREE.MeshPhongMaterial({ shininess: 12, specular: '#2a2a2a' });
  const im = new THREE.InstancedMesh(geo, mat, bl.length); im.castShadow = im.receiveShadow = true;
  const g = new THREE.Group(); g.add(im);
  const pos = ([x, y, z]) => V((x - N / 2 + 0.5) * b, (y + 0.5) * b, (z - N / 2 + 0.5) * b);
  const col = new THREE.Color();
  bl.forEach((B, i) => { col.set(VOX[B[3]]).offsetHSL(0, 0, (hash(i * 1.37 + seed) - 0.5) * 0.07); im.setColorAt(i, col); });
  // order for growing: from bottom to top, slightly mixed within a layer
  const rank = bl.map((B, i) => [B[1] + hash(i * 3.1) * 0.9, i]).sort((a, c) => a[0] - c[0]); const R = new Array(bl.length); rank.forEach(([, i], k) => R[i] = k);
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
  let old = '';
  const B = { g, im, N, b, H, zc, xw, blocks: bl, pos, width: N * b };
  B.set = (o2 = {}) => {
    const w = o2.grow ?? 1, sc = o2.cut ?? 1e9, key = w.toFixed(4) + '|' + sc;
    if (B.fall) B.fall.visible = w >= 0.999 && sc > 1e8;
    if (key === old) return; old = key;
    const f = w * (bl.length + 40);
    bl.forEach((Bk, i) => { let k = clamp((f - R[i]) / 40); if (Bk[2] > sc) k = 0; const s = Math.max(1e-4, k < 1 ? back(k) : 1); M4.compose(pos(Bk).add(V(0, (1 - Math.min(1, k)) * b * 1.5, 0)), Q, S.set(s, s, s)); im.setMatrixAt(i, M4); });
    im.instanceMatrix.needsUpdate = true;
  };
  B.set();
  // water all around
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(N * b * 4, N * b * 4), new THREE.MeshPhongMaterial({ color: '#2a6fb8', shininess: 120, specular: '#bfe4ff', transparent: true, opacity: 0.88 }));
  sea.rotation.x = -Math.PI / 2; sea.position.y = 1.35 * b; sea.receiveShadow = true; g.add(sea); B.sea = sea;
  // waterfall: strip surface in front of the cliff, spray at the bottom
  const top = H[xw][zc - 1], fallH = (top - 3) * b;
  const fallG = new THREE.Group(); g.add(fallG);
  const fallTex = canvas(32, 128, (c, w, h) => { for (let y = 0; y < h; y += 4) { c.fillStyle = ['#3a8fd0', '#2a78c0', '#5aa8e0', '#2a6ab0'][(y / 4 + (y * 7) % 3) % 4]; c.fillRect(0, y, w, 4); } for (let i = 0; i < 40; i++) { c.fillStyle = 'rgba(220,240,255,0.55)'; c.fillRect(hash(i) * w, hash(i * 3) * h, 3, 10); } });
  fallTex.wrapS = fallTex.wrapT = THREE.RepeatWrapping; fallTex.magFilter = THREE.NearestFilter; fallTex.repeat.set(1, Math.max(1, fallH / b));
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(b * 0.9, fallH + b * 0.3), new THREE.MeshBasicMaterial({ map: fallTex, transparent: true, opacity: 0.92, color: '#a8c4e0' }));
  const fp = pos([xw, 3 + (top - 3) / 2 - 0.5, zc - 0.5]); fall.position.set(fp.x, fp.y + b * 0.15, fp.z + 0.012); fallG.add(fall); fall.userData.noDepth = false;
  const spray = []; for (let i = 0; i < 10; i++) { const m = new THREE.Mesh(rgeo(b * 0.22, b * 0.22, b * 0.22, 0.01), new THREE.MeshPhongMaterial({ color: '#d8ecff', emissive: '#2a4a60' })); fallG.add(m); spray.push(m); }
  const gp = pos([xw, 3, zc]);
  B.water = t => { fallTex.offset.y = t * 1.6; spray.forEach((m, i) => { const u = (t * 0.9 + hash(i)) % 1; m.position.set(gp.x + (hash(i * 5) - 0.5) * b * 0.9, gp.y - b * 0.3 + Math.sin(u * Math.PI) * b * 0.5, gp.z - b * 0.2 + u * b * 0.8); m.scale.setScalar(1 - u * 0.7); }); };
  B.water(0);
  B.fall = fallG;
  B.top = x => (z => pos([x, H[x][z], z]));   // top edge of a column
  return B;
}

// sky for the voxel world: dusk, as a background texture
export function duskSky() {
  return canvas(16, 512, (c, w, h) => { const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#1a1a4a'); g.addColorStop(0.45, '#6a3f86'); g.addColorStop(0.72, '#e2746a'); g.addColorStop(0.86, '#ffb070'); g.addColorStop(1, '#ffd49a'); c.fillStyle = g; c.fillRect(0, 0, w, h); });
}
export function skyDome(r = 60) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 32, 16), new THREE.MeshBasicMaterial({ map: duskSky(), side: THREE.BackSide, fog: false, depthWrite: false }));
  m.userData.noDepth = true; return m;
}
export function duskLight(g, o = {}) {
  g.add(new THREE.HemisphereLight('#8a7cc8', '#2a1c30', o.hemi ?? 0.9));
  const sun = new THREE.DirectionalLight('#ffb27a', o.sun ?? 2.6); sun.position.set(-7, 4.5, 3); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); const sc = sun.shadow.camera; sc.left = sc.bottom = -5; sc.right = sc.top = 5; sc.near = 0.5; sc.far = 25; sun.shadow.bias = -0.0008; sun.shadow.normalBias = 0.02;
  g.add(sun, sun.target); return sun;
}

// ================= Pixel picture =================
// Renders a voxel island from a fixed view at px × px pixels (like a game screenshot in a small format).
export function pixelFrame(o = {}) {
  const px = o.px || 128, R = K.renderer, sc = new THREE.Scene();
  sc.background = duskSky();
  const I = voxelIsland(o.island || {}); sc.add(I.g); I.water(0.3);
  duskLight(sc, { sun: 2.4, hemi: 1.1 });
  const cam = new THREE.PerspectiveCamera(o.fov || 50, 1, 0.1, 100); cam.position.set(...(o.from || [2.6, 2.4, 5.2])); cam.lookAt(...(o.to || [-0.6, 1.0, -0.6]));
  const rt = new THREE.WebGLRenderTarget(px, px, { type: THREE.UnsignedByteType });
  const oldRT = R.getRenderTarget(), oldSh = R.shadowMap.enabled; R.shadowMap.enabled = true;
  R.setRenderTarget(rt); R.clear(); R.render(sc, cam);
  const p = new Uint8Array(px * px * 4); R.readRenderTargetPixels(rt, 0, 0, px, px, p);
  R.setRenderTarget(oldRT); R.shadowMap.enabled = oldSh; rt.dispose();
  const gamma = v => Math.round(255 * Math.pow(v / 255, 1 / 2.2));
  const tex = canvas(px, px, (c) => { const id = c.createImageData(px, px); for (let y = 0; y < px; y++) for (let x = 0; x < px; x++) { const i = ((px - 1 - y) * px + x) * 4, j = (y * px + x) * 4; id.data[j] = gamma(p[i]); id.data[j + 1] = gamma(p[i + 1]); id.data[j + 2] = gamma(p[i + 2]); id.data[j + 3] = 255; } c.putImageData(id, 0, 0); });
  tex.magFilter = THREE.NearestFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true;
  return tex;
}

// ================= Picture frame =================
// Gold frame with a profile (cove, bead), mat, glass with reflection, optionally on a base. set(t) makes the glass shimmer.
export function pictureFrame(frameTex, o = {}) {
  const g = new THREE.Group(), s = o.size || 0.8, r = s * 0.16, gold = phong('#a87c2a', 40, { specular: '#6a5430', emissive: '#0a0601' });   // the frame used to shine almost white
  const profile = (w, h) => { const sh = new THREE.Shape(); sh.moveTo(-w / 2 - r, -h / 2 - r); sh.lineTo(w / 2 + r, -h / 2 - r); sh.lineTo(w / 2 + r, h / 2 + r); sh.lineTo(-w / 2 - r, h / 2 + r); sh.closePath();
    const hole = new THREE.Path(); hole.moveTo(-w / 2, -h / 2); hole.lineTo(-w / 2, h / 2); hole.lineTo(w / 2, h / 2); hole.lineTo(w / 2, -h / 2); hole.closePath(); sh.holes.push(hole); return sh; };
  const outer = new THREE.Mesh(new THREE.ExtrudeGeometry(profile(s, s), { depth: 0.05, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.025, bevelSegments: 3 }), gold); outer.position.z = -0.02; g.add(outer);
  const inner = new THREE.Mesh(new THREE.ExtrudeGeometry(profile(s * 0.94, s * 0.94).holes.length ? (() => { const sh = new THREE.Shape(); const w = s + r * 0.5; sh.moveTo(-w / 2, -w / 2); sh.lineTo(w / 2, -w / 2); sh.lineTo(w / 2, w / 2); sh.lineTo(-w / 2, w / 2); sh.closePath(); const l = new THREE.Path(); const v = s * 0.97; l.moveTo(-v / 2, -v / 2); l.lineTo(-v / 2, v / 2); l.lineTo(v / 2, v / 2); l.lineTo(v / 2, -v / 2); l.closePath(); sh.holes.push(l); return sh; })() : null,
    { depth: 0.02, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2 }), phong('#8a6420', 60, { specular: '#ffe9a0' })); inner.position.z = 0.0; g.add(inner);
  const frame = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: frameTex, toneMapped: false, color: o.bright ?? '#b4b4b4' })); frame.position.z = -0.015; g.add(frame); K.FRAME.texts.push(frame); frame.userData.framearea = true;   // picture area: the subtitle moves out of its way
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshPhongMaterial({ color: '#ffffff', transparent: true, opacity: 0.08, shininess: 200, specular: '#ffffff', depthWrite: false })); glass.position.z = 0.012; glass.userData.noDepth = true; g.add(glass);
  const shine = new THREE.Mesh(new THREE.PlaneGeometry(s * 0.25, s * 1.6), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.045, depthWrite: false, blending: THREE.AdditiveBlending }));
  shine.rotation.z = -0.6; shine.position.z = 0.014; shine.userData.noDepth = true;
  const clip = [new THREE.Plane(V(1, 0, 0), s / 2), new THREE.Plane(V(-1, 0, 0), s / 2), new THREE.Plane(V(0, 1, 0), s / 2), new THREE.Plane(V(0, -1, 0), s / 2)];
  K.renderer.localClippingEnabled = true; g.add(shine);
  const B = { g, s, frame };
  B.set = t => { shine.position.x = ((t * 0.35) % 2.4 - 1.2) * s; shine.updateMatrixWorld(); shine.material.clippingPlanes = clip.map(p => p.clone().applyMatrix4(g.matrixWorld)); };
  return B;
}

// ================= LED display (like the signs in the reference) =================
// Dark casing, red light bars at the top and bottom, pixel font on grid glass. set(lines) with 1–2 lines.
export function ledDisplay(o = {}) {
  const char = o.char || 12, cell = 8, padX = 6 * cell, lines = o.lines || 1;
  const W = (char * 6 - 1) * cell + padX * 2, Hh = lines * 9 * cell + 4 * cell;
  const width = o.width || 2.2, height = width * Hh / W, color = o.color || '#ff3b2a', color2 = o.color2 || '#ffb347';
  const g = new THREE.Group();
  part(width + 0.16, height + 0.16, 0.14, 0.03, phong('#14151c', 40), 0, 0, -0.07, g);
  const tex = canvas(W, Hh, () => {}); tex.magFilter = THREE.LinearFilter;
  const area = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); area.position.z = 0.004; g.add(area); K.FRAME.texts.push(area);
  for (const s of [-1, 1]) { const l = part(width + 0.2, 0.035, 0.05, 0.012, glow(color), 0, s * (height / 2 + 0.11), 0.0, g); }
  let old = null;
  const B = { g, width, height };
  B.set = (txt, o2 = {}) => {
    const z = Array.isArray(txt) ? txt : [txt], key = z.join('|') + (o2.color || '');
    if (key === old) return; old = key; const c = tex.c;
    c.fillStyle = '#0b0507'; c.fillRect(0, 0, W, Hh);
    c.fillStyle = 'rgba(255,60,40,0.06)'; for (let x = 0; x < W; x += cell) for (let y = 0; y < Hh; y += cell) c.fillRect(x + 1, y + 1, cell - 2, cell - 2);   // grid
    z.forEach((s, i) => { const cs = i === 0 && z.length > 1 ? cell * 0.8 : cell; const fx = (W - textCells(s) * cs) / 2, fy = 2 * cell + i * 9 * cell + (cell - cs) * 3.5;
      drawText(c, s, fx, fy, cs, (o2.colors || [])[i] || (i === 0 && z.length > 1 ? color2 : (o2.color || color)), null); });
    tex.needsUpdate = true;
  };
  B.set(o.text || '');
  return B;
}

// ================= PC, monitor, keyboard, desk, chair =================
export function pcTower(o = {}) {
  const g = new THREE.Group(), w = 0.24, h = 0.48, d = 0.46, accent = o.light || '#5ff2ff', accent2 = o.light2 || '#ff4fd8';
  const casing = phong('#16171e', 60, { specular: '#556' });
  part(w, h, d, 0.02, casing, 0, h / 2, 0, g);
  // side glass with the insides (fans, graphics card) behind it
  const inner = new THREE.Group(); inner.position.set(w / 2, h / 2, 0); g.add(inner);
  const vent = []; for (let i = 0; i < 3; i++) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.055, 0.008, 8, 28), glow(i % 2 ? accent2 : accent)); r.rotation.y = Math.PI / 2; r.position.set(0.012, 0.15 - i * 0.13, -d / 2 + 0.08); inner.add(r); const leaf = part(0.006, 0.09, 0.012, 0.002, phong('#2a2c36'), 0.006, r.position.y, r.position.z, inner); vent.push(leaf); }
  part(0.012, 0.05, 0.28, 0.005, phong('#2a2c36', 50), 0.006, -0.05, 0.05, inner); part(0.004, 0.008, 0.26, 0.002, glow(accent), 0.014, -0.025, 0.05, inner);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(d * 0.86, h * 0.86), new THREE.MeshPhongMaterial({ color: '#8090c0', transparent: true, opacity: 0.18, shininess: 150, specular: '#ffffff', depthWrite: false }));
  glass.rotation.y = Math.PI / 2; glass.position.set(w / 2 + 0.02, h / 2, 0); glass.userData.noDepth = true; g.add(glass);
  // front: light strip and button
  part(0.012, h * 0.8, 0.008, 0.003, glow(accent), -0.07, h / 2, d / 2 + 0.003, g);
  const button = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.008, 16), glow('#ffffff')); button.rotation.x = Math.PI / 2; button.position.set(0.05, h - 0.05, d / 2 + 0.004); g.add(button);
  const B = { g, vent, shine: button };
  B.set = t => vent.forEach((b, i) => { b.rotation.x = t * (14 + i * 3); });
  return shadow(g) && B;
}
export function monitor(o = {}) {
  const g = new THREE.Group(), bw = o.width || 0.9, bh = bw * 9 / 16, px = o.px || 480;
  const border = phong('#101118', 70, { specular: '#556' });
  part(0.22, 0.015, 0.16, 0.006, border, 0, 0.0075, 0, g); part(0.04, 0.26, 0.03, 0.01, border, 0, 0.14, -0.03, g);
  const head = new THREE.Group(); head.position.set(0, 0.26 + bh / 2, 0); g.add(head);
  part(bw + 0.03, bh + 0.03, 0.035, 0.01, border, 0, 0, 0, head);
  const tex = canvas(px, Math.round(px * 9 / 16), () => {}); tex.magFilter = THREE.LinearFilter;
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: '#d0d0d0' })); screen.position.z = 0.0185; head.add(screen); K.FRAME.texts.push(screen);
  const light = new THREE.PointLight(o.light || '#6a8cff', o.strength ?? 1.0, 3.5, 1.6); light.position.set(0, 0, 0.5); head.add(light);
  let old = null;
  const B = { g, head, tex, light, bw, bh };
  B.draw = (key, fn) => { if (key === old) return; old = key; const c = tex.c, W = tex.cv.width, H = tex.cv.height; fn(c, W, H); tex.needsUpdate = true; };
  return shadow(g) && B;
}
export function keyboard(o = {}) {
  const g = new THREE.Group(), w = 0.5, d = 0.17;
  part(w, 0.025, d, 0.008, phong('#121318', 60), 0, 0.0125, 0, g);
  const kg = new THREE.BoxGeometry(0.026, 0.012, 0.026), n = [];
  for (let r = 0; r < 5; r++) for (let c = 0; c < 16; c++) n.push([(c - 7.5) * 0.029, (r - 2) * 0.03]);
  const im = new THREE.InstancedMesh(kg, phong('#22242e', 40), n.length); const M4 = new THREE.Matrix4();
  n.forEach(([x, z], i) => { M4.makeTranslation(x, 0.031, z); im.setMatrixAt(i, M4); }); g.add(im);
  const rgb = new THREE.Mesh(new THREE.PlaneGeometry(w - 0.02, d - 0.02), new THREE.MeshBasicMaterial({ map: canvas(128, 32, (c, W, H) => { const gr = c.createLinearGradient(0, 0, W, 0); ['#ff4fd8', '#7a5cff', '#5ff2ff', '#5cffb0'].forEach((f, i) => gr.addColorStop(i / 3, f)); c.fillStyle = gr; c.fillRect(0, 0, W, H); }), toneMapped: false, transparent: true, opacity: 0.55 }));
  rgb.rotation.x = -Math.PI / 2; rgb.position.y = 0.0262; g.add(rgb);
  const mouse = part(0.06, 0.03, 0.1, 0.015, phong('#121318', 70), w / 2 + 0.12, 0.015, 0.02, g); part(0.004, 0.006, 0.03, 0.002, glow('#ff4fd8'), w / 2 + 0.12, 0.031, 0.0, g);
  return { g };
}
export function desk(o = {}) {
  const g = new THREE.Group(), w = o.width || 1.6, d = o.depth || 0.75, h = 0.76;
  part(w, 0.045, d, 0.01, phong(o.color || '#1d1e26', 40), 0, h - 0.0225, 0, g);
  for (const s of [-1, 1]) part(0.06, h - 0.045, d * 0.8, 0.01, phong('#121318', 50), s * (w / 2 - 0.08), (h - 0.045) / 2, 0, g);
  part(w * 0.98, 0.01, 0.012, 0.004, glow(o.light || '#7a5cff'), 0, h - 0.035, d / 2 + 0.008, g);   // LED edge
  return shadow({ g, h }.g) && { g, h };
}
export function chair(o = {}) {
  const g = new THREE.Group(), f = phong(o.color || '#1a1b24', 25), a = phong(o.accent || '#c8323e', 30);
  part(0.5, 0.09, 0.5, 0.03, f, 0, 0.47, 0, g); part(0.08, 0.38, 0.08, 0.02, phong('#0c0c10', 60), 0, 0.23, 0, g);
  for (let i = 0; i < 5; i++) { const foot = part(0.3, 0.03, 0.05, 0.01, phong('#0c0c10', 60), 0, 0.04, 0, g); foot.rotation.y = i / 5 * Math.PI * 2; foot.translateX(0.15); }
  const backrest = new THREE.Group(); backrest.position.set(0, 0.52, -0.24); backrest.rotation.x = -0.12; g.add(backrest);
  part(0.48, 0.75, 0.09, 0.04, f, 0, 0.375, 0, backrest); part(0.1, 0.62, 0.095, 0.03, a, -0.14, 0.36, 0.001, backrest); part(0.1, 0.62, 0.095, 0.03, a, 0.14, 0.36, 0.001, backrest);
  part(0.3, 0.14, 0.1, 0.05, f, 0, 0.82, 0.01, backrest);
  return shadow({ g }.g) && { g };
}

// ================= Progress tube =================
// Glass tube with a glowing fill and a scale; set(share, goldFrom) colors the rest from goldFrom in gold.
export function tube(o = {}) {
  const g = new THREE.Group(), L = o.length || 2.4, r = o.r || 0.16;
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 40, 1, true), new THREE.MeshPhongMaterial({ color: '#a8c8ff', transparent: true, opacity: 0.22, shininess: 60, specular: '#5a6878', side: THREE.DoubleSide, depthWrite: false }));
  glass.rotation.z = Math.PI / 2; glass.userData.noDepth = true; g.add(glass);
  for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.18, r * 1.18, 0.14, 40), phong('#7a808e', 50, { specular: '#6a6a6a' })); k.rotation.z = Math.PI / 2; k.position.x = s * (L / 2 + 0.05); g.add(k); }
  const fill = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.86, r * 0.86, 1, 32), new THREE.MeshPhongMaterial({ color: o.color || '#2fd2ff', emissive: o.color || '#2fd2ff', emissiveIntensity: 0.2, shininess: 60, specular: '#4a6070' })); fill.rotation.z = Math.PI / 2; g.add(fill);
  const gold = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.88, r * 0.88, 1, 32), new THREE.MeshPhongMaterial({ color: '#ffc21a', emissive: '#ffb000', emissiveIntensity: 0.22, shininess: 60, specular: '#706040' })); gold.rotation.z = Math.PI / 2; g.add(gold);
  // scale: a tick every 10 %
  for (let i = 0; i <= 10; i++) part(0.012, i % 5 ? 0.06 : 0.11, 0.012, 0.004, phong('#c8ccd8', 40), -L / 2 + L * i / 10, -r - 0.09, 0, g);
  part(L + 0.1, 0.02, 0.03, 0.008, phong('#3a3e4a', 40), 0, -r - 0.15, 0, g);
  const B = { g, L };
  B.set = (a, goldFrom = 2, goldOn = 0) => {
    const start = Math.min(a, goldFrom); fill.scale.y = Math.max(1e-4, start * L); fill.position.x = -L / 2 + start * L / 2;
    const ga = Math.max(0, a - goldFrom); gold.visible = ga > 0; gold.scale.y = Math.max(1e-4, ga * L); gold.position.x = -L / 2 + goldFrom * L + ga * L / 2;
    gold.material.emissiveIntensity = 0.22 + goldOn * 0.5;   // tubes used to burn out to white
  };
  B.set(0);
  return B;
}

// ================= Beacon =================
export function beacon(o = {}) {
  const g = new THREE.Group(), f = o.color || '#ff2a1a';
  part(0.26, 0.08, 0.26, 0.02, phong('#1a1b22', 60), 0, 0.04, 0, g);
  const dome = new THREE.Mesh(new THREE.SphereGeometry(0.11, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshPhongMaterial({ color: f, emissive: f, emissiveIntensity: 0.2, transparent: true, opacity: 0.75, shininess: 120 }));
  dome.scale.y = 1.6; dome.position.y = 0.08; g.add(dome);
  const turn = new THREE.Group(); turn.position.y = 0.14; g.add(turn);
  const mirror = part(0.012, 0.09, 0.09, 0.004, phong('#ffffff', 200, { specular: '#ffffff' }), 0.02, 0, 0, turn);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), glow('#ffd0c0')); bulb.position.y = 0.13; g.add(bulb);
  const spots = []; for (const s of [-1, 1]) { const L = new THREE.SpotLight(f, 0, 9, 0.38, 0.5, 1.2); L.position.set(0, 0, 0); L.target.position.set(s * 3, -0.4, 0); turn.add(L, L.target); spots.push(L); }
  const cone = []; for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.2, 24, 1, true), new THREE.MeshBasicMaterial({ color: f, transparent: true, opacity: 0.0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, map: K.coneTex })); k.rotation.z = s * Math.PI / 2; k.position.x = s * 1.6; k.userData.noDepth = true; turn.add(k); cone.push(k); }
  const B = { g };
  B.set = (t, lit = 1) => { turn.rotation.y = t * 7; dome.material.emissiveIntensity = 0.2 + lit * 1.4; bulb.visible = lit > 0.01; spots.forEach(L => L.intensity = lit * (o.strength ?? 30)); cone.forEach(k => k.material.opacity = lit * 0.16); };
  B.set(0, 0);
  return B;
}

// ================= Globe with light points =================
// Real land masses from Natural Earth (world-atlas 110m, public domain). Light points only on land, set(k) switches them on one after another.
let LAND = null;
async function landMap() {
  if (LAND) return LAND;
  const topo = await fetch('/workshop/assets/world_atlas/land-110m.json').then(r => r.json());
  const [sx, sy] = topo.transform.scale, [tx, ty] = topo.transform.translate;
  const arcs = topo.arcs.map(a => { let x = 0, y = 0; return a.map(([dx, dy]) => { x += dx; y += dy; return [x * sx + tx, y * sy + ty]; }); });
  const ring = idx => idx.flatMap((i, k) => { const a = i < 0 ? arcs[~i].slice().reverse() : arcs[i]; return k ? a.slice(1) : a; });
  const W = 2048, H = 1024, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff';
  for (const geo of topo.objects.land.geometries) for (const poly of (geo.type === 'Polygon' ? [geo.arcs] : geo.arcs)) {
    c.beginPath();
    for (const r of poly) { let px = null; ring(r).forEach(([lon, lat], k) => { let x = (lon + 180) / 360 * W; const y = (90 - lat) / 180 * H; if (px !== null && Math.abs(x - px) > W / 2) x += x < px ? W : -W; k ? c.lineTo(x, y) : c.moveTo(x, y); px = x; }); c.closePath(); }
    c.fill('evenodd');
  }
  const data = c.getImageData(0, 0, W, H).data;
  LAND = { cv, isLand: (lon, lat) => { const x = Math.floor(((lon + 180) / 360 * W + W) % W), y = Math.floor(clamp((90 - lat) / 180, 0, 0.999) * H); return data[(y * W + x) * 4] > 128; } };
  return LAND;
}
export async function globe(o = {}) {
  const g = new THREE.Group(), r = o.r || 1.2, n = o.points || 3700;
  const L = await landMap();
  const tex = canvas(2048, 1024, (c, W, H) => { c.fillStyle = '#0b1a3a'; c.fillRect(0, 0, W, H); c.globalAlpha = 1; c.drawImage(L.cv, 0, 0); const d = c.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) { const land = d.data[i] > 128; d.data[i] = land ? 58 : 6; d.data[i + 1] = land ? 104 : 14; d.data[i + 2] = land ? 190 : 40; } c.putImageData(d, 0, 0);
    c.strokeStyle = 'rgba(120,160,255,0.12)'; c.lineWidth = 2; for (let i = 1; i < 12; i++) { c.beginPath(); c.moveTo(i * W / 12, 0); c.lineTo(i * W / 12, H); c.stroke(); } for (let i = 1; i < 6; i++) { c.beginPath(); c.moveTo(0, i * H / 6); c.lineTo(W, i * H / 6); c.stroke(); } });
  const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 96, 64), new THREE.MeshPhongMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.45, shininess: 40, specular: '#4a6aa8' })); g.add(ball);
  const yard = new THREE.Mesh(new THREE.SphereGeometry(r * 1.06, 64, 32), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'varying vec3 vN; void main(){ float f = pow(0.75 - dot(vN, vec3(0.0,0.0,1.0)), 3.0); gl_FragColor = vec4(0.35,0.6,1.0,1.0) * clamp(f,0.0,1.0); }' }));
  yard.userData.noDepth = true; g.add(yard);
  // points: evenly distributed (Fibonacci), only on land, order shuffled
  const P = []; for (let i = 0; P.length < n && i < n * 12; i++) { const y = 1 - (i + 0.5) / (n * 12) * 2, rr = Math.sqrt(1 - y * y), phi = i * 2.399963; const lat = Math.asin(y) * 180 / Math.PI, lon = ((phi * 180 / Math.PI) % 360) - 180; if (L.isLand(lon, lat)) P.push([lat, lon, hash(i * 1.7)]); }
  P.sort((a, b) => a[2] - b[2]);
  const pg = new THREE.BoxGeometry(0.03, 0.03, 0.03), im = new THREE.InstancedMesh(pg, new THREE.MeshBasicMaterial({ toneMapped: false }), P.length);
  const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), hue = new THREE.Color();
  const pos = P.map(([lat, lon]) => { const la = lat * Math.PI / 180, lo = lon * Math.PI / 180; return V(Math.cos(la) * Math.sin(lo), Math.sin(la), Math.cos(la) * Math.cos(lo)).multiplyScalar(r * 1.004); });
  g.add(im); let old = -1;
  const B = { g, ball, count: P.length };
  B.set = (k, t = 0) => {
    const nOn = Math.round(clamp(k) * P.length); const key = nOn + '|' + Math.floor(t * 10); if (key === old) return; old = key;
    pos.forEach((p, i) => { const lit = i < nOn, fresh = lit && i > nOn - 60; const s = lit ? (fresh ? 1.8 : 1) : 0.0001; Q.setFromUnitVectors(V(0, 0, 1), p.clone().normalize()); M4.compose(p, Q, S.set(s, s, s)); im.setMatrixAt(i, M4); im.setColorAt(i, hue.set(fresh ? '#ffffff' : i % 3 ? '#ffd36a' : '#5ff2ff')); });
    im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
  };
  B.set(0);
  return B;
}

// ================= Magnifier and camera with a view cone =================
export function magnifier(o = {}) {
  const g = new THREE.Group(), r = o.r || 0.35;
  const brass = phong('#c9a04a', 100, { specular: '#fff2c0' });
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.09, 16, 64), brass); g.add(ring);
  const glass = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshPhongMaterial({ color: '#cfe6ff', transparent: true, opacity: 0.14, shininess: 200, specular: '#ffffff', depthWrite: false })); glass.userData.noDepth = true; g.add(glass);
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.1, r * 0.12, r * 1.5, 20), phong('#3a2418', 40)); grip.position.set(0, -r * 1.85, 0); g.add(grip);
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.08, r * 0.1, r * 0.3, 16), brass); neck.position.set(0, -r * 1.05, 0); g.add(neck);
  return shadow(g) && { g };
}
export function cameraCone(o = {}) {
  const g = new THREE.Group(), f = o.color || '#5ff2ff';
  part(0.36, 0.24, 0.22, 0.03, phong('#1a1b22', 60), 0, 0, 0, g);
  const obj = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.14, 24), phong('#0c0c10', 90)); obj.rotation.x = Math.PI / 2; obj.position.z = 0.17; g.add(obj);
  const lens = new THREE.Mesh(new THREE.CircleGeometry(0.065, 24), new THREE.MeshPhongMaterial({ color: '#203060', emissive: '#102040', shininess: 200, specular: '#aaccff' })); lens.position.z = 0.242; g.add(lens);
  part(0.06, 0.03, 0.03, 0.01, glow('#ff3b2a'), 0.12, 0.13, 0.05, g);
  const L = o.length || 4, br = o.width || 1.6, hh = br * (o.sides || 1);
  const corners = [[-br, -hh], [br, -hh], [br, hh], [-br, hh]].map(([x, y]) => V(x / 2, y / 2, L));
  const pts = []; for (const e of corners) pts.push(V(0, 0, 0.25), e); for (let i = 0; i < 4; i++) pts.push(corners[i], corners[(i + 1) % 4]);
  const strokes = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: f, toneMapped: false, transparent: true }));
  strokes.userData.noDepth = true; g.add(strokes);
  const area = new THREE.Mesh(new THREE.ConeGeometry(Math.hypot(br, hh) / 2, L, 4, 1, true), new THREE.MeshBasicMaterial({ color: f, transparent: true, opacity: 0.07, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
  area.rotation.x = -Math.PI / 2; area.rotation.y = Math.PI / 4; area.position.z = L / 2 + 0.1; area.userData.noDepth = true; g.add(area);
  const B = { g };
  B.set = k => { const s = Math.max(1e-4, k); strokes.scale.set(1, 1, s); area.scale.set(s, s, s); area.position.z = (L / 2) * s + 0.1; strokes.material.opacity = Math.min(1, k * 2); };
  return B;
}

// ================= Rooms =================
// Gamer room at night: walls, a window with the city, a desk with PC, monitor, keyboard, LED strip, posters, bed edge, shelf.
export function gamerRoom(o = {}) {
  const g = new THREE.Group();
  const wallM = phong('#232646', 8), floorTex = canvas(512, 512, (c, w, h) => { for (let i = 0; i < 8; i++) { c.fillStyle = ['#3a2a26', '#33251f', '#3f2e28', '#2f221d'][i % 4]; c.fillRect(0, i * 64, w, 64); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0, i * 64, w, 3); const x = hash(i) * w; c.fillRect(x, i * 64, 3, 64); } });
  floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(3, 3); floorTex.generateMipmaps = true; floorTex.minFilter = THREE.LinearMipmapLinearFilter;
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshPhongMaterial({ map: floorTex, shininess: 25 })); floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; g.add(floor);
  part(6, 3.2, 0.12, 0.01, wallM, 0, 1.6, -1.06, g);                     // back wall (front side at z -1.0)
  part(0.12, 3.2, 6, 0.01, wallM, -2.36, 1.6, 0, g);                      // left wall
  // window in the left wall: city at night
  const city = canvas(512, 384, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0a0c2a'); gr.addColorStop(1, '#3a2a6a'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 60; i++) { c.fillStyle = 'rgba(255,255,255,' + (0.3 + hash(i) * 0.6) + ')'; c.fillRect(hash(i * 3) * w, hash(i * 7) * h * 0.4, 2, 2); }
    for (let i = 0; i < 14; i++) { const bw = 30 + hash(i) * 50, bh = 80 + hash(i * 2) * 220, x = i * 38 - 10; c.fillStyle = '#0c0d1e'; c.fillRect(x, h - bh, bw, bh); for (let wy = h - bh + 8; wy < h - 6; wy += 12) for (let wx = x + 5; wx < x + bw - 6; wx += 9) if (hash(wx * 3.1 + wy) > 0.62) { c.fillStyle = hash(wx + wy) > 0.5 ? '#ffd27a' : '#7ad8ff'; c.fillRect(wx, wy, 4, 6); } } });
  const window = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.1), new THREE.MeshBasicMaterial({ map: city, toneMapped: false, color: '#a0a0b0' })); window.rotation.y = Math.PI / 2; window.position.set(-2.295, 1.75, -0.1); g.add(window);
  for (const [w, h, y, z] of [[0.08, 1.26, 1.75, -0.86], [0.08, 1.26, 1.75, 0.66], [0.08, 0.08, 2.34, -0.1], [0.08, 0.08, 1.16, -0.1], [0.06, 1.1, 1.75, -0.1]]) part(0.1, h, w === 0.08 && h === 0.08 ? 1.6 : w, 0.01, phong('#15172a', 30), -2.27, y, z, g);
  const moon = new THREE.DirectionalLight('#7a8cff', 0.9); moon.position.set(-5, 4, 0); moon.target.position.set(0, 0, 0); g.add(moon, moon.target);
  // LED strip at the top of the back wall
  part(5.8, 0.025, 0.03, 0.008, glow(o.led || '#a04fff'), 0, 2.9, -0.978, g);
  for (const x of [-1.6, 0, 1.6]) { const L = new THREE.PointLight(o.led || '#a04fff', 3, 4, 1.6); L.position.set(x, 2.75, -0.8); g.add(L); }
  // posters (own motifs)
  const poster = (w, h, fn, x, y) => { part(w + 0.04, h + 0.04, 0.02, 0.004, phong('#0d0e16', 30), x, y, -0.985, g); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshPhongMaterial({ map: canvas(256, Math.round(256 * h / w), fn), shininess: 20 })); m.position.set(x, y, -0.972); g.add(m); };
  poster(0.6, 0.85, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1a1050'); gr.addColorStop(1, '#ff6a8a'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = '#ffd36a'; c.beginPath(); c.arc(w / 2, h * 0.45, w * 0.22, 0, 7); c.fill(); c.fillStyle = '#120a2a'; for (let i = 0; i < 8; i++) c.fillRect(i * 32, h * 0.62 + hash(i) * 30, 32, h); drawText(c, 'LEVEL UP', 30, h - 60, 5, '#ffffff', null); }, -1.25, 1.85);
  poster(0.7, 0.5, (c, w, h) => { c.fillStyle = '#0d2a3a'; c.fillRect(0, 0, w, h); for (let y = 0; y < 12; y++) for (let x = 0; x < 18; x++) if (hash(x * 3 + y * 17) > 0.55 && y > 4 + Math.sin(x * 0.7) * 2) { c.fillStyle = y < 7 ? '#5fae4a' : '#7a5434'; c.fillRect(x * 14, y * 14, 13, 13); } drawText(c, 'BLOCKS', 70, 14, 4, '#ffd36a', null); }, 1.35, 1.95);
  // desk with tech
  const T = desk({ width: 1.7 }); T.g.position.set(0.2, 0, -0.55); g.add(T.g);
  const PC = pcTower(); PC.g.position.set(0.9, 0.76, -0.62); PC.g.rotation.y = -0.15; g.add(PC.g);
  const MO = monitor({ width: 0.95 }); MO.g.position.set(0.05, 0.76, -0.72); g.add(MO.g);
  const TA = keyboard(); TA.g.position.set(0.0, 0.76, -0.38); g.add(TA.g);
  const ST = chair(); ST.g.position.set(0.05, 0, 0.35); ST.g.rotation.y = Math.PI + 0.1; g.add(ST.g);
  // shelf on the right with stuff, bed edge front left
  const shelf = new THREE.Group(); shelf.position.set(1.85, 0, -0.75); g.add(shelf);
  for (const y of [0.9, 1.4]) part(0.8, 0.03, 0.3, 0.008, phong('#2a2c3a', 30), 0, y, 0, shelf);
  for (let i = 0; i < 6; i++) part(0.05, 0.22 + hash(i) * 0.08, 0.2, 0.005, phong(['#c8323e', '#3557c9', '#e0b03a', '#2c8c78'][i % 4], 20), -0.3 + i * 0.07, 1.04, 0, shelf);
  const bed = new THREE.Group(); bed.position.set(-1.6, 0, 1.2); g.add(bed);
  part(1.4, 0.35, 2.0, 0.04, phong('#1a1b26', 20), 0, 0.175, 0, bed); part(1.36, 0.16, 1.9, 0.07, phong('#3a3f7a', 10), 0, 0.42, 0.02, bed); part(0.5, 0.12, 0.35, 0.05, phong('#d8d4e8', 10), 0, 0.55, -0.7, bed);
  g.add(new THREE.HemisphereLight('#4a4c9a', '#120c1e', 0.55));
  const B = { g, table: T, pc: PC, monitor: MO, keyboard: TA, chair: ST, shelf, bed };
  B.set = t => { PC.set(t); };
  return shadow(g) && B;
}

// Server hall: rows of PCs with blinking LEDs (instances), light rays from above
export function serverHall(o = {}) {
  const g = new THREE.Group(), rows = o.rows || 6, perRow = o.perRow || 14;
  const n = rows * perRow * 2, walkM = phong('#5a6276', 50, { specular: '#667' });   // brighter, the hall used to be 50 % black
  const walk = new THREE.InstancedMesh(rgeo(0.5, 1.8, 0.9, 0.03), walkM, n);
  const led = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.03, 0.01), new THREE.MeshBasicMaterial({ toneMapped: false }), n * 8);
  const M4 = new THREE.Matrix4(), hue = new THREE.Color(); const leds = []; let k = 0;
  for (let r = 0; r < rows; r++) for (let s = 0; s < 2; s++) for (let i = 0; i < perRow; i++) {
    const x = (s ? 1 : -1) * 1.4, z = -i * 0.55 - r * 0.0, gx = x + (r - (rows - 1) / 2) * 0 , idx = (r * 2 + s) * perRow + i;
    const X = (r - (rows - 1) / 2) * 3.4 + (s ? 0.55 : -0.55), Z = -i * 0.55;
    M4.makeTranslation(X, 0.9, Z); walk.setMatrixAt(idx, M4);
    for (let l = 0; l < 8; l++) { M4.makeTranslation(X + (s ? -0.252 : 0.252), 0.4 + l * 0.17, Z + (hash(idx + l) - 0.5) * 0.5); M4.multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)); led.setMatrixAt(k, M4); leds.push([hash(idx * 7 + l), l]); k++; }
  }
  g.add(walk, led);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshPhongMaterial({ color: '#2c3046', shininess: 80, specular: '#556' })); floor.rotation.x = -Math.PI / 2; g.add(floor);
  for (const x of [-1.7, 1.7]) { const L = K.lightCone('#6a8cff', 7, 1.4, 0.05); L.position.set(x, 6.5, -3); g.add(L); }   // at most 2 cones in frame
  g.add(new THREE.HemisphereLight('#6a7cff', '#2a1a30', 2.0));
  for (let r = 0; r < rows; r++) for (const z of [-1, -5]) { const L = new THREE.PointLight(z === -1 ? '#ffb070' : '#5f8cff', 7, 7, 1.5); /* warm aisles in front, cold at the back */ L.position.set((r - (rows - 1) / 2) * 3.4, 2.6, z); g.add(L); }
  const B = { g };
  B.set = (t, red = 0) => { leds.forEach(([h, l], i) => { const lit = Math.sin(t * (3 + h * 9) + h * 40) > 0.2; led.setColorAt(i, hue.set(red > 0 && h < red ? '#ff3b2a' : lit ? (h > 0.7 ? '#5cffb0' : '#5ff2ff') : '#10202a')); }); led.instanceColor.needsUpdate = true; };
  B.set(0);
  return B;
}

// Tile wall: many small candidate pictures, each gets a red X one after another. set(k) with k = share crossed out.
export function tileWall(frameTex, o = {}) {
  const g = new THREE.Group(), sp = o.columns || 9, ze = o.lines || 14, a = o.a || 0.36;
  const geo = new THREE.PlaneGeometry(a * 0.9, a * 0.9);
  const variants = 6, mats = []; for (let v = 0; v < variants; v++) { const m = new THREE.MeshBasicMaterial({ map: frameTex, toneMapped: false, color: new THREE.Color().setHSL(v / variants, 0.35, 0.62) }); mats.push(m); }
  const crossTex = canvas(64, 64, (c) => { c.strokeStyle = '#ff2a1a'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(12, 12); c.lineTo(52, 52); c.moveTo(52, 12); c.lineTo(12, 52); c.stroke(); });
  const crossM = new THREE.MeshBasicMaterial({ map: crossTex, transparent: true, toneMapped: false, depthWrite: false });
  const tiles = [];
  for (let y = 0; y < ze; y++) for (let x = 0; x < sp; x++) {
    const i = y * sp + x; const border = part(a * 0.96, a * 0.96, 0.03, 0.006, phong('#14151c', 40), (x - (sp - 1) / 2) * a, (y - (ze - 1) / 2) * a, -0.02, g);
    const m = new THREE.Mesh(geo, mats[Math.floor(hash(i * 2.3) * variants)]); m.position.set(border.position.x, border.position.y, 0.0); m.scale.x = hash(i) > 0.5 ? -1 : 1; g.add(m);
    const kr = new THREE.Mesh(geo, crossM); kr.position.set(m.position.x, m.position.y, 0.006); kr.userData.noDepth = true; g.add(kr); tiles.push({ kr, r: hash(i * 9.1) });
  }
  const B = { g };
  B.set = k => tiles.forEach(({ kr, r }) => { const u = clamp((k - r * 0.85) / 0.15); kr.visible = u > 0; kr.scale.setScalar(Math.max(1e-4, back(u))); });
  B.set(0);
  return B;
}
