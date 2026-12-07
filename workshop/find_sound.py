"""Find sounds (everything in sounds/ is free to use: Kenney CC0, music HoliznaCC0; download with workshop/get_sounds.py).

Usage:   node workshop/run_python.js workshop/find_sound.py search <word> [word ...]   (all words must appear in the path)
         node workshop/run_python.js workshop/find_sound.py all
Hits come as a path relative to sounds/, the way <video>/audio/sounds.json expects them.
In addition, workshop/mix.py has its own generated sounds: synth:whoosh, synth:powerup, synth:sag,
synth:sparkle, synth:counter, synth:boom.
"""


# Initialize cache paths before loading voice, model or imaging libraries.
import sys as _sys
from pathlib import Path as _Path
_sys.path.insert(0, str(_Path(__file__).resolve().parent))
import paths as _paths
import sys
from pathlib import Path

SON = Path(__file__).resolve().parents[1] / "sounds"
files = sorted(p.relative_to(SON).as_posix() for p in SON.rglob("*") if p.suffix.lower() in (".ogg", ".wav", ".mp3"))
if len(sys.argv) > 1 and sys.argv[1] == "search":
    w = [x.lower() for x in sys.argv[2:]]
    for d in files:
        if all(x in d.lower() for x in w):
            print(d)
else:
    print("\n".join(files))
