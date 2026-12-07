// Cross-shell setup entry point. Uses argument arrays, never shell commands.
// 1. prints a compact hardware and environment check
// 2. asks a few beginner-friendly preferences (Enter accepts every default; --yes skips all questions)
// 3. saves them to kit.config.json (local only, never packaged; environment variables still take precedence)
// 4. runs setup/setup.py with a real Python 3.10–3.12, even when Windows' python alias is unusable
// 5. optionally builds the example film
// Nothing is installed system-wide: missing programs are reported with instructions, never installed.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const FLAGS = ['-I', '-X', 'utf8', '-B'];
const CONFIG_FILE = path.join(ROOT, 'kit.config.json');
const DEFAULT_CACHE = path.join(ROOT, '.cache');
const MIN_FREE_GB = 8;    // npm packages + Chrome + .venv (torch) + Kokoro/Whisper models + sounds + renders
const MIN_RAM_GB = 8;
const FORMATS = ['short', 'long'];
const GPU_MODES = ['auto', 'off'];

const HELP = `Usage: node setup/setup.js [options]

Checks this computer, asks a few preferences, saves them to kit.config.json and installs the kit
into this folder (node_modules/, .venv/, sounds/, caches). Nothing is installed system-wide.

Options:
  --yes, --defaults     no questions: use saved preferences or sensible defaults
  --check               only print the hardware and environment check (installs and saves nothing)
  --configure           check + preferences + save kit.config.json, then stop (no installation)
  --dry-run             check + preferences, print what would be saved and run; changes nothing
  --format short|long   default video format (short = 9:16 portrait, long = 16:9 landscape)
  --cache <folder>      folder for downloads, models and temporary files (default <kit>/.cache)
  --gpu auto|off        rendering mode; off = software rendering (same as VIDEO_GPU=off)
  --example, --no-example   build (or skip) the example film after setup
  --skip-sounds         do not download the CC0 sounds and music (diagnostics)
  --skip-test           do not run the voice test at the end (diagnostics)
  --help                show this text

Environment variables always win over kit.config.json: VIDEO_CACHE, VIDEO_GPU, VIDEO_SETUP_PYTHON
(exact Python 3.10–3.12 interpreter), VIDEO_PYTHON, VIDEO_BROWSER, VIDEO_WORKDIR.
Input that is not a terminal (agents, CI) automatically uses the defaults.`;

function parseArgs(argv) {
  const a = { unknown: [], pass: [] };
  for (let i = 0; i < argv.length; i++) {
    let [key, value] = argv[i].split(/=(.*)/s, 2);
    const takeValue = () => {
      if (value === undefined) value = argv[++i];
      if (value === undefined || value.startsWith('--')) a.unknown.push(`${key} (needs a value)`);
      return value;
    };
    switch (key) {
      case '--help': case '-h': a.help = true; break;
      case '--yes': case '-y': case '--defaults': a.yes = true; break;
      case '--check': a.check = true; break;
      case '--configure': a.configure = true; break;
      case '--dry-run': a.dryRun = true; break;
      case '--example': a.example = true; break;
      case '--no-example': a.example = false; break;
      case '--skip-sounds': case '--skip-test': a.pass.push(key); break;
      case '--format': a.format = takeValue(); break;
      case '--cache': a.cache = takeValue(); break;
      case '--gpu': a.gpu = takeValue(); break;
      default: a.unknown.push(argv[i]);
    }
  }
  if (a.format !== undefined && !FORMATS.includes(a.format)) a.unknown.push(`--format ${a.format} (use short or long)`);
  if (a.gpu !== undefined && !GPU_MODES.includes(a.gpu)) a.unknown.push(`--gpu ${a.gpu} (use auto or off)`);
  return a;
}

function readConfig() {
  try {
    const data = JSON.parse(fs.readFileSync(CONFIG_FILE, 'utf8'));
    return data && typeof data === 'object' ? data : {};
  } catch (_) { return {}; }
}

const gb = (bytes) => (bytes / 1024 ** 3).toFixed(1);

function firstLine(command, args) {
  const r = spawnSync(command, args, { encoding: 'utf8', timeout: 15000, windowsHide: true });
  if (r.error || r.status !== 0) return null;
  return (r.stdout || r.stderr || '').split(/\r?\n/)[0].trim() || null;
}

function findPython() {
  const candidates = process.env.VIDEO_SETUP_PYTHON ? [[process.env.VIDEO_SETUP_PYTHON]] : [
    ...(process.platform === 'win32' ? [['py', '-3.12'], ['py', '-3.11'], ['py', '-3.10']] : []),
    ['python3.12'], ['python3.11'], ['python3.10'], ['python3'], ['python'],
  ];
  const probe = 'import json,sys; print(json.dumps({"version":list(sys.version_info[:3]),'
    + '"executable":getattr(sys,"_base_executable",None) or sys.executable}))';
  let other = null;
  for (const [command, ...prefix] of candidates) {
    const r = spawnSync(command, [...prefix, ...FLAGS, '-c', probe], {
      cwd: ROOT, encoding: 'utf8', timeout: 15000, windowsHide: true,
    });
    if (r.error || r.status !== 0) continue;
    let info;
    try { info = JSON.parse(r.stdout.trim()); } catch (_) { continue; }
    if (!info.executable) continue;
    if (info.version?.[0] === 3 && [10, 11, 12].includes(info.version[1])) return { ok: true, ...info };
    other ??= info;
  }
  return { ok: false, other };
}

// Free space on the drive that holds `dir` (the folder itself may not exist yet).
function freeSpace(dir) {
  if (typeof fs.statfsSync !== 'function') return null;
  let probe = path.resolve(dir);
  while (!fs.existsSync(probe) && path.dirname(probe) !== probe) probe = path.dirname(probe);
  try {
    const s = fs.statfsSync(probe);
    return { bytes: Number(s.bavail) * Number(s.bsize), at: path.parse(probe).root || probe };
  } catch (_) { return null; }
}

function installHint(name) {
  const hints = {
    win32: { python: 'winget install --id Python.Python.3.12 --exact', ffmpeg: 'winget install --id Gyan.FFmpeg --exact' },
    darwin: { python: 'brew install python@3.12', ffmpeg: 'brew install ffmpeg' },
    linux: { python: 'sudo apt install python3.12 python3.12-venv (or your distribution\'s equivalent)', ffmpeg: 'sudo apt install ffmpeg' },
  };
  return (hints[process.platform] || hints.linux)[name];
}

function environmentCheck(cacheDir) {
  const row = (label, text, status = '') => console.log(`   ${label.padEnd(9)} ${text}${status ? `  [${status}]` : ''}`);
  const missing = [];
  console.log('\n== Hardware and environment check');
  row('OS', `${(os.version && os.version()) || os.type()} ${os.release()} (${process.arch})`);
  const ramGb = os.totalmem() / 1024 ** 3;
  row('CPU/RAM', `${os.cpus().length} threads, ${ramGb.toFixed(1)} GB RAM`,
    ramGb < MIN_RAM_GB ? `low: ${MIN_RAM_GB} GB+ recommended, rendering may be slow` : 'ok');
  row('Node.js', process.version, 'ok');
  const py = findPython();
  if (py.ok) row('Python', `${py.version.join('.')} (${py.executable})`, 'ok');
  else {
    row('Python', py.other ? `only ${py.other.version.join('.')} found, 3.10–3.12 needed` : 'no Python 3.10–3.12 found', 'MISSING');
    missing.push(['Python 3.10–3.12 with venv', installHint('python')]);
  }
  for (const tool of ['ffmpeg', 'ffprobe']) {
    const line = firstLine(tool, ['-version']);
    if (line) row(tool, line.replace(/ Copyright.*$/, ''), 'ok');
    else { row(tool, 'not found in PATH', 'MISSING'); missing.push([tool, installHint('ffmpeg')]); }
  }
  const seen = new Set();
  for (const dir of [ROOT, cacheDir]) {
    const free = freeSpace(dir);
    if (!free) { row('Disk', `free space unknown for ${dir}`); continue; }
    if (seen.has(free.at)) continue;
    seen.add(free.at);
    const low = free.bytes < MIN_FREE_GB * 1024 ** 3;
    row('Disk', `${gb(free.bytes)} GB free on ${free.at} (${dir === ROOT ? 'kit folder' : 'cache folder'})`,
      low ? `low: about ${MIN_FREE_GB} GB needed` : 'ok');
  }
  const gpuEnv = process.env.VIDEO_GPU;
  const headless = process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY;
  row('GPU', gpuEnv === 'off' ? 'software rendering forced by VIDEO_GPU=off'
    : 'headless Chrome uses the GPU when available. If renders fail, stay black or crash, choose '
      + `rendering "off" below (software rendering, same as VIDEO_GPU=off)${headless ? '. No display server found: "off" is likely needed' : ''}.`);
  if (missing.length) {
    console.log('\n   Missing programs (this setup never installs system software; install them yourself, reopen the terminal, run setup again):');
    for (const [name, hint] of missing) console.log(`   - ${name}: ${hint}`);
    console.log('   Details for each operating system: README.md, section "Install prerequisites".');
  }
  return { ok: missing.length === 0, python: py };
}

async function preferences(args, saved) {
  const envCache = process.env.VIDEO_CACHE;
  const linuxHeadless = process.platform === 'linux' && !process.env.DISPLAY && !process.env.WAYLAND_DISPLAY;
  const diagnostics = args.pass.length > 0;   // --skip-sounds/--skip-test runs default to no example
  const cfg = {
    format: args.format ?? (FORMATS.includes(saved.format) ? saved.format : 'short'),
    cache: args.cache !== undefined ? path.resolve(args.cache) : (saved.cache || null),
    gpu: args.gpu ?? (GPU_MODES.includes(saved.gpu) ? saved.gpu : (linuxHeadless ? 'off' : 'auto')),
    example_after_setup: args.example ?? (saved.example_after_setup ?? !diagnostics),
  };
  const interactive = !args.yes && process.stdin.isTTY && process.stdout.isTTY;
  console.log('\n== Preferences');
  if (!interactive) {
    console.log(`   ${args.yes ? 'Using' : 'Input is not a terminal: using'} saved preferences or defaults (no questions).`);
    return { cfg, asked: false };
  }
  const readline = require('readline/promises');
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  console.log('   Press Enter to accept the default shown in [brackets].');
  const ask = async (question, def, check) => {
    for (;;) {
      const answer = (await rl.question(`   ${question} [${def}]: `)).trim();
      if (!answer) return def;
      const value = check(answer);
      if (value !== undefined) return value;
      console.log('   Please enter one of the listed choices, or just press Enter.');
    }
  };
  try {
    if (args.format === undefined) {
      cfg.format = await ask('Default video format: short (9:16 portrait) or long (16:9 landscape)?', cfg.format,
        (s) => FORMATS.find((f) => f.startsWith(s.toLowerCase())));
    }
    if (envCache) console.log(`   Cache folder: ${envCache} (set by VIDEO_CACHE; it takes precedence).`);
    else if (args.cache === undefined) {
      const answer = await ask('Folder for downloads, models and temp files (a few GB; Enter keeps it)?',
        cfg.cache || '<kit>/.cache', (s) => s);
      cfg.cache = answer === '<kit>/.cache' ? null : path.resolve(answer.replace(/^["']|["']$/g, ''));
    }
    if (args.gpu === undefined && process.env.VIDEO_GPU !== 'off') {
      cfg.gpu = await ask('Rendering: auto (use the GPU when available) or off (software, slower but safest)?', cfg.gpu,
        (s) => GPU_MODES.find((g) => g.startsWith(s.toLowerCase())));
    }
    if (args.example === undefined) {
      cfg.example_after_setup = await ask('Build the 15-second example film right after setup (about 1-3 minutes)?',
        cfg.example_after_setup ? 'Y/n' : 'y/N', (s) => (/^y(es)?$/i.test(s) ? true : /^no?$/i.test(s) ? false : undefined));
      if (typeof cfg.example_after_setup === 'string') cfg.example_after_setup = cfg.example_after_setup === 'Y/n';
    }
  } finally {
    rl.close();
  }
  return { cfg, asked: true };
}

function prepareEnvironment(cfg) {
  const cache = path.resolve(process.env.VIDEO_CACHE || cfg.cache || DEFAULT_CACHE);
  process.env.VIDEO_CACHE = cache;
  const defaults = {
    TEMP: 'tmp', TMP: 'tmp', TMPDIR: 'tmp', npm_config_cache: 'npm', PIP_CACHE_DIR: 'pip',
    PUPPETEER_CACHE_DIR: 'puppeteer', HF_HOME: 'hf', TORCH_HOME: 'torch', UV_CACHE_DIR: 'uv',
    XDG_CACHE_HOME: 'xdg', MPLCONFIGDIR: 'matplotlib', NUMBA_CACHE_DIR: 'numba',
  };
  for (const [key, subdir] of Object.entries(defaults)) {
    if (!process.env[key]) process.env[key] = path.join(cache, subdir);
    fs.mkdirSync(process.env[key], { recursive: true });
  }
  if (!process.env.VIDEO_GPU && cfg.gpu === 'off') process.env.VIDEO_GPU = 'off';
  process.env.PYTHONDONTWRITEBYTECODE = '1';
  process.env.PUPPETEER_SKIP_CHROME_HEADLESS_SHELL_DOWNLOAD ??= 'true';
}

function describe(cfg) {
  console.log(`   format   ${cfg.format}`);
  console.log(`   cache    ${process.env.VIDEO_CACHE ? `${process.env.VIDEO_CACHE} (VIDEO_CACHE)` : cfg.cache || '<kit>/.cache'}`);
  console.log(`   gpu      ${process.env.VIDEO_GPU ? `${process.env.VIDEO_GPU} (VIDEO_GPU)` : cfg.gpu}`);
  console.log(`   example  ${cfg.example_after_setup ? 'build after setup' : 'skip'}`);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { console.log(HELP); return 0; }
  if (Number(process.versions.node.split('.')[0]) < 20) {
    console.error('Node.js 20 or newer is required. Install a supported Node.js LTS release, then reopen the terminal.');
    return 1;
  }
  if (args.unknown.length) {
    console.error(`Unknown or invalid setup options: ${args.unknown.join(', ')}\nRun: node setup/setup.js --help`);
    return 1;
  }
  const saved = readConfig();
  const cacheForCheck = path.resolve(process.env.VIDEO_CACHE || (args.cache ?? saved.cache) || DEFAULT_CACHE);
  const env = environmentCheck(cacheForCheck);
  if (args.check) return env.ok ? 0 : 1;
  if (!env.ok && !args.configure && !args.dryRun) {
    console.error('\nSetup stopped: install the missing programs listed above, reopen the terminal and run node setup/setup.js again.');
    return 1;
  }

  const { cfg, asked } = await preferences(args, saved);
  // A diagnostic run (--skip-sounds/--skip-test) keeps the saved preference but only builds the example when asked to.
  const runExample = cfg.example_after_setup && (asked || args.example === true || args.pass.length === 0);
  const record = { version: 1, ...cfg, saved: new Date().toISOString().slice(0, 10) };
  if (args.dryRun) {
    console.log('\n== Dry run (nothing is saved or installed)');
    console.log(`   would save ${path.basename(CONFIG_FILE)}:\n${JSON.stringify(record, null, 2).replace(/^/gm, '   ')}`);
    console.log('   would run: npm install, Chrome for rendering, Python .venv + requirements'
      + `${args.pass.includes('--skip-sounds') ? '' : ', CC0 sounds'}${args.pass.includes('--skip-test') ? '' : ', voice test'}`
      + `${runExample ? ', example film' : ''}`);
    return 0;
  }
  fs.writeFileSync(CONFIG_FILE, `${JSON.stringify(record, null, 2)}\n`);
  console.log(`   Saved to ${path.basename(CONFIG_FILE)} (local only; run setup again or edit the file to change it):`);
  describe(cfg);
  if (args.configure) return 0;

  prepareEnvironment(cfg);
  console.log(`\nUsing Python ${env.python.version.join('.')} (${env.python.executable})`);
  const setup = spawnSync(env.python.executable, [...FLAGS, path.join(__dirname, 'setup.py'), ...args.pass], {
    cwd: ROOT, env: process.env, stdio: 'inherit', windowsHide: true,
  });
  if (setup.error) console.error(setup.error.message);
  if (setup.status !== 0) return setup.status ?? 1;

  if (runExample) {
    console.log('\n== Example film (node workshop/make_example.js)');
    const example = spawnSync(process.execPath, [path.join(ROOT, 'workshop', 'make_example.js')], {
      cwd: ROOT, env: process.env, stdio: 'inherit', windowsHide: true,
    });
    if (example.error) console.error(example.error.message);
    if (example.status !== 0) {
      console.error('The kit is installed, but the example film failed. See the messages above; '
        + 'rerun with: node workshop/make_example.js');
      return example.status ?? 1;
    }
    console.log('   Open workshop/example_film/example_film.mp4 to check picture and sound.');
  }
  console.log(`\nReady. Open your coding agent in this folder, give it AGENTS.md and ask for a video `
    + `(default format: ${cfg.format}).`);
  return 0;
}

if (require.main === module) {
  main().then((code) => { process.exitCode = code; }, (err) => { console.error(err); process.exitCode = 1; });
}
