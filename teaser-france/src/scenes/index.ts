import type React from 'react';
import type {SceneId} from '../config';
import type {SceneProps} from './common';
import {S1Darkness} from './S1Darkness';
import {S2Depths} from './S2Depths';
import {S3Fire} from './S3Fire';
import {S4Hands} from './S4Hands';
import {S5Drop} from './S5Drop';
import {S6Crescendo} from './S6Crescendo';
import {S7Opening} from './S7Opening';
import {S8Title} from './S8Title';

export const SCENE_COMPONENTS: Record<SceneId, React.FC<SceneProps>> = {
  s1: S1Darkness,
  s2: S2Depths,
  s3: S3Fire,
  s4: S4Hands,
  s5: S5Drop,
  s6: S6Crescendo,
  s7: S7Opening,
  s8: S8Title,
};
