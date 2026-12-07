"""Sum local agent token usage for a video production (zero model tokens, stdlib only).

Usage:
  python -I -X utf8 workshop/token_usage.py <video_dir> [--since YYYY-MM-DD] [--markdown] [--detail] [--budget 15]

Scans local Claude Code (~/.claude/projects) and Codex (~/.codex/sessions) JSONL
transcripts when present, matching sessions that touched <video_dir> by folder name
or path. Reports coordinator vs. subagent token totals, subagent count, token type
breakdown (cache_read, cache_creation, input, output), and flags runs that exceed
the economy budget (default: 15M tokens).

If no local transcripts are found (for example on another agent host), prints a
clear notice and exits 0.
"""

import argparse
import datetime
import json
import os
import sys
from pathlib import Path

BUCKETS = ("cache_read", "cache_creation", "input", "output")
DEFAULT_BUDGET_M = 15.0


def empty_usage():
    return dict.fromkeys(BUCKETS, 0)


def add_usage(target, source):
    for key in BUCKETS:
        target[key] += source.get(key, 0)


def total_tokens(usage):
    return sum(usage.values())


def fmt_tokens(value):
    if value >= 1_000_000:
        return f"{value / 1_000_000:.2f}M"
    if value >= 1_000:
        return f"{value / 1_000:.1f}K"
    return str(value)


def parse_since(value):
    if not value:
        return None
    dt = datetime.datetime.fromisoformat(value)
    return dt.timestamp()


def match_needles(video_dir):
    cleaned = video_dir.rstrip("/\\")
    name = Path(cleaned).name if cleaned else ""
    posix = Path(cleaned).as_posix() if cleaned else ""
    needles = [n for n in (name, posix) if n]
    return name or video_dir, list(dict.fromkeys(needles))


def text_matches(text, needles):
    return any(needle in text for needle in needles)


def parse_claude_file(path):
    usage = empty_usage()
    seen = set()
    replies = 0
    first_ts = None
    last_ts = None
    try:
        with path.open("r", encoding="utf-8", errors="replace") as fh:
            for line in fh:
                try:
                    record = json.loads(line)
                except ValueError:
                    continue
                ts = record.get("timestamp")
                if isinstance(ts, str) and ts:
                    first_ts = first_ts or ts
                    last_ts = ts
                msg = record.get("message")
                if not isinstance(msg, dict) or not isinstance(msg.get("usage"), dict):
                    continue
                msg_id = msg.get("id") or record.get("requestId") or record.get("uuid")
                if msg_id in seen:
                    continue
                seen.add(msg_id)
                replies += 1
                u = msg["usage"]
                usage["input"] += int(u.get("input_tokens") or 0)
                usage["cache_creation"] += int(u.get("cache_creation_input_tokens") or 0)
                usage["cache_read"] += int(u.get("cache_read_input_tokens") or 0)
                usage["output"] += int(u.get("output_tokens") or 0)
    except OSError:
        pass
    return usage, replies, first_ts, last_ts


def scan_claude(needles, since_ts, seen_sessions):
    config_root = Path(os.environ.get("CLAUDE_CONFIG_DIR", Path.home() / ".claude"))
    projects_dir = config_root / "projects"
    if not projects_dir.is_dir():
        return []

    sessions = []
    try:
        project_dirs = sorted(p for p in projects_dir.iterdir() if p.is_dir())
    except OSError:
        return []

    for proj_dir in project_dirs:
        try:
            candidates = sorted(proj_dir.glob("*.jsonl"), key=lambda p: p.stat().st_mtime)
        except OSError:
            continue
        for path in candidates:
            sid = path.stem
            if ("claude", sid) in seen_sessions:
                continue
            try:
                if since_ts is not None and path.stat().st_mtime < since_ts:
                    continue
                text = path.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            if not text_matches(text, needles):
                continue

            seen_sessions.add(("claude", sid))
            coord_usage, coord_replies, first_ts, last_ts = parse_claude_file(path)
            sub_usage = empty_usage()
            sub_count = 0
            sub_replies = 0
            sub_dir = proj_dir / sid / "subagents"
            if sub_dir.is_dir():
                try:
                    sub_files = sorted(sub_dir.rglob("*.jsonl"))
                except OSError:
                    sub_files = []
                for sp in sub_files:
                    u, n, _, _ = parse_claude_file(sp)
                    sub_count += 1
                    sub_replies += n
                    add_usage(sub_usage, u)

            if total_tokens(coord_usage) == 0 and total_tokens(sub_usage) == 0:
                continue
            sessions.append({
                "host": "claude",
                "sid": sid,
                "first_ts": first_ts or "",
                "last_ts": last_ts or "",
                "coord_usage": coord_usage,
                "coord_replies": coord_replies,
                "sub_usage": sub_usage,
                "sub_count": sub_count,
                "sub_replies": sub_replies,
                "mtime": path.stat().st_mtime,
            })
    return sessions


def _codex_usage_from_dict(u):
    cache_read = int(u.get("cached_input_tokens") or 0)
    cache_creation = int(u.get("cache_write_input_tokens") or 0)
    raw_input = int(u.get("input_tokens") or 0)
    uncached_input = max(0, raw_input - cache_read - cache_creation)
    output = int(u.get("output_tokens") or 0)
    return {
        "cache_read": cache_read,
        "cache_creation": cache_creation,
        "input": uncached_input,
        "output": output,
    }


def _is_codex_subagent(meta):
    for key in ("source", "thread_source"):
        val = meta.get(key)
        if isinstance(val, str) and "subagent" in val.lower():
            return True
        if isinstance(val, dict) and any("subagent" in str(k).lower() for k in val.keys()):
            return True
    return False


def parse_codex_file(path):
    first_ts = None
    last_ts = None
    sid = path.stem
    is_subagent = False
    last_total = None
    token_events = 0
    rec_usage = empty_usage()
    seen_resp = set()
    rec_replies = 0

    try:
        with path.open("r", encoding="utf-8", errors="replace") as fh:
            for line in fh:
                try:
                    record = json.loads(line)
                except ValueError:
                    continue
                ts = record.get("timestamp")
                if isinstance(ts, str) and ts:
                    first_ts = first_ts or ts
                    last_ts = ts
                rtype = record.get("type")
                payload = record.get("payload")
                if not isinstance(payload, dict):
                    continue
                if rtype == "session_meta":
                    sid = str(payload.get("session_id") or payload.get("id") or sid)
                    if _is_codex_subagent(payload):
                        is_subagent = True
                elif rtype == "event_msg" and payload.get("type") == "token_count":
                    info = payload.get("info")
                    if isinstance(info, dict) and isinstance(info.get("total_token_usage"), dict):
                        last_total = _codex_usage_from_dict(info["total_token_usage"])
                        token_events += 1
                elif rtype == "token_usage_record" and isinstance(payload.get("usage"), dict):
                    resp_id = payload.get("response_id") or payload.get("turn_id")
                    if resp_id and resp_id in seen_resp:
                        continue
                    if resp_id:
                        seen_resp.add(resp_id)
                    rec_replies += 1
                    add_usage(rec_usage, _codex_usage_from_dict(payload["usage"]))
    except OSError:
        pass

    if last_total is not None:
        usage = last_total
        replies = rec_replies or token_events
    else:
        usage = rec_usage
        replies = rec_replies
    return sid, is_subagent, usage, replies, first_ts, last_ts


def scan_codex(needles, since_ts, seen_sessions):
    codex_home = Path(os.environ.get("CODEX_HOME", Path.home() / ".codex"))
    sessions_dir = codex_home / "sessions"
    if not sessions_dir.is_dir():
        return []

    sessions = []
    try:
        candidates = sorted(sessions_dir.rglob("*.jsonl"), key=lambda p: p.stat().st_mtime)
    except OSError:
        return []

    for path in candidates:
        try:
            mtime = path.stat().st_mtime
            if since_ts is not None and mtime < since_ts:
                continue
            text = path.read_text(encoding="utf-8", errors="replace")
        except OSError:
            continue
        if not text_matches(text, needles):
            continue

        sid, is_subagent, usage, replies, first_ts, last_ts = parse_codex_file(path)
        if ("codex", sid) in seen_sessions or total_tokens(usage) == 0:
            continue
        seen_sessions.add(("codex", sid))
        if is_subagent:
            coord_usage, coord_replies = empty_usage(), 0
            sub_usage, sub_count, sub_replies = usage, 1, replies
        else:
            coord_usage, coord_replies = usage, replies
            sub_usage, sub_count, sub_replies = empty_usage(), 0, 0
        sessions.append({
            "host": "codex",
            "sid": sid,
            "first_ts": first_ts or "",
            "last_ts": last_ts or "",
            "coord_usage": coord_usage,
            "coord_replies": coord_replies,
            "sub_usage": sub_usage,
            "sub_count": sub_count,
            "sub_replies": sub_replies,
            "mtime": mtime,
        })
    return sessions


def main():
    parser = argparse.ArgumentParser(
        description="Sum local Claude Code and Codex token usage for a video folder (zero model tokens).",
    )
    parser.add_argument("video_dir", help="Video folder path or name (e.g. videos/s02_fridge_diet)")
    parser.add_argument("--since", metavar="YYYY-MM-DD", help="Only include session files modified on or after this date/timestamp")
    parser.add_argument("--budget", type=float, default=DEFAULT_BUDGET_M, help="Economy token budget in millions (default: 15)")
    parser.add_argument("--markdown", action="store_true", help="Print a single-line Markdown summary for RUNLOG.md")
    parser.add_argument("--detail", action="store_true", help="Print per-session breakdown")
    args = parser.parse_args()

    try:
        since_ts = parse_since(args.since)
    except ValueError as exc:
        print(f"ERROR: invalid --since date '{args.since}': {exc}", file=sys.stderr)
        return 1

    video_name, needles = match_needles(args.video_dir)
    seen_sessions = set()
    sessions = scan_claude(needles, since_ts, seen_sessions) + scan_codex(needles, since_ts, seen_sessions)
    sessions.sort(key=lambda s: (s["first_ts"], s["mtime"]))

    if not sessions:
        print(f"No local Claude/Codex transcripts found for {video_name} (record host-reported usage manually).")
        return 0

    coord_total = empty_usage()
    sub_total = empty_usage()
    grand_total = empty_usage()
    coord_sessions = 0
    sub_agents = 0

    for s in sessions:
        add_usage(coord_total, s["coord_usage"])
        add_usage(sub_total, s["sub_usage"])
        add_usage(grand_total, s["coord_usage"])
        add_usage(grand_total, s["sub_usage"])
        if total_tokens(s["coord_usage"]) > 0:
            coord_sessions += 1
        sub_agents += s["sub_count"]

    coord_sum = total_tokens(coord_total)
    sub_sum = total_tokens(sub_total)
    grand_sum = total_tokens(grand_total)
    budget_tokens = int(args.budget * 1_000_000)
    over_budget = grand_sum > budget_tokens

    breakdown = ", ".join(f"{k} {fmt_tokens(grand_total[k])}" for k in BUCKETS)

    if args.markdown:
        status = f"OVER BUDGET (>{args.budget:g}M)" if over_budget else f"within {args.budget:g}M budget"
        print(
            f"- Tokens ({video_name}): **{fmt_tokens(grand_sum)}** total "
            f"(coordinator {fmt_tokens(coord_sum)} across {coord_sessions} sessions, "
            f"subagents {fmt_tokens(sub_sum)} across {sub_agents} agents; {breakdown}) [{status}]"
        )
        return 0

    if args.detail:
        for s in sessions:
            ct = total_tokens(s["coord_usage"])
            st = total_tokens(s["sub_usage"])
            t0 = s["first_ts"][:16] if s["first_ts"] else "unknown"
            t1 = s["last_ts"][11:16] if len(s["last_ts"]) >= 16 else ""
            span = f"{t0}-{t1}" if t1 else t0
            print(
                f"{s['host']:<6} {s['sid'][:8]}  {span:<22}  "
                f"coord {fmt_tokens(ct):>7} ({s['coord_replies']} replies)  "
                f"subagents {fmt_tokens(st):>7} ({s['sub_count']} agents)  = {fmt_tokens(ct + st):>7}"
            )
        print()

    print(f"TOKEN USAGE {video_name}: {fmt_tokens(grand_sum)} total")
    print(f"  Coordinator : {fmt_tokens(coord_sum)} ({coord_sessions} sessions)")
    print(f"  Subagents   : {fmt_tokens(sub_sum)} ({sub_agents} agents)")
    print(f"  Breakdown   : {breakdown}")
    if over_budget:
        excess = grand_sum - budget_tokens
        print(f"  BUDGET WARNING: {fmt_tokens(grand_sum)} exceeds economy budget of {args.budget:g}M tokens (+{fmt_tokens(excess)})")
    else:
        print(f"  Budget      : within economy budget ({args.budget:g}M tokens)")
    print("  Note: timestamps are UTC; cache_read typically costs ~1/10 of uncached input.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
