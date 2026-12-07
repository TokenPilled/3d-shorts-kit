// Run a kit Python tool with the virtual environment on every operating system.
// Usage: node workshop/run_python.js workshop/voice.py videos/my_video
const { spawnSync } = require('child_process');
const fs = require('fs');
const { PY, ROOT } = require('./paths.js');
const path = require('path');
const args = process.argv.slice(2);
if (!args.length) {
  console.error('Usage: node workshop/run_python.js <script.py> [arguments]');
  process.exit(1);
}
const hasVenv = [
  path.join(ROOT, '.venv', 'Scripts', 'python.exe'),
  path.join(ROOT, '.venv', 'bin', 'python'),
].some(p => fs.existsSync(p));
if (!process.env.VIDEO_PYTHON && !hasVenv) {
  console.error('Kit Python venv not found. Run: node setup/setup.js (or set VIDEO_PYTHON).');
  process.exit(1);
}
const result = spawnSync(PY, ['-I', '-X', 'utf8', '-B', path.resolve(ROOT, args[0]), ...args.slice(1)],
  { cwd: ROOT, stdio: 'inherit' });
if (result.error) console.error(result.error.message);
process.exit(result.status ?? 1);
