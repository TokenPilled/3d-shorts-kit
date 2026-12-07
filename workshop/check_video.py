"""Automatic check of a finished film.

Usage:   node workshop/run_python.js workshop/check_video.py <film.mp4> <style> [--audio=<audio.wav>] [--no-speech] [--allow-style-warnings]
         style = boxfigure_short | boxfigure_long   (target values: targets/styles.json)
Output:  <film>_check.md next to the film, short summary on stdout. Exit code 1 if a hard check fails.

Hard checks (must never fail):
- frame size and frame rate as in the style
- length = audio length (±0.1 s), if --audio is given
- no black or white frames (≥ 2 frames in a row)
- no frozen picture (≥ 12 frames without change)
- loudness in the target range
- severe visual/pacing failures: not crushed dark (share_almost_black ≤ 0.45, brightness ≥ 72% of style min) and camera not mostly static (unless --allow-style-warnings)
Soft checks (warning): measured values against the target ranges of the style (measure.py).
Afterwards, look at it yourself anyway: a passed check does not mean the picture looks good.
"""


# Initialize cache paths before loading voice, model or imaging libraries.
import sys as _sys
from pathlib import Path as _Path
_sys.path.insert(0, str(_Path(__file__).resolve().parent))
import paths as _paths
import json, re, subprocess, sys
from pathlib import Path

HERE = Path(__file__).parent


def ffprobe(p):
    o = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height,r_frame_rate:format=duration",
                                   "-of", "json", str(p)], capture_output=True, text=True).stdout)
    v = next(s for s in o["streams"] if s["codec_type"] == "video")
    a, b = v["r_frame_rate"].split("/")
    return v["width"], v["height"], float(a) / float(b), float(o["format"]["duration"]), any(s["codec_type"] == "audio" for s in o["streams"])


def ffmpeg_filter(p, vf):
    result = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(p), "-vf", vf, "-an", "-f", "null", "-"],
                            capture_output=True, text=True)
    if result.returncode:
        raise RuntimeError(f"ffmpeg check failed: {result.stderr[-2000:]}")
    return result.stderr


def main():
    if any(a in ("-h", "--help") for a in sys.argv[1:]):
        print(__doc__.strip())
        sys.exit(0)
    if len(sys.argv) < 3:
        print(__doc__.strip())
        sys.exit(1)
    film = Path(sys.argv[1]); style = sys.argv[2]
    target = json.loads((HERE / "targets/styles.json").read_text(encoding="utf-8"))[style]
    audio = next((x.split("=", 1)[1] for x in sys.argv if x.startswith("--audio=")), None)
    hard, soft = [], []
    ok = lambda name, good, info: hard.append((name, good, info))

    w, h, fps, dur, has_audio = ffprobe(film)
    ok("FrameSize", [w, h] == target["format"] or [w, h] == [target["format"][0] * 1.5, target["format"][1] * 1.5],
       f"{w}×{h} (target {target['format'][0]}×{target['format'][1]} or 1.5x)")
    ok("Frame rate", abs(fps - target["fps"]) < 0.05, f"{fps:.2f} (target {target['fps']})")
    ok("Audio track present", has_audio, "yes" if has_audio else "no")
    if audio:
        td = float(subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", audio],
                                  capture_output=True, text=True).stdout)
        ok("Length = audio", abs(td - dur) <= 0.1, f"film {dur:.2f} s, audio {td:.2f} s")
    d2 = 2 / fps
    black = re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", ffmpeg_filter(film, f"blackdetect=d={d2:.3f}:pix_th=0.04"))
    ok("No black frames", not black, ", ".join(f"{float(a):.2f}–{float(b):.2f} s" for a, b in black) or "none")
    white = re.findall(r"black_start:([\d.]+) black_end:([\d.]+)", ffmpeg_filter(film, f"negate,blackdetect=d={d2:.3f}:pix_th=0.04"))
    ok("No white frames", not white, ", ".join(f"{float(a):.2f}–{float(b):.2f} s" for a, b in white) or "none")
    frz = re.findall(r"freeze_start: ([\d.]+)", ffmpeg_filter(film, f"freezedetect=n=0.0008:d={12 / fps:.3f}"))
    ok("Nothing frozen (≥ 12 frames)", not frz, ", ".join(f"from {float(a):.2f} s" for a in frz) or "nothing")

    # measurement (picture, color, camera, audio, speech)
    arg = [sys.executable, "-I", "-X", "utf8", str(HERE / "measure.py"), str(film), str(film.parent / "measurement")]
    if "--no-speech" in sys.argv: arg.append("--no-speech")
    subprocess.run(arg, check=True, capture_output=True)
    m = json.loads((film.parent / "measurement" / f"{film.stem}.json").read_text(encoding="utf-8"))
    ok("Loudness", m["loudness_lufs"] is not None and target["lufs"][0] <= m["loudness_lufs"] <= target["lufs"][1],
       f"{m['loudness_lufs']} LUFS (target {target['lufs'][0]} to {target['lufs'][1]})")

    sab = m["color"]["share_almost_black"]["median"]
    bri = m["color"]["brightness"]["median"]
    calm = m["camera"]["share_calm_block"]
    min_bri = round(target["brightness"][0] * 0.72, 3)
    max_calm = round(target["share_calm_block"][1] * 1.75, 3)
    sab_t = target.get("share_almost_black", [0.1, 0.25])
    bri_t = target["brightness"]
    calm_t = target["share_calm_block"]
    hard_limits = {
        "share_almost_black": "hard max 0.45",
        "brightness": f"hard min {min_bri}",
        "share_calm_block": f"hard max {max_calm}",
    }

    allow_style = "--allow-style-warnings" in sys.argv
    if not allow_style:
        ok("Not crushed black", sab <= 0.45,
           f"share_almost_black {sab:.3f} (target band {sab_t[0]}-{sab_t[1]}, hard max 0.45; keep brightness inside {bri_t[0]}-{bri_t[1]})")
        ok("Readable brightness", bri >= min_bri,
           f"brightness {bri:.3f} (target band {bri_t[0]}-{bri_t[1]}, hard min {min_bri}; keep share_almost_black inside {sab_t[0]}-{sab_t[1]})")
        ok("Camera not mostly static", calm <= max_calm,
           f"share_calm_block {calm:.3f} (target band {calm_t[0]}-{calm_t[1]}, hard max {max_calm})")

    values = {
        "cuts_per_min": m["cuts"]["per_min"],
        "shot_median_s": (m["cuts"]["shot_s"] or {}).get("median"),
        "share_calm_block": m["camera"]["share_calm_block"],
        "share_zoom_over_0_05": m["camera"]["share_zoom_over_0_05"],
        "brightness": m["color"]["brightness"]["median"],
        "saturation": m["color"]["saturation"]["median"],
        "share_almost_black": m["color"]["share_almost_black"]["median"],
        "words_per_s": (m.get("language") or {}).get("words_per_s"),
        "you_see": (m.get("language") or {}).get("you_see"),
    }
    for k, v in values.items():
        if k not in target or v is None: continue
        lo, hi = target[k]
        in_band = lo <= v <= hi
        limit_note = f", {hard_limits[k]}" if k in hard_limits else ""
        if in_band:
            info = f"{v} (target band {lo}-{hi}{limit_note})"
        else:
            direction = "too low" if v < lo else "too high"
            info = f"{v} ({direction}; target band {lo}-{hi}{limit_note})"
        soft.append((k, in_band, info))
    if target.get("shadow_blue"):
        c = m["color"]["shadowcolor"]; r, g, b = (int(c[i:i + 2], 16) for i in (1, 3, 5))
        soft.append(("Shadows bluish", b > r + 3 and b > g + 3, c))

    lines = [f"# Check {film.name} against style {style}", "", "## Hard checks"]
    lines += [f"- {'OK  ' if g else 'ERROR'} {n}: {i}" for n, g, i in hard]
    lines += ["", "## Measured values against the style (warnings)"]
    lines += [f"- {'ok  ' if g else 'WARN'} {n}: {i}" for n, g, i in soft]
    lines += ["", "Contact sheet: `measurement/" + film.stem + "_panel.jpg`. Then look at it yourself."]
    report = "\n".join(lines)
    (film.parent / f"{film.stem}_check.md").write_text(report, encoding="utf-8")
    print(report)
    sys.exit(0 if all(g for _, g, _ in hard) else 1)


if __name__ == "__main__":
    main()
