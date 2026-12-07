# Builder & Fixer Brief (Read First)

Read **this file + `scenes/common.js` header + assigned shot rows ONLY** (skip `ACCEPTANCE.md`, `CHEATSHEET.md`, and prefabs unless looking up one helper).

## 1. Contract & `core.js` (`K`)
```js
export default function (ctx) {
  const { g, THREE, K, opt } = ctx;
  const tw = opt.word ? ctx.word(opt.word) : ctx.duration * 0.4;
  ctx.sfx('click', tw); // build time ONLY, never in anim()
  const b = K.box(0.6, 0.4, 0.4, K.mat('#8a5a2b'), 0, 0.2, 0, g);
  return { hero: b, parts: { b }, camera: { kind: 'close' },
    anim(tl) { b.scale.setScalar(1 + 0.2 * K.back(K.win(tl, tw, tw + 0.25))); } };
}
```
- `anim(tl)` sets full state from `tl` (no accumulation). Non-word reveals: `ctx.reviewAt(s)`.
- `K`: `THREE`, `FRAME` (`FRAME.texts.push(m)`), `box(w,h,d,m,x,y,z,p)`, `mat(c,e)` (cached; private `MeshLambertMaterial` if mutating), `glow`, `canvasTex`, `rrect`, `blob`, `lightCone`, `dust`, `contact(w,d,p,x,z)`, `floor`, `clamp`, `lerp`, `ease`, `easeOut`, `back`, `win`, `pulse`, `hash` (no `Math.random`), `V`.

## 2. Critical Pitfalls
- **`K.box` sizing:** dimensions `(w, h, d)` are baked into cached `BoxGeometry`, so `mesh.scale` starts at `(1, 1, 1)` and `scale.setScalar(k)` / `scale.set(kx, ky, kz)` scale relatively as expected.
- **Floor:** stage provides `y = 0` floor. No `K.floor` in objects (z-fights); use `K.contact(w, d, g)` (`if (opt.floor)` standalone only).
- **Wall decals:** offset posters/windows/signs **>= 2–3 cm** (`0.02–0.03`) off EVERY wall/tile layer.
- **Multi-item & acceptance:** use `hero: [a, b, ...]`. If items hide (`visible = false`), pin framing with `userData.frameBox = new THREE.Box3(min, max)`. In acceptance JSON, `"camera": "scene"` honors the module's own `camera`.
- **Door screens:** set `screenMesh.userData.doorScreen = true` to suppress open-door skew warnings.
- **Free camera:** templates (`wide` 0.45+, `close` 0.62, `detail` 0.85, `face` 0.72, `fromTop` 0.6, `overShoulder` 0.55) frame the mid-shot hull. If a moving part blows up the hull or hits a wall, use `{ p0, p1, l0, l1, fov }` (or `fx(ctx, { p0, p1, l0 })`), keeping punch/shake.
- **Figure targets & pose order:** `P.armR`/`P.armL` are `{ sh, el, hand, gripPoint }` structs, NOT `Object3D`s — use `P.armR.sh` (or `P.head`, `P.torso`, `P.g`), NEVER `P.armR`. Call `P.reaction`/`P.rest` BEFORE custom `pose()` or use `P.armPose()` / `P.stand({ keepArms: true })` so arm poses stick.
- **Poses & reach:** use `pose(P, name, k, tl)` (`cover_mouth`, `thumbs_up`, `reach_forward`, `pat_belly`, `point`, `cheer`, `hold`, `crossed`, `shrug`, `hand_chin`, `walk`) or `reachTo(P, side, worldTarget)` (rotY/scale-safe); local sides: `armL` (`-X`) vs `armR` (`+X`); `P.LANDMARKS` gives head Y heights.
- **No fake body blocks:** never bolt loose `K.box` hands, cheeks, sleeves, or foot blocks onto `P.head`/limbs — use real poses, `reachTo`, or `P.g.scale`.
- **`framearea`:** `userData.framearea = true` for background decor text ONLY — never hero/story text.
- **Lighting band:** target **brightness `0.12–0.20`**, **`share_almost_black` `0.10–0.25`** (hard fail `> 0.45`).

## 3. Safe Edits & Verify FIRST
- Never append inline `//` comments to edited code lines (comments out code after `;`).
- Check `"tried & rejected"` variants in fix list / `RUNLOG.md` — never repeat them.
- **Image-blind, verify FIRST:** never open `.png`/`.jpg`. Run right after edits:
  `node workshop/render.js <video>/film.html geometry <video>/render/geo auto+events --shots <start-end>`
  Confirm `GEOMETRY 0/0` + clean `FRAME` (stdout + `frame.json`/`strip.json`). Stop by ~25 turns / 60–90K context, log in `RUNLOG.md`, reply <= 10 lines.
