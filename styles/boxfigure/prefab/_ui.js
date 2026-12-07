// Prefab boxfigure: screen surfaces in a pixel look on a canvas, shared by screen, phone and desk.
// surface(kind, opt) -> { canvas, tex, draw(tl), tw, accent, sfx, kind }; draw(tl) paints the state at time tl completely anew.
// opt: { tw (event, s), format: 'landscape' (480x270) | 'portrait' (256x512), title, colors, ... fields per kind (see DRAW) }
// Kinds: profile (counter), reel (case opening), items, progress, notice, search, chart, message, call, offers,
//        a "DECIDE" app: pick (two buttons, the winner turns green; extras warmth, crosshair, finger), toggle (OFF -> ON),
//        block (a year counts), typing (text types itself). opt.gray (true | second) desaturates any kind.
// Also returned: tones ([[name, time]], only the newer kinds), times (pick: tPop, tPick, finger, w, f).
// Plus drawing helpers: text(c, s, x, y, cell, color, { align }), width, wrap, fmt, woodTex (table top), pixelFinger, PINK.
import { THREE, canvasTex, clamp, ease, easeOut, back, win, hash, blobTex } from '/workshop/engine/core.js';
import { drawText, textCells } from '/workshop/engine/font.js';
import { drawSprite, spriteSize } from '/workshop/engine/pixel.js';
import { COLORS } from '/styles/boxfigure/style.js';

// base colors (reference: dark slate blue, light text, gold for values)
export const UI = {
  bg: '#161d31', bg2: '#1e2741', head: '#242e4a', line: '#2f3b5c', dark: '#0c111f',
  text: '#e8ecf7', gray: '#8a94b2', blue: '#4f86ff',
};
export const RARITY = { blue: '#4b69ff', purple: '#8847ff', pink: '#d32ce6', red: '#eb4b4b', gold: '#ffc21a' };

// extra glyphs that font.js does not know (5x7 like there)
const EXTRA = {
  '+': ['     ', '  #  ', '  #  ', '#####', '  #  ', '  #  ', '     '],
  '€': ['  ###', ' #   ', '#### ', ' #   ', '#### ', ' #   ', '  ###'],
  '#': [' # # ', ' # # ', '#####', ' # # ', '#####', ' # # ', ' # # '],
};
const SHD = 'rgba(0,0,0,0.55)';
export const fmt = n => Math.round(n).toLocaleString('en-US');
export const width = (s, z) => textCells(String(s).toUpperCase().replace(/[+€#]/g, 'M')) * z;
const ah = (f, a) => f + Math.round(clamp(a) * 255).toString(16).padStart(2, '0');   // '#rrggbb' + opacity
const after = (tl, tw, r = 6) => tl >= tw ? Math.exp(-(tl - tw) * r) : 0;              // decay after the event
const R = (c, f, x, y, w, h) => { c.fillStyle = f; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };
const RL = (c, f, x, y, w, h, d = 2) => {   // frame
  R(c, f, x, y, w, d); R(c, f, x, y + h - d, w, d); R(c, f, x, y, d, h); R(c, f, x + w - d, y, d, h);
};

function glyph(c, rows, x, y, z, color, shd) {
  for (const pass of shd ? [0, 1] : [1]) {
    c.fillStyle = pass ? color : shd;
    const o = pass ? 0 : Math.max(1, Math.round(z * 0.6));
    for (let r = 0; r < 7; r++) for (let i = 0; i < 5; i++) if (rows[r][i] === '#') c.fillRect(x + i * z + o, y + r * z + o, z, z);
  }
}
// Text in pixel font. o.align 'l' | 'c' | 'r', o.shadow (false = without). Returns the width.
export function text(c, s, x, y, z, color, o = {}) {
  s = String(s).toUpperCase();
  const w = width(s, z);
  if (o.align === 'c') x -= w / 2; else if (o.align === 'r') x -= w;
  x = Math.round(x); y = Math.round(y);
  const shd = o.shadow === false ? null : (o.shadow ?? SHD);
  let seg = '';
  const leave = () => { if (seg) { drawText(c, seg, x, y, z, color, shd); x += (textCells(seg) + 1) * z; seg = ''; } };
  for (const ch of s) {
    if (EXTRA[ch]) { leave(); glyph(c, EXTRA[ch], x, y, z, color, shd); x += 6 * z; } else seg += ch;
  }
  leave();
  return w;
}
// line wrap by pixel width
export function wrap(s, z, maxW) {
  const out = []; let line = '';
  for (const w of String(s).split(' ')) {
    const t = line ? line + ' ' + w : w;
    if (!line || width(t, z) <= maxW) line = t; else { out.push(line); line = w; }
  }
  if (line) out.push(line);
  return out;
}
// biggest cell with which the text fits into maxW
const matching = (s, zMax, maxW) => Math.max(1, Math.min(zMax, Math.floor(maxW / Math.max(1, width(s, 1)))));

// table top: dark boards with seams (as in the reference), as a texture for MeshLambertMaterial
export function woodTex(o = {}) {
  const cv = document.createElement('canvas'); cv.width = cv.height = 256; const c = cv.getContext('2d');
  const n = o.boards ?? 8, h = 256 / n;
  for (let i = 0; i < n; i++) {
    const l = 0.85 + 0.3 * hash(i * 7.7 + 3);
    R(c, '#' + new THREE.Color(o.color ?? '#2a2f42').multiplyScalar(l).getHexString(), 0, i * h, 256, h);
    for (let k = 0; k < 6; k++) {   // grain
      R(c, 'rgba(0,0,0,0.12)', hash(i * 13 + k) * 256, i * h + 4 + hash(i * 5 + k * 3) * (h - 8), 30 + hash(k + i) * 60, 2);
    }
    R(c, '#12141e', 0, i * h, 256, 3);                                      // seam
    R(c, '#12141e', ((i * 97) % 256), i * h, 3, h);                         // butt joint
  }
  const t = canvasTex(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// wall in the dark: a material with its own vertical gradient (glows faintly itself, so no light cone stands on it as a shape)
export function wallMat(top = '#16214a', bottom = '#070a1a', base = '#020308') {
  const cv = document.createElement('canvas'); cv.width = 4; cv.height = 128; const c = cv.getContext('2d');
  const gr = c.createLinearGradient(0, 0, 0, 128); gr.addColorStop(0, top); gr.addColorStop(1, bottom);
  c.fillStyle = gr; c.fillRect(0, 0, 4, 128);
  return new THREE.MeshLambertMaterial({ color: base, emissive: '#ffffff', emissiveMap: canvasTex(cv) });
}

// flat light patch (additive, soft edge) for a table or a wall; flat instead of a sprite, so nothing cuts the wall.
// Own material, color and opacity may be set in anim.
export function lightSpot(color, w, h, op = 0.3) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({
    map: blobTex, color: color, transparent: true, opacity: op, blending: THREE.AdditiveBlending,
    depthWrite: false, toneMapped: false, fog: false }));
  m.userData.noDepth = true;
  return m;
}

// ---------- Base frame: surface, header bar with title, accent line ----------
function area(S) {
  const { c, W, H } = S;
  R(c, UI.bg, 0, 0, W, H);
  for (let y = 0; y < H; y += 4) R(c, 'rgba(255,255,255,0.022)', 0, y, W, 2);   // scan lines
}
function head(S, title, o = {}) {
  const { c, W, H, F } = S;
  const kh = S.kh = W > H ? 36 : 40;
  R(c, UI.head, 0, 0, W, kh); R(c, UI.line, 0, kh, W, 2);
  if (title) text(c, title, 12, Math.round((kh - 21) / 2) + 1, 3, UI.text);
  if (o.tag) {
    const tw = width(o.tag, 2) + 10;
    R(c, '#27a653', W - tw - 10, Math.round(kh / 2) - 9, tw, 18);
    text(c, o.tag, W - tw - 5, Math.round(kh / 2) - 7, 2, '#eafff0', { shadow: false });
  }
  R(c, F.ui, W - 44, H - 10, 28, 3);   // accent line at the bottom right (as in the reference)
}
const edge = S => RL(S.c, 'rgba(0,0,0,0.35)', 0, 0, S.W, S.H, 4);
function base(S, title, o) { area(S); head(S, title, o); }

// ---------- The surfaces ----------
export const DRAW = {
  // profile with a counter: o.name, o.line, o.from, o.to, o.prefix, o.suffix, o.unit, o.tag. Counts until tw, then pops.
  profile(S, tl) {
    const { c, W, H, o, tw, F } = S, across = W > H;
    base(S, o.title ?? 'PROFILE', { tag: o.tag ?? 'NEW' });
    const ax = 22, ay = S.kh + 16, as = across ? 52 : 56;
    R(c, UI.line, ax, ay, as, as); R(c, UI.dark, ax + 3, ay + 3, as - 6, as - 6);
    const bw = as - 18, bh = as - 24;   // avatar: golden crate
    R(c, '#d99a3a', ax + 9, ay + 14, bw, bh); R(c, '#a8702a', ax + 9, ay + 14 + bh / 2, bw, bh / 2);
    R(c, '#f2c46a', ax + 9, ay + 14, bw, 4);
    text(c, o.name ?? 'PLAYER', ax + as + 14, ay + 6, 3, UI.text);
    text(c, o.line ?? 'RANK: NONE', ax + as + 14, ay + 34, 2, UI.gray);
    const from = o.from ?? 3, to = o.to ?? 30, u = tw > 0 ? clamp(tl / tw) : 1, done = tl >= tw, pk = after(tl, tw, 5);
    const s = (o.prefix ?? '') + fmt(done ? to : from + (to - from) * Math.pow(u, 0.9)) + (o.suffix ?? '');
    const z = matching(s, (across ? 9 : 8) + Math.round(3 * pk), W - 40);
    const cx = W / 2 + (across ? 30 : 0), cy = across ? ay + as + 46 : H * 0.48;
    if (done) {   // golden glow and sparkle when locking in
      const gr = c.createRadialGradient(cx, cy, 4, cx, cy, 110);
      gr.addColorStop(0, `rgba(255,194,26,${0.22 + 0.35 * pk})`); gr.addColorStop(1, 'rgba(255,194,26,0)');
      c.fillStyle = gr; c.fillRect(0, S.kh + 2, W, H - S.kh - 2);
      for (let i = 0; i < 4; i++) {
        const a = pk * (0.6 + 0.4 * hash(i)), sx = cx + (hash(i * 3.1) - 0.5) * 200, sy = cy + (hash(i * 5.3) - 0.5) * 90, l = 6 + 10 * a;
        R(c, `rgba(255,240,190,${a})`, sx - l, sy - 1, 2 * l, 2); R(c, `rgba(255,240,190,${a})`, sx - 1, sy - l, 2, 2 * l);
      }
    }
    text(c, s, cx, cy - 3.5 * z, z, F.value, { align: 'c', shadow: 'rgba(60,30,0,0.8)' });
    text(c, o.unit ?? 'HOURS PLAYED', cx, across ? H - 46 : cy + 4.5 * z + 16, 3, F.value, { align: 'c' });
    edge(S);
  },

  // case reel: o.target (index), o.sprite ('karambit'), o.name ('RARE KNIFE'), o.offset. Rolls, brakes, locks in at tw.
  // o.years: [start, target] shows numbers instead of items (card i = start + i, locks in on target).
  reel(S, tl) {
    const { c, W, H, o: o0, tw, F } = S, across = W > H;
    const o = o0.years ? { title: 'YEAR', ...o0, target: o0.years[1] - o0.years[0], name: o0.name ?? String(o0.years[1]) } : o0;
    base(S, o.title ?? 'OPEN CASE');
    const y0 = S.kh + (across ? 18 : 70), hS = across ? 140 : 160, cw = across ? 84 : 76, step = cw + 6;
    R(c, UI.dark, 0, y0, W, hS);
    const Z = o.target ?? 26, p0 = 2, vs = o.offset ?? 0.22;
    const sel = i => i === Z ? 'gold' : (h => h < 0.55 ? 'blue' : h < 0.8 ? 'purple' : h < 0.93 ? 'pink' : 'red')(hash(i * 3.7 + 11));
    const spr = i => i === Z ? (o.sprite ?? 'karambit') : ['ak', 'awp', 'pistol', 'smg'][Math.floor(hash(i * 5.1 + 2) * 4)];
    const u = tw > 0 ? clamp(tl / tw) : 1, done = tl >= tw, pk = after(tl, tw, 4);
    const p = p0 + (Z + vs - p0) * (1 - Math.pow(1 - u, 3));
    const v = done || tw <= 0 ? 0 : 3 * Math.pow(1 - u, 2) * (Z + vs - p0) / tw * step;   // pixels per second
    const card = (i, cx, big = false) => {
      const x = Math.round(cx - cw / 2), f = RARITY[sel(i)], ky = y0 + 8, kh = hS - 16;
      R(c, '#222c48', x, ky, cw, kh);
      const gr = c.createLinearGradient(0, ky, 0, ky + kh); gr.addColorStop(0, ah(f, 0.05)); gr.addColorStop(1, ah(f, 0.6));
      c.fillStyle = gr; c.fillRect(x, ky, cw, kh);
      R(c, f, x, ky + kh - 9, cw, 9); R(c, 'rgba(255,255,255,0.35)', x, ky + kh - 9, cw, 2);
      if (o.years) {
        const s = String(o.years[0] + i);
        let z = 4; while (z > 1 && width(s, z) > cw - 8) z--;
        text(c, s, cx, Math.round(ky + (kh - 12 - 7 * z) / 2), z, i === Z ? F.value : UI.text, { align: 'c' });
        return;
      }
      const [sw, sh] = spriteSize(spr(i)), z = (big ? 1 : 0) + Math.max(1, Math.floor(Math.min((cw - 14) / sw, (kh - 30) / sh)));
      drawSprite(c, spr(i), Math.round(cx - sw * z / 2), Math.round(ky + (kh - 12 - sh * z) / 2), z, f);
    };
    // ghost images at high speed (motion blur in pixels), then the sharp image
    const n = Math.min(3, Math.floor(v / 700));
    for (let gI = n; gI >= 0; gI--) {
      c.globalAlpha = gI ? 0.25 : 1;
      const off = gI * v / 30 / (n + 1);
      const i0 = Math.max(0, Math.floor(p - W / 2 / step) - 2), i1 = Math.ceil(p + W / 2 / step) + 2;
      for (let i = i0; i <= i1; i++) card(i, W / 2 + (i - p) * step + off);
    }
    c.globalAlpha = 1;
    if (done) {   // darken all others, the winning card with a gold edge
      R(c, `rgba(6,8,16,${0.55 * ease(win(tl, tw, tw + 0.3))})`, 0, y0, W, hS);
      const cx = W / 2 + (Z - p) * step;
      R(c, ah(F.value, 0.25 + 0.35 * pk), cx - cw / 2 - 6, y0 + 2, cw + 12, hS - 4);
      card(Z, cx, true);
      RL(c, F.value, cx - cw / 2 - 2, y0 + 6, cw + 4, hS - 12, 3);
    }
    for (const [x0, x1] of [[0, 70], [W, W - 70]]) {   // fade out the edges
      const gr = c.createLinearGradient(x0, 0, x1, 0); gr.addColorStop(0, UI.dark); gr.addColorStop(1, ah(UI.dark, 0));
      c.fillStyle = gr; c.fillRect(Math.min(x0, x1), y0, 70, hS);
    }
    // marker in the middle
    const mx = Math.round(W / 2) - 2;
    R(c, ah(F.value, 0.2 + 0.3 * pk), mx - 6, y0 - 4, 16, hS + 8);
    R(c, F.value, mx, y0 - 4, 4, hS + 8);
    for (let k = 0; k < 5; k++) {
      const w = 20 - 4 * k;
      R(c, F.value, mx + 2 - w / 2, y0 - 14 + 2 * k, w, 2); R(c, F.value, mx + 2 - w / 2, y0 + hS + 12 - 2 * k, w, 2);
    }
    const ty = y0 + hS + (across ? 20 : 30);
    if (!done) text(c, 'OPENING' + '.'.repeat(Math.floor(tl * 4) % 4), W / 2 - width('OPENING...', 3) / 2, ty, 3, UI.gray);
    else text(c, o.name ?? 'RARE KNIFE', W / 2, ty - Math.round(pk * 4), 3 + Math.round(pk), F.value, { align: 'c' });
    edge(S);
  },

  // items: o.lines [[name, value, color]], o.marked (index, otherwise the last). The lines run in, the marked one at tw.
  items(S, tl) {
    const { c, W, H, o, tw, F } = S, across = W > H, z = across ? 3 : 2;
    base(S, o.title ?? 'INVENTORY');
    const Z = o.lines ?? [['CASE KEY', '$2'], ['STICKER', '$1'], ['GLOVES', '$340'], ['RARE KNIFE', '$1,200', 'value']];
    const n = Z.length, m = o.marked ?? n - 1, rh = Math.min(across ? 46 : 56, Math.floor((H - S.kh - 24) / n));
    const start = Math.min(0.3, tw * 0.8 / Math.max(1, m));
    for (let i = 0; i < n; i++) {
      const [name, value, fk] = [].concat(Z[i]);
      const ti = tw + (i - m) * start, k = easeOut(win(tl, ti - 0.2, ti));
      if (k <= 0) continue;
      const y = S.kh + 12 + i * rh, x = Math.round((1 - k) * W * 0.7), hh = rh - 6;
      const color = fk ? (F[fk] ?? fk) : UI.text, mark = i === m && tl >= tw, pk = mark ? after(tl, tw, 4) : 0;
      c.globalAlpha = k;
      R(c, UI.bg2, x + 10, y, W - 20, hh);
      if (mark) { R(c, ah(color, 0.18 + 0.35 * pk), x + 10, y, W - 20, hh); RL(c, color, x + 10, y, W - 20, hh, 2); }
      R(c, fk ? color : UI.blue, x + 18, y + hh / 2 - 8, 16, 16); R(c, 'rgba(255,255,255,0.3)', x + 18, y + hh / 2 - 8, 16, 4);
      text(c, name, x + 44, y + (hh - 7 * z) / 2, z, UI.text);
      if (value) text(c, value, x + W - 20, y + (hh - 7 * z) / 2, z, color, { align: 'r' });
    }
    c.globalAlpha = 1;
    edge(S);
  },

  // progress bar: o.text, o.end ('COMPLETE'), o.size (GB). Fills until tw, then turns green.
  progress(S, tl) {
    const { c, W, H, o, tw, F } = S, across = W > H;
    base(S, o.title ?? 'DOWNLOAD');
    const done = tl >= tw, u = tw > 0 ? clamp(tl / tw) : 1, pk = after(tl, tw, 4);
    const x0 = 26, x1 = W - 26, bh = across ? 36 : 30, y = Math.round(H * (across ? 0.52 : 0.46));
    const color = done ? F.win : UI.blue;
    if (done) text(c, o.end ?? 'COMPLETE', x0, y - 50 - Math.round(3 * pk), 3 + Math.round(pk), F.win);
    else text(c, (o.text ?? 'INSTALLING') + '.'.repeat(Math.floor(tl * 4) % 4), x0, y - 50, 3, UI.text);
    text(c, Math.floor(u * 100) + '%', x1, y - (across ? 50 : 84), across ? 4 : 3, done ? F.win : UI.text, { align: 'r' });
    RL(c, UI.line, x0 - 5, y - 5, x1 - x0 + 10, bh + 10, 3);
    R(c, UI.dark, x0, y, x1 - x0, bh);
    const seg = 14, gp = 3, nS = Math.floor((x1 - x0 + gp) / (seg + gp)), full = u * nS;
    for (let i = 0; i < nS; i++) {
      const k = clamp(full - i); if (k <= 0) break;
      R(c, color, x0 + i * (seg + gp), y + 4, seg * k, bh - 8); R(c, 'rgba(255,255,255,0.28)', x0 + i * (seg + gp), y + 4, seg * k, 4);
    }
    if (!done && full > 0) R(c, 'rgba(255,255,255,0.35)', x0 + (tl * 300) % (full * (seg + gp)), y + 4, 8, bh - 8);   // running light
    if (done) R(c, `rgba(255,255,255,${0.7 * after(tl, tw, 10)})`, x0, y, x1 - x0, bh);
    const gb = o.size ?? 4.2;
    text(c, done ? (o.under ?? 'READY') : (o.line ?? `${(u * gb).toFixed(1)} / ${gb} GB`), x0, y + bh + 20, 2, UI.gray);   // o.line instead of GB
    edge(S);
  },

  // notice: o.type ('loss' | 'win' | 'value' | 'ui'), o.head, o.text, o.under, o.button. Pops up at tw.
  notice(S, tl) {
    const { c, W, H, o, tw, F } = S, across = W > H;
    base(S, o.title ?? 'MESSAGES');
    for (let i = 0; i < 7; i++) {   // calm background: placeholder lines
      const y = S.kh + 14 + i * 38; if (y > H - 44) break;
      R(c, UI.bg2, 12, y, W - 24, 30); R(c, UI.line, 20, y + 9, 12, 12);
      R(c, UI.line, 42, y + 9, 50 + hash(i * 2.3) * W * 0.4, 5); R(c, '#252f4a', 42, y + 18, 30 + hash(i * 4.1) * W * 0.25, 4);
    }
    if (tl >= tw) {
      const k = win(tl, tw, tw + 0.22), s = back(k), pk = after(tl, tw, 4), color = F[o.type ?? 'loss'] ?? o.type;
      R(c, `rgba(4,6,14,${0.6 * ease(k)})`, 0, 0, W, H);
      const cw = (across ? W * 0.8 : W * 0.88) * s, ch = (across ? H * 0.6 : H * 0.34) * s;
      const x = W / 2 - cw / 2, y = H / 2 - ch / 2 + (across ? 12 : 0);
      R(c, ah(color, 0.2 + 0.35 * pk), x - 8, y - 8, cw + 16, ch + 16);
      R(c, '#10162a', x, y, cw, ch); RL(c, color, x, y, cw, ch, 4);
      if (s > 0.85) {
        const t = o.text ?? 'TRADE BLOCKED', zt = matching(t, across ? 3 : 2, cw - 30);
        R(c, color, x + 14, y + 12, 26, 26); text(c, '!', x + 27, y + 18, 2, '#10162a', { align: 'c', shadow: false });
        text(c, o.head ?? 'ALERT', x + 50, y + 15, 3, color);
        text(c, t, W / 2, y + ch * 0.45, zt, UI.text, { align: 'c' });
        text(c, o.under ?? 'ACCOUNT ON HOLD', W / 2, y + ch * 0.45 + 7 * zt + 10, 2, UI.gray, { align: 'c' });
        const kb = width(o.button ?? 'OK', 2) + 30;
        R(c, color, W / 2 - kb / 2, y + ch - 36, kb, 24);
        text(c, o.button ?? 'OK', W / 2, y + ch - 31, 2, '#10162a', { align: 'c', shadow: false });
      }
    }
    edge(S);
  },

  // search: o.text (gets typed, done at tw), o.hits [[name, value, color]] run in afterwards.
  search(S, tl) {
    const { c, W, H, o, tw, F } = S, across = W > H, z = across ? 3 : 2;
    base(S, o.title ?? 'SEARCH');
    const fy = S.kh + 14, fh = across ? 42 : 36;
    R(c, UI.dark, 14, fy, W - 28, fh); RL(c, tl < tw ? F.ui : UI.line, 14, fy, W - 28, fh, 2);
    const lx = 24, ly = fy + fh / 2 - 8;   // magnifier
    RL(c, UI.gray, lx, ly, 12, 12, 2); R(c, UI.gray, lx + 11, ly + 11, 3, 3); R(c, UI.gray, lx + 13, ly + 13, 3, 3);
    const s = String(o.text ?? 'RAREST KNIFE').toUpperCase(), t0 = tw * 0.12;
    const n = tl >= tw ? s.length : Math.floor(s.length * clamp((tl - t0) / Math.max(0.01, tw - t0)));
    const tx = 50, ty = fy + (fh - 7 * z) / 2;
    const w = n ? text(c, s.slice(0, n), tx, ty, z, UI.text) : 0;
    if (tl < tw || Math.floor(tl * 3) % 2 === 0) R(c, F.ui, tx + w + (n ? z * 2 : 0), ty - 2, z, 7 * z + 4);
    const T = o.hits ?? [['BLUE KNIFE', '$1.2M', 'value'], ['RED KNIFE', '$4,000'], ['OLD KNIFE', '$350']];
    const ry = fy + fh + 14;
    if (tl < tw) {
      for (let i = 0; i < 3; i++) R(c, '#1a2238', 14, ry + 26 + i * 40, W - 28, 32);
    } else {
      text(c, `${T.length} RESULTS`, 16, ry, 2, UI.gray);
      const rh = across ? 40 : 46;
      T.forEach(([name, value, fk], i) => {
        const ti = tw + 0.08 + i * 0.12, k = easeOut(win(tl, ti - 0.15, ti)); if (k <= 0) return;
        const y = ry + 24 + i * rh, x = Math.round((1 - k) * W * 0.5), color = fk ? (F[fk] ?? fk) : UI.text;
        c.globalAlpha = k;
        R(c, UI.bg2, x + 14, y, W - 28, rh - 8);
        if (i === 0) {   // best hit
          R(c, ah(color, 0.15 + 0.3 * after(tl, ti, 4)), x + 14, y, W - 28, rh - 8); RL(c, color, x + 14, y, W - 28, rh - 8, 2);
        }
        text(c, name, x + 24, y + (rh - 8 - 7 * 2) / 2, 2, UI.text);
        text(c, value, x + W - 24, y + (rh - 8 - 7 * 2) / 2, 2, color, { align: 'r' });
        c.globalAlpha = 1;
      });
    }
    edge(S);
  },

  // chart: o.values, o.prefix ('$'), o.end (text at the end, otherwise percent), o.direction ('win' | 'loss').
  chart(S, tl) {
    const { c, W, H, o, tw, F } = S, across = W > H;
    base(S, o.title ?? 'PRICE');
    const w = o.values ?? [3, 4, 3.5, 5, 4.4, 7, 6.2, 11, 17, 30];
    const x0 = 26, x1 = W - 30, y0 = S.kh + (across ? 46 : 80), y1 = H - (across ? 26 : 120);
    for (let i = 0; i <= 4; i++) for (let x = x0; x < x1; x += 10) R(c, UI.line, x, y0 + (y1 - y0) * i / 4, 5, 2);
    const mn = Math.min(...w), mx = Math.max(...w);
    const P = i => [x0 + (x1 - x0) * i / (w.length - 1), y1 - (y1 - y0) * (w[i] - mn) / (mx - mn || 1)];
    const rises = w.at(-1) >= w[0], color = F[o.direction ?? (rises ? 'win' : 'loss')];
    const u = tw > 0 ? clamp(tl / tw) : 1, pos = u * (w.length - 1), done = tl >= tw, pk = after(tl, tw, 4);
    const at = q => {
      const i = Math.min(w.length - 2, Math.floor(q)), f = q - i, a = P(i), b = P(i + 1);
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, w[i] + (w[i + 1] - w[i]) * f];
    };
    const e = at(pos);
    c.beginPath(); c.moveTo(x0, y1);   // area under the curve
    for (let i = 0; i <= Math.floor(pos); i++) c.lineTo(...P(i));
    c.lineTo(e[0], e[1]); c.lineTo(e[0], y1); c.closePath(); c.fillStyle = ah(color, 0.16); c.fill();
    for (let i = 0; i < Math.ceil(pos); i++) {   // line made of pixel blocks
      const a = P(i), b = i + 1 <= pos ? P(i + 1) : e, n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 2);
      for (let k = 0; k <= n; k++) R(c, color, a[0] + (b[0] - a[0]) * k / n - 2, a[1] + (b[1] - a[1]) * k / n - 2, 5, 5);
    }
    R(c, '#ffffff', e[0] - 5, e[1] - 5, 10, 10); RL(c, color, e[0] - 7, e[1] - 7, 14, 14, 2);
    const pre = o.prefix ?? '$';
    text(c, pre + fmt(e[2]), e[0] - 12, Math.max(S.kh + 8, e[1] - 26), 2, UI.text, { align: 'r' });
    if (done) {
      const pz = Math.round((w.at(-1) / w[0] - 1) * 100), s = o.end ?? (pz >= 0 ? '+' : '') + fmt(pz) + '%';
      const z = matching(s, (across ? 5 : 4) + Math.round(2 * pk), W * 0.6);
      R(c, ah(color, 0.15 + 0.3 * pk), x0, y0 - 4, width(s, z) + 20, 7 * z + 16);   // sign at the top left of the area
      text(c, s, x0 + 10, y0 + 4, z, color);
    }
    edge(S);
  },

  // chat: o.name, o.lines (earlier messages), o.incoming (arrives at tw), o.type (color of the new one), o.clock.
  message(S, tl) {
    const { c, W, H, o, tw, F } = S, across = W > H, z0 = across ? 3 : 2;
    R(c, '#0f1526', 0, 0, W, H);
    for (let y = 0; y < H; y += 4) R(c, 'rgba(255,255,255,0.02)', 0, y, W, 2);
    text(c, o.clock ?? '2:14', 12, 8, 2, UI.text); RL(c, UI.text, W - 34, 8, 22, 12, 2); R(c, F.win, W - 31, 11, 12, 6);
    const ky = 28, kh = 54;
    R(c, UI.head, 0, ky, W, kh); R(c, UI.line, 0, ky + kh, W, 2);
    R(c, UI.blue, 12, ky + 10, 34, 34); R(c, '#bcd0ff', 23, ky + 15, 12, 12); R(c, '#bcd0ff', 17, ky + 30, 24, 10);
    text(c, o.name ?? 'UNKNOWN', 56, ky + 11, matching(o.name ?? 'UNKNOWN', 3, W - 70), UI.text);
    R(c, F.win, 56, ky + 37, 6, 6); text(c, 'ONLINE', 66, ky + 35, 1, F.win, { shadow: false });
    const maxW = W * 0.74;
    const bubble = (s, right, y, sc = 1, rim = null, z = z0) => {
      const zl = wrap(s, z, maxW - 24), bw = Math.max(...zl.map(l => width(l, z))) + 24, bh = zl.length * (7 * z + 6) + 16;
      const w = bw * sc, h = bh * sc, x = right ? W - 12 - w : 12;
      if (rim) R(c, ah(rim, 0.25), x - 6, y - 6, w + 12, h + 12);
      R(c, right ? '#2c56c4' : '#27314f', x, y, w, h);
      if (rim) RL(c, rim, x, y, w, h, 3);
      if (sc > 0.85) zl.forEach((l, i) => text(c, l, x + 12, y + 10 + i * (7 * z + 6), z, UI.text));
      return bh;
    };
    let y = ky + kh + 16;
    (o.lines ?? ['HEY', 'IS IT STILL FOR SALE?']).forEach((s, i) => { y += bubble(s, i % 2 === 1, y) + 10; });
    if (tl < tw) {
      if (tl > tw - 0.9) {   // typing ...
        R(c, '#27314f', 12, y, 64, 30);
        for (let i = 0; i < 3; i++) R(c, UI.gray, 24 + i * 15, y + 12 - (Math.floor(tl * 6) % 3 === i ? 3 : 0), 8, 8);
      }
    } else {
      const k = win(tl, tw, tw + 0.2), color = F[o.type ?? 'value'] ?? o.type;
      bubble(o.incoming ?? 'I OFFER $1,200,000', false, y, back(k), color, z0 + 1);   // the new message one step bigger
      if (k >= 1) {   // NEW marker in the header
        R(c, F.loss, W - 60, ky + 18, 44, 18); text(c, 'NEW', W - 38, ky + 21, 2, '#ffffff', { align: 'c', shadow: false });
      }
    }
    edge(S);
  },

  // call: lock screen (dimmed, o.clock), at tw it lights up: o.name, rings pulse, buttons.
  call(S, tl) {
    const { c, W, H, o, tw, F } = S, across = W > H;
    const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0c1224'); gr.addColorStop(1, '#1c2b60');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 4) R(c, 'rgba(255,255,255,0.02)', 0, y, W, 2);
    if (tl < tw) {
      text(c, o.clock ?? '3:07', W / 2, H * 0.2, across ? 8 : 7, UI.text, { align: 'c' });
      text(c, o.tag ?? 'MONDAY', W / 2, H * 0.2 + 66, 2, UI.gray, { align: 'c' });
      R(c, 'rgba(0,0,0,0.5)', 0, 0, W, H);
      edge(S); return;
    }
    const d = tl - tw, mx = W / 2, my = across ? H * 0.5 : H * 0.42;
    text(c, 'INCOMING CALL', mx, H * 0.1, 2, UI.gray, { align: 'c' });
    const nm = o.name ?? 'UNKNOWN';
    text(c, nm, mx, H * 0.1 + 24, matching(nm, across ? 4 : 3, W - 30), UI.text, { align: 'c' });
    for (let r = 0; r < 3; r++) {   // Ringe
      const ph = (d * 1.1 + r / 3) % 1, s = 96 + ph * 110;
      RL(c, ah(F.win, (1 - ph) * 0.7), mx - s / 2, my - s / 2, s, s, 3);
    }
    R(c, UI.blue, mx - 48, my - 48, 96, 96); R(c, '#bcd0ff', mx - 18, my - 30, 36, 36); R(c, '#bcd0ff', mx - 34, my + 12, 68, 30);
    const by = across ? H - 56 : H * 0.8, hop = Math.round(Math.abs(Math.sin(d * 7)) * 6);
    R(c, F.loss, mx - 100, by, 80, 40); text(c, 'NO', mx - 60, by + 13, 2, '#ffffff', { align: 'c', shadow: false });
    R(c, '#27a653', mx + 20, by - hop, 80, 40); text(c, 'YES', mx + 60, by + 13 - hop, 2, '#ffffff', { align: 'c', shadow: false });
    R(c, `rgba(255,255,255,${0.55 * after(tl, tw, 9)})`, 0, 0, W, H);
    edge(S);
  },

  // offers roll in: o.values (the last one arrives at tw, big and gold), o.prefix ('$'), o.question ('ACCEPT?').
  offers(S, tl) {
    const { c, W, H, o, tw, F } = S, across = W > H;
    area(S);
    const w = o.values ?? [1200, 8500, 40000, 1200000], n = w.length, pre = o.prefix ?? '$';
    const kh = W > H ? 36 : 40, start = Math.min(0.4, tw * 0.85 / Math.max(1, n - 1)), ti = i => tw - (n - 1 - i) * start;
    const hk = across ? 40 : 52, hg = across ? 160 : 200, gap = 8;
    for (let i = 0; i < n; i++) {
      const ki = easeOut(win(tl, ti(i) - 0.22, ti(i))); if (ki <= 0) continue;
      const big = i === n - 1, h = big ? hg : hk;
      let y = kh + 10;
      for (let j = i + 1; j < n; j++) y += easeOut(win(tl, ti(j) - 0.22, ti(j))) * ((j === n - 1 ? hg : hk) + gap);
      y -= (1 - ki) * (h + gap);
      const s = pre + fmt(w[i]);
      if (!big) {
        R(c, UI.bg2, 10, y, W - 20, h); R(c, RARITY[['blue', 'purple', 'pink'][i % 3]], 18, y + h / 2 - 8, 16, 16);
        text(c, 'OFFER', 42, y + h / 2 - 7, 2, UI.gray);
        text(c, s, W - 20, y + h / 2 - 10, matching(s, 3, W * 0.5), UI.text, { align: 'r' });
        continue;
      }
      const pk = after(tl, tw, 4);
      R(c, ah(F.value, 0.2 + 0.4 * pk), 4, y - 6, W - 8, h + 12);
      R(c, '#12182b', 10, y, W - 20, h); RL(c, F.value, 10, y, W - 20, h, 4);
      text(c, 'OFFER', W / 2, y + 16, 3, F.value, { align: 'c' });
      const z = matching(s, across ? 5 : 4, W - 50);
      text(c, s, W / 2, y + h * 0.28 + 6, z, '#ffffff', { align: 'c' });
      text(c, o.question ?? 'ACCEPT?', W / 2, y + h * 0.28 + 7 * z + 22, 2, UI.gray, { align: 'c' });
      const by = y + h - 40, bw = Math.min(90, (W - 60) / 2);
      R(c, '#27a653', W / 2 - bw - 8, by, bw, 26);
      text(c, 'YES', W / 2 - bw / 2 - 8, by + 6, 2, '#eafff0', { align: 'c', shadow: false });
      R(c, '#c8323e', W / 2 + 8, by, bw, 26); text(c, 'NO', W / 2 + bw / 2 + 8, by + 6, 2, '#ffeaea', { align: 'c', shadow: false });
    }
    head(S, o.title ?? 'OFFERS', { tag: tl >= tw ? 'NEW' : null });
    edge(S);
  },
};

// ---------- The "DECIDE" app: pick, toggle, block, typing ----------
// Green = chosen, pink = camera/gaze. Times in local seconds; by default they hang on tw (the word).
export const PINK = '#ff4fb0';
const GREEN = '#27a653';
const HOT = [[0, '#160a3c'], [0.3, '#4a1a8a'], [0.5, '#b4279a'], [0.66, PINK], [0.82, '#ff8a2a'], [1, '#ffe56a']];
const hotColor = h => {   // thermal palette, in steps (contour bands as with a thermal camera)
  h = Math.round(clamp(h) * 9) / 9;
  let i = 1; while (i < HOT.length - 1 && HOT[i][0] < h) i++;
  const [a0, f0] = HOT[i - 1], [a1, f1] = HOT[i];
  return '#' + new THREE.Color(f0).lerp(new THREE.Color(f1), clamp((h - a0) / (a1 - a0))).getHexString();
};

// times of the kind pick: tPop (buttons pop), tPick (winner green), finger press, thermal image and crosshair (end before the press)
function pickTimes(o, tw) {
  const finger = o.finger ?? null, tPick = o.tPick ?? finger ?? tw;
  const tPop = o.tPop ?? Math.max(0, tPick - 1);
  const gazeEnd = finger != null ? Math.min(tPick, finger - 0.4) : tPick;
  const w = o.warmth ? { ...(o.warmth === true ? {} : o.warmth) } : null;
  if (w) { w.to ??= gazeEnd; w.start ??= Math.min(tPop + 0.4, w.to - 0.2); }
  const f = o.crosshair ? { ...(o.crosshair === true ? {} : o.crosshair) } : null;
  if (f) { f.to ??= gazeEnd; f.start ??= Math.min(tPop + 0.3, f.to - 0.2); f.oscillate ??= 3; }
  return { tPop, tPick, finger, w, f };
}
// layout of the buttons (portrait format: each ≥ 35 % of the height)
function pickPlacement(S) {
  const { W, H, o } = S;
  let y = 50;
  const bar = o.warmth ? y : null; if (o.warmth) y += 22;
  let question = null;
  if (o.question) { question = { y, z: matching(o.question, 3, W - 24) }; y += 7 * question.z + 14; }
  const gap = 12, bh = Math.floor((H - y - 16 - gap) / 2);
  return { bar, question, k: [{ x: 12, y, w: W - 24, h: bh }, { x: 12, y: y + bh + gap, w: W - 24, h: bh }] };
}
// label with wrapping: the biggest cell (6..3) with which all lines fit
function caption(s, w, h) {
  for (let z = 6; z >= 2; z--) {
    const zl = wrap(s, z, w);
    if (zl.length <= 3 && zl.every(l => width(l, z) <= w) && zl.length * (7 * z + 8) - 8 <= h) return z;
  }
  return 2;
}
// pixel hand with an index finger (cell cz), fingertip at the top at (tx, ty), the arm runs out of the frame at the bottom
export function pixelFinger(c, tx, ty, cz, o = {}) {
  const ox = Math.round(tx - 2 * cz), oy = Math.round(ty), H = c.canvas.height;
  const Q = (f, x, y, w, h) => R(c, f, ox + x * cz, oy + y * cz, w * cz, h * cz);
  const skin = o.skin ?? '#e8b48a', shadow = '#bf8460', bright = '#f7d4b0', rim = '#1d100a', sleeve = o.sleeve ?? '#2c4fa0';
  const bottom = Math.max(30, (H - oy) / cz + 2);
  // outline: all parts one cell bigger, rounded fingertip
  Q(rim, -1, 0, 6, 12); Q(rim, 0, -1, 4, 1);
  Q(rim, -5, 9, 14, 11); Q(rim, -7, 11, 4, 7); Q(rim, -3, 19, 10, 5); Q(rim, -4, 22, 12, bottom);
  // sleeve with a cuff
  Q(sleeve, -3, 23, 10, bottom); Q('rgba(255,255,255,0.22)', -3, 23, 10, 1); Q('rgba(0,0,0,0.25)', 5, 24, 2, bottom);
  // wrist, fist, thumb, finger
  Q(skin, -2, 19, 8, 4); Q(shadow, 4, 19, 2, 4);
  Q(skin, -4, 10, 12, 9); Q(shadow, -4, 17, 12, 2); Q(bright, -4, 10, 4, 1);
  Q(skin, -6, 12, 3, 5); Q(bright, -6, 12, 3, 1); Q(shadow, -6, 16, 3, 1);
  Q(skin, 0, 0, 4, 12); Q(bright, 0, 1, 1, 10); Q(shadow, 3, 1, 1, 11);
  Q('#f8cfc4', 1, 1, 2, 3); Q('#ffffff', 1, 1, 1, 1);                 // nail
  Q(shadow, 1, 6, 2, 1);                                            // finger joint
  for (const y of [12.5, 15]) R(c, rim, ox + 4 * cz, oy + y * cz, 4 * cz, Math.max(2, cz / 3));   // folded fingers
  R(c, rim, ox + 4 * cz, oy + 10 * cz, Math.max(2, cz / 3), 3 * cz);
}
// pixel crosshair (gaze point)
function crosshair(c, x, y, s, color, a = 1) {
  c.globalAlpha = a;
  for (const [f, o] of [['rgba(0,0,0,0.6)', 2], [color, 0]]) {
    const X = x + o, Y = y + o;
    R(c, f, X - s, Y - 2, s - 8, 4); R(c, f, X + 8, Y - 2, s - 8, 4); R(c, f, X - 2, Y - s, 4, s - 8); R(c, f, X - 2, Y + 8, 4, s - 8);
    R(c, f, X - 3, Y - 3, 6, 6);
    const e = s + 6, l = 12;
    for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {   // corner brackets, the legs point inwards
      const ex = X + sx * e, ey = Y + sy * e;
      R(c, f, sx < 0 ? ex : ex - l, sy < 0 ? ey : ey - 4, l, 4);
      R(c, f, sx < 0 ? ex : ex - 4, sy < 0 ? ey : ey - l, 4, l);
    }
  }
  c.globalAlpha = 1;
}

const ADDED = {
  // DECIDE app: two big buttons on top of each other. o.a, o.b, o.question, o.winner ('a' | 'b'), o.tPop, o.tPick.
  // Extras: o.warmth { start, to } (thermal image + time bar GAZE), o.crosshair { start, to, oscillate }, o.finger (time of the press),
  // o.sleeve (color at the pixel finger). Camera dot and o.gray see phone.js or surface().
  pick(S, tl) {
    const { c, W, H, o, F } = S, Z = S.times, L = S.placement ??= pickPlacement(S);
    base(S, o.title ?? 'DECIDE');
    const winner = o.winner === 'b' ? 1 : 0, labels = [o.a ?? 'OATMEAL', o.b ?? 'EGGS'];
    const zT = Math.min(...labels.map((s, i) => caption(s, L.k[i].w - 28, L.k[i].h - 28)));
    const chosen = tl >= Z.tPick, pk = after(tl, Z.tPick, 6);
    const pressure = Z.finger != null ? win(tl, Z.finger, Z.finger + 0.05) * (1 - win(tl, Z.finger + 0.1, Z.finger + 0.2)) : 0;
    if (L.question) text(c, o.question, W / 2, L.question.y, L.question.z, UI.text, { align: 'c' });
    const button = (i, onlyText = false) => {
      const b = L.k[i], tp = Z.tPop + i * 0.15, kp = win(tl, tp, tp + 0.22);
      if (kp <= 0) return;
      const actual = i === winner, green = actual && chosen, gray = !actual && chosen;
      const s = back(kp) * (green ? 1 + 0.06 * pk : 1) * (actual ? 1 - 0.05 * pressure : 1);
      const w = b.w * s, h = b.h * s, x = b.x + (b.w - w) / 2, y = b.y + (b.h - h) / 2;
      if (!onlyText) {
        if (green) R(c, ah(F.win, 0.22 + 0.4 * pk), x - 8, y - 8, w + 16, h + 16);
        R(c, 'rgba(0,0,0,0.4)', x + 4, y + 6, w, h);
        R(c, green ? GREEN : gray ? '#232733' : UI.bg2, x, y, w, h);
        R(c, 'rgba(255,255,255,0.07)', x, y, w, 8); R(c, 'rgba(0,0,0,0.28)', x, y + h - 10, w, 10);
        if (actual && pressure > 0) R(c, `rgba(0,0,0,${0.35 * pressure})`, x, y, w, h);
        RL(c, green ? F.win : gray ? '#353b4b' : UI.line, x, y, w, h, green ? 4 : 3);
        R(c, gray ? '#2c3240' : green ? '#eafff0' : UI.blue, x + 10, y + 10, 14, 14);   // marker at the top left
        if (green) {   // check mark in a circle at the top right
          const hx = x + w - 34, hy = y + 10;
          R(c, '#eafff0', hx, hy, 24, 24);
          for (let k = 0; k < 4; k++) R(c, GREEN, hx + 4 + k * 2, hy + 10 + k * 2, 4, 4);
          for (let k = 0; k < 5; k++) R(c, GREEN, hx + 10 + k * 2.4, hy + 14 - k * 2.4, 4, 4);
        }
        if (green) R(c, `rgba(255,255,255,${0.6 * after(tl, Z.tPick, 12)})`, x, y, w, h);
      }
      if (s < 0.85) return;
      const zl = wrap(labels[i], zT, b.w - 28), lh = 7 * zT + 8, ty = y + h / 2 - (zl.length * lh - 8) / 2;
      zl.forEach((l, j) => text(c, l, x + w / 2, ty + j * lh, zT, green ? '#ffffff' : gray ? '#6c7490' : UI.text, { align: 'c' }));
    };
    button(0); button(1);
    // thermal image: a patch grows over the winner, a weaker one wanders over the other
    if (Z.w && tl > Z.w.start - 0.25) {
      const a0 = win(tl, Z.w.start - 0.25, Z.w.start) * (1 - 0.8 * win(tl, Z.tPick, Z.tPick + 0.25)), kw = ease(win(tl, Z.w.start, Z.w.to));
      const ks = L.k[winner], kv = L.k[1 - winner], y0 = L.k[0].y - 6, y1 = L.k[1].y + L.k[1].h + 6, cz = 8;
      const sx = ks.x + ks.w * (0.5 + 0.08 * Math.sin(tl * 2.1)), sy = ks.y + ks.h * (0.5 + 0.06 * Math.sin(tl * 2.9));
      const vx = kv.x + kv.w * (0.5 + 0.25 * Math.sin(tl * 1.7)), vy = kv.y + kv.h * (0.5 + 0.15 * Math.cos(tl * 2.3));
      const rs = 40 + 95 * kw, as = 0.35 + 0.7 * kw, av = 0.45 * (1 - 0.6 * kw);
      for (let y = y0; y < y1; y += cz) for (let x = 0; x < W; x += cz) {
        const g1 = Math.exp(-((x - sx) ** 2 + (y - sy) ** 2) / (rs * rs)), g2 = Math.exp(-((x - vx) ** 2 + (y - vy) ** 2) / 2500);
        const h = 0.12 + 0.08 * hash(Math.floor(x / cz) * 7.1 + Math.floor(y / cz) * 3.3 + Math.floor(tl * 6)) + as * g1 + av * g2;
        c.globalAlpha = a0 * (0.3 + 0.5 * clamp(h)); R(c, hotColor(h), x, y, cz, cz);
      }
      c.globalAlpha = 1;
      button(0, true); button(1, true);   // the text stays readable
      // time bar GAZE under the header bar
      const by = L.bar, bx = 74, bw = W - bx - 12, u = win(tl, Z.w.start, Z.w.to);
      text(c, 'GAZE', 12, by, 2, PINK);
      R(c, UI.dark, bx, by - 1, bw, 16); RL(c, UI.line, bx - 2, by - 3, bw + 4, 20, 2);
      const nS = Math.floor(bw / 10);
      for (let i = 0; i < nS * u; i++) R(c, i < nS * u - 1 ? PINK : '#ffd0ea', bx + i * 10 + 1, by + 1, 8, 12);
    } else if (Z.w) {
      text(c, 'GAZE', 12, L.bar, 2, UI.gray); R(c, UI.dark, 74, L.bar - 1, W - 86, 16);
    }
    // the crosshair swings between the buttons and finally stays on the winner
    if (Z.f && tl > Z.f.start - 0.15 && tl < Z.tPick + 0.3) {   // after the pick it fades out
      const n = Math.max(1, Math.round(Z.f.oscillate)), u = clamp((tl - Z.f.start) / Math.max(0.01, Z.f.to - Z.f.start)) * n;
      const stop = k => L.k[(n - k) % 2 === 0 ? winner : 1 - winner], center = b => [b.x + b.w / 2, b.y + b.h / 2];
      const k = Math.min(n - 1, Math.floor(u)), e = ease(clamp((u - k - 0.25) / 0.5));
      const [ax, ay] = center(stop(k)), [bx, by] = center(stop(Math.min(n, k + 1)));
      const done = tl >= Z.f.to, jitter = done ? 0 : 3;
      const x = ax + (bx - ax) * e + jitter * Math.sin(tl * 23), y = ay + (by - ay) * e + jitter * Math.cos(tl * 19);
      const pf = after(tl, Z.f.to, 6);
      if (done) RL(c, ah(PINK, 0.8 * pf), x - 40 - 30 * (1 - pf), y - 40 - 30 * (1 - pf), 80 + 60 * (1 - pf), 80 + 60 * (1 - pf), 3);
      const seen = win(tl, Z.f.start - 0.15, Z.f.start) * (1 - win(tl, Z.tPick, Z.tPick + 0.3));
      crosshair(c, Math.round(x), Math.round(y), done ? 26 - 4 * pf : 30, PINK, seen);
    }
    // the pixel finger comes from below, presses the winner (a dent), pulls back
    if (Z.finger != null) {
      const t = Z.finger, enter = easeOut(win(tl, t - 0.45, t)), leave = ease(win(tl, t + 0.35, t + 0.8));
      if (enter > 0 && leave < 1) {
        const b = L.k[winner], zx = b.x + b.w * 0.58, zy = b.y + b.h * 0.42, cz = 10;
        const y = H + 10 + (zy - H - 10) * enter * (1 - leave) + 6 * pressure;
        if (tl >= t) for (let r = 0; r < 2; r++) {   // Klick-Ringe
          const ph = win(tl, t + r * 0.08, t + r * 0.08 + 0.35), s = 10 + 60 * ph;
          if (ph > 0 && ph < 1) RL(c, ah('#ffffff', 0.8 * (1 - ph)), zx - s, zy - s, 2 * s, 2 * s, 3);
        }
        pixelFinger(c, zx, y, cz, { sleeve: o.sleeve });
      }
    }
    edge(S);
  },

  // setting "AI DECIDES" with a toggle switch: OFF, on the word ON (edge green, flash). o.text, o.title.
  toggle(S, tl) {
    const { c, W, H, o, tw, F } = S;
    base(S, o.title ?? 'DECIDE');
    const lit = tl >= tw, k = ease(win(tl, tw, tw + 0.18)), pk = after(tl, tw, 5);
    const line = (y, s) => {   // calm secondary rows with a small switch off
      R(c, UI.bg2, 12, y, W - 24, 40); text(c, s, 22, y + 13, 2, UI.gray);
      R(c, '#2c3346', W - 62, y + 10, 40, 20); R(c, '#5a6380', W - 60, y + 12, 16, 16);
    };
    line(54, 'SOUND'); line(100, 'NIGHT MODE'); line(H - 58, 'UPDATES');
    const ch = 250, cy = 152, cx = 12, cw = W - 24;
    if (lit) R(c, ah(F.win, 0.15 + 0.4 * pk), cx - 8, cy - 8, cw + 16, ch + 16);
    R(c, '#10162a', cx, cy, cw, ch); R(c, 'rgba(255,255,255,0.05)', cx, cy, cw, 8);
    RL(c, lit ? F.win : UI.line, cx, cy, cw, ch, lit ? 4 : 3);
    const s = o.text ?? 'AI DECIDES';
    text(c, s, W / 2, cy + 24, matching(s, 3, cw - 24), UI.text, { align: 'c' });
    // toggle switch: the track turns green, the knob slides to the right
    const sw = 136, sh = 64, sx = W / 2 - sw / 2, sy = cy + 74;
    R(c, '#0a0e1a', sx - 4, sy - 4, sw + 8, sh + 8);
    R(c, '#3a4152', sx, sy, sw, sh); R(c, ah(GREEN, k), sx, sy, sw, sh); R(c, 'rgba(0,0,0,0.25)', sx, sy + sh - 8, sw, 8);
    const kx = sx + 6 + (sw - 64) * k;
    R(c, 'rgba(0,0,0,0.4)', kx + 3, sy + 9, 52, 52); R(c, '#e8ecf7', kx, sy + 6, 52, 52); R(c, '#ffffff', kx, sy + 6, 52, 6);
    R(c, '#aab3cc', kx, sy + 52, 52, 6); for (let i = 0; i < 3; i++) R(c, '#aab3cc', kx + 16 + i * 8, sy + 22, 4, 20);
    const lab = lit ? (o.lit ?? 'ON') : (o.off ?? 'OFF'), zl = 5 + Math.round(pk);
    text(c, lab, W / 2, cy + ch - 26 - 7 * zl - Math.round(4 * pk), zl, lit ? F.win : UI.gray, { align: 'c' });
    if (lit) RL(c, ah(F.win, 0.45 + 0.5 * pk), 0, 0, W, H, 6);
    R(c, `rgba(255,255,255,${0.6 * after(tl, tw, 10)})`, 0, 0, W, H);
    edge(S);
  },

  // lock screen: the year counts o.from -> o.to between o.start and o.end (default tw), small clock, a days counter DECIDE.
  block(S, tl) {
    const { c, W, H, o, tw, F } = S;
    const gr = c.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#0c1224'); gr.addColorStop(1, '#22306a');
    c.fillStyle = gr; c.fillRect(0, 0, W, H);
    for (let y = 0; y < H; y += 4) R(c, 'rgba(255,255,255,0.02)', 0, y, W, 2);
    text(c, o.clock ?? '7:00', 12, 8, 2, UI.text); RL(c, UI.text, W - 34, 8, 22, 12, 2); R(c, F.win, W - 31, 11, 12, 6);
    const from = o.from ?? 2041, to = o.to ?? 2044, end = o.end ?? tw, start = Math.min(o.start ?? Math.max(0, end - 1.2), end - 0.05);
    const n = Math.max(1, to - from), tk = j => start + (end - start) * j / n;
    let j = 0; while (j < n && tl >= tk(j + 1)) j++;
    const year = from + j, pk = j > 0 ? after(tl, tk(j), 7) : 0, u = clamp((tl - start) / (end - start));
    // the year big like a flip number, jumps on change
    const s = String(year), z = matching(s, 9, W - 30), jy = 96 - Math.round(6 * pk), jw = width(s, z);
    R(c, ah(F.ui, 0.1 + 0.35 * pk), W / 2 - jw / 2 - 14, jy - 12, jw + 28, 7 * z + 24);
    text(c, s, W / 2, jy, z, j === n && tl >= end ? '#ffffff' : UI.text, { align: 'c' });
    R(c, 'rgba(8,12,26,0.7)', W / 2 - jw / 2 - 14, jy + Math.round(3.5 * z) - 1, jw + 28, 3);   // flip seam
    text(c, o.tag ?? 'MONDAY', W / 2, jy + 7 * z + 22, 2, UI.gray, { align: 'c' });
    // notification of the app: days it has decided
    const ky = 250;
    R(c, 'rgba(30,39,65,0.92)', 12, ky, W - 24, 92); RL(c, UI.line, 12, ky, W - 24, 92, 2);
    R(c, GREEN, 22, ky + 12, 28, 28); for (let k = 0; k < 3; k++) R(c, '#eafff0', 28 + k * 3, ky + 24 + k * 3, 4, 4);
    for (let k = 0; k < 4; k++) R(c, '#eafff0', 37 + k * 3, ky + 30 - k * 3, 4, 4);
    text(c, 'DECIDE', 60, ky + 14, 2, UI.text); text(c, 'NOW', W - 24, ky + 14, 1, UI.gray, { align: 'r', shadow: false });
    text(c, fmt(Math.round(u * n * 365)), 22, ky + 50, 4, F.win);
    text(c, 'DAYS', W - 24, ky + 60, 2, UI.gray, { align: 'r' });
    for (let i = 0; i < 2; i++) {   // older notifications
      const y = ky + 104 + i * 44;
      R(c, 'rgba(30,39,65,0.6)', 12, y, W - 24, 36); R(c, '#2a3556', 22, y + 9, 18, 18);
      R(c, UI.line, 50, y + 10, 60 + 50 * hash(i + 4), 5); R(c, '#252f4a', 50, y + 21, 40 + 40 * hash(i + 9), 4);
    }
    text(c, 'SWIPE UP', W / 2, H - 34, 1, UI.gray, { align: 'c', shadow: false }); R(c, UI.gray, W / 2 - 30, H - 18, 60, 4);
    edge(S);
  },

  // text types itself letter by letter into a field (o.text, done at tw, start o.start), then o.line. o.color.
  typing(S, tl) {
    const { c, W, H, o, tw, F } = S;
    area(S);
    text(c, o.clock ?? '23:58', 12, 8, 2, UI.text);
    const s = String(o.text ?? 'DECIDE 2041').toUpperCase(), start = Math.min(o.start ?? tw * 0.15, tw - 0.05);
    const color = o.color ? (F[o.color] ?? o.color) : UI.text, pk = after(tl, tw, 5);
    const z = caption(s, W - 48, 3 * (7 * 7 + 8)), zl = wrap(s, z, W - 48), lh = 7 * z + 10;
    const fh = zl.length * lh + 30, fy = Math.round(H * 0.42 - fh / 2);
    R(c, UI.dark, 12, fy, W - 24, fh); RL(c, tl < tw ? F.ui : F.win, 12, fy, W - 24, fh, 3);
    if (tl >= tw) R(c, ah(F.win, 0.25 * pk), 6, fy - 6, W - 12, fh + 12);
    let rest = tl >= tw ? s.length : Math.floor(s.length * clamp((tl - start) / (tw - start))), cx = 24, cy = fy + 15;
    zl.forEach((l, i) => {
      if (rest <= 0) return;
      const t = l.slice(0, rest); rest -= l.length + 1;
      cy = fy + 15 + i * lh; cx = 24 + text(c, t, 24, cy, z, color) + z;
    });
    if (tl < tw || Math.floor(tl * 3) % 2 === 0) R(c, F.ui, cx, cy - 2, z + 1, 7 * z + 4);
    if (tl >= tw && o.line !== false) text(c, o.line ?? 'READY', W / 2, fy + fh + 24 - Math.round(4 * pk), 2, F.win, { align: 'c' });
    edge(S);
  },
};
Object.assign(DRAW, ADDED);
// preparation per newer kind: times and sounds (list [[name, time]])
const BEFORE = {
  pick(S) {
    const Z = S.times = pickTimes(S.o, S.tw);
    const t = [['pop', Z.tPop], ['pop', Z.tPop + 0.15]];
    if (Z.finger != null) t.push(['click', Z.finger]);
    t.push(['success', Z.tPick]);
    return t;
  },
  toggle: S => [['click', S.tw], ['powerup', S.tw + 0.05]],
  block: S => [['counter', Math.min(S.o.start ?? Math.max(0, (S.o.end ?? S.tw) - 1.2), (S.o.end ?? S.tw) - 0.05)]],
  typing: S => [['click', Math.min(S.o.start ?? S.tw * 0.15, S.tw - 0.05)], ['pop', S.tw]],
};
// o.gray: true (always desaturated) or the time from which the color comes back within 0.4 s ("starts gray")
function desaturate(S, tl) {
  const g = S.o.gray, k = g === true ? 1 : 1 - win(tl, g, g + 0.4);
  if (k <= 0) return;
  const d = S.c.getImageData(0, 0, S.W, S.H), p = d.data;
  for (let i = 0; i < p.length; i += 4) {
    const l = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2];
    for (let j = 0; j < 3; j++) p[i + j] += (l * 0.85 - p[i + j]) * k;
  }
  S.c.putImageData(d, 0, 0);
}

// event color (key in COLORS) and sound per kind
const ACCENT = {
  profile: 'value', reel: 'value', items: 'value', progress: 'win', search: 'ui', message: 'value', call: 'win', offers: 'value',
  pick: 'win', toggle: 'win', block: 'ui', typing: 'ui',
};
const SFX = {
  profile: 'pop', reel: 'sparkle', items: 'pop', progress: 'success', search: 'click', message: 'pop', call: 'pop', offers: 'coins',
  pick: 'success', toggle: 'powerup', block: 'counter', typing: 'click',
};
export const KINDS = Object.keys(DRAW);

export function surface(kind, opt = {}) {
  const f = DRAW[kind];
  if (!f) throw new Error(`Surface "${kind}" does not exist (${KINDS.join(', ')})`);
  const across = (opt.format ?? 'landscape') === 'landscape';
  const W = opt.w ?? (across ? 480 : 256), H = opt.h ?? (across ? 270 : 512);
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const c = canvas.getContext('2d', opt.gray != null && opt.gray !== false ? { willReadFrequently: true } : undefined);
  c.imageSmoothingEnabled = false;
  const tex = canvasTex(canvas);
  const F = { ...COLORS, ...(opt.colors || {}) }, tw = opt.tw ?? 1.2;
  const S = { c, W, H, o: opt, tw, F, kh: 36 };
  // accent and sound: notice by type, chart by direction
  let ak = ACCENT[kind], sfx = SFX[kind];
  if (kind === 'notice') { ak = opt.type ?? 'loss'; sfx = ak === 'loss' ? 'error' : 'pop'; }
  if (kind === 'chart') {
    const w = opt.values ?? [3, 30], up = (opt.direction ?? (w.at(-1) >= w[0] ? 'win' : 'loss')) === 'win';
    ak = up ? 'win' : 'loss'; sfx = up ? 'powerup' : 'sag';
  }
  const tones = BEFORE[kind]?.(S), gray = opt.gray != null && opt.gray !== false;
  return { kind, canvas, tex, tw, W, H, accent: F[ak] ?? ak, sfx, tones, times: S.times,
    draw(tl) { f(S, tl); if (gray) desaturate(S, tl); tex.needsUpdate = true; } };
}
