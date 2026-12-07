// Frame-by-frame renderer: a three.js page in a headless browser (Chrome/Edge/Chromium, see paths.js), GPU, PNG or straight into ffmpeg.
// The frame size comes from the page (window.frameW/frameH, e.g. 1080x1920 for Shorts). Frames are read straight from the WebGL canvas
// (canvas.toDataURL), not via screenshot: about 0.05 instead of 1.5 s per frame.
//   node render.js <page.html> times <folder> 1.5,8,20        PNG at points in time (s)
//   node render.js <page.html> geometry <folder> [auto|auto+events|t1,t2] [--shots 01-08|16,37]
//   node render.js <page.html> frames <folder> [from] [to]    PNG per frame
//   node render.js <page.html> film <file.mp4> [fps]          all frames as a video (without audio)
//   node render.js <page.html> strip <folder> [num,num]       three frames per shot plus checks (normally via review_round.js)
// The page provides window.ready, window.count and window.renderAt(i).
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');
const { ROOT, NM, browser: findBrowser, gpuArgs } = require('./paths.js');   // ROOT = kit folder, served as web root
let puppeteer;
try { puppeteer = require('puppeteer'); } catch (e) { console.error('puppeteer is not installed. Run "npm install" in the kit folder.'); process.exit(1); }
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.bin': 'application/octet-stream' };
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url.split('?')[0]);
  const p = url.startsWith('/nm/') ? path.join(NM, url.slice(4)) : path.join(ROOT, url);
  if (!(p === ROOT || p.startsWith(ROOT + path.sep)) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(p).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-store' });
  fs.createReadStream(p).pipe(res);
});
function parseShotSpec(spec) {
  if (!spec) return null;
  const set = new Set();
  for (const part of String(spec).split(',')) {
    const s = part.trim();
    if (!s) continue;
    const m = s.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) {
      const a = Number(m[1]), b = Number(m[2]);
      for (let k = Math.min(a, b); k <= Math.max(a, b); k++) set.add(k);
    } else if (/^\d+$/.test(s)) {
      set.add(Number(s));
    }
  }
  return set.size ? set : null;
}

(async () => {
  const rawArgs = process.argv.slice(2);
  let shotsSpec = '';
  const posArgs = [];
  for (let i = 0; i < rawArgs.length; i++) {
    if (rawArgs[i] === '--shots' && rawArgs[i + 1]) { shotsSpec = rawArgs[++i]; }
    else if (rawArgs[i].startsWith('--shots=')) { shotsSpec = rawArgs[i].slice(8); }
    else posArgs.push(rawArgs[i]);
  }
  const [pageFile, mode, a3, a4, a5] = posArgs;
  // Check before loading: code that ended up in a line comment, e.g. "// note foo.add(X);".
  // Twice an object silently vanished from the film that way (a title, a "+8%" sign).
  { const dir = path.dirname(path.resolve(pageFile)); const files = [path.resolve(pageFile), ...fs.readdirSync(dir).filter(f => f.endsWith('.js')).map(f => path.join(dir, f))];
    for (const f of files) fs.readFileSync(f, 'utf8').split('\n').forEach((z, i) => {
      const k = z.indexOf('// '); if (k < 0) return;
      if (/\b\w+(\.\w+)*\.(add|set|push|copy)\([^)]*\);/.test(z.slice(k))) console.log(`WARNING code in a comment? ${path.basename(f)}:${i + 1}: ${z.slice(k, k + 120)}`);
    }); }
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await puppeteer.launch({ executablePath: findBrowser(), headless: true, protocolTimeout: 600000,
    args: [...gpuArgs(), '--hide-scrollbars', '--force-color-profile=srgb', '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
      ...(process.platform === 'linux' && process.getuid && process.getuid() === 0 ? ['--no-sandbox'] : [])] });
  // renderer, browser and ffmpeg run at low priority so the computer stays usable
  const os = require('os'), quiet = pid => { try { os.setPriority(pid, os.constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) {} };
  quiet(process.pid); if (browser.process()) quiet(browser.process().pid);
  const page = await browser.newPage();
  // frame straight from the WebGL canvas (the engine renders with preserveDrawingBuffer); without a canvas: screenshot
  const grab = async type => {
    const b64 = await page.evaluate(t => { const c = document.querySelector('canvas');
      return c ? c.toDataURL(t === 'png' ? 'image/png' : 'image/jpeg', 0.95).split(',')[1] : null; }, type);
    return b64 ? Buffer.from(b64, 'base64') : page.screenshot(type === 'png' ? { type } : { type, quality: 95 });
  };
  page.on('console', m => console.log('[page]', m.text()));
  page.on('pageerror', e => console.log('[error]', e.message));
  page.on('response', r => { if (r.status() >= 400) console.log('[404]', r.url()); });
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  const rel = path.relative(ROOT, path.resolve(pageFile)).split(path.sep).join('/');
  const tl = Date.now();
  // page errors before loading abort right away (a syntax error once made the renderer wait 5 minutes)
  let loaderror = null, reportError; const errorMessage = new Promise(r => { reportError = r; });
  page.on('pageerror', e => { if (!loaderror) { loaderror = e.message; reportError(); } });
  const query = new URLSearchParams((process.env.Q || '').replace(/^\?/, ''));
  if (mode === 'geometry') {
    query.set('geo', '1');
    if (shotsSpec) query.set('shots', shotsSpec);
  }
  const qs = query.toString() ? `?${query.toString()}` : '';
  await page.goto(`http://127.0.0.1:${server.address().port}/${rel}${qs}`);
  await Promise.race([page.waitForFunction('window.ready === true', { timeout: 300000, polling: 200 }), errorMessage]);
  if (loaderror || !(await page.evaluate(() => window.ready === true))) { console.error('ABORT, page does not load:', loaderror); await browser.close(); server.close(); process.exit(1); }
  const [bw, bh] = await page.evaluate(() => [window.frameW || 1920, window.frameH || 1080]);
  await page.setViewport({ width: bw, height: bh, deviceScaleFactor: 1 });
  const n = await page.evaluate(() => window.count);
  console.log('loaded', ((Date.now() - tl) / 1000).toFixed(1), 's,', n, 'Frames');
  const t0 = Date.now();
  let N = 0;
  if (mode === 'times') {
    const out = path.resolve(a3); fs.mkdirSync(out, { recursive: true });
    const items = a4 === 'auto' ? await page.evaluate(() => window.checktimes) : a4.split(',').map(Number);   // auto: check times of the page
    for (const t of items) {
      await page.evaluate(t => window.renderT(t), t); N++;
      fs.writeFileSync(path.join(out, `t_${t.toFixed(2).padStart(6, '0')}.png`), await grab('png'));
    }
  } else if (mode === 'geometry') {
    // automatic geometry check at the check times (flicker, intersection), report as JSON
    const out = path.resolve(a3); fs.mkdirSync(out, { recursive: true });
    const onlyShots = parseShotSpec(shotsSpec);
    const E = await page.evaluate(() => window.shots || []);
    const reviewEvents = await page.evaluate(() => window.reviewEvents || []);
    const loadErrors = await page.evaluate(() => window.loadErrors || []);
    const checktimes = await page.evaluate(() => window.checktimes || []);
    let items;
    if (!a4 || a4 === 'auto' || a4 === 'auto+events') {
      const includeEvents = a4 === 'auto+events';
      if (E.length && (onlyShots || includeEvents)) {
        const selected = onlyShots ? E.filter(([num]) => onlyShots.has(num)) : E;
        const times = [];
        const addTime = t => {
          if (!Number.isFinite(t)) return;
          if (!times.some(q => Math.abs(q - t) < 0.015)) times.push(+t.toFixed(4));
        };
        for (const [num, , s0, s1] of selected) {
          addTime(+((s0 + s1) / 2).toFixed(2));
          if (includeEvents) {
            for (const et of reviewEvents.find(x => x.num === num)?.times || []) {
              if (et >= s0 && et < s1) addTime(et);
            }
          }
        }
        items = times.sort((a, b) => a - b);
      } else {
        items = checktimes;
      }
    } else {
      items = a4.split(',').map(Number).filter(Number.isFinite);
      if (onlyShots && E.length) {
        const selected = E.filter(([num]) => onlyShots.has(num));
        items = items.filter(t => selected.some(([, , s0, s1]) => t >= s0 && t < s1));
      }
    }
    const report = [];
    const frames = [];
    for (const le of loadErrors) {
      report.push({ num: le.num, scene: le.scene, loadError: le.error, flicker: [], intersect: [] });
      console.log(`  LOAD_ERROR shot ${le.num} (${le.scene}): ${le.error}`);
    }
    for (const t of items) { const r = await page.evaluate(t => window.checkGeometry(t), t); N++; if (r.flicker.length || r.intersect.length) report.push({ t, flicker: r.flicker, intersect: r.intersect }); if (r.frame) frames.push({ t, ...r.frame }); }
    fs.writeFileSync(path.join(out, 'geometry.json'), JSON.stringify(report, null, 1));
    const nf = report.reduce((a, b) => a + (b.flicker?.length || 0), 0), nd = report.reduce((a, b) => a + (b.intersect?.length || 0), 0);
    console.log('GEOMETRY', items.length, 'time points' + (onlyShots ? ` (shots ${shotsSpec})` : '') + ':', nf, 'flicker spots,', nd, 'intersections' + (loadErrors.length ? `, ${loadErrors.length} load error(s)` : ''));
    // frame check: hero in frame, not occluded, big enough; subtitles; light cone
    const withError = frames.filter(b => b.error.length);
    fs.writeFileSync(path.join(out, 'frame.json'), JSON.stringify(frames, null, 1));
    for (const b of withError) console.log(`  FRAME ${b.t.toFixed(2)} s: ${b.error.join('; ')}`);
    const withHint = frames.filter(b => (b.hints || []).length);
    if (withHint.length) console.log(`HINT ${withHint.length} check frames: ` + withHint.map(b => `${b.t.toFixed(1)} s ${b.hints.join('; ')}`).join(' · '));
    const ignored = frames.filter(b => (b.ignoredFrameAreas || []).length);
    if (ignored.length) console.log(`IGNORED framearea (${ignored.length} check frames): ` + ignored.map(b => `${b.t.toFixed(1)} s [${b.ignoredFrameAreas.join(', ')}]`).join(' · '));
    let hard = nf + nd + loadErrors.length;   // geometry and scene load errors are hard: figures, faces, sign angles are report only
    const med = a => { const x = a.filter(v => v != null).sort((p, q) => p - q); return x.length ? x[Math.floor(x.length / 2)] : null; };
    console.log('FRAME', frames.length, 'check frames:', withError.length, 'with errors · hero median', med(frames.map(b => b.share)), '· subtitle median', med(frames.map(b => b.subtitlePx)), 'px');
    const fig = frames.filter(b => b.figure).length / Math.max(1, frames.length);
    console.log(`FIGURES in ${Math.round(fig * 100)} % of the check frames as hero` + ' (report only, the shot list decides according to the style pack)');
    const face = frames.filter(b => b.faceClose), aware = face.filter(b => b.faceAware);
    console.log(`FACES frontal and close: ${face.length} check frames, ${aware.length} of them with frontal: true (report only)`);
    const skewed = frames.filter(b => b.signAngle > 35);
    if (skewed.length) { console.log(`SIGN skewed (over 35°, report only): ` + skewed.map(b => `${b.t.toFixed(1)} s ${b.signAngle}°`).join(', ')); }
    // strongest total angles (automatic camera versus the planned move, at most one intervention)
    const W = frames.filter(b => b.angle).sort((a, b) => b.angle.total - a.angle.total);
    if (W.length) console.log('ANGLE strongest: ' + W.slice(0, 5).map(b => `${b.t.toFixed(1)} s ${b.angle.total}° (${b.angle.interventions.join('+') || 'plan'}${b.signAngle != null ? ', sign ' + b.signAngle + '°' : ''})`).join(' · ')
      + ` · several interventions: ${W.filter(b => b.angle.interventions.length > 1).length}`);
    // room repetition and cut rate from window.shots ([num, set, t0, t1]) on full runs
    if (E.length && !onlyShots) {
      let i = 0; const long = [];
      while (i < E.length) { let j = i; while (j + 1 < E.length && E[j + 1][1] === E[i][1]) j++; const d = E[j][3] - E[i][2]; if (d > 7 || j - i + 1 > 3) long.push(`${E[i][1]} ${E[i][2].toFixed(1)}–${E[j][3].toFixed(1)} s (${j - i + 1} shots)`); i = j + 1; }
      const duration = E.at(-1)[3] - E[0][2], spm = (E.length - 1) / duration * 60, rooms = new Set(E.map(e => e[1])).size;
      console.log(`CUTS ${spm.toFixed(1)} picture changes/min (target 34–38), ${rooms} rooms`);
      for (const l of long) console.log('  ROOM too long in a row (at most 3 shots, 7 s):', l);
    }
    console.log(hard ? `HARD ${hard} required check(s) failed` : 'HARD passed (geometry 0/0)');
    if (hard) process.exitCode = 2;
  } else if (mode === 'strip') {
    // Strip: three frames per shot, shortly after the cut, middle, shortly before the end.
    // Plus the geometry and frame check in the middle, as a report only. Result: s_NN_a/b/c.png and strip.json.
    // Based on window.shots ([num, name, t0, t1]), which every film page provides.
    const out = path.resolve(a3); fs.mkdirSync(out, { recursive: true });
    for (const f of fs.readdirSync(out)) if (/^s_\d+_[abc]\.png$/.test(f)) fs.unlinkSync(path.join(out, f));   // only our own old strips
    const E = await page.evaluate(() => window.shots || []);
    const only = parseShotSpec(a4 || shotsSpec);
    const events = await page.evaluate(() => window.reviewEvents || []);
    const check = await page.evaluate(() => typeof window.checkGeometry === 'function');
    const info = [];
    for (const [num, name, s0, s1] of E) {
      if (only && !only.has(num)) continue;
      const d = s1 - s0, times = [s0 + Math.min(0.15, d * 0.12), s0 + d / 2, s1 - Math.min(0.12, d * 0.1)];
      for (const t of events.find(e => e.num === num)?.times || []) {
        if (t >= s0 && t < s1 && !times.some(q => Math.abs(q - t) < 0.015)) times.push(t);
      }
      const e = { num, name, t0: +s0.toFixed(2), t1: +s1.toFixed(2), times: times.map(t => +t.toFixed(2)) };
      e.samples = []; e.messages = [];
      for (const [k, t] of times.entries()) {
        await page.evaluate(t => window.renderT(t), t); N++;
        const file = `s_${String(num).padStart(2, '0')}_${k < 3 ? 'abc'[k] : 'event' + (k - 2)}.png`;
        fs.writeFileSync(path.join(out, file), await grab('png'));
        const sample = { t: +t.toFixed(4), file };
        if (check) {
          const r = await page.evaluate(t => window.checkGeometry(t), t);
          sample.flicker = r.flicker.length; sample.intersect = r.intersect.length;
          e.flicker = Math.max(e.flicker || 0, sample.flicker); e.intersect = Math.max(e.intersect || 0, sample.intersect);
          if (r.frame) { sample.frame = r.frame; e.hero = r.frame.share;
            e.messages.push(...(r.frame.error || []), ...(r.frame.hints || [])); }
          if (r.flicker.length || r.intersect.length) sample.geometry = { flicker: r.flicker.slice(0, 3), intersect: r.intersect.slice(0, 3) };
        }
        e.samples.push(sample);
      }
      e.messages = [...new Set(e.messages)];
      info.push(e);
    }
    fs.writeFileSync(path.join(out, 'strip.json'), JSON.stringify(info, null, 1));
    console.log(`STRIP ${info.length} shots -> ${out}`);
  } else if (mode === 'frames') {
    const out = path.resolve(a3); fs.mkdirSync(out, { recursive: true });
    const from = Number(a4 || 0), to = Number(a5 || n - 1);
    for (let i = from; i <= to; i++, N++) {
      await page.evaluate(i => window.renderAt(i), i);
      fs.writeFileSync(path.join(out, `f_${String(i).padStart(5, '0')}.png`), await grab('png'));
    }
  } else {
    const fps = Number(a4 || await page.evaluate(() => window.frameFPS || 30));
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
      '-vf', 'scale=in_range=pc:out_range=tv,format=yuv420p', '-color_range', 'tv',   // JPEG frames are full range: store as normal yuv420p/tv
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-r', String(fps), '-movflags', '+faststart', path.resolve(a3)],
      { stdio: ['pipe', 'inherit', 'inherit'] });
    ff.on('error', () => { console.error('ffmpeg not found. Install ffmpeg and make sure it is in PATH.'); process.exit(1); });
    try { require('os').setPriority(ff.pid, require('os').constants.priority.PRIORITY_BELOW_NORMAL); } catch (e) {}
    for (let i = 0; i < n; i++, N++) {
      await page.evaluate(i => window.renderAt(i), i);
      const buf = await grab('jpeg');
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    }
    ff.stdin.end(); const exit = await new Promise(r => ff.on('close', r));
    if (exit !== 0) throw new Error(`ffmpeg encoder failed (${exit})`);
    // sounds hang on words in the scene code (window.sounds: [{ t, name, db }]); the audio step reads them from this file
    const G = await page.evaluate(() => window.sounds || null);
    if (G) { fs.writeFileSync(path.resolve(a3).replace(/\.mp4$/, '') + '_sounds.json', JSON.stringify(G, null, 1)); console.log('SOUND_EVENTS', G.length); }
  }
  const s = (Date.now() - t0) / 1000;
  console.log(`RENDER ${N} frames in ${s.toFixed(1)} s, ${(s / N).toFixed(2)} s per frame`);
  await browser.close(); server.close();
})().catch(e => { console.error(e); process.exit(1); });
