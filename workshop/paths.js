// Path and program helper for every Node tool in this kit. One place decides:
//   ROOT        the kit folder (served as web root by render.js)
//   NM          node_modules of the kit (three.js is served from there as /nm/...)
//   renderDir() where frames, silent film and mixed audio of a video go (default <video>/render, or $VIDEO_WORKDIR/<video>)
//   PY          Python of the kit's virtual environment (.venv), or $VIDEO_PYTHON
//   browser()   Chrome/Edge/Chromium used for rendering ($VIDEO_BROWSER, puppeteer's own Chrome, or an installed one)
//   gpuArgs()   browser flags per operating system ($VIDEO_GPU=off or "gpu": "off" in kit.config.json forces software rendering)
//   CONFIG      local preferences from kit.config.json (written by setup; environment variables take precedence)
const path = require('path'), fs = require('fs');

const ROOT = path.resolve(__dirname, '..');
const NM = path.join(ROOT, 'node_modules');
// Local preferences written by setup (kit.config.json, never packaged). Environment variables always win.
function readConfig() {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'kit.config.json'), 'utf8')) || {}; } catch (_) { return {}; }
}
const CONFIG = readConfig();
const CACHE = path.resolve(ROOT, process.env.VIDEO_CACHE || CONFIG.cache || '.cache');
if (!process.env.VIDEO_CACHE) process.env.VIDEO_CACHE = CACHE;   // child Python tools see the same cache
if (!process.env.VIDEO_GPU && CONFIG.gpu === 'off') process.env.VIDEO_GPU = 'off';
for (const [key, sub] of Object.entries({ TEMP: 'tmp', TMP: 'tmp', TMPDIR: 'tmp', npm_config_cache: 'npm',
  PIP_CACHE_DIR: 'pip', PUPPETEER_CACHE_DIR: 'puppeteer', HF_HOME: 'hf', TORCH_HOME: 'torch',
  XDG_CACHE_HOME: 'xdg', MPLCONFIGDIR: 'matplotlib', NUMBA_CACHE_DIR: 'numba', UV_CACHE_DIR: 'uv' })) {
  // Keep explicit cache and temporary-directory overrides.
  if (!process.env[key]) {
    process.env[key] = path.join(CACHE, sub);
  }
  fs.mkdirSync(process.env[key], { recursive: true });
}

function renderDir(videoDir) {
  const v = path.resolve(videoDir);
  const d = process.env.VIDEO_WORKDIR ? path.join(path.resolve(process.env.VIDEO_WORKDIR), path.basename(v)) : path.join(v, 'render');
  fs.mkdirSync(d, { recursive: true });
  return d;
}

const PY = process.env.VIDEO_PYTHON
  || [path.join(ROOT, '.venv', 'Scripts', 'python.exe'), path.join(ROOT, '.venv', 'bin', 'python')].find(p => fs.existsSync(p))
  || (process.platform === 'win32' ? 'python' : 'python3');

function systemBrowsers() {
  const env = process.env, pf = env.PROGRAMFILES || 'C:/Program Files', pf86 = env['PROGRAMFILES(X86)'] || 'C:/Program Files (x86)';
  if (process.platform === 'win32') return [
    path.join(pf86, 'Microsoft/Edge/Application/msedge.exe'), path.join(pf, 'Microsoft/Edge/Application/msedge.exe'),
    path.join(pf, 'Google/Chrome/Application/chrome.exe'), path.join(pf86, 'Google/Chrome/Application/chrome.exe'),
    env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Google/Chrome/Application/chrome.exe'),
  ].filter(Boolean);
  if (process.platform === 'darwin') return [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ];
  return ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/snap/bin/chromium', '/usr/bin/microsoft-edge', '/usr/bin/microsoft-edge-stable'];
}

function browser() {
  const tried = [];
  if (process.env.VIDEO_BROWSER) {
    if (fs.existsSync(process.env.VIDEO_BROWSER)) return process.env.VIDEO_BROWSER;
    tried.push(process.env.VIDEO_BROWSER);
  }
  try {   // Chrome for Testing that "npm install" downloaded with puppeteer
    const p = require('puppeteer').executablePath();
    if (p && fs.existsSync(p)) return p;
    tried.push(p);
  } catch (e) { tried.push('puppeteer (not installed: run npm install)'); }
  for (const p of systemBrowsers()) { if (fs.existsSync(p)) return p; tried.push(p); }
  throw new Error('No browser for rendering found. Run "npm install" in the kit folder (downloads Chrome), '
    + 'or set VIDEO_BROWSER to the path of Chrome, Edge or Chromium. Tried:\n  ' + tried.join('\n  '));
}

function gpuArgs() {
  if (process.env.VIDEO_GPU === 'off') return ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
  if (process.platform === 'win32') return ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'];
  if (process.platform === 'darwin') return ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'];
  return ['--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'];   // Linux: GPU if available, else software
}

module.exports = { ROOT, NM, CACHE, CONFIG, renderDir, PY, browser, gpuArgs };
