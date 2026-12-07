# 04 - Generate and check the approved voice

**Inputs:** explicit version approval in `<video>/script.md`, `video.json` with voice, tempo 1.0, and sentence pause (default `0.16` s; override per line via `N|Sentence|0.40` for comedic beats), approved text copied without content changes to `<video>/audio/narration.txt` as `N|Sentence` with `*asterisks*` on stressed payoff words and numbers.

**Commands:**
```
node workshop/run_python.js workshop/voice.py <video>
node workshop/run_python.js workshop/voice_check.py <video>
```
Optional samples use `node workshop/run_python.js workshop/voice_samples.py --text-file <sentence.txt> --tempo 1.0`; keep long text in a UTF-8 file.

**Output files:** `<video>/audio/raw/voice.wav`, `<video>/audio/words.json`, and findings in `<video>/RUNLOG.md`.

**Done when:** only the approved narration was generated, word timing exists, pause/volume/timing checks pass, **measured speaking rate is `<= 3.3 words/s`** (if `voice_check.py` reports `> 3.3 words/s`, stop and trim the script with renewed user approval BEFORE creating the shot list!), `*asterisks*` are present for yellow subtitle emphasis, and inter-sentence pause share is snappy (warn > 18%). Listen to suspicious boundaries. If the narration needs a content change, return to text checks and renewed script approval before continuing.
