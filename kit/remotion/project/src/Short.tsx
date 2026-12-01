// Picture (the three.js engine drawing into our canvas) + the mixed soundtrack + optional word captions.
import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { AbsoluteFill, Audio, cancelRender, continueRender, delayRender, getStaticFiles, staticFile, useCurrentFrame } from 'remotion';
import { Captions } from './Captions';

type Props = { captions: boolean; previewScale: number; captionStyle: 'pop' | 'clean' };

const soundtrack = () => {
  const names = getStaticFiles().map(f => f.name);
  for (const n of ['mix.wav', 'voice.wav', 'voice.mp3', 'voice.m4a']) if (names.includes(n)) return staticFile(n);
  return null;
};

const Engine: React.FC<{ scale: number }> = ({ scale }) => {
  const frame = useCurrentFrame();
  const ref = useRef<HTMLCanvasElement>(null);
  const [eng, setEng] = useState<any>(null);
  const [handle] = useState(() => delayRender('Loading the 3D world and models', { timeoutInMilliseconds: 180000 }));
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const E: any = await import('../web/engine.js');
        const story: any = await import('../web/story.js');
        await E.init(story, { canvas: ref.current, scale, assetBase: staticFile('assets') });
        if (alive) { setEng(E); continueRender(handle); }
      } catch (e) { cancelRender(e as Error); }
    })();
    return () => { alive = false; };
  }, [scale]);
  useLayoutEffect(() => { if (eng) eng.renderFrame(frame); }, [eng, frame]);
  return <canvas ref={ref} style={{ width: '100%', height: '100%', display: 'block' }} />;
};

export const Short: React.FC<Props> = ({ captions, previewScale, captionStyle }) => {
  const src = soundtrack();
  return (
    <AbsoluteFill style={{ backgroundColor: '#000' }}>
      <Engine scale={previewScale || 1} />
      {captions ? <Captions style={captionStyle} /> : null}
      {src ? <Audio src={src} /> : null}
    </AbsoluteFill>
  );
};
