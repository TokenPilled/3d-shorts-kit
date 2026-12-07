// Catalog items: free 3D models (CC0) from the catalog in the style of the workshop (core, workshop/ASSETS.md).
//   const crate = await catalogItem('barrel', { height: 1.1 });   // thing from workshop/assets/catalog.json
//   const x = await catalogItem('/workshop/assets/stock/ph_Barrel_01/Barrel_01_1k.gltf');   // direct path (contact sheet)
// Returns: THREE.Group, centered on y = 0, height = o.height (or width with o.dims = 'width').
// Style coat: everything becomes MeshLambertMaterial (matte, as the style demands).
//   coat 'texture' (default): the texture stays, but stronger and posterized in steps (looks painted instead of a photo).
//   coat 'flat': one color per material (mean of the texture), flat facets. Good for scans with a lot of photo detail.
//   color: all materials in this color (e.g. a hero in a gold tone), saturation: factor (default 1.3).
import { THREE } from './core.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const LOADING = {};
let CATALOG = null;
// Catalog: workshop/assets/catalog.json .
const catalog = async () => CATALOG ||= await (await fetch('/workshop/assets/catalog.json', { cache: 'no-store' })).json();
const load = url => LOADING[url] ||= new Promise((ok, err) => new GLTFLoader().load(url, ok, undefined, e => err(new Error(`Catalog item does not load: ${url} (${e?.message || e})`))));

function canvas(img, maxSide = 512) {
  const s = Math.min(1, maxSide / Math.max(img.width, img.height));
  const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(img.width * s)); cv.height = Math.max(1, Math.round(img.height * s));
  const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0, cv.width, cv.height); return { cv, c };
}

// mean color of a texture (for coat 'flat'), averaged in sRGB.
function midcolor(tex) {
  const { c, cv } = canvas(tex.image, 32), d = c.getImageData(0, 0, cv.width, cv.height).data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 30) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
  return n ? new THREE.Color().setRGB(r / n / 255, g / n / 255, b / n / 255, THREE.SRGBColorSpace) : new THREE.Color('#888');
}

// texture in the style: saturation up, brightness in steps (poster effect), alpha stays.
const STYLETEX = new Map();
function styleTexture(tex, saturated) {
  const key = tex.uuid + '|' + saturated; if (STYLETEX.has(key)) return STYLETEX.get(key);
  const { c, cv } = canvas(tex.image), frame = c.getImageData(0, 0, cv.width, cv.height), d = frame.data, steps = 7;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2], gray = 0.299 * r + 0.587 * g + 0.114 * b;
    for (let k = 0; k < 3; k++) {
      let v = gray + (d[i + k] - gray) * saturated;                       // saturation
      v = Math.round(Math.min(255, Math.max(0, v)) / 255 * (steps - 1)) / (steps - 1) * 255;   // steps
      d[i + k] = v;
    }
  }
  c.putImageData(frame, 0, 0);
  const t = new THREE.CanvasTexture(cv);
  for (const p of ['flipY', 'wrapS', 'wrapT', 'channel']) t[p] = tex[p];
  t.colorSpace = THREE.SRGBColorSpace; t.offset.copy(tex.offset); t.repeat.copy(tex.repeat); t.rotation = tex.rotation; t.center.copy(tex.center);
  t.magFilter = tex.magFilter; t.minFilter = tex.minFilter; t.anisotropy = 8; t.needsUpdate = true;
  STYLETEX.set(key, t); return t;
}

function paint(a, o) {
  const coat = o.coat || 'texture', saturated = o.saturation ?? 1.3;
  const p = { side: a.side ?? THREE.FrontSide };
  if (a.transparent) { p.transparent = true; p.opacity = a.opacity; }
  if (a.alphaTest) p.alphaTest = a.alphaTest;
  if (o.color) { p.color = new THREE.Color(o.color); return new THREE.MeshLambertMaterial(p); }
  const c = a.color ? a.color.clone() : new THREE.Color('#999');
  if (coat === 'texture' && a.map?.image) { p.map = styleTexture(a.map, saturated); p.color = c; }
  else {
    if (a.map?.image) c.multiply(midcolor(a.map));
    const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, Math.min(1, hsl.s * saturated), hsl.l);
    p.color = c; p.flatShading = true;
  }
  if (a.emissive && a.emissive.getHex() && a.emissiveIntensity > 0) { p.emissive = a.emissive.clone(); p.emissiveIntensity = a.emissiveIntensity; if (a.emissiveMap) p.emissiveMap = a.emissiveMap; }
  return new THREE.MeshLambertMaterial(p);
}

export async function catalogItem(name, o = {}) {
  let file = name, e = {};
  if (!name.startsWith('/')) {
    e = (await catalog())[name];
    if (!e) throw new Error(`Catalog item "${name}" is missing in workshop/assets/catalog.json (node workshop/run_python.js workshop/asset_search.py search …)`);
    file = e.file;
  }
  o = { coat: e.coat, saturation: e.saturation, ...o };
  const gltf = await load(file), obj = gltf.scene.clone(true), added = new Map();
  obj.traverse(m => {
    if (!m.isMesh) return;
    m.castShadow = true; m.receiveShadow = true;
    const remap = a => { if (!added.has(a)) added.set(a, paint(a, o)); return added.get(a); };
    m.material = Array.isArray(m.material) ? m.material.map(remap) : remap(m.material);
  });
  // size, center, floor
  obj.updateMatrixWorld(true);
  const bb = new THREE.Box3().setFromObject(obj), s = bb.getSize(new THREE.Vector3());
  const dims = o.dims === 'width' ? Math.max(s.x, s.z) : s.y, target = o.height ?? e.height ?? 1;
  obj.scale.multiplyScalar(target / (dims || 1)); obj.updateMatrixWorld(true);
  const bb2 = new THREE.Box3().setFromObject(obj), center = bb2.getCenter(new THREE.Vector3());
  obj.position.x -= center.x; obj.position.z -= center.z; obj.position.y -= bb2.min.y;
  if (e.rotation) obj.rotation.y = e.rotation * Math.PI / 180;
  const g = new THREE.Group(); g.add(obj); g.userData.catalogItem = name;
  return g;
}

// simple object module for acceptance and contact sheet: slowly turns the catalog item.
export async function catalogItemModule(ctx, name, o = {}) {
  const g = await catalogItem(name, o); ctx.g.add(g);
  return { hero: g, duration: 3, anim(tl) { g.rotation.y = -0.5 + tl * 0.35; } };
}
