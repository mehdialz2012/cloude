import React from 'react';
import {Composition} from 'remotion';
import {VIDEO} from './config';
import {EMPTY_MANIFEST, loadManifest} from './lib/assets';
import {loadFonts} from './lib/fonts';
import {Teaser, type TeaserProps} from './Teaser';

loadFonts();

export const RemotionRoot: React.FC = () => (
  <Composition
    id="Teaser"
    component={Teaser}
    width={VIDEO.width}
    height={VIDEO.height}
    fps={VIDEO.fps}
    durationInFrames={VIDEO.durationInFrames}
    defaultProps={{assets: EMPTY_MANIFEST} satisfies TeaserProps}
    // Assets are detected at render time (see scripts/prepare-assets.mjs).
    calculateMetadata={async ({props}) => ({props: {...props, assets: await loadManifest()}})}
  />
);
