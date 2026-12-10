/**
 * ============================================================================
 *  Teaser "France" — single source of truth.
 *  Every on-screen text, timing (seconds), colour and look parameter lives here.
 *  The audio engine (scripts/audio/synth.py) reads the same values through
 *  `npm run export-config`, so picture and sound always stay cue-locked.
 *
 *  Edit, save, then re-render (see README.md).
 *  Rules for texts:
 *   - Keep the zero-width non-joiner (U+200C, "نیم‌فاصله") inside words such as
 *     «می‌شوند»; `npm run check` verifies it is still there.
 *   - Latin digits are converted to Persian digits automatically on screen.
 * ============================================================================
 */

// --------------------------------------------------------------------------
// Video format
// --------------------------------------------------------------------------
export const VIDEO = {
  width: 1080,
  height: 1920,
  fps: 30,
  durationInFrames: 1800, // exactly 60.0 s
} as const;

export const sec = (s: number): number => Math.round(s * VIDEO.fps);

// --------------------------------------------------------------------------
// Texts (Persian, copied exactly from the brief)
// --------------------------------------------------------------------------
export const TEXTS = {
  shopName: 'طلافروشی فرانسه',
  /** Small Latin wordmark printed on the business card under the Persian name. Set to '' to remove. */
  cardWordmark: 'FRANCE',
  line1: 'بعضی چیزها... در تاریکی متولد می‌شوند.',
  line2: 'هزاران سال صبر کرد، دور از چشم‌ها...',
  line3: 'تا آتش، حقیقتش را آشکار کند.',
  line4: 'و دستی که می‌داند... زیبایی در سادگی است.',
  line5: 'حالا... وقتش رسیده.',
  line6: 'طلا در تاریکی متولد می‌شود؛ در نور، شناخته.',
  /** Replace [تاریخ افتتاح] with the real date, e.g. 'افتتاح | ۲۵ آذر ۱۴۰۵'. */
  openingLine: 'افتتاح | [تاریخ افتتاح]',
  address: 'نی‌ریز، فلکه اصلی شهر، پاساژ طلای گلد سنتر',
  tagline: 'با تمرکز بر طلای مینیمال',
} as const;

// --------------------------------------------------------------------------
// Colours
// --------------------------------------------------------------------------
export const COLORS = {
  black: '#050505',
  blackWarm: '#0B0907',
  gold: '#C9A24A',
  goldHighlight: '#E8C77A',
  goldDeep: '#7A5A22',
  goldPale: '#F6E3B0',
  amber: '#D9822B',
  /** Base reflectance (sRGB) used for the PBR gold metal. */
  goldMetal: '#F0C878',
  /** Gradient used for every gold text (top -> bottom). */
  textGradient: ['#F6E3B0', '#E8C77A', '#C9A24A', '#9A7633'],
} as const;

// --------------------------------------------------------------------------
// Global look
// --------------------------------------------------------------------------
export const LOOK = {
  /** Letterbox bar height as a fraction of frame height (top and bottom). */
  letterbox: 0.12,
  grainOpacity: 0.11,
  grainSize: 1.6,
  vignette: 0.62,
  /** Anamorphic horizontal flare strength on the brightest highlights (0 = off). */
  flare: 0.22,
  bloom: 0.28,
  /** Instagram Reels safe zone, as fractions of the frame. Text never enters these margins. */
  safe: {top: 0.12, bottom: 0.2, right: 0.12, left: 0.12},
  gold: {roughness: 0.2, metalness: 1.0},
} as const;

// --------------------------------------------------------------------------
// Typography
// --------------------------------------------------------------------------
export const TYPE = {
  family: 'Vazirmatn',
  storySize: 58, // px, story lines
  storyWeight: 300, // Light
  storyY: 0.705, // vertical centre of story lines (fraction of frame height)
  /** Animation of each story line. */
  blurFrom: 14, // px
  spacingFrom: 0.0, // em, word spacing at fade-in start
  spacingTo: 0.22, // em, word spacing at fade-out end (slow expansion)
  titleSize: 108,
  titleWeight: 300,
  endLineSize: 46,
  endSmallSize: 36,
  /** Scene 7: line 5 sits above the shutter, in the dark wall (fraction of frame height). */
  line5Y: 0.262,
} as const;

/** End-title layout (px, vertical centres; everything stays above the bottom 20 %). */
export const TITLE_LAYOUT = {
  nameY: 800,
  /** Max box for a real logo (assets/brand/logo.*) in place of the name. */
  logoMaxW: 600,
  logoMaxH: 300,
  hairlineY: 910,
  hairlineW: 340,
  line6Y: 1030,
  openingY: 1196,
  addressY: 1278,
  taglineY: 1360,
  openingSize: 44,
  addressSize: 38,
  taglineSize: 36,
  particles: 2600,
} as const;

// --------------------------------------------------------------------------
// Timeline: scene frame ranges [from, to) at 30 fps — identical to the brief
// --------------------------------------------------------------------------
export const SCENES = {
  s1: {from: 0, to: 180, name: 'Darkness'},
  s2: {from: 180, to: 390, name: 'The depths'},
  s3: {from: 390, to: 600, name: 'Fire'},
  s4: {from: 600, to: 810, name: "The master's hands"},
  s5: {from: 810, to: 1080, name: 'The drop (brand moment)'},
  s6: {from: 1080, to: 1320, name: 'Crescendo'},
  s7: {from: 1320, to: 1560, name: 'The opening'},
  s8: {from: 1560, to: 1800, name: 'Title'},
} as const;
export type SceneId = keyof typeof SCENES;

/** Story text cues, in seconds. Fully visible ("hold") always >= 2.5 s. */
export type TextCue = {start: number; fadeIn: number; hold: number; fadeOut: number};
export const TEXT_CUES: Record<'line1' | 'line2' | 'line3' | 'line4' | 'line5', TextCue> = {
  line1: {start: 1.6, fadeIn: 1.0, hold: 2.7, fadeOut: 0.55},
  line2: {start: 7.9, fadeIn: 1.0, hold: 3.0, fadeOut: 0.6},
  line3: {start: 15.1, fadeIn: 1.0, hold: 2.85, fadeOut: 0.6},
  line4: {start: 21.0, fadeIn: 1.0, hold: 3.8, fadeOut: 0.7},
  line5: {start: 48.3, fadeIn: 0.8, hold: 2.55, fadeOut: 0.45},
};

/** End-title cues (scene 8), seconds. */
export const TITLE_CUES = {
  convergeStart: 52.0,
  convergeEnd: 54.0,
  nameSolid: 53.6, // crisp name starts to replace the particles
  sweepStart: 54.3,
  sweepEnd: 55.7,
  line6: 54.6,
  opening: 55.3,
  address: 55.9,
  tagline: 56.5,
  lineFadeIn: 0.75,
  /** From here every animation freezes: the last frame is held. */
  holdFrom: 59.0,
} as const;

/**
 * Picture + sound cues in seconds. The sound engine reads these too.
 */
export const CUES = {
  // Scene 1
  beamFadeIn: [0.0, 2.2],
  moteGlint: 3.0,
  heartbeats1: [1.5, 3.5],
  // Scene 2
  dripsDistant: [6.6, 11.9],
  dropDetach: 7.3,
  dropExit: 9.7,
  dropImpact: 9.95,
  veinReveal: 9.4,
  // Scene 3
  crucibleTilt: [13.0, 14.0],
  pourStart: 14.0, // braam
  pourEnd: 19.6,
  // Scene 4 (clock ticks at every whole second, tempo locked to 60 BPM)
  tempoBpm: 60,
  ticks: [20, 21, 22, 23, 24, 25, 26],
  fileStrokes: [20.08, 21.08, 22.08, 23.08, 24.08, 25.08, 26.08],
  fileStrokeLen: 0.5,
  // Scene 5 — brand moment
  slip: 27.0,
  impact: 28.5,
  bounceLand: 29.15,
  settle: 31.0,
  heartbeat5: 31.35,
  rackFocus: [31.6, 32.4],
  sweep: [32.4, 35.2],
  cardReadable: [32.5, 35.5],
  s5FadeOut: [35.62, 36.0],
  // Scene 6 — accelerating cuts (seconds of each shot, sum = 7.0 s)
  s6Shots: [
    {kind: 'chain', dur: 1.5},
    {kind: 'bangle', dur: 1.25},
    {kind: 'ring', dur: 1.05},
    {kind: 'pendant', dur: 0.9},
    {kind: 'eye', dur: 0.75},
    {kind: 'chain2', dur: 0.6},
    {kind: 'ring2', dur: 0.45},
    {kind: 'bangle2', dur: 0.3},
    {kind: 'glint', dur: 0.2},
  ],
  blackout: [43.0, 44.0], // total black + true digital silence
  // Scene 7
  keyTurn: 44.25,
  s7FadeIn: [44.35, 45.3],
  shutter: [45.2, 48.4],
  finalHit: 48.0,
  letterboxRetract: [47.6, 48.8],
  // Scene 8
  lastHeartbeat: 59.0,
} as const;

/**
 * Black overlay keyframes [seconds, opacity] (linear in between): dips between
 * scenes and the hard blackout. 1 = fully black.
 */
export const BLACK_KEYS: [number, number][] = [
  [0.0, 1],
  [0.5, 0],
  [5.55, 0],
  [6.0, 1],
  [6.35, 0],
  [12.62, 0],
  [13.0, 1],
  [13.22, 0],
  [19.55, 0],
  [19.97, 1],
  [20.3, 0],
  [35.62, 0],
  [35.99, 1],
  [36.0, 0],
  [42.999, 0],
  [43.0, 1],
  [44.35, 1],
  [45.3, 0],
  [51.72, 0],
  [52.06, 0.88],
  [52.5, 0],
];

/** Shot kinds used in scene 6 (footage clips assets/footage/jewelry_*.mp4 replace them in order). */
export type S6Kind = (typeof CUES.s6Shots)[number]['kind'];

// --------------------------------------------------------------------------
// Real footage (used automatically when the files exist in assets/footage)
// --------------------------------------------------------------------------
export const FOOTAGE = {
  /** Seconds to skip at the start of each clip. */
  handsStart: 0,
  shutterStart: 0,
  jewelryStart: 0,
  /** Playback speed (0.5 = half speed, slow motion). */
  handsRate: 1,
  shutterRate: 1,
  jewelryRate: 1,
  /** CSS grade applied to every real clip to match the look. */
  grade: 'contrast(1.28) saturate(0.62) sepia(0.32) brightness(0.78)',
  /** Warm gold tint laid over footage (soft-light). */
  tint: 'rgba(201,162,74,0.35)',
} as const;

// --------------------------------------------------------------------------
// Audio
// --------------------------------------------------------------------------
export const AUDIO = {
  sampleRate: 48000,
  targetLufs: -14,
  truePeakCeiling: -1.5, // dBTP before AAC (final file is verified <= -1.0)
  /** Mix balance in dB, per stem. */
  stems: {music: 0, hits: -1, sfx: -2, heartbeat: -1},
} as const;
