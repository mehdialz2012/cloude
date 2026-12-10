import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {AbsoluteFill, continueRender, delayRender, staticFile, useCurrentFrame} from 'remotion';
import {COLORS, TEXTS, TITLE_CUES, TITLE_LAYOUT, TYPE, VIDEO} from '../config';
import {clamp, easeInOutCubic, easeInOutSine, easeOutCubic, invLerp, lerp, mulberry32, smoothstep} from '../lib/anim';
import {FONT_STACK} from '../lib/fonts';
import {splitForDisplay} from '../lib/persian';
import {GOLD_GRADIENT, GoldText} from '../text/GoldText';
import {absT, type SceneProps} from './common';

type Particle = {
  tx: number;
  ty: number;
  r0: number;
  a0: number;
  swirl: number;
  delay: number;
  dur: number;
  size: number;
  hue: number;
  ph: number;
};

const W = VIDEO.width;
const H = VIDEO.height;

/** Sample the shop name (or the real logo) into target points for the particles. */
const sampleTargets = (draw: (ctx: CanvasRenderingContext2D) => void, n: number) => {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', {willReadFrequently: true});
  if (!ctx) return [];
  draw(ctx);
  const d = ctx.getImageData(0, 0, W, H).data;
  const pts: [number, number][] = [];
  for (let y = 0; y < H; y += 2) {
    for (let x = 0; x < W; x += 2) {
      const i = (y * W + x) * 4;
      if (d[i + 3] > 110) pts.push([x, y]);
    }
  }
  const rnd = mulberry32(5150);
  const out: [number, number][] = [];
  if (pts.length === 0) return out;
  for (let k = 0; k < n; k++) {
    const p = pts[Math.floor(rnd() * pts.length)];
    out.push([p[0] + rnd() - 0.5, p[1] + rnd() - 0.5]);
  }
  return out;
};

const drawName = (ctx: CanvasRenderingContext2D) => {
  ctx.fillStyle = '#fff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.font = `${TYPE.titleWeight} ${TYPE.titleSize}px ${FONT_STACK}`;
  ctx.fillText(TEXTS.shopName, W / 2, TITLE_LAYOUT.nameY + TYPE.titleSize * 0.06);
};

const logoBox = (img: HTMLImageElement) => {
  const s = Math.min(TITLE_LAYOUT.logoMaxW / img.naturalWidth, TITLE_LAYOUT.logoMaxH / img.naturalHeight);
  const w = img.naturalWidth * s;
  const h = img.naturalHeight * s;
  return {x: W / 2 - w / 2, y: TITLE_LAYOUT.nameY - h / 2, w, h};
};

export const S8Title: React.FC<SceneProps> = ({assets}) => {
  const frame = useCurrentFrame();
  const t = Math.min(absT('s8', frame), TITLE_CUES.holdFrom); // the last second is a held frame
  const canvas = useRef<HTMLCanvasElement>(null);
  const [parts, setParts] = useState<Particle[] | null>(null);
  const [logo, setLogo] = useState<HTMLImageElement | null>(null);
  const [handle] = useState(() => delayRender('S8 particle targets'));

  // build the particle targets once (fonts are already loaded at the root)
  useEffect(() => {
    let done = false;
    const finish = (targets: [number, number][]) => {
      if (done) return;
      done = true;
      const rnd = mulberry32(8080);
      const span = TITLE_CUES.convergeEnd - TITLE_CUES.convergeStart;
      setParts(
        targets.map(([tx, ty]) => {
          const delay = rnd() * span * 0.32;
          return {
            tx,
            ty,
            r0: 260 + rnd() ** 0.7 * 760,
            a0: rnd() * Math.PI * 2,
            swirl: (0.5 + rnd() * 0.8) * (rnd() < 0.5 ? -1 : 1),
            delay,
            dur: span * (0.62 + rnd() * 0.06) - delay * 0.1,
            size: 0.8 + rnd() * rnd() * 2.2,
            hue: rnd(),
            ph: rnd() * Math.PI * 2,
          };
        }),
      );
      continueRender(handle);
    };
    if (assets.logo) {
      const img = new Image();
      img.onload = () => {
        setLogo(img);
        finish(
          sampleTargets((ctx) => {
            const b = logoBox(img);
            ctx.drawImage(img, b.x, b.y, b.w, b.h);
          }, TITLE_LAYOUT.particles),
        );
      };
      img.onerror = () => finish(sampleTargets(drawName, TITLE_LAYOUT.particles));
      img.src = staticFile(assets.logo);
    } else {
      document.fonts.ready.then(() => finish(sampleTargets(drawName, TITLE_LAYOUT.particles)));
    }
  }, [assets.logo, handle]);

  // particles: they drift in from the dark on slow spirals and settle into the name
  useLayoutEffect(() => {
    const c = canvas.current;
    if (!c || !parts) return;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';
    const solid = smoothstep(TITLE_CUES.nameSolid + 0.35, TITLE_CUES.convergeEnd + 0.7, t);
    const rnd = mulberry32(31);
    for (const p of parts) {
      const local = (t - TITLE_CUES.convergeStart - p.delay) / p.dur;
      if (local < 0) continue;
      const u = clamp(local);
      const e = easeInOutCubic(u);
      const pos = (k: number) => {
        const r = p.r0 * (1 - k) ** 1.15;
        const a = p.a0 + p.swirl * (1 - k) ** 1.6;
        const wob = 6 * (1 - k) * Math.sin(p.ph + k * 9);
        return [p.tx + Math.cos(a) * r + wob, p.ty + Math.sin(a) * r * 0.62] as const;
      };
      const [x, y] = pos(e);
      const [px, py] = pos(easeInOutCubic(clamp(local - 0.014)));
      const arrive = smoothstep(0.86, 1.0, u);
      const fadeIn = smoothstep(0, 0.18, u);
      // a brief flare as each mote lands, then it gives way to the crisp letters
      const land = Math.exp(-Math.max(0, local - 1) * 3.0) * arrive;
      const twinkle = 0.75 + 0.25 * Math.sin(t * 7 + p.ph);
      const alpha = fadeIn * (0.55 + 0.6 * land) * twinkle * (1 - solid * 0.92);
      if (alpha <= 0.01) continue;
      const g = 0.7 + 0.3 * p.hue;
      const col = `rgba(255,${Math.round(196 * g + 20)},${Math.round(110 * g)},`;
      // short motion trail while in flight
      const fly = 1 - arrive;
      if (fly > 0.05) {
        ctx.strokeStyle = `${col}${(alpha * 0.3 * fly).toFixed(3)})`;
        ctx.lineWidth = p.size * 0.9;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(x, y);
        ctx.stroke();
      }
      ctx.fillStyle = `${col}${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, p.size * (0.8 + 0.5 * land), 0, Math.PI * 2);
      ctx.fill();
      if (rnd() < 0.06) {
        ctx.fillStyle = `${col}${(alpha * 0.08).toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(x, y, p.size * 7, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // a few motes keep drifting after the name has formed
    const amb = mulberry32(99);
    const ambOn = smoothstep(TITLE_CUES.convergeEnd - 0.3, TITLE_CUES.convergeEnd + 1.2, t);
    for (let i = 0; i < 90; i++) {
      const x0 = amb() * W;
      const y0 = 330 + amb() * 1150;
      const sp = 4 + amb() * 10;
      const ph = amb() * 6.28;
      const x = x0 + Math.sin(t * 0.3 + ph) * 18;
      const y = y0 - (t - TITLE_CUES.convergeStart) * sp;
      const a = ambOn * (0.12 + 0.18 * (0.5 + 0.5 * Math.sin(t * 1.7 + ph))) * amb();
      ctx.fillStyle = `rgba(232,199,122,${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.1 + amb() * 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [t, parts]);

  const nameAppear = easeInOutSine(invLerp(TITLE_CUES.nameSolid, TITLE_CUES.nameSolid + 0.8, t));
  const sweep =
    t >= TITLE_CUES.sweepStart && t <= TITLE_CUES.sweepEnd
      ? easeInOutSine(invLerp(TITLE_CUES.sweepStart, TITLE_CUES.sweepEnd, t))
      : null;
  const life = invLerp(TITLE_CUES.nameSolid, TITLE_CUES.holdFrom, t);
  const fade = (start: number) => easeInOutSine(invLerp(start, start + TITLE_CUES.lineFadeIn, t));
  const hair = easeInOutCubic(invLerp(TITLE_CUES.sweepStart, TITLE_CUES.sweepStart + 1.1, t));
  const glow = 0.5 + 0.5 * Math.exp(-Math.max(0, t - TITLE_CUES.sweepEnd) * 0.8) * smoothstep(TITLE_CUES.sweepStart, TITLE_CUES.sweepEnd, t);

  let name: React.ReactNode;
  if (logo && assets.logo) {
    const b = logoBox(logo);
    const sw = sweep === null ? '' : `linear-gradient(105deg, rgba(255,255,255,0) ${lerp(-40, 120, sweep) - 14}%, rgba(255,248,225,0.95) ${lerp(-40, 120, sweep)}%, rgba(255,255,255,0) ${lerp(-40, 120, sweep) + 14}%), `;
    const url = `url(${staticFile(assets.logo)})`;
    name = (
      <div
        style={{
          position: 'absolute',
          left: b.x,
          top: b.y,
          width: b.w,
          height: b.h,
          opacity: nameAppear,
          filter: `blur(${lerp(10, 0, easeOutCubic(nameAppear)).toFixed(2)}px) drop-shadow(0 0 30px rgba(201,162,74,${(0.25 * glow).toFixed(3)}))`,
          backgroundImage: `${sw}${GOLD_GRADIENT}`,
          WebkitMaskImage: url,
          maskImage: url,
          WebkitMaskSize: '100% 100%',
          maskSize: '100% 100%',
        }}
      />
    );
  } else {
    name = (
      <GoldText
        lines={[TEXTS.shopName]}
        y={TITLE_LAYOUT.nameY}
        size={TYPE.titleSize}
        weight={TYPE.titleWeight}
        appear={nameAppear}
        life={life}
        lineHeight={1.4}
        sweep={sweep}
        glow={glow}
        spacingFrom={0.06}
        spacingTo={0.14}
        blurFrom={10}
      />
    );
  }

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(ellipse 75% 38% at 50% 42%, rgba(52,38,16,${(0.55 * smoothstep(52.2, 54.5, t)).toFixed(3)}) 0%, rgba(11,9,7,0) 72%), linear-gradient(180deg, ${COLORS.black} 0%, ${COLORS.blackWarm} 55%, ${COLORS.black} 100%)`,
      }}
    >
      <canvas ref={canvas} width={W} height={H} style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}} />
      {name}
      <div
        style={{
          position: 'absolute',
          top: TITLE_LAYOUT.hairlineY,
          left: W / 2 - (TITLE_LAYOUT.hairlineW * hair) / 2,
          width: TITLE_LAYOUT.hairlineW * hair,
          height: 1.5,
          opacity: 0.85 * hair,
          background: `linear-gradient(90deg, rgba(201,162,74,0) 0%, ${COLORS.goldHighlight} 50%, rgba(201,162,74,0) 100%)`,
        }}
      />
      <GoldText
        lines={splitForDisplay(TEXTS.line6, 30)}
        y={TITLE_LAYOUT.line6Y}
        size={TYPE.endLineSize}
        appear={fade(TITLE_CUES.line6)}
        life={invLerp(TITLE_CUES.line6, TITLE_CUES.holdFrom, t)}
        lineHeight={1.6}
        glow={0.25}
        spacingTo={0.12}
      />
      <GoldText
        lines={[TEXTS.openingLine]}
        y={TITLE_LAYOUT.openingY}
        size={TITLE_LAYOUT.openingSize}
        appear={fade(TITLE_CUES.opening)}
        life={invLerp(TITLE_CUES.opening, TITLE_CUES.holdFrom, t)}
        lineHeight={1.4}
        glow={0.3}
        spacingTo={0.1}
      />
      <GoldText
        lines={[TEXTS.address]}
        y={TITLE_LAYOUT.addressY}
        size={TITLE_LAYOUT.addressSize}
        appear={fade(TITLE_CUES.address)}
        life={invLerp(TITLE_CUES.address, TITLE_CUES.holdFrom, t)}
        lineHeight={1.4}
        glow={0.2}
        spacingTo={0.08}
      />
      <GoldText
        lines={[TEXTS.tagline]}
        y={TITLE_LAYOUT.taglineY}
        size={TITLE_LAYOUT.taglineSize}
        weight={200}
        appear={fade(TITLE_CUES.tagline)}
        life={invLerp(TITLE_CUES.tagline, TITLE_CUES.holdFrom, t)}
        lineHeight={1.4}
        glow={0.2}
        spacingTo={0.16}
      />
    </AbsoluteFill>
  );
};
