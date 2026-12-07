# Box-figure explainer style: visual targets

These values apply to the box-figure explainer style. The core workflow (`workshop/WORKFLOW.md`) reads the style configuration;
it does not hard-code these artistic targets. Use the kit's own reference images to compare light, surface and expression.
Stories, figures and text must belong to the current project.

| File | Contents |
|---|---|
| `STYLE.md` | This page: measurements, recurring thread, figures and camera guidance |
| `SCRIPT.md` | Script structure, openings, exclusions and critic questions |
| `EVENTS.md` | Event vocabulary and supplied prefabs; explains when topic-specific motifs fit |
| `style.js` | The engine values for `film({ style: 'boxfigure' })` |
| `reference/family.png` | A contact sheet of the kit's own selected reference frames |
| `reference/frames/` | Individual reference frames for acceptance comparisons |
| `prefab/` | Reusable standard scenes for this style |

Use the supplied reference files and visual criteria below. Private source-review boards and third-party screenshot strips from
earlier development are not part of this kit.

## 1. Measurements
| Value | Target | Basis |
|---|---|---|
| Brightness, median | 0.13–0.16 | Visual reference measurements; warning range is configured in the check profile |
| Saturation | 0.57–0.67; about 0.50–0.60 with the kit's measurement formula | Reference measurements |
| Nearly black, below 0.04 | 15–21% | Reference measurements |
| Shadow colour | Dark blue, never neutral black; `#0b0c1b` | Reference measurements |
| Cuts | About 1.5 s per shot on average, median 1.1–1.5 s; roughly 40 shot-list rows for 60 s | Editing guidance |
| Speech | Kokoro speed 1.0: about 2.8 words/s; warning range 2.4–3.3 words/s | Measure actual narration; the older 3.5–4 words/s target assumed a faster voice |
| Length | A short of 50–55 s is roughly 140–155 words at 2.8 words/s, before pauses; more words require more shots | Duration guidance |
| Subtitles | 5×7 pixel font, pure white `#ffffff`; numbers and stressed words yellow; 1–3 words; uppercase height about 34 px and width about 40 px per character at 1080 px video width, using cells 7×5 px; hard black outline about 4 px, no glow | Font reference measurements; placement follows `style.js` (`y: 0.64`, lower middle safe area) |
| Sound | −14 LUFS; voice in front, 8-bit and arcade-style effects on events, quiet lo-fi bed | Mix target |

## 2. Light and materials
- **Readable ambient lift**, hemisphere intensity 0.55–0.75; **one warm key on the hero** (distance-compensated in `film.js`) and **a cool rim behind it** to define the edge.
  The hero is the brightest and most colourful thing in the shot, while its surface detail stays visible and dark backgrounds stay rich midnight blue rather than pitch black.
- **Light changes with the event:** a flash at a reel stop, blue turns gold with value, a red glow marks danger.
- Flat boxes, matte materials (`MeshLambertMaterial`), no rounded plastic look and no glass in front of the main action.
- Create glow rather than relying on cast shadows: bloom, pools of light, vignette and airborne dust.
- **The setting is the topic's actual place in the dark**: a room, workshop, warehouse, street or stage, with depth and objects.
  A pedestal in a light cone or a ring of rays is a topic-specific motif, not a required background.
- Colour code: red means loss or danger, green means gain, gold means value. **Base tone:** one saturated dark colour per video
  or section, such as blue, purple, teal or warm brown. Change it when the story calls for it.

## 3. Recurring thread
Choose the thread in the first shot-list row:
- **Main figure:** a person does something. They appear in the opening frame, have a large on-screen presence for roughly one third
  of the running time, and their changing expression gives the story its beat.
- **Machine:** a device from the topic explains the mechanism. Cover it in three to six shots as its parts act in turn. People can be
  silhouettes with speech bubbles when they are secondary to the mechanism.
- Both can work together. Show the thread in the first frame and return to it at least every four or five shots, **with a new action each time**:
  buys, packs, attaches a note, stacks, plans.
- Use about three to five settings per short and revisit them. Never repeat an identical image.

## 4. Figures and faces
- Box-shaped body as in `figure3.js`: cuboid head, hoodie, headphones, hair made from cubes.
- Face: expressive enough to read, without excess detail. Large eyes with irises and lids, strong brows, small mouth, blush and a hinted nose.
  Dot eyes are too little. Jointed fingers, cuffs and buckles are too much for this style. Compare with the kit's own face reference.
- Change expression on a word, for example tired to shock in 0.1 s. A large frontal face is welcome when the reaction carries the point.
- Keep subtle rest motion active: breathing, a blink every two to four seconds, small head movement. On comedic twists, shocks or payoffs, lean into bold reactions (large frontal faces, `figure4.js` reaction bounce, camera `punch` or `shake`) rather than holding stiff medium shots.
- Comic accents: question mark, sweat drop, “...” bubble, sparkles, coins. One clear visual gag per beat beats multiple cluttered UI labels.

## 5. Camera guidance
Plan cameras in the shot list; these proportions are not applied automatically.
- Every shot has an active move (`move >= 0.10`, usually a push-in). Do not shrink `move` to `0.04–0.06` to avoid walls—let `keepInside` handle wall safety. Use `camera: { punch: { at, zoom, dur } }` for punchline snap-ins and `camera: { shake: { at, amp, dur } }` for impacts/door kicks. Avoid leaving the camera still for more than four frames.
- About 40% are viewed from above (`fromTop` or `height` of 20–30°), about 25% are tilted slightly (8–16°), the rest are straight.
- Roughly every third shot shows a face or hand.
- Turn screens and cards towards the camera, with no more than 35° deviation.
- Keep the camera clear of walls and surrounding geometry throughout the move; inspect the start and end as well as the midpoint.

## 6. Object acceptance (`workshop/ACCEPTANCE.md`)
- Compare against the family sheet, `reference/family.png`, rather than treating one reference frame as the whole style.
- **Surface:** large areas need structure: pixel texture, drawn pattern or seams. Small parts may be flat-coloured, such as a stamp handle
  or a case latch.
- **Accent:** at least one glowing edge, display, line or piece of text using a glow material.
- Use `reference/object.png` or individual images in `reference/frames/` that match the light and surface under review. Compare those qualities,
  not the pictured subject. Do not require old named crops from unavailable private or third-party screenshot collections.

## 7. What stays consistent across stories
Earlier visual comparisons covered several stories within one narrow topic. Treat the following as useful style observations,
not evidence that the same motifs suit every topic:
- Build the thing the sentence names, often through a simple visual translation: a savings box for savings, a facade for thousands.
  Change the objects with the story; do not copy topic-specific props by default.
- One motif develops over two to four cuts, then another arrives: an object, its price, then ten copies; a magnifier, then moving digits.
- The event is already underway at the cut: things fall, numbers count, windows light up. Do not wait for the word to start every action.
- In-world writing uses the same pixel font as subtitles, for example “PATCH NOTES”, “YEAR 2024” or “GRAND FINAL”.
- Keep a dark location with a saturated base colour, light on the hero and a vignette.
