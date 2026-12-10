import React from 'react';
import {COLORS, LOOK, TYPE, VIDEO} from '../config';
import {FONT_STACK} from '../lib/fonts';
import {toPersianDigits} from '../lib/persian';
import {easeOutCubic, clamp, lerp} from '../lib/anim';

export const GOLD_GRADIENT = `linear-gradient(180deg, ${COLORS.textGradient[0]} 0%, ${COLORS.textGradient[1]} 34%, ${COLORS.textGradient[2]} 64%, ${COLORS.textGradient[3]} 100%)`;

/** Horizontal limits that respect the Reels safe zone, symmetric so text stays visually centred. */
export const SAFE_X0 = VIDEO.width * LOOK.safe.left;
export const SAFE_X1 = VIDEO.width * (1 - LOOK.safe.right);
export const SAFE_W = SAFE_X1 - SAFE_X0;
export const SAFE_Y0 = VIDEO.height * LOOK.safe.top;
export const SAFE_Y1 = VIDEO.height * (1 - LOOK.safe.bottom);

export type GoldTextProps = {
  lines: string[];
  /** vertical centre in px */
  y: number;
  size: number;
  weight?: number;
  /** 0..1 appearance (blur-to-sharp, fade) */
  appear: number;
  /** 0..1 overall life (drives the slow spacing expansion over the whole hold) */
  life: number;
  opacity?: number;
  lineHeight?: number;
  sweep?: number | null; // 0..1 position of a specular sweep, null = none
  glow?: number;
  spacingFrom?: number;
  spacingTo?: number;
  blurFrom?: number;
  color?: 'gold' | 'pale';
};

/**
 * Persian, right-to-left gold text. Cursive joins are preserved: the slow
 * "tracking" expansion is applied to word spacing (letter-spacing would
 * break Persian letter connections), combined with blur-to-sharp.
 */
export const GoldText: React.FC<GoldTextProps> = ({
  lines,
  y,
  size,
  weight = TYPE.storyWeight,
  appear,
  life,
  opacity = 1,
  lineHeight = 1.75,
  sweep = null,
  glow = 0.35,
  spacingFrom = TYPE.spacingFrom,
  spacingTo = TYPE.spacingTo,
  blurFrom = TYPE.blurFrom,
}) => {
  const a = clamp(appear);
  const blur = lerp(blurFrom, 0, easeOutCubic(a));
  const spacing = lerp(spacingFrom, spacingTo, clamp(life));
  const alpha = a * opacity;
  if (alpha <= 0.001) return null;
  const sweepLayer =
    sweep === null
      ? ''
      : `linear-gradient(105deg, rgba(255,255,255,0) ${lerp(-40, 120, sweep) - 14}%, rgba(255,248,225,0.95) ${lerp(-40, 120, sweep)}%, rgba(255,255,255,0) ${lerp(-40, 120, sweep) + 14}%), `;
  const box = lines.length * size * lineHeight;
  return (
    <div
      style={{
        position: 'absolute',
        left: SAFE_X0,
        width: SAFE_W,
        top: y - box / 2,
        height: box,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        direction: 'rtl',
        opacity: alpha,
        filter: `blur(${blur.toFixed(2)}px) drop-shadow(0 0 ${size * 0.35}px rgba(201,162,74,${glow * 0.45}))`,
        transform: `translateY(${lerp(10, 0, easeOutCubic(a))}px)`,
        willChange: 'filter, opacity',
      }}
    >
      {lines.map((l, i) => (
        <div
          key={i}
          lang="fa"
          style={{
            fontFamily: FONT_STACK,
            fontWeight: weight,
            fontSize: size,
            lineHeight,
            whiteSpace: 'nowrap',
            wordSpacing: `${spacing}em`,
            backgroundImage: `${sweepLayer}${GOLD_GRADIENT}`,
            backgroundSize: '100% 100%',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            color: 'transparent',
            unicodeBidi: 'plaintext',
            fontFeatureSettings: '"kern" 1, "liga" 1, "calt" 1',
            textRendering: 'geometricPrecision',
          }}
        >
          {toPersianDigits(l)}
        </div>
      ))}
    </div>
  );
};
