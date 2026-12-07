"""Path helper for the Python tools of this kit (same rules as workshop/paths.js).

ROOT        the kit folder
SOUNDS      downloaded sound effects and music (node workshop/run_python.js workshop/get_sounds.py)
CONFIG      local preferences from kit.config.json (written by setup; environment variables take precedence)
render_dir  where frames, silent film and mixed audio of a video go: <video>/render, or $VIDEO_WORKDIR/<video>
"""
import json
import os
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
WORKSHOP = ROOT / "workshop"
SOUNDS = ROOT / "sounds"


def _read_config():
    """Local preferences written by setup (kit.config.json, never packaged). Environment variables always win."""
    try:
        data = json.loads((ROOT / "kit.config.json").read_text(encoding="utf-8"))
        return data if isinstance(data, dict) else {}
    except (OSError, ValueError):
        return {}


CONFIG = _read_config()
CACHE = (ROOT / (os.environ.get("VIDEO_CACHE") or CONFIG.get("cache") or ".cache")).resolve()
os.environ.setdefault("VIDEO_CACHE", str(CACHE))
for _key, _sub in {"TEMP": "tmp", "TMP": "tmp", "TMPDIR": "tmp", "npm_config_cache": "npm",
                   "PIP_CACHE_DIR": "pip", "PUPPETEER_CACHE_DIR": "puppeteer", "HF_HOME": "hf",
                   "TORCH_HOME": "torch", "XDG_CACHE_HOME": "xdg", "MPLCONFIGDIR": "matplotlib",
                   "NUMBA_CACHE_DIR": "numba", "UV_CACHE_DIR": "uv"}.items():
    if _key not in os.environ:
        os.environ[_key] = str(CACHE / _sub)
    Path(os.environ[_key]).mkdir(parents=True, exist_ok=True)
tempfile.tempdir = os.environ["TMPDIR"]


def render_dir(video):
    v = Path(video).resolve()
    d = Path(os.environ["VIDEO_WORKDIR"]).resolve() / v.name if os.environ.get("VIDEO_WORKDIR") else v / "render"
    d.mkdir(parents=True, exist_ok=True)
    return d
