// Core of the workshop: renderer, post-processing, helpers, materials and decor.
// Shared by every film page and the acceptance page.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
export { THREE };

// ---------- Frame book: what the checks need to know per frame ----------
// hero: hero object of the current shot (set by camera() from s.hero), subtitle: the active subtitle block.
// checks.js reads "in frame, not occluded, big enough" and the subtitle size from it.
export const FRAME = {
  hero: null, subtitle: null,
  share: 0.6,        // the camera moves in until the hero fills 60 % of width or height (reference: median 65 %)
  shareMax: 0.85,    // and backs off when it fills more than 85 % (otherwise signs and frames get cut off)
  texts: [],          // areas with text (LED displays, screens): the subtitle moves out of their way
  topdown: 0.45,     // share of shots filmed automatically from diagonally above (25°) (reference: 45 % top-down)
  roll: 0.25,         // share of shots with 8–16° roll (reference: 25 %); never together with top-down (at most one automatic intervention)
  angle: null,       // { gaze, roll, total, interventions } of the current shot: how far the automatic camera turned the planned view
  kind: null,        // current camera template kind ('wide', 'close', 'detail', 'free', ...)
  warnings: null,    // per-shot camera/scene fallback warnings reported by checks.js
  loadError: null,   // set when a shot failed to load during resilient geometry checks
};
// Style presets for start({ style }), measured on the reference sheet:
// brightness median 0.13–0.16, 16–21 % almost black, shadows almost black-blue, saturation 0.50–0.60.
export const STYLES = {
  // Tuned only with `measure.py --frames` on a full set of check frames. The share "almost black"
  // depends almost only on whether the shadow floor (shadow color × strength, luma) is above the 0.04 threshold; the vignette
  // pushes it below that at the edges. #0a0a16 (luma 0.034) → 37 %, #0e0f20 (0.050) → 11–14 %, #0c0d1c (0.044) with vignette 0.7 → 18.5 %.
  // Then the hall and frames were brightened or dimmed: exposure 0.95 → 1.15, vignette 0.8 → brightness 0.133, almost black 17 %.
  // On the whole film (check_video.py) almost black was 2.7 points below the check frames (14.6 % instead of 17.3 %), hence shadow #0b0c1b: check frames 21 %.
  boxfigure: { saturation: 0.92, shadowColor: '#0e1126', shadowStrength: 0.85, exposure: 1.22, vignette: 0.48, bloomStrength: 0.45 },
};

// ---------- Helpers ----------
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, u) => a + (b - a) * u;
export const ease = u => (u = clamp(u), u < .5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
export const easeOut = u => 1 - Math.pow(1 - clamp(u), 3);
export const back = u => { u = clamp(u); const c = 1.9; return 1 + (c + 1) * Math.pow(u - 1, 3) + c * Math.pow(u - 1, 2); };
export const win = (t, a, b) => (isFinite(a) && isFinite(b) && b !== a ? clamp((t - a) / (b - a)) : t >= a ? 1 : 0);           // 0..1 between a and b
export const pulse = (t, a, d) => (t >= a && t < a + d) ? Math.sin(Math.PI * (t - a) / d) : 0;
export const hash = n => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
export const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function canvasTex(cv) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
  return t;
}
export const rrect = (ctx, x, y, w, h, r) => { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); };

// ---------- Renderer, scene, post-processing ----------
// start(cfg) creates everything. The exported variables are filled afterwards (ES modules bind live).
export let W, H, FPS, renderer, scene, cam, hud, hudCam, composer, bokeh, bloom, fin;
export function start(cfg0 = {}) {
  const cfg = { ...(STYLES[cfg0.style] || {}), ...cfg0 };
  const Q = new URLSearchParams(location.search);
  // override style values by address for tuning, without changing code: Q='?s_vignette=0.4&s_shadowColor=%23101024' (render.js reads process.env.Q)
  for (const [k, v] of Q) if (k.startsWith('s_')) cfg[k.slice(2)] = isNaN(+v) ? v : +v;
  const LIT = k => Q.get(k) !== '0' && cfg[k] !== false;
  W = cfg.W || 1920; H = cfg.H || 1080; FPS = Number(Q.get('fps') || cfg.fps || 30);
  renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setSize(W, H); renderer.setPixelRatio(1);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = cfg.exposure || 1.05;
  document.body.appendChild(renderer.domElement);
  scene = new THREE.Scene();
  scene.background = new THREE.Color(cfg.background || '#070a1c');
  if (cfg.fog !== false) scene.fog = new THREE.FogExp2(cfg.fogColor || '#0a0e26', cfg.fog || 0.045);
  cam = new THREE.PerspectiveCamera(35, W / H, 0.05, 200);
  hud = new THREE.Scene();
  hudCam = new THREE.OrthographicCamera(0, W, H, 0, -10, 10);
  const rt = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 });
  composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, cam));
  bokeh = LIT('dof') ? new BokehPass(scene, cam, { focus: 4, aperture: 0.003, maxblur: 0.007 }) : null;
  if (bokeh) composer.addPass(bokeh);
  const hudPass = new RenderPass(hud, hudCam); hudPass.clear = false; hudPass.clearDepth = true;
  // cfg.hudAfterBloom: draw subtitles and overlays after the bloom, so pure white does not glow
  if (!cfg.hudAfterBloom) composer.addPass(hudPass);
  bloom = LIT('bloom') ? new UnrealBloomPass(new THREE.Vector2(W / 2, H / 2), cfg.bloomStrength ?? 0.5, 0.45, cfg.bloomThreshold ?? 0.72) : null;
  if (bloom) composer.addPass(bloom);
  if (cfg.hudAfterBloom) composer.addPass(hudPass);
  composer.addPass(new OutputPass());
  // final pass: color fringes, vignette, saturation, shadow color, flash. NO film grain.
  fin = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uT: { value: 0 }, uCA: { value: cfg.fringe ?? 0.0006 }, uFlash: { value: 0 }, uTint: { value: new THREE.Color(0, 0, 0) },
      uSat: { value: cfg.saturation ?? 1 }, uShadow: { value: new THREE.Color().setStyle(cfg.shadowColor || '#000000', THREE.LinearSRGBColorSpace) }   /* the final pass works after OutputPass in sRGB; before, the color was linearized and arrived almost black */, uShadowK: { value: cfg.shadowStrength ?? 0 },
      uVig: { value: cfg.vignette ?? 0.62 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uT, uCA, uFlash, uSat, uShadowK, uVig; uniform vec3 uTint, uShadow; varying vec2 vUv;
      void main(){
        vec2 d = vUv - 0.5; float r2 = dot(d,d);
        vec2 o = d * uCA * (1.0 + 6.0 * r2);
        vec3 c = vec3(texture2D(tDiffuse, vUv + o).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - o).b);
        float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(vec3(l), c, uSat);                                        // saturation
        c *= 1.0 - smoothstep(0.18, 0.75, r2 * 1.6) * uVig;               // vignette before shadow lift so edges never crush to pitch black
        float lv = dot(c, vec3(0.2126, 0.7152, 0.0722));
        c = mix(c, max(c, uShadow), uShadowK * (1.0 - smoothstep(0.0, 0.25, lv)));   // shadows stay dark blue, never neutral black
        c += uTint; c += uFlash;
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  composer.addPass(fin);
}

// ---------- Materials and decor ----------
// ---------- Materials ----------
export const MATS = {};
export const mat = (c, e = 0) => MATS[c + '|' + e] ||= new THREE.MeshLambertMaterial({ color: c, emissive: new THREE.Color(c).multiplyScalar(e) });
export const glow = (c, op = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: op < 1, opacity: op, toneMapped: false });
export const boxGeo = new THREE.BoxGeometry(1, 1, 1);
const BOX_GEOS = {};
// Box helper with dimensions baked into cached BoxGeometry so later mesh.scale writes scale relative to (w, h, d).
export function box(w, h, d, m, x = 0, y = 0, z = 0, parent) {
  const key = `${w}|${h}|${d}`;
  const geo = BOX_GEOS[key] ||= new THREE.BoxGeometry(w, h, d);
  const b = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m);
  b.position.set(x, y, z);
  if (parent) parent.add(b);
  return b;
}

// light cone: additive cone with a gradient
export const coneTex = (() => { const cv = document.createElement('canvas'); cv.width = 4; cv.height = 128; const c = cv.getContext('2d');
  const g = c.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 4, 128); const t = new THREE.CanvasTexture(cv); return t; })();
export function lightCone(color, h, r, op = 0.12) {
  const geo = new THREE.CylinderGeometry(0.04, r, h, 24, 1, true); geo.translate(0, -h / 2, 0);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, map: coneTex, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: false }));
  m.userData.noDepth = true; m.userData.cone = true; return m;
}
// soft glow spot (bokeh ball, lamp glow)
export const blobTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d');
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 64); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(cv); })();
export function blob(color, size, op = 0.6) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ color, map: blobTex, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: false }));
  s.scale.set(size, size, 1); s.userData.noDepth = true; return s;
}
// contact shadow under figures and furniture
export const shadowTex = (() => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(0,0,0,0.75)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); })();
export function contact(w, d, parent, x = 0, z = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, 0.006, z); m.userData.noDepth = true; parent.add(m); return m;
}
// dust and stars
export function dust(n, size, spread, color = '#9fb4ff') {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = (hash(i + 1) - .5) * spread[0]; pos[i * 3 + 1] = hash(i + 7.3) * spread[1]; pos[i * 3 + 2] = (hash(i + 3.1) - .5) * spread[2]; }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size, map: blobTex, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
  p.userData.drift = true; p.userData.noDepth = true; return p;
}
// floor with a dark grid
export function floor(parent, size, c1 = '#121735', c2 = '#0d1129') {
  const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d');
  c.fillStyle = c1; c.fillRect(0, 0, 64, 64); c.fillStyle = c2; c.fillRect(0, 0, 32, 32); c.fillRect(32, 32, 32, 32);
  const t = canvasTex(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(size / 2, size / 2);
  t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8;   // otherwise the floor flickers in the distance
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshLambertMaterial({ map: t }));
  m.rotation.x = -Math.PI / 2; parent.add(m); return m;
}

// ---------- Frame loop ----------
// done(animate, duration) adds the depth exception and provides renderAt/renderT.
export function done(animate, duration, warmup = []) {
  if (bokeh) {
    const without = []; scene.traverse(o => { if (o.userData.noDepth) without.push(o); });
    const orig = bokeh.render.bind(bokeh);
    bokeh.render = (...a) => { const lit = without.filter(o => o.visible); lit.forEach(o => o.visible = false); orig(...a); lit.forEach(o => o.visible = true); };
  }
  window.frameW = W; window.frameH = H; window.frameFPS = FPS;
  window.count = Math.round(duration * FPS);
  window.renderAt = i => { animate(i / FPS); composer.render(); };
  window.renderT = t => { animate(t); composer.render(); };
  window.checkGeometry = async t => { animate(t); scene.updateMatrixWorld(true); const m = await import('./checks.js'); return { ...m.check(scene), frame: m.checkFrame(scene, cam, t) }; };
  window.renderAt(0); for (const t of warmup) window.renderT(t);
  window.ready = true;
}
