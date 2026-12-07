# 05 - Plan and test the shots

**Inputs:** approved script version, `audio/words.json`, `workshop/SHOTLIST_TEMPLATE.md`, the style's `STYLE.md` and `EVENTS.md`.

**Action and command:** create a topic inventory before choosing prefabs, then one row per shot with words, event, hero, character, explicit camera (including `move >= 0.10` plus `punch`/`shake` on payoffs) and distinct action sound (`slam`, `scratch`, `cash`, `door`, `bell`, `chips`, `card`, etc. — not just `click`/`pop`/`glass`). **Economy-mode cap for shorts:** target **18–24 shots** (avoid 35–40 micro-files) across **3–5 visually distinct palettes/settings/angles** so no 3+ consecutive shots repeat the same corner/framing/action (prefabs, accepted catalog items, CC0 stock models via `asset_search.py`, and lightweight inline primitives or backdrop/lighting shifts do not count against the 2–3 custom hero-object target). Choose a mood-fitting `"music"` track (or `null`) in `video.json` by checking its actual sound/mood (never blindly by filename), and mark **1–2 `music_drop` beats** on twists or punchlines. Run the template's retelling and boring/topic-row checks with two helpers or sequentially. Then:
```
node workshop/run_python.js workshop/shot_times.py <video>
```

**Output files:** `<video>/shotlist.md`, findings under `<video>/review/`, progress in `RUNLOG.md`.

**Done when:** visual events carry the story, word references resolve, durations and visual variety have been assessed, shot count fits the economy target (~18–24 for a short), and text findings are addressed. Every shot changes visibly beyond camera movement. Only then write production code. Plan `scenes/common.js` as its own small builder task plus scene batches of 6–8 shots.
