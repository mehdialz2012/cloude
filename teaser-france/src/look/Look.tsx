import React, {useLayoutEffect, useRef} from 'react';
import {AbsoluteFill, useCurrentFrame} from 'remotion';
import {LOOK, VIDEO} from '../config';
import {mulberry32} from '../lib/anim';

/** Animated, deterministic film grain (soft-light overlay; keeps pure black black). */
export const Grain: React.FC<{opacity?: number; frame?: number}> = ({opacity = LOOK.grainOpacity, frame: frozen}) => {
  const current = useCurrentFrame();
  const frame = frozen ?? current;
  const ref = useRef<HTMLCanvasElement>(null);
  const w = Math.round(VIDEO.width / LOOK.grainSize);
  const h = Math.round(VIDEO.height / LOOK.grainSize);
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(w, h);
    const rnd = mulberry32(frame * 7919 + 17);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      // sum of 3 uniforms ~ gaussian-ish grain
      const v = ((rnd() + rnd() + rnd()) / 3) * 255;
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
      d[i + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
  }, [frame, w, h]);
  return (
    <AbsoluteFill style={{mixBlendMode: 'overlay', opacity, pointerEvents: 'none'}}>
      <canvas ref={ref} width={w} height={h} style={{width: '100%', height: '100%'}} />
    </AbsoluteFill>
  );
};

export const Vignette: React.FC<{strength?: number}> = ({strength = LOOK.vignette}) => (
  <AbsoluteFill
    style={{
      pointerEvents: 'none',
      background: `radial-gradient(ellipse 78% 62% at 50% 47%, rgba(0,0,0,0) 38%, rgba(0,0,0,${strength * 0.55}) 72%, rgba(0,0,0,${strength}) 100%)`,
    }}
  />
);

/** Black bars top/bottom. `open` = 0 (bars in) .. 1 (fully retracted). */
export const Letterbox: React.FC<{open: number}> = ({open}) => {
  const h = LOOK.letterbox * VIDEO.height * (1 - open);
  if (h <= 0.01) return null;
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      <div style={{position: 'absolute', left: 0, right: 0, top: 0, height: h, background: '#000'}} />
      <div style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: h, background: '#000'}} />
    </AbsoluteFill>
  );
};

/** Full-frame black with opacity (fades, dips, the 1 s blackout). */
export const Black: React.FC<{opacity: number}> = ({opacity}) =>
  opacity <= 0 ? null : <AbsoluteFill style={{background: '#000', opacity: Math.min(1, opacity)}} />;
