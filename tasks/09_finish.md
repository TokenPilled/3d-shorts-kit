# 09 - Finish, verify and deliver

**Inputs:** approved script, reviewed film, `video.json`, checked voice and word timings, sound downloads and review results.

**Command:**
```
node workshop/finish.js <video>
node workshop/run_python.js workshop/token_usage.py videos/<name> --markdown
```
This checks the raw voice, renders, mixes, muxes and checks the MP4. Severe darkness (`share_almost_black > 0.45`, low brightness) and mostly static cameras now fail hard checks unless `--allow-style-warnings` is explicitly justified. Target the soft style band (`brightness 0.12–0.20`, `share_almost_black 0.10–0.25`) so lighting stays neither crushed black nor washed out. Do not bypass a voice or style finding without inspecting and recording why. Fix hard errors before delivery; assess soft warnings and any repetitive-SFX or missing-music warnings from `mix.py`. Inspect the finished film with sound where available, including music fit, pauses, volume, the turn and the ending. A successful command is technical evidence, not the user's editorial approval.

**Output files:** `<video>/<name>.mp4`, its `_check.md` report, render/mix intermediates, updated `RUNLOG.md` (with final `token_usage.py --markdown` table); after viewing, `VERDICT.md` and `review/user_notes.md`.

**Done when:** the MP4 has the selected dimensions and frame rate, sound and technical checks pass, measured token usage is logged, and remaining limitations are stated. Deliver one final MP4 and a short verification account (including total tokens and subagent count). Ask the feedback questions from `workshop/QUESTIONS.md` after the user watches. Apply requested changes as targeted work. No upload or publishing.
