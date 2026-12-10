import {VIDEO} from '../config';

export const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const invLerp = (a: number, b: number, x: number) => clamp((x - a) / (b - a));
export const smoothstep = (a: number, b: number, x: number) => {
  const t = invLerp(a, b, x);
  return t * t * (3 - 2 * t);
};
export const smootherstep = (a: number, b: number, x: number) => {
  const t = invLerp(a, b, x);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeInOutSine = (t: number) => -(Math.cos(Math.PI * clamp(t)) - 1) / 2;
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - clamp(t), 3);
export const easeInCubic = (t: number) => clamp(t) ** 3;
export const easeOutQuart = (t: number) => 1 - Math.pow(1 - clamp(t), 4);
export const easeInOutQuint = (t: number) => {
  t = clamp(t);
  return t < 0.5 ? 16 * t ** 5 : 1 - Math.pow(-2 * t + 2, 5) / 2;
};

/** Seconds from an absolute frame. */
export const toSec = (frame: number) => frame / VIDEO.fps;

/** 0..1..0 envelope: fade in over [start, start+fadeIn], hold, fade out. */
export const envelope = (t: number, start: number, fadeIn: number, hold: number, fadeOut: number) => {
  if (t < start || t > start + fadeIn + hold + fadeOut) return 0;
  if (t < start + fadeIn) return easeInOutSine((t - start) / fadeIn);
  if (t < start + fadeIn + hold) return 1;
  return 1 - easeInOutSine((t - start - fadeIn - hold) / fadeOut);
};

/** Deterministic PRNG. */
export const mulberry32 = (seed: number) => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

/** Smooth 1D value noise, deterministic, range ~[-1,1]. */
const h1 = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
};
export const noise1 = (x: number, seed = 0) => {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return lerp(h1(i + seed * 57.3), h1(i + 1 + seed * 57.3), u) * 2 - 1;
};
export const fbm1 = (x: number, seed = 0, oct = 3) => {
  let a = 0.5;
  let s = 0;
  let f = 1;
  for (let i = 0; i < oct; i++) {
    s += a * noise1(x * f, seed + i * 13.1);
    f *= 2.03;
    a *= 0.5;
  }
  return s;
};
