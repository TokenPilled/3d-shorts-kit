// Prefab boxfigure: an item in the dark. A thing floats and turns in front of a dark background (or under a light cone);
// on the word, soft rays in gold or red fade in (rays only in the moment of the value, as in the reference family of frames).
// opt: { word, thing: 'crate'|'coin'|'trophy'|'gem'|'ingot', object: '/path/object.js', objectOpt, light: 'wreath'|'patch',
//        change: 'gold'|'red'|false, coins: 26|0, price: '$200,000', priceFrom: 0, priceWidth: 0.95, toWord, color (gem), sfx: false }
// Events on the word: wreath or light cone changes blue -> gold (or red), a short flash, coins fly, the price tag counts
//   up, sparkle; the crate flips open and glows inside. Always: turns and floats. Camera suggestion: close, almost frontal.
// Parts: item, wreath, sign. For other scenes: export thing(name, opt) -> { g, set(tl, k), bottom }.
import * as K from '/workshop/engine/core.js';
import { THREE } from '/workshop/engine/core.js';
import { drawText, textCells, G as GLYPHS } from '/workshop/engine/font.js';
import { sparkle } from '/workshop/engine/machines.js';
import { swing } from '/workshop/engine/blocks.js';
import { priceTag, countText, countGradient } from './sign.js';

const BLUE = '#3a6cff', GOLD = '#ffb21a';

// ---------- Pixel surfaces ----------
const canvas = (w, h, f) => {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d'); f(c, w, h); return K.canvasTex(cv);
};
const grains = (c, w, h, seed, a = 0.2) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const r = K.hash(seed + x * 17.13 + y * 91.7) - 0.5;
    c.fillStyle = r > 0 ? `rgba(255,255,255,${r * a})` : `rgba(0,0,0,${-r * a * 1.6})`;
    c.fillRect(x, y, 1, 1);
  }
};
const lam = o => new THREE.MeshLambertMaterial(o);
const pixMat = (tex, glowing = 0) => lam({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: glowing });
// gold: base tone, light top edge, dark bottom edge, shine pixels
const goldPaint = (c, w, h, seed) => {
  c.fillStyle = '#d99a22'; c.fillRect(0, 0, w, h); grains(c, w, h, seed, 0.22);
  c.fillStyle = '#ffe08a'; c.fillRect(0, 0, w, 1); c.fillStyle = '#8a5a0c'; c.fillRect(0, h - 1, w, 1);
  c.fillStyle = '#fff4c8';
  for (let i = 0; i < 3; i++) c.fillRect(Math.floor(K.hash(seed + i * 5.1) * w), Math.floor(K.hash(seed + i * 9.7) * h), 1, 1);
};
const goldTex = seed => canvas(16, 16, (c, w, h) => goldPaint(c, w, h, seed));
// glyph from the 5x7 pixel font into a canvas (cell z pixels)
const glyph = (c, ch, x0, y0, z, color) => {
  const gl = GLYPHS[ch]; if (!gl) return; c.fillStyle = color;
  for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) if (gl[y][x] === '#') c.fillRect(x0 + x * z, y0 + y * z, z, z);
};
const coinTex = () => canvas(32, 32, (c, w, h) => {
  c.fillStyle = '#c98a1c'; c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = Math.hypot(x + 0.5 - 16, y + 0.5 - 16);
    if (d > 12.5 && d < 15.5) { c.fillStyle = d < 14 ? '#ffd866' : '#a8700e'; c.fillRect(x, y, 1, 1); }
    else if (d <= 12.5) { c.fillStyle = (x + y) % 7 === 0 ? '#f2b83a' : '#e4a42a'; c.fillRect(x, y, 1, 1); }
  }
  glyph(c, '$', 12, 10, 2, '#8a5a0c'); glyph(c, '$', 11, 9, 2, '#fff0b0');
});

// ---------- Built-in things: each { g, set(tl, k), bottom } centered on the origin, about 1 m in size ----------
const THINGS = {
  crate() {
    const g = new THREE.Group(), B = 1.0, Hk = 0.46, T = 0.62, Hd = 0.22, yk = -0.12;
    const boards = (w, h, seed, ribbons) => canvas(w, h, (c) => {
      for (let y = 0; y < h; y++) {
        const board = Math.floor(y / 5); c.fillStyle = ['#7a4a26', '#6c3f1f', '#83512a'][board % 3]; c.fillRect(0, y, w, 1);
      }
      grains(c, w, h, seed, 0.25);
      c.fillStyle = '#3a200e'; for (let y = 4; y < h; y += 5) c.fillRect(0, y, w, 1);
      if (ribbons) for (const x of [Math.round(w * 0.2), Math.round(w * 0.75)]) {
        c.fillStyle = '#2a2d3a'; c.fillRect(x, 0, 2, h); c.fillStyle = '#9aa0b8';
        for (let y = 1; y < h; y += 4) c.fillRect(x, y, 1, 1);
      }
      c.fillStyle = '#e0a83a'; c.fillRect(0, 0, 1, h); c.fillRect(w - 1, 0, 1, h);
      c.fillStyle = '#ffd77a'; c.fillRect(0, 0, w, 1);
    });
    const front = pixMat(boards(32, 15, 1, true), 0.12), side = pixMat(boards(20, 15, 2, false), 0.08);
    const dFront = pixMat(boards(32, 7, 3, true), 0.12), dSide = pixMat(boards(20, 7, 4, false), 0.08);
    const dTop = pixMat(boards(32, 20, 5, true), 0.12), dark = lam({ color: '#1a0f08' });
    const innerTex = canvas(16, 10, (c, w, h) => {
      c.fillStyle = '#6a4208'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 26; i++) {
        const x = Math.floor(K.hash(i * 3.3) * w), y = Math.floor(K.hash(i * 7.7) * h);
        c.fillStyle = '#ffd75a'; c.fillRect(x, y, 2, 1); c.fillStyle = '#fff2b0'; c.fillRect(x, y, 1, 1);
      }
    });
    const inner = lam({ map: innerTex, emissive: '#ffffff', emissiveMap: innerTex, emissiveIntensity: 0.1 });
    K.box(B, Hk, T, [side, side, inner, dark, front, front], 0, yk, 0, g);
    const cover = new THREE.Group(); cover.position.set(0, yk + Hk / 2 + 0.002, -T / 2); g.add(cover);
    K.box(B, Hd, T, [dSide, dSide, dTop, dark, dFront, dFront], 0, Hd / 2, T / 2, cover);
    const gold = pixMat(goldTex(7), 0.15), ys = yk + Hk / 2 - 0.1;
    K.box(0.14, 0.16, 0.05, gold, 0, ys, T / 2 + 0.024, g);
    const hole = K.box(0.03, 0.06, 0.01, K.glow('#7fd0ff'), 0, ys - 0.01, T / 2 + 0.052, g);   // glowing accent: keyhole
    const sheen = K.blob(GOLD, 1.6, 0); sheen.position.set(0, yk + Hk / 2 + 0.15, 0); g.add(sheen);
    const light = new THREE.PointLight(GOLD, 0, 2.5, 1.5); light.position.set(0, yk + Hk / 2 + 0.25, 0.1); g.add(light);
    return {
      g, bottom: yk - Hk / 2,
      set(tl, k) {
        cover.rotation.x = -1.15 * K.back(k);
        inner.emissiveIntensity = 0.1 + 0.25 * k;
        sheen.material.opacity = 0.3 * k;
        light.intensity = 1.6 * k;
        hole.visible = k < 0.5;
      },
    };
  },

  coin() {
    const g = new THREE.Group(), r = 0.5, d = 0.11;
    const geo = new THREE.CylinderGeometry(r, r, d, 14); geo.rotateX(Math.PI / 2);
    const rim = pixMat(canvas(28, 4, (c, w, h) => {
      for (let x = 0; x < w; x++) { c.fillStyle = x % 2 ? '#b07818' : '#f0c050'; c.fillRect(x, 0, 1, h); }
    }), 0.15);
    const tex = coinTex(); tex.center.set(0.5, 0.5); tex.rotation = Math.PI / 2;
    const area = pixMat(tex, 0.22);
    g.add(new THREE.Mesh(geo, [rim, area, area]));
    const edge = new THREE.Mesh(new THREE.TorusGeometry(r + 0.012, 0.012, 4, 14), K.glow('#ffe7a0'));   // glowing rim
    g.add(edge);
    return { g, bottom: -r, set(tl, k) { area.emissiveIntensity = 0.22 + 0.25 * k; } };
  },

  trophy() {
    const g = new THREE.Group(), gold = pixMat(goldTex(11), 0.14);
    const woodTex = canvas(20, 6, (c, w, h) => {
      c.fillStyle = '#2e1d12'; c.fillRect(0, 0, w, h); grains(c, w, h, 12, 0.25);
      c.fillStyle = '#4a2e1a'; c.fillRect(0, 0, w, 1);
    });
    K.box(0.62, 0.14, 0.44, pixMat(woodTex, 0.05), 0, -0.48, 0, g);
    K.box(0.34, 0.07, 0.02, gold, 0, -0.48, 0.225, g);
    K.box(0.44, 0.08, 0.32, gold, 0, -0.37, 0, g);
    K.box(0.1, 0.24, 0.1, gold, 0, -0.21, 0, g);
    K.box(0.2, 0.05, 0.2, gold, 0, -0.18, 0, g);
    K.box(0.3, 0.08, 0.3, gold, 0, -0.05, 0, g);
    K.box(0.44, 0.12, 0.44, gold, 0, 0.05, 0, g);
    const starTex = canvas(16, 16, (c, w, h) => {
      goldPaint(c, w, h, 13);
      const S = ['   #   ', '   #   ', '#######', ' ##### ', '  ###  ', ' ## ## ', '#     #'];
      S.forEach((z, y) => [...z].forEach((p, x) => { if (p === '#') { c.fillStyle = '#fff0b0'; c.fillRect(x + 4, y + 4, 1, 1); } }));
    });
    const star = pixMat(starTex, 0.2);
    K.box(0.54, 0.22, 0.54, [gold, gold, gold, gold, star, gold], 0, 0.22, 0, g);
    K.box(0.6, 0.05, 0.6, gold, 0, 0.355, 0, g);
    K.box(0.48, 0.01, 0.48, lam({ color: '#3a2608' }), 0, 0.384, 0, g);
    for (const s of [-1, 1]) {
      K.box(0.15, 0.05, 0.06, gold, s * 0.325, 0.28, 0, g);
      K.box(0.05, 0.24, 0.06, gold, s * 0.385, 0.17, 0, g);
      K.box(0.19, 0.05, 0.06, gold, s * 0.295, 0.06, 0, g);
    }
    const stone = K.box(0.08, 0.08, 0.03, K.glow('#59c8ff'), 0, 0.06, 0.232, g);   // glowing accent: stone on the cup
    stone.rotation.z = Math.PI / 4;
    return { g, bottom: -0.55, set(tl, k) { gold.emissiveIntensity = 0.14 + 0.08 * k; } };
  },

  gem(o = {}) {
    const g = new THREE.Group(), color = new THREE.Color(o.color ?? '#1f9bff');
    const bright = color.clone().lerp(new THREE.Color('#ffffff'), 0.5).getStyle(), dark = color.clone().multiplyScalar(0.45).getStyle();
    const tex = canvas(16, 16, (c, w, h) => {
      c.fillStyle = color.getStyle(); c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        const r = K.hash(x * 3.7 + y * 11.3);
        if (r > 0.8) { c.fillStyle = bright; c.fillRect(x, y, 1, 1); } else if (r < 0.25) { c.fillStyle = dark; c.fillRect(x, y, 1, 1); }
      }
      c.fillStyle = '#ffffff'; c.fillRect(3, 3, 1, 1); c.fillRect(11, 6, 1, 1);
    });
    const m = lam({ map: tex, emissive: color, emissiveIntensity: 0.18, flatShading: true });
    const bottom = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.0, 0.55, 8), m); bottom.position.y = -0.1; g.add(bottom);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.46, 0.2, 8), m); top.position.y = 0.275; g.add(top);
    const sheen = K.blob(color.getStyle(), 1.5, 0.3); sheen.position.set(0, 0.05, -0.2); g.add(sheen);
    return { g, bottom: -0.375, set(tl, k) { m.emissiveIntensity = 0.18 + 0.22 * k; sheen.material.opacity = 0.3 + 0.2 * k; } };
  },

  ingot() {
    const g = new THREE.Group();
    const stamp = canvas(24, 12, (c, w, h) => {
      goldPaint(c, w, h, 21);
      c.fillStyle = '#b27a14'; c.fillRect(3, 2, w - 6, 1); c.fillRect(3, h - 3, w - 6, 1);
      glyph(c, '9', 4, 3, 1, '#8a5a0c'); glyph(c, '9', 10, 3, 1, '#8a5a0c'); glyph(c, '9', 16, 3, 1, '#8a5a0c');
    });
    const s = pixMat(stamp, 0.16), gold = pixMat(goldTex(23), 0.14);
    const mats = [gold, gold, s, gold, s, gold];
    K.box(0.44, 0.16, 0.24, mats, -0.235, -0.08, 0, g);
    K.box(0.44, 0.16, 0.24, mats, 0.235, -0.08, 0, g);
    const o = K.box(0.44, 0.16, 0.24, mats, 0, 0.08, 0.01, g); o.rotation.y = 0.12;
    K.box(0.9, 0.012, 0.012, K.glow('#ffe7a0'), 0, -0.165, 0.125, g);   // glowing edge at the bottom front
    return { g, bottom: -0.16, set(tl, k) { s.emissiveIntensity = 0.16 + 0.2 * k; gold.emissiveIntensity = 0.14 + 0.2 * k; } };
  },
};
export function thing(name, opt = {}) {
  if (!THINGS[name]) throw new Error(`item: thing "${name}" does not exist (${Object.keys(THINGS).join(', ')})`);
  return THINGS[name](opt);
}

// ---------- Ray wreath as a canvas ----------
// The reference family has soft, blurry rays only in the moment of the value, fading out into the dark.
// baseTex: dark background with a deep blue glow in the middle (always). wreathTex: white, blurry rays (additive, color via the material).
function baseTex() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d');
  const gr = c.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, '#18226e'); gr.addColorStop(0.35, '#0a1040'); gr.addColorStop(0.75, '#04061c'); gr.addColorStop(1, '#020310');
  c.fillStyle = gr; c.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
function wreathTex(n) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 512; const c = cv.getContext('2d');
  for (let i = 0; i < n; i++) {
    const a = i / n * Math.PI * 2, d = Math.PI / n * 0.38;
    const gr = c.createRadialGradient(256, 256, 10, 256, 256, 256);
    gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.4, 'rgba(255,255,255,0.4)'); gr.addColorStop(0.92, 'rgba(255,255,255,0)');
    c.fillStyle = gr; c.beginPath(); c.moveTo(256, 256); c.arc(256, 256, 256, a - d, a + d); c.closePath(); c.fill();
  }
  const center = c.createRadialGradient(256, 256, 0, 256, 256, 90);
  center.addColorStop(0, 'rgba(255,255,255,0.35)'); center.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = center; c.fillRect(0, 0, 512, 512);
  const soft = document.createElement('canvas'); soft.width = soft.height = 512; const w = soft.getContext('2d');
  w.filter = 'blur(4px)'; w.drawImage(cv, 0, 0);
  const t = new THREE.CanvasTexture(soft); t.colorSpace = THREE.SRGBColorSpace; return t;
}

export default async function (ctx) {
  const { g, opt } = ctx;
  const tw = opt.word ? ctx.word(opt.word) : ctx.duration * 0.4;
  const change = opt.change ?? 'gold', patch = opt.light === 'patch';
  const target = new THREE.Color(change === 'red' ? (ctx.style.COLORS?.loss ?? '#ff3b3b') : '#ffa514'), blue = new THREE.Color(BLUE);
  const Y = 1.2, name = opt.thing ?? 'crate';
  const carrier = new THREE.Group(); carrier.position.y = Y; g.add(carrier);

  // item: own module (scaled to about 1.1 m) or a built-in thing
  let D;
  if (opt.object) {
    const sub = new THREE.Group(), holder = new THREE.Group(); holder.add(sub); carrier.add(holder);
    const S = await (await import(opt.object)).default({ ...ctx, g: sub, opt: opt.objectOpt ?? {}, floor: () => null });
    S.anim(0); g.updateWorldMatrix(true, true);
    const bb = new THREE.Box3();
    sub.traverse(m => { if (m.isMesh && !m.userData.noDepth && m.visible) bb.expandByObject(m); });
    const gr = bb.getSize(new THREE.Vector3()), mi = bb.getCenter(new THREE.Vector3()).sub(carrier.getWorldPosition(new THREE.Vector3()));
    const s = 1.1 / Math.max(gr.x, gr.y, 1e-3);
    holder.scale.setScalar(s); holder.position.copy(mi).multiplyScalar(-s);
    D = { g: holder, bottom: -gr.y * s / 2, front: gr.z * s / 2, set: tl => S.anim(tl) };
  } else { D = thing(name, opt); carrier.add(D.g); }
  const pendulum = opt.turn ? opt.turn === 'pendulum' : (opt.object || name === 'crate' || name === 'ingot');

  // background: dark ground (blue glow), on the word soft rays in gold or red; or a light cone from above
  let wreath = null, wreathTarget = null, cone = null, ring = null;
  if (!patch) {
    wreath = new THREE.Sprite(new THREE.SpriteMaterial({ map: baseTex(), depthWrite: false, fog: false }));
    wreath.scale.setScalar(12); wreath.position.set(0, Y, -1.7); g.add(wreath);
    wreathTarget = new THREE.Sprite(new THREE.SpriteMaterial({ map: wreathTex(16), color: target, transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false, fog: false }));
    wreathTarget.scale.setScalar(9); wreathTarget.position.set(0, Y, -1.65); g.add(wreathTarget);
    const stars = K.dust(70, 0.03, [7, 8, 1.5], '#9fb4ff'); stars.position.set(0, Y - 4, -2.0); g.add(stars);
  } else {
    ctx.floor();
    cone = K.lightCone(BLUE, 4.2, 1.0, 0.2); cone.position.set(0, Y + 3.2, 0); g.add(cone);
    const spot = new THREE.SpotLight('#b8c8ff', 25, 9, 0.32, 0.5, 1.4);
    spot.position.set(0, Y + 3.4, 0.3); spot.target = carrier; g.add(spot);
    const stone = lam({
      map: canvas(16, 16, (c, w, h) => { c.fillStyle = '#1c2246'; c.fillRect(0, 0, w, h); grains(c, w, h, 31, 0.2); }),
    });
    K.box(0.95, 0.1, 0.95, stone, 0, 0.05, 0, g);
    K.box(0.7, 0.4, 0.7, stone, 0, 0.3, 0, g);
    K.box(0.82, 0.06, 0.82, stone, 0, 0.53, 0, g);
    ring = K.box(0.84, 0.012, 0.84, K.glow(BLUE), 0, 0.49, 0, g);   // glowing edge under the plate
    const spotFloor = K.blob(BLUE, 2.4, 0.35); spotFloor.position.set(0, 0.05, 0.6); g.add(spotFloor);
  }

  // own light: warm light from the front (the hero is the brightest thing), colored rim light from behind
  const front = new THREE.PointLight('#ffdcae', 3.4, 5, 1.5); front.position.set(0.8, Y + 0.9, 1.8); g.add(front);
  const edge = new THREE.PointLight(blue, 6, 4, 1.4); edge.position.set(0, Y + 0.5, -1.1); g.add(edge);

  // coins
  const nM = opt.coins ?? (change === 'gold' ? 26 : 0);
  const mgeo = new THREE.CylinderGeometry(0.075, 0.075, 0.02, 10); mgeo.rotateX(Math.PI / 2);
  const mFace = pixMat(coinTex(), 0.35), mRim = lam({ color: '#b88418', emissive: '#3a2600' });
  const coins = [];
  for (let i = 0; i < nM; i++) {
    const m = new THREE.Mesh(mgeo, [mRim, mFace, mFace]); m.visible = false; g.add(m);
    const h = j => K.hash(i * 7.31 + j * 1.77), a = h(2) * Math.PI * 2, v = 1.6 + h(3) * 1.6;
    coins.push({ m, t0: tw + 0.9 * h(1) ** 2, v: [Math.cos(a) * v, Math.sin(a) * v * 0.8 + 1.3, 0.3 + h(4) * 1.5],
      w: [6 + h(5) * 6, 4 + h(6) * 5, h(7) * 3] });
  }

  // sparkle
  const stars = [sparkle({ size: 0.7 }), sparkle({ size: 0.5 })];
  stars[0].g.position.set(0.32, Y + 0.32, 0.45); stars[1].g.position.set(-0.3, Y - 0.12, 0.45);
  for (const s of stars) g.add(s.g);

  // price tag on a cord under the item
  let T = null, pendant = null;
  const t1 = opt.toWord ? ctx.word(opt.toWord) : tw + 0.9;
  if (opt.price) {
    T = priceTag({ width: opt.priceWidth ?? 0.95, cord: [-0.2, 0.22] });   // priceWidth: long texts
    pendant = new THREE.Group(); pendant.add(T.g); g.add(pendant);
  }

  if (opt.sfx !== false) {
    if (change) ctx.sfx(change === 'red' ? 'sag' : 'powerup', tw);
    if (nM) ctx.sfx('coins', tw + 0.05);
    if (T) ctx.sfx('counter', tw);
    ctx.sfx('sparkle', tw + 0.7, -4);
  }

  const hero = T ? [carrier, T.tag] : carrier;
  return {
    hero,
    parts: { item: carrier, wreath: wreath ?? cone, sign: T?.g ?? null },
    camera: { kind: 'close', side: 10, height: 8 },
    floor: patch ? undefined : false,
    anim(tl) {
      const k = K.easeOut(K.win(tl, tw, tw + 0.4)), kw = change ? k : 0;
      const bob = Math.sin(tl * 1.7) * 0.04;
      carrier.position.y = Y + bob;
      const turn = pendulum ? Math.sin(tl * 0.8) * 0.45 : 0.4 + tl * 1.1;
      carrier.rotation.set(0.12 + Math.sin(tl * 0.6) * 0.05, turn, Math.sin(tl * 0.8) * 0.06);
      carrier.scale.setScalar(1 + 0.1 * K.pulse(tl, tw, 0.35));
      D.set(tl, k);
      const c = blue.clone().lerp(target, kw);
      if (wreath) {
        wreath.material.rotation = tl * 0.08; wreathTarget.material.rotation = tl * 0.08;
        wreathTarget.material.opacity = 0.75 * kw; wreathTarget.scale.setScalar(4.2 + 0.8 * kw);
        wreath.material.color.setRGB(1, 1, 1).lerp(new THREE.Color(change === 'red' ? '#401018' : '#3a2810'), 0.85 * kw);
      } else { cone.material.color.copy(c); ring.material.color.copy(c); }
      edge.color.copy(c); edge.intensity = 6 + 4 * K.pulse(tl, tw, 0.6);
      if (change && tl >= tw) ctx.flash(0.3 * Math.exp(-(tl - tw) * 7), change === 'red' ? '#ff5050' : '#ffcc66');
      for (const M of coins) {
        const s = tl - M.t0;
        M.m.visible = s >= 0 && s < 1.6;
        if (!M.m.visible) continue;
        M.m.position.set(M.v[0] * s, Y + 0.1 + M.v[1] * s - 3.2 * s * s, 0.35 + M.v[2] * s);
        M.m.rotation.set(M.w[0] * s, M.w[1] * s, M.w[2]);
        M.m.scale.setScalar(Math.min(1, s / 0.08));
      }
      stars[0].set(tl, tw + 0.1); stars[1].set(tl, tw + 0.7);
      if (T) {
        pendant.position.set(0, Y + D.bottom - 0.02 + bob, Math.max(0.15, (D.front ?? 0) + 0.06));   // flat, deep things: sign in front of them
        T.set(countText(String(opt.price), Number(opt.priceFrom ?? 0), countGradient(tl, tw, t1)),
          swing(tl, tw, 0.12, 8, 2.6) + Math.sin(tl * 1.2) * 0.03);
        T.halo.material.opacity = 0.1 + 0.4 * K.pulse(tl, t1, 0.5);
      }
    },
  };
}
