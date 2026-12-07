// Style pack "boxfigure" (box-figure explainer style): values for the engine. Origin and reasons in STYLE.md.
// The core (engine/film.js) loads this file via film({ style: 'boxfigure' }) and does not know the numbers itself.

export const FRAME = {
  W: 1080, H: 1920, fps: 30,
  // post-processing (vignette runs before shadow-floor lift in core.js so edges stay dark blue instead of pitch black)
  look: { saturation: 0.92, shadowColor: '#0e1126', shadowStrength: 0.85, exposure: 1.22, vignette: 0.48, bloomStrength: 0.45, hudAfterBloom: true },
};

// basic light recipe per scene (STYLE.md 2): readable ambient lift, warm key on the hero, cool rim from behind
export const LIGHT = {
  sky: ['#6e7be0', '#161430', 0.65],
  // Physical spotlight intensity; film.js scales intensity with aim distance so wide shots stay bright.
  warm: ['#ffc892', 8.5],
  edge: ['#6898ff', 1.0],
  background: '#0b0e22',
  fog: ['#0d112b', 0.032],
};

// subtitles (STYLE.md 1: crisp punchy pixel captions; stressed words & numbers in yellow via *asterisks* or subtitle.replace)
export const SUBTITLE = {
  style: 'pixel', cellX: 8, cellY: 6, y: 0.64, outline: 4, white: '#ffffff', yellow: '#ffd21a',
  words: 3, char: 20, dodge: false,   // always in the same place (Shorts safe area, lower middle), no jumping
};

// color code
export const COLORS = { loss: '#ff3b3b', win: '#3bff7a', value: '#ffc21a', base: '#3a6cff', ui: '#7fd0ff' };

// figures: rest motion (strength) and degree of facial expression
export const FIGURE = { breathe: 0.012, blink: [2, 4], head: 0.04, face: 'reference' };

// guide values for the shot list (they are planned, not set automatically)
export const GUIDE = { shotS: 1.5, fromTop: 0.4, tilted: 0.25, faceOrHand: 0.33 };
