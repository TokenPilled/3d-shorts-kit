// Build a clean, shareable copy of the kit (folder and optional ZIP) with a hygiene check first.
// Nothing in the working folder is changed or deleted: local files are only left out of the export.
// Usage: node setup/pack_release.js --help
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const SELF = 'setup/pack_release.js';
const PRIVATE_TERMS = path.join(__dirname, 'private_terms.local.json');

const HELP = `Usage: node setup/pack_release.js [options]

Copies the shareable kit files to <out>/<name>-<version>/ (and optionally a ZIP beside it).
Local and private files are left out automatically; the working folder is never modified.
Before anything is written, a hygiene check scans every release file and stops on findings.

Options:
  --out <folder>   output folder (default: a "release" folder next to the kit folder, on the same drive)
  --zip            also write <name>-<version>.zip
  --check          only run the hygiene check on the files that would be released (writes nothing)
  --dry-run        list the release files and run the hygiene check (writes nothing)
  --force          replace an existing release folder/ZIP of the same version
  --deny <word>    extra private term to block (repeatable; case-insensitive)
  --help           show this text

Left out: videos/* (your own video projects), .venv/, node_modules/, .cache/, sounds/, downloaded assets,
renders and review output, logs, audio and video files, kit.config.json, *.local.json, symlinks.
Hygiene check: German text, local absolute paths (drive letters, user home folders) and private terms.
Private terms are read from setup/private_terms.local.json (never packaged), for example:
  { "terms": ["MyName", "my-channel"], "words": ["Nick"], "allow": ["Nick of time"] }
"terms" match anywhere and ignore case; "words" match whole words with exact case; "allow" lists
phrases that are ignored by the private-term check (for ordinary words that equal a private name).`;

// ---------------------------------------------------------------- what goes into the release
const SKIP_DIRS = new Set(['node_modules', '.venv', 'venv', '.cache', '__pycache__', '.git', '.pytest_cache',
  'render', 'acceptance', 'measurement', 'review_output']);
const SKIP_PATHS = ['sounds/', 'voice_samples/', 'workshop/assets/packs/', 'workshop/assets/stock/',
  'workshop/assets/quarantine/', 'workshop/assets/sheets/', 'workshop/assets/stock_index.json',
  'workshop/example_film/audio/words.json', 'workshop/example_film/audio/raw/', 'kit.config.json'];
const SKIP_FILES = [/\.(log|pyc|pyo|mp4|mov|mkv|webm|wav|mp3|ogg|flac|m4a|aac)$/i, /_check\.md$/i,
  /(^|\/)(audio_check|render_report)\.json$/i, /\.local\.json$/i, /(^|\/)\.env(\.|$)/i,
  /(^|\/)(\.DS_Store|Thumbs\.db|desktop\.ini)$/i];
const KEEP_IN_VIDEOS = new Set(['videos/.gitkeep']);   // the empty projects folder ships, its contents do not

function excluded(rel, isDir) {
  const parts = rel.split('/');
  if (parts.some((p) => SKIP_DIRS.has(p))) return true;
  const probe = isDir ? `${rel}/` : rel;
  if (SKIP_PATHS.some((p) => probe === p || probe.startsWith(p.endsWith('/') ? p : `${p}/`))) return true;
  if (parts[0] === 'videos' && parts.length > 1 && !KEEP_IN_VIDEOS.has(rel)) return true;
  return !isDir && SKIP_FILES.some((re) => re.test(rel));
}

function collect() {
  const files = [], skippedLinks = [];
  (function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const abs = path.join(dir, entry.name);
      const rel = path.relative(ROOT, abs).split(path.sep).join('/');
      const st = fs.lstatSync(abs);
      if (st.isSymbolicLink()) { if (!excluded(rel, true)) skippedLinks.push(rel); continue; }   // links and junctions never ship
      if (excluded(rel, st.isDirectory())) continue;
      if (st.isDirectory()) walk(abs);
      else if (st.isFile()) files.push({ rel, abs, size: st.size, mtime: st.mtime });
    }
  })(ROOT);
  files.sort((a, b) => a.rel.localeCompare(b.rel));
  return { files, skippedLinks };
}

// ---------------------------------------------------------------- hygiene check
// German: umlauts/sharp s and frequent German function words (whole words, lower case).
const GERMAN = [
  { name: 'German character', re: /[äöüÄÖÜß]/ },
  { name: 'German word', re: /\b(und|nicht|oder|wird|werden|eine|einen|auch|noch|bitte|sind|wenn|dann|aber|sehr|jetzt|schon|kein|keine|ich|wir|ist|mit|auf|der|das|zum|zur|haben|wurde)\b/ },
];
// Local absolute paths: drive-letter paths with a named folder, bare drive roots, user home folders.
const PATHS = [
  { name: 'local path', re: /(?<![\w])[A-Za-z]:[\\/]{1,2}[\w .-]{2,}[\\/]/, allow: /[A-Za-z]:[\\/]{1,2}Program Files/i },
  { name: 'local path', re: /(?<![\w])[A-Za-z]:\\(?=$|[\s'"`),;])/ },
  { name: 'local path', re: /[\\/](Users|home)[\\/][A-Za-z][\w.-]*[\\/]/, allow: /[\\/]Users[\\/]Shared[\\/]/ },
];

function loadPrivateTerms(extra) {
  let data = {};
  if (fs.existsSync(PRIVATE_TERMS)) {
    try { data = JSON.parse(fs.readFileSync(PRIVATE_TERMS, 'utf8')); } catch (e) {
      throw new Error(`${path.relative(ROOT, PRIVATE_TERMS)} is not valid JSON: ${e.message}`);
    }
  }
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rules = [];
  for (const t of [...(data.terms || []), ...extra]) if (t) rules.push({ name: 'private term', re: new RegExp(esc(t), 'i') });
  for (const w of data.words || []) if (w) rules.push({ name: 'private term', re: new RegExp(`(?<![\\w])${esc(w)}(?![\\w])`) });
  return { rules, allow: (data.allow || []).filter(Boolean), found: fs.existsSync(PRIVATE_TERMS) };
}

function isBinary(buf) {
  return buf.subarray(0, 8192).includes(0);
}

function hygiene(files, privateTerms) {
  const findings = [];
  const scan = (rel, lineNo, text, rules, allowPhrases = []) => {
    let t = text;
    for (const phrase of allowPhrases) t = t.split(phrase).join(' ');
    for (const rule of rules) {
      const m = rule.re.exec(t);
      if (m && !(rule.allow && rule.allow.test(t.slice(Math.max(0, m.index - 2), m.index + 40)))) {
        findings.push(`${rel}${lineNo ? `:${lineNo}` : ''}  ${rule.name}: "${t.slice(Math.max(0, m.index - 20), m.index + 40).trim()}"`);
      }
    }
  };
  const all = [...GERMAN, ...PATHS];
  for (const f of files) {
    scan(f.rel, 0, f.rel, all);
    scan(f.rel, 0, f.rel, privateTerms.rules, privateTerms.allow);
    const buf = fs.readFileSync(f.abs);
    if (isBinary(buf)) continue;
    // The German word list above would match itself; this one file is exempt from the German rule only.
    const rules = f.rel === SELF ? PATHS : all;
    buf.toString('utf8').split(/\r?\n/).forEach((line, i) => {
      scan(f.rel, i + 1, line, rules);
      scan(f.rel, i + 1, line, privateTerms.rules, privateTerms.allow);
    });
  }
  return findings;
}

// ---------------------------------------------------------------- ZIP writer (stdlib only, deflate)
const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function dosTime(d) {
  const year = Math.max(1980, d.getFullYear());
  return { time: (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1),
    date: ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate() };
}
function writeZip(zipPath, prefix, files) {
  const chunks = [], central = [];
  let offset = 0;
  for (const f of files) {
    const data = fs.readFileSync(f.abs);
    const packed = zlib.deflateRawSync(data, { level: 9 });
    const useDeflate = packed.length < data.length;
    const body = useDeflate ? packed : data;
    const name = Buffer.from(`${prefix}/${f.rel}`, 'utf8');
    const { time, date } = dosTime(f.mtime);
    const crc = crc32(data);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(useDeflate ? 8 : 0, 8); local.writeUInt16LE(time, 10); local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22);
    local.writeUInt16LE(name.length, 26); local.writeUInt16LE(0, 28);
    const head = Buffer.alloc(46);
    head.writeUInt32LE(0x02014b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(20, 6); head.writeUInt16LE(0x0800, 8);
    head.writeUInt16LE(useDeflate ? 8 : 0, 10); head.writeUInt16LE(time, 12); head.writeUInt16LE(date, 14);
    head.writeUInt32LE(crc, 16); head.writeUInt32LE(body.length, 20); head.writeUInt32LE(data.length, 24);
    head.writeUInt16LE(name.length, 28); head.writeUInt32LE(offset, 42);
    chunks.push(local, name, body);
    central.push(head, name);
    offset += local.length + name.length + body.length;
    if (offset > 0xffffffff) throw new Error('Release is larger than 4 GB; ZIP64 is not supported. Check what is included.');
  }
  const centralBuf = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(centralBuf.length, 12); end.writeUInt32LE(offset, 16);
  fs.writeFileSync(zipPath, Buffer.concat([...chunks, centralBuf, end]));
}

// ---------------------------------------------------------------- main
function parseArgs(argv) {
  const a = { deny: [], unknown: [] };
  for (let i = 0; i < argv.length; i++) {
    let [key, value] = argv[i].split(/=(.*)/s, 2);
    const take = () => { if (value === undefined) value = argv[++i]; if (!value) a.unknown.push(`${key} (needs a value)`); return value; };
    switch (key) {
      case '--help': case '-h': a.help = true; break;
      case '--out': a.out = take(); break;
      case '--zip': a.zip = true; break;
      case '--check': a.check = true; break;
      case '--dry-run': a.dryRun = true; break;
      case '--force': a.force = true; break;
      case '--deny': a.deny.push(take()); break;
      default: a.unknown.push(argv[i]);
    }
  }
  return a;
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) { console.log(HELP); return 0; }
  if (args.unknown.length) { console.error(`Unknown or invalid options: ${args.unknown.join(', ')}\nRun: node setup/pack_release.js --help`); return 1; }
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  const name = `${pkg.name}-${pkg.version}`;
  const out = path.resolve(args.out || path.join(path.dirname(ROOT), 'release'));
  const inside = path.relative(ROOT, out);
  if (!inside || (!inside.startsWith('..') && !path.isAbsolute(inside))) {
    console.error(`The output folder must be outside the kit folder: ${out}`);
    return 1;
  }

  const { files, skippedLinks } = collect();
  const total = files.reduce((n, f) => n + f.size, 0);
  console.log(`Release ${name}: ${files.length} files, ${(total / 1024 / 1024).toFixed(1)} MB`);
  if (skippedLinks.length) console.log(`   symlinks/junctions left out: ${skippedLinks.join(', ')}`);
  if (args.dryRun) for (const f of files) console.log(`   ${f.rel}`);

  let privateTerms;
  try { privateTerms = loadPrivateTerms(args.deny); } catch (e) { console.error(e.message); return 1; }
  if (!privateTerms.found && !args.deny.length) {
    console.log('   note: no setup/private_terms.local.json found; only German text and local paths are checked');
  }
  const findings = hygiene(files, privateTerms);
  if (findings.length) {
    console.error(`\nHygiene check FAILED (${findings.length} finding${findings.length > 1 ? 's' : ''}); nothing was written:`);
    for (const f of findings.slice(0, 60)) console.error(`   ${f}`);
    if (findings.length > 60) console.error(`   ... and ${findings.length - 60} more`);
    return 1;
  }
  console.log(`Hygiene check passed (German text, local paths, ${privateTerms.rules.length} private terms).`);
  if (args.check || args.dryRun) {
    console.log(`${args.dryRun ? 'Dry run' : 'Check'} only: nothing written. Target would be ${path.join(out, name)}`);
    return 0;
  }

  const dest = path.join(out, name);
  const zipPath = path.join(out, `${name}.zip`);
  for (const target of [dest, ...(args.zip ? [zipPath] : [])]) {
    if (fs.existsSync(target)) {
      if (!args.force) { console.error(`Already exists: ${target}\nUse --force to replace it, or raise the version in package.json.`); return 1; }
      fs.rmSync(target, { recursive: true, force: true });   // only our own previous release output
    }
  }
  for (const f of files) {
    const target = path.join(dest, ...f.rel.split('/'));
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(f.abs, target);
  }
  console.log(`Folder: ${dest}`);
  if (args.zip) {
    writeZip(zipPath, name, files);
    console.log(`ZIP:    ${zipPath} (${(fs.statSync(zipPath).size / 1024 / 1024).toFixed(1)} MB)`);
  }
  console.log('Next: extract or copy the release to a new folder and run node setup/setup.js there to test it.');
  return 0;
}

module.exports = { collect, hygiene, writeZip, excluded };
if (require.main === module) process.exitCode = main();
