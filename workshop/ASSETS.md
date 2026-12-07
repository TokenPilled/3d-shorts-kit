# Asset search: use ready-made free models before building (core)

When a film needs an object, use this order:
1. **Catalogue:** `node workshop/run_python.js workshop/asset_search.py list`. Its entries have already been accepted. In the film: `await catalogItem('<thing>')`.
2. **Asset search** (this page): find a free model, inspect it in the style and add it to the catalogue.
3. **Build it** following `ACCEPTANCE.md`. This costs more, but is necessary for things that are not available, including machines, scenes with mechanisms and characters.
4. **Fallback:** a sign, silhouette or symbol if the other options fail.

Every new catalogue entry remains available for later videos, and the collection grows with each film. Existing `styles/boxfigure/prefab/` items, accepted catalogue entries, CC0 stock 3D models fetched via `workshop/asset_search.py` (Poly Haven & 22 Kenney packs), and lightweight inline primitives or backdrop/lighting shifts (`K.box`, `stage()`, simple stage wall swaps) do **not** count against the custom-object budget. In economy mode, aim for **2–3 new custom-coded hero objects** per video (those needing their own JS module + `accept.js` build/review cycle); if a story genuinely needs more — especially on Day 1 when `catalog.json` is empty — note the count and confirm scope with the user rather than cramming unrelated props into one composite bundle.

## Sources (no account, no key, CC0 only)
- **Poly Haven:** models of furniture, tools, containers, plants, food and industrial objects, listed through its current API. Many are photorealistic scans.
- **Kenney packs:** low-poly building blocks for furniture, food, cities, cars, nature, pirates, castles, space, trains, ships and more. Download them once with `asset_search.py packs`; the downloader checks the licence file.
- Sources requiring a key, such as Poly Pizza and Sketchfab, are excluded. Quaternius is not used for automatic downloads.
- These sources use CC0, so attribution is not required. `catalog.json` still records the source and author. Verify the licence of every downloaded item rather than assuming a source's name is sufficient.

## Procedure for one object
1. **Search** using English words; try two or three variants:
   `node workshop/run_python.js workshop/asset_search.py search barrel wine` (other searches might use `cash register` or `anvil`).
2. **Contact sheet** with 2-5 candidates. They are downloaded, checked and rendered in the style:
   `node workshop/run_python.js workshop/asset_search.py sheet <thing> <id> <id> ...` produces `workshop/assets/sheets/<thing>.png`.
   The "Style" field is the reference; the numbered fields are candidates.
3. **Select via a fresh read-only `image-reviewer` (do not open candidate sheets in the coordinator or builders):** A disposable reviewer (max 3–4 sheets loaded in parallel in one turn) picks the best candidate number per sheet: can you recognise the thing immediately? Does it fit the style field: matte, strongly coloured, not too photographic? Is it facing the right way?
   Do not mix colourful, angular Kenney models and photographic Poly Haven scans indiscriminately within one scene.
4. **Add to the catalogue:**
   `node workshop/run_python.js workshop/asset_search.py take <thing> <id> hero 1.1 texture`
   Supply the role (`hero` or `backdrop`), height in film metres and coating (`texture` or `flat`).
   `flat` turns a scan into a calmer low-poly object with one colour per material.
5. **Cold recognition:** a fresh reviewer sees the sheet without the object's name and receives only the selected number.
   Task: "What does field <N> show? Answer in one to three words. Does it fit the 'Style' field? Answer yes or no, with one sentence."
   Save the finding in `objects/cold_recognition.md`.
   Give the reviewer a **neutrally named copy** of the sheet, such as `sheet_1.png`, without the adjacent `.json`: filenames and JSON can reveal the intended object. If the reviewer names a different thing, reject the candidate and commission a built object. Without helpers, perform a separate recognition pass and record that it was not independent.

## In the film
```js
import { catalogItem } from '/workshop/engine/props.js';
export default async function (ctx) {
  const barrel = await catalogItem('barrel', { height: 1.2 }); // Overrides the catalogue's height.
  ctx.g.add(barrel);
  return { hero: barrel, anim(tl) { barrel.rotation.y = tl * 0.3; } };
}
```
Options: `height`, `dims: 'width'` (fit width instead of height), `coat: 'texture' | 'flat'`, `color` (one colour for the whole object, such as gold for a moment about value), and `saturation` (default 1.3). The scene must be `async`; `film.js` waits for it.
Found models are static. Animate their position, rotation and scale in `anim`. Moving individual parts is possible only when the model has separate parts, as some Kenney models do. Build an object yourself when its mechanism matters.

## Download checks
Downloads first enter `assets/quarantine/`. Only `.gltf/.glb/.bin/.png/.jpg` are allowed; a file may be at most 60 MB and a model at most 150 MB.
Checks cover the glTF 2 header, every reference (no external addresses, no paths outside the folder, all files present), and the checksum where supplied by Poly Haven.
Only then does the model move to `assets/stock/` or `assets/packs/`. Models are data, not code.
Downloaded content is excluded from Git by `.gitignore`; `catalog.json` is retained.
