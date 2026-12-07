// Prefab boxfigure: a phone in the hand or lying down. A block hand (like the figure) holds a phone in the dark,
// the screen shows a surface.
// opt: { word, kind: 'message' | 'call' | 'offers' | 'pick' | 'toggle' | 'block' | 'typing' | any kind from _ui.js,
//        ui: { fields of the kind; times also as a word: popWord, pickWord, fingerWord, fromWord, toWord }, light: '#5c84ff',
//        lightAfter, skin: '#e2b48e', sleeve: '#2c4fa0', sfx (name or false), flash: 0.06 }
// Casing: hull 'new' | 'old' (scratches, a crack in the corner) | 'gold' (REAL AI on the back, glow edge),
//        scratches: 0..1 or [start, to] (grows), cable: 0..1 or [start, to] (the charging cable frays), lens: true (pink front lens),
//        camera: true (a pink dot at the front camera blinks at tPick), off: second (screen and glow switch off)
// Posture: lying: true (without a hand, flat on a table top; area: false without the top, rotation, tilt),
//        vibrates: true | second (hops on the surface; in the hand it always vibrates on the word)
// Events: on the word the message / the call / the offer arrives / the app picks, the phone vibrates,
//             LED and screen light in the accent color.
// Camera suggestion: close (side 12, height 10), lying close (side 15, height 40). Parts: phone, hand, screen, lens, cable, area.
// For own scenes: phoneDevice(ctx, o) -> { g, set(tl), lit(tl), ui, tw, parts: { phone, screen, lens, cable } } (the device alone).
import { THREE } from '/workshop/engine/core.js';
import { surface, lightSpot, woodTex, text, PINK } from './_ui.js';

const WORDS = { popWord: 'tPop', pickWord: 'tPick', fingerWord: 'finger', fromWord: 'start', toWord: 'end' };
function uiTimes(ctx, ui) {
  const u = { ...ui };
  for (const [w, k] of Object.entries(WORDS)) if (u[w] != null) u[k] = ctx.word(u[w]);
  for (const z of ['warmth', 'crosshair']) {
    if (!u[z] || u[z] === true) continue;
    u[z] = { ...u[z] };
    if (u[z].fromWord != null) u[z].start = ctx.word(u[z].fromWord);
    if (u[z].toWord != null) u[z].to = ctx.word(u[z].toWord);
  }
  return u;
}
// value 0..1 fixed or [start, to] growing
const gradient = (v, tl, K) => Array.isArray(v) ? K.ease(K.win(tl, v[0], v[1])) : (v ?? 0);
const canvas = (w, h) => { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; return [cv, cv.getContext('2d')]; };
const P = (c, f, x, y, w, h) => { c.fillStyle = f; c.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

// old casing: grain, scratches (the count grows with k), a chipped corner at the top right
function oldCasing(c, k, hash) {
  P(c, '#1d2232', 0, 0, 64, 128);
  for (let i = 0; i < 220; i++) {
    P(c, hash(i * 1.7) < 0.5 ? '#262d42' : '#141826', Math.floor(hash(i * 3.1) * 32) * 2, Math.floor(hash(i * 5.3) * 64) * 2, 2, 2);
  }
  for (let i = 0; i < 46; i++) {
    if (hash(i * 9.1 + 2) > k) continue;
    let x = hash(i * 2.3) * 64, y = hash(i * 4.7) * 128;
    const dx = hash(i * 6.1) < 0.5 ? 1 : -1, n = 4 + Math.floor(hash(i * 8.3) * 12), f = hash(i * 1.3) < 0.6 ? '#7d86a2' : '#c3c9da';
    for (let s = 0; s < n; s++) { P(c, f, x, y, 1, 1); x += dx; y += hash(i * 3 + s) < 0.6 ? 1 : 0; }
  }
  if (k > 0.3) {   // chipped corner: light material, dark broken edge
    const r = Math.round(4 + 6 * k);
    for (let y = 0; y < r; y++) { const w = r - y; P(c, '#0c0e16', 64 - w - 1, y, w + 1, 1); P(c, '#8f97b0', 64 - w + 1, y, w - 1, 1); }
  }
}
// crack and scratches on the glass (transparent over the screen)
function oldGlass(c, k, hash) {
  c.clearRect(0, 0, 128, 256);
  for (let i = 0; i < 18; i++) {   // fine scratches
    if (hash(i * 4.4 + 1) > k) continue;
    let x = hash(i * 7.7) * 128, y = hash(i * 2.9) * 256;
    const n = 10 + hash(i * 5.5) * 40, dx = hash(i) < 0.5 ? 1 : -1;
    for (let s = 0; s < n; s++) { P(c, 'rgba(230,236,255,0.22)', x, y, 1, 1); x += dx; if (hash(i + s * 0.37) < 0.45) y += 1; }
  }
  if (k < 0.35) return;
  const m = (k - 0.35) / 0.65;   // crack from the top right corner
  for (let a = 0; a < 6; a++) {
    let x = 126, y = 2, w = 1.75 + a * 0.26 + (hash(a * 3.3) - 0.5) * 0.2;   // direction towards the bottom left
    const n = (30 + hash(a * 1.9) * 70) * m;
    for (let s = 0; s < n; s++) {
      P(c, 'rgba(0,0,0,0.45)', x + 1, y + 1, 1, 1); P(c, 'rgba(235,242,255,0.6)', x, y, 1, 1);
      w += (hash(a * 11 + s * 0.71) - 0.5) * 0.35;
      x += Math.cos(w) * 1.2; y += Math.sin(w) * 1.2;
      if (x < 0 || y > 255) break;
    }
  }
}
// golden casing: brushed, single sparks
function goldCasing(c, hash) {
  const gr = c.createLinearGradient(0, 0, 64, 128);
  for (const [a, f] of [[0, '#fff0c0'], [0.18, '#e6b955'], [0.5, '#9a6a1c'], [0.75, '#d9a944'], [1, '#6e4a12']]) gr.addColorStop(a, f);
  c.fillStyle = gr; c.fillRect(0, 0, 64, 128);
  for (let y = 0; y < 128; y += 2) P(c, hash(y * 1.3) < 0.5 ? 'rgba(255,245,210,0.1)' : 'rgba(60,35,0,0.1)', 0, y, 64, 1);
  for (let i = 0; i < 40; i++) P(c, 'rgba(255,252,235,0.5)', i - 4, 30 + i * 0.6 - (i % 2), 10, 2);   // diagonal shine band
  for (let i = 0; i < 14; i++) P(c, '#fff0b8', Math.floor(hash(i * 2.1) * 32) * 2, Math.floor(hash(i * 3.7) * 64) * 2, 2, 2);
}
// gold back side: logo chip and REAL AI
// tl: a band of light moves diagonally across the back, chip and text pulse (motion while the screen is hidden)
function goldRear(c, tl = 0) {
  const gr = c.createLinearGradient(0, 0, 128, 256);
  for (const [a, f] of [[0, '#f6dc94'], [0.3, '#b98326'], [0.6, '#7a5214'], [1, '#c8963a']]) gr.addColorStop(a, f);
  c.fillStyle = gr; c.fillRect(0, 0, 128, 256);
  for (let y = 0; y < 256; y += 2) P(c, (y * 37) % 5 < 2 ? 'rgba(255,240,200,0.08)' : 'rgba(60,35,0,0.08)', 0, y, 128, 1);
  const bx = -70 + ((tl / 3.4) % 1) * 220, p = 0.5 + 0.5 * Math.sin(tl * 2.6);
  for (let y = 0; y < 256; y += 2) {
    P(c, 'rgba(255,250,225,0.42)', bx + y * 0.45, y, 26, 2); P(c, 'rgba(255,250,225,0.18)', bx + 30 + y * 0.45, y, 10, 2);
  }
  P(c, `rgba(255,236,170,${0.12 + 0.25 * p})`, 14, 150, 100, 92);   // glow behind the text
  const cx = 64, cy = 120;   // chip with little legs
  P(c, '#5a3a08', cx - 22, cy - 22, 44, 44); P(c, '#fff1c0', cx - 16, cy - 16, 32, 32); P(c, '#c88e24', cx - 10, cy - 10, 20, 20);
  for (let i = 0; i < 4; i++) {
    const q = -14 + i * 8;
    for (const [dx, dy, w, h] of [[-28, q, 6, 3], [22, q, 6, 3], [q, -28, 3, 6], [q, 22, 3, 6]]) P(c, '#fff1c0', cx + dx, cy + dy, w, h);
  }
  const sf = '#' + new THREE.Color('#ffe7a0').lerp(new THREE.Color('#ffffff'), p).getHexString();
  text(c, 'REAL', cx, 170, 4, sf, { align: 'c', shadow: 'rgba(70,35,0,0.8)' });
  text(c, 'AI', cx, 206, 4, sf, { align: 'c', shadow: 'rgba(70,35,0,0.8)' });
}

export function phoneDevice(ctx, o = {}) {
  const { THREE, K } = ctx;
  const tw = o.tw ?? (o.word ? ctx.word(o.word) : ctx.duration * 0.4);
  const ui = surface(o.kind ?? 'message', { ...uiTimes(ctx, o.ui || {}), tw, format: 'portrait', colors: ctx.style.COLORS });
  if (o.sfx !== false) {
    if (o.sfx || !ui.tones) ctx.sfx(o.sfx ?? ui.sfx, tw);
    else for (const [n, t] of ui.tones) ctx.sfx(n, t);
  }
  const lamb = c => new THREE.MeshLambertMaterial({ color: c });
  const hull = o.hull ?? 'new', old = hull === 'old', gold = hull === 'gold';
  const tOff = o.offWord != null ? ctx.word(o.offWord) : o.off ?? null;
  const tCamera = ui.times?.tPick ?? tw, camera = o.camera ?? o.ui?.camera ?? false;

  // phone: casing, picture area, camera dot, LED, side buttons
  const device = new THREE.Group(), phone = new THREE.Group(); phone.name = 'phone'; device.add(phone);
  let casing, oldTex = null, oldC = null;
  if (old) {
    const [cv, c] = canvas(64, 128); oldC = c; oldTex = K.canvasTex(cv);
    casing = new THREE.MeshLambertMaterial({ color: '#ffffff', map: oldTex });
  } else if (gold) {
    const [cv, c] = canvas(64, 128); goldCasing(c, K.hash);
    casing = new THREE.MeshPhongMaterial({
      color: '#ffffff', map: K.canvasTex(cv), emissive: '#4a3206', specular: '#a87a28', shininess: 28 });
  } else casing = lamb('#151a29');
  K.box(0.17, 0.34, 0.022, casing, 0, 0, 0, phone);
  const screenM = new THREE.MeshBasicMaterial({ map: ui.tex, toneMapped: false, color: '#dfe3ec' });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.156, 0.312), screenM);
  screen.position.set(0, -0.004, 0.0125); screen.name = 'screen'; phone.add(screen);
  K.FRAME.texts.push(screen);
  K.box(0.012, 0.006, 0.003, lamb('#05060a'), 0, 0.162, 0.0115, phone);
  const ledM = K.glow('#5c84ff');
  K.box(0.016, 0.006, 0.003, ledM, 0.05, 0.162, 0.0115, phone);
  for (const [y, h] of [[0.09, 0.045], [0.03, 0.03]]) K.box(0.006, h, 0.01, casing, -0.088, y, 0, phone);

  // from here on only if the new options are set (the accepted phone stays unchanged)
  let glassTex = null, glassC = null, crackM = null;
  if (old) {
    const [cv, c] = canvas(128, 256); glassC = c; glassTex = K.canvasTex(cv);
    crackM = new THREE.MeshBasicMaterial({ map: glassTex, transparent: true, depthWrite: false, toneMapped: false });
    const crack = new THREE.Mesh(new THREE.PlaneGeometry(0.156, 0.312), crackM);
    crack.position.set(0, -0.004, 0.0131); crack.userData.noDepth = true; phone.add(crack);
  }
  let edgeM = null, rearC = null, rearTex = null;
  if (gold) {   // glow edge around the front, REAL AI on the back, camera block
    edgeM = K.glow('#ffd24a');
    const L = [[0.004, 0.338, -0.0858, 0], [0.004, 0.338, 0.0858, 0], [0.175, 0.004, 0, 0.1708], [0.175, 0.004, 0, -0.1708]];
    for (const [w, h, x, y] of L) {
      K.box(w, h, 0.004, edgeM, x, y, 0.0105, phone);
    }
    const [cv, c] = canvas(128, 256); goldRear(c); rearC = c; rearTex = K.canvasTex(cv);
    const rearM = new THREE.MeshBasicMaterial({ map: rearTex, toneMapped: false });
    const rear = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.32), rearM);
    rear.position.set(0, 0, -0.0122); rear.rotation.y = Math.PI; rear.name = 'backside'; phone.add(rear);
  }
  if (gold || old) {
    const blockM = lamb(gold ? '#7a5210' : '#10131d');
    K.box(0.05, 0.06, 0.005, blockM, 0.045, 0.125, -0.0135, phone);
    for (const y of [0.14, 0.11]) {
      const l = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.004, 16), lamb('#05060a'));
      l.rotation.x = Math.PI / 2; l.position.set(0.045, y, -0.0165); phone.add(l);
    }
  }
  // front camera lens as its own part (so a camera can move in on it): metal ring, black glass, pink iris, highlight
  let lens = null, irisM = null;
  if (o.lens) {
    lens = new THREE.Group(); lens.name = 'lens'; lens.position.set(0, 0.162, 0.011); phone.add(lens);
    const cyl = (r, d, m, z) => {
      const z0 = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d, 24), m);
      z0.rotation.x = Math.PI / 2; z0.position.z = z; lens.add(z0); return z0;
    };
    cyl(0.0068, 0.003, lamb('#4a5270'), 0.0015);
    cyl(0.0055, 0.0034, lamb('#05060c'), 0.0018);
    irisM = K.glow(PINK); cyl(0.0026, 0.0036, irisM, 0.0019);
    cyl(0.0012, 0.0038, lamb('#05060c'), 0.002);
    K.box(0.0012, 0.0012, 0.0005, K.glow('#ffffff'), -0.0022, 0.0022, 0.0039, lens);
  }
  // pink camera dot (the app's gaze) at the front camera
  let pointM = null, pointB = null;
  if (camera) {
    pointM = K.glow(PINK); K.box(0.006, 0.006, 0.003, pointM, -0.014, 0.162, 0.0118, phone);
    pointB = K.blob(PINK, 0.05, 0); pointB.position.set(-0.014, 0.162, 0.016); phone.add(pointB);
  }
  // charging cable at the bottom, fraying: plug, strain relief, cable; with k the sheath tears open and the wires come out
  let cable = null, tear = null, veins = [];
  if (o.cable != null) {
    cable = new THREE.Group(); cable.name = 'cable'; cable.position.set(0, -0.17, 0); device.add(cable);   // not in phone (hero)
    const white = lamb('#cfd4de');
    K.box(0.022, 0.016, 0.008, white, 0, -0.008, 0, cable);
    K.box(0.012, 0.02, 0.006, white, 0, -0.026, 0, cable);
    tear = K.box(0.0055, 0.016, 0.0055, lamb('#cfd4de'), 0, -0.044, 0, cable);
    let x = 0, y = -0.052, w = 0;
    for (let i = 0; i < 7; i++) {   // the cable runs away in an arc
      const l = 0.035, nx = x + Math.sin(w) * l, ny = y - Math.cos(w) * l;
      const s = K.box(0.0055, l + 0.003, 0.0055, white, (x + nx) / 2, (y + ny) / 2, 0, cable);
      s.rotation.z = w; x = nx; y = ny; w += 0.24;
    }
    for (const [i, f] of ['#d83a3a', '#d08a3a', '#3a9ad8'].entries()) {
      const a = K.box(0.0018, 0.016, 0.0018, K.glow(f), 0, -0.044, 0, cable); a.visible = false; veins.push([a, i - 1]);
    }
  }

  const c0Led = new THREE.Color('#5c84ff'), cOld = new THREE.Color('#8a7e5a');
  const lit = tl => tOff == null ? 1 : 1 - K.win(tl, tOff, tOff + 0.3);
  let kLast = -1;
  function set(tl) {
    ui.draw(tOff != null && tl >= tOff + 0.12 ? tOff - 0.001 : tl);   // after switching off: the last frame as an afterimage
    ledM.color.set(tl < tw ? c0Led : ui.accent).multiplyScalar(tl < tw ? 0.35 : 0.6 + 0.4 * Math.abs(Math.sin((tl - tw) * 6)));
    const a = lit(tl);
    if (old) {
      const k = Math.round(gradient(o.scratches ?? 1, tl, K) * 24) / 24;
      if (k !== kLast) {
        oldCasing(oldC, k, K.hash); oldGlass(glassC, k, K.hash); oldTex.needsUpdate = glassTex.needsUpdate = true; kLast = k;
      }
    }
    if (tOff != null && tl >= tOff) {   // the screen collapses to a bright line and goes out (painted in the canvas)
      const d = tl - tOff, c = ui.canvas.getContext('2d'), W = ui.W, H = ui.H;
      const h = Math.max(4, H * (1 - K.win(d, 0, 0.12))), w = W * (1 - K.win(d, 0.12, 0.3));
      c.fillStyle = '#020308'; c.fillRect(0, 0, W, (H - h) / 2); c.fillRect(0, (H + h) / 2, W, H);
      if (d >= 0.12) {   // dark glass: afterimage, pixel noise, reflection of the room light
        c.fillStyle = 'rgba(4,5,12,0.86)'; c.fillRect(0, 0, W, H);
        for (let i = 0; i < 220; i++) {
          const q = K.hash(i * 3.7 + Math.floor(tl * 8) * 0.13);
          const x = Math.floor(K.hash(i * 1.3) * W / 4) * 4, y = Math.floor(K.hash(i * 2.9) * H / 4) * 4;
          P(c, `rgba(150,160,200,${0.05 + 0.1 * q})`, x, y, 4, 4);
        }
        const sp = o.mirror ?? (gold ? '255,226,160' : '170,190,255');
        for (let y = 0; y < H; y += 4) P(c, `rgba(${sp},0.16)`, -60 + y * 0.55, y, 70, 4);
        for (let y = 0; y < H; y += 4) P(c, `rgba(${sp},0.08)`, 30 + y * 0.55, y, 22, 4);
        c.fillStyle = `rgba(255,255,255,${1 - K.win(d, 0.2, 0.3)})`; c.fillRect((W - w) / 2, H / 2 - 2, w, 4);
      }
      else { c.fillStyle = `rgba(255,255,255,${0.6 * K.win(d, 0, 0.12)})`; c.fillRect(0, (H - h) / 2, W, h); }
      ui.tex.needsUpdate = true;
      ledM.color.multiplyScalar(a);
      if (crackM) crackM.opacity = 0.4 + 0.6 * a;
    }
    if (edgeM) edgeM.color.set('#ffd24a').multiplyScalar((0.85 + 0.15 * Math.sin(tl * 3)) * (0.35 + 0.65 * a));   // afterglow
    if (gold) casing.emissive.set('#4a3206').multiplyScalar(0.8 + 0.2 * a);
    if (rearC) { goldRear(rearC, tl); rearTex.needsUpdate = true; }
    if (irisM) irisM.color.set(PINK).multiplyScalar(0.75 + 0.25 * Math.sin(tl * 4));
    if (pointM) {
      const d = tl - tCamera, bl = d >= 0 && d < 0.6 ? Math.abs(Math.sin(d * Math.PI / 0.3)) : 0;
      pointM.color.set(PINK).multiplyScalar(0.35 + 0.9 * bl);
      pointB.material.opacity = 0.15 + 0.7 * bl;
    }
    if (cable) {
      const k = gradient(o.cable, tl, K);
      tear.scale.y = 1 - 0.75 * k;
      tear.material.color.set('#cfd4de').lerp(cOld, 0.6 * k);
      for (const [vein, i] of veins) {
        vein.visible = k > 0.15;
        vein.position.set(i * 0.0025 * (1 + 2.5 * k), -0.044, 0); vein.rotation.z = -i * 0.35 * k;
      }
    }
  }
  return { g: device, set, lit, ui, tw, parts: { phone, screen, lens, cable } };
}

export default function (ctx) {
  const { g, THREE, K, opt } = ctx;
  const kind = opt.kind ?? 'message';
  const tw = opt.word ? ctx.word(opt.word) : ctx.duration * 0.4;
  const G = phoneDevice(ctx, { ...opt, kind, tw }), { ui } = G, phone = G.parts.phone, screen = G.parts.screen;
  if (opt.lying) return lying(ctx, G, tw);
  const lamb = c => new THREE.MeshLambertMaterial({ color: c });

  // the whole piece (hand + phone) in one group, tilted back slightly towards the camera
  const piece = new THREE.Group(); piece.position.set(0, 1.1, 0); g.add(piece);
  piece.add(G.g);
  // hand: palm at the back, four finger blocks on the right around the edge, thumb at the front left, wrist, sleeve
  const hand = new THREE.Group(); hand.name = 'hand'; piece.add(hand);
  const skin = lamb(opt.skin ?? '#e2b48e');
  K.box(0.15, 0.17, 0.05, skin, 0.005, -0.075, -0.039, hand);
  for (let i = 0; i < 4; i++) K.box(0.036, 0.034, 0.056, skin, 0.106, -0.012 - i * 0.04, -0.006, hand);
  K.box(0.05, 0.09, 0.06, skin, -0.113, -0.115, -0.014, hand);                      // ball of the thumb on the left
  const thumb = K.box(0.038, 0.085, 0.034, skin, -0.09, -0.07, 0.0335, hand);       // the thumb lies on the front edge
  thumb.rotation.z = -0.42;
  // forearm (skin) and sleeve run out of the frame towards the bottom left back
  const arm = new THREE.Group(); arm.position.set(0, -0.15, -0.045); arm.rotation.set(0.75, 0, -0.3); hand.add(arm);
  K.box(0.11, 0.16, 0.085, skin, 0, -0.07, 0, arm);
  K.box(0.16, 0.42, 0.17, lamb(opt.sleeve ?? '#2c4fa0'), 0, -0.34, 0, arm);
  // light: the screen shines forward onto thumb and fingers, a light patch behind, dust
  // light color after the word: the accent, except green (it turns skin olive), then a light screen blue
  const c0 = new THREE.Color(opt.light ?? (opt.hull === 'gold' ? '#ffb43a' : '#5c84ff')), cf = new THREE.Color();
  const c1 = new THREE.Color(opt.lightAfter ?? (ui.accent === ctx.style.COLORS.win ? '#9fc0ff' : ui.accent));
  const light = new THREE.PointLight(c0, 0.35, 1.2, 1.2); light.position.set(0, 0.02, 0.4); piece.add(light);
  const patch = lightSpot('#3348d8', 1.6, 1.6, 0.5); patch.position.set(0.05, 1.15, -0.7); g.add(patch);
  const dust = K.dust(40, 0.012, [1.2, 1.0, 0.8]); dust.position.set(0, 0.6, -0.2); g.add(dust);
  if (ctx.light) ctx.light.warm.intensity *= 0.8;

  // vibration: briefly on the word; for a call again every 1.1 s
  const hum = tl => {
    if (tl < tw) return 0;
    const d = kind === 'call' ? (tl - tw) % 1.1 : tl - tw;
    return d < 0.5 ? Math.sin(d * 75) * Math.exp(-d * 5) : 0;
  };

  return {
    hero: phone,
    parts: { phone, hand, screen, lens: G.parts.lens, cable: G.parts.cable },
    camera: { kind: 'close', side: 12, height: 10 },
    floor: false,
    anim(tl) {
      G.set(tl);
      const k = tl < tw ? 0 : K.ease(K.win(tl, tw, tw + 0.15)), pk = tl >= tw ? Math.exp(-(tl - tw) * 5) : 0, b = hum(tl);
      piece.rotation.set(-0.16 + 0.012 * Math.sin(tl * 1.3), 0.05 * Math.sin(tl * 0.7), -0.07 + 0.03 * b);
      piece.position.set(0.006 * b, 1.1 + 0.005 * Math.sin(tl * 1.7), 0);
      cf.copy(c0).lerp(c1, k);
      light.color.copy(cf); light.intensity = 0.35 * (1 + 0.6 * pk) * G.lit(tl);
      if (tl >= tw) ctx.flash((opt.flash ?? 0.06) * Math.exp(-(tl - tw) * 9));
    },
  };
}

// lying: the phone flat on a table top, screen up, screen light on the top; vibrates = hops
function lying(ctx, G, tw) {
  const { g, THREE, K, opt } = ctx;
  const { ui } = G, device = G.g, phone = G.parts.phone, gold = opt.hull === 'gold', y0 = 0.75;
  let area = null;
  if (opt.area !== false) {
    const wood = woodTex(); wood.repeat.set(1.2, 0.8);
    const fM = new THREE.MeshLambertMaterial({ color: opt.area ?? (gold ? '#5c6178' : '#c4cbe6'), map: wood });   // gold: darker
    area = K.box(0.9, 0.04, 0.6, fM, 0, y0 - 0.02, 0, g);
    area.name = 'area';
  }
  const yL = y0 + (opt.hull === 'old' || gold ? 0.0186 : 0.0115);   // lies on the back side or on the camera block
  const placement = new THREE.Group(); placement.position.set(0, yL, 0); placement.rotation.y = opt.rotation ?? 0.3; g.add(placement);
  placement.add(device); device.rotation.x = -Math.PI / 2 + (opt.tilt ?? 0);
  K.contact(0.24, 0.4, placement, 0, 0).position.y = y0 + 0.002 - yL;
  // screen light: a point light above the screen, a light patch on the top
  const c0 = new THREE.Color(opt.light ?? (gold ? '#ffb43a' : '#5c84ff'));
  const c1 = new THREE.Color(opt.lightAfter ?? (ui.accent === ctx.style.COLORS.win ? '#9fc0ff' : ui.accent)), cf = new THREE.Color();
  const light = new THREE.PointLight(c0, 0.4, 1.0, 1.2); light.position.set(0, 0.18, 0.02); placement.add(light);
  const patch = lightSpot(gold ? '#ffb43a' : '#3348d8', 0.6, 0.75, 0.35);
  patch.rotation.x = -Math.PI / 2; patch.position.set(0, y0 + 0.003 - yL, 0); placement.add(patch);
  const dust = K.dust(30, 0.01, [0.9, 0.6, 0.6]); dust.position.set(0, y0, -0.1); g.add(dust);
  if (ctx.light) ctx.light.warm.intensity *= 0.8;
  const tv = opt.vibrates === true ? tw : typeof opt.vibrates === 'number' ? opt.vibrates : null;
  return {
    hero: phone,
    parts: { phone, screen: G.parts.screen, lens: G.parts.lens, cable: G.parts.cable, area },
    camera: { kind: 'close', side: 15, height: 40 },
    floor: false,
    anim(tl) {
      G.set(tl);
      // vibrating: three short bumps, the phone hops and wanders a bit
      let hop = 0, turn = 0, path = 0;
      if (tv != null && tl >= tv) {
        const d = tl - tv;
        if (d < 1.2) {
          const s = (d % 0.4) < 0.25 ? 1 : 0;
          hop = s * Math.abs(Math.sin(d * 55)) * 0.007; turn = s * Math.sin(d * 70) * 0.025;
        }
        path = 0.02 * K.easeOut(K.win(d, 0, 1.2));
      }
      placement.position.set(path, yL + hop, 0); device.rotation.z = turn;
      const k = tl < tw ? 0 : K.ease(K.win(tl, tw, tw + 0.15)), pk = tl >= tw ? Math.exp(-(tl - tw) * 5) : 0, a = G.lit(tl);
      cf.copy(c0).lerp(c1, k); light.color.copy(cf);
      if (gold) {   // a warm spot stays on the gold even when the screen is off; it moves slightly
        light.color.copy(c0); light.intensity = 0.4 * (1 + 0.6 * pk) * (0.6 + 0.4 * a);
        light.position.set(0.07 * Math.sin(tl * 1.3), 0.18, 0.02 + 0.05 * Math.cos(tl * 1.3));
        patch.material.opacity = 0.22 * (0.5 + 0.5 * a);
      } else { light.intensity = 0.4 * (1 + 0.6 * pk) * a; patch.material.opacity = 0.35 * (0.15 + 0.85 * a); }
      if (tl >= tw && opt.flash !== 0) ctx.flash((opt.flash ?? 0.05) * Math.exp(-(tl - tw) * 9));
    },
  };
}
