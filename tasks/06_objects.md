# 06 - Reuse, find and accept objects

**Inputs:** approved script, shot-list Hero column, `workshop/BUILDER_BRIEF.md` (for builders), `workshop/ASSETS.md`, `ACCEPTANCE.md` (for reviewers), catalogue and prefabs, style reference images.

**Actions and commands:** record all heroes and count new custom-coded hero objects in `RUNLOG.md`. Reuse accepted prefabs/catalogue entries and CC0 stock 3D models (`asset_search.py`: Poly Haven & 22 Kenney packs) first — none of those, nor lightweight inline primitives or backdrop/lighting shifts (`K.box`, `stage()`, simple stage wall swaps), count against the 2–3 custom hero-object economy target. Search before custom building:
```
node workshop/run_python.js workshop/asset_search.py list
node workshop/run_python.js workshop/asset_search.py search <word>
node workshop/run_python.js workshop/asset_search.py sheet <thing> <id> <id>
node workshop/run_python.js workshop/asset_search.py take <thing> <id> hero 1.1 texture
node workshop/accept.js --config <acceptance.json>
```
The acceptance JSON contains `object`, `reference`, `style`, `options` and optional `camera: "scene"` (which honors the module's own camera framing). Paths are relative to the kit root. Do not put long JSON on the command line.

Build only missing objects, one file per object, with at most 2–3 concurrent image-blind builders (`scene-builder`). **Lean reading:** give each builder ONLY `workshop/BUILDER_BRIEF.md` + its object spec (skip full `ACCEPTANCE.md`/`CHEATSHEET.md`/prefabs). Key rules: no `K.floor` (stage provides floor; use `K.contact`), `hero` array + `userData.frameBox` for multi-item/hiding demos, `userData.doorScreen = true` for displays on moving doors. Builders check `accept.js` stdout + `strip.json` for both `GEOMETRY 0/0` and `FRAME` messages, and must **not** open `_acceptance.png`; hand each generated acceptance strip to a fresh disposable read-only `image-reviewer` (loading `family.png`, `_acceptance.png`, and `object.png` in parallel in one turn). For newly found catalog items, run a fresh cold-recognition reviewer on a neutrally named sheet without its answer JSON. Without helpers, work sequentially using the same clean separation.

**Output files:** `<video>/objects/<name>.js`, relevant `acceptance/<name>/_acceptance.png`, `<video>/objects/ACCEPTANCE.md`, `objects/cold_recognition.md`, updated `shotlist.md` and `RUNLOG.md` (log milestone token usage via `node workshop/run_python.js workshop/token_usage.py videos/<name> --markdown`); catalogue entries for reusable finds.

**Done when:** all heroes are accepted and recognisable, new custom-coded hero objects fit the **2–3** soft economy target (or any count > 3 has been confirmed with the user rather than cramming unrelated props into one composite bundle), and any new complex room or custom character rig has explicit user approval. At most one fresh text-driven object repair pass (without image loops); record any remaining defect. If unconfirmed scope exceeds 3 custom hero objects or requires a new complex room or character rig, confirm with the user before building further.
