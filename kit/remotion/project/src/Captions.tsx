// Optional word-by-word captions (off by default). Pages of up to 3 words that never cross a phrase end;
// the spoken word is highlighted and pops. Timing comes from web/timing.js (exact with Whisper timing).
import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import timing from '../web/timing.js';

type W = { w: string; s: number; e: number };
const pages: W[][] = (() => {
  const T: any = timing; const out: W[][] = []; let cur: W[] = [];
  const ends = new Set((T.phrases || []).map((p: any) => Math.round(p.e * 1000)));
  for (const w of T.words as W[]) {
    cur.push(w);
    if (cur.length >= 3 || ends.has(Math.round(w.e * 1000)) || /[.!?,;:]$/.test(w.w)) { out.push(cur); cur = []; }
  }
  if (cur.length) out.push(cur);
  return out;
})();

export const Captions: React.FC<{ style: 'pop' | 'clean' }> = ({ style }) => {
  const frame = useCurrentFrame(); const { fps, width, height } = useVideoConfig(); const t = frame / fps; const land = width > height;
  const page = pages.find((p, i) => t >= p[0].s - 0.05 && t < (pages[i + 1]?.[0].s ?? p[p.length - 1].e + 0.6) - 0.05);
  if (!page) return null;
  const start = Math.round((page[0].s - 0.05) * fps);
  const pop = spring({ frame: frame - start, fps, config: { damping: 12, stiffness: 220 } });
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: land ? 110 : 430 }}>
      <div style={{ transform: `scale(${style === 'pop' ? interpolate(pop, [0, 1], [0.7, 1]) : 1})`, display: 'flex', columnGap: 40, rowGap: 6, flexWrap: 'wrap', justifyContent: 'center', maxWidth: land ? 1500 : 960 }}>
        {page.map((w, i) => {
          // exactly one highlighted word: the last one that has started
          const cur = page.reduce((k, x, j) => (t >= x.s - 0.03 ? j : k), -1);
          const active = i === cur;
          return (
            <span key={i} style={{
              fontFamily: '"Arial Black", "Trebuchet MS", sans-serif', fontWeight: 900, fontSize: 92, lineHeight: 1.05,
              color: active ? '#ffd23f' : '#ffffff', textTransform: 'uppercase', letterSpacing: 1,
              WebkitTextStroke: '14px #1b1220', paintOrder: 'stroke fill',
              textShadow: '0 8px 0 rgba(0,0,0,.35)',
              transform: active && style === 'pop' ? 'translateY(-6px) scale(1.08)' : 'none',
            }}>{w.w.replace(/[^\w'’-]/g, '')}</span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};
