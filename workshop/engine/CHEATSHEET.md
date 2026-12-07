# Engine cheatsheet

> **Builders & fixers:** Read `workshop/BUILDER_BRIEF.md` (~2.5 KB) first for the compact API and pitfall list. Open this full cheatsheet only when looking up a specific helper or block.

Read this before opening source files. Imports use `/workshop/engine/<file>.js`.
For a style's prefab scenes, see `styles/<style>/EVENTS.md`; each module's opening comment lists its options, events, camera and parts.
Most building blocks return `{ g, set(...) }`: add `g` to the scene and call `set` from `anim(tl)` on every frame.

## film.js: a film is a list
```js
import { film } from '/workshop/engine/film.js';
await film({ folder: '/videos/my_video', style: 'boxfigure', items: [
  { scene: 'prefab/desk', opt: { event: 'taps' }, camera: { kind: 'overShoulder', over: 'figure' } },
  { start: 'thirty', scene: 'scenes/02_counter', camera: { kind: 'detail', side: -15, roll: 8 } },
  { start: [4, 'but'], scene: 'prefab/reaction', opt: { word: 'worth', from: 'tired', to: 'shock' } },
], subtitle: { replace: [['thirty', 'hours', '30 HOURS']] } });
```
- `format: 'short'` (default) renders 1080x1920; `format: 'long'` renders 1920x1080. Match the `video.json` check profile.
- `start`: cut 0.1 s before the word. `'word'` searches from the previous row's word; `['word', 2]` selects the second occurrence;
  `[sentence, 'word']` selects a word in that sentence.
- `scene`: `prefab/x` resolves to `styles/<style>/prefab/x.js`; otherwise `<folder>/<scene>.js`, or an absolute `/path/x`.
- A row's `camera` overrides the scene's suggestion. Strings in `over` and `target` refer to named scene `parts`.
- Exposes `window.shots`, `checktimes`, `sounds` for `mix.py`, and `cameras` to the page.
- `subtitle: false` on a row, beside `scene`, hides subtitles only for that shot, for example on a text board. Otherwise subtitles remain on.
- Scene-load failures, including syntax errors, report the shot and file path.
- Film end: last word plus 0.8 s, unless `end` overrides it. Subtitle style comes from `style.js SUBTITLE`;
  mark stressed yellow words with *asterisks* in `audio/narration.txt`.

## Scene and object modules: the same interface for films and acceptance
```js
export default function (ctx) {
  const { g, THREE, K, opt } = ctx;
  const tw = opt.word ? ctx.word(opt.word) : ctx.duration * 0.4; // local event time
  ctx.sfx('click', tw); // register during construction, never inside anim
  const crate = K.box(0.6, 0.4, 0.4, K.mat('#8a5a2b'), 0, 0.2, 0, g);
  return { hero: crate, parts: { crate }, camera: { kind: 'close' },
    anim(tl) { crate.rotation.y = tl * 0.4; crate.scale.y = tl < tw ? 1 : 1.2; } };
}
```
Every `anim(tl)` call sets the **entire** state from local time; it must not accumulate changes across frames.

`ctx` provides:
- `g`, the module's group; `THREE`; `K`, the exports of core.js; `style`; `opt`; `duration`; and shot `num`.
- `word(x)` and `wordEnd(x)`, in local seconds. Acceptance uses `opt.words = { word: seconds }`, otherwise 40% of the duration.
- `reviewAt(seconds)` registers timer events for review frames. Word events are registered automatically; extra samples capture overlays even just before the cut.
- `sfx(name, when, db)`, with mixer names `pop`, `whoosh`, `counter`, `error`, `success`, `click`, `glass`, `sparkle`, `coins`,
  `coin`, `impact`, `powerup`, `sag`, `pageflip`. `when` is local seconds or a word selector.
- `light`, with `sky`, `warm`, `edge`; the style rig aims the warm light at the hero.
- `floor({ size, c1, c2 })`; `flash(k)` or `flash(k, '#ffcc66')` for a whole-frame light change, called only inside `anim`.

Return `hero` and `anim` (required), plus optional `camera`, `parts`, `background`, `fog: [color, density]`, `light: false`,
`floor: false` (acceptance only), and `duration` (acceptance only).
Create a private material when its colour changes: `K.mat` uses a shared cache. Register text surfaces in `K.FRAME.texts`.

## camera.js: templates
```js
{ kind: 'close', side: 20, height: 12, roll: 0, move: 0.15, share: 0.62, fov: 35, offset: [0, -0.05] }
```
| Kind | Frame share | Side / height | Purpose |
|---|---|---|---|
| `wide` | 0.46 | 18 / 16 | Room or group (aligned with `shareWide: 0.38`) |
| `close` | 0.62 | 20 / 12 | Default for the hero |
| `detail` | 0.85 | 10 / 8 | Part of an object, for example `target: 'display'` |
| `face` | 0.72 | 0 / 4 | Frontal face; frames the head alone |
| `fromTop` | 0.6 | 15 / 55 | Table, board or map |
| `overShoulder` | 0.55 | Shoulder view | `over: 'figure'`, looking over the shoulder at the hero |

- `side`: degrees around the vertical axis, 0 is front (+Z), positive is from the right. `height`: degrees above horizontal. `roll`: camera tilt.
- `move`: fraction of the distance by which the camera approaches; negative moves away. The initial position is calculated once from
  the hero's bounding volume at the middle of the shot.
- **Multi-item / hiding heroes:** pass `hero: [a, b, ...]` as an array and set `userData.frameBox = new THREE.Box3(min, max)` on the hero/container if parts hide (`visible = false`) mid-shot so framing stays stable. In `accept.js --config`, `"camera": "scene"` honors the module's own `camera` settings.
- **Free-camera escape:** `{ p0: [x,y,z], p1, l0, l1, fov }` (or `fx(ctx, { p0, p1, l0 })` in `scenes/common.js`, keeping punch/shake). Use this whenever a flying/falling target inflates the mid-shot hull or pushes a template camera behind a wall. `frameShare` measures the actual perspective coverage.
- Helpers: `template(spec, hero)`, `free(spec)`, `moveSet(C, tl, duration)`, `hullWorld(objects)` returning a Box3,
  and `frameShare(obj, cam)` returning 0..1.
- Legacy camera helpers for older G3-based scenes: `camera()` and `splitShots()`. Prefer templates for new scenes.

## figure4.js: expressive figure
```js
import { figure, pose } from '/workshop/engine/figure4.js';
const P = figure({ color: '#2c4fa0', hair: '#1d1a24', skin: '#e2b48e', hairdo: 'short',
  headphones: '#5fd0ff', strip: '#7fd8ff', seed: 2, style: ctx.style.FIGURE });
g.add(P.g);
// In anim(tl), use this order:
P.sitAtDesk(); P.typing(tl); // or P.stand(); or P.click(tl, tk)
P.reaction(tl, ctx.word('worth'), 'tired', 'shock'); // or P.expression('joy')
P.rest(tl, { gaze: [0.2, 0], eyes: [6, 0] }); // breathing, blink, head and reaction jolt
pose(P, 'point', 1, tl); // apply final custom pose() or manual arm-angle overrides AFTER P.reaction/P.rest so they are not overwritten
```
Expressions: `calm`, `tired`, `shock`, `joy`, `laugh`, `worry`, `sad`, `anger`, `doubt`, `ponder`, `proud`, `fear`.
Poses, `pose(P, name, k, t)`: `rest`, `point`, `cheer`, `hold`, `crossed`, `shrug`, `laugh`, `walk`, `hand_chin`.
Parts (valid `Object3D` camera targets): `P.g` (figure, `userData.figure`), `P.head`, `P.torso`, `P.armL.sh`/`P.armR.sh`, `P.armL.hand`/`P.armR.hand`, `P.legL`/`P.legR`, `P.hips`. **Warning:** `P.armL` and `P.armR` themselves are plain `{ sh, el, hand, gripPoint }` structs, NOT `Object3D`s — NEVER pass `P.armR` as a camera target (`hullWorld` crashes); use `P.armR.sh`. Place arms on a desk with `armsDesk(P, tableHeight, reach)` from figure.js.
Attach an object held in the hand to `P.armR.gripPoint`.

## core.js: basics
| Call | Example or meaning |
|---|---|
| `box(w, h, d, mat, x, y, z, parent)` | `K.box(1, 0.1, 0.6, K.mat('#2a2f45'), 0, 0.75, 0, g)` — dimensions `(w, h, d)` are baked into cached `BoxGeometry`, so `mesh.scale` starts at `(1, 1, 1)` and `scale.setScalar(k)` works relatively |
| `mat(color, glowing)` | `K.mat('#3a6cff', 0.3)`, cached matte Lambert material |
| `glow(color, opacity)` | `K.glow('#5fd0ff')`, glowing accent material affected by bloom |
| `canvasTex(cv)` | Canvas as an sRGB texture; pixel look: `tex.magFilter = THREE.NearestFilter` |
| `blob(color, size, opacity)` | Soft glowing sprite, marked noDepth |
| `lightCone(color, h, r, opacity)` | Visible light cone |
| `dust(n, size, spread, color)` | Airborne dust, marked noDepth |
| `floor(parent, size, c1, c2)` | Dark grid floor; **stage already provides a floor** — never add `K.floor` inside objects (z-fights), use `K.contact` |
| `contact(w, d, parent, x, z)` | Contact shadow under furniture or figures |
| `ease, easeOut, back, clamp, lerp` | `back(win(tl, tw, tw + 0.3))`, a pop with overshoot |
| `win(t, a, b)`, `pulse(t, a, d)` | 0..1 between a and b; sine pulse starting at a for d seconds |
| `hash(n)` | Deterministic random value 0..1; never use `Math.random` for animation |
| `K.FRAME.texts.push(mesh)` | Register text for subtitle avoidance and angle measurement |

Wall decals (posters, windows, calendars, signs) must sit **>= 2–3 cm** (`0.02–0.03`) in front of EVERY wall layer (including tile strips/baseboards) to avoid geometry flicker.

## font.js and pixel.js: text
| Call | Example or meaning |
|---|---|
| `drawText(ctx, text, x, y, cell, color, shadow)` | `drawText(c, 'OPEN CASE', 12, 8, 3, '#ffc21a', null)`; `cell` can also be `[7, 5]` |
| `textCells(text)` | Width in cells: canvas width is `textCells(t) * cell` |
| `pixelText3D(text, { cell, color, glowing })` | Pixel text made from cubes; returns `{ g, set(tl, t0) }` |
| `sign(text, o)`, `popSign(S, t, t0, final)` | Number sign above heads; pops in and counts |
| `bubble(text, 'l')`, `pill(text, sub)`, `showHud(m, t, t0, t1, x, y)` | HUD overlays |

The pixel font supports A–Z, 0–9 and `, . ? ! $ ' - : / % =`. It has no middle dot or accented letters.

## blocks.js, heroes.js, machines.js, props.js, g3.js: ready-made parts
Read the function's opening comment for the relevant parameters.
- `blocks`: `tally('$30,000', u)` to count text, `state(t, [[0, a], [1, b]])`, `swing(t, t0)`, `rays(o)`, `base(o)`,
  `lightcone(o).set(k)`, `pricetag(o)`, `checklist(items)`, `curve({ points })`, `scale()`, `calendar()`, `clock()`, `shelf()`,
  `lock()`, `note(lines)`, `decay()`, `dimsArrows(obj, text)`, `stage(o)` for a populated setting, `atmosphere(o)`.
- `heroes`: `clipboard(items)`, `label(o)` with `hangbar()`, `calendarBlock(o)`, `wallclock()` with `set(hours, seconds)`, `goldbar()`.
- `machines`: `automat(o)` for a reel machine, `sparkle(o)`, `offer(o)`, `qty(o)`, `marketwall(o)`.
- `props`: `await catalogItem('<thing>', { height, dims, coat, color })` loads a free model from `workshop/assets/catalog.json`
  and applies the style. It stands on y = 0. Make the scene function `async`; see `workshop/ASSETS.md`.
- `g3`: `monitor(o)`, `keyboard()`, `desk()`, `chair()`, `pcTower()`, `globe()` (async), `magnifier()`, `tube()`.
- `pixel`: `voxelModel(name, color)` converts a sprite to voxels, `drawSprite`, `drawPattern`. `models`: `model(name)`, `icon(name)`.

## Pages, checks and tools
Run commands from the kit folder. Use JSON files for structured options instead of inline shell JSON.

| Command | Purpose |
|---|---|
| `node workshop/render.js <video>/film.html geometry <out> auto+events --shots <range>` | Scoped text-only geometry + frame pre-check (includes word/event times); run FIRST after edits |
| `node workshop/accept.js <object.js> <reference.png> [style]` | Acceptance strip for an object or scene, with default options |
| `node workshop/accept.js --config <file.json>` | Acceptance using a configuration file: `{object, reference, style, options, camera}`; `camera: "scene"` uses the scene's suggestion |
| `node workshop/review_round.js <video> [num,num]` | Review round: strips, geometry, image checks and contact sheet; concise output |
| `node workshop/run_python.js workshop/token_usage.py videos/<name> --markdown` | Measure running token usage & subagent count for `RUNLOG.md` |
| `node workshop/run_python.js workshop/contact_sheet.py --blind <round> <style>` | Blind comparison against the supplied reference |
| `node workshop/finish.js <video> [--only=voice\|film\|mix\|mux\|check]` | Film, sound, mux and check_video.py |
| `node workshop/render.js <page> times <folder> 1.2,3.4` | Individual frames at specified times (do NOT use in builder loops) |

`checks.js` treats geometry failures, such as flicker and intersections, as hard errors. Other reports include hero size,
cropping, obstruction, subtitles, tilted signs, frontal face framing and light cones. Metadata used by checks:
- `userData.noDepth`: decoration (skip depth/flicker)
- `userData.held`: held objects
- `userData.bodypart`: body parts
- `userData.doorScreen`: display mounted on an opening door (suppresses false skew warning while open)
- `userData.frameBox`: fixed `THREE.Box3` framing hull for multi-item/hiding heroes
- `userData.framearea`: **secondary/background decor text ONLY** (ignored by cropped-text check — NEVER use on hero or story displays)
