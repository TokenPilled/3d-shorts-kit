"""Measures a reference video in numbers.

Usage:   node workshop/run_python.js workshop/measure.py <video.mp4> <output-folder> [--no-speech]
Output:  <output-folder>/<name>.json and <name>_panel.jpg (one frame every N seconds)
         node workshop/run_python.js workshop/measure.py --frames <folder with *.png> [--single]
         measures check frames with EXACTLY the same formulas as the film (colorvalues()): brightness, almost black,
         saturation, shadow color. The only allowed measurement for tuning the style values (a separate quick
         measurement with the plain RGB mean once gave 15 % instead of 37 % almost black).

Measured:
- Format: width, height, fps, length
- Cuts: jump in the brightness histogram between two frames (candidates, verify on the contact sheet)
- Camera: shift between neighboring frames via phase correlation, in percent of the frame width per frame.
  This does not capture zoom and rotation; for that there is the "motion energy" (mean pixel difference).
- Color: brightness (mean, spread, p2, p98), saturation, share of almost-black pixels, color of the shadows
- Detail: mean edge strength
- Audio: loudness (EBU R128), speaking rate and pauses (faster-whisper, word times), count of "you see"
"""


# Initialize cache paths before loading voice, model or imaging libraries.
import sys as _sys
from pathlib import Path as _Path
_sys.path.insert(0, str(_Path(__file__).resolve().parent))
import paths as _paths
import json, re, subprocess, sys
from pathlib import Path
import numpy as np

W = 256  # analysis width


def probe(p):
    o = json.loads(subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                                   "stream=width,height,r_frame_rate:format=duration", "-of", "json", str(p)],
                                  capture_output=True, text=True).stdout)
    s = o["streams"][0]; a, b = s["r_frame_rate"].split("/")
    return s["width"], s["height"], float(a) / float(b), float(o["format"]["duration"])


def read_frames(p, w, h, to=None):
    hh = int(round(h * W / w / 2)) * 2
    cmd = ["ffmpeg", "-v", "error"] + (["-t", str(to)] if to else []) + ["-i", str(p), "-vf", f"scale={W}:{hh}:flags=area", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]
    pr = subprocess.Popen(cmd, stdout=subprocess.PIPE)
    n = W * hh * 3
    while True:
        buf = pr.stdout.read(n)
        if len(buf) < n: break
        yield np.frombuffer(buf, np.uint8).reshape(hh, W, 3).astype(np.float32) / 255.0
    pr.wait()


def phase_shift(a, b, win):
    A = np.fft.fft2(a * win); B = np.fft.fft2(b * win)
    R = A * np.conj(B); R /= np.abs(R) + 1e-9
    r = np.fft.ifft2(R).real
    y, x = np.unravel_index(np.argmax(r), r.shape)
    if y > r.shape[0] // 2: y -= r.shape[0]
    if x > r.shape[1] // 2: x -= r.shape[1]
    return float(np.hypot(x, y))


def block_shift(a, b):
    """Subpixel shift between two blocks (phase correlation with parabolic refinement)."""
    A = np.fft.fft2(a); B = np.fft.fft2(b)
    R = A * np.conj(B); R /= np.abs(R) + 1e-9
    r = np.fft.ifft2(R).real
    y, x = np.unravel_index(np.argmax(r), r.shape); n0, n1 = r.shape
    def refine(c, m, n, ax):
        l = r[(m - 1) % n0, x] if ax == 0 else r[y, (m - 1) % n1]
        rr = r[(m + 1) % n0, x] if ax == 0 else r[y, (m + 1) % n1]
        d = (l - rr) / (2 * (l - 2 * c + rr) + 1e-9)
        return m + float(np.clip(d, -0.5, 0.5))
    fy = refine(r[y, x], y, n0, 0); fx = refine(r[y, x], x, n1, 1)
    if fy > n0 / 2: fy -= n0
    if fx > n1 / 2: fx -= n1
    return fx, fy, float(r[y, x])


def motion(a, b, bs=48):
    """Shift and zoom between two gray frames from block shifts (least squares)."""
    h, w = a.shape; hann = np.outer(np.hanning(bs), np.hanning(bs)).astype(np.float32)
    P, D = [], []
    for y0 in range(0, h - bs + 1, bs // 2):
        for x0 in range(0, w - bs + 1, bs // 2):
            pa = a[y0:y0 + bs, x0:x0 + bs]; pb = b[y0:y0 + bs, x0:x0 + bs]
            if pa.std() < 0.02: continue                       # skip structureless areas
            dx, dy, q = block_shift(pa * hann, pb * hann)
            if q < 0.15: continue
            P.append((x0 + bs / 2 - w / 2, y0 + bs / 2 - h / 2)); D.append((dx, dy))
    if len(P) < 6: return None
    P = np.array(P); D = np.array(D)
    # model: d = t + s * p  (t shift, s zoom)
    M = np.zeros((2 * len(P), 3)); M[0::2, 0] = 1; M[1::2, 1] = 1; M[0::2, 2] = P[:, 0]; M[1::2, 2] = P[:, 1]
    sol, *_ = np.linalg.lstsq(M, D.reshape(-1), rcond=None)
    return float(np.hypot(sol[0], sol[1])) / w * 100, abs(float(sol[2])) * 100   # % frame width, % zoom


LUMA = np.array([0.2126, 0.7152, 0.0722], np.float32)   # on the sRGB values, like check_video.py


def colorvalues(f):
    """Color measures of a frame (H×W×3, sRGB 0..1, scaled down to W=256 width). Same formula for film and check frames."""
    g = f @ LUMA
    mx = f.max(2); mn = f.min(2); s = np.where(mx > 0.02, (mx - mn) / np.maximum(mx, 1e-6), 0)
    dark = g < np.percentile(g, 15)
    return {"g": g, "brightness": float(g.mean()), "spread": float(g.std()), "p2": float(np.percentile(g, 2)),
            "p98": float(np.percentile(g, 98)), "saturation": float(s.mean()), "almost_black": float((g < 0.04).mean()),
            "shadow": f[dark].mean(0) if dark.any() else None}


def load_frame(path):
    """Load a PNG like a film frame: area-averaged down to 256 px width (like ffmpeg flags=area)."""
    from PIL import Image
    im = Image.open(path).convert("RGB"); w, h = im.size; hh = int(round(h * W / w / 2)) * 2
    return np.asarray(im.resize((W, hh), Image.BOX), np.float32) / 255.0


def frames_measure(folder, single=False):
    files = sorted(Path(folder).glob("*.png")); files = [d for d in files if not d.name.startswith("_")]
    if not files: sys.exit(f"no PNG in {folder}")
    R = []
    for d in files:
        m = colorvalues(load_frame(d)); m.pop("g"); sc = m.pop("shadow")
        m["shadow"] = "#%02x%02x%02x" % tuple(int(c * 255) for c in sc) if sc is not None else None
        R.append((d.name, m))
    if single:
        for n, m in R: print(f"{n:22s} bright {m['brightness']:.3f}  black {m['almost_black']:.2f}  sat {m['saturation']:.2f}  shadow {m['shadow']}")
    med = {k: round(float(np.median([m[k] for _, m in R])), 3) for k in ("brightness", "almost_black", "saturation")}
    shd = np.median([[int(m["shadow"][i:i + 2], 16) for i in (1, 3, 5)] for _, m in R if m["shadow"]], 0)
    med["shadow"] = "#%02x%02x%02x" % tuple(int(c) for c in shd)
    print(f"{len(R)} frames, median: brightness {med['brightness']} (target 0.13–0.16), almost black {med['almost_black']} (0.16–0.21), "
          f"saturation {med['saturation']} (0.50–0.60), shadow {med['shadow']}")
    (Path(folder) / "_color.json").write_text(json.dumps({"median": med, "frames": dict(R)}, ensure_ascii=False, indent=1), encoding="utf-8")
    return med


def stats(v):
    v = np.asarray(v, float)
    if not len(v): return None
    return {"median": round(float(np.median(v)), 4), "mean": round(float(v.mean()), 4),
            "p10": round(float(np.percentile(v, 10)), 4), "p90": round(float(np.percentile(v, 90)), 4)}


def frame(p, w, h, fps, dur, out, name):
    step = 2 if dur < 120 else 10
    n = int(dur // step)
    cols = 9 if h > w else 6
    tw = 160 if h > w else 240
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(p), "-vf",
                    f"fps=1/{step},scale={tw}:-1,tile={cols}x{max(1, -(-n // cols))}", "-frames:v", "1",
                    str(out / f"{name}_panel.jpg")], check=True)
    return step


def loudness(p):
    e = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(p), "-af", "ebur128", "-f", "null", "-"],
                       capture_output=True, text=True).stderr
    m = re.findall(r"I:\s+(-?[\d.]+) LUFS", e)
    l = re.findall(r"LRA:\s+([\d.]+) LU", e)
    return (float(m[-1]) if m else None), (float(l[-1]) if l else None)


def language(p):
    from faster_whisper import WhisperModel
    m = WhisperModel("small.en", device="cpu", compute_type="int8")
    # Load the audio with ffmpeg ourselves (16 kHz mono float32) instead of letting faster-whisper/PyAV open the path
    # (some PyAV versions fail with: TypeError open() ... 'metadata_errors')
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", str(p), "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"], capture_output=True).stdout
    audio = np.frombuffer(raw, dtype=np.float32)
    segs, _ = m.transcribe(audio, word_timestamps=True, vad_filter=True)
    words = [(w.start, w.end, w.word.strip()) for s in segs for w in (s.words or [])]
    if not words: return None
    span = words[-1][1] - words[0][0]
    gaps = [b[0] - a[1] for a, b in zip(words, words[1:])]
    text = " ".join(w[2] for w in words)
    first = text.split(". ")[0]
    return {"words": len(words), "words_per_s": round(len(words) / span, 2), "start_s": round(words[0][0], 2),
            "pauses_over_0_25s_sum": round(sum(g for g in gaps if g > 0.25), 1),
            "pauses_over_0_25s_per_min": round(sum(1 for g in gaps if g > 0.25) / span * 60, 1),
            "you_see": len(re.findall(r"\byou see\b", text.lower())), "first_sentence": first[:200], "text": text}


def main():
    if sys.argv[1] == "--frames":
        frames_measure(sys.argv[2], "--single" in sys.argv); return
    p = Path(sys.argv[1]); out = Path(sys.argv[2]); out.mkdir(parents=True, exist_ok=True)
    name = p.stem
    w, h, fps, dur = probe(p)
    prev = None; prevh = None; win = None; ring = []; motions = []
    shifts, energy, hist_d, lum_m, lum_s, lum_p2, lum_p98, sat, black, edges, shadow = ([] for _ in range(11))
    to = next((float(x.split("=")[1]) for x in sys.argv if x.startswith("--to=")), None)
    if to: dur_frame = min(dur, to)
    for i, f in enumerate(read_frames(p, w, h, to)):
        fw = colorvalues(f) if i % 3 == 0 else None
        g = fw["g"] if fw else f @ LUMA
        hist = np.histogram(g, 32, (0, 1))[0] / g.size
        if prev is not None:
            if win is None: win = np.outer(np.hanning(g.shape[0]), np.hanning(g.shape[1])).astype(np.float32)
            shifts.append(phase_shift(prev, g, win) / W * 100)
            energy.append(float(np.abs(g - prev).mean()))
            hist_d.append(float(np.abs(hist - prevh).sum()))
        prev, prevh = g, hist
        ring.append(g); ring = ring[-4:]
        if i % 3 == 0 and len(ring) == 4:
            m = motion(ring[0], ring[3])
            if m: motions.append((i, m[0] / 3, m[1] / 3))
        if fw:
            lum_m.append(fw["brightness"]); lum_s.append(fw["spread"]); lum_p2.append(fw["p2"]); lum_p98.append(fw["p98"])
            sat.append(fw["saturation"]); black.append(fw["almost_black"])
            gy, gx = np.gradient(g); edges.append(np.hypot(gx, gy).mean())
            if fw["shadow"] is not None: shadow.append(fw["shadow"])
    hist_d = np.array(hist_d)
    # cut candidates: large histogram jump, clearly above the surroundings
    cuts = []
    for i, d in enumerate(hist_d):
        nb = np.concatenate([hist_d[max(0, i - 8):i], hist_d[i + 1:i + 9]])
        if d > 0.35 and d > 4 * (np.median(nb) + 0.02):
            t = (i + 1) / fps
            if not cuts or t - cuts[-1] > 0.25: cuts.append(round(t, 2))
    sh = np.array(shifts)
    cutf = [c * fps for c in cuts]
    motions = [m for m in motions if not any(m[0] - 3 <= c <= m[0] + 1 for c in cutf)]   # discard measurements across a cut
    tr = np.array([m[1] for m in motions]) if motions else np.zeros(1); zm = np.array([m[2] for m in motions]) if motions else np.zeros(1)
    calm = (tr < 0.03) & (zm < 0.03)
    seg = np.diff([0] + cuts + [min(dur, to) if to else dur])
    sc = np.mean(shadow, 0) if shadow else np.zeros(3)
    res = {
        "file": p.name, "width": w, "height": h, "fps": round(fps, 2), "length_s": round(dur, 1),
        "frame_measured_s": round(min(dur, to) if to else dur, 1),
        "cuts": {"count": len(cuts), "per_min": round(len(cuts) / (min(dur, to) if to else dur) * 60, 1),
                     "shot_s": stats(seg), "times": cuts},
        "camera": {"shift_percent_framewidth_per_frame": stats(sh),
                   "share_frames_calm_under_0_1_percent": round(float((sh < 0.1).mean()), 3),
                   "share_frames_fast_over_2_percent": round(float((sh > 2).mean()), 3),
                   "motionenergy": stats(energy),
                   "block_shift_percent_per_frame": stats(tr), "block_zoom_percent_per_frame": stats(zm),
                   "share_calm_block": round(float(calm.mean()), 3),
                   "share_zoom_over_0_05": round(float((zm > 0.05).mean()), 3),
                   "share_shift_over_0_1": round(float((tr > 0.1).mean()), 3)},
        "color": {"brightness": stats(lum_m), "contrast_spread": stats(lum_s), "p2": stats(lum_p2), "p98": stats(lum_p98),
                  "saturation": stats(sat), "share_almost_black": stats(black),
                  "shadowcolor": "#%02x%02x%02x" % tuple(int(c * 255) for c in sc)},
        "detail_edges": stats(edges),
    }
    res["loudness_lufs"], res["loudness_lra"] = loudness(p)
    res["panel_step_s"] = frame(p, w, h, fps, dur, out, name)
    if "--no-speech" not in sys.argv: res["language"] = language(p)
    (out / f"{name}.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print(name, "done:", len(cuts), "cuts,", res["camera"]["share_frames_calm_under_0_1_percent"], "calm")


if __name__ == "__main__":
    main()
