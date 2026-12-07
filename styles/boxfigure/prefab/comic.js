// Prefab boxfigure: comic symbols made of pixel cubes in space (white/yellow, dark outline, slight glow).
// opt: { char: 'question'|'exclaim'|'sweat'|'think'|'speak'|'sparkle'|'coins' or a list, over: 'crate'|'coin'|'trophy'|
//        'gem'|'ingot'|'head'|'nothing', word, toWord, text: '1.2 IS LOW', textWord, size, expression, figure, sfx: false }
// Events: the symbol pops up on the word; question bobs, exclaim shakes, sweat runs down, the bubble shows '...' and then types the text,
//   sparkle flashes, coins bounce. Camera suggestion: close. Parts: char, mat.
// For other scenes: export char(ctx, kind, { t0 | word, to | toWord, size, text, textWord, sfx }) -> { g, set(tl) }.
import * as K from '/workshop/engine/core.js';
import { THREE } from '/workshop/engine/core.js';
import { glyph, textCells } from '/workshop/engine/font.js';
import { thing } from './item.js';

const OUTLINE = '#1a1430';
const FRAMES = {
  question: ['.####.', '##++##', '#+..##', '....##', '...##.', '..##..', '..##..', '......', '..##..', '..##..'],
  exclaim: ['###', '###', '#+#', '###', '###', '.#.', '...', '###', '###'],
  sweat: ['..#..', '..#..', '.###.', '.+###', '#+###', '#####', '.###.'],
  star: ['...#...', '...#...', '..#+#..', '##+++##', '..#+#..', '...#...', '...#...'],
  coin: ['..###..', '.#+++#.', '#++#++#', '#+###+#', '#++#++#', '.#+++#.', '..###..'],
};

// Pixel picture made of cubes: '#' main color, '+' second color, the outline is created automatically around all filled cells.
// Returns { g, w, h, groups: { '#': InstancedMesh, ... }, cells } (centered on the origin).
function voxel(frame, o) {
  const z = o.cell, H = frame.length, W = Math.max(...frame.map(r => r.length));
  const full = (x, y) => y >= 0 && y < H && x >= 0 && x < W && /[#+*]/.test(frame[y][x] ?? '.');
  const cells = { '#': [], '+': [], '*': [], k: [] };
  for (let y = -1; y <= H; y++) for (let x = -1; x <= W; x++) {
    if (full(x, y)) { cells[frame[y][x]].push([x, y]); continue; }
    if (o.outline === false) continue;
    let close = false;
    for (let dy = -1; dy <= 1 && !close; dy++) for (let dx = -1; dx <= 1; dx++) if (full(x + dx, y + dy)) { close = true; break; }
    if (close) cells.k.push([x, y]);
  }
  const colors = { '#': o.color, '+': o.color2 ?? o.color, '*': o.color3 ?? OUTLINE, k: OUTLINE };
  const depth = { '#': 1.6, '+': 1.6, '*': 2.2, k: 1.0 };
  const glowing = { '#': o.glowing ?? 0.45, '+': o.glowing ?? 0.45, '*': 0.05, k: 0 };
  const g = new THREE.Group(), groups = {}, M4 = new THREE.Matrix4(), geo = new THREE.BoxGeometry(1, 1, 1);
  for (const k of Object.keys(cells)) {
    const L = cells[k]; if (!L.length) continue;
    const c = new THREE.Color(colors[k]);
    const m = new THREE.MeshLambertMaterial({ color: c, emissive: c.clone().multiplyScalar(glowing[k]), transparent: !!o.transparent });
    const im = new THREE.InstancedMesh(geo, m, L.length);
    L.forEach(([x, y], i) => {
      M4.makeScale(z, z, z * depth[k]).setPosition((x - (W - 1) / 2) * z, ((H - 1) / 2 - y) * z, 0);
      im.setMatrixAt(i, M4);
    });
    im.userData.cells = L; g.add(im); groups[k] = im;
  }
  return { g, w: (W + 2) * z, h: (H + 2) * z, groups, cells, W, H, z };
}

// speech or thought bubble as a pixel picture: a box with stepped corners, a tail or small bubbles at the bottom left
function bubblesFrame(wz, hz, think) {
  const B = [];
  for (let y = 0; y < hz; y++) {
    let r = '';
    for (let x = 0; x < wz; x++) {
      const corner = Math.min(x, wz - 1 - x) + Math.min(y, hz - 1 - y);
      r += corner >= 2 || (Math.min(x, wz - 1 - x) > 0 && Math.min(y, hz - 1 - y) > 0) ? '#' : '.';
    }
    B.push(r);
  }
  const p = z => z.padEnd(wz, '.');
  if (think) B.push(p('.......'), p('...##..'), p('...##..'), p('.......'), p('.#.....'));
  else B.push(p('...####'), p('...###'), p('...##'), p('...#'));
  return B;
}

// ---------- One symbol: { g, set(tl) } ----------
export function char(ctx, kind, o = {}) {
  const t0 = o.t0 ?? (o.word ? ctx.word(o.word) : ctx.duration * 0.3);
  const t1 = o.to ?? (o.toWord ? ctx.word(o.toWord) : Infinity);
  const gr = o.size ?? 0.5, g = new THREE.Group(), inner = new THREE.Group(); g.add(inner);
  const white = o.color ?? '#f4f6ff', yellow = '#ffd21a';
  const halo = K.blob(o.sheen ?? '#9fc0ff', gr * 2.0, 0.15); halo.position.z = -0.08; g.add(halo);
  let tick = () => {}, sfx = 'pop', width = gr * 0.75;
  const voxelChar = (name, color, color2, extra = {}) => {
    const B = FRAMES[name];
    const V = voxel(B, { cell: gr / (B.length + 2), color, color2, ...extra });
    inner.add(V.g); return V;
  };

  if (kind === 'question') {
    width = voxelChar('question', '#d8e6ff', '#86b4ff', { glowing: 0.3 }).w;
    tick = s => { inner.rotation.z = Math.sin(s * 4) * 0.16; inner.position.y = Math.sin(s * 4 + 1) * gr * 0.06; };
  } else if (kind === 'exclaim') {
    width = voxelChar('exclaim', yellow, '#fff2a0').w;
    tick = s => {
      const p = s % 1.4;
      inner.rotation.z = Math.sin(p * 32) * 0.08 * Math.exp(-p * 5);
      inner.scale.set(1 - 0.12 * Math.exp(-p * 6) * Math.sin(p * 20), 1 + 0.18 * Math.exp(-p * 6) * Math.sin(p * 20), 1);
    };
  } else if (kind === 'sweat') {
    const V = voxelChar('sweat', '#8fd8ff', '#ffffff', { transparent: true }); width = V.w;
    sfx = 'sag';
    tick = s => {
      const p = (s % 1.1) / 1.1;
      inner.position.y = -gr * 1.1 * p * p; inner.scale.set(1 - 0.1 * p, 1 + 0.35 * p, 1);
      const a = 1 - K.win(p, 0.7, 1);
      for (const im of Object.values(V.groups)) im.material.opacity = a;
    };
  } else if (kind === 'sparkle') {
    sfx = 'sparkle'; width = gr * 1.6; halo.userData.strong = 0;
    const st = [[0, 0, 1], [-0.75, -0.45, 0.6], [0.7, -0.6, 0.7]].map(([x, y, s]) => {
      const V = voxel(FRAMES.star, { cell: gr * s / 9, color: white, color2: yellow, glowing: 0.7 });
      V.g.position.set(x * gr, y * gr, 0); inner.add(V.g); return V.g;
    });
    tick = s => st.forEach((m, i) => {
      const k = 0.35 + 0.65 * Math.max(0, Math.sin((s * 1.6 + i * 0.37) * Math.PI));
      m.scale.setScalar(k); m.rotation.z = s * 0.8 + i;
    });
  } else if (kind === 'coins') {
    sfx = 'coin'; width = gr * 1.4; halo.userData.strong = 0;
    const ms = [];
    for (let i = 0; i < 5; i++) {
      const V = voxel(FRAMES.coin, { cell: gr / 14, color: '#e8a420', color2: '#ffe27a', glowing: 0.4 });
      inner.add(V.g); ms.push(V.g);
    }
    tick = s => ms.forEach((m, i) => {
      const p = ((s + i * 0.26) % 1.3) / 1.3, x = (i - 2) * 0.22 * gr;
      m.position.set(x + x * p, gr * (2.2 * p * (1 - p)) - gr * 0.3, 0.02 * i);
      m.rotation.y = p * 9 + i; m.scale.setScalar(Math.max(0.001, Math.min(1, p / 0.1, (1 - p) / 0.15)));
    });
  } else if (kind === 'think' || kind === 'speak') {
    const text = String(o.text ?? '1.2 IS LOW').toUpperCase(), z = o.cell ?? gr / 16;
    const wz = Math.max(textCells(text), 17) + 6, hz = 13;
    const V = voxel(bubblesFrame(wz, hz, kind === 'think'), { cell: z, color: '#dfe4f2', glowing: 0.1 });
    inner.add(V.g);
    // text pixels and dots as their own cubes in front of the bubble
    const cells = [];
    let cx = Math.round((wz - textCells(text)) / 2);
    [...text].forEach((ch, ci) => {
      const gl = glyph(ch);
      if (gl.rows) for (let y = 0; y < 7; y++) for (let x = 0; x < gl.w; x++) {
        if (gl.rows[y][x + gl.l] === '#') cells.push([cx + x, 3 + y, ci]);
      }
      cx += gl.w + 1;
    });
    const ox = -(V.W - 1) / 2, oy = (V.H - 1) / 2;
    const mat = new THREE.MeshLambertMaterial({ color: OUTLINE, emissive: '#000000' });
    const geo = new THREE.BoxGeometry(1, 1, 1), typeface = new THREE.InstancedMesh(geo, mat, Math.max(1, cells.length));
    typeface.count = cells.length;   // empty text: draw nothing (otherwise an unset 1 m instance stays as a black cube)
    inner.add(typeface); K.FRAME.texts.push(typeface);
    const points = new THREE.InstancedMesh(geo, mat, 3); inner.add(points);
    const M4 = new THREE.Matrix4(), tT = o.textT ?? (o.textWord ? ctx.word(o.textWord) : t0 + 0.7);
    const dt = o.tempo ?? 0.06;
    if (o.sfx !== false) ctx.sfx('click', tT, -6);
    let old = -1;
    tick = (s, tl) => {
      const nz = tl < tT ? 0 : Math.min(text.length, Math.floor((tl - tT) / dt) + 1);
      if (nz !== old) {
        old = nz;
        cells.forEach(([x, y, ci], i) => {
          const lit = ci < nz ? 1 : 0.0001;
          M4.makeScale(z * lit, z * lit, z * 2.2 * lit).setPosition((ox + x) * z, (oy - y) * z, 0); typeface.setMatrixAt(i, M4);
        });
        typeface.instanceMatrix.needsUpdate = true;
      }
      for (let i = 0; i < 3; i++) {
        const lit = nz === 0 ? 1 : 0.0001, hub = Math.max(0, Math.sin(s * 7 - i * 0.9)) * 0.8;
        M4.makeScale(2 * z * lit, 2 * z * lit, 2.2 * z * lit).setPosition((ox + wz / 2 - 0.5 + (i - 1) * 4) * z, (oy - 6 + hub) * z, 0);
        points.setMatrixAt(i, M4);
      }
      points.instanceMatrix.needsUpdate = true;
    };
    halo.scale.setScalar(V.w * 1.1); width = V.w; halo.userData.strong = 0.5;
  } else throw new Error(`comic: symbol "${kind}" does not exist`);

  if (o.sfx !== false) ctx.sfx(sfx, t0);
  return {
    g, t0, width,
    set(tl) {
      const s = tl - t0, path = Number.isFinite(t1) ? K.win(tl, t1, t1 + 0.15) : 0;
      g.visible = s >= 0 && path < 1;
      if (!g.visible) return;
      g.scale.setScalar(Math.max(0.001, K.back(s / 0.25) * (1 - path)));
      halo.material.opacity = (0.13 + 0.05 * Math.sin(s * 3)) * (halo.userData.strong ?? 1);
      tick(s, tl);
    },
  };
}

// hull from visible surfaces (without light spots)
function hull(o) {
  const bb = new THREE.Box3(); o.updateWorldMatrix(true, true);
  o.traverse(m => { if (m.isMesh && !m.userData.noDepth && m.visible) bb.expandByObject(m, true); });
  return bb;
}

// ---------- Own scene: symbols over an item or a head ----------
export default async function (ctx) {
  const { g, opt } = ctx;
  const kinds = [].concat(opt.char ?? 'question'), over = opt.over ?? 'crate';
  const tw = opt.word ? ctx.word(opt.word) : ctx.duration * 0.3;
  const te = opt.toWord ? ctx.word(opt.toWord) : Infinity;
  let bottom = null, top = 0.2, P = null, D = null;
  if (over === 'head') {
    const { figure } = await import('/workshop/engine/figure4.js');
    P = figure({ seed: 3, ...(opt.figure || {}), style: ctx.style.FIGURE });
    g.add(P.g); P.stand(); P.rest(0); g.updateMatrixWorld(true);
    top = new THREE.Box3().setFromObject(P.head).max.y;
    bottom = P.head;
  } else if (over !== 'nothing') {
    D = thing(over, opt); D.g.position.y = -D.bottom; g.add(D.g); bottom = D.g;
    D.g.rotation.y = -0.35;
    top = -D.bottom * 2 + 0.05;
    D.set(0, 0);
  }
  // symbols side by side over the mat, turned towards the camera side
  const gr = opt.size ?? 0.42, Z = new THREE.Group(); g.add(Z);
  // the sweat drop sits at the top side of the head or item, the other symbols stand side by side above it
  const hb = bottom ? hull(bottom) : null;
  const sideways = hb ? [hb.max.x + 0.04, hb.max.y - (hb.max.y - hb.min.y) * 0.3, hb.max.z - 0.05] : [0.4, top, 0.1];
  const zs = kinds.map((a, i) => {
    const z = char(ctx, a, { ...opt, word: undefined, t0: tw + i * 0.25, to: te, size: a === 'sweat' ? gr * 0.55 : gr });
    if (a === 'sweat') { z.g.position.set(...sideways); g.add(z.g); } else Z.add(z.g);
    return z;
  });
  const row = zs.filter((z, i) => kinds[i] !== 'sweat'), widths = row.map(z => z.width);
  let x = -widths.reduce((a, b) => a + b + 0.15, -0.15) / 2;
  row.forEach((z, i) => { z.g.position.x = x + widths[i] / 2; x += widths[i] + 0.15; });
  Z.position.set(0, top + gr * 0.9, 0.05); Z.rotation.y = (opt.side ?? 15) * Math.PI / 180;
  // light: a cone from above onto the mat, a glow behind the symbol
  if (bottom) {
    const cone = K.lightCone('#5c8cff', 3.4, 1.1, 0.14); cone.position.set(0, top + 2.6, 0); g.add(cone);
    const spot = new THREE.SpotLight('#9fb8ff', 18, 7, 0.4, 0.5, 1.4); spot.position.set(0.3, top + 2.8, 0.8);
    spot.target = bottom; g.add(spot);
  }
  const light = new THREE.PointLight('#fff2d0', 0.7, 2.5, 1.5); light.position.set(0.3, top + gr, 0.9); g.add(light);
  ctx.floor();
  return {
    hero: [Z, ...zs.map(z => z.g), ...(bottom ? [bottom] : [])],
    parts: { char: Z, mat: bottom },
    camera: { kind: 'close', side: opt.side ?? 15, height: 10, offset: [0, 0.05] },
    anim(tl) {
      for (const z of zs) z.set(tl);
      if (P) { P.rest(tl); if (opt.expression) P.expression(opt.expression); }
      if (D) D.set(tl, 0);
    },
  };
}
