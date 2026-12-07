// Automatic geometry check: finds errors before anyone sees them in the video.
//   1. Flicker: two visible surfaces in the same plane, same facing, overlapping (z-fighting)
//   2. Intersect: objects with userData.held that stick into body parts of a figure
//   3. Figures inside each other: body parts (userData.bodypart) of two different figures (userData.figure) overlap (rotated boxes, SAT)
//   4. Severe figure-vs-world penetration (> 5 cm) & attached head/hand child penetration (> 3 cm)
//   5. Frame checks (checkFrame): framing, occlusion, subtitles, light cones, light/bloom blowout
// Call in the page: await window.checkGeometry(t)  ->  { flicker: [...], intersect: [...] }
// From the command line: node workshop/render.js <page> geometry <folder> auto
import { THREE } from './core.js';
import { OBB } from 'three/addons/math/OBB.js';

const EPS = 0.0005;          // distance of the planes below which it flickers for sure (0.5 mm); above that the depth precision is enough
const MIN_AREA = 0.0004;  // ignore smaller overlaps (2 x 2 cm)

const name = o => { const n = []; let x = o; while (x && n.length < 4) { if (x.name) n.push(x.name); x = x.parent; } return (n.join('<') || o.geometry?.type || o.type) + ` @(${o.getWorldPosition(new THREE.Vector3()).toArray().map(v => v.toFixed(2)).join(',')})`; };
const visible = o => { let x = o; while (x) { if (!x.visible) return false; x = x.parent; } return true; };
const hasFlag = (o, ...keys) => { let x = o; while (x) { if (x.userData) for (const k of keys) if (x.userData[k]) return true; x = x.parent; } return false; };
const rawObb = o => { o.geometry.computeBoundingBox(); return new OBB().fromBox3(o.geometry.boundingBox).applyMatrix4(o.matrixWorld); };

// Exact SAT minimum penetration depth (meters) between two OBBs; 0 if separated.
function obbPenetration(A, B) {
  const ae = A.rotation.elements, be = B.rotation.elements;
  const aEx = Math.abs(A.halfSize.x), aEy = Math.abs(A.halfSize.y), aEz = Math.abs(A.halfSize.z);
  const bEx = Math.abs(B.halfSize.x), bEy = Math.abs(B.halfSize.y), bEz = Math.abs(B.halfSize.z);
  const dx = B.center.x - A.center.x, dy = B.center.y - A.center.y, dz = B.center.z - A.center.z;
  let minPen = Infinity;
  const test = (lx, ly, lz) => {
    const len = Math.hypot(lx, ly, lz);
    if (len < 1e-6) return true;
    const inv = 1 / len;
    const nx = lx * inv, ny = ly * inv, nz = lz * inv;
    const pA = Math.abs(ae[0] * nx + ae[1] * ny + ae[2] * nz) * aEx
             + Math.abs(ae[3] * nx + ae[4] * ny + ae[5] * nz) * aEy
             + Math.abs(ae[6] * nx + ae[7] * ny + ae[8] * nz) * aEz;
    const pB = Math.abs(be[0] * nx + be[1] * ny + be[2] * nz) * bEx
             + Math.abs(be[3] * nx + be[4] * ny + be[5] * nz) * bEy
             + Math.abs(be[6] * nx + be[7] * ny + be[8] * nz) * bEz;
    const pen = Math.min(pA + pB - Math.abs(dx * nx + dy * ny + dz * nz), 2 * pA, 2 * pB);
    if (pen <= 0) return false;
    if (pen < minPen) minPen = pen;
    return true;
  };
  for (let i = 0; i < 3; i++) {
    const k = i * 3;
    if (!test(ae[k], ae[k + 1], ae[k + 2]) || !test(be[k], be[k + 1], be[k + 2])) return 0;
  }
  for (let i = 0; i < 3; i++) {
    const ai = i * 3, ax = ae[ai], ay = ae[ai + 1], az = ae[ai + 2];
    for (let j = 0; j < 3; j++) {
      const bj = j * 3, bx = be[bj], by = be[bj + 1], bz = be[bj + 2];
      if (!test(ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx)) return 0;
    }
  }
  return minPen === Infinity ? 0 : minPen;
}

function areas(o) {
  const g = o.geometry, type = g.type;
  const boxMesh = type === 'BoxGeometry' || type === 'RoundedBoxGeometry', plane = type === 'PlaneGeometry';
  if (!boxMesh && !plane) return [];
  g.computeBoundingBox(); const bb = g.boundingBox, c = bb.getCenter(new THREE.Vector3()), h = bb.getSize(new THREE.Vector3()).multiplyScalar(0.5);
  const M = o.matrixWorld, N = new THREE.Matrix3().getNormalMatrix(M), out = [];
  const axes = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];
  const sides = plane ? (o.material.side === THREE.BackSide ? [[2, -1]] : [[2, 1]].concat(o.material.side === THREE.DoubleSide ? [[2, -1]] : [])) : [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]];
  for (const [a, s] of sides) {
    const u = axes[(a + 1) % 3], v = axes[(a + 2) % 3], hu = h.getComponent((a + 1) % 3), hv = h.getComponent((a + 2) % 3);
    if (hu < 1e-4 || hv < 1e-4) continue;
    const m = c.clone().addScaledVector(axes[a], s * h.getComponent(a));
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => m.clone().addScaledVector(u, i * hu).addScaledVector(v, j * hv).applyMatrix4(M));
    const n = axes[a].clone().multiplyScalar(s).applyMatrix3(N).normalize();
    out.push({ n, d: n.dot(corners[0]), corners });
  }
  return out;
}
// overlap of two rectangles in the same plane (projection onto the plane axes, axis-aligned approximation)
function overlap(A, B) {
  const n = A.n, u = new THREE.Vector3().subVectors(A.corners[1], A.corners[0]).normalize(), v = new THREE.Vector3().crossVectors(n, u);
  const box = E => { let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of E) { const x = p.dot(u), y = p.dot(v); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, x1, y0, y1]; };
  const a = box(A.corners), b = box(B.corners);
  const w = Math.min(a[1], b[1]) - Math.max(a[0], b[0]), h = Math.min(a[3], b[3]) - Math.max(a[2], b[2]);
  return w > 0 && h > 0 ? w * h : 0;
}

export function check(scene) {
  const meshes = [];
  scene.traverse(o => { if (o.isMesh && !o.isInstancedMesh && !o.userData.noDepth && !o.userData.inkwash && visible(o) && o.material && !(o.material.blending === THREE.AdditiveBlending)) meshes.push(o); });
  const F = meshes.map(o => ({ o, f: areas(o) })).filter(x => x.f.length);
  const flicker = [];
  for (let i = 0; i < F.length; i++) for (let j = i + 1; j < F.length; j++) {
    const A = F[i], B = F[j];
    if (A.o.parent === B.o && B.o.userData.inkwash) continue;
    const fa0 = A.o.material, fb0 = B.o.material;
    if (fa0 === fb0 || (fa0.color && fb0.color && fa0.color.equals(fb0.color) && !fa0.map && !fb0.map)) continue;   // same color: the overlap is invisible
    for (const fa of A.f) for (const fb of B.f) {
      if (fa.n.dot(fb.n) < 0.999 || Math.abs(fa.d - fb.d) > EPS) continue;
      if (fa.n.y < -0.99) continue;   // the camera does not see undersides
      const fl = overlap(fa, fb);
      if (fl > MIN_AREA) flicker.push({ a: name(A.o), b: name(B.o), area: +fl.toFixed(4) });
    }
  }
  // intersect: held objects against arms and torso (bounding boxes, hands excluded)
  const intersect = [];
  const held = []; scene.traverse(o => { if (o.userData.held && visible(o)) held.push(o); });
  const body = []; scene.traverse(o => { if (o.userData.bodypart && visible(o)) body.push(o); });
  for (const G of held) {
    const bg = new THREE.Box3(); G.traverse(m => { if (m.isMesh && !m.userData.noDepth && visible(m)) bg.expandByObject(m); }); bg.expandByScalar(-0.01);   // glow and decor do not count
    for (const K2 of body) { if (K2.userData.bodypart === 'hand' || K2.userData.bodypart === 'head') continue; const bk = new THREE.Box3().setFromObject(K2); if (bg.intersectsBox(bk)) intersect.push({ item: name(G), body: K2.userData.bodypart + ' ' + name(K2) }); }
  }
  // figures inside each other (when cheering, people's arms once reached into each other)
  const nested = [];
  const root = o => { let x = o; while (x && !x.userData.figure) x = x.parent; return x; };
  const obb = o => { o.geometry.computeBoundingBox(); const b = o.geometry.boundingBox.clone(); b.expandByScalar(-0.01); return new OBB().fromBox3(b).applyMatrix4(o.matrixWorld); };
  const parts = body.map(o => ({ o, w: root(o) })).filter(x => x.w).map(x => ({ ...x, b: obb(x.o), bb: new THREE.Box3().setFromObject(x.o) }));
  for (let i = 0; i < parts.length; i++) for (let j = i + 1; j < parts.length; j++) {
    const A = parts[i], B = parts[j];
    if (A.w === B.w || !A.bb.intersectsBox(B.bb)) continue;
    if (A.b.intersectsOBB(B.b)) nested.push({ a: A.o.userData.bodypart + ' ' + name(A.o), b: B.o.userData.bodypart + ' ' + name(B.o) });
  }
  // severe figure-vs-world penetration (> 5 cm) & fake child meshes penetrating head/hand core (> 3 cm)
  const CHECK_PARTS = new Set(['upperarm', 'forearm', 'hand', 'torso', 'head', 'leg', 'shoe']);
  const figParts = parts.filter(x => CHECK_PARTS.has(x.o.userData.bodypart)).map(x => ({ ...x, ob: rawObb(x.o) }));
  const worldPen = [];
  if (figParts.length) {
    const worldMeshes = [];
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !visible(o) || !o.geometry || !o.material) return;
      if (root(o)) return;
      if (hasFlag(o, 'noDepth', 'noObstacle', 'contactOk', 'held', 'headwear', 'inkwash')) return;
      if (o.material.blending === THREE.AdditiveBlending || (o.material.transparent && (o.material.opacity ?? 1) < 0.5)) return;
      const bb = new THREE.Box3().setFromObject(o);
      if (bb.max.y <= 0.03) return;
      const ob = rawObb(o);
      const minExt = Math.min(Math.abs(ob.halfSize.x), Math.abs(ob.halfSize.y), Math.abs(ob.halfSize.z)) * 2;
      if (minExt < 0.02) return;
      worldMeshes.push({ o, bb, ob });
    });
    for (const fp of figParts) {
      for (const wm of worldMeshes) {
        if (!fp.bb.intersectsBox(wm.bb)) continue;
        const pen = obbPenetration(fp.ob, wm.ob);
        if (pen > 0.05) {
          worldPen.push({ item: `world: ${name(wm.o)} (${Math.round(pen * 100)} cm)`, body: `${fp.o.userData.bodypart} ${name(fp.o)}` });
        }
      }
      if (fp.o.userData.bodypart === 'head' || fp.o.userData.bodypart === 'hand') {
        const container = fp.o.parent;
        if (container && !container.userData.figure) {
          container.traverse(m => {
            if (m === fp.o || !m.isMesh || m.isInstancedMesh || !visible(m) || !m.geometry || !m.material) return;
            if (m.userData.bodypart || hasFlag(m, 'held', 'headwear', 'gripPoint', 'noDepth', 'noObstacle', 'contactOk', 'inkwash')) return;
            if (m.material.blending === THREE.AdditiveBlending || (m.material.transparent && (m.material.opacity ?? 1) < 0.5)) return;
            const mb = new THREE.Box3().setFromObject(m);
            if (!fp.bb.intersectsBox(mb)) return;
            const mo = rawObb(m);
            const minExt = Math.min(Math.abs(mo.halfSize.x), Math.abs(mo.halfSize.y), Math.abs(mo.halfSize.z)) * 2;
            if (minExt < 0.02) return;
            const pen = obbPenetration(fp.ob, mo);
            if (pen > 0.03) {
              worldPen.push({ item: `attached: ${name(m)} (${Math.round(pen * 100)} cm)`, body: `${fp.o.userData.bodypart} ${name(fp.o)}` });
            }
          });
        }
      }
    }
  }
  return { flicker, intersect: intersect.concat(nested.map(x => ({ item: 'figure: ' + x.a, body: 'figure: ' + x.b })), worldPen) };
}

// ---------- 4. Frame check ----------
// Per check time: is the hero object of the shot (s.hero, via camera() in K.FRAME.hero) in frame, not occluded
// (rays from the camera to its parts) and big enough? Is the subtitle as small as in the reference style?
// Targets in FRAME_TARGETS, measured on the reference sheet of the style.
import * as K from './core.js';
import { textRects } from './blocks.js';
import { hull, fixedFrameBox } from './camera.js';
const lerp = (a, b, u) => a + (b - a) * u;
export const FRAME_TARGETS = {
  share: 0.45,      // hero object: max(width share, height share) in the frame, at least (reference median 65 %)
  shareWide: 0.38,  // minimum share for 'wide' template shots (aligned with TEMPLATES.wide.share)
  inFrame: 0.7,       // share of the hull area of the hero inside the frame, at least (cut-off up to 30 % is typical for the style)
  occluded: 0.4,     // share of occluded check rays, at most
  occludedSign: 0.15,   // screen, sign, display as hero: the text must be freely readable (e.g. a player's head in front of a menu)
  subMin: 30, subMax: 40,    // height of the capital letters in the subtitle in px at 1920 frame height (reference 34–36 px)
  subPlacement: [0.12, 0.88],     // center of the subtitle (reference 50 %, moves out of the way of sign text)
  inFrameClose: 0.85,   // for framed heroes (share not false): this much of the hull must be in frame (nothing cut off)
  cone: 2,          // visible light cones in frame, at most
  signAngle: 35,  // hero is a screen, sign or display: angle between view and surface normal, at most
  faceFrontal: 45, faceBig: 0.25,  // face close-up: camera < 45° in front of the face and head > 25 % of the frame height
};
const decor = m => m.userData.noDepth || m.userData.inkwash || m.userData.noObstacle || m.material?.blending === THREE.AdditiveBlending || (m.material?.transparent && (m.material.opacity ?? 1) < 0.5);
function heroParts(H) { const t = []; H.traverse(m => { if (m.isMesh && visible(m) && !decor(m)) t.push(m); }); return t; }

export function checkFrame(scene, cam, t) {
  const Z = FRAME_TARGETS, out = { error: [], hints: [] };
  if (K.FRAME.loadError) {
    out.loadError = K.FRAME.loadError;
    out.error.push(`scene failed to load: ${K.FRAME.loadError}`);
    return out;
  }
  if (K.FRAME.warnings?.length) out.hints.push(...K.FRAME.warnings);
  if (K.FRAME.angle) out.angle = K.FRAME.angle;
  cam.updateMatrixWorld(true); cam.updateProjectionMatrix();   // without a render the camera matrices would be from the last frame
  // subtitles
  const U = K.FRAME.subtitle;
  if (U && U.mesh.visible && U.px) {
    out.subtitlePx = +U.px().toFixed(1);   // nominal size (without the pop-in animation)
    out.subtitleY = +U.placement().toFixed(3);
    if (out.subtitlePx > Z.subMax * 1.05) out.error.push(`subtitle ${out.subtitlePx} px high (at most ${Z.subMax})`);
    if (out.subtitlePx < Z.subMin * 0.9) out.error.push(`subtitle ${out.subtitlePx} px high (at least ${Z.subMin})`);
    // subtitle over text ("now and then it is fine, as long as nothing very important is covered"): only a
    // hint; an error only if it lies on the hero's own sign or screen
    if (U.rect) { const r = U.rect(), H1 = typeof K.FRAME.hero === 'function' ? K.FRAME.hero() : K.FRAME.hero, HL1 = H1 ? [].concat(H1) : [];
      const under = (x, h) => { while (x) { if (x === h) return true; x = x.parent; } return false; };
      const over = textRects().filter(q => q[0] < r[2] && q[2] > r[0] && q[1] < r[3] && q[3] > r[1]);
      if (over.some(q => HL1.some(h => under(q[4], h)))) out.error.push('subtitle lies over the sign or screen of the hero');
      else if (over.length) out.hints.push('subtitle lies over secondary text (allowed if nothing important is covered)'); }
    if (out.subtitleY < Z.subPlacement[0] || out.subtitleY > Z.subPlacement[1]) out.error.push(`subtitle at ${Math.round(out.subtitleY * 100)} % height (target ${Z.subPlacement.map(x => Math.round(x * 100)).join('–')} %)`);
  }
  // text cut off (e.g. ",678.08", "YEAR"): a larger text area sticks out over the frame edge (more than 4 % of its width)
  const H2 = typeof K.FRAME.hero === 'function' ? K.FRAME.hero() : K.FRAME.hero, HL2 = H2 ? [].concat(H2) : [];
  const toHero = m => HL2.some(h => { let x = m; while (x) { if (x === h) return true; x = x.parent; } return false; });
  const ignoredFrameAreas = [];
  for (const [x0, y0, x1, y1, m] of textRects()) {
    const w = x1 - x0, h = y1 - y0;
    if (w * h < 0.02 * K.W * K.H) continue;
    const isHeroText = toHero(m);
    if (m.userData.framearea && !isHeroText) {
      const label = m.userData?.label || m.userData?.text || name(m);
      if (!ignoredFrameAreas.includes(label)) ignoredFrameAreas.push(label);
      continue;   // picture, calendar, clock at the edge: only a flaw for the hero
    }
    const leave = Math.max(0, -x0) + Math.max(0, x1 - K.W);
    if (leave > 0.04 * w && leave < 0.9 * w) {
      const label = m.userData?.label || m.userData?.text || name(m);
      const pos = `x=${Math.round(x0 / K.W * 100)}..${Math.round(x1 / K.W * 100)}% y=${Math.round(y0 / K.H * 100)}..${Math.round(y1 / K.H * 100)}%`;
      out.error.push(`text cut off: ${label} [${isHeroText ? 'hero' : 'bg'}, ${pos}] (${Math.round(leave / w * 100)} % outside)`);
      break;
    }
  }
  if (ignoredFrameAreas.length) out.ignoredFrameAreas = ignoredFrameAreas;
  // count light cones in frame (reference: rare, at most 2) & light/bloom blowout pre-check
  const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
  { let n = 0;
    scene.traverse(o => { if (o.userData.cone && visible(o) && o.material.opacity > 0.02 && fr.intersectsObject(o)) n++; });
    out.cone = n; if (n > Z.cone) out.error.push(`${n} light cones in frame (at most ${Z.cone})`); }
  { const pointLights = [];
    scene.traverse(o => { if (o.isPointLight && visible(o) && o.intensity > 0) pointLights.push({ o, p: o.getWorldPosition(new THREE.Vector3()) }); });
    for (let i = 0; i < pointLights.length; i++) for (let j = i + 1; j < pointLights.length; j++) {
      const A = pointLights[i], B = pointLights[j];
      const dist = A.p.distanceTo(B.p), sumI = A.o.intensity + B.o.intensity;
      if (dist < 0.5 && sumI > 10) out.error.push(`stacked PointLights (${Math.round(dist * 100)} cm apart, combined intensity ${sumI.toFixed(1)} > 10)`);
    }
    if (pointLights.length) {
      const heads = [];
      scene.traverse(o => { if (o.isMesh && o.userData.bodypart === 'head' && visible(o)) heads.push(o); });
      const hp = new THREE.Vector3();
      for (const h of heads) {
        h.getWorldPosition(hp);
        let irr = 0;
        for (const { o: L, p } of pointLights) {
          const dist = hp.distanceTo(p);
          if (L.distance > 0 && dist > L.distance) continue;
          irr += L.intensity / Math.pow(Math.max(0.25, dist), L.decay ?? 2);
        }
        if (irr > 15) out.error.push(`extreme PointLight irradiance at figure head (${irr.toFixed(1)} > 15)`);
      }
    }
    const sc = new THREE.Vector3(), sz = new THREE.Vector3(), brightPanels = [];
    scene.traverse(o => {
      if (!o.isMesh || o.isInstancedMesh || !visible(o) || !o.geometry || !o.material) return;
      if (hasFlag(o, 'noDepth', 'noObstacle', 'inkwash')) return;
      const m = o.material;
      if (!m.isMeshBasicMaterial || m.toneMapped !== false || m.map) return;
      if (m.blending === THREE.AdditiveBlending || (m.transparent && (m.opacity ?? 1) < 0.5)) return;
      const c = m.color;
      if (!c) return;
      const luma = 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
      if (luma <= 0.65) return;
      o.geometry.computeBoundingBox();
      o.geometry.boundingBox.getSize(sz);
      o.getWorldScale(sc);
      const dims = [sz.x * Math.abs(sc.x), sz.y * Math.abs(sc.y), sz.z * Math.abs(sc.z)].sort((a, b) => a - b);
      const area = dims[1] * dims[2];
      if (area > 1.0 && fr.intersectsObject(o)) brightPanels.push(`${name(o)} (${area.toFixed(1)} m2, luma ${luma.toFixed(2)})`);
    });
    if (brightPanels.length) out.error.push(`bright un-tonemapped panel blowing bloom: ${brightPanels.slice(0, 2).join(', ')}`); }
  const H0 = typeof K.FRAME.hero === 'function' ? K.FRAME.hero() : K.FRAME.hero;
  if (!H0) { out.error.push('shot without a hero object (s.hero missing)'); return out; }
  const HS = [].concat(H0).filter(visible);   // lists are allowed too (two displays, a group of figures)
  out.hero = [].concat(H0).map(h => h.name || h.userData.name || h.children[0]?.geometry?.type || 'hero').join('+').slice(0, 60);
  if (!HS.length) { out.error.push(`hero object ${out.hero} is invisible`); return out; }
  const parts = HS.flatMap(heroParts);
  if (!parts.length) { out.error.push(`hero object ${out.hero} has no visible parts`); return out; }
  // project the hull (corners of all parts, or pinned userData.frameBox), share in frame and size
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, back = false;
  const v = new THREE.Vector3(), bb = new THREE.Box3();
  const fb = fixedFrameBox(HS);
  if (fb) {
    for (let i = 0; i < 8; i++) {
      v.set(i & 1 ? fb.max.x : fb.min.x, i & 2 ? fb.max.y : fb.min.y, i & 4 ? fb.max.z : fb.min.z);
      const vc = v.clone().applyMatrix4(cam.matrixWorldInverse); if (vc.z > -cam.near) { back = true; continue; }
      v.project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
    }
  } else {
    for (const m of parts) {
      bb.copy(hull(m));
      for (let i = 0; i < 8; i++) {
        v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(m.matrixWorld);
        const vc = v.clone().applyMatrix4(cam.matrixWorldInverse); if (vc.z > -cam.near) { back = true; continue; }
        v.project(cam); x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y);
      }
    }
  }
  const cx0 = Math.max(-1, x0), cx1 = Math.min(1, x1), cy0 = Math.max(-1, y0), cy1 = Math.min(1, y1);
  const full = Math.max(1e-6, (x1 - x0) * (y1 - y0)), inside = Math.max(0, cx1 - cx0) * Math.max(0, cy1 - cy0);
  out.inFrame = +(back ? Math.min(0.5, inside / full) : inside / full).toFixed(2);
  out.fills = +(inside / 4).toFixed(2);   // share of the frame covered by the hero's hull (a big hero may stick out over the edge)
  out.width = +(Math.max(0, cx1 - cx0) / 2).toFixed(2); out.height = +(Math.max(0, cy1 - cy0) / 2).toFixed(2);
  out.share = Math.max(out.width, out.height);
  out.centerY = +(1 - ((cy0 + cy1) / 2 + 1) / 2).toFixed(2);   // 0 = top
  out.figure = HS.some(h => h.userData.figure);
  // screen, sign, display as hero: not too skewed (otherwise "you can't see anything of the screen any more")
  // Door-mounted screens (userData.doorScreen = true on the mesh or an ancestor) suppress the skew hint when the door opens.
  let hasClosedSign = false;
  { const under = (x, h) => { while (x) { if (x === h) return true; x = x.parent; } return false; };
    const isDoorScreen = m => { let x = m; while (x) { if (x.userData?.doorScreen) return true; x = x.parent; } return false; };
    const signs = K.FRAME.texts.filter(m => visible(m) && HS.some(h => under(m, h)));
    let wmax = -1, nonDoorMax = -1;
    for (const m of signs) {
      const n = new THREE.Vector3(0, 0, 1).applyMatrix3(new THREE.Matrix3().getNormalMatrix(m.matrixWorld)).normalize();
      const toCam = cam.position.clone().sub(m.getWorldPosition(new THREE.Vector3())).normalize();
      const deg = Math.acos(Math.max(-1, Math.min(1, n.dot(toCam)))) * 180 / Math.PI;
      wmax = Math.max(wmax, deg);
      if (!isDoorScreen(m)) nonDoorMax = Math.max(nonDoorMax, deg);
    }
    if (signs.length && wmax <= Z.signAngle) hasClosedSign = true;
    if (nonDoorMax >= 0) {
      out.signAngle = Math.round(nonDoorMax);
      if (nonDoorMax > Z.signAngle) out.hints.push(`sign/screen of the hero ${out.signAngle}° skewed (at most ${Z.signAngle}°)`);
    } }
  // frontal face close-up: only a hint (the shot list decides)
  { const root = o => { let x = o; while (x && !x.userData.figure) x = x.parent; return x; };
    const figs = new Set(); HS.forEach(h => { const w = root(h); if (w) figs.add(w); else h.traverse(o => { if (o.userData.figure) figs.add(o); }); });
    for (const F of figs) {
      let head = null; F.traverse(o => { if (!head && o.userData.bodypart === 'head') head = o; }); if (!head || !visible(head)) continue;
      const front = new THREE.Vector3(0, 0, 1).applyQuaternion(head.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();   // head turn counts too
      const kp = head.getWorldPosition(new THREE.Vector3()), toCam = cam.position.clone().sub(kp).setY(0).normalize();
      const w = Math.acos(Math.max(-1, Math.min(1, front.dot(toCam)))) * 180 / Math.PI;
      const kb = new THREE.Box3().setFromObject(head);
      let y0 = 1e9, y1 = -1e9; for (let i = 0; i < 8; i++) { const q = new THREE.Vector3(i & 1 ? kb.max.x : kb.min.x, i & 2 ? kb.max.y : kb.min.y, i & 4 ? kb.max.z : kb.min.z).project(cam); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
      const up = (Math.min(1, y1) - Math.max(-1, y0)) / 2;
      if (w < Z.faceFrontal && up > Z.faceBig) { out.faceClose = true; out.faceAware = !!K.FRAME.frontal;
        if (!K.FRAME.frontal) out.hints.push(`face frontal and close (${Math.round(w)}°, head ${Math.round(up * 100)} % of the height) without frontal: true`); break; }
    } }
  if (K.FRAME.target !== false ? out.inFrame < Z.inFrameClose : (out.inFrame < Z.inFrame && out.fills < 0.45)) out.error.push(`hero ${out.hero} only ${Math.round(out.inFrame * 100)} % in frame (cut off)`);
  const minShare = (K.FRAME.kind === 'wide' || (typeof K.FRAME.target === 'number' && K.FRAME.target <= 0.46)) ? Z.shareWide : Z.share;
  if (out.share < minShare && K.FRAME.target !== false) out.error.push(`hero ${out.hero} too small: ${Math.round(out.width * 100)} % width, ${Math.round(out.height * 100)} % height (min. ${Math.round(minShare * 100)} %)`);
  // occlusion: 9×9 rays through the visible hull rectangle. Only rays that hit the hero count; a ray is
  // occluded if something else (no decor, no glass) is hit first.
  const blockers = []; scene.traverse(o => { if (o.isMesh && visible(o) && !decor(o)) blockers.push(o); });
  const isHero = o => { let x = o; while (x) { if (HS.includes(x)) return true; x = x.parent; } return false; };
  const rc = new THREE.Raycaster(); let toCam = 0, n = 0; const ndc = new THREE.Vector2();
  for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) {
    ndc.set(lerp(cx0, cx1, (i + 0.5) / 9), lerp(cy0, cy1, (j + 0.5) / 9)); rc.setFromCamera(ndc, cam); rc.near = cam.near;
    const th = rc.intersectObjects(parts, false)[0]; if (!th) continue;
    n++; rc.far = th.distance - 0.01; const before = rc.intersectObjects(blockers, false).find(h => !isHero(h.object)); rc.far = Infinity;
    if (before) { toCam++; out.occluder ||= name(before.object); }
  }
  out.occluded = n ? +(toCam / n).toFixed(2) : 1;
  const limit = (out.signAngle != null || hasClosedSign) ? Z.occludedSign : Z.occluded;
  if (out.occluded > limit) out.error.push(`hero ${out.hero} ${Math.round(out.occluded * 100)} % occluded` + (out.occluder ? ` (by ${out.occluder})` : ''));
  return out;
}
