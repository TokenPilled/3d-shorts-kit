"""Check raw voice, word timing, sentence pauses, speaking pace, and volume before rendering.

Usage:
  node workshop/run_python.js workshop/voice_check.py <video-folder>
  python -I -X utf8 workshop/voice_check.py --script <path-to-narration-or-script> [--tempo 1.0]

Inputs (audio mode): audio/raw/voice.wav, audio/words.json and optional video.json audio_check.
Exit 1 on a finding; finish.js stops before rendering.

Default audio_check keys (seconds, dBFS, or words/s as indicated):
  min_sentence_pause=0.06, max_sentence_pause=1.0, max_word_pause=1.0
  min_active_rms_db=-32, max_active_rms_db=-6
  min_peak_db=-24, max_peak_db=-0.5
  min_words_per_s=2.4, max_words_per_s=3.3

Kokoro at speed 1.0 inserts 0.16 s of silence between sentence blocks by default (or per-line overrides via N|Sentence|0.40). The wider
0.06-1.0 s word-boundary window allows snappy comedic cuts as well as deliberate beat pauses.
Only boundaries between sentence blocks get the minimum-pause check: ordinary
words may touch. Long gaps inside a sentence are checked separately.

Volume is measured on the raw voice, before mixing/normalization: active-frame
RMS is an energy measurement, not integrated LUFS. The final mix has a separate
loudness check. Each channel is checked, so stereo cancellation cannot hide a
peak or clipping. Three consecutive full-scale samples (>=0.999) count as clipping.
The other checks report invalid timing, speech outside word coverage, and a hard
abort from a loud 20 ms window whose final 2 ms are still loud straight to silence.
A normal fade into silence must not be reported as a cut-off word.
"""


# Initialize cache paths before loading voice, model or imaging libraries.
import sys as _sys
from pathlib import Path as _Path
_sys.path.insert(0, str(_Path(__file__).resolve().parent))
import paths as _paths
import argparse
import json
import math
import sys
from pathlib import Path

DEFAULTS = {
    "min_sentence_pause": 0.06, "max_sentence_pause": 1.0, "max_word_pause": 1.0,
    "min_active_rms_db": -32.0, "max_active_rms_db": -6.0,
    "min_peak_db": -24.0, "max_peak_db": -0.5,
    "min_words_per_s": 2.4, "max_words_per_s": 3.3,
}

# Empirical Kokoro tempo 1.0 pacing constants:
# ~3.87 words/s during active speech (yields ~3.55 words/s with default 0.16 s pauses).
KOKORO_ACTIVE_WPS = 3.87
KOKORO_DENSE_WPS = 3.55
DEFAULT_LINE_PAUSE = 0.16
SHORT_MAX_WORDS_45_50S = 155


def finite_number(value):
    return isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value)


def settings(folder):
    cfg = DEFAULTS.copy()
    source = folder / "video.json"
    custom = json.loads(source.read_text(encoding="utf8")).get("audio_check", {}) if source.exists() else {}
    if not isinstance(custom, dict):
        raise ValueError("video.json audio_check must be an object")
    for key, value in custom.items():
        if key not in cfg or not finite_number(value):
            raise ValueError(f"invalid audio_check setting: {key}")
        cfg[key] = float(value)
    if not 0 <= cfg["min_sentence_pause"] < cfg["max_sentence_pause"] or cfg["max_word_pause"] <= 0:
        raise ValueError("audio_check pause thresholds must be positive and ordered")
    for group in ("active_rms", "peak"):
        if not cfg[f"min_{group}_db"] < cfg[f"max_{group}_db"] <= 0:
            raise ValueError(f"audio_check {group} thresholds must be ordered and <= 0 dBFS")
    if not 0 < cfg["min_words_per_s"] < cfg["max_words_per_s"]:
        raise ValueError("audio_check words_per_s thresholds must be positive and ordered")
    return cfg


def parse_script_lines(text, default_pause=DEFAULT_LINE_PAUSE):
    """Parse narration.txt ('N|sentence[|pause]') or plain prose into (words, line_count, total_pause, has_pipes)."""
    words = []
    pauses = []
    line_count = 0
    has_pipes = False
    for raw in text.splitlines():
        line = raw.strip()
        if not line or line.startswith("#"):
            continue
        if "|" in line:
            has_pipes = True
            bits = line.split("|")
            spoken = bits[1].strip() if len(bits) >= 2 else ""
            if len(bits) >= 3 and bits[2].strip():
                try:
                    pause = max(0.04, float(bits[2].strip()))
                except ValueError:
                    pause = default_pause
            else:
                pause = default_pause
        else:
            spoken = line
            pause = default_pause
        clean = spoken.replace("*", "").strip()
        if not clean:
            continue
        line_count += 1
        words.extend(clean.split())
        pauses.append(pause)
    total_pause = sum(pauses[:-1]) if len(pauses) > 1 else 0.0
    return words, line_count, total_pause, has_pipes


def check_script(script_path, tempo=None):
    """Estimate pacing and word count before voice generation."""
    if not script_path.exists():
        print(f"SCRIPT ERROR: file not found: {script_path}")
        return 1
    default_pause = DEFAULT_LINE_PAUSE
    cfg_tempo = 1.0
    video_json = script_path.parent.parent / "video.json"
    if video_json.exists():
        try:
            vcfg = json.loads(video_json.read_text(encoding="utf8"))
            cfg_tempo = float(vcfg.get("tempo", 1.0))
            default_pause = float(vcfg.get("pause", DEFAULT_LINE_PAUSE))
        except (OSError, ValueError, TypeError):
            pass
    eff_tempo = cfg_tempo if tempo is None else float(tempo)
    if eff_tempo <= 0 or not math.isfinite(eff_tempo):
        print(f"SCRIPT ERROR: tempo must be positive (got {eff_tempo})")
        return 1

    raw_text = script_path.read_text(encoding="utf8")
    words, line_count, total_pause, has_pipes = parse_script_lines(raw_text, default_pause=default_pause)
    word_count = len(words)
    if word_count == 0:
        print(f"SCRIPT ERROR: no spoken words found in {script_path}")
        return 1

    if has_pipes:
        est_duration = word_count / (KOKORO_ACTIVE_WPS * eff_tempo) + total_pause
    else:
        est_duration = word_count / (KOKORO_DENSE_WPS * eff_tempo)
    est_wps = word_count / max(est_duration, 1e-6)

    lo, hi = DEFAULTS["min_words_per_s"], DEFAULTS["max_words_per_s"]
    warnings = []
    if word_count > SHORT_MAX_WORDS_45_50S:
        warnings.append(
            f"SCRIPT LENGTH WARNING: {word_count} words exceeds {SHORT_MAX_WORDS_45_50S}-word target "
            f"for a ~45-50s short - trim before voice generation"
        )
    if est_wps > hi:
        warnings.append(
            f"PACE WARNING: narration too fast: {est_wps:.2f} words/s (target {lo:g}-{hi:g}) "
            f"- trim script or slow tempo before shotlist/production"
        )
    elif est_wps < lo:
        warnings.append(
            f"PACE WARNING: narration too slow: {est_wps:.2f} words/s (target {lo:g}-{hi:g}) "
            f"- tighten pauses or raise tempo before shotlist/production"
        )
    if "*" not in raw_text:
        warnings.append("SUBTITLE EMPHASIS WARNING: script has zero *asterisks* - yellow stressed subtitles will never trigger")

    print(
        f"SCRIPT {'WARNING' if warnings else 'ok'}: {word_count} words, {line_count} lines, "
        f"est. {est_duration:.1f} s, {est_wps:.2f} words/s (Kokoro tempo {eff_tempo:g})"
    )
    print(
        f"  Recommended max words at target {lo:g}-{hi:g} words/s: "
        f"45s <= {int(45 * hi)} | 50s <= {int(50 * hi)} | 60s <= {int(60 * hi)} "
        f"(45-50s short ceiling: {SHORT_MAX_WORDS_45_50S} words)"
    )
    for w in warnings:
        print("  " + w)
    return 0


def validate_words(sentences, duration):
    """Return usable sentence blocks, flattened words, and structural findings."""
    finds, blocks, words = [], [], []
    if not isinstance(sentences, list) or not sentences:
        return [], [], ["INVALID TIMING: words.json must contain nonempty sentence blocks"]
    previous_start = -1.0
    for num, sentence in enumerate(sentences, 1):
        block = sentence.get("words") if isinstance(sentence, dict) else None
        if not isinstance(block, list) or not block:
            finds.append(f"INVALID TIMING sentence {num}: missing words")
            continue
        valid = []
        for wi, word in enumerate(block, 1):
            if not isinstance(word, dict) or not isinstance(word.get("w"), str) or not word["w"].strip():
                finds.append(f"INVALID TIMING sentence {num}, word {wi}: missing word text")
                continue
            start, end = word.get("s"), word.get("e")
            if not finite_number(start) or not finite_number(end) or not 0 <= start <= end <= duration + 0.1:
                finds.append(f"INVALID TIMING sentence {num}, word {wi}: invalid start/end or outside audio")
                continue
            if start < previous_start - 0.005:
                finds.append(f"INVALID TIMING sentence {num}, word {wi}: time runs backwards")
            previous_start = start
            valid.append(word)
            words.append(word)
        if len(valid) != len(block):
            continue
        for key in ("start", "end"):
            if key in sentence and (not finite_number(sentence[key]) or not 0 <= sentence[key] <= duration + 0.1):
                finds.append(f"INVALID TIMING sentence {num}: invalid {key}")
        if "start" in sentence and "end" in sentence and finite_number(sentence["start"]) and finite_number(sentence["end"]):
            if sentence["end"] < sentence["start"]:
                finds.append(f"INVALID TIMING sentence {num}: end precedes start")
        blocks.append((num, valid))
    return blocks, words, finds


def check(folder):
    cfg = settings(folder)
    wav_path = folder / "audio" / "raw" / "voice.wav"
    if not wav_path.exists():
        print("VOICE ERROR: voice.wav missing - run voice.py first")
        return 1
    words_path = folder / "audio" / "words.json"
    if not words_path.exists():
        print("VOICE ERROR: words.json missing - run voice.py first")
        return 1
    import numpy as np
    import soundfile as sf

    x, sr = sf.read(wav_path, always_2d=True)
    if not x.size or sr <= 0 or not np.isfinite(x).all():
        raise ValueError("voice.wav must contain finite audio samples")
    duration = len(x) / sr
    blocks, words, finds = validate_words(json.loads(words_path.read_text(encoding="utf8")), duration)
    h, step = 0.02, max(1, round(sr * 0.02))
    energy = np.array([np.mean(x[i:i + step] ** 2) for i in range(0, len(x), step)])
    db = 10 * np.log10(energy + 1e-24)
    peak = float(np.max(np.abs(x)))
    peak_db = 20 * np.log10(max(peak, 1e-12))
    active = energy[db > -55]
    rms_db = 10 * np.log10(float(np.mean(active)) + 1e-24) if active.size else -240.0
    for name, value, low, high in (
        ("ACTIVE RMS", rms_db, cfg["min_active_rms_db"], cfg["max_active_rms_db"]),
        ("PEAK", peak_db, cfg["min_peak_db"], cfg["max_peak_db"]),
    ):
        if not low <= value <= high:
            finds.append(f"VOLUME {name}: {value:.1f} dBFS outside {low:g}..{high:g} dBFS")
    clipped = np.abs(x) >= 0.999
    if len(x) >= 3 and np.any(clipped[:-2] & clipped[1:-1] & clipped[2:]):
        finds.append("CLIPPING: at least three consecutive full-scale samples in one channel")

    covered = np.zeros(len(db), dtype=bool)
    for word in words:
        a = max(0, int((word["s"] - 0.15) / h))
        b = min(len(db), max(a, int(np.ceil((word["e"] + 0.25) / h))))
        covered[a:b] = True
    loud = db > -35
    i = 0
    while i < len(db):
        if loud[i] and not covered[i]:
            j = i + 1
            while j < len(db) and loud[j] and not covered[j]:
                j += 1
            if (j - i) * h >= 0.15:
                before = max((w for w in words if w["e"] <= i * h), key=lambda w: w["e"], default={"w": "Start"})
                finds.append(f"SPEECH WITHOUT WORD {i * h:.2f}-{min(duration, j * h):.2f} s (after \"{before['w']}\")")
            i = j
        else:
            i += 1

    for num, block in blocks:
        for a, b in zip(block, block[1:]):
            gap = b["s"] - a["e"]
            if gap > cfg["max_word_pause"]:
                finds.append(f"LONG WORD PAUSE sentence {num} at {a['e']:.2f} s: {gap:.2f} s")
    for (anum, a), (bnum, b) in zip(blocks, blocks[1:]):
        gap = b[0]["s"] - a[-1]["e"]
        if gap < -0.03:
            finds.append(f"INVALID TIMING: sentence {bnum} overlaps sentence {anum} by {-gap:.2f} s")
        elif gap < cfg["min_sentence_pause"]:
            finds.append(f"SHORT SENTENCE PAUSE {anum}->{bnum}: {gap:.2f} s (minimum {cfg['min_sentence_pause']:g} s)")
        elif gap > cfg["max_sentence_pause"]:
            finds.append(f"LONG SENTENCE PAUSE {anum}->{bnum}: {gap:.2f} s (maximum {cfg['max_sentence_pause']:g} s)")
    for i in range(1, len(db)):
        if db[i - 1] > -30 and db[i] < -70:
            boundary = i * step
            tail = x[max(0, boundary - max(1, round(sr * 0.002))):boundary]
            if tail.size and 10 * np.log10(float(np.mean(tail ** 2)) + 1e-24) > -40:
                finds.append(f"HARD ABORT {i * h:.2f} s")

    warnings = []
    narr = folder / "audio" / "narration.txt"
    word_count = len(words)
    if word_count == 0 and narr.exists():
        narr_words, _, _, _ = parse_script_lines(narr.read_text(encoding="utf8"))
        word_count = len(narr_words)
    words_per_s = word_count / max(duration, 1e-6)
    min_wps, max_wps = cfg["min_words_per_s"], cfg["max_words_per_s"]
    if words_per_s > max_wps:
        warnings.append(
            f"PACE WARNING: narration too fast: {words_per_s:.2f} words/s "
            f"(target {min_wps:g}-{max_wps:g}) - trim script or slow tempo before shotlist/production"
        )
    elif words_per_s < min_wps:
        warnings.append(
            f"PACE WARNING: narration too slow: {words_per_s:.2f} words/s "
            f"(target {min_wps:g}-{max_wps:g}) - tighten pauses or raise tempo before shotlist/production"
        )

    total_gap = sum(max(0.0, b[0]["s"] - a[-1]["e"]) for (_, a), (_, b) in zip(blocks, blocks[1:]))
    gap_share = total_gap / max(duration, 1e-6)
    if gap_share > 0.18:
        warnings.append(f"SLOW PACING WARNING: inter-sentence pauses take {total_gap:.1f} s ({gap_share * 100:.0f}% of {duration:.1f} s) - tighten video.json \"pause\" or line overrides")
    if narr.exists() and "*" not in narr.read_text(encoding="utf8"):
        warnings.append("SUBTITLE EMPHASIS WARNING: narration.txt has zero *asterisks* - yellow stressed subtitles will never trigger")
    for finding in finds:
        print("  " + finding)
    for w in warnings:
        print("  " + w)
    print(f"VOICE {'ERROR' if finds else 'ok'}: {word_count} words, {duration:.2f} s, {words_per_s:.2f} words/s, "
          f"active RMS {rms_db:.1f} dBFS, peak {peak_db:.1f} dBFS, {len(finds)} findings, {len(warnings)} warnings")
    return 1 if finds else 0


def main():
    parser = argparse.ArgumentParser(
        description="Check raw voice audio/timing/pace, or estimate script pacing before voice generation.",
        formatter_class=argparse.RawDescriptionHelpFormatter,
    )
    parser.add_argument("folder", nargs="?", help="Video folder containing audio/raw/voice.wav and audio/words.json")
    parser.add_argument("--script", metavar="PATH", help="Estimate words/s and word count from a narration/script file before voice generation")
    parser.add_argument("--tempo", type=float, default=None, help="Override Kokoro tempo for --script estimate (default: video.json tempo or 1.0)")
    args = parser.parse_args()
    try:
        if args.script:
            return check_script(Path(args.script), tempo=args.tempo)
        if not args.folder:
            parser.print_help()
            return 1
        return check(Path(args.folder))
    except (OSError, ValueError, TypeError, KeyError, RuntimeError) as error:
        print(f"VOICE ERROR: {error}")
        return 1


if __name__ == "__main__":
    sys.exit(main())
