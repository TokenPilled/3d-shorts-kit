// Builds the example film end to end: voice (Kokoro) -> film -> sound mix -> MP4 -> checks.
//   node workshop/make_example.js            result: workshop/example_film/example_film.mp4
// Same steps as for every video: node workshop/run_python.js workshop/voice.py <video>, then node workshop/finish.js <video>.
const { spawnSync } = require('child_process'), path = require('path');
const { PY } = require('./paths.js');
const video = path.join(__dirname, 'example_film');
const step = (title, cmd, args) => {
  console.log(`\n== ${title}`);
  const t0 = Date.now();
  const r = spawnSync(cmd, args, { stdio: 'inherit', cwd: path.join(__dirname, '..') });
  if (r.error) { console.error(r.error.message); process.exit(1); }
  console.log(`   (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  return r.status;
};
if (step('Voice (Kokoro)', PY, ['-I', '-X', 'utf8', '-u', '-B', path.join(__dirname, 'voice.py'), video])) process.exit(1);
const s = step('Film, sound, MP4, checks', process.execPath, [path.join(__dirname, 'finish.js'), video]);
console.log(s ? '\nFinished with problems (see above).' : `\nDone: ${path.join(video, 'example_film.mp4')}`);
process.exit(s);
