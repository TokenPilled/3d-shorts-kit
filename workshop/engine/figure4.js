// Figure with expression (core).
// Body from figure3.js (simple, boxes). New face: big eyes with iris and lid, strong brows, blush,
// a hinted nose. How strong is set by the style pack (style.js FIGURE):
// as expressive as the reference, not more.
//
//   const P = figure({ color: '#2c4fa0', hair: '#1d1a24', headphones: '#5fd0ff', strip: '#7fd8ff', seed: 1 });
//   in anim(tl), always in this order (every line sets its part completely, nothing adds up):
//     P.sitAtDesk(); P.typing(tl);               // or pose(P, 'point', k, tl) from figure.js, or P.stand()
//     P.reaction(tl, ctx.word('worth'), 'tired', 'shock');   // or P.expression('joy')
//     P.rest(tl, { gaze: [0.1, 0] });            // breathing, blinking, small head motion, a jolt after a reaction
//   Custom arm poses: P.rest() never overwrites arm rotations; use P.armPose(specOrFn) or P.lockArms = true
//   (or P.stand({ keepArms: true })) if you want explicit arm poses preserved across P.stand()/P.rest().
// Expressions: EXPRESSIONS (calm, tired, shock, joy, laugh, worry, sad, anger, doubt, ponder, proud, fear).
import { THREE, clamp, hash } from './core.js';
import * as F3 from './figure3.js';
import { pose, armsDesk, reachTo, LANDMARKS } from './figure.js';
export { pose, reachTo, LANDMARKS };

// Per expression: lid (0 open .. 1 closed), iris (radius), eye shape (ry), brows [inner, outer] (height, + = higher), mouth, blush
export const EXPRESSIONS = {
  calm: { lid: 0.18, iris: 17, ry: 22, brows: [0, 0], mouth: 'small', red: 0.35 },
  tired: { lid: 0.55, iris: 17, ry: 21, brows: [-3, -6], mouth: 'small', red: 0.3 },
  shock: { lid: 0, iris: 13, ry: 31, brows: [14, 12], mouth: 'o', red: 0.3, round: true },
  joy: { lid: 0.12, iris: 17, ry: 22, brows: [8, 6], mouth: 'smile', red: 0.5 },
  laugh: { lid: 1, iris: 15, ry: 18, brows: [8, 6], mouth: 'open', red: 0.55, sheet: true },
  worry: { lid: 0.12, iris: 15, ry: 24, brows: [12, -4], mouth: 'wavy', red: 0.3 },
  sad: { lid: 0.38, iris: 16, ry: 22, brows: [10, -6], mouth: 'sad', red: 0.35, extra: 'tears' },
  anger: { lid: 0.35, iris: 13, ry: 18, brows: [-12, 6], mouth: 'teeth', red: 0.2 },
  doubt: { lid: 0.4, iris: 14, ry: 18, brows: [-8, 2], mouth: 'skewed', red: 0.25, skewed: true },
  ponder: { lid: 0.25, iris: 14, ry: 19, brows: [6, 2], mouth: 'skewed', red: 0.3, gaze: [8, -6] },
  proud: { lid: 0.3, iris: 15, ry: 19, brows: [4, 4], mouth: 'grin', red: 0.45 },
  fear: { lid: 0, iris: 12, ry: 29, brows: [14, -2], mouth: 'teeth', red: 0.2, round: true, extra: 'sweat' },
};

const TEX = {};
// Face as a transparent plane over the head. closed: blinking (0..1) overrides the lid. gaze: iris offset in px.
export function faceTex(skin, name = 'calm', closed = 0, gaze = [0, 0]) {
  const A = EXPRESSIONS[name] || EXPRESSIONS.calm;
  const lid = Math.max(A.lid, closed), bx = Math.round(gaze[0] + (A.gaze?.[0] ?? 0)), by = Math.round(gaze[1] + (A.gaze?.[1] ?? 0));
  const key = [skin, name, Math.round(lid * 8), bx, by].join('|');
  if (TEX[key]) return TEX[key];
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d');
  const ink = '#1b1420', skinD = '#' + new THREE.Color(skin).multiplyScalar(0.72).getHexString();
  c.lineCap = 'round'; c.lineJoin = 'round';
  const ell = (x, y, rx, ry, f) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill(); };
  const line = (pts, w, f = ink) => {
    c.strokeStyle = f; c.lineWidth = w; c.beginPath();
    pts.forEach((q, i) => i ? c.lineTo(...q) : c.moveTo(...q));
    c.stroke();
  };
  const sheet = (x0, y0, cx, cy, x1, y1, w, f = ink) => {
    c.strokeStyle = f; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1); c.stroke();
  };
  const EX = [76, 180], EY = 114, RX = 34;
  // blush
  if (A.red) for (const x of [48, 208]) ell(x, 170, 28, 15, `rgba(255,112,132,${A.red})`);
  // eyes
  for (const [x, s] of [[EX[0], -1], [EX[1], 1]]) {
    const ry = A.ry;
    if (A.sheet || lid >= 0.95) { sheet(x - RX + 4, EY + 2, x, EY - (A.sheet ? 16 : 2), x + RX - 4, EY + 2, 8); continue; }
    c.save(); c.beginPath(); c.ellipse(x, EY, RX, ry, 0, 0, Math.PI * 2); c.clip();
    c.fillStyle = '#fbf7f0'; c.fillRect(x - RX, EY - ry, 2 * RX, 2 * ry);
    const ix = x + bx, iy = EY + 3 + by;
    ell(ix, iy, A.iris, A.iris * 1.1, '#3f74d6');                     // Iris
    ell(ix, iy + 2, A.iris * 0.62, A.iris * 0.68, '#1d3a86');
    ell(ix, iy + 2, A.iris * 0.36, A.iris * 0.4, '#0d0f1c');          // pupil
    ell(ix - A.iris * 0.38, iy - A.iris * 0.42, A.iris * 0.26, A.iris * 0.26, '#ffffff');   // highlight
    if (lid > 0) { c.fillStyle = skin; c.fillRect(x - RX - 2, EY - ry - 2, 2 * RX + 4, (2 * ry + 4) * lid); }   // the lid covers from above
    c.restore();
    // lid line: strong at the top, at the height of the lid
    const ly = EY - ry + 2 * ry * lid;
    if (lid > 0.05) line([[x - RX - 1, ly + 3], [x, ly - 1], [x + RX + 1, ly + 3]], 6);
    else c.strokeStyle = ink, c.lineWidth = 6, c.beginPath(), c.ellipse(x, EY, RX, ry, 0, Math.PI * 1.05, Math.PI * 1.95), c.stroke();
    if (A.round) {   // shock: light ring around the eye (as in the reference)
      c.strokeStyle = 'rgba(120,190,255,0.85)'; c.lineWidth = 3;
      c.beginPath(); c.ellipse(x, EY, RX + 2, ry + 2, 0, 0, Math.PI * 2); c.stroke();
    }
  }
  // brows: thick bars, inner/outer per expression
  for (const [x, s] of [[EX[0], -1], [EX[1], 1]]) {
    const [bi, ba] = A.brows, y0 = EY - A.ry - 20;
    const inner = [x - s * 22, y0 - bi], outer = [x + s * 26, y0 - ba + 4];
    const shd = A.skewed && s > 0 ? -8 : 0;
    line([[inner[0], inner[1] + shd], [x, Math.min(inner[1], outer[1]) - 4 + shd], [outer[0], outer[1] + shd]], 13);
  }
  // nose: a small shadow
  line([[128, 132], [122, 156], [132, 158]], 5, skinD);
  // mouth (small, as in the reference)
  const MX = 128, MY = 192;
  const fill = (f, col = '#4a1822') => { c.fillStyle = col; c.beginPath(); f(); c.fill(); };
  ({
    small: () => sheet(MX - 14, MY, MX, MY + 3, MX + 14, MY - 1, 6),
    o: () => { fill(() => c.ellipse(MX, MY + 4, 11, 15, 0, 0, 7)); ell(MX, MY + 12, 7, 5, '#c4566a'); },
    smile: () => sheet(MX - 22, MY - 4, MX, MY + 14, MX + 22, MY - 4, 7),
    open: () => {
      fill(() => { c.moveTo(MX - 26, MY - 6); c.quadraticCurveTo(MX, MY + 34, MX + 26, MY - 6); c.closePath(); });
      ell(MX, MY + 12, 10, 6, '#c4566a');
    },
    wavy: () => line([[MX - 18, MY + 2], [MX - 8, MY - 3], [MX + 2, MY + 2], [MX + 12, MY - 3], [MX + 18, MY + 1]], 5),
    sad: () => sheet(MX - 18, MY + 8, MX, MY - 8, MX + 18, MY + 8, 6),
    teeth: () => { fill(() => c.roundRect(MX - 20, MY - 8, 40, 18, 6)); c.fillStyle = '#f2eee4'; c.fillRect(MX - 16, MY - 5, 32, 6); },
    skewed: () => line([[MX - 16, MY + 3], [MX + 2, MY], [MX + 18, MY - 6]], 6),
    grin: () => {
      fill(() => {
        c.moveTo(MX - 24, MY - 6); c.lineTo(MX + 24, MY - 6);
        c.quadraticCurveTo(MX + 20, MY + 18, MX, MY + 18); c.quadraticCurveTo(MX - 20, MY + 18, MX - 24, MY - 6);
      });
      c.fillStyle = '#f2eee4'; c.fillRect(MX - 18, MY - 4, 36, 6);
    },
  }[A.mouth] || (() => {}))();
  const drop = (x, y, h, f) => fill(() => {
    c.moveTo(x, y); c.quadraticCurveTo(x - 10, y + h * 0.9, x, y + h); c.quadraticCurveTo(x + 10, y + h * 0.9, x, y);
  }, f);
  if (A.extra === 'tears') for (const x of EX) drop(x - 6, EY + 22, 34, '#6cc6ff');
  if (A.extra === 'sweat') drop(222, 30, 38, '#8fd3ff');
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return TEX[key] = t;
}

// blinking: fixed times from the seed, every 2–4 s (style pack FIGURE.blink), 0.14 s long
function blink(t, seed, [a, b]) {
  let z = 0.6 + hash(seed) * a, k = 0;
  while (z < t - 0.2 && k++ < 200) z += a + hash(seed * 7.3 + k) * (b - a);
  const d = t - z;
  return d >= 0 && d < 0.14 ? Math.sin(Math.PI * d / 0.14) : 0;
}

export function figure(o = {}) {
  const P = F3.player({ clothes: 'hoodie', color: '#2c4fa0', hair: '#1d1a24', skin: '#e2b48e', headphones: '#5fd0ff', ...o });
  const F = { breathe: 0.012, blink: [2, 4], head: 0.04, ...(o.style || {}) };
  const seed = o.seed ?? 1;
  P.g.userData.figure = true; P.g.name = o.name || 'figure';
  P.LANDMARKS = LANDMARKS;
  P.reachTo = (side, worldTarget) => reachTo(P, side, worldTarget);
  // face: new texture on the same plane as figure3
  P.faceMat.transparent = true;
  let off = 'calm', since = -1;
  const set = (name, closed = 0, gaze = [0, 0]) => {
    const t = faceTex(P.skin, name, closed, gaze);
    if (P.faceMat.map !== t) { P.faceMat.map = t; P.faceMat.needsUpdate = true; }
  };
  P.expression = name => { if (!EXPRESSIONS[name]) throw new Error(`Expression "${name}" does not exist`); off = name; since = -1; set(name); };
  // reaction: expression from -> to on the word (local time tw), with a small head jolt afterwards
  P.reaction = (tl, tw, from, to) => { P.expression(tl < tw ? from : to); since = tl >= tw ? tl - tw : -1; };
  // accent: two glowing strips on the front of the hoodie (reference: cords as light lines)
  if (o.strip !== false) {
    const gl = new THREE.MeshBasicMaterial({ color: o.strip || '#7fd8ff', toneMapped: false });
    for (const s of [-1, 1]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.24, 0.012), gl);
      b.position.set(s * 0.07, 0.52, 0.168); P.torso.add(b);
    }
  }
  let activeArmPose = null;
  P.lockArms = false;
  const snapshotArms = () => ({
    L: { sh: P.armL.sh.rotation.toArray(), el: P.armL.el.rotation.toArray() },
    R: { sh: P.armR.sh.rotation.toArray(), el: P.armR.el.rotation.toArray() },
  });
  const applyArmSpec = (spec, t = 0) => {
    if (!spec) return;
    if (typeof spec === 'function') { spec(P, t); return; }
    for (const [key, arm] of [['L', P.armL], ['R', P.armR]]) {
      const a = spec[key] || spec[key.toLowerCase()];
      if (!a) continue;
      if (Array.isArray(a.sh)) arm.sh.rotation.set(a.sh[0] ?? 0, a.sh[1] ?? 0, a.sh[2] ?? 0);
      if (Array.isArray(a.el)) arm.el.rotation.set(a.el[0] ?? 0, a.el[1] ?? 0, a.el[2] ?? 0);
    }
  };
  // Register an explicit arm pose (spec object { L: { sh, el }, R: { sh, el } } or fn(P, t); pass null to clear).
  P.armPose = (spec, t = 0) => { activeArmPose = spec || null; applyArmSpec(activeArmPose, t); };
  P.sitAtDesk = (top = 0.79, reach = 0.52) => {
    const saved = P.lockArms ? snapshotArms() : null;
    P.sit(); pose(P, 'rest'); armsDesk(P, top, reach);
    if (saved) applyArmSpec(saved);
    if (activeArmPose) applyArmSpec(activeArmPose);
  };
  P.stand = (opts = {}) => {
    const saved = (opts.keepArms || P.lockArms) ? snapshotArms() : null;
    P.sits = false; pose(P, 'rest');
    if (saved) applyArmSpec(saved);
    if (activeArmPose) applyArmSpec(activeArmPose);
  };
  // typing: hands alternate, k = strength (call after P.sitAtDesk)
  P.typing = (t, k = 1) => {
    P.armL.el.rotation.x = P.deskEl + 0.06 * k * Math.max(0, Math.sin(t * 17));
    P.armR.el.rotation.x = P.deskEl + 0.06 * k * Math.max(0, Math.sin(t * 17 + 2.2));
  };
  // clicking: right hand on the mouse, a short press at tk
  P.click = (t, tk) => { P.armR.sh.rotation.z = 0.18; P.armR.el.rotation.x = P.deskEl + (t >= tk && t < tk + 0.12 ? 0.08 : 0); };
  // rest motion: sets head and breathing completely (call last); preserves arm poses
  const BIG_REACT = new Set(['shock', 'fear', 'anger', 'laugh', 'joy']);
  P.rest = (t, r = {}) => {
    const k = r.strength ?? 1;
    const jolt = since >= 0 && since < 0.42 ? Math.sin(Math.PI * since / 0.42) : 0;
    const pop = BIG_REACT.has(off) && since >= 0 && since < 0.34 ? Math.sin(Math.PI * since / 0.34) : 0;
    const breath = F.breathe * k * Math.sin(t * 2.1 + seed);
    if (!r.keepTorso) P.torso.scale.set(1 - 0.045 * pop, 1 + breath + 0.08 * pop, 1 - 0.045 * pop);
    if (!r.keepHead) {
      const [by, bx] = r.gaze || [0, 0];
      const a = F.head * k;
      const nod = bx + a * 0.6 * Math.sin(t * 0.8 + seed) - (0.12 + 0.06 * pop) * jolt, rotate = by + a * Math.sin(t * 0.55 + seed * 2);
      P.head.rotation.set(nod, rotate, a * 0.3 * Math.sin(t * 0.7) + 0.06 * pop * (seed % 2 ? 1 : -1));
      P.head.position.y = 0.05 + (0.025 + 0.02 * pop) * jolt;
    }
    if (activeArmPose && !r.ignoreArmPose) applyArmSpec(activeArmPose, t);
    const z = blink(t, seed, F.blink);
    const bl = r.eyes || [0, 0];
    set(off, EXPRESSIONS[off].sheet ? 0 : Math.round(z * 4) / 4, bl);
  };
  P.expression('calm');
  return P;
}
