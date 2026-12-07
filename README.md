# 3D Shorts Starter Kit (TokenPilled)

Build narrated 3D animated shorts and videos in Three.js using an AI coding agent (**Claude Code, Codex, or Antigravity**). Kokoro generates an English voice locally, headless Chrome renders every frame, and ffmpeg mixes sound effects, music, and final MP4 — all right on your own PC. **No Sora, no Runway, no Blender, no paid voice subscriptions, and no API keys required.**

> **Free workflows, copy-paste prompts & future drops:** Join free on [Patreon (TokenPilled)](https://patreon.com/TokenPilled) · Watch the full walkthrough on [YouTube (@TokenPilled)](https://www.youtube.com/@TokenPilled)

The first setup needs internet access and several gigabytes of free disk space for dependencies, local voice models, headless Chrome, and caches.

## Quick Start (1 Prompt)

### Option A — Drop the ZIP folder into your workspace (easiest)

1. Download and extract the kit folder (`3d-shorts-kit/`) into your existing VS Code workspace or AI desktop app folder (Claude Code, Codex, or Antigravity).
2. Open your agent chat and type one sentence:

```text
Here is the 3D shorts kit. Set it up and build me a 50-second vertical short.
```

The agent runs first-time setup automatically (local voice engine, CC0 sound effects, music, and a quick test clip), then pauses to ask what your short is about and waits for your script approval before rendering anything.

### Option B — 1-Copy Agent Prompt (auto-download from GitHub)

Open your coding agent in any empty or existing workspace folder and paste:

```text
Download the free 3D Shorts Kit from https://github.com/TokenPilled/3d-shorts-kit into a "3d-shorts-kit" folder in this workspace (via git clone or the latest release ZIP), read its AGENTS.md, run the first-time setup, and then build me a 50-second vertical 3D short.
```

### Token-saving trick right after you approve the script

Click **New Chat** and paste:

```text
Continue my approved 3D short in the kit folder.
```

Because your approved script is already saved on disk, the fresh agent picks up right where you left off with a clean, lightweight context window.

### Change the entire art style in 1 prompt

Drop any reference screenshot into the chat (smooth Wii-style characters, blocky voxels, glossy Roblox-style studio toys, dark moody thriller lighting, etc.) and ask the agent to match that look across your style files before building your next short.

---

## Install prerequisites

Use a normal writable folder, extract the complete kit there, and open a terminal in that folder. It must contain `package.json`, `setup/`, `workshop/` and `styles/`. Avoid a protected system directory or a read-only archive view. Installation downloads third-party dependencies under their own licenses; see `THIRD_PARTY.md`.

All systems need:

- **Node.js 20 or newer**, including npm. Install a supported LTS release from [nodejs.org](https://nodejs.org/en/download).
- **Python 3.10, 3.11 or 3.12**, including `venv` and pip. This kit's Kokoro setup targets these versions. A newer system Python can coexist with Python 3.12; the launcher searches for a compatible interpreter.
- **ffmpeg and ffprobe** on PATH, with H.264 and AAC encoding support.
- Internet access for the initial npm/pip installation, speech models and CC0 sounds. No browser extension or browser account is needed.

### Windows

Install Python 3.12, Node.js LTS and ffmpeg. With Windows Package Manager available, these are separate commands:

```text
winget install --id Python.Python.3.12 --exact
winget install --id OpenJS.NodeJS.LTS --exact
winget install --id Gyan.FFmpeg --exact
```

Alternatively use their installers and add ffmpeg's `bin` folder to PATH. Reopen the terminal after installation. Python's launcher (`py`) is sufficient: the kit can find Python even if Windows' `python` command points to an unusable App Execution Alias. No PowerShell activation script or execution-policy change is needed.

### macOS

Install Node.js LTS and Python 3.12 from their installers, and ffmpeg through a package manager. If Homebrew is already installed:

```text
brew install node python@3.12 ffmpeg
```

Use the terminal and reopen it if PATH changes. The kit also searches Homebrew's versioned `python3.12` command. No virtual-environment activation is needed.

### Linux

Install Node.js 20+ following its official installation instructions. Install Python 3.10–3.12 with the matching `venv` package and ffmpeg through your distribution's package manager. For Ubuntu 24.04, Python 3.12 is available with:

```text
sudo apt update
sudo apt install python3.12 python3.12-venv ffmpeg
```

On another distribution, choose its equivalent packages. If its Python version falls outside 3.10–3.12, install a compatible Python alongside it. Do not replace the distribution's system Python.

Puppeteer downloads a compatible Chrome automatically. Minimal Linux installations may also need Chrome's shared system libraries. Follow [Puppeteer's Linux troubleshooting instructions](https://pptr.dev/troubleshooting#chrome-doesnt-launch-on-linux) if it reports missing libraries. Installing those libraries is a system-administration step; the kit does not run `sudo` or install system packages. Linux ARM and other platforms without a matching Chrome download may need a compatible installed Chromium and `VIDEO_BROWSER` set to its executable.

### espeak-ng phonetic fallback

Kokoro's English pronunciation uses Misaki. Its fallback for unfamiliar words needs the **espeak-ng library**, even when a short sentence happens to work without fallback. Current Misaki packages load it through `espeakng_loader`; setup verifies that the fallback backend can initialize. A separate espeak-ng command-line program is normally unnecessary when that wheel supplies the library. If your platform cannot load it, install espeak-ng using your platform's package manager and follow the dependency's library-loading instructions, then rerun setup. The kit does not install system software for you.

## Set up the kit

From the extracted kit root, run exactly:

```text
node setup/setup.js
```

This command is the same in PowerShell, cmd, bash and zsh. It starts with a short hardware and environment check (operating system, CPU/RAM, Node.js, Python 3.10–3.12, ffmpeg/ffprobe, free disk space for the kit and cache folders, GPU hint) and then asks four questions: default video format (`short` or `long`), cache folder, rendering mode (`auto` uses the GPU when available, `off` is software rendering like `VIDEO_GPU=off`) and whether to build the example film afterwards. **Press Enter to accept each default**, or run `node setup/setup.js --yes` to skip all questions (non-interactive runs do this automatically). The answers are saved to `kit.config.json` in the kit folder; it is local, listed in `.gitignore` and never packaged, and environment variables always take precedence over it. Run setup again, or `node setup/setup.js --configure`, to change them; `node setup/setup.js --help` lists every option (`--check`, `--dry-run`, `--format`, `--cache`, `--gpu`, `--example`/`--no-example`). Missing programs or low disk space are reported with installation instructions; setup never installs system software itself.

After the questions, setup finds a working Python 3.10–3.12, installs npm dependencies with a compatible Chrome, creates a **new `.venv/`**, installs the Python requirements, downloads CC0 sound effects/music, and tests both phonetic fallback and Kokoro at speed **1.0**. Setup may take several minutes. Download failures or missing programs stop with an error; fix the cause and run the same command again. Existing successful downloads can be reused.

The first voice test also installs Kokoro's English language resources and downloads its model. Later speech-quality measurement downloads the Whisper model when first used. Setup's `--skip-sounds` and `--skip-test` options are for diagnostics; leave them out for a complete installation and example run.

To check the basic programs separately:

```text
node --version
ffmpeg -version
ffprobe -version
```

The Python launcher handles interpreter discovery; no `python` alias or shell-specific activation command is required. `VIDEO_SETUP_PYTHON` can point to an exact compatible base-interpreter path if discovery fails. A Python environment used to launch setup is not reused as the new kit's environment.

## Run the complete example

If you chose the example film during setup, it has already been built. Otherwise, after setup, from the same folder:

```text
node workshop/make_example.js
```

This generates the Kokoro narration, renders the film, mixes sound, exports MP4 and runs the checks. The result is:

`workshop/example_film/example_film.mp4`

The example is about fifteen seconds, at 1080 × 1920 and 30 fps. Rendering time depends on the computer. Open the MP4 to inspect picture and sound. Hard errors must be fixed; soft editorial warnings on this small demonstration need to be understood rather than silently ignored. This is a technical example, rather than a replacement for the approval stops on a new user video.

For a review sheet:

```text
node workshop/review_round.js workshop/example_film
```

## Make your own video

> **Pro tip for lowest token usage:** The kit works when dropped as a subfolder inside your existing workspace, or you can open your coding agent session directly in the kit root directory so `.claude/agents/` role profiles (`scene-builder`, `image-reviewer`) load automatically without parent-workspace overhead.

Give your coding agent `AGENTS.md` and tell it you want a video. It asks for **Short 9:16 or long 16:9** at the start. You choose the topic, then approve the complete narration in the conversation **before voice generation, shot lists, assets or production**. A request to finish the video does not replace these approvals.

Economy mode is the default: target **18–24 shots** for a short across 3–5 distinct visual settings, reuse the prefab library, catalog items, CC0 stock models (`asset_search.py`), and lightweight backdrop/primitive shifts, aim for **2–3 new custom-coded hero objects** (soft economy target; confirm scope with the user if a story genuinely needs more), split shared world setup from small scene batches (6–8 shots), use **at most one fix round** per phase (3–4 shots per fixer), and aim for <= 12 subagents (~15M token budget). Where your host supports model tiering, use the strongest model for script, critic, and image review, and a fast/mid-tier model for routine builds, fixers, and coordinator handoffs. Progress lives in the video project files. There is no publishing or upload step in this kit.

To run an individual Python tool with the kit's environment, use the cross-platform wrapper. For example, after a script has been approved:

```text
node workshop/run_python.js workshop/voice.py videos/my_video
node workshop/finish.js videos/my_video
```

Replace `videos/my_video` with your actual project folder. Use JSON configuration files for complex options instead of shell-quoted inline objects. In particular, object acceptance supports `node workshop/accept.js --config <file.json>`; see `workshop/ACCEPTANCE.md` for the file format.

## Layout

| Path | Contents |
|---|---|
| `AGENTS.md`, `tasks/` | agent-neutral instructions and task cards |
| `workshop/` | workflow, voice, render, sound, token-usage and quality tools |
| `workshop/BUILDER_BRIEF.md` | ultra-lean (~2.5 KB) builder/fixer API and pitfall brief |
| `workshop/engine/CHEATSHEET.md` | full engine API reference |
| `workshop/example_film/` | complete technical example |
| `styles/boxfigure/` | style rules, prefab scenes and original reference images |
| `sounds/` | downloaded CC0 sounds; provenance in `sounds/SOURCES.md` |
| `videos/` | your video projects, one folder each |
| `setup/` | `setup.js` (check, preferences, installation), `setup.py`, `pack_release.js` (release export) |
| `kit.config.json` | your local setup preferences; never packaged |
| `.venv/`, `node_modules/`, `.cache/` | local dependencies and caches; excluded from the source package |

## Paths, caches and optional settings

Download caches default to `<kit>/.cache/`. Temporary files use the existing `TEMP`, `TMP` and `TMPDIR` settings when present, otherwise `.cache/tmp/`. Existing explicit cache environment settings take precedence. To place default caches elsewhere, answer setup's cache question (saved in `kit.config.json` and used by every later tool run), or set `VIDEO_CACHE` through your operating system's environment-variable settings to a writable folder on your chosen disk; `VIDEO_CACHE` takes precedence. There is no shell-specific assignment embedded in the commands above.

| Variable | Meaning |
|---|---|
| `VIDEO_CACHE` | base for default cache folders, normally `<kit>/.cache` |
| `VIDEO_SETUP_PYTHON` | exact compatible Python executable used to create the kit environment |
| `VIDEO_PYTHON` | override the kit's `.venv` interpreter when running tools |
| `VIDEO_BROWSER` | explicit compatible Chrome/Edge/Chromium executable; otherwise downloaded Chrome, then an installed browser |
| `VIDEO_WORKDIR` | render-output base, otherwise each video's `render/` folder |
| `VIDEO_GPU` | set to `off` for software rendering when GPU initialization fails (same as `"gpu": "off"` in `kit.config.json`) |
| `PUPPETEER_CACHE_DIR` | browser-download location; default `.cache/puppeteer` |
| `npm_config_cache`, `PIP_CACHE_DIR` | npm and pip caches; default `.cache/npm` and `.cache/pip` |
| `HF_HOME`, `TORCH_HOME` | model caches; default `.cache/hf` and `.cache/torch` |
| `TEMP`, `TMP`, `TMPDIR` | temporary-file locations; use writable folders on the intended disk |

Retain cache settings between setup and rendering so the tools find the installed browser and models. Moving the kit may require recreating `.venv` and rerunning setup because Python environments contain absolute installation paths.

Windows is the verification platform for this release. The macOS/Linux paths and launcher branches are supplied, but have not been exercised on those operating systems. Browser availability and system libraries must be checked on the actual target machine.

## Share or package the kit

Do not zip the working folder by hand. Use the release script, which copies only the shareable files:

```text
node setup/pack_release.js --zip
```

It writes `3d-shorts-kit-<version>/` and a matching ZIP into a `release` folder next to the kit folder (choose another place with `--out <folder>`). Your own video projects in `videos/`, `.venv/`, `node_modules/`, `.cache/`, downloaded sounds and assets, renders, logs, audio and video files, `kit.config.json` and `*.local.json` files are left out automatically; nothing in the working folder is changed or deleted. Before writing anything, a hygiene check scans every release file and stops on German text, local absolute paths (drive letters, user home folders) and private terms. List your own private terms (names, channel names, folder names) in `setup/private_terms.local.json`, which is never packaged; `node setup/pack_release.js --help` shows the format. Use `--check` or `--dry-run` to run the check and list the files without writing anything.
