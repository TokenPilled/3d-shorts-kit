// Camera per shot: move from p0 to p1, look from l0 to l1, slight sway, a jolt at the cut,
// focus on the look-at point (or s.focus). All values in set coordinates, base = set position.
// s.hero = hero object of the shot (Object3D or a function that returns one).
//   - The camera automatically moves in so close that the hero fills at least K.FRAME.share of the frame (width or height,
//     measured in the middle of the move). The move itself is kept, only the distance to the look-at point shrinks.
//     Switch off per shot with s.share = false, own target value with s.share = 0.5.
//   - checks.js uses this to check every check frame: in frame, not occluded, big enough.
// At most ONE automatic intervention that changes the viewing angle per camera stretch
//   (order: split > figure not frontal > top-down > roll). Before, top-down, figure turn, split and roll
//   added up to very skewed views (a menu screen could hardly be seen any more).
//   Framing (distance, look at the center of the hero) is always allowed. If the hero is a screen, a sign or
//   a display (text area in K.FRAME.texts), there is no automatic angle at all. K.FRAME.angle records how far
//   the automatic camera turned the view compared to the planned move (check report ANGLE).
import { THREE, V, ease, easeOut } from './core.js';
import * as K from './core.js';

export const sway = (t, a = 1) => V(Math.sin(t * 0.9) * 0.012 + Math.sin(t * 2.3) * 0.005, Math.sin(t * 1.3 + 1) * 0.01 + Math.sin(t * 3.1) * 0.004, 0).multiplyScalar(a);

// share of the frame an object (or a list of objects) takes for a given camera: max(width, height) of the projected hull, 0..1
const _v = new THREE.Vector3(), _bb = new THREE.Box3();
const seen = o => { let x = o; while (x) { if (!x.visible) return false; x = x.parent; } return true; };
// local hull of a mesh; for instances (pixel text, server hall) over all instances, not just one pixel
export function hull(m) { if (m.isInstancedMesh) { m.computeBoundingBox(); return m.boundingBox; } m.geometry.boundingBox || m.geometry.computeBoundingBox(); return m.geometry.boundingBox; }
// Explicit framing box (userData.frameBox on hero, ancestor, scene, or explicit spec.frameBox) in world coordinates.
export function fixedFrameBox(items, explicitBox = null) {
  const toBox3 = fb => {
    if (!fb) return null;
    if (fb.isBox3) return fb.clone();
    if (Array.isArray(fb) && fb.length === 2) return new THREE.Box3(V(...fb[0]), V(...fb[1]));
    if (fb.min && fb.max) return new THREE.Box3(
      Array.isArray(fb.min) ? V(...fb.min) : fb.min.clone(),
      Array.isArray(fb.max) ? V(...fb.max) : fb.max.clone(),
    );
    return null;
  };
  if (explicitBox) {
    const fb = toBox3(explicitBox);
    if (fb && !fb.isEmpty()) return fb;
  }
  const bb = new THREE.Box3();
  let found = false;
  for (const o of [].concat(items || []).filter(Boolean)) {
    let x = o;
    while (x) {
      const fb = toBox3(x.userData?.frameBox);
      if (fb && !fb.isEmpty()) {
        if (typeof x.updateWorldMatrix === 'function') {
          x.updateWorldMatrix(true, false);
          fb.applyMatrix4(x.matrixWorld);
        }
        bb.union(fb);
        found = true;
        break;
      }
      x = x.parent;
    }
  }
  if (!found && K.scene?.userData?.frameBox) {
    const fb = toBox3(K.scene.userData.frameBox);
    if (fb && !fb.isEmpty()) { bb.union(fb); found = true; }
  }
  return found ? bb : null;
}
// free path from the look-at point l towards p: distance to the first solid object (without heroes, decor, glass)
const _rc = new THREE.Raycaster();
function freePath(l, p, without) {
  K.scene.updateMatrixWorld(true);
  const blockers = []; K.scene.traverse(o => { if (o.isMesh && !o.userData.noDepth && !o.userData.inkwash && o.material?.blending !== THREE.AdditiveBlending && !(o.material?.transparent && o.material.opacity < 0.5) && seen(o) && !without(o)) blockers.push(o); });
  const d = p.clone().sub(l), max = d.length(); _rc.set(l, d.normalize()); _rc.near = 0.05; _rc.far = max * 2;
  const h = _rc.intersectObjects(blockers, false)[0]; return h ? h.distance : Infinity;
}
export function frameShare(obj, camera, explicitBox = null) {
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, n = 0;
  const fb = fixedFrameBox(obj, explicitBox);
  if (fb) {
    for (let i = 0; i < 8; i++) {
      _v.set(i & 1 ? fb.max.x : fb.min.x, i & 2 ? fb.max.y : fb.min.y, i & 4 ? fb.max.z : fb.min.z).project(camera);
      if (_v.z > 1) continue; n++;
      x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y);
    }
  } else {
    [].concat(obj || []).forEach(o => {
      if (!o || typeof o.traverse !== 'function') return;
      o.traverse(m => {
        if (!m.isMesh || !seen(m) || m.userData.noDepth || m.userData.inkwash) return;
        _bb.copy(hull(m));
        for (let i = 0; i < 8; i++) {
          _v.set(i & 1 ? _bb.max.x : _bb.min.x, i & 2 ? _bb.max.y : _bb.min.y, i & 4 ? _bb.max.z : _bb.min.z).applyMatrix4(m.matrixWorld).project(camera);
          if (_v.z > 1) continue; n++;
          x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y);
        }
      });
    });
  }
  frameShare.rim = n ? Math.max(-x0, x1, -y0, y1) : 0;   // > 1: hull sticks out over the frame edge
  frameShare.center = [(x0 + x1) / 2, (y0 + y1) / 2];
  return n ? Math.max(x1 - x0, y1 - y0) / 2 : 0;
}

const _tmp = new THREE.PerspectiveCamera();
const hashT = (t, k) => { const x = Math.sin(Math.round(t * 1000) * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };

// Split long shots automatically (reference: 34–38 cuts per minute, shot median 1.3 s).
// SH: [{ t0, t1, cams: [{ t, p0, p1, l0, l1, fov, ... }] }] in seconds (call after a time stretch).
// Every camera stretch over o.max (2.4 s) is split into pieces of about 1.5 s. The new piece shows the same look-at point
// from a different angle (at most ±20° around the look-at point) and closer (detail), the way the style covers a machine
// in 3–6 shots. The piece counts as an intervention: camera() sets no top-down, turn or roll there.
export function splitShots(SH, o = {}) {
  const max = o.max ?? 2.4, piece = o.piece ?? 1.5;
  const VAR = [{ a: 0.35, s: 0.9, h: 0.15 }, { a: -0.33, s: 1.0, h: -0.1 }, { a: 0.22, s: 0.8, h: 0.2 }];   // a in radians: 20°, 19°, 13°   // the framing (s.hero) then controls the size
  for (const S of SH) {
    if (S.autoSplit === false) continue;
    const added = [];
    S.cams.forEach((c, k) => {
      const end = S.cams[k + 1]?.t ?? (S.t1 - S.t0), d = end - c.t;
      added.push(c);
      if (d <= max || c.autoSplit === false) return;
      // screen, sign, display as hero: the piece only moves closer, without turning (otherwise e.g. 49° plan + 20° split = 68°)
      let sign = false; try { const H = c.hero ?? S.hero, HL = [].concat((typeof H === 'function' ? H() : H) ?? []);
        sign = HL.some(h => K.FRAME.texts.some(m => { let x = m; while (x) { if (x === h) return true; x = x.parent; } return false; })); } catch (e) {}
      const n = Math.max(2, Math.round(d / piece));
      for (let j = 1; j < n; j++) {
        const v0 = VAR[(j - 1 + Math.round(S.t0 * 10)) % VAR.length], v = sign ? { a: 0, s: 0.85, h: 0 } : v0, remap = (P, L) => {
          const d2 = V(...P).sub(V(...L)), ca = Math.cos(v.a), sa = Math.sin(v.a);
          const x = d2.x * ca - d2.z * sa, z = d2.x * sa + d2.z * ca;
          return [L[0] + x * v.s, L[1] + d2.y * v.s + v.h, L[2] + z * v.s];
        };
        added.push({ ...c, t: c.t + d * j / n, p0: remap(c.p0, c.l0), p1: remap(c.p1, c.l1), blend: Math.max(c.blend ?? 0.003, 0.004), split: true, plan: c.plan ?? { p0: c.p0, p1: c.p1, l0: c.l0, l1: c.l1 } });
      }
    });
    S.cams = added;
  }
  return SH;
}
export function camera(t, s0, base, o = {}) {
  let s = s0;
  const u = ease((t - s.t0) / (s.t1 - s.t0));
  const hero = s.hero ?? o.hero ?? null;
  K.FRAME.hero = hero; K.FRAME.frontal = !!s.frontal;
  const P0 = V(...s.p0), P1 = V(...s.p1), L0 = V(...s.l0), L1 = V(...s.l1);
  const interventions = s.split ? ['split'] : [];   // viewing-angle interventions of this stretch (at most one automatic)
  const H0 = typeof hero === 'function' ? hero() : hero, H0L = H0 ? [].concat(H0) : [];
  const under0 = (x, h) => { while (x) { if (x === h) return true; x = x.parent; } return false; };
  const lit = m => { let x = m; while (x) { if (!x.visible) return false; x = x.parent; } return true; };
  const signHero = H0L.some(h => K.FRAME.texts.some(m => under0(m, h) && lit(m)));   // screen, sign, display: keep the view frontal
  const free = () => !interventions.length && !signHero;
  // figures never frontal (reference: figures at an angle, medium close, often from above): if the camera is less than 25°
  // in front of the face of a figure in the hero, it turns 35° to the side around the look-at point and rises to 25°. Off with s.frontal = true.
  const fig = H0 && !s.frontal && free() ? H0L.find(h => h.userData?.figure) : null;
  if (fig) {
    fig.updateWorldMatrix(true, false);
    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(fig.getWorldQuaternion(new THREE.Quaternion())).setY(0).normalize();
    const toCam = P0.clone().lerp(P1, 0.5).add(base).sub(fig.getWorldPosition(new THREE.Vector3())).setY(0).normalize();
    const w = Math.acos(Math.max(-1, Math.min(1, front.dot(toCam))));
    if (w < 0.44) {
      const a = (hashT(s.t0, 5) < 0.5 ? -1 : 1) * 0.61;
      for (const [P, L] of [[P0, L0], [P1, L1]]) { const d = P.clone().sub(L); P.set(L.x + d.x * Math.cos(a) - d.z * Math.sin(a), P.y, L.z + d.x * Math.sin(a) + d.z * Math.cos(a)); }
      interventions.push('figure');   // earlier the top-down view was added here as well (two interventions)
    }
  }
  // automatic top-down (reference ≈45 % from diagonally above): flat shots are raised, depending on the shot (hash of the start time),
  // around the look-at point to a 25° tilt. Distance and viewing direction seen from above stay. Off with s.topdown = false,
  // forced (also in addition to another intervention) with s.topdown = true or an angle in radians.
  // One throw u per shot distributes the automatic: u < topdown → top-down, then up to topdown + roll → roll, otherwise nothing.
  const u1 = hashT(s.t0, 1);
  const autoTop = free() && u1 < K.FRAME.topdown, manualTop = s.topdown === true || typeof s.topdown === 'number';
  if (s.topdown !== false && (manualTop || autoTop)) for (const [P, L] of [[P0, L0], [P1, L1]]) {
    const d = P.clone().sub(L), dist = d.length(), flat = Math.hypot(d.x, d.z), tilt = Math.atan2(d.y, flat);
    const target = typeof s.topdown === 'number' ? s.topdown : 0.44;
    if (tilt < target - 0.12) { const k = dist * Math.cos(target) / Math.max(1e-3, flat); P.set(L.x + d.x * k, L.y + dist * Math.sin(target), L.z + d.z * k); if (!manualTop && !interventions.includes('topdown')) interventions.push('topdown'); }
  }
  // automatically closer until the hero is big enough (measured at the middle of the move, without sway and jolt)
  let f = 1, pull = null, zw = 0;
  const target = s.share ?? o.share ?? K.FRAME.share;
  const H = typeof hero === 'function' ? hero() : hero;
  const HL = H ? [].concat(H) : [];
  const under = (x, h) => { while (x) { if (x === h) return true; x = x.parent; } return false; };
  const typeface = HL.some(h => K.FRAME.texts.some(m => under(m, h)));
  const figureHero = HL.some(h => h.userData?.figure);
  if (H && (target || figureHero)) {
    [].concat(H).forEach(h => h.updateWorldMatrix(true, true));
    const pm = P0.clone().lerp(P1, 0.5).add(base), lm = L0.clone().lerp(L1, 0.5).add(base);
    _tmp.copy(K.cam); _tmp.fov = s.fov - (o.zoom ?? 2) * 0.5; _tmp.position.copy(pm); _tmp.lookAt(lm); _tmp.updateMatrixWorld(true); _tmp.updateProjectionMatrix();
    // signs that would be cut off next to the hero are framed as well (e.g. ",678.08" or "YEAR" at the edge)
    const extra = [];
    for (const m of K.FRAME.texts) {
      let x = m, lit = true; while (x) { if (!x.visible) { lit = false; break; } x = x.parent; } if (!lit || m.userData.framearea || HL.some(h => under(m, h))) continue;   // do not frame picture areas (picture, calendar, clock)
      m.updateWorldMatrix(true, false); const bb = hull(m); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, n = 0;
      for (let i = 0; i < 8; i++) { _v.set(i & 1 ? bb.max.x : bb.min.x, i & 2 ? bb.max.y : bb.min.y, i & 4 ? bb.max.z : bb.min.z).applyMatrix4(m.matrixWorld).project(_tmp); if (_v.z > 1) continue; n++; x0 = Math.min(x0, _v.x); x1 = Math.max(x1, _v.x); y0 = Math.min(y0, _v.y); y1 = Math.max(y1, _v.y); }
      if (!n) continue; const w = x1 - x0, h = y1 - y0, inside = Math.max(0, Math.min(1, x1) - Math.max(-1, x0)) * Math.max(0, Math.min(1, y1) - Math.max(-1, y0));
      if (w * h > 0.08 && inside > 0.1 * w * h && inside < 0.96 * w * h) extra.push(m);
    }
    const a = frameShare(HL.concat(extra), _tmp);
    const amax = s.shareMax ?? (figureHero ? 0.7 : typeface ? 0.8 : K.FRAME.shareMax), rim = frameShare.rim;   // figure at most 70 % (no frame-filling face), text with a margin
    if (a > amax) {   // too close: back off until the hero is fully in frame with a margin, but never through a wall
      f = Math.min(1.7, a / amax);
      const free = freePath(lm, pm, o2 => HL.some(h => under(o2, h))), dist = pm.distanceTo(lm);
      f = Math.max(1, Math.min(f, (free - 0.35) / dist));
    }
    if (target && a > 0 && a < target) {
      f = Math.max(s.nearMin ?? 0.3, a / target);   // at most to 30 % of the distance
      // when moving in, pull the view towards the hero, otherwise a hero that is not at the look-at point falls out of the frame
      zw = Math.min(1, (1 - f) * 1.6);
    }
    if (rim > 0.9) zw = Math.max(zw, 0.6);   // hero sticks out of the frame: pull the view to the center of the hero (otherwise signs get cut off)
    if (zw > 0) { const bb = new THREE.Box3(); HL.concat(extra).forEach(h => h.traverse(m => { if (m.isMesh && m.visible && !m.userData.noDepth) bb.expandByObject(m); }));
      if (!bb.isEmpty()) pull = bb.getCenter(new THREE.Vector3()).sub(base); }
  }
  K.FRAME.target = target;
  const lCur = L0.clone().lerp(L1, u);
  if (pull) lCur.lerp(pull, zw);
  const p = lCur.clone().add(P0.clone().lerp(P1, u).sub(lCur).multiplyScalar(f)).add(base).add(sway(t, o.sway ?? 1));
  const l = lCur.add(base);
  const kick = 1 - easeOut((t - s.t0) / 0.3);                 // short push-in in the first 0.3 s after the cut
  p.add(l.clone().sub(p).normalize().multiplyScalar(-(o.jolt ?? 0.12) * kick));
  keepInside(p, l, HL);
  K.cam.position.copy(p); K.cam.lookAt(l); K.cam.fov = s.fov - (o.zoom ?? 2) * u; K.cam.updateProjectionMatrix();
  // roll (reference ≈25 % of shots tilted 8–20°): fixed per shot, s.roll in degrees overrides, 0 = level.
  // automatic only if no other intervention changed the angle (at most one).
  const autoRoll = free() && u1 >= K.FRAME.topdown && u1 < K.FRAME.topdown + K.FRAME.roll;
  const roll = s.roll ?? (autoRoll ? (8 + 8 * hashT(s.t0, 3)) * (hashT(s.t0, 4) < 0.5 ? -1 : 1) : 0);
  if (roll) K.cam.rotateZ(roll * Math.PI / 180);
  if (roll && s.roll == null) interventions.push('roll');
  // total angle compared to the planned move (before split, turn, top-down) in the middle of the stretch, plus roll
  { const pl = s.plan ?? s0, dPlan = V(...pl.p0).lerp(V(...pl.p1), 0.5).sub(V(...pl.l0).lerp(V(...pl.l1), 0.5)).normalize();
    const dActual = P0.clone().lerp(P1, 0.5).sub(L0.clone().lerp(L1, 0.5)).normalize();
    const gaze = Math.acos(Math.max(-1, Math.min(1, dPlan.dot(dActual)))) * 180 / Math.PI;
    K.FRAME.angle = { gaze: Math.round(gaze), roll: Math.round(Math.abs(roll)), total: Math.round(gaze + Math.abs(roll)), interventions }; }
  if (K.bokeh) {
    const fk = s.focus ? V(...s.focus).add(base) : l;
    K.bokeh.uniforms.focus.value = p.distanceTo(fk);
    K.bokeh.uniforms.aperture.value = o.blend ?? 0.003;
  }
  return { p, l, u, f };
}

// turn a surface (e.g. a sign) to the camera, independent of the rotation of the parent object
export function toCamera(mesh) {
  const pq = mesh.parent.getWorldQuaternion(new THREE.Quaternion());
  mesh.quaternion.copy(pq.invert().multiply(K.cam.quaternion));
}

// =====================================================================================================================
// Camera templates (core). For engine/film.js. The older camera() above is only used by the
// older g3 machine scenes.
// The camera does exactly what the shot list says: no randomness from the start time, no silent interventions, no splitShots().
// The position is computed ONCE per shot from the hull of the hero at mid-shot (or at spec.hullAt seconds, e.g. hullAt: 0
// so moving/flying parts do not blow up the hull; or pin a fixed framing box via userData.frameBox / spec.frameBox;
// or bypass templates with free({ p0, p1, l0, l1, fov, roll, punch, shake })).
//   template({ kind: 'close', side: 20, height: 12, roll: 0, move: 0.15, share, fov, offset: [x, y], over, hullAt, frameBox }, hero)
//   -> { p0, p1, l0, l1, fov, roll, share, frontal }   (world coordinates)
//   moveSet(C, tl, duration) sets K.cam for the local time tl (push-in, small jolt after the cut, sway).
// side: degrees around the vertical axis, 0 = straight from the front (+Z), positive = from the right. height: degrees above the horizontal.
// roll: roll angle in degrees. move: share of the distance by which the camera gets closer over the shot (negative = away).
// share: how much of the frame the hero fills (the larger of width and height, 0..1). offset: shift the look-at point, in
// shares of the visible frame height (x to the right, y up). over: the figure over whose shoulder we film.
// How often each template is used is a guide value in the style pack and is planned in the shot list.
// =====================================================================================================================
export const TEMPLATES = {
  wide: { share: 0.46, side: 18, height: 16, move: 0.12 },
  close: { share: 0.62, side: 20, height: 12, move: 0.15 },
  detail: { share: 0.85, side: 10, height: 8, move: 0.12 },
  face: { share: 0.72, side: 0, height: 4, move: 0.1, offset: [0, -0.06] },
  fromTop: { share: 0.6, side: 15, height: 55, move: 0.15 },
  overShoulder: { share: 0.55, side: 0, height: 0, move: 0.12 },
};
const _bx = new THREE.Box3();
// visible hull (without decor surfaces) of a list of objects in world coordinates
export function hullWorld(items, explicitBox = null) {
  const fb = fixedFrameBox(items, explicitBox);
  if (fb) return fb;
  const bb = new THREE.Box3();
  for (const o of [].concat(items || [])) {
    if (!o || typeof o.updateWorldMatrix !== 'function') continue;
    o.updateWorldMatrix(true, true);
    o.traverse(m => {
      if (!m.isMesh || !seen(m) || m.userData.noDepth || m.userData.inkwash) return;
      _bx.copy(hull(m)).applyMatrix4(m.matrixWorld); bb.union(_bx);
    });
  }
  return bb;
}
const wheel = g => g * Math.PI / 180;
export function template(spec = {}, hero) {
  const kind = spec.kind || 'close', V0 = TEMPLATES[kind];
  if (!V0) throw new Error(`Camera template "${kind}" does not exist (${Object.keys(TEMPLATES).join(', ')})`);
  const o = { ...V0, ...spec }, fov = o.fov ?? 35;
  // with 'face' the head is framed if the hero is a figure
  let target = [].concat(o.target ?? hero ?? []);
  const headFrom = h => { let k = null; h.traverse(m => { if (!k && m.userData.bodypart === 'head') k = m; }); return k || h; };
  if (kind === 'face') target = target.map(headFrom);
  const bb = hullWorld(target, o.frameBox || null);
  if (bb.isEmpty()) {
    console.warn('Camera template: hero has no visible parts; inspect the frame report.');
    const center = target[0]?.getWorldPosition(new THREE.Vector3()) || new THREE.Vector3(0, 1, 0);
    bb.setFromCenterAndSize(center, new THREE.Vector3(1, 1, 1));
  }
  const center = bb.getCenter(new THREE.Vector3()), gr = bb.getSize(new THREE.Vector3());
  let dir;
  if (kind === 'overShoulder') {
    if (!o.over) throw new Error("Camera template 'overShoulder' needs over: <figure>");
    let head = null; o.over.traverse(m => { if (!head && m.userData.bodypart === 'head') head = m; });
    const kp = (head || o.over).getWorldPosition(new THREE.Vector3());
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(o.over.getWorldQuaternion(new THREE.Quaternion()));
    const shoulder = kp.clone().addScaledVector(right, (o.shoulder ?? 0.32) * (o.side < 0 ? -1 : 1)).add(V(0, o.overHeight ?? 0.12, 0));
    dir = shoulder.sub(center);
    o.min = dir.length() + 0.35;   // the camera stays behind the shoulder
    dir.normalize();
  } else {
    const s = wheel(o.side), h = wheel(o.height);
    dir = V(Math.sin(s) * Math.cos(h), Math.sin(h), Math.cos(s) * Math.cos(h));
  }
  // distance so that the projected hull fills the share (portrait: width counts with K.H / K.W)
  const up0 = Math.abs(dir.y) > 0.98 ? V(0, 0, -1) : V(0, 1, 0);
  const r = new THREE.Vector3().crossVectors(up0, dir).normalize(), u = new THREE.Vector3().crossVectors(dir, r);
  const proj = a => Math.abs(gr.x * a.x) + Math.abs(gr.y * a.y) + Math.abs(gr.z * a.z);
  const asp = (K.W || 1080) / (K.H || 1920);
  const hv = Math.max(proj(u), proj(r) / asp) / o.share;
  let dist = hv / 2 / Math.tan(wheel(fov) / 2) + proj(dir) / 2;
  const l = center.clone();
  if (o.offset) l.addScaledVector(r, o.offset[0] * hv).addScaledVector(u, o.offset[1] * hv);
  // re-measure: real frame share (per part, in perspective) with a probe camera in the middle of the move, correct twice
  for (let k = 0; k < 2; k++) {
    _tmp.fov = fov; _tmp.aspect = asp; _tmp.near = 0.05; _tmp.far = 200; _tmp.up.set(0, 1, 0);
    _tmp.position.copy(l).addScaledVector(dir, dist); _tmp.lookAt(l); _tmp.updateMatrixWorld(true); _tmp.updateProjectionMatrix();
    const a = frameShare(target, _tmp, o.frameBox || null);
    if (a > 0.02) dist *= Math.min(2.5, Math.max(0.4, a / o.share));
  }
  if (o.min) dist = Math.max(dist, o.min);
  const f = o.move ?? 0.15;
  const C = {
    kind, fov, roll: o.roll ?? 0, share: o.share, frontal: kind === 'face' || !!o.frontal, target: o.target ? target : null,
    p0: l.clone().addScaledVector(dir, dist * (1 + f / 2)), p1: l.clone().addScaledVector(dir, dist * (1 - f / 2)),
    l0: l.clone(), l1: l.clone(), blend: o.blend ?? 0.003, sway: o.sway ?? 1, jolt: o.jolt ?? 0.1,
    punch: o.punch || null, shake: o.shake || null,
  };
  C.ignore = [...[].concat(hero || []), ...[].concat(o.over || [])];
  keepInside(C.p0, C.l0, C.ignore); keepInside(C.p1, C.l1, C.ignore);
  return C;
}
// Stay on the target's side of solid walls, including the near-plane and sway margin.
// Exclude the intended subjects; decor and transparent glass are already excluded by freePath.
export function keepInside(p, l, ignore = []) {
  const under = o => { while (o) { if (ignore.includes(o)) return true; o = o.parent; } return false; };
  const d = p.distanceTo(l), free = freePath(l, p, under);
  if (Number.isFinite(free) && d > free - 0.18) {
    const safe = Math.max(0.06, free - 0.18);
    const direction = p.clone().sub(l).normalize();
    p.copy(l).addScaledVector(direction, safe);
    return true;
  }
  return false;
}
// free camera without a template: { p0, p1, l0, l1, fov, roll } as arrays in world coordinates (for special cases)
export function free(spec) {
  const A = x => Array.isArray(x) ? V(...x) : x;
  return { kind: 'free', fov: spec.fov ?? 35, roll: spec.roll ?? 0, share: spec.share ?? false, frontal: !!spec.frontal,
    target: spec.target ? [].concat(spec.target) : null,
    p0: A(spec.p0), p1: A(spec.p1 ?? spec.p0), l0: A(spec.l0), l1: A(spec.l1 ?? spec.l0),
    blend: spec.blend ?? 0.003, sway: spec.sway ?? 1, jolt: spec.jolt ?? 0.1,
    punch: spec.punch || null, shake: spec.shake || null };
}
export function moveSet(C, tl, duration) {
  const x = Math.min(1, Math.max(0, tl / Math.max(0.01, duration))), u = 0.6 * x + 0.4 * ease(x);
  const l = C.l0.clone().lerp(C.l1, u), p = C.p0.clone().lerp(C.p1, u);
  const kick = 1 - easeOut(tl / 0.3);   // short push-in after the cut
  p.add(l.clone().sub(p).normalize().multiplyScalar(-C.jolt * kick)).add(sway(tl, C.sway));
  // Optional comedic snap punch-in: punch: { at, zoom = 0.18, dur = 0.14 }
  let fov = C.fov;
  if (C.punch) {
    const { at = 0, zoom = 0.18, dur = 0.14 } = Array.isArray(C.punch) ? { at: C.punch[0], zoom: C.punch[1] ?? 0.18, dur: C.punch[2] ?? 0.14 } : C.punch;
    if (tl >= at) {
      const pu = easeOut(Math.min(1, (tl - at) / Math.max(0.02, dur)));
      fov = C.fov * (1 - zoom * pu);
    }
  }
  // Optional deterministic damped impact shake: shake: { at, amp = 0.06, dur = 0.28 }
  if (C.shake) {
    const { at = 0, amp = 0.06, dur = 0.28 } = Array.isArray(C.shake) ? { at: C.shake[0], amp: C.shake[1] ?? 0.06, dur: C.shake[2] ?? 0.28 } : C.shake;
    const dt = tl - at;
    if (dt >= 0 && dt < dur) {
      const decay = (1 - dt / dur) * (1 - dt / dur);
      const sx = (Math.sin(dt * 95) + 0.5 * Math.cos(dt * 157)) * amp * decay;
      const sy = (Math.cos(dt * 113) + 0.5 * Math.sin(dt * 181)) * amp * 0.85 * decay;
      p.x += sx; p.y += sy; l.x += sx * 0.45; l.y += sy * 0.45;
    }
  }
  if (C.ignore) keepInside(p, l, C.ignore);
  K.cam.position.copy(p); K.cam.up.set(0, 1, 0); K.cam.lookAt(l); K.cam.fov = fov; K.cam.updateProjectionMatrix();
  if (C.roll) K.cam.rotateZ(wheel(C.roll));
  if (K.bokeh) { K.bokeh.uniforms.focus.value = p.distanceTo(l); K.bokeh.uniforms.aperture.value = C.blend; }
  return { p, l, u };
}
