# 07 - Build scenes in small parts

**Inputs:** approved script version, tested shot list, accepted objects, `workshop/BUILDER_BRIEF.md`, `scenes/common.js` header, and `<video>/audio/words.json`. (Builders read ONLY `BUILDER_BRIEF.md` + `common.js` header + their assigned shot rows — skip full `CHEATSHEET.md` and prefabs.)

**Action:**
1. **Split shared world from shot batches:** Build `scenes/common.js` (shared stage, lighting, wall backdrops, camera helper `fx`, and header documenting valid exports & part targets like `P.armR.sh`) + `film.html` in its own dedicated small builder task BEFORE dispatching shot batches.
2. **Build shots in batches of 6–8 shots** (target 18–24 total shots for a short) using image-blind builders (`scene-builder`, fast/mid-tier model where supported). One file per scene in `scenes/`; reuse existing prefabs wherever possible. Pass `format: 'short'` for 9:16 or `format: 'long'` for 16:9 to `film`, matching `video.json`'s check profile. Bind actions to `ctx.word` and sounds to `ctx.sfx`. Register timer-driven review moments with `ctx.reviewAt(seconds)`. `anim(tl)` sets the whole state without memory.

**Mandatory scoped text-only pre-check FIRST** (run as the builder's **very first action** after edits; do **not** render ad-hoc `times` preview images or open PNGs inside scene builders):
```
node workshop/render.js <video>/film.html geometry <video>/render/geo auto+events --shots <start-end>
```
Run one final full check (`auto+events` without `--shots`) from the coordinator once all batches are written.

**Economy fix cap:** Allow **at most 1 fix round** in task 07 (hard geometry/load errors only; cap fixers to **3–4 shots** each and pass `"tried & rejected"` variants + never append inline `//` comments to edited code lines). **Send remaining soft `FRAME` items straight to image review (`08_review.md`)** rather than burning extra fix rounds blind!

**Output files:** `<video>/film.html`, `<video>/scenes/common.js`, `<video>/scenes/NN_name.js`, `<video>/render/geo/geometry.json` & `frame.json`, and completed/remaining shot numbers + token usage (`node workshop/run_python.js workshop/token_usage.py videos/<name> --markdown`) in `RUNLOG.md`.

**Done when:** all shot-list rows exist, actions and late overlays are timed correctly, and the text-only `geometry … auto+events` pre-check passes with `0/0` and no load/syntax errors (at most 1 fix round). Use at most 2–3 helpers concurrently across batches (stop each builder by ~25 turns / 60–90K context incl. host overhead) or work sequentially. Proceed straight to one full review round (`08_review.md`), never ad-hoc per-shot image loops.
