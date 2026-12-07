// Word times from words.json, addressed by the WORD instead of the position:
// script changes used to shift the word indices (cut(10, 1) pointed at the wrong word after a rewrite)
// without anyone noticing. Now: cut(10, 'eight') or cut(8, ['million', 2]) for the second occurrence.
// If the word is missing in the sentence, the page stops with a clear message (automatic check). Numbers still work.
//   const { w, we, cut, idx } = wordtime(WT);
const norm = s => s.toLowerCase().replace(/[^a-z0-9'-]/g, '');
export function wordtime(WT) {
  const idx = (s, x) => {
    if (typeof x === 'number') return x;
    const [word, n] = Array.isArray(x) ? x : [x, 1];
    const ws = WT[s - 1]?.words; if (!ws) throw new Error(`Sentence ${s} does not exist`);
    let k = 0;
    for (let i = 0; i < ws.length; i++) if (norm(ws[i].w) === norm(word) && ++k === n) return i;
    throw new Error(`Word "${word}" (${n}.) is missing in sentence ${s}: ${ws.map(q => q.w).join(' ')}`);
  };
  const w = (s, x) => WT[s - 1].words[idx(s, x)].s;
  const we = (s, x) => WT[s - 1].words[idx(s, x)].e;
  const cut = (s, x) => +(w(s, x) - 0.1).toFixed(3);
  return { w, we, cut, idx };
}

// Stressed words from the narration (*asterisks*), for the yellow subtitles (reference: ≈30 % of the overlays yellow).
//   const yellow = await stress('/videos/my_video/audio/narration.txt');  BS.subtitle(SUB_W, { style: 'pixel', yellow })
export async function stress(url) {
  const txt = await fetch(url).then(r => r.text()), out = new Set();
  for (const z of txt.split('\n')) { if (z.startsWith('#')) continue; for (const m of z.matchAll(/\*([^*]+)\*/g)) m[1].split(/\s+/).forEach(w => out.add(norm(w))); }
  for (const f of ['a', 'the', 'of', 'by', 'and', 'in', 'to']) out.delete(f);
  return out;
}
