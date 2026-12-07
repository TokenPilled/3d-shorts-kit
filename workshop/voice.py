"""Voice for a video with Kokoro (runs on any PC, no strong graphics card needed, English only).

Usage:   node workshop/run_python.js workshop/voice.py <video-folder>
Reads:   <video>/audio/narration.txt   (lines "N|sentence" or "N|sentence|pause_s", *asterisks* = stressed, only for the yellow subtitles)
         <video>/video.json            ("voice": e.g. "af_heart", "tempo": default 1.0, "pause": default 0.16 s between sentences)
Writes:  <video>/audio/raw/voice.wav and <video>/audio/words.json
         [{"i", "role", "text", "start", "end", "words": [{"w", "s", "e"}]}], one entry per script word,
         so that film.html (ctx.word) and mix.py can cut on exact words.

The audio length is the clock of the film. Never speed it up afterwards; speak faster only via "tempo".
Listen to voices: node workshop/run_python.js workshop/voice_samples.py
"""


# Initialize cache paths before loading voice, model or imaging libraries.
import sys as _sys
from pathlib import Path as _Path
_sys.path.insert(0, str(_Path(__file__).resolve().parent))
import paths as _paths
import difflib
import json
import re
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

if len(sys.argv) < 2:
    sys.exit(__doc__)
VIDEO = Path(sys.argv[1]).resolve()
AUDIO = VIDEO / "audio"
CFG = json.loads((VIDEO / "video.json").read_text(encoding="utf8"))
VOICE = CFG.get("voice", "af_heart")
TEMPO = float(CFG.get("tempo", 1.0))   # 1.0 sounds natural (about 3.2-3.4 words/s); 1.35 was too fast for Kokoro
SR = 24000
PAUSE = float(CFG.get("pause", 0.16))  # snappy default silence between sentences (override per line via N|Sentence|0.40)
RIM = 0.03           # this much silence stays before and after each sentence


def norm(s):
    return re.sub(r"[^a-z0-9]", "", s.lower())


def crop(x, threshold_db=-42, f=240):
    """Trim silence at the start and end of a sentence. Returns (x, trimmed_front_s)."""
    db = np.array([20 * np.log10(np.sqrt(np.mean(x[i:i + f] ** 2)) + 1e-9) for i in range(0, max(1, len(x) - f), f)])
    loud = np.where(db > threshold_db)[0]
    if not len(loud):
        return x, 0.0
    a = max(0, loud[0] * f - int(RIM * SR)); b = min(len(x), (loud[-1] + 1) * f + int(RIM * SR))
    return x[a:b], a / SR


def wordtimes(words, tokens, duration):
    """Map script words onto Kokoro tokens via the letter sequence (tokens may be split differently,
    e.g. "don't" -> "do" "n't"). Where the letters do not match, time is spread between the neighbors."""
    tz = []   # per letter of the tokens: point in time
    for t in tokens:
        b = norm(t["text"])
        if not b or t["s"] is None or t["e"] is None:
            continue
        for k in range(len(b)):
            tz.append((b[k], t["s"] + (t["e"] - t["s"]) * k / len(b), t["s"] + (t["e"] - t["s"]) * (k + 1) / len(b)))
    sk = "".join(norm(w) for w in words)
    if not tz or not sk:   # no timestamps: spread evenly by letters
        tz = [(c, duration * i / max(1, len(sk)), duration * (i + 1) / max(1, len(sk))) for i, c in enumerate(sk)]
    tk = "".join(c for c, _, _ in tz)
    mapping = [None] * len(sk)
    for blk in difflib.SequenceMatcher(None, sk, tk, autojunk=False).get_matching_blocks():
        for j in range(blk.size):
            mapping[blk.a + j] = blk.b + j
    # fill gaps with the next known neighbor
    known = [i for i, z in enumerate(mapping) if z is not None]
    for i in range(len(mapping)):
        if mapping[i] is None:
            if not known:
                mapping[i] = min(len(tz) - 1, int(i * len(tz) / len(sk)))
            else:
                n = min(known, key=lambda k: abs(k - i)); mapping[i] = mapping[n]
    out, pos = [], 0
    for w in words:
        L = len(norm(w))
        if L == 0:   # pure punctuation word: attach to the previous one
            t = out[-1][2] if out else 0.0
            out.append((w, t, t)); continue
        a, b = mapping[pos], mapping[pos + L - 1]
        out.append((w, tz[a][1], max(tz[b][2], tz[a][1] + 0.05)))
        pos += L
    # keep strictly increasing
    for i in range(1, len(out)):
        if out[i][1] < out[i - 1][1]:
            out[i] = (out[i][0], out[i - 1][1], max(out[i][2], out[i - 1][1] + 0.05))
    return out


def main():
    from kokoro import KPipeline
    lang = "b" if VOICE.startswith("b") else "a"
    pipe = KPipeline(lang_code=lang, repo_id="hexgrad/Kokoro-82M")
    lines = []
    for raw in (AUDIO / "narration.txt").read_text(encoding="utf8").splitlines():
        raw = raw.strip()
        if raw and not raw.startswith("#"):
            bits = raw.split("|")
            role, text = bits[0].strip(), bits[1].strip()
            line_pause = float(bits[2].strip()) if len(bits) >= 3 and bits[2].strip() else PAUSE
            lines.append({"i": len(lines) + 1, "role": role, "text": text, "pause": max(0.04, line_pause)})
    (AUDIO / "raw").mkdir(parents=True, exist_ok=True)
    parts, offset = [], 0.0
    print(f"{len(lines)} sentences, voice {VOICE}, tempo {TEMPO}, default pause {PAUSE:.2f} s")
    for z in lines:
        clean = z["text"].replace("*", "")
        audio, tokens, t0 = [], [], 0.0
        for r in pipe(clean, voice=VOICE, speed=TEMPO, split_pattern=None):
            a = r.audio.detach().cpu().numpy().astype(np.float32) if hasattr(r.audio, "detach") else np.asarray(r.audio, np.float32)
            for t in (r.tokens or []):
                tokens.append({"text": t.text, "s": None if t.start_ts is None else t0 + t.start_ts,
                               "e": None if t.end_ts is None else t0 + t.end_ts})
            audio.append(a); t0 += len(a) / SR
        x = np.concatenate(audio)
        x, front = crop(x)
        sentence_duration = len(x) / SR
        for t in tokens:
            if t["s"] is not None and t["e"] is not None:
                t["s"] = min(sentence_duration, max(0.0, t["s"] - front))
                t["e"] = min(sentence_duration, max(t["s"], t["e"] - front))
        ws = clean.split()
        zt = wordtimes(ws, tokens, len(x) / SR)
        z["words"] = [{"w": w, "s": round(offset + min(sentence_duration, max(0, s)), 3),
                       "e": round(offset + min(sentence_duration, max(s, e)), 3)} for w, s, e in zt]
        z["start"], z["end"] = z["words"][0]["s"], z["words"][-1]["e"]
        z["text"] = clean
        gap = z.pop("pause")
        parts += [x, np.zeros(int(gap * SR), np.float32)]
        offset += len(x) / SR + gap
        print(f"  {z['start']:6.2f}-{z['end']:6.2f}  (gap {gap:.2f}s)  {clean[:70]}")
    x = np.concatenate(parts[:-1])
    x = x / max(1e-6, np.abs(x).max()) * 0.89
    sf.write(AUDIO / "raw" / "voice.wav", x, SR)
    (AUDIO / "words.json").write_text(json.dumps(lines, indent=1, ensure_ascii=False), encoding="utf8")
    n = sum(len(z["words"]) for z in lines); duration = len(x) / SR
    print(f"TOTAL {duration:.1f} s, {n} words, {n / duration:.2f} w/s  ->  {AUDIO / 'raw' / 'voice.wav'}")


if __name__ == "__main__":
    main()
