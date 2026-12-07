# Script: core rules for every style

The style's structure, openings and review questions are in `styles/<style>/SCRIPT.md`. This document contains the shared writing and review rules.

**Precondition:** the user has chosen the topic. After research, text checks and revision, show the complete narration together with a short explanation of conflict, turn and resolution. All production remains blocked until the user explicitly approves the script (`WORKFLOW.md`). Text reviewers do not replace that approval.

## Required writing direction

The accepted direction is **simple, concrete and naturally spoken, so a child can follow it on first hearing**. `examples/script_example.txt` is a worked language example. Logical consistency alone does not establish that the narration sounds natural.

- Use familiar words, concrete events, clear references and one thought per sentence. Tell it simply without writing in a babyish voice.
- Tell the story through action and consequence: what does someone do to you, what do you want as a result, what do you do, and what follows? Let feelings emerge from concrete events.
- Use naturally spoken sentences, with short beats where they matter. There is no requirement for long sentences, specialist terms, word quotas or a particular film length.
- Do not insert separate theoretical objections into the narration. Make events plausible through clear action; do not exclude every imaginable alternative with extra rules.
- A crucial consequence can be stated plainly once if it would otherwise be unclear. For example: “One tap, and the day is gone. So is your decision to quit.” Clarity matters more than artificially hiding information.
- Introduce direct speech and the final judgment clearly. Develop beginning and ending together; do not add a moral after the payoff.
- Text reviewers must identify difficult words, unclear connections and stiff descriptions of procedures precisely. Logical consistency alone is not language acceptance; compare doubtful passages with the worked example.

This is a language preference for future stories, rather than a requirement to use memory topics, offices or this particular plot. Topic variety and the user's script approval remain mandatory.

## 1. Rules

1. **Every sentence needs a picture:** more precisely, an action that can be shown. Rewrite sentences that can only be illustrated as “people talking.”
2. **The first sentence carries the video.** No preamble or greeting. Withhold the resolution, **but never the premise**. After sentence one, at most about eight seconds, a viewer should know in everyday words *what* happened, even if this almost gives it away: for example, “A millionaire bought an entire monastery and shipped it to America in crates.” Hold back the how and why. The opening shots show that exact premise visually, such as a monastery disappearing into an enormous crate.
3. **Never describe what the viewer can already see.**
4. **Check facts before writing**, with sources. Read the primary source first. Mark invented material. Rounding is acceptable; inventing facts is not.
5. **Develop beginning and ending together.** The ending returns to the opening and finishes on its final word. While writing, read the last sentence directly before the first: a natural narration loop returns to the opening and makes it feel different with the knowledge gained from the story. Repeating a word alone is insufficient. Do not append a moral after the effective ending. Seamless picture and sound transitions are a separate later check.
6. **Understandable without background knowledge:** what is it, why is it unusual, what was the problem, how did it end? Use context → problem → attempt → turn → resolution. Explain technical terms on first use in at most eight words.
7. **Connect sentences.** Each follows the preceding one through “but,” “so,” “because,” or an equivalent causal connection. Avoid a list of unrelated events.
8. **Say exactly who did what.** Superlatives must be no stronger than their source. Keep references clear.
9. **The narration must not pretend the picture shows the actual original.** Everything on screen is an original reconstruction.
10. **Length & speaking-rate stop (`words/s <= 3.3`):** Script quality takes precedence over runtime, **but speaking rate above 3.3 words/s is a script-phase stop** (it sounds rushed and cannot be fixed later without regenerating voice and re-approving the script). For a 45–50 s short at tempo 1.0, target **~120–150 words**. Before presenting the script, run `node workshop/run_python.js workshop/voice_check.py --script <video>` and trim if it exceeds `3.3 words/s` (and re-check right after task 04 voice generation before creating the shot list).
11. **For a what-if story with a twist:** a foreseeable consequence of the premise, more of the same, or an arbitrarily foolish act by the protagonist does not count as a turn. Identify the character's understandable goal, the attempt it motivates, the prepared new discovery or consequence that changes the situation, and how this answers the opening question. Do not invent a new rule at the end as a substitute. For example, many lazy clones are a predictable escalation; an unexplained hope that unplugging something will delete them does not create a real twist.
12. **A what-if addresses the viewer directly.** Open with “Imagine if you …” or “What if you …” and use the second person throughout: “you,” “your.” Use a simple, immediately understandable conflict. Complicated nested mechanisms do not replace a good turn.

## 2. Format: `audio/narration.txt`

Use `N|Sentence`, write numbers as words, use `*asterisks*` for emphasis, and spell proper names phonetically when the voice would otherwise mispronounce them.

Alongside the narration, maintain `script.md` with a table: sentence | action (who does what) | number and its picture | source. Its approval section records the chosen topic, script version presented, approval status and reference to the user's actual reply. Use **waiting for topic / waiting for script approval / script approved**. Existing voice, assets or renders do not prove approval. Record progress in `RUNLOG.md`, review findings under `review/`, and resolved production questions in `answers.md`.

## 3. Required before voice generation

**Self-checks BEFORE the first script review (mandatory):**
- **Custom-object estimate (1 line, soft economy check):** Count the distinct new **custom-coded hero objects** your draft implies (objects needing their own JS module + `accept.js` build & image-review cycle). Recommended economy target: **2–3**. Existing `styles/boxfigure/prefab/` items, accepted catalog items, CC0 stock 3D models fetched via `workshop/asset_search.py` (Poly Haven & 22 Kenney packs), and lightweight inline primitives or backdrop/palette/lighting shifts (`K.box`, `stage()`, simple stage wall swaps) do **not** count. This is a soft target, not a hard abort gate: if a story genuinely needs more than 3 custom hero objects (e.g., on Day 1 when `catalog.json` is empty), note the expected count in `script.md` and confirm scope with the user instead of cramming unrelated props into one composite bundle or forcing everything onto one desk/screen.
- **Speaking-rate stop:** Run `node workshop/run_python.js workshop/voice_check.py --script <video>` — if estimated rate is **`> 3.3 words/s`** (~120–150 words for a 45–50 s short at tempo 1.0), trim before review/approval.

Use three independent text reviews. With helpers, run at most three at once; without helpers, perform the same checks sequentially and keep each perspective explicit.

- **Script critic:** check rules 1–12 and the questions in `styles/<style>/SCRIPT.md`. Name the sentence for every deduction. Flag repetitive spoken phrasing (e.g., repeating the same sentence opener like `"So you..."` 3+ times) and check whether the implied custom-coded hero objects fit near the **2–3** soft economy target (prefabs, catalog items, CC0 stock models via `asset_search.py`, and lightweight inline primitives/backdrop shifts do not count; flag > 3 for user scope confirmation rather than aborting a strong story or forcing awkward composite bundles). If a twist is required, distinguish the expected outcome from the actual turn. Do not accept predictable escalation because it is easy to animate, follows the style formula or fits the prefab library. Does the character act understandably, or does the ending work only because they do something obviously senseless?
- **Fact-checker:** read narration and sources. Check every claim, beyond numbers alone: names, dates, order, who did what, cause and effect; recalculate arithmetic. Use a table: sentence | claim | source | supported / change. Check content rather than adding unrelated legal discussion.
- **Cold-viewer test:** read only the narration. First, after sentence one alone, answer “What happened?” (rule 2: was the premise understood?) and state the expected outcome. Then answer each of the four questions from rule 6 in one sentence and identify every point where the story becomes hard to follow. If a twist is required, what actually changed the expectation? Explicitly flag an ending that is clear but predictable from the beginning as a weak or missing twist.
- After every script change, repeat fact-checking and the cold-viewer test. Ask a helper follow-up questions only after its report has arrived.
- Then present the complete revised script and remaining findings to the user. **STOP until the user explicitly approves this version.** Present later content changes again before resuming production.
