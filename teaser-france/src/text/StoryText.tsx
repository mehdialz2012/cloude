import React from 'react';
import {useCurrentFrame} from 'remotion';
import {TEXT_CUES, TEXTS, TYPE, VIDEO} from '../config';
import {clamp, easeInOutSine, toSec} from '../lib/anim';
import {splitForDisplay} from '../lib/persian';
import {GoldText} from './GoldText';

type LineKey = keyof typeof TEXT_CUES;

/** One story line, placed in the lower-middle of the picture, inside the Reels safe zone. */
export const StoryText: React.FC<{line: LineKey; y?: number}> = ({line, y = TYPE.storyY * VIDEO.height}) => {
  const frame = useCurrentFrame(); // absolute frame (rendered at composition root)
  const t = toSec(frame);
  const c = TEXT_CUES[line];
  const end = c.start + c.fadeIn + c.hold + c.fadeOut;
  if (t < c.start || t > end) return null;
  const appear = clamp((t - c.start) / c.fadeIn);
  const out = clamp((t - (c.start + c.fadeIn + c.hold)) / c.fadeOut);
  const life = (t - c.start) / (end - c.start);
  const text = TEXTS[line];
  return (
    <GoldText
      lines={splitForDisplay(text, 30)}
      y={y}
      size={TYPE.storySize}
      appear={easeInOutSine(appear)}
      opacity={1 - easeInOutSine(out)}
      life={life}
    />
  );
};
