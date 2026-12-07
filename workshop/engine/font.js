// Pixel font (5x7, own glyphs), number signs above heads and overlays (labels, bubbles).
import * as K from './core.js';
import { THREE, canvasTex, rrect, back, easeOut, win, pulse, clamp, blob } from './core.js';

export const G = {
A:[' ### ','#   #','#   #','#####','#   #','#   #','#   #'],B:['#### ','#   #','#   #','#### ','#   #','#   #','#### '],
C:[' ### ','#   #','#    ','#    ','#    ','#   #',' ### '],D:['#### ','#   #','#   #','#   #','#   #','#   #','#### '],
E:['#####','#    ','#    ','#### ','#    ','#    ','#####'],F:['#####','#    ','#    ','#### ','#    ','#    ','#    '],
G:[' ### ','#   #','#    ','# ###','#   #','#   #',' ####'],H:['#   #','#   #','#   #','#####','#   #','#   #','#   #'],
I:[' ### ','  #  ','  #  ','  #  ','  #  ','  #  ',' ### '],J:['  ###','   # ','   # ','   # ','   # ','#  # ',' ##  '],
K:['#   #','#  # ','# #  ','##   ','# #  ','#  # ','#   #'],L:['#    ','#    ','#    ','#    ','#    ','#    ','#####'],
M:['#   #','## ##','# # #','# # #','#   #','#   #','#   #'],N:['#   #','#   #','##  #','# # #','#  ##','#   #','#   #'],
O:[' ### ','#   #','#   #','#   #','#   #','#   #',' ### '],P:['#### ','#   #','#   #','#### ','#    ','#    ','#    '],
Q:[' ### ','#   #','#   #','#   #','# # #','#  # ',' ## #'],R:['#### ','#   #','#   #','#### ','# #  ','#  # ','#   #'],
S:[' ####','#    ','#    ',' ### ','    #','    #','#### '],T:['#####','  #  ','  #  ','  #  ','  #  ','  #  ','  #  '],
U:['#   #','#   #','#   #','#   #','#   #','#   #',' ### '],V:['#   #','#   #','#   #','#   #','#   #',' # # ','  #  '],
W:['#   #','#   #','#   #','# # #','# # #','# # #',' # # '],X:['#   #','#   #',' # # ','  #  ',' # # ','#   #','#   #'],
Y:['#   #','#   #',' # # ','  #  ','  #  ','  #  ','  #  '],Z:['#####','    #','   # ','  #  ',' #   ','#    ','#####'],
'0':[' ### ','#   #','#  ##','# # #','##  #','#   #',' ### '],'1':['  #  ',' ##  ','  #  ','  #  ','  #  ','  #  ',' ### '],
'2':[' ### ','#   #','    #','   # ','  #  ',' #   ','#####'],'3':['#####','   # ','  #  ','   # ','    #','#   #',' ### '],
'4':['   # ','  ## ',' # # ','#  # ','#####','   # ','   # '],'5':['#####','#    ','#### ','    #','    #','#   #',' ### '],
'6':['  ## ',' #   ','#    ','#### ','#   #','#   #',' ### '],'7':['#####','    #','   # ','  #  ',' #   ',' #   ',' #   '],
'8':[' ### ','#   #','#   #',' ### ','#   #','#   #',' ### '],'9':[' ### ','#   #','#   #',' ####','    #','   # ',' ##  '],
',':['     ','     ','     ','     ',' ##  ','  #  ',' #   '],'.':['     ','     ','     ','     ','     ',' ##  ',' ##  '],
'?':[' ### ','#   #','    #','   # ','  #  ','     ','  #  '],'!':['  #  ','  #  ','  #  ','  #  ','  #  ','     ','  #  '],
'$':['  #  ',' ####','# #  ',' ### ','  # #','#### ','  #  '],"'":['  #  ','  #  ',' #   ','     ','     ','     ','     '],
'-':['     ','     ','     ','#####','     ','     ','     '],':':['     ',' ##  ',' ##  ','     ',' ##  ',' ##  ','     '],
'/':['    #','    #','   # ','  #  ',' #   ','#    ','#    '],
'+':['     ','  #  ','  #  ','#####','  #  ','  #  ','     '],'#':[' # # ',' # # ','#####',' # # ','#####',' # # ',' # # '],
'€':['  ###',' #   ','#### ',' #   ','#### ',' #   ','  ###'],
'%':['##  #','## # ','   # ','  #  ',' #   ',' # ##','#  ##'],'=':['     ','     ','#####','     ','#####','     ','     ']
};
export const glyph = ch => {
  const g = G[ch];
  if (!g) return { rows: null, w: 3 };
  if (!',.\'!:'.includes(ch)) return { rows: g, l: 0, w: 5 };
  let l = 5, r = -1;
  for (const row of g) for (let x = 0; x < 5; x++) if (row[x] === '#') { l = Math.min(l, x); r = Math.max(r, x); }
  return { rows: g, l, w: r - l + 1 };
};
export const textCells = s => [...s.toUpperCase()].reduce((a, ch) => a + glyph(ch).w + 1, -1);
// cell: number (square cells) or [width, height] (subtitles of the style use 7 x 5 px)
export function drawText(ctx, s, x, y, cell, color, shadow = 'rgba(0,0,0,0.85)') {
  const zx = Array.isArray(cell) ? cell[0] : cell, zy = Array.isArray(cell) ? cell[1] : cell;
  for (const pass of shadow ? [0, 1] : [1]) {
    ctx.fillStyle = pass ? color : shadow;
    const o = pass ? 0 : Math.max(1, Math.round(zy * 0.6));
    let cx = x;
    for (const ch of s.toUpperCase()) {
      const g = glyph(ch);
      if (g.rows) for (let r = 0; r < 7; r++) for (let c = 0; c < g.w; c++)
        if (g.rows[r][c + g.l] === '#') ctx.fillRect(cx + c * zx + o, y + r * zy + o, zx, zy);
      cx += (g.w + 1) * zx;
    }
  }
}

// ---------- Signs with a number above heads ----------
export function sign(text, o = {}) {
  const cell = o.cell || 6, pad = 5 * cell;
  const cv = document.createElement('canvas');
  const maxCells = textCells(o.maxText || text);
  cv.width = maxCells * cell + pad * 2; cv.height = 7 * cell + pad * 2;
  const ctx = cv.getContext('2d');
  const tex = canvasTex(cv);
  const scale = (o.size || 0.55) / cv.height;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(cv.width * scale, cv.height * scale), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false, fog: false }));
  m.renderOrder = 5;
  const halo = blob(o.halo || '#ffcf4a', cv.height * scale * 2.6, 0.0); m.add(halo); halo.position.z = -0.02;
  const S = { mesh: m, text: null, color: o.color || '#ffd447', border: o.border || '#ffcf4a', bg: o.bg || 'rgba(12,14,36,0.92)', halo };
  S.draw = (s, k = 1) => {
    if (S.text === s + k) return; S.text = s + k;
    ctx.clearRect(0, 0, cv.width, cv.height);
    rrect(ctx, cell, cell, cv.width - 2 * cell, cv.height - 2 * cell, cell * 1.5); ctx.fillStyle = S.bg; ctx.fill();
    ctx.lineWidth = cell; ctx.strokeStyle = S.border; ctx.stroke();
    drawText(ctx, s, (cv.width - textCells(s) * cell) / 2, pad, cell, S.color);
    tex.needsUpdate = true;
  };
  S.draw(text);
  return S;
}
// pop with overshoot and counting up; returns visibility
export function popSign(S, t, t0, final, o = {}) {
  const u = (t - t0) / 0.28;
  if (t < t0 || (o.off && t > o.off)) { S.mesh.visible = false; return 0; }
  S.mesh.visible = true;
  const k = back(u) * (o.off ? 1 - win(t, o.off - 0.15, o.off) : 1);
  S.mesh.scale.setScalar(Math.max(0.001, k));
  if (o.count !== false && /\d/.test(final)) {
    const n = Number(final.replace(/[^\d]/g, ''));
    const v = Math.round(n * easeOut((t - t0) / (o.duration || 0.55)));
    S.draw((final.startsWith('$') ? '$' : '') + v.toLocaleString('en-US'));
  } else S.draw(final);
  S.halo.material.opacity = 0.1 + 0.45 * pulse(t, t0, 0.5);
  return k;
}

// ---------- HUD: labels, bubbles, titles ----------
export function hudPlane(cv) {
  const tex = canvasTex(cv);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(cv.width, cv.height), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false }));
  K.hud.add(m); m.visible = false; return m;
}
export function pill(text, sub, o = {}) {
  const cell = o.cell || 10, pad = 4 * cell;
  const subCell = Math.round(cell * 0.55);
  const cv = document.createElement('canvas');
  const wMain = textCells(text) * cell, wSub = sub ? textCells(sub) * subCell : 0;
  cv.width = Math.max(wMain, wSub) + pad * 2; cv.height = 7 * cell + pad * 2 + (sub ? 7 * subCell + 3 * cell : 0);
  const c = cv.getContext('2d');
  rrect(c, cell, cell, cv.width - 2 * cell, cv.height - 2 * cell, cell * 2); c.fillStyle = o.bg || 'rgba(10,12,34,0.9)'; c.fill();
  c.lineWidth = cell * 0.8; c.strokeStyle = o.border || '#ffcf4a'; c.stroke();
  let y = pad;
  if (sub) { drawText(c, sub, (cv.width - wSub) / 2, y, subCell, '#9fb0e8'); y += 7 * subCell + 3 * cell; }
  drawText(c, text, (cv.width - wMain) / 2, y, cell, o.color || '#ffd447');
  const m = hudPlane(cv);
  m.userData = { w: cv.width, h: cv.height, strike: null };
  return m;
}
export function bubble(text, tail = 'l') {
  const cell = 9, pad = 5 * cell, maxW = 26;
  const words = text.toUpperCase().split(' '); const lines = []; let cur = '';
  for (const w of words) { const n = cur ? cur + ' ' + w : w; if (textCells(n) > 96 && cur) { lines.push(cur); cur = w; } else cur = n; }
  lines.push(cur);
  const tw = Math.max(...lines.map(l => textCells(l))) * cell;
  const cv = document.createElement('canvas'); cv.width = tw + pad * 2; cv.height = lines.length * 10 * cell + pad * 2 - 3 * cell + 9 * cell;
  const c = cv.getContext('2d'); const bh = cv.height - 9 * cell;
  c.fillStyle = '#f2f4ff'; rrect(c, 0, 0, cv.width, bh, 4 * cell); c.fill();
  c.fillStyle = '#2f62d8'; rrect(c, cell * 1.2, cell * 1.2, cv.width - cell * 2.4, bh - cell * 2.4, 3 * cell); c.fill();
  const tx = tail === 'l' ? cv.width * 0.25 : cv.width * 0.72;
  c.fillStyle = '#f2f4ff'; c.beginPath(); c.moveTo(tx - 4 * cell, bh - 2); c.lineTo(tx + 3 * cell, bh - 2); c.lineTo(tx + (tail === 'l' ? -3 : 3) * cell, bh + 8 * cell); c.fill();
  c.fillStyle = '#2f62d8'; c.beginPath(); c.moveTo(tx - 2.6 * cell, bh - cell * 1.3); c.lineTo(tx + 1.6 * cell, bh - cell * 1.3); c.lineTo(tx + (tail === 'l' ? -2.2 : 2.2) * cell, bh + 5 * cell); c.fill();
  lines.forEach((l, i) => drawText(c, l, (cv.width - textCells(l) * cell) / 2, pad - cell + i * 10 * cell, cell, '#ffffff', 'rgba(10,20,70,0.8)'));
  const m = hudPlane(cv); m.userData = { w: cv.width, h: cv.height }; return m;
}
export function showHud(m, t, t0, t1, x, y, o = {}) {
  if (t < t0 || t > t1) { m.visible = false; return; }
  m.visible = true;
  const k = back((t - t0) / 0.22) * (1 - easeOut(win(t, t1 - 0.12, t1)) * (o.noOut ? 0 : 1));
  const wob = 1 + 0.015 * Math.sin(t * 9);
  m.scale.set(k * wob, k * wob, 1);
  m.position.set(x * K.W, (1 - y) * K.H, 0);
  m.material.opacity = clamp(k * 1.4);
}
export const makeStrike = () => (() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ff3048', depthTest: false, toneMapped: false })); m.visible = false; K.hud.add(m); m.renderOrder = 9; return m; })();
