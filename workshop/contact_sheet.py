"""Contact sheets to look at (core tool).

Usage:
  node workshop/run_python.js workshop/contact_sheet.py --strip <folder>
      Strip sheets from render.js strip: one row per shot with three frames (right after the cut, middle, end),
      two shots side by side, six per sheet -> <folder>/_strip_N.png
  node workshop/run_python.js workshop/contact_sheet.py --acceptance <folder> <reference-image> [target.png]
      Acceptance strip of an object: a.png, b.png, c.png from <folder> large, the reference crop on the right
  node workshop/run_python.js workshop/contact_sheet.py --blind <strip-folder | film.mp4> <style> [from-shot | from-second]
      Blind comparison: 24 frames of ours (8 shots x 3) and a reference strip in the same format,
      randomly as A and B -> <folder>/_blind_A.jpg, _blind_B.jpg, _blind_card.json (read the card only after the verdict)
  node workshop/run_python.js workshop/contact_sheet.py <folder with t_*.png> [target.png]
      old check-frame sheet (stills, only for old films)
  node workshop/run_python.js workshop/contact_sheet.py --reference <style>
      old reference sheet (30 stills)
"""


# Initialize cache paths before loading voice, model or imaging libraries.
import sys as _sys
from pathlib import Path as _Path
_sys.path.insert(0, str(_Path(__file__).resolve().parent))
import paths as _paths
import glob
import json
import random
import subprocess
import sys
import tempfile
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent


def typeface(n):
    for f in ("arialbd.ttf", "arial.ttf"):
        try:
            return ImageFont.truetype(f, n)
        except OSError:
            pass
    return ImageFont.load_default()


def panel(files, target, columns=7, w=216, h=384, caption=None):
    lines = (len(files) + columns - 1) // columns
    T = Image.new("RGB", (w * columns, h * lines), "black"); d = ImageDraw.Draw(T)
    for i, f in enumerate(files):
        x, y = (i % columns) * w, (i // columns) * h
        T.paste(Image.open(f).convert("RGB").resize((w, h)), (x, y))
        d.text((x + 4, y + 4), caption(f) if caption else Path(f).stem, fill="yellow")
    T.save(target)
    print(f"{len(files)} frames -> {target}")


def strip(folder, per_line=2, lines=3, w=250, h=None):
    folder = Path(folder)
    info = json.loads((folder / "strip.json").read_text(encoding="utf8"))
    # Keep the familiar three-frame strips and add rows for every timed event.
    rows = []
    for entry in info:
        samples = entry.get("samples") or [{"file": f"s_{entry['num']:02d}_{b}.png"} for b in "abc"]
        for offset in range(0, len(samples), 3):
            rows.append({**entry, "samples": samples[offset:offset + 3], "event_row": offset // 3})
    info = rows
    if h is None:
        h = round(w * 16 / 9)
        for entry in info:
            for sample in entry["samples"]:
                f = folder / sample["file"]
                if f.exists():
                    with Image.open(f) as probe:
                        h = max(1, round(w * probe.height / probe.width))
                    break
            else:
                continue
            break
    for old in folder.glob("_strip_*.png"):
        old.unlink()
    per_panel, gap, head = per_line * lines, 14, 22
    bw = 3 * w + 2 * 2
    sides = [info[i:i + per_panel] for i in range(0, len(info), per_panel)]
    resample = getattr(Image, "Resampling", Image).LANCZOS
    for s, part in enumerate(sides, 1):
        nz = (len(part) + per_line - 1) // per_line
        T = Image.new("RGB", (per_line * bw + (per_line - 1) * gap, nz * (h + head + gap)), "#000")
        d = ImageDraw.Draw(T)
        for i, e in enumerate(part):
            x0, y0 = (i % per_line) * (bw + gap), (i // per_line) * (h + head + gap)
            flag = " !" if e.get("flicker") or e.get("intersect") else ""
            extra = f" events {e['event_row']}" if e['event_row'] else ""
            d.text((x0 + 2, y0 + 2), f"{e['num']:02d} {e['name']}{extra}  {e['t0']:.1f}-{e['t1']:.1f}s{flag}", fill="#ffd040", font=typeface(15))
            for k, sample in enumerate(e['samples']):
                f = folder / sample['file']
                if f.exists():
                    T.paste(Image.open(f).convert("RGB").resize((w, h), resample), (x0 + k * (w + 2), y0 + head))
        target = folder / f"_strip_{s}.png"
        T.save(target)
        print(f"SHEET {len(part)} shots -> {target}")


def acceptance(folder, reference, target=None, h=640):
    folder = Path(folder)
    info = json.loads((folder / 'strip.json').read_text(encoding='utf-8')) if (folder / 'strip.json').exists() else []
    samples = info[0].get('samples', []) if info else []
    files = [folder / x['file'] for x in samples] if samples else [folder / f'{b}.png' for b in 'abc']
    frames = [Image.open(file).convert('RGB') for file in files]
    vb = Image.open(reference).convert("RGB")
    parts = [im.resize((int(im.width * h / im.height), h)) for im in frames + [vb]]
    T = Image.new("RGB", (sum(t.width for t in parts) + 16 * len(parts), h + 36), "#000")
    d = ImageDraw.Draw(T)
    x = 0
    for i, t in enumerate(parts):
        if i == len(frames):
            x += 24
        T.paste(t, (x, 36))
        label = 'REFERENCE' if i == len(frames) else (['Start', 'Center', 'End'][i] if i < 3 else f"Event {samples[i]['t']:.2f}s")
        d.text((x + 4, 6), label, fill="#40c060" if i == len(frames) else "#ffd040", font=typeface(22))
        x += t.width + 8
    target = Path(target) if target else folder / "_acceptance.png"
    T.save(target)
    print(f"ACCEPTANCE -> {target}")


def blind(folder, style, start=1):
    """folder = strip folder (review round, 3 frames per shot) or a finished film .mp4.
    For a film exactly the same format as the reference strips: 9.6 s from second <start>, 5 frames/s, first tile (fair)."""
    folder = Path(folder)
    if folder.suffix == ".mp4":
        film = folder
        folder = film.parent / "render" / "blind"
        folder.mkdir(parents=True, exist_ok=True)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", str(start if start > 1 else 0), "-t", "9.6", "-i", str(film), "-vf",
                        "fps=5,scale=300:-2,tile=8x3:padding=4", "-frames:v", "1", str(folder / "_ours.jpg")], check=True)
        U, nrs = Image.open(folder / "_ours.jpg").convert("RGB"), f"Film from {start} s"
    else:
        info = json.loads((folder / "strip.json").read_text(encoding="utf8"))
        nrs = [e["num"] for e in info if e["num"] >= start][:8]
        ours_list = [folder / f"s_{n:02d}_{b}.png" for n in nrs for b in "abc"]
        U = Image.new("RGB", (8 * 300 + 7 * 4, 3 * 534 + 2 * 4), "#000")
        for i, f in enumerate(ours_list):   # frame by frame from left to right, row by row
            U.paste(Image.open(f).convert("RGB").resize((300, 534)), ((i % 8) * 304, (i // 8) * 538))
    references = sorted((ROOT / "styles" / style / "reference").glob("strip_*_01.jpg"))
    if not references:
        raise SystemExit(f"No own reference strips in styles/{style}/reference/. Build the reference sheet first.")
    V = Image.open(random.choice(references)).convert("RGB").resize(U.size)
    sides = {"A": U, "B": V} if random.random() < 0.5 else {"A": V, "B": U}
    for k, im in sides.items():
        im.save(folder / f"_blind_{k}.jpg", quality=88)
    card = {k: ("ours" if im is U else "reference") for k, im in sides.items()}
    (folder / "_blind_card.json").write_text(json.dumps({**card, "shots": nrs}), encoding="utf8")
    print(f"BLIND -> {folder / '_blind_A.jpg'}, _blind_B.jpg (card in _blind_card.json)")


if __name__ == "__main__":
    a = sys.argv[1:]
    if a[0] == "--strip":
        strip(a[1])
    elif a[0] == "--acceptance":
        acceptance(a[1], a[2], a[3] if len(a) > 3 else None)
    elif a[0] == "--blind":
        blind(a[1], a[2], int(a[3]) if len(a) > 3 else 1)
    elif a[0] == "--reference":
        style = a[1]
        reference = ROOT / "styles" / style / "reference"
        files = sorted((reference / "frames").glob("*.png"))
        if not files:
            raise SystemExit(f"No own reference frames in {reference / 'frames'}")
        panel(files, reference / "family.png", columns=min(4, len(files)), w=270, h=480, caption=lambda f: "")
    else:
        folder = Path(a[0])
        target = a[1] if len(a) > 1 else str(folder / "_panel.png")
        panel(sorted(glob.glob(str(folder / "t_*.png"))), target, caption=lambda f: Path(f).stem[2:])
