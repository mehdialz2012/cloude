import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame} from 'remotion';
import {BLACK_KEYS, CUES, SCENES, TITLE_CUES, TYPE, VIDEO, type SceneId} from './config';
import {easeInOutCubic, invLerp, toSec} from './lib/anim';
import type {AssetManifest} from './lib/assets';
import {Black, Grain, Letterbox, Vignette} from './look/Look';
import {StoryText} from './text/StoryText';
import {SCENE_COMPONENTS} from './scenes';

const blackAt = (t: number) => {
  if (t <= BLACK_KEYS[0][0]) return BLACK_KEYS[0][1];
  for (let i = 0; i < BLACK_KEYS.length - 1; i++) {
    const [t0, v0] = BLACK_KEYS[i];
    const [t1, v1] = BLACK_KEYS[i + 1];
    if (t >= t0 && t < t1) return v0 + (v1 - v0) * ((t - t0) / (t1 - t0));
  }
  return BLACK_KEYS[BLACK_KEYS.length - 1][1];
};

export type TeaserProps = {assets: AssetManifest};

export const Teaser: React.FC<TeaserProps> = ({assets}) => {
  const frame = useCurrentFrame();
  const t = toSec(frame);
  const blackout = t >= CUES.blackout[0] && t < CUES.blackout[1];
  const lbOpen = easeInOutCubic(invLerp(CUES.letterboxRetract[0], CUES.letterboxRetract[1], t));
  return (
    <AbsoluteFill style={{background: '#000'}}>
      {(Object.keys(SCENES) as SceneId[]).map((id) => {
        const S = SCENE_COMPONENTS[id];
        const {from, to, name} = SCENES[id];
        return (
          <Sequence key={id} from={from} durationInFrames={to - from} name={`${id} · ${name}`}>
            <S assets={assets} />
          </Sequence>
        );
      })}
      <StoryText line="line1" />
      <StoryText line="line2" />
      <StoryText line="line3" />
      <StoryText line="line4" />
      <StoryText line="line5" y={TYPE.line5Y * VIDEO.height} />
      <Black opacity={blackAt(t)} />
      <Vignette />
      {!blackout && <Grain frame={Math.min(frame, Math.round(TITLE_CUES.holdFrom * VIDEO.fps))} />}
      <Letterbox open={lbOpen} />
      {blackout && <AbsoluteFill style={{background: '#000'}} />}
      {assets.mixAvailable && <Audio src={staticFile('user-assets/mix.wav')} />}
    </AbsoluteFill>
  );
};
