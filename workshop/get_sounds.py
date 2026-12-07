"""Download the free (CC0) sound effects and music that workshop/mix.py uses. Run once after setup.

Usage:  node workshop/run_python.js workshop/get_sounds.py [--force]

Sources (all CC0 1.0, public domain, no account needed):
  Kenney audio packs  https://kenney.nl/assets/<pack>   interface-sounds, impact-sounds, rpg-audio, casino-audio
                      -> sounds/kenney/<pack>/ (Audio/*.ogg and License.txt, as in the original zip)
  HoliznaCC0 music    https://freemusicarchive.org/music/holiznacc0/only-in-the-milky-way-part-2/
                      "Day Jobs", "Video Games", "Big Ass Robots" -> sounds/music/holiznacc0/<track>.mp3
The licence is checked before anything is kept. A list of what was downloaded goes to sounds/SOURCES.md.
These files are not part of the repository (see .gitignore); everyone downloads them from the original source.
"""


# Initialize cache paths before loading voice, model or imaging libraries.
import sys as _sys
from pathlib import Path as _Path
_sys.path.insert(0, str(_Path(__file__).resolve().parent))
import paths as _paths
import html
import http.cookiejar
import io
import json
import re
import sys
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOUNDS = ROOT / "sounds"
UA = "Mozilla/5.0 (video-kit get_sounds)"
KENNEY = ["interface-sounds", "impact-sounds", "rpg-audio", "casino-audio"]
MUSIC_ALBUM = "https://freemusicarchive.org/music/holiznacc0/only-in-the-milky-way-part-2/"
MUSIC = ["day-jobs", "video-games", "big-ass-robots"]
AUDIO = {".ogg", ".wav", ".mp3"}
FORCE = "--force" in sys.argv


def get(url, opener=None, timeout=300, **headers):
    req = urllib.request.Request(url, headers={"User-Agent": UA, **headers})
    with (opener.open(req, timeout=timeout) if opener else urllib.request.urlopen(req, timeout=timeout)) as r:
        return r.read()


def kenney(slug):
    target = SOUNDS / "kenney" / slug
    if (target / "License.txt").exists() and not FORCE:
        return f"kenney/{slug}: already there"
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    page = f"https://kenney.nl/assets/{slug}"
    get(page, op)
    link = json.loads(get(f"https://kenney.nl/download-link/{f'assets/{slug}'.encode().hex()}", op, Referer=page)).get("url", "")
    if not link.startswith("https://kenney.nl/download/"):
        raise RuntimeError(f"kenney/{slug}: no download link")
    z = zipfile.ZipFile(io.BytesIO(get(link, op, timeout=600, Referer=page)))
    lic = [n for n in z.namelist() if n.lower().endswith("license.txt")]
    text = z.read(lic[0]).decode("utf8", "replace") if lic else ""
    if not re.search(r"CC0|Creative Commons Zero|public domain", text, re.I):
        raise RuntimeError(f"kenney/{slug}: no CC0 licence in the zip, nothing kept")
    n = 0
    for name in z.namelist():
        p = Path(name)
        if name.endswith("/") or p.suffix.lower() not in AUDIO or p.is_absolute() or ".." in p.parts:
            continue
        out = target / p
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(z.read(name))
        n += 1
    (target / "License.txt").write_text(text, encoding="utf8")
    return f"kenney/{slug}: {n} files"


def music():
    target = SOUNDS / "music" / "holiznacc0"
    if all((target / f"{t}.mp3").exists() for t in MUSIC) and not FORCE:
        return "music/holiznacc0: already there"
    page = get(MUSIC_ALBUM).decode("utf8", "replace")
    if "publicdomain/zero/1.0" not in page:
        raise RuntimeError("HoliznaCC0 album page shows no CC0 licence, nothing downloaded")
    tracks = {}
    for m in re.finditer(r"data-track-info='([^']+)'", page):
        info = json.loads(html.unescape(m[1]))
        tracks[info.get("handle")] = info
    target.mkdir(parents=True, exist_ok=True)
    done = []
    for t in MUSIC:
        info = tracks.get(t)
        if not info or not str(info.get("fileUrl", "")).startswith("https://files.freemusicarchive.org/"):
            raise RuntimeError(f"music: track '{t}' not found on the album page (the page layout may have changed)")
        data = get(info["fileUrl"], timeout=600)
        if len(data) < 100_000:
            raise RuntimeError(f"music: '{t}' download too small ({len(data)} bytes)")
        (target / f"{t}.mp3").write_bytes(data)
        done.append(f"{info.get('title', t)} ({len(data) // 1_000_000} MB)")
    return "music/holiznacc0: " + ", ".join(done)


def main():
    SOUNDS.mkdir(exist_ok=True)
    errors = []
    for job in [lambda s=s: kenney(s) for s in KENNEY] + [music]:
        try:
            print(job())
        except Exception as e:   # one source failing must not stop the others
            errors.append(str(e))
            print("ERROR", e)
    (SOUNDS / "SOURCES.md").write_text(
        "# Sound sources (all CC0 1.0)\n\n"
        + "".join(f"- `kenney/{s}/`: Kenney, https://kenney.nl/assets/{s} (License.txt in the folder)\n" for s in KENNEY)
        + f"- `music/holiznacc0/`: HoliznaCC0, album \"Only In The Milky Way Part 2\", {MUSIC_ALBUM}\n", encoding="utf8")
    if errors:
        sys.exit(f"{len(errors)} download(s) failed. Try again later, or set \"music\": null in video.json to mix without music.")
    print("sounds ready ->", SOUNDS)


if __name__ == "__main__":
    main()
