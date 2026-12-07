"""Voices to listen to: speaks one sentence with several Kokoro voices and opens the folder.

Usage:   node workshop/run_python.js workshop/voice_samples.py [--text-file sentence.txt] [--tempo 1.0]
Result: <kit>/voice_samples/<voice>.wav
The chosen voice goes into <video>/video.json as "voice", the tempo as "tempo".
"""


# Initialize cache paths before loading voice, model or imaging libraries.
import sys as _sys
from pathlib import Path as _Path
_sys.path.insert(0, str(_Path(__file__).resolve().parent))
import paths as _paths
import argparse
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

VOICES = {
    "af_heart": "female, US, warm (best quality)",
    "af_bella": "female, US, lively",
    "af_nicole": "female, US, calm, almost whispering",
    "am_michael": "male, US, calm, narrator",
    "am_fenrir": "male, US, strong",
    "am_puck": "male, US, playful",
    "bf_emma": "female, British",
    "bm_george": "male, British, narrator",
}
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("sentence", nargs="?", help="Optional legacy sentence argument; prefer --text-file")
parser.add_argument("--text-file", type=Path, help="UTF-8 file containing the sample sentence")
parser.add_argument("--tempo", type=float, default=1.0)
args = parser.parse_args()
if args.sentence and args.text_file:
    parser.error("use a sentence argument or --text-file, not both")
if args.tempo <= 0:
    parser.error("--tempo must be positive")
SENTENCE = (args.text_file.read_text(encoding="utf8").strip() if args.text_file else args.sentence) or (
    "In nineteen sixty nine, a computer with less memory than your calculator "
    "landed two people on the moon. And it almost failed.")
TEMPO = args.tempo
OFF = Path(__file__).resolve().parents[1] / "voice_samples"
OFF.mkdir(parents=True, exist_ok=True)

from kokoro import KPipeline  # noqa: E402

pipes = {}
for name, info in VOICES.items():
    lang = "b" if name.startswith("b") else "a"
    if lang not in pipes:
        pipes[lang] = KPipeline(lang_code=lang, repo_id="hexgrad/Kokoro-82M")
    parts = [r.audio.detach().cpu().numpy() if hasattr(r.audio, "detach") else np.asarray(r.audio)
             for r in pipes[lang](SENTENCE, voice=name, speed=TEMPO, split_pattern=None)]
    sf.write(OFF / f"{name}.wav", np.concatenate(parts), 24000)
    print(f"{name:11s} {info}")
print(f"Folder: {OFF}")
if os.name == "nt":
    subprocess.run(["explorer", str(OFF)])
