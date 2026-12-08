# Changelog

## 2026-12-08 — v1.1.0 — Sharper Review Contact Sheets

- **`workshop/contact_sheet.py`:** Increased review strip tile size from `170x302` (12 shots per sheet) to `250x444` (6 shots per sheet, Lanczos resampling, auto aspect ratio for both 9:16 and 16:9). More than doubles tile pixel area while keeping each sheet under 1568 px so image reviewers catch facial, framing, and text details cleanly without extra rounds.

## 2026-12-05 — Interactive First-Run Setup & Release Packaging

### Setup (`setup/setup.js`, `setup/setup.py`)
- **Hardware & environment check at start:** OS, CPU/RAM, Node.js, Python 3.10–3.12, ffmpeg/ffprobe, free disk space on the kit and cache drives (about 8 GB needed) and a GPU hint pointing to software rendering (`VIDEO_GPU=off`). Missing programs are reported with per-OS install instructions; nothing is installed system-wide.
- **Beginner-friendly preferences:** default video format (`short`/`long`), cache folder, rendering mode (`auto`/`off`) and whether to build the example film after setup. Enter accepts every default; `--yes`/`--defaults` and non-terminal input skip all questions.
- **New options:** `--check` (check only), `--configure` (save preferences, no installation), `--dry-run` (changes nothing), `--format`, `--cache`, `--gpu`, `--example`/`--no-example`; unknown options fail with a hint to `--help`.
- **Local preferences in `kit.config.json`** (in `.gitignore`, never packaged). `workshop/paths.js` and `workshop/paths.py` read its `cache` and `gpu` values; `VIDEO_CACHE` and `VIDEO_GPU` environment variables still take precedence. `setup.py` also honours the saved cache folder and prints free disk space.
- Diagnostic runs (`--skip-sounds`/`--skip-test`) keep the saved example preference but only build the example film when explicitly asked.

### Release packaging (`setup/pack_release.js`, `npm run pack`)
- Copies only shareable files to `<out>/box-figure-video-kit-<version>/` (default: a `release` folder next to the kit folder) and optionally a ZIP (`--zip`, stdlib-only writer). Refuses output inside the kit folder and existing targets without `--force`.
- Leaves out `videos/*` (only `videos/.gitkeep` ships), `.venv/`, `node_modules/`, `.cache/`, downloaded sounds and assets, renders/review output, logs, audio and video files, `kit.config.json`, `*.local.json` and all symlinks/junctions. The working folder is never modified.
- **Hygiene check before writing:** fails on German text, local absolute paths (drive letters, user home folders) and private terms from `setup/private_terms.local.json` (never packaged; supports case-insensitive terms, exact-case whole words and allowed phrases). `--check` and `--dry-run` write nothing.

### Docs
- `README.md`: interactive setup, `kit.config.json`, new section "Share or package the kit"; `tasks/00_setup.md`: setup options and `--yes` for agents; `AGENTS.md`: saved `format` offered as default when asking for the format; `package.json`: `pack` script.
- **Custom-object budget clarified across kit docs (`AGENTS.md`, `README.md`, `tasks/02`–`06`, `workshop/WORKFLOW.md`, `SCRIPT.md`, `ASSETS.md`, `SHOTLIST_TEMPLATE.md`, `TOPIC_CHOICE.md`, `QUESTIONS.md`, `RUNLOG_TEMPLATE.md`, `styles/boxfigure/EVENTS.md`):** replaced the rigid `<= 2` custom-object stop with a **2–3 custom-coded hero object** soft economy target (only JS modules needing `accept.js` build/review count; prefabs, catalog items, CC0 stock via `asset_search.py`, and lightweight inline primitives/backdrop shifts are excluded), allowing Day-1 stories with an empty `catalog.json` to confirm > 3 custom heroes with the user instead of cramming unrelated props into composite bundles. New complex rooms or custom character rigs still require explicit user approval.

### Engine, 0-Token Checks & Example Film
- **`workshop/engine/figure.js`, `figure3.js`, `figure4.js`:** tagged leg and shoe meshes with `userData.bodypart` (`'leg'` / `'shoe'`) and built-in hair/ears/headphones with `userData.headwear`; exposed `LANDMARKS` (`chinY`, `mouthY`, `eyeY`, `crownY`, `headHalfW`) on figure objects; added 4 verified poses (`cover_mouth`, `thumbs_up`, `reach_forward`, `pat_belly`) and rotY/scale-safe 2-bone IK `reachTo(P, side, worldTarget)`.
- **`workshop/engine/checks.js` & `styles/boxfigure/prefab/desk.js`:** added high-precision OBB SAT checks for severe figure-vs-world penetration (`> 5 cm`) and fake attached head/hand child blocks (`> 3 cm`), marked desk/chair contact surfaces with `userData.contactOk`, and added light/bloom blowout pre-checks (stacked `PointLight`s, extreme local `PointLight` irradiance at figure heads, and giant un-tonemapped bright panels).
- **`workshop/review_pixels.py`:** added informational exposure and glare metrics (`mean_luma > 0.26`, `channel_clipped_share > 3%`, `local_glare_max > 0.85` on a 6x10 grid) while preserving backward-compatible keys and stdout summary.
- **`workshop/BUILDER_BRIEF.md` & `workshop/example_film/film.html`:** documented new poses, `reachTo`, `armL`/`armR` sides, and no-fake-body-blocks rule (kept <= 3.8 KB); added a mid-sentence cut in `example_film` so `share_calm_block <= 0.21` passes `check_video.py`.

## 2026-12-03 — Post-Run Hardening (Token Economy, Engine & Critic Fixes)

Hardening pass based on a full real-world short-film test run (56.8M tokens across 9 coordinator sessions and 38 subagents; 94% cache reads) targeting ~10–15M tokens per short and stronger visual/audio quality checks.

### Token Economy & Workflow
- **Lean Builder & Fixer Brief (`workshop/BUILDER_BRIEF.md`, ~3 KB):** Single compact reference for object builders, scene builders, and fixers so subagents no longer burn ~35K reading 5+ docs before writing code.
- **Slimmer reading lists & economy defaults (`AGENTS.md`, `workshop/WORKFLOW.md`, `.claude/agents/`, `tasks/`):**
  - Coordinator reads only the current phase's task card + `script.md`/`RUNLOG.md` tail, with a planned fresh handover after script approval.
  - Default economy-mode caps for 45–60s shorts: **18–24 shots** (instead of 35–40 micro-files) across **3–5 distinct settings/angles**, max **2 custom objects**, **at most 1 fix round** in Task 07 (soft FRAME items go straight to image review) and **at most 1 fix round** in Task 08, fixer scope capped to **3–4 shots**, targeting **<= 12 subagents** and **<= 15M tokens**.
  - Added model-tiering guidance (strong model for script/critique/image review; fast/mid-tier model for routine builds & fixers) and separated `scenes/common.js` from shot batches.
- **Self-contained token meter (`workshop/token_usage.py`):** Stdlib-only cross-platform CLI scanning local Claude Code / Codex transcripts for a video folder (`--since`, `--budget`, `--markdown`, `--detail`) to log running token usage in `RUNLOG.md`.
- **Workspace startup callout (`README.md`):** Prominent instruction to open agent sessions directly inside the `kit/` root so `.claude/agents/` role profiles load automatically without parent-workspace context overhead, plus a reminder to remove private test folders under `videos/` before publishing.

### Critic & Quality Checks
- **Visual Variety / Monotony check (`workshop/CRITIQUE.md`, `.claude/agents/image-reviewer.md`, `tasks/08_review.md`):** Mandatory check flagging 3+ consecutive shots sharing the same room, camera angle, framing, or action.
- **Voice & Sound-Feel check (`workshop/CRITIQUE.md`, `workshop/SCRIPT.md`, `workshop/voice_check.py`, `tasks/02`–`04`):**
  - `voice_check.py` now computes/reports `words_per_s` immediately after Task 04 and emits `PACE WARNING` outside `2.4–3.3 w/s`.
  - Added `voice_check.py --script <path>` for pre-voice pacing/word-count stops (flagging > 155 words / > 3.3 w/s before script approval).
  - Added repeated sentence-opener check and explicit music/sound-feel review.
  - Added 1-line object-budget self-check (`<= 2` custom objects) in `SCRIPT.md` before first critic pass.
  - Clarified `TOPIC_CHOICE.md` (short pitch list for selection; full 3–4 sentence treatment written into `script.md` after choice).

### Engine, Geometry & CLI Tooling
- **`workshop/engine/core.js` & `styles/boxfigure/prefab/phone.js`:** `K.box(w, h, d)` now bakes dimensions into cached `BoxGeometry(w, h, d)` so `mesh.scale` starts at `(1, 1, 1)` and relative `scale.setScalar(k)` no longer turns parts into 1 m cubes.
- **`workshop/engine/camera.js` & `checks.js`:**
  - Aligned `TEMPLATES.wide.share` (`0.46`) and `shareWide` (`0.38`) so wide shots no longer fail `"hero too small"` by default.
  - Added `userData.frameBox` fixed framing support, `hullAt` support, ancestor visibility checks, and non-`Object3D` guards.
  - Added `userData.doorScreen` flag to suppress open-door screen skew hints.
  - `"text cut off"` now prints the exact object label, `[hero|bg]` tag, and viewport `%` bbox; ignored `framearea` objects are printed explicitly in reports.
- **`workshop/engine/film.js`:** Graceful fallback to hero (with warning) if `camera.over` or `camera.target` references a missing part; resilient `?geo=1&shots=...` loading records per-shot load errors instead of aborting the whole film.
- **`workshop/render.js` & `workshop/review_round.js`:** Added `--shots <range|list>` filtering and `auto+events` sampling to `render.js geometry`; clarified `review_round.js` shot vs. strip-row counts.
- **`workshop/engine/figure4.js`:** Added `P.armPose()`, `P.lockArms`, `P.stand({ keepArms })`, and `P.rest(t, { keepHead, keepTorso })` so explicit arm poses stick cleanly.
- **`workshop/accept.js`:** Normalized `"camera": "scene"` handling and printed per-sample width/share/geo/error/hint lines straight to stdout.
- **`workshop/run_python.js`, `workshop/voice_check.py`, `workshop/asset_search.py`, `workshop/check_video.py`:** Clear actionable errors for missing `.venv` and missing `voice.wav`; informative empty-catalog message in `asset_search.py list`; coupled soft target bands + hard limits printed in `check_video.py`.
