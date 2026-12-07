// Finish in one command:
//   node workshop/finish.js <video-folder>
// 1. whole film without audio (render.js film) plus the sound list from the scenes
// 2. audio: node workshop/run_python.js workshop/mix.py <video> (or your own <video>/audio/mix.py; reads render/frame_sounds.json and audio/words.json, writes render/audio.wav)
// 3. picture and audio together -> <video>/<name>.mp4
// 4. check_video.py against the check style from <video>/video.json ({ "name": "...", "style": "boxfigure", "check": "boxfigure_short" })
// Intermediate files in <video>/render/ (or $VIDEO_WORKDIR, see paths.js).
// 0. voice against word times (workshop/voice_check.py), stops before rendering if it finds something.
//    Listened to the finding and it is harmless (false alarm)? Skip with --voice-ok and note it in the run log.
// Output at most 30 lines. Single steps: --only=voice|film|mix|mux|check
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path'), os = require('os');
const { renderDir, PY } = require('./paths.js');
const folder = path.resolve(process.argv[2] || '');
const only = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7);
const cfg = JSON.parse(fs.readFileSync(path.join(folder, 'video.json'), 'utf8'));
const R = renderDir(folder);   // intermediate files; the finished video goes into the video folder
const frame = path.join(R, 'frame.mp4'), sfx = path.join(R, 'audio.wav'), target = path.join(folder, `${cfg.name}.mp4`);
const lines = [];
const run = (title, cmd, args, filter) => {
  const t0 = Date.now();
  const r = spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 1e8, cwd: path.join(__dirname, '..') });
  const log = ((r.stdout || '') + (r.stderr || '')).split('\n').filter(z => z.trim());
  lines.push(`${title} ${r.status === 0 ? 'ok' : 'ERROR ' + r.status} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  for (const z of log.filter(filter || (() => false)).slice(0, 8)) lines.push('  ' + z.slice(0, 150));
  if (r.error) lines.push('  ' + r.error.message);
  if (r.status !== 0) { for (const z of log.slice(-8)) lines.push('  ' + z.slice(0, 150)); console.log(lines.join('\n')); process.exit(1); }
};
try { os.setPriority(process.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) {}
// 0. voice against the word times (otherwise a doubled word once made it into the finished film). Stops before rendering.
if ((!only && !process.argv.includes('--voice-ok')) || only === 'voice') run('VOICE', PY, ['-I', '-X', 'utf8', path.join(__dirname, 'voice_check.py'), folder], z => /VOICE|WITHOUT WORD|PAUSE|ABORT/.test(z));
if (!only || only === 'film') run('FILM', 'node', [path.join(__dirname, 'render.js'), path.join(folder, 'film.html'), 'film', frame, '30'], z => /RENDER|SOUND_EVENTS|error|WARNING/.test(z));
const ownMix = path.join(folder, 'audio', 'mix.py');   // otherwise the default mix of the workshop
const mixArgs = fs.existsSync(ownMix) ? [ownMix, folder] : [path.join(__dirname, 'mix.py'), folder];
if (!only || only === 'mix') run('MIX', PY, ['-I', '-X', 'utf8', ...mixArgs],z => /LUFS|TOO LOUD|Sounds|Limit|ok|ERROR/.test(z));
if (!only || only === 'mux') run('MUX', 'ffmpeg', ['-y', '-v', 'error', '-i', frame, '-i', sfx, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-map_metadata', '-1', '-fflags', '+bitexact', '-flags:a', '+bitexact', '-metadata:s', 'handler_name=', target]);   // no metadata from the intermediate files
if (!only || only === 'check') run('CHECK', PY, ['-I', '-X', 'utf8', path.join(__dirname, 'check_video.py'), target, cfg.check, `--audio=${sfx}`], z => /HARD|ERROR|WARN|ok|passed/i.test(z));
lines.push(`FILE ${path.relative(process.cwd(), target)}`);
console.log(lines.slice(0, 30).join('\n'));
