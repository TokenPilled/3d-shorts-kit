// Runtime of a film (core).
//
//   import { film } from '/workshop/engine/film.js';
//   await film({ folder: '/videos/my_video', style: 'boxfigure', items: [
//     { scene: 'prefab/desk', opt: { ... }, camera: { kind: 'overShoulder', over: 'figure' } },
//     { start: 'thirty', scene: 'scenes/02_counter', camera: { kind: 'detail' } },
//     ...
//   ], subtitle: { replace: [['thirty', 'hours', '30 HOURS']] } });
//
// Every row is one shot from the shot list. It starts 0.1 s before the word `start` (the first one at 0) and ends with
// the next. `start` is a word ('hours'), its n-th occurrence (['hours', 2]) or a word in a sentence ([3, 'hours']).
// Without a sentence, the search starts at the word of the previous row.
//
// Every row calls its scene module ANEW and gets its own group. Only the group of the current shot is
// visible. That is why there is no reset list, and a change to one cut time cannot change any other frame.
// Scene module: export default (ctx) => ({ hero, anim(tl), camera?, parts?, background?, fog?, light? })
//   - hero: Object3D or list, the thing in focus (the camera frames it, the checks measure it)
//   - anim(tl): sets the WHOLE state from the local time tl (seconds since the cut), remembers nothing
//   - camera: the scene's suggestion ({ kind, side, height, ... }, see camera.js template), the row overrides it
//   - parts: named objects the shot list can point to (camera: { target: 'monitor', over: 'figure' })
// ctx (see sceneCtx): g, THREE, K, style, opt, duration, num, word(x), wordEnd(x), sfx(name, when, db), light, floor(), flash(k)
// Paths: 'prefab/x' -> /styles/<style>/prefab/x.js, otherwise <folder>/<scene>.js, or absolute with '/'.
import { THREE, start, done } from './core.js';
import * as K from './core.js';
import { template, free, moveSet, hullWorld } from './camera.js';
import { subtitle } from './blocks.js';
import { stress } from './wordtime.js';

const norm = s => String(s).toLowerCase().replace(/[^a-z0-9'-]/g, '');

// Basic light recipe from the style pack (style.js LIGHT): sky, warm light on the hero, cool rim from behind.
// aim(bb) points the warm light and the rim at the hull of the hero (film() calls it once after building).
export function lightRig(g, L) {
  const sky = new THREE.HemisphereLight(L.sky[0], L.sky[1], L.sky[2]);
  const warm = new THREE.SpotLight(L.warm[0], L.warm[1], 14, 0.72, 0.65, 1.2);
  const edge = new THREE.DirectionalLight(L.edge[0], L.edge[1]);
  warm.position.set(1.5, 3.5, 3.5); edge.position.set(-2, 2.5, -4);
  g.add(sky, warm, warm.target, edge, edge.target);
  const R = { sky, warm, edge };
  R.aim = bb => {
    if (bb.isEmpty()) return;
    const m = bb.getCenter(new THREE.Vector3()), s = Math.max(1, bb.getSize(new THREE.Vector3()).length() / 1.6);
    warm.position.copy(m).add(new THREE.Vector3(1.5, 3.2, 3.5).multiplyScalar(s)); warm.target.position.copy(m);
    warm.distance = 16 * s;
    warm.intensity = L.warm[1] * Math.pow(s, 1.2);   // compensate distance falloff so wide/multi-object shots stay readable
    edge.position.copy(m).add(new THREE.Vector3(-2, 2.5, -4)); edge.target.position.copy(m);
  };
  return R;
}

// ctx for a scene or object module. time: { t0, idx, W, find } in the film, otherwise null (acceptance: words from opt.words)
export function sceneCtx({ g, style, opt = {}, duration, num = 1, time = null, sounds = [], events = new Set() }) {
  const ctx = { g, THREE, K, style, opt, duration, num };
  // Timed visual events also get review frames, even if they happen after the usual end sample.
  // Use reviewAt(seconds) for events driven by a timer instead of a spoken word.
  ctx.reviewAt = t => { if (Number.isFinite(t) && t >= 0 && t < duration) events.add(t); return t; };
  ctx.word = x => {
    if (time) return ctx.reviewAt(time.W[time.find(x, time.idx)].s - time.t0);
    const w = opt.words?.[Array.isArray(x) ? x.at(-1) : x];
    return ctx.reviewAt(w ?? duration * 0.4);   // acceptance: event at 40 % of the duration if nothing is given
  };
  ctx.wordEnd = x => ctx.reviewAt(time ? time.W[time.find(x, time.idx)].e - time.t0 : ctx.word(x) + 0.3);
  ctx.sfx = (name, when = 0, db = 0) => {
    const t = typeof when === 'number' ? when : ctx.word(when);
    if (t < -0.05 || t > duration + 0.05) {
      console.warn(`[warning] shot ${num}: sound ${name} at ${t.toFixed(2)} s is outside the shot`);
    }
    sounds.push({ t: +((time?.t0 ?? 0) + Math.max(0, t)).toFixed(3), name, db, num });
  };
  ctx.light = style.LIGHT ? lightRig(g, style.LIGHT) : null;
  ctx.floor = (o = {}) => { g.userData.hasFloor = true; return K.floor(g, o.size ?? 14, o.c1, o.c2); };
  ctx.flash = (k, color) => {   // light change across the whole frame for this moment (call it in anim, film() resets it every frame)
    const U = K.fin.uniforms;
    if (color) U.uTint.value.set(color).multiplyScalar(k);
    else U.uFlash.value = Math.max(U.uFlash.value, k);
  };
  return ctx;
}

function parseShotSpec(spec) {
  if (!spec) return null;
  const set = new Set();
  for (const part of String(spec).split(',')) {
    const s = part.trim();
    if (!s) continue;
    const m = s.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) {
      const a = Number(m[1]), b = Number(m[2]);
      for (let k = Math.min(a, b); k <= Math.max(a, b); k++) set.add(k);
    } else if (/^\d+$/.test(s)) {
      set.add(Number(s));
    }
  }
  return set.size ? set : null;
}

function resolvePart(S, x, role, warnings, num) {
  const fallback = [].concat(S.hero || [])[0] || null;
  if (typeof x === 'string') {
    const o = S.parts?.[x] ?? S[x];
    if (!o) {
      const msg = `Part "${x}" (${role}) is missing in shot ${num ?? '?'}; falling back to hero`;
      console.warn(`[warning] ${msg}`);
      warnings.push(msg);
      return null;
    }
    x = o;
  }
  if (x && typeof x.updateWorldMatrix !== 'function') {
    const alt = x.g || x.sh || fallback;
    const msg = `Part for ${role} in shot ${num ?? '?'} is not an Object3D; falling back`;
    console.warn(`[warning] ${msg}`);
    warnings.push(msg);
    return alt;
  }
  return x;
}

// compute the camera of a shot once (middle of the shot, or at spec.hullAt seconds)
export function cameraFor(S, spec, duration, num) {
  const warnings = [];
  // If the row picks a different template than the scene, the scene's suggestion does not apply (otherwise 'close' would inherit e.g. target: 'monitor')
  const own = spec?.kind && S.camera?.kind && spec.kind !== S.camera.kind;
  const sp = { ...(own ? {} : S.camera || {}), ...(spec || {}) };
  if (sp.over) {
    const resolved = resolvePart(S, sp.over, 'camera.over', warnings, num);
    if (resolved) sp.over = resolved;
    else {
      delete sp.over;
      if (sp.kind === 'overShoulder') sp.kind = 'close';
    }
  }
  if (sp.target) {
    const resolved = [].concat(sp.target).map(z => resolvePart(S, z, 'camera.target', warnings, num)).filter(Boolean);
    sp.target = resolved.length ? resolved : [].concat(S.hero || []);
  }
  const sampleT = typeof sp.hullAt === 'number' ? Math.max(0, Math.min(duration, sp.hullAt)) : duration / 2;
  S.anim(sampleT); K.scene.updateMatrixWorld(true);
  const C = sp.p0 ? free(sp) : template(sp, S.hero);
  C.ignore ||= [...[].concat(S.hero || []), ...[].concat(sp.over || [])];
  if (warnings.length) C.warnings = warnings;
  return C;
}

export async function film({ folder, style: styleName = 'boxfigure', format = 'short', items, end, subtitle: subOpt = {} }) {
  const style = await import(`/styles/${styleName}/style.js`);
  const L = style.LIGHT;
  if (!['short', 'long'].includes(format)) throw new Error('Film format must be short (9:16) or long (16:9).');
  const size = format === 'long' ? { W: 1920, H: 1080 } : { W: 1080, H: 1920 };
  start({ ...style.FRAME, ...style.FRAME.look, ...size, background: L.background, fogColor: L.fog[0], fog: L.fog[1] });
  const WT = await fetch(`${folder}/audio/words.json`).then(r => r.json());
  const W = WT.flatMap((z, si) => z.words.map((w, wi) => ({ ...w, sentence: si + 1, i: wi, n: norm(w.w) })));
  const withSentence = x => Array.isArray(x) && typeof x[0] === 'number';
  const find = (x, start = 0) => {
    let sentence = null, word, n = 1;
    if (typeof x === 'string') word = x; else if (withSentence(x)) [sentence, word, n = 1] = x; else [word, n = 1] = x;
    let k = 0;
    for (let j = sentence ? 0 : start; j < W.length; j++) if ((!sentence || W[j].sentence === sentence) && W[j].n === norm(word) && ++k === n) return j;
    throw new Error(`Word ${JSON.stringify(x)} not found (searched from: ${W.slice(start, start + 8).map(q => q.w).join(' ')} …)`);
  };

  // shots and cuts
  let pos = 0;
  const E = items.map((z, k) => {
    let t0 = 0, idx = 0;
    if (k > 0) { idx = find(z.start, pos); t0 = +(W[idx].s - 0.1).toFixed(3); pos = idx; }
    return { ...z, num: k + 1, t0, idx };
  });
  const END = end ?? +(W.at(-1).e + 0.8).toFixed(3);
  E.forEach((e, k) => {
    e.t1 = E[k + 1]?.t0 ?? END;
    if (e.t1 - e.t0 < 0.3) throw new Error(`Shot ${e.num} (${e.scene}) is only ${(e.t1 - e.t0).toFixed(2)} s long`);
  });

  // build the scenes, each in its own group
  const Q = new URLSearchParams(location.search);
  const tolerateLoadErrors = Q.get('geo') === '1';
  const onlyShots = parseShotSpec(Q.get('shots'));
  const sounds = [];
  const loadErrors = [];
  const dummyCam = () => free({ p0: [0, 1.4, 3.2], l0: [0, 1.0, 0], sway: 0, jolt: 0 });
  for (const e of E) {
    const g = new THREE.Group(); g.name = `E${e.num}`; K.scene.add(g);
    const duration = e.t1 - e.t0;
    e.events = new Set();
    if (onlyShots && !onlyShots.has(e.num)) {
      e.skipped = true; e.g = g; e.hero = []; e.S = { hero: [], anim() {} }; e.C = dummyCam();
      e.hg = new THREE.Color(L.background); e.fog = L.fog; g.visible = false;
      continue;
    }
    const ctx = sceneCtx({ g, style, opt: e.opt, duration, num: e.num, time: { t0: e.t0, idx: e.idx, W, find }, sounds, events: e.events });
    const path = e.scene.startsWith('/') ? e.scene + (e.scene.endsWith('.js') ? '' : '.js')
      : e.scene.startsWith('prefab/') ? `/styles/${styleName}/${e.scene}.js` : `${folder}/${e.scene}.js`;
    let S;
    try {
      S = await (await import(path)).default(ctx);
      if (!S?.hero || !S.anim) throw new Error(`Scene ${e.scene} (shot ${e.num}) returns no hero or anim`);
      for (const x of E) x.g && (x.g.visible = false);
      g.visible = true;
      e.g = g; e.S = S; e.hero = [].concat(S.hero);
      e.C = cameraFor(S, e.camera, duration, e.num);
      S.anim(Math.max(0, duration - 0.001));
      // Shot-list review times are local seconds for unusually short effects or timer events.
      for (const t of e.review || []) ctx.reviewAt(t);
      S.anim(duration / 2);
      if (ctx.light && S.light !== false) ctx.light.aim(hullWorld(e.hero));
      e.hg = new THREE.Color(S.background ?? L.background);
      e.fog = S.fog ?? L.fog;
      g.visible = false;
    } catch (err) {
      if (!err.message.startsWith(`Shot ${e.num} (`)) err.message = `Shot ${e.num} (${path}): ${err.message}`;
      if (!tolerateLoadErrors) throw err;
      console.error(`[load-error] ${err.message}`);
      loadErrors.push({ num: e.num, scene: e.scene, error: err.message });
      e.loadError = err.message; e.g = g; e.hero = []; e.S = { hero: [], anim() {} }; e.C = dummyCam();
      e.hg = new THREE.Color(L.background); e.fog = L.fog; g.visible = false;
    }
  }
  // cut marks: mix.py puts a short whoosh on some of them, depending on the variant, otherwise it ignores them
  for (const e of E.slice(1)) sounds.push({ t: +Math.max(0, e.t0 - 0.06).toFixed(3), name: 'cut', db: 0, num: e.num });
  window.sounds = sounds.sort((a, b) => a.t - b.t);
  window.shots = E.map(e => [e.num, e.name || e.scene.split('/').pop(), e.t0, e.t1]);
  window.loadErrors = loadErrors;
  window.reviewEvents = E.map(e => ({ num: e.num, times: [...e.events].sort((a, b) => a - b).flatMap(t => {
    const left = e.t1 - e.t0 - t;
    return [t + Math.min(0.025, left / 3), t + Math.min(0.12, left * 2 / 3)].map(v => e.t0 + v);
  }) }));
  window.checktimes = E.map(e => +((e.t0 + e.t1) / 2).toFixed(2));
  window.cameras = E.map(e => ({ num: e.num, kind: e.C.kind, p0: e.C.p0.toArray().map(v => +v.toFixed(3)) }));

  // subtitles: words from the voice, replace: [[from, to, 'TEXT']] merges words into one overlay
  const repl = (subOpt.replace || []).map(([a, b, txt]) => { const i = find(a); return [i, find(b, i), txt]; });
  const SUB_W = [];
  for (let i = 0; i < W.length; i++) {
    const r = repl.find(q => q[0] === i);
    if (r) { SUB_W.push([W[i].s, W[r[1]].e, r[2]]); i = r[1]; } else SUB_W.push([W[i].s, W[i].e, W[i].w.toUpperCase()]);
  }
  let yellow = new Set();
  try { yellow = await stress(`${folder}/audio/narration.txt`); } catch (e) { }
  const U = style.SUBTITLE || {};
  const UT = subtitle(SUB_W, { style: U.style || 'pixel', styleValues: U, yellow });

  function animate(t) {
    const e = E.find(x => t >= x.t0 && t < x.t1) ?? E.at(-1);
    for (const x of E) x.g.visible = x === e;
    K.fin.uniforms.uFlash.value = 0; K.fin.uniforms.uTint.value.setRGB(0, 0, 0);
    K.scene.background.copy(e.hg);
    if (K.scene.fog) { K.scene.fog.color.set(e.fog[0]); K.scene.fog.density = e.fog[1]; }
    const tl = t - e.t0;
    e.S.anim(tl);
    moveSet(e.C, tl, e.t1 - e.t0);
    K.FRAME.hero = e.C.target ?? e.hero; K.FRAME.target = e.C.share; K.FRAME.kind = e.C.kind; K.FRAME.frontal = e.C.frontal; K.FRAME.angle = null;
    K.FRAME.warnings = e.C.warnings || null; K.FRAME.loadError = e.loadError || null;
    if (!window.NO_SUB) UT.set(e.subtitle === false ? -1 : t);   // stills without subtitles (channel art, banner, thumbnail): subtitle: false in a row = only this shot without
  }
  done(animate, END);
  return { E, W, END };
}
