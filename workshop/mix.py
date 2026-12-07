"""Sound mix: voice + sounds from the scenes + music. Stereo, 48 kHz, -14 LUFS.

Usage:   node workshop/run_python.js workshop/mix.py <video-folder>     (or node workshop/finish.js <video> --only=mix)
         Download sounds and music once: node workshop/run_python.js workshop/get_sounds.py
Reads:   <video>/audio/raw/voice.wav, <video>/audio/words.json,
         <render>/frame_sounds.json (written by render.js during the film: [{ t, name, db, num }], the scenes report them via ctx.sfx)
         <video>/video.json: "music" = file name from sounds/music/holiznacc0/ or relative path under sounds/music/ (or null for no music)
                             "music_start" = optional start offset in seconds (default 6.0)
                             "music_cuts" = optional [[t_start, t_end], ...] silence windows for punchlines/twists
                             (scenes can also emit ctx.sfx('music_drop', word) and optional ctx.sfx('music_resume', word))
         <video>/audio/sounds.json (optional): own sounds or replacements, { "name": ["kenney/…/file.ogg", under_db, max_duration] }
Writes:  <render>/audio.wav (render = <video>/render/ or $VIDEO_WORKDIR/<video>/, see paths.py). Length as in film.js: last word + 0.8 s.

Sounds: Kenney (CC0) from sounds/kenney/, plus a few self-generated ones (synth:…), all free to use.
Find a new sound: node workshop/run_python.js workshop/find_sound.py search <word>

Sound mode (video.json "sound_mode", chosen after listening comparisons on two finished videos):
  "shortform" (default): small short-form effects (Kenney CC0 and self-generated sounds).
     The big signals (powerup, success, error, sag, impact) are short and without a melody (Kenney/synth, 0.1-1 s)
     and 3 dB quieter than the small ones. Effects at most voice - 6 dB, music 14 dB under the voice and 9 dB in speech
     pauses (ducking). Transition whoosh only at cuts where a new sentence starts, three soft ones taking turns.
     Never the same whoosh on every cut (too often, it sounded "like a knife").
  "quiet": calm mix (Kenney/synth, music 20 dB under the voice, effects up to voice - 8 dB).
BLOCKED (every sound mode, also in audio/sounds.json): trumpet "fail" and "level complete" fanfare, never again,
  not even as a closing gag. In general no melodic jingles (fanfare, trumpet, level-up melody); signals short and
  without a melody. The mix replaces blocked files with the Kenney/synth sound of the same name and reports it.
Frugal (every sound mode): the prefab scenes report many sounds on their own (every item with a change
  powerup + coins + sparkle, every price tag success; in one test video powerup 7x, success 4x, sparkle 17x). frugal()
  thins them out: the same big signal at most every 10 s (on conflict the later one wins, the build-up to the punchline),
  companions (coins, sparkle) are dropped if a big signal sounds within 1 s, sparkle and coins at most every 6 s,
  pop every 1.5 s.
Required: no sound louder than the limit of the sound mode (lowers it and reports), -14 LUFS.
"""


# Initialize cache paths before loading voice, model or imaging libraries.
import sys as _sys
from pathlib import Path as _Path
_sys.path.insert(0, str(_Path(__file__).resolve().parent))
import paths as _paths
import json
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf
from scipy.signal import resample_poly

if len(sys.argv) < 2:
    sys.exit(__doc__)
sys.path.insert(0, str(Path(__file__).resolve().parent))   # paths.py (python -I leaves out the script folder)
from paths import SOUNDS as SON, render_dir  # noqa: E402

VIDEO = Path(sys.argv[1]).resolve()
HERE = VIDEO / "audio"
RENDER = render_dir(VIDEO)
SR = 48000
CFG = json.loads((VIDEO / "video.json").read_text(encoding="utf8"))
WT = json.loads((HERE / "words.json").read_text(encoding="utf8"))
END = round(WT[-1]["words"][-1]["e"] + 0.8, 3)   # like film.js
SOUND_EVENTS = RENDER / "frame_sounds.json"
if not SOUND_EVENTS.exists():
    raise SystemExit(f"{SOUND_EVENTS} missing: render the film first (finish.js --only=film)")
ITEMS = json.loads(SOUND_EVENTS.read_text(encoding="utf8"))


# ---- self-generated sounds (for what Kenney does not have) ----
def _env(n, a=0.005, r=0.08):
    e = np.ones(n, np.float32); A = int(a * SR); R = min(n, int(r * SR))
    e[:A] = np.linspace(0, 1, A); e[-R:] *= np.linspace(1, 0, R); return e


def _tone(f0, f1, duration, form="sin"):
    t = np.arange(int(duration * SR)) / SR
    f = f0 * (f1 / f0) ** (t / duration)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) if form == "sin" else np.sign(np.sin(ph)) * 0.5
    return x.astype(np.float32)


def synth(name):
    rng = np.random.default_rng(7)
    if name in ("whoosh", "whoosh_soft", "whoosh_mid", "whoosh_air"):      # filtered noise sweeps (3 rotating variants)
        params = {
            "whoosh": (0.45, 7, 0.02, 0.50),
            "whoosh_soft": (0.34, 11, 0.015, 0.34),
            "whoosh_mid": (0.42, 23, 0.025, 0.52),
            "whoosh_air": (0.30, 37, 0.04, 0.68),
        }[name]
        dur, seed, a0, a1 = params
        rng = np.random.default_rng(seed)
        n = int(dur * SR); x = rng.standard_normal(n).astype(np.float32)
        k = np.sin(np.linspace(0, np.pi, n)) ** 2
        y = np.zeros(n, np.float32); s = 0.0
        for i in range(n):
            a = a0 + a1 * k[i]; s += a * (x[i] - s); y[i] = s
        return y * k * _env(n, 0.02, 0.1)
    if name == "powerup":     # softly rising glide tone (not a scale, no level-up melody)
        x = _tone(420, 1260, 0.4) + 0.3 * _tone(840, 2520, 0.4); return x * _env(len(x), 0.01, 0.18) * 0.8
    if name == "boom":        # deep meme boom: sine falls from 150 to 42 Hz, slightly distorted, click at the start
        t = np.arange(int(1.4 * SR)) / SR; f = 42 + 108 * np.exp(-t / 0.06); ph = 2 * np.pi * np.cumsum(f) / SR
        x = np.tanh(2.2 * (np.sin(ph) * np.exp(-t / 0.45) + 0.5 * np.sin(2 * ph) * np.exp(-t / 0.2)))
        k = int(0.006 * SR); x[:k] += rng.standard_normal(k) * np.linspace(1, 0, k) * 0.8
        return x.astype(np.float32) * _env(len(x), 0.002, 0.3)
    if name == "slam":        # tight punchy impact: sub drop + crisp transient
        t = np.arange(int(0.45 * SR)) / SR; f = 55 + 165 * np.exp(-t / 0.025); ph = 2 * np.pi * np.cumsum(f) / SR
        x = np.tanh(1.8 * np.sin(ph) * np.exp(-t / 0.14))
        k = int(0.018 * SR); x[:k] += rng.standard_normal(k) * np.linspace(1, 0, k) * 0.9
        return x.astype(np.float32) * _env(len(x), 0.001, 0.12)
    if name == "sag":         # soft pitch-drop glide (no harsh raw square buzz)
        x = _tone(520, 150, 0.45, "sin") + 0.22 * _tone(1040, 300, 0.45, "sin")
        return (x * _env(len(x), 0.008, 0.22) * 0.75).astype(np.float32)
    if name == "scratch":     # short comedic record-stop zip
        t = np.arange(int(0.24 * SR)) / SR
        f = 1800 * np.exp(-t / 0.075) + 140
        ph = 2 * np.pi * np.cumsum(f) / SR
        noise = rng.standard_normal(len(t)).astype(np.float32) * 0.18
        x = (np.sin(ph) * 0.7 + np.sin(2.7 * ph) * 0.25 + noise) * np.exp(-t / 0.09)
        return (x * _env(len(x), 0.003, 0.05)).astype(np.float32)
    if name == "riser":       # short upward tension swell into a beat
        n = int(0.65 * SR); t = np.arange(n) / SR
        x = _tone(220, 880, 0.65, "sin") * (t / 0.65) ** 1.6
        nz = rng.standard_normal(n).astype(np.float32) * 0.12 * (t / 0.65) ** 2
        return ((x * 0.6 + nz) * _env(n, 0.03, 0.03)).astype(np.float32)
    if name == "cash":        # crisp metallic ping (single register accent, no melodic jingle)
        t = np.arange(int(0.32 * SR)) / SR
        x = (np.sin(2 * np.pi * 2217 * t) + 0.55 * np.sin(2 * np.pi * 3322 * t) + 0.25 * np.sin(2 * np.pi * 4435 * t)) * np.exp(-t / 0.08)
        return (x * _env(len(x), 0.002, 0.12) * 0.6).astype(np.float32)
    if name == "sparkle":     # high, fast little bells
        out = np.zeros(int(0.6 * SR), np.float32)
        for i, f in enumerate((1568, 2093, 2637, 3136, 2637)):
            x = _tone(f, f, 0.25) * np.exp(-np.linspace(0, 9, int(0.25 * SR))).astype(np.float32)
            a = int(i * 0.07 * SR); out[a:a + len(x)] += x[: len(out) - a]
        return out
    if name == "counter":     # fast ticks like a counter
        out = np.zeros(int(1.0 * SR), np.float32); tick = _tone(2400, 2000, 0.012) * _env(int(0.012 * SR), 0.001, 0.006)
        for a in range(0, len(out) - len(tick), int(0.045 * SR)):
            out[a:a + len(tick)] += tick
        return out * np.linspace(1, 0.6, len(out)).astype(np.float32)
    raise SystemExit(f"unknown synth sound {name}")


def load(rel, start=0.0, duration=None, blend=0.03):
    """File (WAV, OGG or MP3) or synth:name as stereo 48 kHz; short fades against clicks."""
    if rel.startswith("synth:"):
        x = synth(rel[6:]); x = np.repeat(x[:, None], 2, axis=1)
    else:
        p = SON / rel
        if p.suffix.lower() == ".mp3":
            raw = subprocess.run(["ffmpeg", "-v", "error", "-ss", str(start)] + ([] if duration is None else ["-t", str(duration)]) +
                                 ["-i", str(p), "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
            x, sr = np.frombuffer(raw, np.float32).reshape(-1, 2).copy(), SR
        else:
            info = sf.info(p)
            x, sr = sf.read(p, dtype="float32", always_2d=True, start=int(start * info.samplerate),
                            stop=None if duration is None else int((start + duration) * info.samplerate))
        x = x[:, :2] if x.shape[1] >= 2 else np.repeat(x, 2, axis=1)
        if sr != SR:
            g = np.gcd(SR, sr); x = resample_poly(x, SR // g, sr // g, axis=0).astype(np.float32)
    if duration is not None:
        x = x[: int(duration * SR)]
    f = min(len(x) // 4, int(blend * SR))
    if f:
        x[:f] *= np.linspace(0, 1, f)[:, None]; x[-f:] *= np.linspace(1, 0, f)[:, None]
    return x


# Sounds: file (relative to sounds/) or synth:name, base level in dB under the speech level, maximum duration in s.
# The names are the ones the prefab scenes report via ctx.sfx.
KI = "kenney/interface-sounds/Audio/"
K = {
    "pop": (KI + "pluck_001.ogg", 14, None),
    "whoosh": ("synth:whoosh", 18, None),
    "counter": ("synth:counter", 19, 1.2),
    "error": (KI + "error_004.ogg", 13, None),
    "success": (KI + "maximize_007.ogg", 12, None),   # instead of confirmation_002 (a melody, sounds like a jingle)
    "click": (KI + "click_002.ogg", 17, None),
    "glass": (KI + "glass_002.ogg", 14, None),
    "sparkle": ("synth:sparkle", 17, None),
    "coins": ("kenney/rpg-audio/Audio/handleCoins.ogg", 14, None),
    "coin": ("kenney/casino-audio/Audio/chip-lay-2.ogg", 14, None),
    "chips": ("kenney/casino-audio/Audio/chips-collide-1.ogg", 14, None),
    "card": ("kenney/casino-audio/Audio/card-slide-1.ogg", 16, None),
    "impact": ("kenney/impact-sounds/Audio/impactPunch_heavy_001.ogg", 16, None),
    "slam": ("synth:slam", 13, None),
    "boom": ("synth:boom", 13, None),
    "scratch": ("synth:scratch", 14, None),
    "riser": ("synth:riser", 16, None),
    "cash": ("synth:cash", 14, None),
    "door": ("kenney/rpg-audio/Audio/doorOpen_1.ogg", 14, None),
    "door_slam": ("kenney/rpg-audio/Audio/doorClose_1.ogg", 13, None),
    "creak": ("kenney/rpg-audio/Audio/creak1.ogg", 16, None),
    "bell": ("kenney/impact-sounds/Audio/impactBell_heavy_000.ogg", 14, None),
    "shatter": ("kenney/impact-sounds/Audio/impactGlass_heavy_000.ogg", 14, None),
    "footstep": ("kenney/impact-sounds/Audio/footstep_wood_000.ogg", 16, None),
    "powerup": ("synth:powerup", 15, None),
    "sag": ("synth:sag", 15, None),
    "pageflip": ("kenney/rpg-audio/Audio/bookFlip2.ogg", 17, 0.35),
}
SOUND_MODE = CFG.get("sound_mode", "shortform")
BASIS = dict(K)   # Kenney/synth, replacement for blocked sounds
# Short form: the big signals stay short (Kenney/synth) and 3 dB quieter than in "quiet". Values: file, dB under speech level, maximum duration.
BIG_SHORTFORM = {
    "powerup": ("synth:powerup", 18, 0.9), "success": (KI + "maximize_007.ogg", 15, None),
    "error": (KI + "error_004.ogg", 16, None), "sag": ("synth:sag", 18, 1.0), "impact": ("synth:boom", 14, None),
}
BLOCKED = set()   # file names that must never sound (e.g. melodic jingles); replacement: Kenney/synth sound of the same name
BIG = {"powerup", "success", "error", "sag", "impact"}
COMPANIONS = {"coins", "sparkle"}
GAP = {"sparkle": 6.0, "coins": 6.0, "pop": 1.5}   # same small sound, minimum gap in s
TRANSITION = [
    ("synth:whoosh_soft", 21, None),
    ("synth:whoosh_mid", 21, None),
    ("synth:whoosh_air", 22, None),
]   # three soft transitions taking turns at cuts where a new sentence starts
TA = {"shortform": dict(music=(14, 9), louder=2, gap=6), "quiet": dict(music=(20, 20), louder=0, gap=8)}[SOUND_MODE]


def frugal(items):
    """Thins out the scene sounds (rules in the header). -> (kept events, {name: dropped})."""
    leave, path, big_t = [], {}, {}
    for e in sorted(items, key=lambda e: -e["t"]):          # from the back: on conflict the later one wins
        if e["name"] in BIG:
            if any(abs(e["t"] - t) < 10 for t in big_t.get(e["name"], [])):
                path[e["name"]] = path.get(e["name"], 0) + 1; continue
            big_t.setdefault(e["name"], []).append(e["t"])
        leave.append(e)
    all_big = [t for ts in big_t.values() for t in ts]
    keep, last = [], {}
    for e in sorted(leave, key=lambda e: e["t"]):
        n = e["name"]
        if (n in COMPANIONS and any(abs(e["t"] - t) < 1.0 for t in all_big)) or e["t"] - last.get(n, -99) < GAP.get(n, 0):
            path[n] = path.get(n, 0) + 1; continue
        last[n] = e["t"]; keep.append(e)
    return keep, path


CUTS = [e for e in ITEMS if e["name"] == "cut"]
MUSIC_EVENTS = [e for e in ITEMS if e["name"] in ("music_drop", "music_resume")]
ITEMS, _path = frugal([e for e in ITEMS if e["name"] not in ("cut", "music_drop", "music_resume")])
if _path:
    print("  Sounds thinned out, dropped: " + ", ".join(f"{k} {v}" for k, v in sorted(_path.items(), key=lambda kv: -kv[1])))
if SOUND_MODE == "shortform":
    K.update(BIG_SHORTFORM)
    # cut marks from film.js: transition only where a new sentence starts and the scene does not already have a whoosh
    sentencestart = [z["words"][0]["s"] for z in WT[1:]]
    whoosh = [e["t"] for e in ITEMS if e["name"] == "whoosh"]
    ITEMS = sorted(ITEMS + CUTS, key=lambda e: e["t"])
    i, added = 0, []
    for e in ITEMS:
        if e["name"] == "cut":
            if any(abs(e["t"] + 0.16 - s) < 0.05 for s in sentencestart) and all(abs(e["t"] - t) > 0.3 for t in whoosh):
                nm = f"transition{i % len(TRANSITION)}"; K[nm] = TRANSITION[i % len(TRANSITION)]; i += 1
                added.append({**e, "name": nm})
        else:
            added.append(e)
    ITEMS = added
else:
    ITEMS = [e for e in ITEMS if e["name"] != "cut"]
own = HERE / "sounds.json"
if own.exists():
    for k, v in json.loads(own.read_text(encoding="utf8")).items():
        K[k] = (v[0], v[1], v[2] if len(v) > 2 else None)
for _n, (_p, _u, _d) in list(K.items()):   # the block list applies to every sound mode, also to own sounds
    if _p.replace("\\", "/").split("/")[-1].split(":")[-1] in BLOCKED:
        K[_n] = (BIG_SHORTFORM if SOUND_MODE == "shortform" and _n in BIG_SHORTFORM else BASIS).get(_n, ("synth:whoosh", 30, 0.1))
        print(f"  Blocked sound replaced: {_n} ({_p}) -> {K[_n][0]}")
for _n, (_p, _u, _d) in K.items():
    if not _p.startswith("synth:") and not (SON / _p).exists():
        raise SystemExit(f"Sound '{_n}' missing: sounds/{_p}. Download sounds: node workshop/run_python.js workshop/get_sounds.py")
unknown = sorted({g["name"] for g in ITEMS} - set(K))
if unknown:
    raise SystemExit(f"Scenes report sounds without a sound file: {unknown}. Add them to <video>/audio/sounds.json "
                     f"(workshop/find_sound.py search ...).")
if "music" not in CFG:
    print("  WARNING: video.json has no explicit \"music\" key — falling back to day-jobs.mp3. Choose a mood-fitting track or set \"music\": null.")
MUSIC = CFG.get("music", "day-jobs.mp3")
MUSIC_START = float(CFG.get("music_start", 6.0))
MUSIC_CUTS = list(CFG.get("music_cuts", []))
# Pair scene-triggered music_drop / music_resume cues (default drop duration 0.65 s if no resume follows)
_drop_t = None
for _me in sorted(MUSIC_EVENTS, key=lambda e: float(e["t"])):
    if _me["name"] == "music_drop":
        if _drop_t is not None:
            MUSIC_CUTS.append([_drop_t, _drop_t + 0.65])
        _drop_t = float(_me["t"])
    elif _me["name"] == "music_resume" and _drop_t is not None:
        MUSIC_CUTS.append([_drop_t, max(_drop_t + 0.2, float(_me["t"]))])
        _drop_t = None
if _drop_t is not None:
    MUSIC_CUTS.append([_drop_t, _drop_t + 0.65])

n = int(SR * round(END * 30) / 30)   # exactly as long as the film (whole frames at 30 fps)
mix = np.zeros((n, 2), np.float32)
st, sr = sf.read(HERE / "raw" / "voice.wav", dtype="float32")
if st.ndim == 2: st = st.mean(axis=1)
g = np.gcd(SR, sr); st = resample_poly(st, SR // g, sr // g).astype(np.float32)
mix[: min(n, len(st))] += st[:n, None]


def rms_db(x):
    m = x.mean(axis=1) if x.ndim == 2 else x
    return 20 * np.log10(np.sqrt(np.mean(m ** 2)) + 1e-9)


def level(x, window=0.4):
    """Loudest section (400 ms, RMS) in dBFS; short sounds padded with silence (the way the ear hears them)."""
    m = x.mean(axis=1) if x.ndim == 2 else x; k = int(window * SR)
    if len(m) < k: m = np.concatenate([m, np.zeros(k - len(m), np.float32)])
    return max(20 * np.log10(np.sqrt(np.mean(m[i:i + k] ** 2)) + 1e-9) for i in range(0, len(m) - k + 1, k // 4))


k4 = int(0.4 * SR); db_win = np.array([rms_db(st[i:i + k4]) for i in range(0, len(st) - k4, k4 // 4)])
VOICE = float(np.median(db_win[db_win > db_win.max() - 25]))
LIMIT = VOICE - TA["gap"]
print(f"Audio {SOUND_MODE}: voice {VOICE:.1f} dBFS, limit for sounds {LIMIT:.1f} dBFS, end {END:.2f} s")

# ---- Music: whole film, 1 s fade-in, 2 s fade-out, level by sound mode, louder in speech pauses, plus beat drops ----
if MUSIC:
    mu_rel = ("music/" + MUSIC) if "/" in str(MUSIC) else ("music/holiznacc0/" + str(MUSIC))
    if not (SON / mu_rel).exists():
        raise SystemExit(f"Music missing: sounds/{mu_rel}. Download: node workshop/run_python.js workshop/get_sounds.py "
                         f"(or drop a CC0 track into sounds/music/ or set \"music\": null in video.json)")
    mu = load(mu_rel, MUSIC_START, END + 0.5, blend=1.0)[:n]
    mu = mu * 10 ** ((VOICE - TA["music"][0] - rms_db(mu)) / 20)
    if TA["music"][1] != TA["music"][0]:   # ducking: pauses over 0.25 s louder, with a soft crossfade
        speaks = np.zeros(len(mu), np.float32)
        for z in WT:
            for w in z["words"]:
                speaks[int(w["s"] * SR):int((w["e"] + 0.25) * SR)] = 1
        from scipy.ndimage import uniform_filter1d
        mu *= (10 ** ((TA["music"][0] - TA["music"][1]) / 20 * (1 - uniform_filter1d(speaks, int(0.25 * SR)))))[:, None]
    if MUSIC_CUTS:   # crisp silence drops on punchlines/twists (35 ms fade edges)
        env = np.ones(len(mu), np.float32)
        fade = int(0.035 * SR)
        for t0, t1 in MUSIC_CUTS:
            i0 = max(0, min(len(mu), int(float(t0) * SR)))
            i1 = max(i0, min(len(mu), int(float(t1) * SR)))
            if i1 <= i0:
                continue
            env[i0:i1] = 0.0
            f0 = min(fade, i0)
            if f0:
                env[i0 - f0:i0] = np.minimum(env[i0 - f0:i0], np.linspace(1.0, 0.0, f0, dtype=np.float32))
            f1 = min(fade, len(mu) - i1)
            if f1:
                env[i1:i1 + f1] = np.minimum(env[i1:i1 + f1], np.linspace(0.0, 1.0, f1, dtype=np.float32))
        mu *= env[:, None]
        print(f"  Music drops applied: {len(MUSIC_CUTS)} ({', '.join(f'{a:.2f}-{b:.2f}s' for a, b in MUSIC_CUTS)})")
    a = int(2.0 * SR); mu[-a:] *= np.linspace(1, 0, a)[:, None]
    mix[: len(mu)] += mu

# ---- Sounds from the scenes. The same sound within 80 ms counts once (cut overlap) ----
cache, last, EVENTS, double = {}, {}, [], 0
for e in sorted(ITEMS, key=lambda e: e["t"]):
    name, t = e["name"], float(e["t"])
    if t - last.get(name, -9) < 0.08:
        double += 1; continue
    last[name] = t
    if name not in cache:
        file, under, duration = K[name]
        x = load(file, 0.0, duration)
        cache[name] = x * 10 ** ((VOICE - under + (0 if name.startswith("transition") else TA["louder"]) - level(x)) / 20)
    EVENTS.append((t, cache[name] * 10 ** (float(e.get("db", 0)) / 20), name, e.get("num")))

# ---- Required check: loudness ----
too_loud = 0
for t, x, name, num in EVENTS:
    p = level(x)
    if p > LIMIT:
        too_loud += 1; x = x * 10 ** ((LIMIT - p) / 20)
        print(f"  TOO LOUD {t:6.2f} s {name} (shot {num}): {p:.1f} dBFS, lowered by {p - LIMIT:.1f} dB")
    i = int(t * SR); e = min(n, i + len(x))
    if i < n: mix[i:e] += x[: e - i]
names = {}
for _, _, name, _ in EVENTS: names[name] = names.get(name, 0) + 1
print(f"Sounds: {len(EVENTS)} ({double} duplicates dropped), too loud and lowered: {too_loud}")
print("  " + ", ".join(f"{k} {v}" for k, v in sorted(names.items(), key=lambda kv: -kv[1])))
repetitive = [f"{k} ({names[k]}x)" for k in ("click", "pop", "glass") if names.get(k, 0) > 4]
if repetitive:
    print("  WARNING: repetitive generic UI sounds (" + ", ".join(repetitive) + ") — swap in distinct action SFX (slam, scratch, cash, door, bell, chips, card).")

RENDER.mkdir(parents=True, exist_ok=True)
raw = RENDER / "audio_raw.wav"
sf.write(raw, np.clip(mix / max(1e-6, np.abs(mix).max()) * 0.9, -1, 1), SR, subtype="PCM_16")


def loudness(file):
    m = subprocess.run(["ffmpeg", "-hide_banner", "-i", str(file), "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True).stderr
    return float(m[m.rindex("I:"):].split()[1])


win = -14 - loudness(raw)
for _ in range(3):
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(raw), "-af", f"volume={win:.2f}dB,alimiter=limit=0.84:attack=5:release=60:level=false",
                    "-ar", "48000", "-ac", "2", str(RENDER / "audio.wav")], check=True)
    actual = loudness(RENDER / "audio.wav")
    if abs(actual + 14) < 0.3: break
    win += -14 - actual
print(f"Loudness {actual:.1f} LUFS")
print(f"audio ok, {END:.2f} s")
