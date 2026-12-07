// Hero objects for building blocks that used to be flat ("put more effort into cool hero objects").
// Acceptance per workshop/ACCEPTANCE.md: silhouette, small parts, rounded edges, several materials, depth, a glowing accent.
// Every factory returns { g, set(...) }; set depends only on numbers.
import { THREE, canvasTex, blob, contact, hash, clamp, lerp, ease, easeOut, back, pulse, V, FRAME } from './core.js';
import { drawText, textCells } from './font.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { tally, swing, PAL } from './blocks.js';

const phong = (c, sh = 30, e = 0) => new THREE.MeshPhongMaterial({ color: c, shininess: sh, specular: sh > 60 ? '#ffffff' : '#333344', emissive: new THREE.Color(c).multiplyScalar(e) });
const rbox = (w, h, d, r, m, x = 0, y = 0, z = 0, p) => { const b = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3)), m); b.position.set(x, y, z); if (p) p.add(b); return b; };
const boxMesh = (w, h, d, m, x = 0, y = 0, z = 0, p) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); if (p) p.add(b); return b; };
const canvas = (w, h, f) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; f(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
const center = (ctx, s, cx, y, cell, col, sh = null) => drawText(ctx, s, cx - textCells(s) * cell / 2, y, cell, col, sh);
const CHROM = () => phong('#d7dce6', 110), BRASS = () => phong('#d9a93a', 90, 0.05);
// wood grain
const woodTex = (c1 = '#a46a38', c2 = '#7e4c24') => canvas(256, 256, (c, w, h) => { c.fillStyle = c1; c.fillRect(0, 0, w, h); for (let i = 0; i < 60; i++) { c.strokeStyle = i % 3 ? 'rgba(90,50,20,0.25)' : c2; c.lineWidth = 1 + hash(i) * 2; c.beginPath(); const y = hash(i * 3.1) * h; c.moveTo(0, y); for (let x = 0; x <= w; x += 16) c.lineTo(x, y + Math.sin(x * 0.03 + i) * 4); c.stroke(); } });

// ---------- Clipboard (instead of a flat checklist) ----------
// set(n, kNew): the first n points have a 3D check mark, the last one pops with kNew
export function clipboard(items, o = {}) {
  const g = new THREE.Group(), bw = 0.82, bh = 1.15;
  const boardTex = woodTex('#9c6a3e', '#6e4422'); boardTex.wrapS = boardTex.wrapT = THREE.RepeatWrapping;
  rbox(bw, bh, 0.024, 0.035, new THREE.MeshPhongMaterial({ map: boardTex, shininess: 20 }), 0, 0, 0, g);
  // paper with lines and text (only the front side is printed)
  const pw = 0.72, ph = 0.98, linesY = i => 140 + i * 150;
  const paperTex = canvas(720, 980, (c, w, h) => {
    c.fillStyle = '#e6e2d6'; c.fillRect(0, 0, w, h);   // broken white, otherwise the paper burns out in the glow
    c.strokeStyle = '#c9d6ea'; c.lineWidth = 2; for (let y = 120; y < h; y += 50) { c.beginPath(); c.moveTo(30, y); c.lineTo(w - 30, y); c.stroke(); }
    c.strokeStyle = '#eba3a3'; c.beginPath(); c.moveTo(70, 0); c.lineTo(70, h); c.stroke();
    c.fillStyle = '#26324d'; c.font = 'bold 54px "Segoe Print", "Comic Sans MS", cursive'; c.fillText(o.title || 'Checklist', 100, 80);
    c.font = '46px "Segoe Print", "Comic Sans MS", cursive';
    items.forEach((t, i) => c.fillText(t, 190, linesY(i) + 70));
  });
  const white = phong('#f3f1ea', 10);
  const paper = new THREE.Mesh(new THREE.BoxGeometry(pw, ph, 0.003), [white, white, white, white, new THREE.MeshPhongMaterial({ map: paperTex, shininess: 8 }), white]);
  paper.position.set(0, -0.05, 0.0135); g.add(paper);
  const under = boxMesh(pw - 0.01, ph - 0.01, 0.003, phong('#e6e3da', 8), 0.012, -0.062, 0.0125, g); under.rotation.z = -0.02;   // a second sheet below, slightly rotated
  // boxes (raised) and check marks (3D, glossy green)
  const kSize = 0.085, hook = [], kz = 0.0155;
  const pxY = py => 0.5 * ph - 0.05 - py / 980 * ph - 0.05;   // pixels -> meters (middle of the row)
  const hookForm = new THREE.Shape([[-0.04, 0.0], [-0.015, -0.03], [0.05, 0.045], [0.04, 0.055], [-0.015, -0.008], [-0.03, 0.012]].map(([x, y]) => new THREE.Vector2(x, y)));
  const hookGeo = new THREE.ExtrudeGeometry(hookForm, { depth: 0.008, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.003, bevelSegments: 2 });
  const hookMat = new THREE.MeshPhongMaterial({ color: '#27c45a', emissive: '#0a5a22', shininess: 90, specular: '#ccffdd' });
  items.forEach((_, i) => {
    const y = pxY(linesY(i) + 50), x = -pw / 2 + 0.13;
    for (const [w, h, dx, dy] of [[kSize, 0.008, 0, kSize / 2], [kSize, 0.008, 0, -kSize / 2], [0.008, kSize, -kSize / 2, 0], [0.008, kSize, kSize / 2, 0]]) boxMesh(w, h, 0.004, phong('#3a4058', 20), x + dx, y + dy, kz + 0.002, g);
    const hk = new THREE.Mesh(hookGeo, hookMat); hk.position.set(x + 0.01, y, kz + 0.004); g.add(hk); hook.push(hk);
  });
  // clip: base plate, bracket, spring, rivets
  const chrom = CHROM();
  rbox(0.34, 0.1, 0.02, 0.012, chrom, 0, bh / 2 - 0.07, 0.022, g);
  const hanger = rbox(0.3, 0.07, 0.016, 0.01, chrom, 0, bh / 2 - 0.1, 0.04, g); hanger.rotation.x = -0.25;
  const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.26, 12), phong('#9aa1ae', 80)); spring.rotation.z = Math.PI / 2; spring.position.set(0, bh / 2 - 0.045, 0.036); g.add(spring);
  for (const x of [-0.13, 0.13]) { const n = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.008, 10), chrom); n.rotation.x = Math.PI / 2; n.position.set(x, bh / 2 - 0.05, 0.034); g.add(n); }
  const B = { g, width: bw, height: bh };
  B.set = (n, kNew = 1) => hook.forEach((h, i) => { const k = i < n - 1 ? 1 : i === n - 1 ? back(clamp(kNew)) : 0; h.visible = k > 0.001; h.scale.setScalar(Math.max(0.001, k)); });
  B.set(0);
  return B;
}

// ---------- Hang tag (instead of a flat price tag) ----------
// Punched cardboard with thickness, metal eyelet, cord in two strands. g = hanging point.
export function label(o = {}) {
  const g = new THREE.Group(), L = o.cord ?? 0.45, tw = 0.56, th = 0.42;
  const form = new THREE.Shape([[0, 0], [tw / 2, -0.12], [tw / 2, -th], [-tw / 2, -th], [-tw / 2, -0.12]].map(([x, y]) => new THREE.Vector2(x, y)));
  const hole = new THREE.Path(); hole.absarc(0, -0.075, 0.022, 0, Math.PI * 2, true); form.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(form, { depth: 0.006, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 2, curveSegments: 24 });
  geo.translate(0, 0, -0.003);
  const cv = document.createElement('canvas'); cv.width = 512; cv.height = 384; const ctx = cv.getContext('2d');
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  tex.repeat.set(1 / tw, 1 / th); tex.offset.set(0.5, 1);       // UV of the front side = shape coordinates
  const color = o.color || '#ffcf3a';
  const lbl = new THREE.Mesh(geo, [new THREE.MeshPhongMaterial({ map: tex, shininess: 25 }), phong(new THREE.Color(color).multiplyScalar(0.7).getStyle(), 20)]);
  const pendant = new THREE.Group(); g.add(pendant);
  const tag = new THREE.Group(); tag.position.y = -L; pendant.add(tag); tag.add(lbl);
  for (const z of [0.0065, -0.0065]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.006, 8, 24), BRASS()); r.position.set(0, -0.075, z); tag.add(r); }
  // cord: two strands from the hook to the eyelet (front and back), slightly sagging
  const cordMat = phong('#e8e0cc', 10);
  for (const s of [1, -1]) { const k = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0.01 * s, -L * 0.5, 0.012 * s), V(0, -L + 0.05, 0.008 * s), V(0, -L - 0.06, 0.004 * s)]); pendant.add(new THREE.Mesh(new THREE.TubeGeometry(k, 24, 0.0035, 6, false), cordMat)); }
  const sheen = blob(PAL.gold, 1.3, 0); sheen.position.set(0, -L - th / 2, -0.06); pendant.add(sheen);
  let old = null;
  const B = { g };
  B.set = (t, t0, text, so = {}) => {
    if (t < t0) { g.visible = false; return; }
    g.visible = true;
    tag.scale.setScalar(Math.max(0.001, back((t - t0) / 0.3)));
    pendant.rotation.z = swing(t, t0, so.momentum ?? 0.35, 7, 2.4); pendant.rotation.y = 0.25 * Math.sin(t * 0.8) * (1 - Math.min(1, (t - t0) / 3));
    const zt = so.count === false ? text : tally(text, (t - t0) / (so.duration || 0.6));
    if (zt !== old) {
      old = zt; const w = 512, h = 384;
      ctx.fillStyle = color; ctx.fillRect(0, 0, w, h);
      const gr = ctx.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0.18)'); gr.addColorStop(1, 'rgba(0,0,0,0.12)'); ctx.fillStyle = gr; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(80,50,0,0.5)'; ctx.setLineDash([10, 8]); ctx.lineWidth = 4; ctx.strokeRect(26, 128, w - 52, h - 154); ctx.setLineDash([]);   // perforation
      const cell = Math.min(13, Math.floor((w - 80) / Math.max(1, textCells(zt))));
      center(ctx, zt, w / 2, 255 - 3.5 * cell + 10, cell, '#2a1a00', 'rgba(255,255,255,0.35)');
      center(ctx, o.head || 'PRICE', w / 2, 150, 4, 'rgba(60,35,0,0.7)');
      tex.needsUpdate = true;
    }
    sheen.material.opacity = 0.45 * pulse(t, t0, 0.7);
  };
  return B;
}
// rod with holders to hang things on (hook at position x)
export function hangbar(width = 1.8, height = 2.2) {
  const g = new THREE.Group(), chrom = CHROM();
  const st = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, width, 20), chrom); st.rotation.z = Math.PI / 2; st.position.y = height; g.add(st);
  for (const s of [-1, 1]) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), chrom); k.position.set(s * width / 2, height, 0); g.add(k); rbox(0.06, height, 0.06, 0.015, phong('#2a2a40', 40), s * width / 2, height / 2, 0, g); rbox(0.3, 0.04, 0.3, 0.015, phong('#2a2a40', 40), s * width / 2, 0.02, 0, g); }
  const hook = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.006, 8, 16, Math.PI * 1.4), chrom); hook.position.set(0, height - 0.03, 0); hook.rotation.z = -0.5; g.add(hook);
  return { g, hook: V(0, height - 0.075, 0) };
}

// ---------- Little house and gold bars (for scales, comparisons) ----------
export function hut(o = {}) {
  const g = new THREE.Group(), w = 0.5, h = 0.36, d = 0.42, wall = phong(o.wall || '#f1e6cf', 10), roofM = phong(o.roof || '#c8443a', 30), border = phong('#ffffff', 20);
  rbox(w + 0.04, 0.05, d + 0.04, 0.01, phong('#8a8a94', 10), 0, 0.025, 0, g);                 // base
  rbox(w, h, d, 0.012, wall, 0, 0.05 + h / 2, 0, g);
  const light = new THREE.MeshBasicMaterial({ color: '#ffd27a', toneMapped: false });
  const window = (x, y, z, ry) => { const f = new THREE.Group(); f.position.set(x, y, z); f.rotation.y = ry; g.add(f);
    boxMesh(0.1, 0.1, 0.006, light, 0, 0, 0.002, f);
    for (const [fw, fh, fx, fy] of [[0.12, 0.014, 0, 0.056], [0.12, 0.014, 0, -0.056], [0.014, 0.12, -0.056, 0], [0.014, 0.12, 0.056, 0], [0.1, 0.008, 0, 0], [0.008, 0.1, 0, 0]]) boxMesh(fw, fh, 0.012, border, fx, fy, 0.008, f); };
  window(-0.12, 0.27, d / 2, 0); window(0.13, 0.27, d / 2, 0); window(0, 0.25, -d / 2, Math.PI); window(w / 2, 0.25, 0.05, Math.PI / 2);
  boxMesh(0.1, 0.17, 0.008, phong('#6e3f22', 20), 0.0, 0.135, d / 2 + 0.004, g);                   // door
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.008, 8, 6), BRASS()); knob.position.set(0.03, 0.13, d / 2 + 0.012); g.add(knob);
  // gable roof with overhang, ridge and chimney
  const roofW = Math.hypot(w / 2 + 0.05, 0.2);
  for (const s of [-1, 1]) { const p = rbox(roofW, 0.03, d + 0.1, 0.008, roofM, s * (w / 4 + 0.012), 0.05 + h + 0.1, 0, g); p.rotation.z = -s * Math.atan2(0.2, w / 2 + 0.05); }
  rbox(0.05, 0.04, d + 0.12, 0.01, phong('#8e2c26', 30), 0, 0.05 + h + 0.205, 0, g);
  const gable = new THREE.Shape([[-w / 2, 0], [w / 2, 0], [0, 0.19]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const s of [-1, 1]) { const gb = new THREE.Mesh(new THREE.ShapeGeometry(gable), wall); gb.position.set(0, 0.05 + h, s * (d / 2 - 0.001)); if (s < 0) gb.rotation.y = Math.PI; g.add(gb); }
  rbox(0.07, 0.16, 0.07, 0.008, phong('#9a5a46', 15), 0.12, 0.05 + h + 0.15, -0.08, g);
  contact(0.9, 0.8, g);
  return { g };
}
export function goldbar(o = {}) {
  const g = new THREE.Group(), gold = new THREE.MeshPhongMaterial({ color: '#f2c14e', emissive: '#4a3000', shininess: 120, specular: '#fff6d0' });
  const profile = new THREE.Shape([[-0.11, 0], [0.11, 0], [0.085, 0.06], [-0.085, 0.06]].map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(profile, { depth: 0.08, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.005, bevelSegments: 2 }); geo.translate(0, 0, -0.04);
  const layers = o.layers || [3, 2, 1];
  layers.forEach((n, l) => { for (let i = 0; i < n; i++) { const b = new THREE.Mesh(geo, gold); b.position.set((i - (n - 1) / 2) * 0.235, l * 0.072, l % 2 ? 0.0 : 0.0); b.rotation.y = l % 2 ? 0.04 : -0.03; g.add(b); } });
  return { g };
}

// ---------- Tear-off calendar as a block with a sheet stack and a bending sheet ----------
export function calendarBlock(o = {}) {
  const g = new THREE.Group(), bw = o.width || 1.2, ph = bw * 1.15, color = o.color || '#d23a3a';
  const cache = {};
  const side = (m, d) => cache[m + d] ||= canvas(400, 460, (c, w, h) => {
    c.fillStyle = '#f7f4ec'; c.fillRect(0, 0, w, h);
    c.fillStyle = color; c.fillRect(0, 0, w, 96); c.fillStyle = 'rgba(0,0,0,0.12)'; c.fillRect(0, 90, w, 6);
    center(c, m, w / 2, 26, 7, '#ffffff');
    c.fillStyle = '#1d1a26'; c.font = 'bold 250px "Arial Black", Arial'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(d), w / 2, 280);
    c.fillStyle = '#8a8590'; c.font = 'bold 30px Arial'; c.fillText(o.weekday?.(d) || '', w / 2, 425);
  });
  // back wall, stack (pages as strips), header bar with rings
  rbox(bw + 0.16, ph + 0.3, 0.03, 0.02, phong('#2a2438', 20), 0, ph / 2 + 0.04, -0.05, g);
  const strip = canvas(64, 256, (c, w, h) => { c.fillStyle = '#efeadf'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 4) { c.fillStyle = y % 8 ? '#d9d3c4' : '#f8f5ee'; c.fillRect(0, y, w, 2); } });
  const stackSide = new THREE.MeshPhongMaterial({ map: strip, shininess: 5 }), paper = phong('#f7f4ec', 5);
  const bottom = new THREE.MeshPhongMaterial({ map: side('JAN', 1), shininess: 5, emissive: '#ffffff', emissiveIntensity: 0.12 }); bottom.emissiveMap = bottom.map;
  const stack = new THREE.Mesh(new THREE.BoxGeometry(bw, ph, 0.07), [stackSide, stackSide, paper, stackSide, bottom, paper]); stack.position.set(0, ph / 2, 0); g.add(stack);
  rbox(bw + 0.06, 0.16, 0.11, 0.03, phong(color, 40, 0.05), 0, ph + 0.08, 0.005, g);
  for (const x of [-bw * 0.3, bw * 0.3]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 10, 24), CHROM()); r.rotation.y = Math.PI / 2; r.position.set(x, ph + 0.02, 0.04); g.add(r); }
  // the sheet that bends away upwards (vertex deformation, back side blank)
  const N = 24, leafGeo = new THREE.PlaneGeometry(bw, ph, 1, N), pos = leafGeo.attributes.position, basis = pos.array.slice();
  const front = new THREE.MeshPhongMaterial({ map: side('JAN', 1), shininess: 5, emissive: '#ffffff', emissiveIntensity: 0.12 }); front.emissiveMap = front.map;
  const leaf = new THREE.Mesh(leafGeo, front), rear = new THREE.Mesh(leafGeo, new THREE.MeshPhongMaterial({ color: '#e9e4d8', side: THREE.BackSide, shininess: 5 }));
  const flip = new THREE.Group(); flip.position.set(0, ph, 0.037); flip.add(leaf, rear); g.add(flip); FRAME.texts.push(leaf); leaf.userData.framearea = true;   // the subtitle moves out of the sheet's way
  const bend = k => {
    const ds = ph / N; let y = 0, z = 0;
    const points = [[0, 0]];
    for (let j = 0; j < N; j++) { const a = Math.PI * 0.97 * clamp(k * 1.6 - 0.6 * (1 - (j + 0.5) / N)); y -= ds * Math.cos(a); z += ds * Math.sin(a); points.push([y, z]); }
    for (let i = 0; i < pos.count; i++) { const j = Math.round((ph / 2 - basis[i * 3 + 1]) / ds); pos.setXYZ(i, basis[i * 3], points[j][0], points[j][1]); }
    pos.needsUpdate = true; leafGeo.computeVertexNormals();
  };
  const put = (m, t) => { if (m.map !== t) { m.map = t; m.emissiveMap = t; m.needsUpdate = true; } };
  let kOld = -1;
  const B = { g, height: ph + 0.2 };
  // set(old, added, k): old/added = ['FEB', 11]; k 0..1 bends the old sheet up and away
  B.set = (old, added = old, k = 0) => {
    put(bottom, side(...added)); put(front, side(...old));
    flip.visible = k < 0.999; const kq = Math.round(clamp(k) * 60) / 60;
    if (kq !== kOld) { kOld = kq; bend(ease(kq)); }
  };
  B.set(o.start || ['JAN', 1]);
  return B;
}

// ---------- Wall clock with casing, dial, hands and glass ----------
export function wallclock(o = {}) {
  const g = new THREE.Group(), r = o.r || 0.7;
  const profile = [V(r * 0.96, -0.05, 0), V(r * 1.08, -0.05, 0), V(r * 1.12, 0.0, 0), V(r * 1.1, 0.07, 0), V(r * 1.02, 0.1, 0), V(r * 0.97, 0.08, 0)].map(p => new THREE.Vector2(p.x, p.y));
  const casing = new THREE.Mesh(new THREE.LatheGeometry(profile, 64), phong(o.casing || '#2b2f3a', 70)); casing.rotation.x = Math.PI / 2; g.add(casing);
  const leaf = new THREE.Mesh(new THREE.CircleGeometry(r * 0.97, 64), new THREE.MeshPhongMaterial({ shininess: 15, map: canvas(1024, 1024, (c, w, h) => {
    const gr = c.createRadialGradient(w / 2, h / 2, 50, w / 2, h / 2, w / 2); gr.addColorStop(0, '#dcd7ca'); gr.addColorStop(1, '#bdb7a8'); c.fillStyle = gr; c.fillRect(0, 0, w, h);
    c.translate(w / 2, h / 2);
    for (let i = 0; i < 60; i++) { c.save(); c.rotate(i / 60 * Math.PI * 2); c.fillStyle = '#1b1828'; const gr5 = i % 5 === 0; c.fillRect(gr5 ? -6 : -2, -470, gr5 ? 12 : 4, gr5 ? 44 : 20); c.restore(); }
    c.fillStyle = '#1b1828'; c.font = 'bold 92px Arial'; c.textAlign = 'center'; c.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) { const a = i / 12 * Math.PI * 2; c.fillText(String(i), Math.sin(a) * 345, -Math.cos(a) * 345); }
    c.font = 'bold 26px Arial'; c.fillStyle = '#8a8592'; c.fillText(o.mark || 'QUARTZ', 0, 160);
  }) }));
  leaf.position.z = 0.002; g.add(leaf); FRAME.texts.push(leaf); leaf.userData.framearea = true;   // dial: the subtitle moves out of the way
  const pointer = (len, br, col, z, thickness = 0.012) => {
    const f = new THREE.Shape([[-br / 2, -len * 0.12], [br / 2, -len * 0.12], [br * 0.35, len * 0.8], [0, len], [-br * 0.35, len * 0.8]].map(([x, y]) => new THREE.Vector2(x, y)));
    const m = new THREE.Mesh(new THREE.ExtrudeGeometry(f, { depth: thickness, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.003, bevelSegments: 1 }), phong(col, 60));
    const p = new THREE.Group(); p.position.z = z; p.add(m); g.add(p); return p;
  };
  const hz = pointer(r * 0.52, 0.07, '#1b1828', 0.02), mz = pointer(r * 0.8, 0.05, '#1b1828', 0.04);
  const sz = new THREE.Group(); sz.position.z = 0.062; g.add(sz);
  boxMesh(0.012, r * 0.95, 0.006, phong('#d8282e', 50), 0, r * 0.32, 0, sz);
  const gg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.008, 20), phong('#d8282e', 50)); gg.rotation.x = Math.PI / 2; gg.position.y = -r * 0.14; sz.add(gg);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.03, 20), BRASS()); cap.rotation.x = Math.PI / 2; cap.position.z = 0.075; g.add(cap);
  // glass: flat spherical cap with a highlight, without depth write (otherwise the clock behind it gets blurry)
  const glass = new THREE.Mesh(new THREE.SphereGeometry(r * 2.2, 48, 8, 0, Math.PI * 2, 0, Math.asin(1 / 2.2)), new THREE.MeshPhongMaterial({ color: '#cfe4ff', transparent: true, opacity: 0.12, shininess: 160, specular: '#ffffff', depthWrite: false }));
  glass.rotation.x = Math.PI / 2; glass.position.z = 0.1 - r * 2.2 * Math.cos(Math.asin(1 / 2.2)) + 0.0; glass.userData.noDepth = true; g.add(glass);
  const B = { g };
  B.set = (h, sec = 0) => { hz.rotation.z = -(h % 12) / 12 * Math.PI * 2; mz.rotation.z = -(h % 1) * Math.PI * 2; sz.rotation.z = -(sec % 60) / 60 * Math.PI * 2; };
  B.set(10.1);
  return B;
}

// ---------- Trees and bushes (low poly, faceted, several shades of green) ----------
export function tree(o = {}) {
  const g = new THREE.Group(), s = o.seed || 1, H = o.height || 2.4;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.16, H * 0.5, 7), new THREE.MeshPhongMaterial({ color: o.trunk || '#7a5230', flatShading: true, shininess: 5 }));
  trunk.position.y = H * 0.25; trunk.rotation.y = s; g.add(trunk);
  for (let i = 0; i < 3; i++) { const w = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.25, 5), trunk.material); const a = i * 2.1 + s; w.position.set(Math.cos(a) * 0.15, 0.06, Math.sin(a) * 0.15); w.rotation.set(Math.sin(a) * 1.2, 0, -Math.cos(a) * 1.2); g.add(w); }
  const green = o.colors || ['#4f9e3c', '#63b24a', '#3f8a32', '#7cc35a'];
  const n = 5 + Math.floor(hash(s) * 3);
  for (let i = 0; i < n; i++) {
    const r = H * (0.2 + hash(s + i * 1.7) * 0.13), a = hash(s + i * 3.3) * Math.PI * 2, d = i === 0 ? 0 : H * 0.17;
    const k = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), new THREE.MeshPhongMaterial({ color: green[i % green.length], flatShading: true, shininess: 8 }));
    k.position.set(Math.cos(a) * d, H * (0.62 + hash(s + i) * 0.2) + (i === 0 ? H * 0.1 : 0), Math.sin(a) * d * 0.8); k.rotation.set(hash(i) * 3, hash(i + 1) * 3, 0); g.add(k);
  }
  contact(H * 0.6, H * 0.6, g);
  return { g };
}
export function bush(o = {}) {
  const g = new THREE.Group(), s = o.seed || 1;
  for (let i = 0; i < 4; i++) { const k = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22 + hash(s + i) * 0.12, 1), new THREE.MeshPhongMaterial({ color: ['#4f9e3c', '#63b24a', '#3f8a32'][i % 3], flatShading: true })); k.position.set((hash(s * 2 + i) - 0.5) * 0.5, 0.18 + hash(i) * 0.1, (hash(s * 3 + i) - 0.5) * 0.3); g.add(k); }
  return { g };
}
