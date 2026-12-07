# Your own look

Use this when the user chooses a look other than the box-figure explainer style during the opening questions.
A look consists of lighting, colour, post-processing and subtitles. Scenes, figures and the engine stay the same.
Keep it in its own folder, `styles/<lookname>/`. You may create that folder; keep `styles/boxfigure/` as a reusable baseline.

## Create the look after the opening questions
1. Copy `styles/boxfigure/style.js` to `styles/<lookname>/style.js`, then adjust only the relevant values:
   - `FRAME.look`: `exposure` (brighter: 1.4–1.8), `vignette` (less: 0.2–0.4), `shadowColor` (lighter, for example `#5a5470`),
     `shadowStrength` (softer: 0.3–0.5), `saturation` (pastel: 0.7; vivid: 1.1), `bloomStrength` (0.2–0.5).
   - `LIGHT`: `sky` (ambient light, brighter intensity: 0.9–1.4), `warm`, `edge`, `background` (lighter, for example `#cfe3f5`),
     `fog` (match the background colour and keep its density low).
   - `COLORS`: choose the colour code for loss, gain, value, base tone and UI to suit the look.
   - `SUBTITLE`: adjust `white`, `yellow` and `outline`; retain `style: 'pixel'`, as no other font style is currently supplied.
   - Keep `FIGURE` and `GUIDE`. Set `FRAME.W/H` for the format approved by the user; retain the frame rate.
2. Write five to ten lines in `styles/<lookname>/STYLE.md` describing the requested look and listing the values chosen.
3. Set `"style": "<lookname>"` in `video.json`. The bundled check profiles are `boxfigure_short` and `boxfigure_long`;
   for a substantially different look, add a named profile in `workshop/targets/styles.json` with suitable visual ranges.
   Retain technical, loudness and speech checks, and document why the visual ranges differ.
4. Use **absolute** prefab scene paths in `film.html`, because the custom look has no prefab folder of its own:
   `scene: '/styles/boxfigure/prefab/desk'` rather than `scene: 'prefab/desk'`.
5. **Make a sample image before building anything else:** render a supplied prefab using the new look:
   `node workshop/accept.js styles/boxfigure/prefab/desk.js styles/boxfigure/reference/family.png <lookname>`.
   Inspect it, adjust values, and stop after at most three rounds. Copy the sample to `videos/<video>/look_sample.png`.

## Limits
- The supplied scenes were built for dark rooms with pools of light. Some look too empty under bright lighting.
  In that case, build a room with walls, a floor and a window, and record which scene did not fit under “Tools” in the run log.
- The brightness and near-black targets of the box-figure look do not apply to every other look. Set the custom profile accordingly;
  keep technical, loudness and pacing checks active.
