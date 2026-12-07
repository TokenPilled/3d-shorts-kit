# Build a narrated video with this kit

Follow the user's language in conversation. The default film narration is English; use another language only if requested and supported by the selected voice. Read `README.md` for setup and `workshop/WORKFLOW.md` for the detailed procedure. The rules below apply to every coding agent, with or without helpers.

## First identify the permitted next step

**Subfolder or root workspace:** Users may either drop this kit folder inside an existing VS Code / Claude Code / Codex / Antigravity workspace or open the kit folder directly as the workspace root (opening directly in the kit root is the recommended pro tip for lowest context overhead and automatic `.claude/agents/` profile loading). Whenever the kit sits in a subfolder, run all kit commands with the kit folder as the working directory.

**First-time setup:** If `.venv/` or `node_modules/` is missing (or the user asks to set up the kit and build a video in one prompt), complete `tasks/00_setup.md` first (`node setup/setup.js --yes` and a quick check that voice/render work), then proceed straight to `tasks/01_brief.md` without repeating questions the user already answered (for example, `"a 50-second vertical short"` already sets `format: short`).

**Read lean:** Read ONLY the current phase's task card (`tasks/NN_*.md`), `videos/<name>/script.md`, and the tail of `RUNLOG.md` (plus `answers.md` if resuming). Do **not** bulk-read all workshop docs upfront. Right after recording `script approved`, remind the user they can click **New Chat** and send `"Continue my approved 3D short in the kit folder."` so production starts with a clean, lightweight context window.

For an existing video, resume the next unfinished task without repeating completed work. Existing production files never prove that the user approved the topic or script.

For a new video, obtain both:

1. **Format:** Short, portrait 9:16 (`short`), or longer video, landscape 16:9 (`long`). Use a format already stated by the user; otherwise ask at the beginning and offer the `format` saved in `kit.config.json` (written by setup, may be absent) as the default.
2. **Topic:** the user chooses. If none was supplied, ask for a topic or offer suggestions when requested. A suggestion is not a decision: wait for the user to confirm the proposed topic. An explicit topic choice in the user's request already counts as confirmation; do not ask twice.

Record the answers in `answers.md` and the chosen topic and approval state in `script.md`. Keep the topic separate from the script approval below.

## Mandatory script stop

After the topic is chosen, perform text work only: research, develop the story, write the narration and complete the checks in `workshop/SCRIPT.md`. Read its opening and `workshop/examples/script_example.txt` before writing. Use simple, concrete, naturally spoken language that a child could follow. Preserve broad topic variety; see `workshop/TOPIC_CHOICE.md` and the optional `STORY_DRAFT.md` method.

Show the **complete intended narration in chat**, with a brief explanation of the question or goal, causal conflict, turn and resolution in the user's language. State significant unresolved weaknesses. Then **wait for explicit user approval of that exact script version**.

Before that approval, do not generate voice, create a shot list, search or download assets, build objects or scenes, mix audio or render. This includes parallel preparation. A request to finish the whole MP4, a continuation request, silence, elapsed time or a helper's approval does not replace either approval stop. Record the actual approving reply; never infer or invent it. If the hook, content, turn or resolution changes later, present the revised complete script and wait again. A simple typo correction does not require renewed approval.

In `script.md`, keep the exact version, sources and one status: **waiting for topic / waiting for script approval / script approved**. Every production task checks that record and identifies the approved version.

These gates govern new video production. They do not require new creative approvals to install or repair the kit or run its supplied technical example when that work has been requested.

## Work economically & subagent discipline

- **Main chat = coordinator:** Handle tiny tasks directly (quick questions, 1–3 small text edits, status updates — spawning a subagent carries ~15–25K start overhead). Use scripts for repeatable steps (0 tokens). Delegate multi-step work (> 4–5 steps/files, building, research, new rounds) and **all image reviews** to fresh subagents that write outputs to files and reply in at most 10 lines.
- **Economy-mode defaults (for shorts):**
  - Target **18–24 shots** (avoid 35–40 micro-files) across **3–5 distinct visual settings/angles**.
  - **Target 2–3 new custom-coded hero objects** per video (soft economy target for objects needing their own JS module + `accept.js` build/review cycle, not a hard script-phase abort). Existing `styles/boxfigure/prefab/` items, accepted catalog items, CC0 stock 3D models fetched via `workshop/asset_search.py` (Poly Haven & 22 Kenney packs), and lightweight inline primitives or backdrop/palette/lighting shifts (`K.box`, `stage()`, simple stage wall swaps) do **not** count against this target. If a story genuinely needs > 3 custom hero objects (e.g., on Day 1 when `catalog.json` is empty), note the expected count in `script.md` / `shotlist.md` and confirm scope with the user instead of cramming unrelated props into one composite bundle. New complex rooms or custom character rigs still require explicit user approval before building.
  - **At most 1 fix round** in task 07 before image review (send remaining soft `FRAME` items straight to image review!) and **at most 1 fix round** in task 08. Cap each fixer to **3–4 shots** and pass `"tried & rejected"` variants so rejected attempts are never repeated. **Before spending extra tokens on an optional second polish pass**, pause and ask the user whether to export the MP4 now or invest extra tokens in additional polish.
  - Aim for **<= 12 total subagents** and a **~15M total token budget** per short. Log running usage at milestones (`03`, `06`, `07`, `08`, `09`) with `node workshop/run_python.js workshop/token_usage.py videos/<name> --markdown`.
- **Model tiering (where the host supports it):** Use the strongest available model for **script, critic, and image review**; use a fast/mid-tier model for **routine scene builds, fixers, and coordinator handoffs**.
- **Strict role separation — agent-neutral (builder ≠ image reviewer ≠ fixer):** The role names `scene-builder` and `image-reviewer` apply to **every** coding agent (Codex, Claude Code, Gemini, Cursor, etc.). Optional ready-to-use profile files live in `.claude/agents/` when the session opens in the `kit/` root; in any other agent tool, enforce the exact same two roles via subagent prompts or separate clean passes:
  - **Builders & fixers (`scene-builder`, image-blind):** Read **`workshop/BUILDER_BRIEF.md` + `scenes/common.js` header + assigned shot rows ONLY** (skip full `ACCEPTANCE.md`/`CHEATSHEET.md`/prefabs). Never open `.png`/`.jpg` files and never render ad-hoc `times` preview frames during building. Run the scoped text-only pre-check as your **first action** after edits (`node workshop/render.js <video>/film.html geometry <video>/render/geo auto+events --shots <range>`) until geometry is `0/0`, then render **once** (`accept.js` or `review_round.js`) and return paths + text metrics only. Split `scenes/common.js` (shared world) from shot batches (6–8 shots).
  - **Every image review (`image-reviewer`, fresh disposable read-only pass):** Inspect **contact sheets only** (never single-frame series), at most **3–4 sheets per reviewer**, load **all sheets + reference text in parallel in a single turn**, write text findings (including Visual Variety/Monotony `M`), perform zero code edits or renders, and exit immediately. Split larger sets across parallel batches of at most 3–4 sheets.
  - **Fresh context on every round:** After review findings, start a **fresh image-blind fixer** (3–4 shots max) with only the text critique, `"tried & rejected"` list, and affected scene files — never patch iteratively inside a long-lived builder or reviewer.
- **Hard limits per session / subagent (including host overhead):** Keep the coordinator below **80–100K context** and stop any builder/fixer subagent by **~25 tool turns**, **60–90K context**, or **1–2 renders**, saving progress in `RUNLOG.md`. Note that host overhead (system prompts, tool schemas, parent rules) consumes part of this window — always open your session directly in `kit/` and keep reading lean. Run at most **2–3 helpers concurrently**.
- Keep progress, findings and remaining work in `script.md`, `RUNLOG.md`, `shotlist.md`, `answers.md` and `review/`; do not create separate handover notes. Record measured usage via `token_usage.py`; do not invent token counts or costs. Respect any user-agreed budget and the stopping rule in `WORKFLOW.md`.

## Task order and tools

Use the numbered cards in `tasks/`. Cards state inputs, action or command, output and completion criteria. Dependencies are sequential; independent checks or objects may run in parallel within the helper limit.

Run commands from the kit root. `node workshop/run_python.js <script.py> ...` selects the kit's Python environment with `-I -X utf8`; no shell-specific environment activation is needed. Use files for long text and JSON arguments rather than inline shell quoting. If a folder path contains spaces, supply it as one argument using the shell's ordinary path syntax.

Set `video.json` to the chosen format's check profile: `boxfigure_short` or `boxfigure_long`. Pass the same format to `film({ format: 'short' | 'long', ... })`; use the corresponding actual value, not that literal union. Short output is 1080x1920, long output is 1920x1080, both 30 fps. Keep narration tempo 1.0 by default.

After approval: voice -> shot list and text tests -> asset/object acceptance -> scenes -> one review round -> targeted repairs -> optional polish check -> finish. Follow `workshop/PRINCIPLES.md`, the style documents and `workshop/engine/CHEATSHEET.md`. Geometry must report 0/0. Register timed visual events through word events or `ctx.reviewAt(seconds)` so late overlays receive review frames. Inspect lighting for blown-out surfaces and cameras for wall intersections. Check voice pauses and volume; final loudness and successful decoding are technical checks, not editorial approval.

## Customizing the visual style

The default look lives in `styles/boxfigure/`. If the user drops a reference screenshot or asks to transform the channel's look (for example stylized smooth characters, blocky voxels, glossy studio toys, or moody thriller lighting), inspect the reference and update the palette, lighting, proportions, and character/prop helpers cleanly in `styles/` (either editing `styles/boxfigure/` or creating a new style profile copied from it and setting `style` in `video.json`) while preserving the kit's `0/0` geometry and framing checks.

Deliver one finished MP4, its path and a short account of verification and any material remaining limitations. Ask for feedback after the user watches it. **No upload or publishing in this workflow.**
