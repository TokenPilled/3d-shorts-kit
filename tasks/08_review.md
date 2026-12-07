# 08 - Perform one full review round

**Inputs:** complete film, approved script, shot list, `workshop/CRITIQUE.md`, style references.

**Command** (only after `render.js … geometry … auto+events` reports `0/0`):
```
node workshop/review_round.js <video>
```
Do **not** open the contact sheets inside the builder or coordinator chat. Hand the generated sheets straight to a fresh disposable read-only `image-reviewer` (strongest model where tiering is available; at most **3–4 sheets per reviewer**, loading all assigned sheets + `shotlist.md` **in parallel in a single turn**; split > 4 sheets into parallel batches). Follow the exact task in `CRITIQUE.md`, including **Visual Variety / Monotony (`M`)** (flag 3+ consecutive shots sharing the same room/angle/framing/action, or a whole short stuck in one corner) and **Voice & Sound-Feel** (pacing `<= 3.3 words/s`, varied sentence openers, music/SFX mood fit). Without helpers, perform a separate review pass and record that it was not independent.

**Output files:** `<video>/render/round_N/strip.json`, contact sheets, `<video>/review/round_N.md`, findings, repairs, and milestone token usage (`node workshop/run_python.js workshop/token_usage.py videos/<name> --markdown`) in `RUNLOG.md`.

**Done when:** geometry is `0/0`, real faults from `review/round_N.md` are fixed in **at most 1 fix round** using fresh image-blind fixers (`scene-builder`, **3–4 shots max** each, reading only `workshop/BUILDER_BRIEF.md`, `review/round_N.md`, `"tried & rejected"` variants, soft style target band `brightness 0.12–0.20` / `share_almost_black 0.10–0.25`, and affected scene files), and warnings are assessed. Fixers run scoped `node workshop/render.js <video>/film.html geometry <video>/render/geo auto+events --shots <range>` as their **first action** after edits, then re-render only affected shots and verify that partial sheet with one tiny read-only `image-reviewer`:
```
node workshop/review_round.js <video> <num,num>
```
Check word-linked numbers and a 5–8 s audio+motion spot-check around the turn/ending before full export: verify brightness is inside the readable style band (neither crushed black nor washed out), music mood fits the topic, `music_drop` beats land cleanly, and comedic pauses feel snappy. Still images alone do not prove rhythm or audio quality. Record any such access limit honestly.

**Pause before extra polish:** After the default review and 1 targeted fix round, if minor soft polish items remain, **pause and ask the user** whether to proceed directly to final MP4 export (`tasks/09_finish.md`) or spend extra tokens on additional polish.
