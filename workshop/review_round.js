// A review round is one command:
//   node workshop/review_round.js <video-folder> [num,num,...]
// Renders three base frames plus word/timer event frames per shot and checks every sample,
// builds the strip sheets and prints at most 30 lines. Result in <video>/render/round_N/ (or $VIDEO_WORKDIR/<video>/round_N/, see paths.js).
// With numbers, only these shots (quick re-check after a fix).
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const { renderDir, PY } = require('./paths.js');
const folder = path.resolve(process.argv[2] || ''), only = process.argv[3] || '';
if (!fs.existsSync(path.join(folder, 'film.html'))) { console.error('Usage: node workshop/review_round.js <video-folder> [num,num]'); process.exit(1); }
const render = renderDir(folder);
const n = Math.max(0, ...fs.readdirSync(render).map(f => +(f.match(/^round_(\d+)$/)?.[1] ?? 0))) + (only ? 0 : 1);
// partial rounds are numbered on (round_N_part, _part2, _part3 ...), a second one no longer overwrites the first
let part = '_part'; for (let k = 2; fs.existsSync(path.join(render, `round_${Math.max(1, n)}${part}`)); k++) part = `_part${k}`;
const off = path.join(render, `round_${Math.max(1, n)}${only ? part : ''}`);
const t0 = Date.now();
const r = spawnSync('node', [path.join(__dirname, 'render.js'), path.join(folder, 'film.html'), 'strip', off, only].filter(Boolean), { encoding: 'utf8', maxBuffer: 1e8 });
const log = (r.stdout || '') + (r.stderr || '');
const error = log.split('\n').filter(z => /ABORT|\[error\]|\[404\]|WARNING|Error/.test(z) && !/favicon/.test(z));
if (r.status !== 0 || !fs.existsSync(path.join(off, 'strip.json'))) { console.log('RENDER FAILED'); console.log(error.slice(0, 20).join('\n') || log.slice(-2000)); process.exit(1); }
const tf = spawnSync(PY, ['-I', '-X', 'utf8', path.join(__dirname, 'contact_sheet.py'), '--strip', off], { encoding: 'utf8' });
if (tf.status !== 0) { console.error(tf.stderr || tf.stdout || tf.error?.message); process.exit(1); }
const info = JSON.parse(fs.readFileSync(path.join(off, 'strip.json'), 'utf8'));
const pixels = spawnSync(PY, ['-I', '-X', 'utf8', '-B', path.join(__dirname, 'review_pixels.py'), off], { encoding: 'utf8' });
if (pixels.status !== 0) { console.error(pixels.stderr || pixels.error?.message); process.exit(1); }
const geo = info.filter(e => e.flicker || e.intersect);
const totalFrames = info.reduce((a, e) => a + (e.samples?.length || 3), 0);
const lines = [];
lines.push(`ROUND ${path.relative(process.cwd(), off)} · ${info.length} shots (${totalFrames} frames) · ${((Date.now() - t0) / 1000).toFixed(0)} s`);
for (const z of error.slice(0, 5)) lines.push('  ' + z.slice(0, 160));
lines.push(`GEOMETRY ${geo.length ? geo.map(e => `${e.num}: ${e.flicker} flicker, ${e.intersect} intersect`).join(' · ') : '0/0'}`);
lines.push(...(pixels.stdout || '').trim().split('\n').slice(0, 5));
const flag = info.filter(e => e.messages?.length);
for (const e of flag.slice(0, 14)) lines.push(`  ${String(e.num).padStart(2)} ${e.name}: ${e.messages.join('; ').slice(0, 140)}`);
if (flag.length > 14) lines.push(`  … ${flag.length - 14} more messages in strip.json`);
const ignoredShots = info.map(e => ({ num: e.num, areas: [...new Set((e.samples || []).flatMap(s => s.frame?.ignoredFrameAreas || []))] })).filter(x => x.areas.length);
if (ignoredShots.length) lines.push(`IGNORED framearea: ${ignoredShots.map(x => `${x.num} [${x.areas.join(', ')}]`).join(' · ').slice(0, 140)}`);
const short = info.filter(e => e.t1 - e.t0 < 0.6), long = info.filter(e => e.t1 - e.t0 > 3.2);
if (short.length || long.length) lines.push(`CUT short (<0.6 s): ${short.map(e => e.num).join(',') || '-'} · long (>3.2 s): ${long.map(e => e.num).join(',') || '-'}`);
for (const z of (tf.stdout || '').trim().split('\n')) if (z) lines.push(z.replace(/^SHEET (\d+) shots ->/, 'SHEET $1 strip rows ->').replace(process.cwd() + path.sep, ''));
lines.push('NOW: do NOT open sheets in the builder or coordinator — hand them straight to a fresh read-only image-reviewer per workshop/CRITIQUE.md.');
console.log(lines.slice(0, 30).join('\n'));
process.exitCode = geo.length ? 2 : 0;
