# Fixed questions (start and final review)

Ask in ordinary chat or with the agent's available question tool, with at most four questions at a time.
Each question must be understandable on its own. Save answers verbatim in `videos/<video>/answers.md`.

## At the start: format and topic
1. "Which format do you want: a Short in portrait 9:16, or a longer video in landscape 16:9?"
2. "Do you have a topic in mind, or would you like topic suggestions?" Options: "I have a topic" and "Suggest topics".
- Do not ask again for information already stated in the user's opening request.
- **Suggestions requested:** propose a small, surprising, verifiable story about a person or machine that can be told visually in the chosen format. If the kit root contains a topic backlog (`topics.json`), use its next suitable open entry as a suggestion. Prefer topics whose objects already exist in `styles/boxfigure/prefab/`, because they cost less to build. Present the proposed topic and **wait for the user to confirm it**. A request for suggestions does not authorise choosing a detailed story on the user's behalf.
- Record the chosen format and confirmed topic in the video's project files. Later, present the **complete narration script in chat** and wait for an explicit script OK before voice, shot list, assets or production. A topic OK is not a script OK.

## Defaults (without additional questions)
Box-figure explainer style, an engaging tone with a turn, approximately 50 seconds for a Short, voice `af_heart`, tempo 1.0, music `day-jobs.mp3`, sound mode `shortform`.
The chosen format takes precedence; do not assume portrait. User-specified preferences override these defaults. Voice samples: `workshop/voice_samples.py`. A custom look: `styles/OWN_STYLE.md`. Other included music choices: `video-games.mp3`, `big-ass-robots.mp3`, or no music.
Economy mode is standard: reuse prefabs, catalog items, CC0 stock models (`asset_search.py`), and lightweight backdrop/primitive shifts, aim for **2–3 new custom-coded hero objects** (soft target; confirm scope with the user if a story genuinely needs more), build scenes in parts and perform one review round. Use at most 2-3 helpers concurrently; work sequentially when helpers are unavailable.

## At the end: one set of questions
Ask only after the video is open and the user has watched it.
1. "How do you like the video overall?" Options: "Very good", "Good, with small issues", "So-so", "I don't like it".
2. "What bothered you most?" Allow multiple answers: "Images do not match the narration", "Too dark / wrong look", "Voice or sound", "Repetitive / boring", plus the user's own words.
3. "What worked really well?" Options: "Images", "Script", "Sound", "Pace", plus the user's own words.
4. "How much effort did this take you?" Options: "None", "Manageable", "Too many steps / too much waiting", "There were errors I had to fix".
Record all answers and free comments verbatim in `VERDICT.md`, followed by one sentence stating whether the critic found the reported problems: yes / partly / no, with shot numbers.
If the user requests changes in these answers or afterwards, implement them and finish the video again. Otherwise the run ends here. Publishing is a separate action requiring authorisation.
