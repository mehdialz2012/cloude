import React from 'react';
import {Placeholder, type SceneProps} from './common';

export const makePlaceholder = (label: string): React.FC<SceneProps> => {
  const C: React.FC<SceneProps> = () => <Placeholder label={label} />;
  return C;
};
