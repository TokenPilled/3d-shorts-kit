# Box-figure style: event vocabulary and prefabs

The shot list (`workshop/SHOTLIST_TEMPLATE.md`) chooses an event for each shot. This page lists the style's event types
and the prefab scenes that can already produce them. Event types belong to the style. Objects belong to the topic: use
what your story needs rather than copying the subject of an example.

## 1. Event vocabulary
| Event | Visual example | Available building block |
|---|---|---|
| Fills or empties | Coins fill a ring | `item` for coins; a shelf wall needs a scene |
| Opens or closes | A crate opens and light pours out; a carton carries a “DO NOT OPEN” note | `item` with the crate variant |
| Rolls and locks into place | A reel stops on the selected object; use only for an actual draw | `screen` reel UI |
| Falls, strikes or gets stamped | A card breaks; a stamp hits paper | `sign` stamp; a separate paper action may need a scene |
| Multiplies | A card becomes a wall of cards; windows light up one by one; cartons stack | A shelf or facade scene |
| Types one character at a time | “JULY 2023” | `sign` with `kind: 'typing'` |
| Counts up | Hours rise from 3 to 30; a pile's quantity rises from 5,200 to 10,000; counting starts at the cut | `sign` with `counter` or `price`, or `screen` |
| Two things overlap | Image over image; a magnifier reveals a hidden number | A scene combining the relevant objects |
| Light changes colour | A blue ring turns gold; a warm flash marks “30 hours” | `item`, or the scene light rig |
| Face changes expression | Tired to shocked | `reaction` |
| A hand acts | Mouse click, phone use, holding something up, dropping a coin into a savings box | `desk`, `phone`, or a custom hand action |
| Comic symbol appears | A question above a crate; a speech bubble changes from “...” to “1.2 IS LOW” | `comic` |

The weakest option is a sign carrying the whole picture by itself, or a bare counter. When an action can show the same idea,
prefer the action. Attach signs to something that is doing something.

## 2. Supplied prefabs (`prefab/`)
The module interface is documented in `workshop/engine/CHEATSHEET.md`. Each file's opening comment lists its `opt` fields,
events, camera suggestion and named parts. Historical visual reviews covered the variants below; they do not replace inspection
of a new video, and their internal review sheets are not distributed in this kit.

| Scene | File | Built-in events | Suggested camera | Review guidance |
|---|---|---|---|---|
| Large facial reaction | `reaction.js` | Expression A to B, head jolt, light change, flash | `face` | Inspect facial lighting after a light change |
| Main figure at a desk | `desk.js` | Types, clicks, leans back, starts in surprise; monitor event | `overShoulder` | Check screen visibility and shoulder framing |
| Screen with UI | `screen.js` + `_ui.js` | Reel stops, counter, list, bar, notification, search, graph, offers | `detail` | Inspect the stopped reel as well as motion |
| Phone in a hand | `phone.js` | Message, call, offer, vibration | `close` | Check the hand and readable display |
| Object in the dark | `item.js` | Turns, ring changes blue to gold or red, coins, counting price tag, opening crate | `close` | Inspect crate, coloured gem and light cone; rays belong at the event word |
| Price tag, counter, typing text, calendar, stamp | `sign.js` | Counts, rolls, types, tears off, stamps | `close` | Price, counter, typing and calendar were visually reviewed; stamp still needs attention to its accent and reference comparison |
| Comic symbols | `comic.js`; exports `char()` for other scenes | Question, exclamation, sweat, thought and speech bubble, sparkle, coins | `close` | Question and speech variants were visually reviewed |
| Paper, crowd as silhouettes, shelf wall | No dedicated prefab | Build from existing parts when required | Choose for the action | Future extensions |

Generally reusable: `reaction`, `desk`, `phone`, `screen` without a draw reel, `comic`, and `sign` with typing, calendar or counter.
A pedestal in a light cone, price tag, draw reel or crate belongs only in a topic that actually calls for it.

Build the objects of the current topic. A fully custom story can require six to ten distinct objects, while the prefabs provide figures,
faces, screens and text. **Economy mode targets 2–3 new custom-coded hero objects** (objects needing their own JS module + `accept.js` build/review cycle) as a soft budget, not a hard block: existing prefabs, accepted catalog items, CC0 stock 3D models fetched via `workshop/asset_search.py` (Poly Haven & 22 Kenney packs), and lightweight inline primitives or backdrop/palette/lighting shifts (`K.box`, `stage()`, simple stage wall swaps) do not count against it. If a story genuinely needs more than 3 custom hero objects (e.g., on Day 1 when `catalog.json` is empty), note the count in `script.md`/`shotlist.md` and confirm scope with the user instead of cramming unrelated props into one composite bundle. New complex rooms or custom character rigs still require explicit user approval. Build scenes in parts and use one planned review round.
