# 02 - Research and write the script

**Inputs:** confirmed topic and format in `script.md`, `workshop/SCRIPT.md`, `TOPIC_CHOICE.md`, `examples/script_example.txt`, `styles/boxfigure/SCRIPT.md`; optionally `STORY_DRAFT.md`.

**Action:** research primary sources and write the complete actual narration. Develop the opening and ending together. For a story, first summarise its full action, turn and resolution in three or four simple sentences. Use simple, concrete, naturally spoken language a child could follow, and vary sentence openers (avoid repeating openers like `"So you..."` 3+ times). Before sending the draft to text critics, run two mandatory self-checks:
- **Custom-object estimate (1 line, soft economy check):** note the expected **custom-coded hero objects** needing their own JS module + `accept.js` build/review cycle (target **2–3**; prefabs, accepted catalog items, CC0 stock 3D models via `workshop/asset_search.py`, and lightweight inline primitives or backdrop/lighting shifts like `K.box`/`stage()` do not count). Not a hard abort gate: if the story genuinely needs > 3 custom hero objects (e.g., on Day 1 when `catalog.json` is empty), note the count in `script.md` to confirm scope with the user instead of cramming unrelated props into one composite bundle or forcing everything onto one desk/screen.
- **Speaking-rate stop (`words/s <= 3.3`):** target **~120–150 words** for a 45–50 s short at tempo 1.0, and check with `node workshop/run_python.js workshop/voice_check.py --script <video>`. Trim now if > 3.3 words/s.
This is a text task; run no production command.

**Output files:** `<video>/script.md` with the exact script version, sources and sentence/action/number/source table; `<video>/RUNLOG.md` with completed work and remaining findings.

**Done when:** a complete readable narration and its evidence are ready for text checks. Approval remains `waiting for script approval`. Do not create voice, a shot list, assets or scenes.
