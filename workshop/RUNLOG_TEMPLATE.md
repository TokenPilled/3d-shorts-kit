# Runlog template (per video: `videos/<video>/RUNLOG.md`)

Update after each work session, not only at the end. Keep it short and concrete. Working state belongs in project files, not separate handover notes.

Log running token usage at milestones (`03`, `06`, `07`, `08`, `09`) with:
```
node workshop/run_python.js workshop/token_usage.py videos/<name> --markdown
```
Economy-mode target for a short: **18–24 shots**, **2–3 custom-coded hero objects** (soft target; prefabs, catalog items, CC0 stock via `asset_search.py`, and lightweight inline primitives/backdrop shifts excluded), **<= 12 total subagents**, **~15M total tokens**.

```
# Runlog <video>
Kit revision: <date and source revision>
Topic | Look | Voice/tempo | Audio duration | Number of shots (target 18-24) | Custom hero objects (target 2-3)

## Session 1 / 2 / 3
- Tokens (from token_usage.py --markdown): <total, coordinator, subagents, subagent count>
- Approximate number of steps: <for example, 60>
- What ran smoothly:
- Where it failed (step, file, exact error message, solution):
- Tried & rejected (camera/target variants NOT to repeat in later fixers):

## Token usage by milestone
| Task | Subagents | Total tokens | Notes |
|---|---|---|---|
| 03 Script & approval | | | (recommended fresh coordinator chat next) |
| 06 Objects | | | |
| 07 Scenes | | | |
| 08 Review & fixes | | | |
| 09 Finish | | | |

## Review rounds
- Round 1: geometry x/y, n messages, critic: findings in X of Y shots, variety (M), voice/sound-feel
- Partial re-check (only affected shots): ...

## Tools (faults or gaps in workshop/ and styles/ that required workarounds)
| File / component | Problem | Workaround | Suggestion |

## Ideas
- What would make the next video easier or better?
```
