# Object acceptance (core)

Goal: every object that is the hero of a shot is **good enough for the film** and visibly belongs to the style family. Matching one particular reference image is not the goal.
The standard is the **family sheet** `styles/<style>/reference/family.png`, together with section 6 of `STYLE.md` and `reference/object.png`. The crop at the right of an acceptance strip shows one possibility among many.

## Procedure (after the shot list, before building scenes)
1. **List the objects in the shot list:** everything in the "Hero" column. Already accepted objects in the style's prefab library are checked off.
2. **Look up the real thing** for every new object: its shape, colours and characteristic parts. Build an original reconstruction rather than importing an original image.
3. **Build in a separate file (read `workshop/BUILDER_BRIEF.md` first):** one file per object, under `objects/` in the video folder, or in the style's prefab library if it will be reused. Builders read `workshop/BUILDER_BRIEF.md` + their object spec ONLY (skip bulk-reading this file, `CHEATSHEET.md`, and prefabs). Interface: `export default (ctx) => ({ hero, anim(tl), duration })`; `anim` reconstructs the complete state from `tl`. Key stage rules:
   - **No `K.floor`:** the acceptance stage already provides a floor at `y = 0`; use `K.contact(w, d, g)` (allow `if (opt.floor)` only for standalone demos).
   - **Multi-item demos:** pass `hero: [item1, item2, ...]` as an array. If items hide (`visible = false`) mid-shot, pin framing via `userData.frameBox = new THREE.Box3(min, max)` on the hero/container so the framing hull does not shrink late in the shot.
   - **Displays on moving doors:** set `screenMesh.userData.doorScreen = true` to suppress false "screen skewed" warnings while open.
   - **Wall decals:** offset >= 2–3 cm off every wall/tile layer; for `K.box` animations, clone base scale and multiply (never overwrite with `scale.setScalar`).
4. **Acceptance strip:** `node workshop/accept.js <object.js> <reference-image>` places large beginning, middle and end frames, plus timed event frames, beside a comparable reference crop (`.../acceptance/<name>/_acceptance.png`). Lighting and background come from the style. For options, use `node workshop/accept.js --config <file.json>` with `{ object, reference, style, options, camera }`: setting `"camera": "scene"` honors the module's own `camera` settings (`kind`, `share`, `side`, `height`) instead of forcing the `close` template. `accept.js` prints `GEOMETRY`, per-sample hero share, and any `FRAME` errors/hints to stdout (and stores full details in `strip.json`). Word events are registered automatically; use `ctx.reviewAt(seconds)` for timer events.
5. **No self-inspection by the builder:** The builder does **not** open `_acceptance.png`; it reports geometry (`0/0`) and the sheet path to the coordinator. A fresh read-only `image-reviewer` loads `family.png`, `_acceptance.png` and `object.png` **in parallel in a single turn**, applies the checklist, writes text findings and exits immediately. Without helpers, perform a separate review pass. If an item fails, launch **at most one** fresh image-blind fixer using only the text findings, re-run `accept.js` once, optionally re-check with one fresh reviewer, then record any remaining defect and continue. The blind comparison on the finished film is a separate measurement (`CRITIQUE.md`).
6. **Only accepted objects enter the film.** Nothing unaccepted should be visible except a blurred background.

## Checklist (yes / no; compare with the style family)
Say "no" only for a **clear defect** that a viewer would notice within 1.5 seconds. A feature absent from the comparison crop is not a defect if other images in the family sheet also lack it.

| Item | Question |
|---|---|
| Silhouette | Can you recognise the thing immediately, even when small? |
| Surface | Do large surfaces have structure - pixel texture, a drawn surface, seams or edges - instead of bare flat colour? Small parts may be flat. |
| Accent | Is there at least one luminous detail: an edge, display, line or lettering? |
| Light | Is it the brightest or most noticeable thing in the image, without large surfaces blowing out to white? |
| Movement | Does it do something - turn, fold, flash or fill - and is the change visible between beginning and end? |
| Close view | Does it hold up at its largest size without obvious holes, flickering edges or huge empty surfaces? |
| Comparison | Does it fit the family sheet: dark surroundings, warm light on the hero, rich colours and luminous accents, without a clear defect that makes it stand out? |

Describe **repairs** as style rules ("warm light on the hero", "use a glow material for the accent"), never as "copy detail X from image Y": no particular poster, LED arrangement or background.

**Reviewer task (`image-reviewer`), verbatim:** "Read the checklist in `workshop/ACCEPTANCE.md` and section 6 of `styles/<style>/STYLE.md`. Load `styles/<style>/reference/family.png`, `<_acceptance.png>` and `styles/<style>/reference/object.png` **in parallel in a single turn**. Answer yes or no for every item, with one sentence. End with 'passed' if all answers are yes, or 'failed: <items>', with one repair per item expressed as a style rule. Make no code edits and exit immediately."

**Checklist calibration:** an older checklist asked whether an object would go unnoticed beside one reference crop. It rejected four of five genuine reference shots because they lacked that crop's rays and bokeh. Whenever the checklist changes, repeat the countercheck: present reference shots as if they were candidate work; they should pass. Keep any calibration sheets with the style's acceptance records. The package's reference images are its own renderings, not screenshots from other creators.

## Record the result
In `<video>/objects/ACCEPTANCE.md`, write one row per object: object | round | passed / remaining defect. Accepted prefab objects are marked "accepted" in `styles/<style>/EVENTS.md`.
