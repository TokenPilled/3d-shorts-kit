// Model library: every object once in hero quality, reused everywhere.
// A model is a list of parts { geo, kind } in model coordinates (meters, x forward, y up).
//   model(name, o)          -> THREE.Group to place or to put into a hand
//   instances(name, n, o)   -> { g, set(i, matrix), color(i, c) } many copies for shelves and crowds
//   icon(name, o)           -> canvas with pixel art (rendered from the model, with shading and outline) for tiles
import { THREE, canvasTex, hash } from './core.js';
import * as K from './core.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { drawPattern } from './pixel.js';

// ---------- Shape parts ----------
const profile = (pts, thickness, bevel = 0.004) => {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth: thickness - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1, curveSegments: 12 });
  g.translate(0, 0, -(thickness - 2 * bevel) / 2); return g;
};
const cyl = (r, x0, x1, y = 0, z = 0, seg = 14) => { const g = new THREE.CylinderGeometry(r, r, x1 - x0, seg); g.rotateZ(Math.PI / 2); g.translate((x0 + x1) / 2, y, z); return g; };
const boxMesh = (w, h, d, x, y, z = 0) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return g; };
const rect = (x0, y0, x1, y1) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// ---------- Blueprints ----------
const PLAN = {
  ak: () => [
    { kind: 'wood', geo: profile([[-0.45, 0.035], [-0.23, 0.035], [-0.23, -0.035], [-0.31, -0.05], [-0.45, -0.115]], 0.034) },
    { kind: 'lacquer', geo: profile(rect(-0.23, -0.035, 0.1, 0.042), 0.044) },
    { kind: 'metal', geo: boxMesh(0.3, 0.012, 0.036, -0.06, 0.048) },
    { kind: 'wood', geo: profile([[-0.135, -0.035], [-0.085, -0.035], [-0.1, -0.145], [-0.15, -0.14]], 0.032) },
    { kind: 'metal', geo: boxMesh(0.07, 0.008, 0.012, -0.05, -0.075) },
    { kind: 'metal', geo: boxMesh(0.008, 0.04, 0.012, -0.015, -0.055) },
    { kind: 'lacquer', geo: profile([[-0.005, -0.035], [0.055, -0.035], [0.075, -0.09], [0.115, -0.16], [0.065, -0.19], [0.03, -0.115]], 0.03) },
    { kind: 'wood', geo: profile([[0.1, 0.026], [0.28, 0.026], [0.28, -0.022], [0.1, -0.03]], 0.04) },
    { kind: 'wood', geo: profile(rect(0.1, 0.03, 0.25, 0.055), 0.034) },
    { kind: 'metal', geo: cyl(0.011, 0.24, 0.34, 0.043) },
    { kind: 'metal', geo: cyl(0.012, 0.27, 0.47, 0.0) },
    { kind: 'metal', geo: cyl(0.016, 0.44, 0.49, 0.0) },
    { kind: 'metal', geo: profile([[0.395, 0.0], [0.42, 0.0], [0.414, 0.07], [0.402, 0.07]], 0.012, 0.002) },
    { kind: 'metal', geo: boxMesh(0.03, 0.02, 0.02, 0.08, 0.055) },
  ],
  awp: () => [
    { kind: 'lacquer', geo: profile([[-0.56, 0.035], [-0.4, 0.045], [-0.2, 0.035], [0.16, 0.035], [0.16, -0.02], [-0.05, -0.03], [-0.11, -0.13], [-0.17, -0.13], [-0.16, -0.045], [-0.3, -0.045], [-0.42, -0.135], [-0.56, -0.135]], 0.042) },
    { kind: 'metal', geo: cyl(0.014, 0.15, 0.64, 0.01) },
    { kind: 'metal', geo: cyl(0.021, 0.58, 0.66, 0.01) },
    { kind: 'metal', geo: cyl(0.022, -0.14, 0.1, 0.095) },
    { kind: 'metal', geo: cyl(0.031, 0.07, 0.15, 0.095) },
    { kind: 'metal', geo: cyl(0.028, -0.2, -0.12, 0.095) },
    { kind: 'glass', geo: cyl(0.026, 0.15, 0.153, 0.095) },
    { kind: 'metal', geo: boxMesh(0.025, 0.045, 0.022, -0.08, 0.06) },
    { kind: 'metal', geo: boxMesh(0.025, 0.045, 0.022, 0.05, 0.06) },
    { kind: 'metal', geo: boxMesh(0.07, 0.05, 0.03, 0.03, -0.05) },
    { kind: 'metal', geo: cyl(0.007, -0.03, -0.03 + 0.001, 0.03) },
    { kind: 'bright', geo: (() => { const g = new THREE.CylinderGeometry(0.006, 0.006, 0.06, 8); g.rotateX(Math.PI / 2); g.translate(-0.04, 0.035, 0.04); return g; })() },
    { kind: 'bright', geo: (() => { const g = new THREE.SphereGeometry(0.012, 10, 8); g.translate(-0.04, 0.035, 0.07); return g; })() },
  ],
  pistol: () => [
    { kind: 'lacquer', geo: profile(rect(-0.095, -0.004, 0.1, 0.032), 0.03) },
    { kind: 'metal', geo: boxMesh(0.15, 0.004, 0.031, 0.0, 0.02) },
    { kind: 'metal', geo: profile([[-0.085, -0.004], [0.095, -0.004], [0.095, -0.022], [-0.06, -0.024]], 0.028) },
    { kind: 'metal', geo: profile([[-0.092, -0.004], [-0.048, -0.02], [-0.062, -0.125], [-0.105, -0.118]], 0.031) },
    { kind: 'metal', geo: boxMesh(0.045, 0.006, 0.012, -0.02, -0.048) },
    { kind: 'metal', geo: boxMesh(0.006, 0.028, 0.012, 0.002, -0.035) },
    { kind: 'metal', geo: cyl(0.008, 0.1, 0.11, 0.018) },
  ],
  smg: () => [
    { kind: 'lacquer', geo: profile([[-0.08, 0.042], [0.14, 0.042], [0.14, -0.012], [0.04, -0.018], [-0.08, -0.022]], 0.042) },
    { kind: 'metal', geo: boxMesh(0.2, 0.012, 0.03, 0.03, 0.05) },
    { kind: 'metal', geo: cyl(0.011, 0.14, 0.21, 0.015) },
    { kind: 'metal', geo: profile([[-0.035, -0.02], [0.012, -0.02], [0.002, -0.21], [-0.042, -0.21]], 0.03) },
    { kind: 'lacquer', geo: profile([[0.085, -0.012], [0.115, -0.012], [0.11, -0.085], [0.088, -0.085]], 0.028) },
    { kind: 'metal', geo: profile([[-0.26, 0.032], [-0.08, 0.032], [-0.08, 0.014], [-0.235, 0.014], [-0.235, -0.055], [-0.26, -0.055]], 0.02) },
  ],
  karambit: () => {
    const form = new THREE.Shape();
    form.moveTo(-0.04, 0); form.absarc(0.18, 0, 0.22, Math.PI, -0.7, true);
    form.lineTo(0.2 + 0.15 * Math.cos(-0.61), -0.05 + 0.15 * Math.sin(-0.61));
    form.absarc(0.2, -0.05, 0.15, -0.61, Math.PI, false); form.closePath();
    const blade = new THREE.ExtrudeGeometry(form, { depth: 0.016, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.01, bevelSegments: 2, curveSegments: 40 }); blade.translate(0, 0, -0.008);
    const dir = new THREE.Vector3(-0.62, -0.78, 0).normalize(), basis = new THREE.Vector3(0, -0.025, 0), L = 0.32, ang = Math.atan2(dir.y, dir.x) + Math.PI / 2;
    const M = new THREE.Matrix4().compose(basis.clone().addScaledVector(dir, L / 2), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), ang), new THREE.Vector3(1, 1, 1));
    const grip = [new THREE.BoxGeometry(0.085, L, 0.055)];
    for (let i = 0; i < 4; i++) grip.push(boxMesh(0.095, 0.022, 0.062, 0, -L / 2 + 0.07 + i * 0.06));
    const gripGeo = mergeGeometries(grip.map(g => g.toNonIndexed ? g.toNonIndexed() : g)).applyMatrix4(M);
    const neck = boxMesh(0.11, 0.035, 0.07, 0, L / 2 - 0.01).applyMatrix4(M);
    const ringP = basis.clone().addScaledVector(dir, L + 0.07);
    const ring = new THREE.TorusGeometry(0.07, 0.022, 12, 32); ring.translate(ringP.x, ringP.y, 0);
    return [{ kind: 'blade', geo: blade }, { kind: 'grip', geo: gripGeo }, { kind: 'bright', geo: neck }, { kind: 'grip', geo: ring }];
  },
  bayonet: () => [
    { kind: 'blade', geo: profile([[0.0, 0.02], [0.22, 0.02], [0.27, -0.005], [0.2, -0.025], [0.0, -0.022]], 0.012, 0.003) },
    { kind: 'bright', geo: boxMesh(0.016, 0.075, 0.03, -0.005, 0.0) },
    { kind: 'grip', geo: profile([[-0.15, 0.02], [-0.013, 0.02], [-0.013, -0.022], [-0.15, -0.026]], 0.03) },
    { kind: 'bright', geo: boxMesh(0.02, 0.04, 0.034, -0.16, -0.003) },
  ],
  flip: () => [
    { kind: 'blade', geo: profile([[0.0, 0.018], [0.14, 0.025], [0.2, 0.0], [0.12, -0.022], [0.0, -0.02]], 0.01, 0.003) },
    { kind: 'grip', geo: profile([[-0.16, 0.022], [0.0, 0.022], [0.0, -0.024], [-0.15, -0.03], [-0.17, -0.005]], 0.026) },
  ],
  butterfly: () => [
    { kind: 'blade', geo: profile([[0.0, 0.016], [0.17, 0.016], [0.21, 0.0], [0.16, -0.014], [0.0, -0.014]], 0.01, 0.003) },
    { kind: 'grip', geo: profile(rect(-0.19, 0.016, 0.0, 0.036), 0.022) },
    { kind: 'grip', geo: profile(rect(-0.19, -0.034, 0.0, -0.014), 0.022) },
    { kind: 'bright', geo: cyl(0.01, -0.195, -0.185, 0.0) },
  ],
};
export const MODELS = Object.keys(PLAN), WEAPONS3D = ['ak', 'awp', 'pistol', 'smg'], KNIFE3D = ['karambit', 'bayonet', 'flip', 'butterfly'];

// ---------- Materials ----------
const PATTERNTEX = {};
export function patternTex(name, seed = 1, rep = 6) {
  const k = name + seed + rep; if (PATTERNTEX[k]) return PATTERNTEX[k];
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; drawPattern(cv.getContext('2d'), name, 0, 0, 256, 256, seed);
  const t = canvasTex(cv); t.magFilter = THREE.LinearFilter; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8;
  return PATTERNTEX[k] = t;
}
// o.lacquer: paint color (rarity), o.pattern: paint pattern for paint and blade (e.g. 'hardened'), o.grip, o.glowing
export function materials(o = {}) {
  const tex = o.pattern ? patternTex(o.pattern, o.seed || 1, o.rep || 6) : null;
  return {
    lacquer: new THREE.MeshPhongMaterial({ color: tex ? '#ffffff' : (o.lacquer || '#4b69ff'), map: tex, emissive: new THREE.Color(o.lacquer || '#4b69ff').multiplyScalar(o.glowing ?? 0.08), shininess: 50, specular: '#666677' }),
    metal: new THREE.MeshPhongMaterial({ color: '#2c2f38', shininess: 70, specular: '#8890a8' }),
    bright: new THREE.MeshPhongMaterial({ color: '#9aa1ae', shininess: 90, specular: '#ffffff' }),
    wood: new THREE.MeshPhongMaterial({ color: o.wood || '#7a4320', shininess: 25, specular: '#3a2a1a' }),
    glass: new THREE.MeshPhongMaterial({ color: '#2a6cff', emissive: '#1a4cff', shininess: 120, specular: '#ffffff' }),
    blade: new THREE.MeshPhongMaterial({ color: tex ? '#ffffff' : (o.blade || '#c9d0dc'), map: tex, emissiveMap: tex, emissive: tex ? '#ffffff' : '#000000', emissiveIntensity: o.glowing ?? 0.18, shininess: 110, specular: '#eef3ff' }),
    grip: new THREE.MeshPhongMaterial({ color: o.grip || '#1d2448', shininess: 30, specular: '#333344' }),
  };
}
const PARTS = {};
const parts = name => PARTS[name] ||= PLAN[name]();

export function model(name, o = {}) {
  const M = materials(o), g = new THREE.Group();
  for (const t of parts(name)) g.add(new THREE.Mesh(t.geo, M[t.kind]));
  if (o.size) g.scale.setScalar(o.size);
  return g;
}
// many copies: one instance group per part, all with the same matrix
export function instances(name, n, o = {}) {
  const M = materials({ ...o, lacquer: '#ffffff', glowing: 0.04 }), g = new THREE.Group();
  const ims = parts(name).map(t => { const im = new THREE.InstancedMesh(t.geo, M[t.kind], n); g.add(im); return { im, kind: t.kind }; });
  const B = { g, n };
  B.set = (i, m4) => { for (const x of ims) x.im.setMatrixAt(i, m4); };
  B.color = (i, c) => { const col = new THREE.Color(c); for (const x of ims) if (x.kind === 'lacquer' || x.kind === (o.tint || 'lacquer')) x.im.setColorAt(i, col); };
  B.done = () => { for (const x of ims) { x.im.instanceMatrix.needsUpdate = true; if (x.im.instanceColor) x.im.instanceColor.needsUpdate = true; } };
  return B;
}

// ---------- Icons: render the model small, then outline -> pixel art with shading ----------
const ICON = {};
export function icon(name, o = {}) {
  const key = name + JSON.stringify(o); if (ICON[key]) return ICON[key];
  const R = K.renderer, sc = new THREE.Scene();
  sc.add(new THREE.HemisphereLight('#ffffff', '#40405a', 1.6));
  const d = new THREE.DirectionalLight('#ffffff', 2.2); d.position.set(0.3, 1, 1.2); sc.add(d);
  const m = model(name, o); sc.add(m);
  const bb = new THREE.Box3().setFromObject(m), gr = bb.getSize(new THREE.Vector3()), mi = bb.getCenter(new THREE.Vector3());
  const pw = o.px || 72, rim = 2, asp = gr.x / gr.y, ph = Math.max(8, Math.round(pw / asp));
  const cam = new THREE.OrthographicCamera(-gr.x / 2, gr.x / 2, gr.y / 2, -gr.y / 2, -5, 5); cam.position.set(mi.x, mi.y, 2); cam.lookAt(mi.x, mi.y, 0);
  const iw = pw - 2 * rim, ih = ph - 2 * rim;
  const rt = new THREE.WebGLRenderTarget(iw, ih, { type: THREE.UnsignedByteType });
  const old = R.getRenderTarget(), oldC = R.getClearColor(new THREE.Color()), oldA = R.getClearAlpha(), oldTM = R.toneMapping;
  R.setRenderTarget(rt); R.setClearColor(0x000000, 0); R.clear(); R.render(sc, cam);
  const px = new Uint8Array(iw * ih * 4); R.readRenderTargetPixels(rt, 0, 0, iw, ih, px);
  R.setRenderTarget(old); R.setClearColor(oldC, oldA); rt.dispose();
  const cv = document.createElement('canvas'); cv.width = pw; cv.height = ph; const c = cv.getContext('2d');
  const id = c.createImageData(pw, ph), A = (x, y) => (x >= 0 && y >= 0 && x < iw && y < ih) ? px[((ih - 1 - y) * iw + x) * 4 + 3] > 40 : false;
  const gamma = v => Math.round(255 * Math.pow(v / 255, 1 / 2.2));
  const outline = o.outline || [12, 10, 22];
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const sx = x - rim, sy = y - rim, j = (y * pw + x) * 4;
    if (A(sx, sy)) { const i = ((ih - 1 - sy) * iw + sx) * 4; id.data[j] = gamma(px[i]); id.data[j + 1] = gamma(px[i + 1]); id.data[j + 2] = gamma(px[i + 2]); id.data[j + 3] = 255; }
    else if (A(sx - 1, sy) || A(sx + 1, sy) || A(sx, sy - 1) || A(sx, sy + 1)) { id.data[j] = outline[0]; id.data[j + 1] = outline[1]; id.data[j + 2] = outline[2]; id.data[j + 3] = 255; }
  }
  c.putImageData(id, 0, 0);
  return ICON[key] = cv;
}
// draw an icon into a canvas, centered in a box (pixels stay sharp)
// The icon resolution follows the box: pixel size o.pixel (default 3), the icon fills the box.
export function drawIcon(ctx, name, o, x, y, w, h) {
  const probe = icon(name, { ...o, px: 40 }), asp = probe.width / probe.height, pg = o.pixel || 3;
  const px = Math.max(16, Math.floor(Math.min(w, h * asp) / pg));
  const cv = icon(name, { ...o, px }), s = Math.max(1, Math.floor(Math.min(w / cv.width, h / cv.height)));
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(cv, Math.round(x + (w - cv.width * s) / 2), Math.round(y + (h - cv.height * s) / 2), cv.width * s, cv.height * s);
}
