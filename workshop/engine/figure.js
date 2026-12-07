// Box figures: pixel faces, cube hair, joints, arms onto tables via IK.
import { THREE, canvasTex, mat, box, boxGeo, contact, hash, clamp } from './core.js';

// ---------- Faces (16x16 pixels, nearest) ----------
export const FACE = {};
export function faceTex(skin, eyes = 'open', mouth = 'line', brows = 'flat', extra = '') {
  const key = [skin, eyes, mouth, brows, extra].join('|');
  if (FACE[key]) return FACE[key];
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
  const P = (x, y, w, h, col) => { c.fillStyle = col; c.fillRect(x * 4, y * 4, w * 4, h * 4); };
  P(0, 0, 16, 16, skin);
  const dark = '#1b1530', white = '#f4f1ea';
  // eyes
  const eye = (x) => {
    if (eyes === 'closed') P(x, 7, 3, 1, dark);
    else if (eyes === 'narrow') { P(x, 7, 3, 1, dark); P(x + 1, 6, 1, 1, dark); }
    else if (eyes === 'big') { P(x, 4, 3, 4, white); P(x + 1, 5, 2, 2, dark); }
    else if (eyes === 'side') { P(x, 5, 3, 3, white); P(x + 2, 6, 1, 2, dark); }
    else if (eyes === 'up') { P(x, 5, 3, 3, white); P(x + 1, 5, 1, 2, dark); }
    else { P(x, 5, 3, 3, white); P(x + 1, 6, 2, 2, dark); }
  };
  if (eyes === 'wink') { eye(3); P(10, 7, 3, 1, dark); P(9, 6, 1, 1, dark); } else { eye(3); eye(10); }
  if (extra.includes('glasses')) { c.strokeStyle = dark; c.lineWidth = 4; c.strokeRect(2 * 4 + 2, 4 * 4 + 2, 4 * 4, 4 * 4); c.strokeRect(9 * 4 + 2, 4 * 4 + 2, 4 * 4, 4 * 4); P(6, 5, 3, 1, dark); }
  // brows
  const b = { flat: [[3, 3, 3], [10, 3, 3]], up: [[3, 2, 3], [10, 2, 3]], angry: [[4, 3, 3], [9, 3, 3]], worry: [[3, 3, 3], [10, 3, 3]] }[brows] || [[3, 3, 3], [10, 3, 3]];
  if (brows === 'angry') { P(3, 2, 1, 1, dark); P(4, 3, 2, 1, dark); P(12, 2, 1, 1, dark); P(10, 3, 2, 1, dark); }
  else if (brows === 'worry') { P(5, 2, 1, 1, dark); P(3, 3, 2, 1, dark); P(10, 2, 1, 1, dark); P(11, 3, 2, 1, dark); }
  else for (const [x, y, w] of b) P(x, y, w, 1, dark);
  // cheeks
  if (extra.includes('red')) { P(2, 9, 2, 1, 'rgba(255,90,90,0.55)'); P(12, 9, 2, 1, 'rgba(255,90,90,0.55)'); }
  // mouth
  const M = {
    line: () => P(6, 11, 4, 1, dark),
    smile: () => { P(5, 10, 1, 1, dark); P(6, 11, 4, 1, dark); P(10, 10, 1, 1, dark); },
    grin: () => { P(5, 10, 6, 2, dark); P(6, 10, 4, 1, white); },
    open: () => { P(6, 10, 4, 3, dark); P(7, 12, 2, 1, '#c0455a'); },
    o: () => { P(7, 10, 2, 2, dark); },
    skewed: () => { P(6, 11, 3, 1, dark); P(9, 10, 2, 1, dark); },
    sad: () => { P(5, 12, 1, 1, dark); P(6, 11, 4, 1, dark); P(10, 12, 1, 1, dark); },
    shout: () => { P(5, 10, 6, 4, dark); P(6, 12, 4, 2, '#c0455a'); },
  };
  (M[mouth] || M.line)();
  if (extra.includes('sweat')) { P(13, 1, 1, 2, '#8fd3ff'); P(12, 2, 1, 1, '#8fd3ff'); }
  if (extra.includes('tears')) { P(4, 8, 1, 3, '#5fb8ff'); P(11, 8, 1, 3, '#5fb8ff'); P(4, 11, 1, 1, '#a9dcff'); P(11, 11, 1, 1, '#a9dcff'); }
  return FACE[key] = canvasTex(cv);
}

// ---------- Painted faces (soft, big eyes with a highlight, as in the reference style) ----------
// Same names as faceTex, so that pose/feeling work unchanged. person({ face: 'painted' }).
export function faceTexPainted(skin, eyes = 'open', mouth = 'line', brows = 'flat', extra = '') {
  const key = 'G|' + [skin, eyes, mouth, brows, extra].join('|');
  if (FACE[key]) return FACE[key];
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d');
  const dark = '#2a1b2e', white = '#fbf8f2';
  c.fillStyle = skin; c.fillRect(0, 0, S, S);
  const sh = c.createLinearGradient(0, 0, 0, S); sh.addColorStop(0, 'rgba(255,255,255,0.08)'); sh.addColorStop(1, 'rgba(0,0,0,0.10)'); c.fillStyle = sh; c.fillRect(0, 0, S, S);
  const ell = (x, y, rx, ry, col) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); };
  const stroke = (pts, w, col = dark) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); pts.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q)); c.stroke(); };
  const curve = (x0, y0, cx, cy, x1, y1, w, col = dark) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1); c.stroke(); };
  const EX = [78, 178], EY = 118;
  const eye = (x, kind, side) => {
    if (kind === 'closed') { curve(x - 22, EY + 4, x, EY - 16, x + 22, EY + 4, 9); return; }
    let rx = 24, ry = 29, ix = 0, iy = 4, ir = 15, irY = 19;
    if (kind === 'big') { rx = 28; ry = 35; ir = 11; irY = 13; }
    if (kind === 'narrow') { ry = 13; iy = 2; irY = 11; }
    if (kind === 'side') ix = 8 * side;
    if (kind === 'up') iy = -9;
    ell(x, EY, rx, ry, white);
    c.save(); c.beginPath(); c.ellipse(x, EY, rx, ry, 0, 0, Math.PI * 2); c.clip();
    ell(x + ix, EY + iy, ir, irY, '#3b2a4a'); ell(x + ix, EY + iy + 3, ir * 0.62, irY * 0.62, '#120c18');
    ell(x + ix - ir * 0.35, EY + iy - irY * 0.4, ir * 0.32, ir * 0.32, '#ffffff');
    c.restore();
    c.strokeStyle = dark; c.lineWidth = 5; c.beginPath(); c.ellipse(x, EY, rx, ry, 0, Math.PI * 1.08, Math.PI * 1.92); c.stroke();
  };
  if (eyes === 'wink') { eye(EX[0], 'open', -1); eye(EX[1], 'closed', 1); } else { eye(EX[0], eyes, -1); eye(EX[1], eyes, 1); }
  if (extra.includes('glasses')) { c.strokeStyle = dark; c.lineWidth = 7; for (const x of EX) { c.beginPath(); c.arc(x, EY, 36, 0, 7); c.stroke(); } stroke([[EX[0] + 36, EY], [EX[1] - 36, EY]], 7); }
  // brows
  const BY = 72;
  for (const [x, sx] of [[EX[0], -1], [EX[1], 1]]) {
    if (brows === 'up') curve(x - 24, BY - 4, x, BY - 20, x + 24, BY - 6, 9);
    else if (brows === 'angry') stroke([[x + sx * 26, BY - 10], [x - sx * 22, BY + 10]], 10);
    else if (brows === 'worry') stroke([[x + sx * 24, BY + 6], [x - sx * 22, BY - 10]], 9);
    else curve(x - 24, BY, x, BY - 8, x + 24, BY, 9);
  }
  if (extra.includes('red')) { ell(50, 168, 22, 11, 'rgba(255,90,110,0.45)'); ell(206, 168, 22, 11, 'rgba(255,90,110,0.45)'); }
  // mouth
  const MX = 128, MY = 190;
  const M = {
    line: () => curve(MX - 20, MY, MX, MY + 3, MX + 20, MY, 7),
    smile: () => curve(MX - 26, MY - 6, MX, MY + 18, MX + 26, MY - 6, 8),
    grin: () => { c.fillStyle = dark; c.beginPath(); c.moveTo(MX - 34, MY - 10); c.quadraticCurveTo(MX, MY + 44, MX + 34, MY - 10); c.closePath(); c.fill(); c.fillStyle = white; c.fillRect(MX - 24, MY - 8, 48, 9); },
    open: () => { ell(MX, MY + 4, 22, 24, dark); ell(MX, MY + 16, 13, 9, '#d4566c'); },
    o: () => ell(MX, MY + 2, 11, 13, dark),
    skewed: () => stroke([[MX - 22, MY + 4], [MX + 4, MY], [MX + 24, MY - 8]], 7),
    sad: () => curve(MX - 24, MY + 10, MX, MY - 12, MX + 24, MY + 10, 8),
    shout: () => { c.fillStyle = dark; c.beginPath(); c.moveTo(MX - 34, MY - 12); c.lineTo(MX + 34, MY - 12); c.quadraticCurveTo(MX + 30, MY + 40, MX, MY + 42); c.quadraticCurveTo(MX - 30, MY + 40, MX - 34, MY - 12); c.fill(); c.fillStyle = white; c.fillRect(MX - 28, MY - 12, 56, 8); ell(MX, MY + 30, 16, 8, '#d4566c'); },
  };
  (M[mouth] || M.line)();
  if (extra.includes('tears')) for (const x of EX) { c.fillStyle = '#6cc6ff'; c.beginPath(); c.moveTo(x - 6, EY + 30); c.quadraticCurveTo(x - 16, EY + 62, x - 6, EY + 66); c.quadraticCurveTo(x + 4, EY + 62, x - 6, EY + 30); c.fill(); c.fillStyle = 'rgba(108,198,255,0.6)'; c.fillRect(x - 9, EY + 28, 6, 30); }
  if (extra.includes('sweat')) { c.fillStyle = '#8fd3ff'; c.beginPath(); c.moveTo(222, 40); c.quadraticCurveTo(208, 70, 222, 76); c.quadraticCurveTo(236, 70, 222, 40); c.fill(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return FACE[key] = t;
}

// ---------- Hair made of equally sized cubes ----------
// Rule: hair cubes always lie OUTSIDE the head surfaces (beside the head, above the crown,
// behind the back of the head, bangs in front of the forehead). No surface lies in the same plane as the face,
// so nothing can flicker (z-fighting).
export const HV = 0.075, hairGeo = new THREE.BoxGeometry(HV, HV, HV), hairMat = new THREE.MeshLambertMaterial();
export function hairVox(color, o) {
  const top = 0.48, hw = 0.22, hd = 0.21, c = [];
  const cols = [-3, -2, -1, 0, 1, 2, 3].map(i => i * HV);              // 7 columns = 0.525 m, a bit wider than the head
  const deps = [-3, -2, -1, 0, 1, 2, 3].map(i => i * HV * 0.93);
  for (const x of cols) for (const z of deps) c.push([x, top + HV / 2 - 0.012, z]);       // Deckel
  const side = o.long ? 5 : 2, back = o.long ? 6 : 4;
  for (let r = 0; r < side; r++) for (const s of [-1, 1]) for (const z of deps) {
    if (z > hd - HV * (r === 0 ? 0 : 1.2)) continue;                                      // front left free for the face
    c.push([s * (hw + HV / 2 - 0.004), top - HV / 2 - r * HV, z]);
  }
  for (let r = 0; r < back; r++) for (const x of cols) c.push([x, top - HV / 2 - r * HV, -(hd + HV / 2 - 0.004)]);
  cols.forEach((x, i) => { if (!(o.part && i === 4)) c.push([x, top - 0.012, hd + HV / 2 - 0.022]); });  // Pony
  if (o.quiff) for (const x of cols.slice(1, 6)) for (const z of [hd - HV * 0.5, hd - HV * 1.4]) c.push([x, top + HV * 1.5 - 0.012, z]);
  if (o.bun) for (const x of [-HV / 2, HV / 2]) for (const y of [0, HV]) for (const z of [0, -HV]) c.push([x, top + HV * 1.6 + y, -0.12 + z]);
  const m = new THREE.InstancedMesh(hairGeo, hairMat, c.length);
  const M4 = new THREE.Matrix4(), base = new THREE.Color(color), col = new THREE.Color();
  c.forEach(([x, y, z], i) => {
    M4.makeTranslation(x, y, z); m.setMatrixAt(i, M4);
    col.copy(base).offsetHSL(0, 0, (hash(i * 3.7 + x * 11 + z * 7) - 0.5) * 0.06); m.setColorAt(i, col);   // slight color steps per cube
  });
  return m;
}

// Head-local Y coordinates (in P.head space) for safe placement of hats, mouth covers, and props.
export const LANDMARKS = { chinY: 0.01, mouthY: 0.13, eyeY: 0.26, crownY: 0.51, headHalfW: 0.26 };

// ---------- Figure made of boxes ----------
export function person(o = {}) {
  const skin = o.skin || '#e8b48a', suit = o.suit, shirt = o.shirt || '#3557c9', pants = o.pants || '#1c2033';
  const g = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 0.86; g.add(hips);
  const leg = s => {
    const hip = new THREE.Group(); hip.position.set(s * 0.12, 0, 0); hips.add(hip);
    box(0.18, 0.44, 0.2, pants, 0, -0.22, 0, hip);
    const knee = new THREE.Group(); knee.position.y = -0.44; hip.add(knee);
    box(0.17, 0.4, 0.19, pants, 0, -0.2, 0, knee);
    box(0.19, 0.08, 0.3, o.shoes || '#14141c', 0, -0.39, 0.05, knee);
    return { hip, knee };
  };
  const legL = leg(-1), legR = leg(1);
  const torso = new THREE.Group(); hips.add(torso);
  const wide = o.belly ? 0.64 : 0.52;
  box(wide, 0.62, o.belly ? 0.42 : 0.3, suit || shirt, 0, 0.31, 0, torso);
  if (suit) {
    box(0.16, 0.44, 0.02, o.shirt || '#e9e6f2', 0, 0.39, (o.belly ? 0.21 : 0.15) + 0.006, torso);
    box(0.07, 0.34, 0.02, o.tie || '#2f63e0', 0, 0.36, (o.belly ? 0.21 : 0.15) + 0.016, torso);
  } else if (o.apron) {
    box(0.4, 0.5, 0.02, o.apron, 0, 0.24, 0.16, torso);
  } else if (o.hoodie) {
    box(0.03, 0.18, 0.02, '#eef', -0.07, 0.42, 0.157, torso); box(0.03, 0.18, 0.02, '#eef', 0.07, 0.42, 0.157, torso);
  }
  const neck = new THREE.Group(); neck.position.y = 0.62; torso.add(neck);
  const head = new THREE.Group(); neck.add(head);
  const faceMat = new THREE.MeshLambertMaterial({ map: (o.face === 'painted' ? faceTexPainted : faceTex)(skin), emissive: '#ffffff', emissiveIntensity: 0.06 });
  faceMat.emissiveMap = faceMat.map;
  const sk = new THREE.MeshLambertMaterial({ color: skin });   // own material per figure, so the head color can change (anger)
  const hm = new THREE.Mesh(boxGeo, [sk, sk, sk, sk, faceMat, sk]); hm.scale.set(0.44, 0.46, 0.42); hm.position.y = 0.25; head.add(hm);
  const hair = o.hair || '#2a1d17';
  if (o.bald) box(0.46, 0.06, 0.44, skin, 0, 0.5, 0, head);
  else head.add(hairVox(hair, o));
  if (o.beard) box(0.45, 0.12, 0.05, o.beard, 0, 0.07, 0.21, head);
  const arm = s => {
    const sh = new THREE.Group(); sh.position.set(s * (wide / 2 + 0.08), 0.56, 0); torso.add(sh);
    box(0.15, 0.32, 0.16, suit || shirt, 0, -0.16, 0, sh);
    const el = new THREE.Group(); el.position.y = -0.32; sh.add(el);
    box(0.14, 0.28, 0.15, suit || shirt, 0, -0.14, 0, el);
    const hand = box(0.13, 0.13, 0.13, skin, 0, -0.33, 0, el);
    return { sh, el, hand };
  };
  const armL = arm(-1), armR = arm(1);
  contact(0.9, 0.7, g);
  const P = { g, hips, torso, neck, head, headMesh: hm, sideMat: sk, faceMat, skin, faceSkin: skin, extra: o.extra || '', armL, armR, legL, legR, LANDMARKS };
  P.face = (eyes, mouth, brows) => { const t = (o.face === 'painted' ? faceTexPainted : faceTex)(P.faceSkin, eyes, mouth, brows, P.extra); if (faceMat.map !== t) { faceMat.map = t; faceMat.emissiveMap = t; faceMat.needsUpdate = true; } };
  P.sit = () => { P.sits = true; hips.position.y = 0.5; for (const L of [legL, legR]) { L.hip.rotation.x = -Math.PI / 2; L.knee.rotation.x = Math.PI / 2; } };
  P.rest = () => { for (const A of [armL, armR]) { A.sh.rotation.set(0, 0, 0); A.el.rotation.set(0, 0, 0); } neck.rotation.set(0, 0, 0); torso.rotation.set(0, 0, 0); };
  P.reachTo = (side, worldTarget) => reachTo(P, side, worldTarget);
  return P;
}
// Put the arms on the table with a two-joint calculation (IK): the hand lies on the table top instead of inside it.
// Rule: never place hands on surfaces by eye-balled angles; target height = table height + half the hand size.
export const ARM1 = 0.32, ARM2 = 0.33, HAND = 0.065;
export function armsDesk(P, top = 0.77, reach = 0.48) {
  const sy = P.hips.position.y + 0.56;                    // shoulder height (sitting)
  const dy = top + HAND + 0.005 - sy, dz = reach;
  const d = Math.min(Math.hypot(dy, dz), ARM1 + ARM2 - 0.001);
  const ang = Math.atan2(dz, -dy);                         // angle from straight down towards the front
  const a = Math.acos(clamp((ARM1 * ARM1 + d * d - ARM2 * ARM2) / (2 * ARM1 * d), -1, 1));
  const b = Math.acos(clamp((ARM2 * ARM2 + d * d - ARM1 * ARM1) / (2 * ARM2 * d), -1, 1));
  for (const [A, s] of [[P.armL, -1], [P.armR, 1]]) { A.sh.rotation.x = -(ang - a); A.sh.rotation.z = s * 0.04; A.el.rotation.x = -(a + b); }
  P.deskEl = -(a + b); P.deskSh = -(ang - a);
}

// Aim one arm ('L' or 'R') at a world-space target ([x, y, z] or Vector3).
// Transforms into torso-local space so figure rotY and scale never flip the reach, and stops ~5 cm shy so the hand does not stab past the target.
export function reachTo(P, side, worldTarget) {
  const isLeft = side === 'L' || side === 'l' || side === 'left' || side === -1;
  const A = isLeft ? P.armL : P.armR, s = isLeft ? -1 : 1;
  const target = Array.isArray(worldTarget) ? new THREE.Vector3(worldTarget[0], worldTarget[1], worldTarget[2]) : worldTarget.clone();
  P.g.updateMatrixWorld(true);
  const localT = P.torso.worldToLocal(target);
  const v = localT.sub(A.sh.position);
  const len = v.length();
  if (len < 1e-4) return;
  const L1 = Math.abs(A.el.position.y) || ARM1;
  const L2 = A.hand?.isMesh ? Math.abs(A.hand.position.y) : (Math.abs(A.hand?.position?.y ?? 0.28) + HAND);
  const d = clamp(len - 0.05, Math.abs(L1 - L2) + 0.02, L1 + L2 - 0.002);
  const dir = v.clone().divideScalar(len);
  const cosInt = clamp((L1 * L1 + L2 * L2 - d * d) / (2 * L1 * L2), -1, 1);
  const bend = Math.PI - Math.acos(cosInt);
  A.el.rotation.set(-bend, 0, 0);
  const hy = -L1 - L2 * Math.cos(bend), hz = L2 * Math.sin(bend);
  const beta = Math.atan2(hz, -hy);
  const pole = new THREE.Vector3(s * 0.25, -1, -0.15).normalize();
  if (Math.abs(dir.dot(pole)) > 0.98) pole.set(s, 0, -1).normalize();
  const X = new THREE.Vector3().crossVectors(dir, pole).normalize();
  const perp = new THREE.Vector3().crossVectors(X, dir).normalize();
  const Y = dir.clone().multiplyScalar(-Math.cos(beta)).addScaledVector(perp, -Math.sin(beta));
  const Z = dir.clone().multiplyScalar(Math.sin(beta)).addScaledVector(perp, -Math.cos(beta));
  A.sh.rotation.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, Z), A.sh.rotation.order);
}

// ---------- Poses (vocabulary: "a person does something") ----------
// pose(P, name, k, t): k 0..1 blends from rest into the pose, t only for motions (laughing, walking, cheering, pat_belly).
// Names: rest, point, cheer, hold, crossed, shrug, laugh, walk, hand_chin, cover_mouth, thumbs_up, reach_forward, pat_belly
export function pose(P, name, k = 1, t = 0) {
  const A = { L: P.armL, R: P.armR };
  for (const a of [A.L, A.R]) { a.sh.rotation.set(0, 0, 0); a.el.rotation.set(0, 0, 0); }
  P.torso.rotation.set(0, 0, 0); P.neck.rotation.set(0, 0, 0); P.hips.position.x = 0;
  if (!P.sits) { P.hips.position.y = 0.86; for (const L of [P.legL, P.legR]) { L.hip.rotation.x = 0; L.knee.rotation.x = 0; } }
  const s = (a, x, y, z) => { a.sh.rotation.set(x * k, y * k, z * k); };
  const e = (a, x, y, z) => { a.el.rotation.set(x * k, y * k, z * k); };
  if (name === 'point') { s(A.R, -1.45, 0, -0.12); e(A.R, -0.08, 0, 0); P.torso.rotation.y = -0.12 * k; }
  else if (name === 'cheer') { const w = Math.sin(t * 10) * 0.12; s(A.R, 0, 0, 2.55 + w); s(A.L, 0, 0, -2.55 - w); e(A.R, 0, 0, 0.35); e(A.L, 0, 0, -0.35); P.hips.position.y += Math.abs(Math.sin(t * 5)) * 0.08 * k; }
  else if (name === 'hold') { s(A.R, -0.62, 0, -0.06); s(A.L, -0.62, 0, 0.06); e(A.R, -0.9, 0, 0); e(A.L, -0.9, 0, 0); }
  else if (name === 'crossed') { s(A.R, -0.55, 0, -0.42); s(A.L, -0.6, 0, 0.42); e(A.R, -1.75, 0, -0.35); e(A.L, -1.65, 0, 0.35); }
  else if (name === 'shrug') { s(A.R, -0.25, 0, 0.55); s(A.L, -0.25, 0, -0.55); e(A.R, -1.3, 0, 0); e(A.L, -1.3, 0, 0); P.neck.rotation.z = 0.18 * k; }
  else if (name === 'laugh') { P.torso.rotation.x = -0.16 * k; s(A.R, -0.5, 0, -0.2); e(A.R, -1.3, 0, 0); s(A.L, -0.5, 0, 0.2); e(A.L, -1.3, 0, 0); P.hips.position.y += Math.abs(Math.sin(t * 16)) * 0.025 * k; P.neck.rotation.x = -0.15 * k; }
  else if (name === 'hand_chin') { s(A.R, -0.35, 0, -0.25); e(A.R, -2.35, 0, -0.1); P.neck.rotation.x = 0.1 * k; }
  else if (name === 'cover_mouth') { s(A.R, -1.7, -0.32, 0.08); e(A.R, -1.38, 0, -0.72); s(A.L, -1.7, 0.32, -0.08); e(A.L, -1.38, 0, 0.72); }
  else if (name === 'thumbs_up') { s(A.R, -1.25, 0.12, 0.14); e(A.R, -0.95, 0, 0); s(A.L, -0.1, 0, -0.06); e(A.L, -0.2, 0, 0); }
  else if (name === 'reach_forward') { s(A.R, -1.42, -0.08, 0.04); e(A.R, -0.28, 0, 0); s(A.L, 0.14, 0, -0.06); e(A.L, -0.2, 0, 0); }
  else if (name === 'pat_belly') { const w = Math.sin(t * 9) * 0.1; s(A.R, -0.42, -0.48, -0.15); e(A.R, -1.2 + w, 0, -0.42); s(A.L, -0.08, 0, -0.08); e(A.L, -0.24, 0, 0); }
  else if (name === 'walk') {
    const w = Math.sin(t * 7) * 0.5 * k;
    P.legL.hip.rotation.x = w; P.legR.hip.rotation.x = -w;
    P.legL.knee.rotation.x = Math.max(0, -w) * 0.9; P.legR.knee.rotation.x = Math.max(0, w) * 0.9;
    A.L.sh.rotation.x = -w * 0.8; A.R.sh.rotation.x = w * 0.8;
    P.hips.position.y = 0.86 + Math.abs(Math.cos(t * 7)) * 0.03 * k;
  }
}

// ---------- Feelings (vocabulary: "a person feels something") ----------
// feeling(P, name, k): face and, for anger, head color. k blends the color in (in quarters, so the face cache stays small).
const FACES = {
  neutral: ['open', 'line', 'flat', ''], joy: ['open', 'grin', 'up', 'red'], laugh: ['closed', 'open', 'up', 'red'],
  anger: ['narrow', 'shout', 'angry', ''], shock: ['big', 'o', 'up', ''], sad: ['open', 'sad', 'worry', 'tears'],
  doubt: ['narrow', 'skewed', 'angry', ''], proud: ['wink', 'grin', 'flat', ''], fear: ['big', 'shout', 'worry', 'sweat'],
  ponder: ['side', 'skewed', 'up', ''],
};
export const ANGER_COLOR = '#e0352b';   // red (purple looked like nausea)
export function feeling(P, name, k = 1) {
  const [eyes, mouth, brows, ex] = FACES[name] || FACES.neutral;
  const q = name === 'anger' ? Math.round(clamp(k) * 4) / 4 : 0;
  const c = new THREE.Color(P.skin).lerp(new THREE.Color(ANGER_COLOR), q);
  P.faceSkin = '#' + c.getHexString(); P.sideMat.color.copy(c);
  P.extra = [P.extraBasis ??= P.extra, ex].filter(Boolean).join(' ');
  P.face(eyes, mouth, brows);
}
