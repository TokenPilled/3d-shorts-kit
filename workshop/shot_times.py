"""Length of every shot from the shot list and the word times (core tool, before building).

Usage: node workshop/run_python.js workshop/shot_times.py <video>
Reads <video>/shotlist.md (column Words: `sentence:'word'` (also with apostrophe: `6:'won't'`) or `sentence:'word'#n`, numbers like 09 or 09b) and <video>/audio/words.json.
Prints start and length per row, marks missing words, shots under 0.8 s and over 3 s.
"""


# Initialize cache paths before loading voice, model or imaging libraries.
import sys as _sys
from pathlib import Path as _Path
_sys.path.insert(0, str(_Path(__file__).resolve().parent))
import paths as _paths
import json
import re
import sys
from pathlib import Path

video = Path(sys.argv[1])
z = json.loads((video / "audio" / "words.json").read_text(encoding="utf-8"))


def time(sentence, word, n):
    k = 0
    for w in z[sentence - 1]["words"]:
        if re.sub(r"[^\w'-]", "", w["w"]).lower() == word.lower():
            k += 1
            if k == n:
                return w["s"]
    return None


pattern = re.compile(r"\| (\d\d[a-z]?) \| `(\d+):'([^`]+?)'(?:#(\d))?`")
lines = [m for m in map(pattern.match, (video / "shotlist.md").read_text(encoding="utf-8").splitlines()) if m]
ts = [(m[1], f"{m[2]}:{m[3]}" + (f"#{m[4]}" if m[4] else ""), time(int(m[2]), m[3], int(m[4] or 1))) for m in lines]
end = z[-1]["words"][-1]["e"] + 0.8
lengths = []
for i, (num, where, a) in enumerate(ts):
    b = ts[i + 1][2] if i + 1 < len(ts) else end
    if a is None or b is None:
        print(f"{num:3} {where:14} MISSING")
        continue
    d = b - a
    lengths.append(d)
    hint = " too short" if d < 0.8 else " long" if d > 3 else ""
    print(f"{num:3} {where:14} {a:6.2f} {d:5.2f}{hint}")
if lengths:
    print(f"{len(lengths)} shots, mean {sum(lengths) / len(lengths):.2f} s, end {end:.1f} s")
