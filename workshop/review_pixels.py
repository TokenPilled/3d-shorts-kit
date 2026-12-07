"""Report broad white clipping in review frames; intended flashes/text still need a visual decision.

Usage: node workshop/run_python.js workshop/review_pixels.py <review-folder>
Writes pixel_report.json; a warning means inspect the named frame before accepting it.
"""


# Initialize cache paths before loading voice, model or imaging libraries.
import sys as _sys
from pathlib import Path as _Path
_sys.path.insert(0, str(_Path(__file__).resolve().parent))
import paths as _paths
import json
import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
import paths
import numpy as np
from PIL import Image

folder = Path(sys.argv[1])
report = []
n_luma = n_chan = n_glare = 0
for file in sorted(folder.glob('s_*.png')):
    with Image.open(file) as im:
        im = im.convert('RGB')
        im.thumbnail((270, 480))
        a = np.asarray(im)
    white = float(np.all(a >= 250, axis=2).mean())
    af = a.astype(np.float32) / 255.0
    luma = 0.2126 * af[:, :, 0] + 0.7152 * af[:, :, 1] + 0.0722 * af[:, :, 2]
    mean_luma = float(luma.mean())
    chan_clip = float((a.max(axis=2) >= 252).mean())
    rows, cols = (10, 6) if a.shape[0] >= a.shape[1] else (6, 10)
    local_glare = max(
        float(tile.mean())
        for strip in np.array_split(luma, rows, axis=0)
        for tile in np.array_split(strip, cols, axis=1)
    )
    info = []
    if mean_luma > 0.26:
        info.append(f'mean_luma={mean_luma:.3f} (>0.26)')
        n_luma += 1
    if chan_clip > 0.03:
        info.append(f'channel_clip={chan_clip:.1%} (>3.0%)')
        n_chan += 1
    if local_glare > 0.85:
        info.append(f'local_glare={local_glare:.3f} (>0.85)')
        n_glare += 1
    item = {
        'file': file.name,
        'white_clipped_share': round(white, 5),
        'warning': white > 0.02,
        'mean_luma': round(mean_luma, 4),
        'channel_clipped_share': round(chan_clip, 5),
        'local_glare_max': round(local_glare, 4),
        'exposure_warnings': info,
    }
    report.append(item)
    if item['warning']:
        print(f"WHITE CLIPPING {file.name}: {white:.1%}; inspect light intensity, exposure and emissive materials.")
    if info:
        print(f"EXPOSURE INFO {file.name}: {', '.join(info)}")
(folder / 'pixel_report.json').write_text(json.dumps(report, indent=1) + '\n', encoding='utf-8')
n_white = sum(x['warning'] for x in report)
n_exp = sum(bool(x['exposure_warnings']) for x in report)
print(
    f'PIXELS {len(report)} frames, {n_white} white-clipping warnings, '
    f'{n_exp} exposure/glare info frames (luma>0.26: {n_luma}, channel>3%: {n_chan}, glare>0.85: {n_glare})'
)
