# Shot-list template (core)

Between the script and code. Result: `<video>/shotlist.md`, one row per shot. **Write code only after the shot list has passed the text tests.** Changing a row costs almost nothing; changing a built scene costs much more. Create the shot list only after the user has explicitly approved the complete script in chat.

The style package (`styles/<style>/`) supplies cutting pace (shot duration), continuity, event vocabulary, prefabs and camera guidelines.
**What is shown comes from the topic; how it is shown comes from the style.** Use motifs from the style references only when the topic needs the same thing.

## 0. Topic inventory (first, before the table)
One row for each script sentence: **objects, places and actions offered by the topic itself**. Use the script and sources: what was there, where was it, and who did what? Do not start with the prefab library.
```
S4: Objects: computer with fan, puzzle note, coffee cup | Places: room at night, server room | Actions: computes all night, fan howls, coins appear
```
Only then ask which prefab scene helps with each row. If an object from the topic is absent, search CC0 stock (`workshop/asset_search.py`) or build it rather than replacing it with a reference motif. Aim for the economy target of **2–3 new custom-coded hero objects** (objects needing their own JS module + `accept.js` build/review cycle); existing prefabs, accepted catalog items, CC0 stock 3D models (Poly Haven & 22 Kenney packs), and lightweight inline primitives or backdrop/palette/lighting shifts (`K.box`, `stage()`, simple stage wall swaps) do not count against that target. If the story genuinely needs more than 3 custom hero objects (especially on Day 1 when `catalog.json` is still empty), note the expected count in `shotlist.md` and confirm scope with the user instead of cramming unrelated props into one composite bundle or forcing everything onto one desk/screen. New complex rooms or custom character rigs still require explicit user approval before building. At turning points, also ask: what must the viewer understand here, and which image shows precisely that relationship?

## 1. Header
```
Video: <name> | Style: <style> | Format: <9:16 or 16:9> | Audio: <duration> s, <word count> words
Continuity: <as required by the style, for example main character "..." or machine "...">
Rooms: <no more than the style recommends, with names>
```

## 2. Table
| No. | Words | Event | Hero | Character | Camera | Sound |
|---|---|---|---|---|---|---|
| 01 | `1:'he'` - `1:'desk'` | He clicks; the screen counter jumps from 3 to 30 with a warm flash | Screen | tired -> alert | overShoulder, right, 20 degrees from above | click, counter |

- **Words:** from word to word as `sentence:'word'` (second occurrence: `sentence:'word'#2`). The cut occurs on the first word. This creates the cut list; nothing is divided automatically.
- **Event:** who or what does what, and what is different afterwards? One sentence with an action verb. A word in parentheses attaches the event to that word (`... jumps to 30 ('thirty')`).
- **Hero:** the object or character at the centre of attention. Every hero goes on the object list (`workshop/ACCEPTANCE.md`).
- **Character:** emotion before -> after, if a character appears; otherwise leave blank.
- **Camera:** a template (`close`, `detail`, `face`, `overShoulder`, `fromTop`, `wide`) with side, height and roll explicitly specified. The camera does exactly that and nothing else.
- **Sound:** one accent on the event.

## 3. Fixed rules
1. **Every row contains a visible change other than camera movement.** "The camera moves closer" is not an event.
2. **Plan the cuts;** do not generate them automatically.
3. **Image ideas come from the inventory (section 0).** At least one per sentence; for weak sentences and turning points, develop three and choose the strongest. Test: would the image make sense without audio?
4. **The film's main subject is its sharpest and most colourful object.** Nothing in front of it: no glass and no haze.
5. **Never repeat an image.** Rooms and characters may return; shots do not.
6. **Events attach to words,** never to converted timestamps.

## 4. Guidelines (not hard limits)
- A sign carrying the whole image, or a bare counter, is the weakest kind of event. If an action conveys the same thing, prefer it. Otherwise keep the sign.
- One image returns changed at the end: for example, "SALE" becomes "SALE ENDED".
- **The character returns, not the same shot.** Every return brings a new location, action or object. Do not use the same module with the same hero twice consecutively. A common failure is returning to a desk six times or repeatedly showing the same coin in a spotlight, even when the character belongs throughout the story.
- **Images from the topic:** at most about a quarter of the shots should fit unchanged into a video on another topic (a face, calendar or progress bar). This is a guideline; recurrence is allowed when the story visibly advances.
- Cutting pace, proportion of faces, overhead views and roll: follow the style package.

## 5. Text tests before building
Use two fresh reviewers for text only, concurrently when helpers are available. Without helpers, perform the tests sequentially. Never exceed 2-3 concurrent helpers overall.
1. **Retelling:** the reviewer receives **only the Event column**, without narration, and retells the story in five sentences. If this fails or an important step is absent, the images do not carry the story: change the affected rows. **Do not cram redundant text badges or UI banners into shots just to pass this test** — one clear visual gag or action per beat beats cluttered explanatory signs.
   Task: "Here is a list of image descriptions for a short film, one per shot. Explain the story in five sentences. Then identify the places where you had to guess."
2. **Most boring rows:** the reviewer receives the whole shot list and names the three most boring or literal rows, each with two stronger image ideas from the topic inventory, expressed in the event vocabulary.
3. **Images from the topic** (the same reviewer as test 2, in the same task; no third reviewer): "Could this image appear unchanged in a video on another topic? If so, it is not an image from this topic." List the shot numbers. If more than about a quarter fail, replace the weakest. Also check for **new claims introduced by the images:** numbers with unclear referents or units, or invented reactions by real people. For example, a total such as "$41 TOTAL" must refer to the full group, not appear to describe the value of one coin.
Write the findings below the table and incorporate the changes.
