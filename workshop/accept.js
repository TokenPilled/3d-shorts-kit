// Acceptance strip of an object in one command (core, workshop/ACCEPTANCE.md):
//   node workshop/accept.js --config <file.json>
//   Config: {object, reference, style, options, camera: "scene"}
//   node workshop/accept.js <object.js> <reference-image> [style] is also supported.
//   'scene' as 5th argument: the scene's own camera suggestion instead of the "close" template (name gets _scene).
// Paths relative to the kit folder. Result: <folder of the object>/acceptance/<name>/_acceptance.png
// (start, middle, end of the object large, the reference crop on the right). Do not open in builder — hand straight to a fresh image-reviewer per ACCEPTANCE.md.
const { spawnSync } = require('child_process'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..');
const args = process.argv.slice(2);
let obj, reference, style = 'boxfigure', opt = '', cam = '';
if (args[0] === '--config') {
  if (!args[1]) { console.error('Missing acceptance configuration JSON file.'); process.exit(1); }
  const cfg = JSON.parse(fs.readFileSync(path.resolve(args[1]), 'utf8'));
  ({ object: obj, reference, style = 'boxfigure', camera: cam = '' } = cfg);
  opt = cfg.options ? JSON.stringify(cfg.options) : '';
} else [obj, reference, style = 'boxfigure', opt = '', cam = ''] = args;
if (!obj || !reference) { console.error('Usage: node workshop/accept.js --config <file.json>'); process.exit(1); }
if (!fs.existsSync(path.resolve(ROOT, reference))) { console.error('Reference image missing: ' + reference); process.exit(1); }
cam = String(cam || '').trim().toLowerCase();
const rel = '/' + path.relative(ROOT, path.resolve(ROOT, obj)).split(path.sep).join('/');
const name = path.basename(obj, '.js') + (opt ? '_' + Object.values(JSON.parse(opt)).map(v => v && typeof v === 'object' ? JSON.stringify(v) : v).join('_').replace(/[^\w-]/g, '').slice(0, 40) : '') + (cam === 'scene' ? '_scene' : '');
const outDir = path.join(path.dirname(path.resolve(ROOT, obj)), 'acceptance', name);
const Q = `?obj=${encodeURIComponent(rel)}&style=${style}${opt ? '&opt=' + encodeURIComponent(opt) : ''}${cam === 'scene' ? '&camera=scene' : ''}`;
const r = spawnSync('node', [path.join(__dirname, 'render.js'), path.join(__dirname, 'accept.html'), 'strip', outDir], { encoding: 'utf8', env: { ...process.env, Q } });
const log = ((r.stdout || '') + (r.stderr || '')).split('\n').filter(z => /error|ABORT|404|STRIP|GEOMETRY/.test(z) && !/favicon|Failed to load resource/.test(z));
if (r.status !== 0) { console.log('ERROR\n' + log.join('\n')); process.exit(1); }
for (const b of 'abc') fs.copyFileSync(path.join(outDir, `s_01_${b}.png`), path.join(outDir, `${b}.png`));
const t = spawnSync(require('./paths.js').PY, ['-I', '-X', 'utf8', path.join(__dirname, 'contact_sheet.py'), '--acceptance', outDir, path.resolve(ROOT, reference)], { encoding: 'utf8' });
if (t.status !== 0) { console.error(t.stderr || t.stdout || t.error?.message); process.exit(1); }
const info = JSON.parse(fs.readFileSync(path.join(outDir, 'strip.json'), 'utf8'))[0];
const extraLog = log.filter(z => !/STRIP/.test(z));
if (extraLog.length) console.log(extraLog.join('\n'));
console.log(`GEOMETRY ${info.flicker ?? '-'}/${info.intersect ?? '-'} (camera=${cam === 'scene' ? 'scene' : 'close'})`);
for (const s of info.samples || []) {
  const f = s.frame || {};
  const label = s.file.replace(/^s_\d+_/, '').replace(/\.png$/, '');
  const w = f.width != null ? `${Math.round(f.width * 100)}%` : '-';
  const sh = f.share != null ? `${Math.round(f.share * 100)}%` : '-';
  const errs = (f.error || []).length ? ` ERROR: ${f.error.join('; ')}` : '';
  const hints = (f.hints || []).length ? ` HINT: ${f.hints.join('; ')}` : '';
  const ign = (f.ignoredFrameAreas || []).length ? ` IGNORED: ${f.ignoredFrameAreas.join(', ')}` : '';
  console.log(`  SAMPLE ${label} @${s.t.toFixed(2)}s width=${w} share=${sh} geo=${s.flicker ?? 0}/${s.intersect ?? 0}${errs}${hints}${ign}`);
}
console.log((t.stdout || t.stderr).trim().replace(ROOT + path.sep, ''));
