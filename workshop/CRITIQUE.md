# Critic: fixed review task (core)

The critic looks **only for visible faults that do not depend on taste**, and asks whether the image shows something from the topic. The critic does not judge similarity to a reference. The user judges quality while watching.
Record faults noticed by the user but missed by the critic in `review/user_notes.md`.

## Procedure
1. First bring the scoped text-only pre-check (`node workshop/render.js <video>/film.html geometry <video>/render/geo auto+events`) to `0/0`, then run `node workshop/review_round.js <video>` once to create `<video>/render/round_N/_strip_*.png`.
2. **No self-inspection in builders or coordinator:** Hand the strip sheets straight to a fresh read-only `image-reviewer`.
3. **Batch & one-shot rule:** Each reviewer inspects at most **3–4 sheets** and loads **all assigned sheets + `<video>/shotlist.md` in parallel in a single turn**. If there are more than 4 sheets, split across parallel batches (e.g., sheets 1–3 and 4–6) and merge the text tables. Exact task: "Read `workshop/CRITIQUE.md` ('Task' section), `<video>/shotlist.md`, and the assigned strip sheets **in parallel in a single turn**. Write findings to `<output>` and exit immediately." Without helpers, perform the same task as a separate review pass and record the lack of independence.
4. Save the answer as `<video>/review/round_N.md`. **Header:** the round folder and source revision (`git rev-parse --short HEAD` if this kit is in Git), so the review and film refer to the same state.
5. **One review round, at most one fix round.** Only if real faults were found: launch fresh image-blind fixers (`scene-builder`, **3–4 shots max** each) with only `workshop/BUILDER_BRIEF.md`, `<video>/review/round_N.md`, `"tried & rejected"` variants, and the affected scene files. Fixers verify scoped `geometry … auto+events --shots <range>` first, then re-render only affected shots (`node workshop/review_round.js <video> <num,num>`), and one tiny read-only reviewer checks that partial sheet. Check any later change in the same way.
6. Also verify any word-linked counter or number in motion: render that shot (`render.js <film.html> frames <folder> <from> <to>`, 30 frames/s) and combine with audio as a short clip, or inspect a compact sample sheet via a fresh `image-reviewer`.
7. **Voice & Sound-Feel check (mandatory before finish):** Alongside visual review, check pacing (`words/s <= 3.3` from `voice_check.py`), natural spoken variety (flag repeated sentence openers like `"So you..."` 3+ times in `audio/narration.txt`), and music/SFX mood fit (confirm tracks fit the tone by listening/content, never chosen blindly by filename, and `music_drop` beats land cleanly). Record findings in section `C` of `review/round_N.md`.

## Task
You are checking a narrated explainer video for faults, using its chosen portrait or landscape format. Each strip row is a shot: left is shortly after the cut, middle is the middle, right is shortly before the end. Additional samples may capture late overlays or other events. The shot list explains the intended action and topic.
Do not judge beauty or similarity to a reference. Report only what is **broken**:

| Code | Fault |
|---|---|
| V | Obscured: the hero or lettering is hidden behind something. **Subtitle exception:** its fixed position is 64% of image height, and it may overlap the hero. Report it only when it makes necessary lettering or numbers unreadable, such as a box number, counter or sign. |
| A | Cropped: the hero or lettering extends outside the image. |
| U | Unreadable: lettering is too small, angled, dark or blurred. |
| S | Wrong or duplicate text: a typo, doubled word ("MAY MAY"), two overlapping numbers, or a number inconsistent with the shot list. |
| D | Intersection: a character inside an object, a hand inside a desk, or a part floating without support. |
| L | Empty or frozen: nothing is visible, or the beginning and end are identical. |
| F | Looks like a fault: a flash blows out the image, colour jumps, or an object appears without reason. |
| Z | Number without a clear referent: what does it describe, and in what unit? For example, a total displayed on one individual item. |
| M | Visual monotony / repetition: **3+ consecutive shots** repeat the same room, camera angle, framing, and action without a clear visual shift, or the entire short stays stuck in one unchanging corner. |

Also answer:
- **T (Topic):** per shot yes/no — does the image show something from this topic? No means the image could appear unchanged in a video about something else: an empty stage, a generic face, or an unrelated calendar.
- **Visual Variety & Voice/Sound-Feel:** note any monotonous shot runs (`M`, 3+ consecutive similar frames or single-corner short) and, when checking audio/script in task 08, flag pacing `> 3.3 words/s`, repeated sentence openers (`"So you..."` 3+ times), or music/SFX that clashes with the mood.

Use exactly this response format, without an introduction:
```
A. Faults (only shots with faults; "none" is allowed)
| No. | Code | Exact fault and image location | Repair in one sentence |
B. Topic: No for shots ..., ... (X of Y)
C. Variety & Sound-Feel:
- Visual variety (M): <OK or monotonous runs, e.g. shots 12-15 same kitchen corner/angle -> vary setting or framing>
- Voice & sound-feel: <pacing words/s, opener repetition check, music/SFX mood fit — or "n/a (sheets-only batch)">
```

## Blind comparison (outside the repair loop)
At most once at the end, record a measurement in `RUNLOG.md`; **never use it as a repair instruction**:
`node workshop/run_python.js workshop/contact_sheet.py --blind <video>/render/round_N <style>`.
A fresh reviewer receives only `_blind_A.jpg` and `_blind_B.jpg`: "One image sequence is a style reference and the other is a new reconstruction. Which is the reference, A or B? State confident, leaning, or guessing."
The runlog records only whether the reference was identified and with what confidence. This measures recognisability of origin, not quality. Use only references that the package is allowed to distribute; its supplied references are original renderings.

