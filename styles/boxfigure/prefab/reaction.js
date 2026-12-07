// Prefab boxfigure: reaction. Big face, expression A -> B on a word, screen light from the front, the light changes too.
// opt: { word, from: 'tired', to: 'shock', light: '#8fb8ff', lightAfter: '#ffd27a', flash: 0.12, gaze: [y, x],
//        figure: { color, hair, skin, hairdo, headphones, seed }, sfx: 'pop' }
// Events: the face changes expression, the head jolts, the light changes color, a short flash.
// Camera suggestion: face. Parts: figure, head.
import { figure } from '/workshop/engine/figure4.js';

export default function (ctx) {
  const { g, opt, THREE } = ctx;
  const P = figure({ seed: 3, ...(opt.figure || {}), style: ctx.style.FIGURE });
  g.add(P.g);
  const from = opt.from ?? 'tired', to = opt.to ?? 'shock';
  const tw = opt.word ? ctx.word(opt.word) : ctx.duration * 0.4;
  if (opt.sfx !== false) ctx.sfx(opt.sfx ?? 'pop', tw);
  // warm light on the face (full style light), blue screen light only as a fill from the front below,
  // a bright glow on the word. Behind it a dark room with a few blurry lights instead of an empty gradient.
  const c0 = new THREE.Color(opt.light ?? '#4f86ff'), c1 = new THREE.Color(opt.lightAfter ?? opt.light ?? '#9cc4ff');
  const screen = new THREE.PointLight(c0, 1.8, 3.5, 1.2);
  screen.position.set(0.05, 1.2, 1.0);
  g.add(screen);
  const wall = ctx.K.box(6, 4, 0.1, ctx.K.mat('#0d1128'), 0, 1.6, -2.6, g);
  wall.userData.noDepth = true;
  const lights = [['#ffb24a', -0.75, 1.95], ['#5f8cff', 0.8, 1.75], ['#b05cff', 0.45, 2.15], ['#ffd27a', -0.6, 1.35], ['#4fd0ff', 0.9, 1.3]];
  for (const [f, x, y] of lights) { const b = ctx.K.blob(f, 0.55, 0.32); b.position.set(x, y, -2.4); g.add(b); }
  const patch = ctx.K.blob('#3a4cff', 2.2, 0.22);
  patch.position.set(0.2, 1.7, -1.4);
  g.add(patch);
  return {
    hero: P.head,
    parts: { figure: P.g, head: P.head },
    camera: { kind: 'face' },
    anim(tl) {
      P.sitAtDesk();
      P.reaction(tl, tw, from, to);
      P.rest(tl, { gaze: opt.gaze });
      const k = tl < tw ? 0 : Math.min(1, (tl - tw) / 0.12);
      screen.color.copy(c0).lerp(c1, k);
      screen.intensity = 1.8 * (1 + 0.6 * k) + 1.0 * (tl >= tw ? Math.exp(-(tl - tw) * 5) : 0);
      if (tl >= tw) ctx.flash((opt.flash ?? 0.12) * Math.exp(-(tl - tw) * 9));
    },
  };
}
