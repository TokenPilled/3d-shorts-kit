// Prefab boxfigure: screen. A monitor in the dark, big in the frame, surface from _ui.js, screen light falls on the table and keyboard.
// opt: { word, kind: 'reel' | 'profile' | 'items' | 'progress' | 'notice' | 'search' | 'chart' | 'offers' ...,
//        ui: { fields of the kind }, light: '#5c84ff', sfx (name or false), flash: 0.08 }
// Events: on the word the reel locks in, the notice pops, the bar is full ...;
//             screen light, light spot and LED change to the accent color.
// Camera suggestion: detail (the screen fills the width). Parts: monitor (group), screen (picture area).
import { surface, woodTex, wallMat, lightSpot } from './_ui.js';

export default function (ctx) {
  const { g, THREE, K, opt } = ctx;
  const tw = opt.word ? ctx.word(opt.word) : ctx.duration * 0.4;
  const ui = surface(opt.kind ?? 'reel', { ...(opt.ui || {}), tw, colors: ctx.style.COLORS });
  if (opt.sfx !== false) ctx.sfx(opt.sfx ?? ui.sfx, tw);
  const lamb = (c, map) => new THREE.MeshLambertMaterial({ color: c, map });

  // table (top edge 0.775) made of dark boards
  const wood = woodTex(); wood.repeat.set(2, 1.2);
  K.box(2.2, 0.05, 1.1, lamb('#6c7290', wood), 0, 0.75, 0.12, g);
  // monitor: foot, neck, head with frame, back part, picture area
  const mon = new THREE.Group(); mon.name = 'monitor'; mon.position.set(0, 0.775, -0.12); g.add(mon);
  const dark = lamb('#161a28'), rim = lamb('#1d2233');
  K.box(0.36, 0.02, 0.24, dark, 0, 0.011, 0, mon);
  K.box(0.07, 0.22, 0.04, dark, 0, 0.13, -0.06, mon);
  const head = new THREE.Group(); head.position.set(0, 0.49, 0); head.rotation.x = -0.05; mon.add(head);
  K.box(1.04, 0.62, 0.05, rim, 0, 0, 0, head);
  K.box(0.62, 0.34, 0.06, dark, 0, 0.02, -0.056, head);
  const screenM = new THREE.MeshBasicMaterial({ map: ui.tex, toneMapped: false, color: '#d8dce6' });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.54), screenM);
  screen.position.set(0, 0.02, 0.0265); screen.name = 'screen'; head.add(screen);
  K.FRAME.texts.push(screen);
  // glowing accent: light edge at the bottom of the frame and a status LED (own materials, they get recolored)
  const edgeM = K.glow('#5c84ff'), ledM = K.glow('#5c84ff');
  K.box(0.7, 0.007, 0.005, edgeM, -0.06, -0.293, 0.0276, head);
  K.box(0.022, 0.012, 0.005, ledM, 0.47, -0.293, 0.0276, head);
  // keyboard with keys, mouse, red cup
  K.box(0.64, 0.03, 0.2, lamb('#141829'), 0, 0.791, 0.4, g);
  const keys = new THREE.InstancedMesh(new THREE.BoxGeometry(0.032, 0.012, 0.034), lamb('#262d48'), 60), M4 = new THREE.Matrix4();
  for (let i = 0; i < 60; i++) {
    M4.makeTranslation((i % 15 - 7) * 0.04, 0.8125, 0.4 + (Math.floor(i / 15) - 1.5) * 0.042); keys.setMatrixAt(i, M4);
  }
  g.add(keys);
  K.box(0.06, 0.03, 0.1, lamb('#141829'), 0.44, 0.791, 0.4, g);
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.11, 14), lamb('#b3242f'));
  cup.position.set(-0.66, 0.831, 0.24); g.add(cup);
  // wall in the dark, glow behind the monitor, dust
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(7, 4), wallMat()); wall.position.set(0, 1.6, -0.8); g.add(wall);
  const sheen = lightSpot('#3a5cff', 3.2, 2.2, 0.45); sheen.position.set(0, 1.3, -0.79); g.add(sheen);
  const dust = K.dust(50, 0.025, [2.6, 1.6, 1.4]); dust.position.set(0, 0.7, 0.2); g.add(dust);
  // screen light: point light in front of the screen and a light patch on the table
  const c0 = new THREE.Color(opt.light ?? '#5c84ff'), c1 = new THREE.Color(ui.accent), cf = new THREE.Color();
  const light = new THREE.PointLight(c0, 2.4, 2.6, 1.4); light.position.set(0, 1.2, 0.25); g.add(light);
  const patch = lightSpot(c0, 1.5, 0.9, 0.3); patch.rotation.x = -Math.PI / 2; patch.position.set(0, 0.778, 0.2); g.add(patch);
  if (ctx.light) ctx.light.warm.intensity *= 0.5;

  return {
    hero: head,
    parts: { monitor: mon, screen },
    camera: { kind: 'detail', side: 8, height: 6 },
    anim(tl) {
      ui.draw(tl);
      const k = tl < tw ? 0 : K.ease(K.win(tl, tw, tw + 0.15)), pk = tl >= tw ? Math.exp(-(tl - tw) * 5) : 0;
      cf.copy(c0).lerp(c1, k);   // screen light becomes the accent color
      light.color.copy(cf); light.intensity = 2.4 * (1 + 0.7 * pk);
      patch.material.color.copy(cf); patch.material.opacity = 0.22 + 0.2 * pk;
      edgeM.color.copy(c0).lerp(c1, k);
      ledM.color.copy(k ? c1 : c0).multiplyScalar(k ? 1 : 0.5 + 0.5 * (Math.floor(tl * 4) % 2));   // blinks, then steady in the accent color
      if (tl >= tw) ctx.flash((opt.flash ?? 0.08) * Math.exp(-(tl - tw) * 9));
    },
  };
}
