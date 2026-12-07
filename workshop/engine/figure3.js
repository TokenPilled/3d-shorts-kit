// Simple figures: chunky silhouette, simple face, rim light.
// Same joint rig as figure.js (hips, torso, neck, head, armL/R {sh, el, hand}, legL/R {hip, knee}),
// so pose() and feeling() from figure.js work unchanged.
// Deliberately left out: fingers, iris and highlights, blush, nose, cords, cuffs, belts, soles.
import { THREE, contact } from './core.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const RB = {};
const rgeo = (w, h, d, r) => RB[[w, h, d, r].join()] ||= new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
const part = (w, h, d, r, m, x, y, z, p) => { const b = new THREE.Mesh(rgeo(w, h, d, r), m); b.position.set(x, y, z); p.add(b); return b; };
const darker = (c, f = 0.75) => '#' + new THREE.Color(c).multiplyScalar(f).getHexString();

// Rim light: surfaces that stand almost edge-on to the camera light up in the light color, more at the top than at the bottom.
// That way the figures stand out from the background even in half-darkness (like the back light of the reference style).
export function edge(mat, color = '#7aa8ff', strength = 0.55) {
  mat.userData.edge = { color: new THREE.Color(color), strength };
  mat.onBeforeCompile = sh => {
    sh.uniforms.uEdge = { value: mat.userData.edge.color }; sh.uniforms.uEdgeK = { value: mat.userData.edge.strength };
    sh.fragmentShader = 'uniform vec3 uEdge; uniform float uEdgeK;\n' + sh.fragmentShader.replace('#include <opaque_fragment>',
      `{ vec3 nV = normalize(normal); float f = 1.0 - clamp(dot(nV, normalize(vViewPosition)), 0.0, 1.0);
         outgoingLight += uEdge * uEdgeK * pow(f, 3.0) * (0.35 + 0.65 * max(nV.y, 0.0)); }
      #include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'edge';
  return mat;
}
const fabric = (c, k) => edge(new THREE.MeshPhongMaterial({ color: c, shininess: 6, specular: '#1a1a1a' }), k?.color, k?.strength);

// ---------- Face: a few clear shapes ----------
const FACE_CACHE = {};
export function simpleFace(eyes = 'open', mouth = 'line', brows = 'flat', extra = '') {
  const key = [eyes, mouth, brows, extra].join('|'); if (FACE_CACHE[key]) return FACE_CACHE[key];
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d');
  const ink = '#1c1418';
  c.fillStyle = ink; c.strokeStyle = ink; c.lineCap = 'round'; c.lineJoin = 'round';
  const rr = (x, y, w, h, r) => { c.beginPath(); c.roundRect(x - w / 2, y - h / 2, w, h, r); c.fill(); };
  const stroke = (pts, w) => { c.lineWidth = w; c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); c.stroke(); };
  const sheet = (x0, y0, cx, cy, x1, y1, w) => { c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1); c.stroke(); };
  const EX = [86, 170], EY = 118;
  // eyes: dark little blocks, no iris
  const eye = (x, kind, s) => {
    if (kind === 'closed') return sheet(x - 18, EY + 6, x, EY - 12, x + 18, EY + 6, 9);
    let w = 20, h = 34, dx = 0, dy = 0;
    if (kind === 'big') { w = 28; h = 44; }
    if (kind === 'narrow') { h = 10; w = 26; }
    if (kind === 'side') dx = 7 * s;
    if (kind === 'up') dy = -6;
    rr(x + dx, EY + dy, w, h, Math.min(w, h) / 2);
  };
  if (eyes === 'wink') { eye(EX[0], 'open', -1); eye(EX[1], 'closed', 1); } else { eye(EX[0], eyes, -1); eye(EX[1], eyes, 1); }
  // brows: thick bars, slanted per feeling (inner low = angry, inner high = worried)
  const brow = (x, s) => {
    let yi = 78, ya = 78;
    if (brows === 'up') { yi = 66; ya = 66; }
    if (brows === 'angry') { yi = 92; ya = 68; }
    if (brows === 'worry') { yi = 64; ya = 82; }
    stroke([[x - s * 22, ya], [x + s * 20, yi]], 11);
  };
  brow(EX[0], 1); brow(EX[1], -1);   // s = +1 left: outer edge left, inner edge towards the center
  // mouth: one shape
  const MX = 128, MY = 186, red = '#5a1a22';
  const fill = (f, col = red) => { c.fillStyle = col; c.beginPath(); f(); c.fill(); c.fillStyle = ink; };
  ({
    line: () => stroke([[MX - 18, MY], [MX + 18, MY]], 8),
    smile: () => sheet(MX - 26, MY - 6, MX, MY + 16, MX + 26, MY - 6, 8),
    grin: () => fill(() => { c.moveTo(MX - 32, MY - 10); c.lineTo(MX + 32, MY - 10); c.quadraticCurveTo(MX + 30, MY + 26, MX, MY + 26); c.quadraticCurveTo(MX - 30, MY + 26, MX - 32, MY - 10); }),
    open: () => fill(() => c.ellipse(MX, MY + 4, 20, 22, 0, 0, 7)),
    o: () => fill(() => c.ellipse(MX, MY + 2, 11, 13, 0, 0, 7)),
    skewed: () => stroke([[MX - 20, MY + 4], [MX + 20, MY - 6]], 8),
    sad: () => sheet(MX - 22, MY + 10, MX, MY - 10, MX + 22, MY + 10, 8),
    shout: () => { fill(() => { c.moveTo(MX - 32, MY + 18); c.quadraticCurveTo(MX, MY - 22, MX + 32, MY + 18); c.lineTo(MX + 24, MY + 30); c.lineTo(MX - 24, MY + 30); c.closePath(); });
      c.fillStyle = '#e6e2d6'; c.beginPath(); c.moveTo(MX - 22, MY + 4); c.quadraticCurveTo(MX, MY - 10, MX + 22, MY + 4); c.lineTo(MX + 20, MY + 9); c.quadraticCurveTo(MX, MY - 4, MX - 20, MY + 9); c.fill(); },
  }[mouth] || (() => stroke([[MX - 18, MY], [MX + 18, MY]], 8)))();
  c.fillStyle = '#7cc8ff';
  if (extra.includes('tears')) for (const x of EX) { c.beginPath(); c.moveTo(x - 4, EY + 22); c.quadraticCurveTo(x - 12, EY + 52, x - 2, EY + 56); c.quadraticCurveTo(x + 8, EY + 50, x - 4, EY + 22); c.fill(); }
  if (extra.includes('sweat')) { c.beginPath(); c.moveTo(214, 40); c.quadraticCurveTo(200, 70, 214, 74); c.quadraticCurveTo(228, 70, 214, 40); c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return FACE_CACHE[key] = t;
}

// ---------- Hairdo made of a few big blocks (cube hair looked odd) ----------
// Head: 0.52 wide, 0.50 high (top edge 0.51), 0.46 deep. No hair block lies flush with a head surface.
// o.hairdo: 'short' (default) | 'quiff' | 'long' | 'parted' | 'bun' | 'bald'; the old switches quiff/long/part/bun/bald still work.
export function hairdo(o, mat) {
  const g = new THREE.Group();
  const kind = o.hairdo || (o.bald ? 'bald' : o.long ? 'long' : o.quiff ? 'quiff' : o.part ? 'parted' : o.bun ? 'bun' : 'short');
  if (kind === 'bald') return g;
  const long = kind === 'long' || kind === 'bun';
  part(0.56, 0.1, 0.45, 0.045, mat, 0, 0.545, -0.035, g);                                  // cap, sits 2.5 cm inside the head, at the front behind the forehead (otherwise it looks like a hat)
  part(0.55, long ? 0.52 : 0.26, 0.07, 0.03, mat, 0, long ? 0.3 : 0.42, -0.25, g);        // back of the head
  for (const s of [-1, 1]) part(0.055, long ? 0.44 : 0.15, 0.34, 0.02, mat, s * 0.283, long ? 0.34 : 0.43, -0.05, g);   // sides above the ears
  if (kind === 'quiff') { const b = part(0.42, 0.13, 0.24, 0.05, mat, 0, 0.6, 0.11, g); b.rotation.x = -0.32; }
  else if (kind === 'parted') { const b = part(0.4, 0.1, 0.07, 0.03, mat, 0.07, 0.47, 0.245, g); b.rotation.z = -0.12; part(0.13, 0.07, 0.06, 0.025, mat, -0.18, 0.478, 0.24, g); }
  else { part(0.3, 0.085, 0.06, 0.025, mat, -0.1, 0.465, 0.245, g); part(0.2, 0.07, 0.055, 0.025, mat, 0.14, 0.468, 0.243, g); }   // bangs in two steps
  if (kind === 'bun') part(0.2, 0.17, 0.17, 0.07, mat, 0, 0.62, -0.16, g);
  if (o.beard) part(0.46, 0.1, 0.05, 0.03, mat, 0, 0.05, 0.245, g);
  return g;
}

// ---------- Player (human, simple) ----------
// o.clothes 'hoodie' | 'suit' | 'shirt'; o.color, o.pants, o.skin, o.hair (+ hair options from figure.js), o.headphones (color of the glow ring), o.edge {color, strength}
export function player(o = {}) {
  const K = o.edge || {};
  const skinF = o.skin || '#d9a27c';
  const skin = fabric(skinF, K), top = fabric(o.color || (o.clothes === 'suit' ? '#262b40' : '#2f6f62'), K);
  const hose = fabric(o.hose || '#1e2232', K), shoe = fabric(o.shoes || '#15151b', K);
  const g = new THREE.Group(), hips = new THREE.Group(); hips.position.y = 0.86; g.add(hips); g.userData.figure = true;
  const leg = s => {
    const hip = new THREE.Group(); hip.position.x = s * 0.12; hips.add(hip);
    part(0.21, 0.44, 0.23, 0.03, hose, 0, -0.2, 0, hip).userData.bodypart = 'leg';
    const knee = new THREE.Group(); knee.position.y = -0.42; hip.add(knee);
    part(0.2, 0.34, 0.22, 0.03, hose, 0, -0.16, 0, knee).userData.bodypart = 'leg';
    part(0.22, 0.1, 0.32, 0.03, shoe, 0, -0.39, 0.05, knee).userData.bodypart = 'shoe';
    return { hip, knee };
  };
  const legL = leg(-1), legR = leg(1);
  part(0.46, 0.12, 0.26, 0.03, hose, 0, 0.02, 0, hips);
  const torso = new THREE.Group(); hips.add(torso);
  const chest = part(0.56, 0.62, 0.32, 0.05, top, 0, 0.37, 0, torso); chest.userData.bodypart = 'torso';
  if (o.clothes === 'hoodie') part(0.44, 0.14, 0.18, 0.06, top, 0, 0.65, -0.12, torso);        // hood at the neck (top edge 0.72, not flush with the neck at 0.74)
  if (o.clothes === 'suit') {
    // only two big shapes: a light shirt triangle and a tie, both with a gap in front of the chest (no coplanar surfaces)
    const v = new THREE.Shape([new THREE.Vector2(-0.09, 0), new THREE.Vector2(0.09, 0), new THREE.Vector2(0, -0.22)]);
    const shirt = new THREE.Mesh(new THREE.ShapeGeometry(v), fabric('#cfcbd6', K)); shirt.position.set(0, 0.68, 0.163); torso.add(shirt);
    const kr = new THREE.Shape([new THREE.Vector2(-0.025, 0), new THREE.Vector2(0.025, 0), new THREE.Vector2(0.035, -0.26), new THREE.Vector2(0, -0.3), new THREE.Vector2(-0.035, -0.26)]);
    const tie = new THREE.Mesh(new THREE.ExtrudeGeometry(kr, { depth: 0.012, bevelEnabled: false }), fabric(o.tie || '#b8303a', K)); tie.position.set(0, 0.66, 0.166); torso.add(tie);
  }
  const neck = new THREE.Group(); neck.position.y = 0.68; torso.add(neck);
  part(0.16, 0.08, 0.16, 0.02, skin, 0, 0.02, 0, neck);
  const head = new THREE.Group(); head.position.y = 0.05; neck.add(head);
  const headSkin = fabric(skinF, K);   // own material: with anger only the head turns red
  const headBox = part(0.52, 0.5, 0.46, 0.04, headSkin, 0, 0.26, 0, head); headBox.userData.bodypart = 'head';
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.44), new THREE.MeshLambertMaterial({ map: simpleFace(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }));
  face.position.set(0, 0.24, 0.232); face.userData.noDepth = true; head.add(face);
  const hair = hairdo(o, fabric(o.hair || '#221a16', K)); hair.userData.headwear = true; head.add(hair);
  if (o.headphones) {
    const hp = new THREE.Group(); hp.userData.headwear = true; head.add(hp);
    const plastic = fabric('#1a1c24', K), ring = new THREE.MeshBasicMaterial({ color: o.headphones, toneMapped: false });
    const hanger = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.03, 8, 24, Math.PI), plastic); hanger.position.set(0, 0.26, 0); hanger.scale.set(1, 1.12, 1); hp.add(hanger);
    for (const s of [-1, 1]) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.07, 20), plastic); m.rotation.z = Math.PI / 2; m.position.set(s * 0.3, 0.24, 0); hp.add(m);
      const r = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 6, 24), ring); r.rotation.y = Math.PI / 2; r.position.set(s * 0.337, 0.24, 0); hp.add(r);
    }
  } else for (const s of [-1, 1]) part(0.05, 0.11, 0.09, 0.015, headSkin, s * 0.27, 0.23, 0, head).userData.headwear = true;
  const arm = s => {
    const sh = new THREE.Group(); sh.position.set(s * 0.36, 0.6, 0); torso.add(sh);
    part(0.17, 0.36, 0.19, 0.04, top, 0, -0.14, 0, sh).userData.bodypart = 'upperarm';
    const el = new THREE.Group(); el.position.y = -0.32; sh.add(el);
    part(0.155, 0.28, 0.175, 0.04, o.clothes === 'shirt' ? skin : top, 0, -0.13, 0, el).userData.bodypart = 'forearm';
    // hand: one block (mitten), grip point on the inside
    const hand = new THREE.Group(); hand.position.y = -0.28; el.add(hand);
    part(0.12, 0.14, 0.14, 0.035, skin, 0, -0.065, 0, hand).userData.bodypart = 'hand';
    const gripPoint = new THREE.Group(); gripPoint.position.set(-s * 0.065, -0.08, 0); gripPoint.userData.gripPoint = true; hand.add(gripPoint);
    return { sh, el, hand, gripPoint, H: { grab: k => { hand.rotation.z = -s * 0.25 * k; } } };
  };
  const armL = arm(-1), armR = arm(1);
  contact(0.9, 0.7, g);
  const P = { g, hips, torso, neck, head, headMesh: headBox, sideMat: headSkin, faceMat: face.material, skin: skinF, faceSkin: skinF, extra: '', armL, armR, legL, legR, type: 'human' };
  P.face = (eyes, mouth, brows) => { const t = simpleFace(eyes, mouth, brows, P.extra); if (face.material.map !== t) { face.material.map = t; face.material.needsUpdate = true; } };
  P.sit = () => { P.sits = true; hips.position.y = 0.5; for (const L of [legL, legR]) { L.hip.rotation.x = -Math.PI / 2; L.knee.rotation.x = Math.PI / 2; } };
  P.grab = (side, k) => (side === 'l' ? armL : armR).H.grab(k);
  P.face('open', 'line', 'flat');
  return P;
}
