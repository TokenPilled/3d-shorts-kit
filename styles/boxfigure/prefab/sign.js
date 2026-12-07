// Prefab boxfigure: a sign as the hero that hangs on something and does something (price tag, counter, typing text, calendar, stamp).
// opt: { kind: 'price'|'counter'|'typing'|'calendar'|'stamp', word, toWord, holder: 'stand'|'chain'|'nail'|'corkboard',
//        text, from, to, title, month, stamp, color, sfx: false }   (which fields apply per kind is noted at KINDS)
// Events from `word` (to `toWord`): price counts up, counter rolls the reels, typing types with a cursor, calendar tears
//   off sheets, stamp slams onto the card. The sign swings on its holder at the event.
// Camera suggestion: close. Parts: sign, holder. For other scenes: export priceTag(o), countText(target, from, u).
import * as K from '/workshop/engine/core.js';
import { THREE } from '/workshop/engine/core.js';
import { drawText, textCells, G as GLYPHS } from '/workshop/engine/font.js';
import { swing } from '/workshop/engine/blocks.js';

const Y0 = 1.45;   // center of the sign above the floor

// ---------- Small helpers ----------
const canvas = (w, h, f) => {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d'); f(c, w, h); return K.canvasTex(cv);
};
// pixel noise (fixed seed): a surface instead of a flat color
const grains = (c, w, h, seed, a = 0.2) => {
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const r = K.hash(seed + x * 17.13 + y * 91.7) - 0.5;
    c.fillStyle = r > 0 ? `rgba(255,255,255,${r * a})` : `rgba(0,0,0,${-r * a * 1.6})`;
    c.fillRect(x, y, 1, 1);
  }
};
const centered = (c, s, cx, y, cell, color, shadow = null) =>
  drawText(c, s, Math.round(cx - textCells(s) * cell / 2), y, cell, color, shadow);
const lambert = (o) => new THREE.MeshLambertMaterial(o);
const TEX = {};
const metalTex = () => TEX.metal ||= canvas(16, 16, (c, w, h) => {
  c.fillStyle = '#2b3150'; c.fillRect(0, 0, w, h); grains(c, w, h, 3, 0.25);
  c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(0, 0, w, 1);
});
const casingTex = () => TEX.casing ||= canvas(16, 16, (c, w, h) => {
  c.fillStyle = '#3a4266'; c.fillRect(0, 0, w, h); grains(c, w, h, 7, 0.1);
  c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(0, 0, w, 1); c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(0, h - 1, w, 1);
  c.fillStyle = '#8a93b8'; for (const [x, y] of [[2, 2], [13, 2], [2, 13], [13, 13]]) c.fillRect(x, y, 1, 1);
});
const wallTex = () => TEX.wall ||= (() => {
  const t = canvas(32, 32, (c, w, h) => {
    c.fillStyle = '#141936'; c.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 8) { c.fillStyle = '#10142c'; c.fillRect(x, 0, 1, h); c.fillStyle = '#1a2042'; c.fillRect(x + 1, 0, 1, h); }
    grains(c, w, h, 11, 0.12);
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(6, 4); return t;
})();
// box between two points (cord, wire)
function stretch(a, b, d, m, p) {
  const s = K.box(d, a.distanceTo(b), d, m, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, p);
  s.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  return s;
}
const V = (x, y, z = 0) => new THREE.Vector3(x, y, z);

// Counter default: never stand visibly on the start value (a sign once sat on $0 for a long time).
// From the cut (tl = 0) the value starts slowly (a fifth of the way until the word), on the word it speeds up and
// reaches the target at t1. Returns u for countText. Applies to price, counter and the sign on an item.
export function countGradient(tl, tw, t1) {
  const before = tw > 0.2 ? 0.2 : 0;
  if (tl < tw) return before * K.clamp(tl / tw);
  return before + (1 - before) * K.easeOut(K.win(tl, tw, t1));
}

// count up the number in the target text from `from`: countText('$200,000', 0, 0.5) -> '$100,000'
export function countText(target, from, u) {
  const m = String(target).match(/\d[\d,.]*/);
  if (!m) return String(target);
  const comma = m[0].includes(','), n = Number(m[0].replace(/,/g, ''));
  const dec = comma ? 0 : (m[0].split('.')[1] || '').length;
  const v = from + (n - from) * K.clamp(u);
  return String(target).replace(m[0], comma ? Math.round(v).toLocaleString('en-US') : v.toFixed(dec));
}

// ---------- Price tag (yellow hang tag with a hole, arrow tip on the left, black pixel font, as in the reference) ----------
// o: { width, cord: [dx, length], color, glowing }. g = hanging point (top end of the cord). center = sign center relative to g.
export function priceTag(o = {}) {
  const w = o.width ?? 1.0, h = w * 0.42, d = 0.03, tip = h * 0.5, [dx, L] = o.cord ?? [0, 0.3];
  const holeX = -w / 2 + tip * 0.62, holeR = h * 0.075;
  const form = new THREE.Shape();
  form.moveTo(-w / 2 + tip, -h / 2); form.lineTo(w / 2, -h / 2); form.lineTo(w / 2, h / 2);
  form.lineTo(-w / 2 + tip, h / 2); form.lineTo(-w / 2, 0); form.closePath();
  const hole = new THREE.Path(); hole.absarc(holeX, 0, holeR, 0, Math.PI * 2, true); form.holes.push(hole);
  const geo = new THREE.ExtrudeGeometry(form, { depth: d, bevelEnabled: false, curveSegments: 6 }); geo.translate(0, 0, -d / 2);
  const cw = 512, ch = Math.round(512 * h / w), color = o.color ?? '#ffcf1f';
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const c = cv.getContext('2d'), tex = K.canvasTex(cv);
  tex.repeat.set(1 / w, 1 / h); tex.offset.set(0.5, 0.5);   // top-face UVs are shape coordinates
  const front = lambert({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: o.glowing ?? 0.3 });
  const tag = new THREE.Mesh(geo, [front, lambert({ color: '#b98510', emissive: '#2a1a00' })]);
  const g = new THREE.Group();
  tag.position.set(dx - holeX, -L, 0); g.add(tag);
  stretch(V(0, 0.02, 0), V(dx, -L, 0), 0.012, lambert({ color: '#e8e2d2', emissive: '#262420' }), g);
  const halo = K.blob('#ffc21a', w * 2.2, 0); halo.position.set(dx - holeX, -L, -0.1); g.add(halo);
  K.FRAME.texts.push(tag);
  let key = null;
  const draw = s => {
    if (s === key) return; key = s;
    c.fillStyle = color; c.fillRect(0, 0, cw, ch);
    grainsBig(c, cw, ch);
    const x0 = Math.round((tip * 1.08 / w) * cw), m = Math.round(ch * 0.11);
    c.strokeStyle = '#c99400'; c.lineWidth = Math.round(ch * 0.04); c.strokeRect(x0, m, cw - x0 - m, ch - 2 * m);
    const free = cw - x0 - 3 * m, cell = Math.max(3, Math.min(11, Math.floor(free / Math.max(1, textCells(s)))));
    drawText(c, s, Math.round(x0 + (cw - m - x0 - textCells(s) * cell) / 2), Math.round(ch / 2 - 3.5 * cell), cell, '#17120a', null);
    tex.needsUpdate = true;
  };
  return {
    g, tag, halo, width: w, height: h, center: [dx - holeX, -L], draw,
    set(text, angle = 0) { draw(text); g.rotation.z = angle; },
  };
}
// coarse pixel grain for big canvases (8 px grid, fixed seed)
function grainsBig(c, w, h, a = 0.08, z = 8) {
  for (let y = 0; y < h; y += z) for (let x = 0; x < w; x += z) {
    const r = K.hash(x * 0.37 + y * 1.91) - 0.5;
    c.fillStyle = r > 0 ? `rgba(255,255,255,${r * a})` : `rgba(0,0,0,${-r * a * 1.5})`; c.fillRect(x, y, z, z);
  }
}

// ---------- Kinds: each returns { g, w, h, set(tl), bumps, holder, hero? } (g: sign center at the origin) ----------
const KINDS = {
  // price: { text: '$200,000', from: 0, width, color }. Counts from `from` up to the number in `text`.
  price(ctx, opt, tw, te) {
    const T = priceTag({ width: opt.width ?? 1.0, cord: [0, 0.3], color: opt.color });
    const target = String(opt.text ?? '$200,000'), from = Number(opt.from ?? 0), t1 = te ?? tw + 0.9;
    if (opt.sfx !== false) { ctx.sfx('counter', tw); ctx.sfx('success', t1); }
    return {
      g: T.g, w: T.width, h: T.height, ownCord: true, center: T.center, bumps: [tw, t1], holder: 'stand', hero: T.tag,
      set(tl) {
        T.draw(countText(target, from, countGradient(tl, tw, t1)));
        const k = K.pulse(tl, t1, 0.5);
        T.halo.material.opacity = 0.12 + 0.45 * k;
        T.tag.scale.setScalar(1 + 0.08 * k);
      },
    };
  },

  // counter: { from: 0, to: 30, places, title: 'HOURS' }. The reels roll like an odometer.
  counter(ctx, opt, tw, te) {
    const from = Number(opt.from ?? 0), to = Number(opt.to ?? 30), t1 = te ?? tw + 1.2;
    const n = Math.max(opt.places ?? 3, String(Math.max(Math.abs(from), Math.abs(to))).length);
    const r = 0.15, bw = 0.085, sp = 0.1, W = n * sp + 0.16, s = opt.size ?? 1.7;
    const g = new THREE.Group(), inner = new THREE.Group(); inner.scale.setScalar(s); g.add(inner);
    const met = lambert({ map: casingTex() });
    // casing: back wall, strips at the top and bottom, side parts
    K.box(W - 0.01, 2 * r + 0.3, 0.04, met, 0, -0.04, -0.2, inner);
    K.box(W, 0.1, 0.32, met, 0, r + 0.065, -0.04, inner);
    for (const x of [-1, 1]) K.box(0.08, 2 * r + 0.03, 0.32, met, x * (n * sp / 2 + 0.04), 0, -0.04, inner);
    const title = String(opt.title ?? '');
    const signTex = canvas(Math.round(W * 200), 31, (c, w, h) => {
      c.fillStyle = '#3a4266'; c.fillRect(0, 0, w, h); grainsBig(c, w, h, 0.1, 2);
      c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(0, 0, w, 2);
      if (title) centered(c, title, w / 2, 8, 2, '#ffd21a', '#0a0c18');
    });
    const ml = lambert({ map: signTex, emissive: '#ffffff', emissiveMap: signTex, emissiveIntensity: 0.35 });
    const bottom = K.box(W, 0.155, 0.32, [met, met, met, met, ml, met], 0, -(r + 0.015) - 0.0775, -0.04, inner);
    K.FRAME.texts.push(bottom);
    for (const y of [-1, 1]) K.box(n * sp, 0.014, 0.014, K.glow('#ffc21a'), 0, y * (r + 0.027), 0.124, inner);   // light lines at the window
    // reels: a decagon, every face one digit (glyph rotated, because the reel lies sideways)
    const reelTex = (base, typeface) => canvas(120, 10, (c) => {
      c.fillStyle = base; c.fillRect(0, 0, 120, 10);
      for (let k = 0; k < 10; k++) {
        c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(k * 12, 0, 1, 10);
        const gl = G7(String(k));
        c.save(); c.setTransform(0, -1, 1, 0, k * 12 + 3, 7.5); c.fillStyle = typeface;
        for (let y = 0; y < 7; y++) for (let x = 0; x < 5; x++) if (gl[y][x] === '#') c.fillRect(x, y, 1, 1);
        c.restore();
      }
    });
    const tNorm = reelTex('#171a2c', '#f4efe0'), tRed = reelTex('#6a1018', '#fff2e0');
    const cap = lambert({ color: '#0e1020' });
    const geo = new THREE.CylinderGeometry(r, r, bw, 10, 1, false, 0);
    const reels = [];
    for (let i = 0; i < n; i++) {
      const tex = i === n - 1 ? tRed : tNorm;
      const m = new THREE.Mesh(geo, [lambert({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.45 }), cap, cap]);
      const holder = new THREE.Group(); holder.rotation.z = -Math.PI / 2; holder.position.set((i - (n - 1) / 2) * sp, 0, 0);
      holder.add(m); inner.add(holder); reels.push(m);
    }
    const halo = K.blob('#ffc21a', W * s * 2, 0); halo.position.z = -0.45 * s; g.add(halo);
    if (opt.sfx !== false) { ctx.sfx('counter', tw); ctx.sfx('click', t1); }
    const angle = d => -(d + 0.5) * Math.PI / 5;
    return {
      g, w: W * s, h: (2 * r + 0.3) * s, bumps: [tw, t1], holder: 'chain', momentum: 0.05,
      set(tl) {
        const v = from + (to - from) * countGradient(tl, tw, t1);
        for (let i = 0; i < n; i++) {
          const p = n - 1 - i, e = 10 ** p;
          let pos;
          if (p === 0) pos = ((v % 10) + 10) % 10;
          else { const rest = v - Math.floor(v / e) * e; pos = Math.floor(v / e) % 10 + K.clamp(rest - (e - 1)); }
          reels[i].rotation.y = angle(pos);
        }
        halo.material.opacity = 0.12 + 0.4 * K.pulse(tl, t1, 0.5);
      },
    };
  },

  // typing: { text: 'JULY 2023', tempo: 0.08 }. A glowing panel, the text types itself letter by letter, the cursor blinks.
  typing(ctx, opt, tw, te) {
    const text = String(opt.text ?? 'JULY 2023').toUpperCase(), color = opt.color ?? '#ffc21a';
    const cells = textCells(text) + 6, cm = 0.024, pad = 0.11;
    const W = cells * cm + 2 * pad, H = 7 * cm + 2 * pad, f = 0.028;
    const g = new THREE.Group();
    const baseTex = canvas(48, 16, (c, w, h) => { c.fillStyle = '#0d1130'; c.fillRect(0, 0, w, h); grains(c, w, h, 5, 0.18); });
    K.box(W, H, 0.05, lambert({ map: baseTex }), 0, 0, 0, g);
    const border = K.glow(color);
    K.box(W + 2 * f, f, 0.03, border, 0, H / 2 + f / 2, 0.012, g); K.box(W + 2 * f, f, 0.03, border, 0, -H / 2 - f / 2, 0.012, g);
    for (const x of [-1, 1]) K.box(f, H, 0.03, border, x * (W / 2 + f / 2), 0, 0.012, g);
    const px = 8, cw = Math.round(W / cm * px), ch = Math.round(H / cm * px);
    const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
    const c = cv.getContext('2d'), tex = K.canvasTex(cv);
    const area = new THREE.Mesh(new THREE.PlaneGeometry(W, H),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
    area.position.z = 0.03; g.add(area); K.FRAME.texts.push(area);
    const halo = K.blob(color, W * 1.6, 0.25); halo.position.z = -0.2; g.add(halo);
    const dt = te ? Math.max(0.03, (te - tw) / text.length) : (opt.tempo ?? 0.08);
    if (opt.sfx !== false) for (let i = 0; i < text.length; i++) if (text[i] !== ' ') ctx.sfx('click', tw + i * dt, -8);
    const x0 = Math.round((W / 2 - (textCells(text) * cm) / 2) / cm * px), y0 = Math.round(pad / cm * px);
    let key = null;
    return {
      g, w: W + 2 * f, h: H + 2 * f, bumps: [tw], holder: 'chain', momentum: 0.04,
      set(tl) {
        const nz = tl < tw ? 0 : Math.min(text.length, Math.floor((tl - tw) / dt) + 1);
        const done = nz >= text.length, lit = Math.floor(tl * 2.6) % 2 === 0 || (!done && tl >= tw);
        const k = nz + '|' + lit;
        if (k !== key) {
          key = k; c.clearRect(0, 0, cw, ch);
          const s = text.slice(0, nz);
          drawText(c, s, x0, y0, px, color, null);
          if (lit) { c.fillStyle = color; c.fillRect(x0 + (s ? (textCells(s) + 1) * px : 0), y0, 5 * px, 7 * px); }
          tex.needsUpdate = true;
        }
        halo.material.opacity = 0.22 + 0.25 * K.pulse(tl, tw + text.length * dt, 0.5);
      },
    };
  },

  // calendar: { month: 'JUL', from: 1, to: 14, color }. Sheets tear off and fall until the date is on top.
  calendar(ctx, opt, tw, te) {
    const month = String(opt.month ?? 'JUL').toUpperCase(), from = Number(opt.from ?? 1), to = Number(opt.to ?? 14);
    const color = opt.color ?? '#d8333a', n = Math.max(0, to - from);
    const bw = 0.9, ph = 0.95, g = new THREE.Group();
    const sides = {};
    const side = d => sides[d] ||= canvas(48, 52, (c, w, h) => {
      c.fillStyle = '#f2ede1'; c.fillRect(0, 0, w, h); grains(c, w, h, d * 3.1, 0.1);
      centered(c, String(d), w / 2 + 1, 12, 4, '#1c1826');
      c.fillStyle = '#b7b0a2'; for (const y of [46]) c.fillRect(10, y, w - 20, 1);
      c.fillStyle = color; c.fillRect(0, 0, w, 3);
    });
    const boardTex = canvas(24, 24, (cc, w, h) => { cc.fillStyle = '#2a2342'; cc.fillRect(0, 0, w, h); grains(cc, w, h, 21, 0.2); });
    K.box(bw + 0.14, ph + 0.34, 0.03, lambert({ map: boardTex }), 0, 0.06, -0.015, g);
    const strip = canvas(8, 32, (cc, w, h) => {
      for (let y = 0; y < h; y++) { cc.fillStyle = y % 2 ? '#d6cfbf' : '#f4f0e6'; cc.fillRect(0, y, w, 1); }
    });
    const rim = lambert({ map: strip });
    const front = lambert({ map: side(from), emissive: '#ffffff', emissiveMap: side(from), emissiveIntensity: 0.18 });
    const stack = K.box(bw, ph, 0.06, [rim, rim, rim, rim, front, rim], 0, -0.04, 0.03, g);
    K.FRAME.texts.push(stack);
    const headTex = canvas(64, 12, (cc, w, h) => {
      cc.fillStyle = color; cc.fillRect(0, 0, w, h); grains(cc, w, h, 8, 0.18);
      centered(cc, month, w / 2, 3, 1, '#ffffff', 'rgba(0,0,0,0.4)');
    });
    K.box(bw + 0.04, 0.16, 0.09, lambert({ map: headTex, emissive: '#ffffff', emissiveMap: headTex, emissiveIntensity: 0.2 }),
      0, ph / 2 - 0.04 + 0.08, 0.035, g);
    K.box(bw * 0.8, 0.012, 0.012, K.glow('#ffb03a'), 0, ph / 2 - 0.034, 0.082, g);   // glowing edge under the head
    // falling sheets (one per day, with its own material)
    const span = te ? Math.max(0.2, te - tw) : Math.min(1.1, Math.max(0.3, n * 0.08));
    const dtb = n ? span / n : 1;
    const leaves = [];
    for (let i = 0; i < n; i++) {
      const pg = new THREE.PlaneGeometry(bw, ph); pg.translate(0, -ph / 2, 0);
      const t = side(from + i);
      const m = new THREE.Mesh(pg, lambert({ map: t, side: THREE.DoubleSide, emissive: '#fff', emissiveMap: t, emissiveIntensity: 0.15 }));
      m.visible = false; g.add(m); leaves.push(m);
      if (opt.sfx !== false && (i < 6 || i === n - 1)) ctx.sfx('pageflip', tw + i * dtb, -4);
    }
    const top = ph / 2 - 0.04;
    const halo = K.blob('#ffb03a', 2.4, 0.22); halo.position.z = -0.06; g.add(halo);
    return {
      g, w: bw + 0.14, h: ph + 0.34, holder: 'nail', hero: stack,
      angle(tl) {
        const j = Math.min(n - 1, Math.floor((tl - tw) / dtb));
        return j >= 0 ? swing(tl, tw + j * dtb, 0.035, 10, 3) : 0;
      },
      set(tl) {
        const start = n ? K.clamp(Math.floor((tl - tw) / dtb) + 1, 0, n) : 0;
        const t = side(from + start);
        if (front.map !== t) { front.map = t; front.emissiveMap = t; front.needsUpdate = true; }
        leaves.forEach((m, i) => {
          const s = tl - (tw + i * dtb), h = K.hash(i + 4.7);
          m.visible = s >= 0 && s < 0.6;
          if (!m.visible) return;
          const start0 = K.easeOut(K.win(s, 0, 0.12));
          m.position.set((h > 0.5 ? 1 : -1) * (0.9 + h * 0.9) * s, top - 10 * s * s, 0.064 + 0.12 * s);
          m.rotation.set(-0.25 * start0 - 0.5 * s, (h - 0.5) * 0.8 * s, (h > 0.5 ? -1 : 1) * 2.2 * s);
        });
      },
    };
  },

  // stamp: { text: 'OFFER|$1,200,000', stamp: 'SOLD', color: red }. The stamp comes from the front top and slams onto the card.
  stamp(ctx, opt, tw) {
    const lines = String(opt.text ?? 'OFFER|$1,200,000').toUpperCase().split('|'), word = String(opt.stamp ?? 'SOLD').toUpperCase();
    const color = opt.color ?? '#e3262f', cw = 1.15, ch = 0.74, g = new THREE.Group();
    const cardTex = canvas(230, 148, (c, w, h) => {
      c.fillStyle = '#efe6d0'; c.fillRect(0, 0, w, h); grainsBig(c, w, h, 0.1, 2);
      c.strokeStyle = '#b9ab8c'; c.lineWidth = 4; c.strokeRect(8, 8, w - 16, h - 16);
      const cell = Math.min(4, Math.floor((w - 40) / Math.max(...lines.map(z => textCells(z)))));
      lines.forEach((z, i) => centered(c, z, w / 2, Math.round(h / 2 - lines.length * 5 * cell + i * 10 * cell + 1.5 * cell),
        i ? cell : Math.max(2, cell - 1), i ? '#2a2632' : '#7a7080'));
    });
    const edge = lambert({ color: '#cfc4aa' });
    const card = K.box(cw, ch, 0.02, [edge, edge, edge, edge, lambert({ map: cardTex, emissive: '#ffffff', emissiveMap: cardTex,
      emissiveIntensity: 0.15 }), edge], 0, 0, 0, g);
    K.FRAME.texts.push(card);
    // imprint: pixel font in a double frame, frayed
    const zw = textCells(word), bwPx = zw * 3 + 16, bhPx = 7 * 3 + 16;
    const abdTex = canvas(bwPx, bhPx, (c, w, h) => {
      c.fillStyle = color; c.fillRect(0, 0, w, 2); c.fillRect(0, h - 2, w, 2); c.fillRect(0, 0, 2, h); c.fillRect(w - 2, 0, 2, h);
      c.fillRect(4, 4, w - 8, 1); c.fillRect(4, h - 5, w - 8, 1); c.fillRect(4, 4, 1, h - 8); c.fillRect(w - 5, 4, 1, h - 8);
      drawText(c, word, 8, 8, 3, color, null);
      c.globalCompositeOperation = 'destination-out';
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (K.hash(x * 3.3 + y * 7.9) > 0.86) c.fillRect(x, y, 1, 1);
    });
    const aw = cw * 0.82, ah = aw * bhPx / bwPx;
    const imprint = new THREE.Mesh(new THREE.PlaneGeometry(aw, ah),
      new THREE.MeshBasicMaterial({ map: abdTex, transparent: true, toneMapped: false }));
    imprint.position.set(0, -0.07, 0.014); imprint.rotation.z = -0.2; g.add(imprint); K.FRAME.texts.push(imprint);
    // accent and light: a golden glowing frame around the card, warm light from above, a red glow at the imprint.
    const gold = K.glow('#ffb21a'), r = 0.012;
    for (const y of [-1, 1]) K.box(cw + 2 * r, r, r, gold, 0, y * (ch / 2 + r / 2), 0.012, g);
    for (const x of [-1, 1]) K.box(r, ch, r, gold, x * (cw / 2 + r / 2), 0, 0.012, g);
    const spot = new THREE.SpotLight('#ffd6a0', 4, 5, 0.42, 0.5, 1.4);
    spot.position.set(0.2, 1.1, 1.3); spot.target = card; g.add(spot);
    const sheen = K.blob(color, aw * 1.9, 0); sheen.position.set(0, -0.07, 0.03); g.add(sheen);
    // stamp: rubber, wooden block, neck, knob (points towards -Z at the card)
    const st = new THREE.Group(); g.add(st);
    const woodTex = canvas(24, 12, (c, w, h) => {
      c.fillStyle = '#7a4a26'; c.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 3) { c.fillStyle = '#5a3418'; c.fillRect(0, y, w, 1); }
      grains(c, w, h, 9, 0.22);
    });
    const wood = lambert({ map: woodTex });
    K.box(aw + 0.04, ah + 0.04, 0.03, lambert({ color: '#3a0d12' }), 0, 0, 0.015, st);
    K.box(aw + 0.1, ah + 0.1, 0.14, wood, 0, 0, 0.1, st);
    K.box(0.12, 0.12, 0.16, wood, 0, 0, 0.25, st);
    K.box(0.26, 0.26, 0.14, lambert({ color: color, emissive: color, emissiveIntensity: 0.25 }), 0, 0, 0.4, st);
    K.box(aw + 0.104, 0.016, 0.016, K.glow(color), 0, -(ah + 0.1) / 2 - 0.002, 0.172, st);   // glowing edge on the block
    if (opt.sfx !== false) { ctx.sfx('whoosh', Math.max(0, tw - 0.3)); ctx.sfx('impact', tw); }
    const p0 = V(0.25, 1.5, 1.6), p1 = V(0, -0.07, 0.016), p2 = V(0.3, 1.2, 1.4);
    const q = new THREE.Vector3();
    return {
      g, w: cw, h: ch, bumps: [tw], holder: 'corkboard', momentum: 0.06, hero: card,
      set(tl) {
        const on = K.win(tl, tw - 0.3, tw), off = K.ease(K.win(tl, tw + 0.18, tw + 0.65));
        if (tl < tw) q.lerpVectors(p0, p1, on * on); else q.lerpVectors(p1, p2, off);
        st.position.copy(q);
        const tilt = tl < tw ? 1 - on * on : off;
        st.rotation.set(-0.5 * tilt, 0.25 * tilt, -0.2 - 0.3 * tilt);
        st.visible = tl > tw - 0.32 && off < 1;
        imprint.visible = tl >= tw;
        imprint.scale.setScalar(tl >= tw ? 1 + 0.25 * (1 - K.easeOut(K.win(tl, tw, tw + 0.12))) : 1);
        const afterglow = tl >= tw ? Math.exp(-(tl - tw) * 6) : 0;
        sheen.material.opacity = tl >= tw ? 0.18 + 0.5 * afterglow : 0;
        if (tl >= tw) ctx.flash(0.3 * Math.exp(-(tl - tw) * 8), '#ff5a4a');
      },
    };
  },
};
// 5x7 glyph as rows (for the rotated reel digits)
const G7 = ch => GLYPHS[ch];

// ---------- Holders: what the sign hangs on ----------
function buildHolder(S, kind) {
  const g = new THREE.Group(), rocker = new THREE.Group(), decor = new THREE.Group();
  g.add(decor, rocker); rocker.add(S.g);
  const met = lambert({ map: metalTex() });
  const cord = lambert({ color: '#e8e2d2', emissive: '#262420' });
  let A, L = 0;
  if (S.ownCord) A = V(-S.center[0], Y0 - S.center[1]);
  else {
    L = kind === 'corkboard' ? -0.07 : kind === 'chain' ? 0 : 0.3;
    A = V(0, Y0 + S.h / 2 + L); S.g.position.set(0, -(S.h / 2 + L), 0);
  }
  rocker.position.copy(A);
  const top = -L;   // top edge of the sign in rocker coordinates (without its own cord)
  const wall = () => K.box(12, 8, 0.1, lambert({ map: wallTex(), color: '#8088a0' }), 0, 3, -0.15, decor);
  if (kind === 'stand') {
    const px = A.x - Math.max(0.65, S.w * 0.62), armY = A.y + 0.03;
    K.box(0.5, 0.05, 0.38, met, px, 0.025, 0, decor);
    K.box(0.05, armY + 0.02, 0.05, met, px, (armY + 0.02) / 2 + 0.03, 0, decor);
    K.box(A.x - px + 0.08, 0.045, 0.045, met, (A.x + px) / 2 + 0.04, armY, 0, decor);
    K.box(0.03, 0.06, 0.03, met, A.x, armY - 0.045, 0, decor);
    K.box(0.4, 0.012, 0.012, K.glow('#5c8cff'), px, 0.056, 0.17, decor);   // glowing edge at the foot
    if (!S.ownCord) stretch(V(0, 0), V(0, top), 0.012, cord, rocker);
  } else if (kind === 'chain') {
    const chain = (x, y0, y1) => {
      for (let y = y0, i = 0; y < y1; y += 0.05, i++) {
        const l = K.box(0.03, 0.065, 0.01, met, x, y + 0.03, 0, rocker);
        if (i % 2) l.rotation.y = Math.PI / 2;
      }
    };
    if (S.ownCord) chain(0, 0, 3);
    else for (const x of [-0.38, 0.38]) chain(x * S.w, top, top + 3);
  } else if (kind === 'nail') {
    wall();
    K.box(0.035, 0.035, 0.1, met, A.x, A.y + 0.01, -0.05, decor);
    K.box(0.06, 0.06, 0.02, met, A.x, A.y + 0.01, 0.005, decor);
    if (!S.ownCord) for (const x of [-0.36, 0.36]) stretch(V(0, 0, -0.02), V(x * S.w, top, -0.02), 0.012, cord, rocker);
  } else if (kind === 'corkboard') {
    wall();
    const cork = canvas(32, 24, (c, w, h) => {
      c.fillStyle = '#4e3524'; c.fillRect(0, 0, w, h);
      for (let i = 0; i < 90; i++) {
        c.fillStyle = K.hash(i) > 0.5 ? '#3e2a1c' : '#5e4230'; c.fillRect(K.hash(i * 3.7) * w | 0, K.hash(i * 5.3) * h | 0, 1, 1);
      }
    });
    const bw = S.w + 0.4, bh = S.h + 0.4, cy = Y0 + (S.ownCord ? 0.15 : 0);
    K.box(bw, bh, 0.04, lambert({ map: cork }), 0, cy, -0.075, decor);
    const wood = lambert({ color: '#4a2c18' }), f = 0.06;
    for (const y of [-1, 1]) K.box(bw + 2 * f, f, 0.07, wood, 0, cy + y * (bh / 2 + f / 2), -0.07, decor);
    for (const x of [-1, 1]) K.box(f, bh, 0.07, wood, x * (bw / 2 + f / 2), cy, -0.07, decor);
    // pin: shaft and head in front of the sign
    K.box(0.012, 0.012, 0.12, met, 0, 0, -0.02, rocker);
    K.box(0.06, 0.06, 0.04, lambert({ color: '#e0303a', emissive: '#e0303a', emissiveIntensity: 0.3 }), 0, 0, 0.055, rocker);
  }
  return { g, rocker };
}

export default function (ctx) {
  const { g, opt } = ctx;
  const kind = opt.kind ?? 'price';
  if (!KINDS[kind]) throw new Error(`sign: kind "${kind}" does not exist (${Object.keys(KINDS).join(', ')})`);
  const tw = opt.word ? ctx.word(opt.word) : ctx.duration * 0.4;
  const te = opt.toWord ? ctx.word(opt.toWord) : null;
  const S = KINDS[kind](ctx, opt, tw, te);
  const H = buildHolder(S, opt.holder ?? S.holder);
  g.add(H.g);
  const damp = (opt.holder ?? S.holder) === 'corkboard' ? 0.5 : 1;
  return {
    hero: S.hero ?? S.g,
    parts: { sign: S.g, holder: H.g },
    camera: { kind: 'close', side: kind === 'calendar' ? -15 : 12, height: kind === 'stamp' ? 18 : 8 },
    anim(tl) {
      S.set(tl);
      let w = S.angle ? S.angle(tl) : 0;
      for (const t of S.bumps || []) w += swing(tl, t, S.momentum ?? 0.1, 8, 2.8);
      H.rocker.rotation.z = (w + Math.sin(tl * 1.3) * 0.012) * damp;
    },
  };
}
