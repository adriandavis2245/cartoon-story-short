// The composition: 1080x1920 (or 1920x1080 when story.FORMAT is 'landscape') @ 30 fps, exactly as long as the voiceover.
import React from 'react';
import { Composition } from 'remotion';
import timing from '../web/timing.js';
import * as story from '../web/story.js';
const LAND = (story as any).FORMAT === 'landscape';
import { Short } from './Short';

export const Root: React.FC = () => (
  <Composition
    id="Short"
    component={Short}
    durationInFrames={Math.max(1, (timing as any).frames)}
    fps={30}
    width={LAND ? 1920 : 1080}
    height={LAND ? 1080 : 1920}
    defaultProps={{ captions: false, previewScale: 1, captionStyle: 'pop' as 'pop' | 'clean' }}
  />
);
