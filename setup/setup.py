"""One-time setup of the kit on Windows, macOS or Linux (installation part).

Usage (from the kit folder): node setup/setup.js
The Node launcher prints the hardware/environment check, asks the preferences (--yes skips the questions),
saves them to kit.config.json and then runs this script. Run setup/setup.js --help for all options.
Options of this script:  --skip-sounds   do not download the CC0 sounds and music
                         --skip-test     do not run the voice test at the end

What it does:
  1. checks ffmpeg/ffprobe and Node.js (installs nothing system-wide; prints how to install what is missing)
  2. npm install            -> node_modules/ (three.js, puppeteer + its own Chrome for rendering)
  3. Python venv .venv/     -> kokoro (voice), faster-whisper (checks), numpy, scipy, soundfile, pillow
     Kokoro needs Python 3.10, 3.11 or 3.12. If this Python is newer, the script looks for one of those.
  4. workshop/get_sounds.py -> sounds/ (Kenney + HoliznaCC0, all CC0)
  5. voice test: one sentence with Kokoro (downloads the Kokoro-82M model on first use, about 330 MB)
Downloads and temporary files default to <kit>/.cache, or the "cache" folder saved in kit.config.json;
explicit environment settings (VIDEO_CACHE and the individual cache variables) take precedence.
This program installs nothing system-wide. See README.md for prerequisites.
"""
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
VENV = ROOT / ".venv"
VPY = VENV / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
OK_PY = [(3, 12), (3, 11), (3, 10)]
FLAGS = ["-I", "-X", "utf8", "-B"]


MIN_FREE_GB = 8


def saved_cache():
    """Cache folder from kit.config.json (written by setup/setup.js), or None."""
    try:
        data = json.loads((ROOT / "kit.config.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None
    return data.get("cache") if isinstance(data, dict) else None


def configure_caches():
    cache = (ROOT / (os.environ.get("VIDEO_CACHE") or saved_cache() or ".cache")).resolve()
    os.environ.setdefault("VIDEO_CACHE", str(cache))
    for key, subdir in {
        "TEMP": "tmp", "TMP": "tmp", "TMPDIR": "tmp", "npm_config_cache": "npm",
        "PIP_CACHE_DIR": "pip", "PUPPETEER_CACHE_DIR": "puppeteer", "HF_HOME": "hf",
        "TORCH_HOME": "torch", "UV_CACHE_DIR": "uv", "XDG_CACHE_HOME": "xdg",
        "MPLCONFIGDIR": "matplotlib", "NUMBA_CACHE_DIR": "numba",
    }.items():
        os.environ.setdefault(key, str(cache / subdir))
        Path(os.environ[key]).mkdir(parents=True, exist_ok=True)
    os.environ.setdefault("PYTHONDONTWRITEBYTECODE", "1")
    os.environ.setdefault("PUPPETEER_SKIP_CHROME_HEADLESS_SHELL_DOWNLOAD", "true")


def step(t):
    print(f"\n== {t}", flush=True)


def run(cmd, **kw):
    print("   $", " ".join(str(c) for c in cmd), flush=True)
    r = subprocess.run([str(c) for c in cmd], cwd=ROOT, **kw)
    if r.returncode:
        sys.exit(f"FAILED (exit {r.returncode}): {' '.join(str(c) for c in cmd)}")


def find_python():
    if sys.version_info[:2] in OK_PY:
        # A parent test venv must not become the base of this new environment.
        return getattr(sys, "_base_executable", None) or sys.executable
    cands = []
    if os.name == "nt" and shutil.which("py"):
        cands += [["py", f"-{a}.{b}"] for a, b in OK_PY]
    cands += [[f"python{a}.{b}"] for a, b in OK_PY if shutil.which(f"python{a}.{b}")]
    for c in cands:
        try:
            out = subprocess.run(c + FLAGS + ["-c", "import sys; print(getattr(sys, '_base_executable', None) or sys.executable)"], capture_output=True, text=True, timeout=30)
        except (OSError, subprocess.TimeoutExpired):
            continue
        if out.returncode == 0 and out.stdout.strip():
            return out.stdout.strip()
    sys.exit(f"Python {sys.version.split()[0]} is too new for Kokoro, and no Python 3.10-3.12 was found.\n"
             "Install Python 3.12 (Windows: winget install Python.Python.3.12, macOS: brew install python@3.12,\n"
             "Linux: sudo apt install python3.12-venv or use pyenv), then run this script again.")


def npm_command(node, npm):
    # Invoke npm's JavaScript entry directly: Windows .cmd files need a shell.
    candidates = [Path(node).parent / "node_modules/npm/bin/npm-cli.js",
                  Path(npm).parent / "node_modules/npm/bin/npm-cli.js",
                  Path(node).parent.parent / "lib/node_modules/npm/bin/npm-cli.js"]
    resolved = Path(npm).resolve()
    if resolved.suffix == ".js":
        candidates.insert(0, resolved)
    for cli in candidates:
        if cli.is_file():
            return [node, cli]
    if os.name == "nt":
        sys.exit("Cannot locate npm-cli.js beside Node.js. Repair the Node.js installation including npm.")
    return [npm]


def main():
    configure_caches()
    unknown = set(sys.argv[1:]) - {"--skip-sounds", "--skip-test"}
    if unknown:
        sys.exit("Unknown setup options: " + ", ".join(sorted(unknown)))
    step("Programs")
    missing = [p for p in ("ffmpeg", "ffprobe") if not shutil.which(p)]
    if missing:
        sys.exit("ffmpeg/ffprobe not found in PATH. Install ffmpeg (Windows: winget install Gyan.FFmpeg, macOS: brew install ffmpeg,\n"
                 "Linux: sudo apt install ffmpeg), open a NEW terminal and run this script again.")
    print("   ffmpeg ok")
    npm = shutil.which("npm") or shutil.which("npm.cmd")
    node = shutil.which("node")
    if not npm or not node:
        sys.exit("Node.js not found. Install Node.js 20 or newer (https://nodejs.org, Windows: winget install OpenJS.NodeJS.LTS,\n"
                 "macOS: brew install node), open a NEW terminal and run this script again.")
    version = subprocess.run([node, "--version"], capture_output=True, text=True, check=True).stdout.strip()
    if int(version.removeprefix("v").split(".")[0]) < 20:
        sys.exit("Node.js 20 or newer is required. Install a supported LTS release and reopen the terminal.")
    print("   node", version)
    for label, folder in (("kit folder", ROOT), ("cache", Path(os.environ["VIDEO_CACHE"]))):
        free = shutil.disk_usage(folder).free / 1024 ** 3
        note = "" if free >= MIN_FREE_GB else f"  WARNING: about {MIN_FREE_GB} GB are needed, setup may fail"
        print(f"   {free:.1f} GB free for the {label}{note}")

    step("Node packages (npm install: three.js, puppeteer with its own Chrome)")
    run(npm_command(node, npm) + ["install", "--no-fund", "--no-audit"])

    step("Matching Chrome for rendering")
    # Explicit CLI call also works when npm's install-script policy skips postinstall.
    run([node, ROOT / "node_modules/puppeteer/lib/cjs/puppeteer/node/cli.js", "browsers", "install", "chrome"])

    step("Python environment .venv (Kokoro, faster-whisper)")
    if not VPY.exists():
        py = find_python()
        print("   using", py)
        run([py] + FLAGS + ["-m", "venv", VENV])
    run([VPY] + FLAGS + ["-m", "pip", "install", "--upgrade", "pip", "--quiet"])
    run([VPY] + FLAGS + ["-m", "pip", "install", "-r", ROOT / "requirements.txt"])

    if "--skip-sounds" not in sys.argv:
        step("Sounds and music (CC0)")
        run([VPY] + FLAGS + [ROOT / "workshop" / "get_sounds.py"])

    if "--skip-test" not in sys.argv:
        step("Voice test (Kokoro)")
        test = ("from misaki.espeak import EspeakFallback; EspeakFallback(british=False); "
                "print('   espeak-ng phonetic fallback ok'); "
                "from kokoro import KPipeline; import numpy as np; p = KPipeline(lang_code='a', repo_id='hexgrad/Kokoro-82M'); "
                "r = list(p('Setup complete. Everything works.', voice='af_heart', speed=1.0)); "
                "a = np.concatenate([x.audio.numpy() for x in r]); print(f'   voice ok, {len(a) / 24000:.1f} s of audio')")
        run([VPY] + FLAGS + ["-c", test])

    step("DONE")
    print("Next: render the example film (about 1-3 minutes):\n"
          "   node workshop/make_example.js")


if __name__ == "__main__":
    main()
