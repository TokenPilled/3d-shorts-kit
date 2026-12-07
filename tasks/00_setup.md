# 00 - Set up the kit

**Inputs:** `README.md`, Node.js, supported Python and ffmpeg/ffprobe. Read the README's operating-system prerequisites and cache settings first.

**Command** (from the kit root):
```
node setup/setup.js
```
The launcher prints a hardware and environment check, asks a few preferences (default format, cache folder, GPU or software rendering, example film; Enter accepts every default) and saves them to the local `kit.config.json`. Agents and other non-interactive runs use `node setup/setup.js --yes`, which asks nothing. It then finds a compatible Python interpreter without shell activation and installs the kit. `--check` only prints the check; `--dry-run` changes nothing; `--configure` saves preferences without installing. Environment variables such as `VIDEO_CACHE` and `VIDEO_GPU` always take precedence over `kit.config.json`. Do not install system software or incur charges without the required authorisation.

**Outputs:** `kit.config.json`, `.venv/`, `node_modules/`, downloaded `sounds/`, and successful setup checks.

**Done when:** setup exits successfully, the browser and ffmpeg are available, and the voice check succeeds. Record actual failures and fixes in the relevant project log. Running the supplied example is a technical kit check, not a choice of topic for a new film.

**Session tip:** The kit works when dropped as a subfolder inside an existing workspace (run kit commands from the kit directory). For the lowest token overhead, you can also open your coding agent session directly in the kit root directory so `.claude/agents/` role profiles load automatically.
