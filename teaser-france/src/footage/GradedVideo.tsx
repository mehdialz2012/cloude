import React from 'react';
import {AbsoluteFill, Loop, OffthreadVideo, staticFile, useVideoConfig} from 'remotion';
import {FOOTAGE} from '../config';
import type {VideoInfo} from '../lib/assets';

/**
 * Real footage graded to the film's look: centre-cropped to 9:16 (object-fit
 * cover), contrast up, saturation down, warm gold split-tone, crushed blacks.
 * Loops if the clip is shorter than its slot.
 */
export const GradedVideo: React.FC<{info: VideoInfo; startSec: number; rate: number; durationInFrames: number; zoom?: number}> = ({
  info,
  startSec,
  rate,
  durationInFrames,
  zoom = 1.04,
}) => {
  const {fps} = useVideoConfig();
  const trim = Math.round(startSec * fps);
  const available = Math.max(1, Math.floor(((info.duration - startSec) * fps) / rate) - 1);
  const video = (
    <OffthreadVideo
      src={staticFile(info.src)}
      trimBefore={trim}
      playbackRate={rate}
      muted
      style={{width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom})`, filter: FOOTAGE.grade}}
    />
  );
  return (
    <AbsoluteFill style={{overflow: 'hidden', background: '#000'}}>
      {available < durationInFrames ? <Loop durationInFrames={available}>{video}</Loop> : video}
      <AbsoluteFill style={{background: FOOTAGE.tint, mixBlendMode: 'soft-light'}} />
      <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(5,4,3,0.35) 0%, rgba(5,4,3,0) 30%, rgba(5,4,3,0) 60%, rgba(5,4,3,0.55) 100%)'}} />
    </AbsoluteFill>
  );
};
