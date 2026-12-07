// Prefab boxfigure: main figure at the desk. Figure (figure4) with monitor, keyboard, mouse, cup, chair; a room corner in the dark.
// opt: { word, event: 'taps' | 'clicks' | 'leans' | 'startles', kind: monitor surface from _ui.js ('profile'), ui: { fields },
//        camera: 'overShoulder' | 'close' | 'face', from, to (expression), figure: { color, hair, ... }, light, sfx, flash: 0.08 }
// Events: on the word a keystroke / click / leaning back / startling, expression from -> to, monitor event, the screen light changes.
// Camera: overShoulder (right shoulder, target monitor), opt.camera 'close' | 'face'. Parts: figure (hero), head, monitor, screen.
import { figure } from '/workshop/engine/figure4.js';
import { surface, woodTex, wallMat, lightSpot } from './_ui.js';

// wall decoration as a canvas (flat on the wall, only visible from the front)
function posterTex(THREE, K) {
  const cv = document.createElement('canvas'); cv.width = 96; cv.height = 128; const c = cv.getContext('2d');
  c.fillStyle = '#141a33'; c.fillRect(0, 0, 96, 128);
  const three = (f, p) => { c.fillStyle = f; c.beginPath(); c.moveTo(...p[0]); c.lineTo(...p[1]); c.lineTo(...p[2]); c.fill(); };
  three('#d6347a', [[14, 18], [62, 30], [30, 84]]); three('#5bd35b', [[52, 12], [84, 20], [44, 70]]);
  three('#ff8a2a', [[34, 60], [76, 54], [52, 108]]);
  c.fillStyle = '#e8ecf7'; for (let i = 0; i < 4; i++) c.fillRect(30 + i * 10, 112, 6, 6);
  c.strokeStyle = '#2f3b5c'; c.lineWidth = 4; c.strokeRect(2, 2, 92, 124);
  return K.canvasTex(cv);
}
function shelfTex(K) {
  const cv = document.createElement('canvas'); cv.width = 160; cv.height = 64; const c = cv.getContext('2d');
  c.clearRect(0, 0, 160, 64);
  const f = ['#3a2c5a', '#24406a', '#5a2a34', '#2f4a3a', '#46385e', '#2a3458'];
  for (let i = 0, x = 8; i < 9; i++) {   // book spines
    const w = 7 + (i * 5) % 6, h = 26 + (i * 7) % 14;
    c.fillStyle = f[i % f.length]; c.fillRect(x, 50 - h, w, h); x += w + 2;
  }
  c.fillStyle = '#3c3048'; c.fillRect(104, 32, 30, 18);
  c.fillStyle = '#2a2f45'; c.fillRect(0, 50, 160, 6);
  return K.canvasTex(cv);
}

export default function (ctx) {
  const { g, THREE, K, opt } = ctx;
  const event = opt.event ?? 'taps';
  const EXPR_PAIRS = { taps: ['calm', 'calm'], clicks: ['calm', 'joy'], leans: ['calm', 'proud'], startles: ['tired', 'shock'] };
  if (!EXPR_PAIRS[event]) throw new Error(`Event "${event}" does not exist (${Object.keys(EXPR_PAIRS).join(', ')})`);
  const from = opt.from ?? EXPR_PAIRS[event][0], to = opt.to ?? EXPR_PAIRS[event][1];
  const tw = opt.word ? ctx.word(opt.word) : ctx.duration * 0.4;
  const ui = surface(opt.kind ?? 'profile', { ...(opt.ui || {}), tw, colors: ctx.style.COLORS });
  if (event === 'taps' || event === 'clicks') ctx.sfx('click', tw);
  if (opt.sfx !== false) ctx.sfx(opt.sfx ?? ui.sfx, tw + 0.06);
  const lamb = (c, map) => new THREE.MeshLambertMaterial({ color: c, map });

  // ---------- Figure and measures: table and mouse follow the hands (measured, not guessed) ----------
  const P = figure({ seed: 3, ...(opt.figure || {}), style: ctx.style.FIGURE });
  g.add(P.g);
  const TOP = 0.8, REACH = 0.5, KZ = 0.3, DIP = 0.03;   // KZ: shoulder outwards to the mouse, DIP: keystroke depth when typing
  const mesh = (grp, name) => { let r = null; grp.traverse(m => { if (!r && m.userData.bodypart === name) r = m; }); return r; };
  const handL = mesh(P.armL.hand, 'hand'), handR = mesh(P.armR.hand, 'hand');
  const armL = mesh(P.armL.el, 'forearm'), armR = mesh(P.armR.el, 'forearm');
  const corners = items => {
    P.g.updateMatrixWorld(true);
    const out = [];
    for (const m of items) {
      m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox;
      for (let i = 0; i < 8; i++) {
        const p = new THREE.Vector3(i & 1 ? b.max.x : b.min.x, i & 2 ? b.max.y : b.min.y, i & 4 ? b.max.z : b.min.z);
        out.push(p.applyMatrix4(m.matrixWorld));
      }
    }
    return out;
  };
  const min = (l, a) => Math.min(...l.map(p => p[a])), max = (l, a) => Math.max(...l.map(p => p[a]));
  P.sitAtDesk(TOP, REACH);
  const hRest = corners([handL, handR]), uRest = corners([armL, armR]);
  P.armL.el.rotation.x = P.armR.el.rotation.x = P.deskEl + DIP;
  const hDip = corners([handL, handR]);
  P.sitAtDesk(TOP, REACH); P.armR.sh.rotation.z = KZ;
  const hMouse = corners([handR]), uMouse = corners([armR]);
  P.sitAtDesk(TOP, REACH);
  const KT = Math.min(min(hRest, 'y'), min(hDip, 'y')) - 0.003;      // top edge of the keys
  const DT = KT - 0.032;                                              // table top
  const under = [...uRest, ...uMouse].filter(p => p.y < DT + 0.004);
  const front = Math.max(0.3, under.length ? max(under, 'z') + 0.012 : 0);   // table edge in front of the forearms
  const tz = Math.max(front + 0.11, (min(hRest, 'z') + max(hRest, 'z')) / 2);   // keyboard center
  const mx = (min(hMouse, 'x') + max(hMouse, 'x')) / 2, mz = Math.max(front + 0.07, (min(hMouse, 'z') + max(hMouse, 'z')) / 2);
  const mTop = min(hMouse, 'y') - 0.003;

  // ---------- Table, keyboard, mouse, cup ----------
  const depth = 0.82, tm = front + depth / 2;
  const wood = woodTex(); wood.repeat.set(1.6, 0.8);
  K.box(1.8, 0.04, depth, lamb('#6c7290', wood), 0, DT - 0.02, tm, g).userData.contactOk = true;
  for (const s of [-1, 1]) K.box(0.05, DT - 0.04, depth * 0.85, lamb('#151a28'), s * 0.84, (DT - 0.04) / 2, tm, g).userData.contactOk = true;
  const kw = Math.min(0.92, 2 * (mx - 0.07) - 0.02);
  K.box(kw, 0.02, 0.2, lamb('#141829'), 0, DT + 0.01, tz, g).userData.contactOk = true;
  const nx = Math.floor(kw / 0.042), keys = new THREE.InstancedMesh(new THREE.BoxGeometry(0.034, 0.012, 0.036), lamb('#262d48'), nx * 4);
  const M4 = new THREE.Matrix4();
  for (let i = 0; i < nx * 4; i++) {
    M4.makeTranslation((i % nx - (nx - 1) / 2) * 0.042, DT + 0.026, tz + (Math.floor(i / nx) - 1.5) * 0.044); keys.setMatrixAt(i, M4);
  }
  g.add(keys);
  K.box(0.07, mTop - DT, 0.11, lamb('#141829'), mx, (mTop + DT) / 2, mz, g).userData.contactOk = true;
  K.box(0.005, 0.004, 0.035, K.glow('#7fd0ff'), mx, mTop + 0.002, mz - 0.02, g);   // light streak on the mouse
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.12, 14), lamb('#b3242f'));
  cup.position.set(0.66, DT + 0.061, front + 0.3); g.add(cup);

  // ---------- Monitor (looks at the figure, i.e. towards -Z) ----------
  const mon = new THREE.Group(); mon.name = 'monitor'; mon.position.set(0, DT, front + 0.68); mon.rotation.y = Math.PI; g.add(mon);
  const dark = lamb('#161a28');
  K.box(0.34, 0.02, 0.22, dark, 0, 0.011, 0, mon);
  K.box(0.07, 0.14, 0.04, dark, 0, 0.09, -0.06, mon);
  const monHead = new THREE.Group(); monHead.position.set(0, 0.29, 0); monHead.rotation.x = -0.06; mon.add(monHead);
  K.box(0.84, 0.5, 0.045, lamb('#1d2233'), 0, 0, 0, monHead);
  K.box(0.54, 0.28, 0.05, dark, 0, 0.03, -0.048, monHead);
  const screenM = new THREE.MeshBasicMaterial({ map: ui.tex, toneMapped: false, color: '#d8dce6' });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.44), screenM);
  screen.position.set(0, 0.02, 0.024); screen.name = 'screen'; monHead.add(screen);
  K.FRAME.texts.push(screen);
  const edgeM = K.glow('#5c84ff'), ledM = K.glow('#5c84ff');
  K.box(0.58, 0.006, 0.005, edgeM, -0.05, -0.234, 0.025, monHead);
  K.box(0.02, 0.01, 0.005, ledM, 0.38, -0.234, 0.025, monHead);

  // ---------- Chair (seat under the thighs, the backrest tilts along when leaning back) ----------
  const chairM = lamb('#1a1d2c'), footM = lamb('#0e1018');
  K.box(0.52, 0.07, 0.5, chairM, 0, 0.34, 0.08, g).userData.contactOk = true;
  K.box(0.07, 0.28, 0.07, footM, 0, 0.165, 0.05, g).userData.contactOk = true;
  for (let i = 0; i < 5; i++) {   // foot cross
    const f = K.box(0.3, 0.03, 0.05, footM, 0, 0.02, 0.05, g); f.rotation.y = i / 5 * Math.PI * 2; f.translateX(0.15); f.userData.contactOk = true;
  }
  const backrest = new THREE.Group(); backrest.position.set(0, 0.38, -0.28); backrest.userData.contactOk = true; g.add(backrest);
  K.box(0.5, 0.55, 0.07, chairM, 0, 0.3, -0.07, backrest);
  K.box(0.07, 0.5, 0.072, lamb('#7a2a3a'), -0.15, 0.3, -0.07, backrest); K.box(0.07, 0.5, 0.072, lamb('#7a2a3a'), 0.15, 0.3, -0.07, backrest);

  // ---------- Room corner in the dark: walls only visible from the inside (a camera from outside sees through) ----------
  ctx.floor({ c1: '#141a36', c2: '#10152c' });
  const zw = front + 1.25;   // wall behind the monitor
  const wall = (w, h, x, y, z, ry) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat()); m.position.set(x, y, z); m.rotation.y = ry; g.add(m); return m;
  };
  wall(5, 3.2, 0, 1.6, zw, Math.PI);          // in front of the figure (visible over the shoulder)
  wall(5, 3.2, 0, 1.6, -1.25, 0);             // behind the figure (visible from the front)
  wall(4, 3.2, -1.6, 1.6, (zw - 1.25) / 2, Math.PI / 2);   // left
  const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.64), lamb('#c8cce0', posterTex(THREE, K)));
  poster.position.set(0.55, 1.55, zw - 0.01); poster.rotation.y = Math.PI; g.add(poster);
  const shelf = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.4), new THREE.MeshLambertMaterial({ map: shelfTex(K), transparent: true }));
  shelf.position.set(0.85, 1.25, -1.24); g.add(shelf);
  const sheen = lightSpot('#3a5cff', 2.6, 1.8, 0.4); sheen.position.set(0, 1.3, zw - 0.02); sheen.rotation.y = Math.PI; g.add(sheen);
  const sheen2 = lightSpot('#3a4cff', 2.4, 2.0, 0.3); sheen2.position.set(0.2, 1.6, -1.23); g.add(sheen2);
  const dust = K.dust(60, 0.022, [2.6, 1.8, 2.2]); dust.position.set(0, 0.6, 0.4); g.add(dust);

  // ---------- Screen light: on face, hands and table ----------
  const c0 = new THREE.Color(opt.light ?? '#5c84ff'), cf = new THREE.Color();
  const c1 = new THREE.Color(opt.lightAfter ?? (ui.accent === ctx.style.COLORS.win ? '#9fc0ff' : ui.accent));
  const cA = new THREE.Color(ui.accent);
  const light = new THREE.PointLight(c0, 1.6, 2.6, 1.3); light.position.set(0, DT + 0.33, front + 0.55); g.add(light);
  const patch = lightSpot(c0, 1.4, 0.7, 0.25);
  patch.rotation.x = -Math.PI / 2; patch.position.set(0, DT + 0.002, front + 0.3); g.add(patch);
  if (ctx.light) ctx.light.warm.intensity *= 0.6;

  // ---------- Posture per event ----------
  const CROSSED = { L: { sh: [-0.6, 0, 0.42], el: [-1.65, 0, 0.35] }, R: { sh: [-0.55, 0, -0.42], el: [-1.75, 0, -0.35] } };
  const mix = (A, Z, k) => {   // blend arm A from the desk posture to posture Z
    for (const t of ['sh', 'el']) for (const [i, a] of ['x', 'y', 'z'].entries()) A[t].rotation[a] += (Z[t][i] - A[t].rotation[a]) * k;
  };
  const camera = {
    overShoulder: { kind: 'overShoulder', over: P.g, target: monHead, side: 1, shoulder: 0.72, overHeight: 0.3, share: 0.6 },
    close: { kind: 'close', side: 24, height: 12 }, face: { kind: 'face' },
  }[opt.camera ?? 'overShoulder'];

  return {
    hero: P.g,
    parts: { figure: P.g, head: P.head, monitor: mon, screen },
    camera,
    anim(tl) {
      ui.draw(tl);
      const afterW = tl >= tw, d = tl - tw;
      P.sitAtDesk(TOP, REACH);
      let lean = 0;
      if (event === 'taps') {
        const k = afterW ? 0 : 1;   // types until the word, then one strong keystroke on the right
        P.armL.el.rotation.x = P.deskEl + DIP * k * Math.max(0, Math.sin(tl * 17));
        P.armR.el.rotation.x = P.deskEl + DIP * k * Math.max(0, Math.sin(tl * 17 + 2.2));
        if (afterW && d < 0.25) P.armR.el.rotation.x = P.deskEl + DIP * Math.sin(Math.PI * d / 0.25);
      } else if (event === 'clicks') {
        P.armR.sh.rotation.z = KZ;
        P.armR.el.rotation.x = P.deskEl + (afterW && d < 0.12 ? DIP * 0.5 : 0);
      } else if (event === 'leans') {
        const k = afterW ? K.ease(K.win(tl, tw, tw + 0.55)) : 0;
        P.armL.el.rotation.x = P.deskEl + DIP * (1 - k) * Math.max(0, Math.sin(tl * 17));
        P.armR.el.rotation.x = P.deskEl + DIP * (1 - k) * Math.max(0, Math.sin(tl * 17 + 2.2));
        mix(P.armL, CROSSED.L, k); mix(P.armR, CROSSED.R, k);
        lean = 0.2 * k;
      } else if (event === 'startles') {
        // tired slow typing, on the word a jolt backwards, hands up, then halfway back
        const s = afterW ? Math.min(1, d / 0.08) * (0.55 + 0.45 * Math.exp(-d * 4)) : 0;
        P.armL.el.rotation.x = P.deskEl + DIP * (1 - s) * Math.max(0, Math.sin(tl * 9));
        P.armR.el.rotation.x = P.deskEl + DIP * (1 - s) * Math.max(0, Math.sin(tl * 9 + 2.2));
        for (const A of [P.armL, P.armR]) { A.sh.rotation.x -= 0.35 * s; A.el.rotation.x -= 0.5 * s; }
        lean = 0.14 * s;
        P.hips.position.y += 0.025 * s;
      }
      P.torso.rotation.x = -lean;
      backrest.rotation.x = -lean * 0.8;
      P.reaction(tl, tw, from, to);
      P.rest(tl, { gaze: [0, 0.12 - lean * 0.5], eyes: [0, 5] });
      // screen light
      const k = afterW ? K.ease(K.win(tl, tw, tw + 0.15)) : 0, pk = afterW ? Math.exp(-d * 5) : 0;
      cf.copy(c0).lerp(c1, 0.6 * k);   // face only half in the accent color
      light.color.copy(cf); light.intensity = 1.6 * (1 + 0.5 * pk);
      patch.material.color.copy(cf); patch.material.opacity = 0.25 + 0.2 * pk;
      edgeM.color.copy(c0).lerp(cA, k);
      ledM.color.set(afterW ? ui.accent : c0).multiplyScalar(afterW ? 1 : 0.5 + 0.5 * (Math.floor(tl * 4) % 2));
      if (afterW) ctx.flash((opt.flash ?? 0.08) * Math.exp(-d * 9));
    },
  };
}
