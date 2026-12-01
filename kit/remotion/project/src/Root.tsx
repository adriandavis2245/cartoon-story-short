// The composition: 1080x1920 @ 30 fps, exactly as long as the voiceover (frames come from web/timing.js).
import React from 'react';
import { Composition } from 'remotion';
import timing from '../web/timing.js';
import { Short } from './Short';

export const Root: React.FC = () => (
  <Composition
    id="Short"
    component={Short}
    durationInFrames={Math.max(1, (timing as any).frames)}
    fps={30}
    width={1080}
    height={1920}
    defaultProps={{ captions: false, previewScale: 1, captionStyle: 'pop' as 'pop' | 'clean' }}
  />
);
