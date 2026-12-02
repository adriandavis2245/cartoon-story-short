// timing_lib.js — look up voice timing by word, so shots are keyed to words instead of hard-coded frames.
// timing.js is written by tools/timing.py (words + phrases in seconds). FPS is 30.
import T from './timing.js';
export const FPS = 30;
export const FRAMES = T.frames;
export const WORDS = T.words.map((w, i) => ({ ...w, i, fs: Math.round(w.s * FPS), fe: Math.round(w.e * FPS) }));
export const PHRASES = T.phrases.map((p, i) => ({ ...p, i, fs: Math.round(p.s * FPS), fe: Math.round(p.e * FPS) }));
const norm = s => String(s).toLowerCase().replace(/[^a-z0-9']/g, '');
/** Frame where `word` starts (nth occurrence, 1-based). edge 'e' = where it ends. lead = frames to land early (default 2). */
export function at(word, nth = 1, edge = 's', lead = 2) {
  // exact words first; only if there is none does a word glued to its neighbour by a dash ("flood—and", "flooded-looking")
  // match by its parts, so at('flooded') never silently jumps to an earlier "flooded-looking"
  const exact = WORDS.filter(w => norm(w.w) === norm(word));
  const hits = exact.length ? exact : WORDS.filter(w => String(w.w).split(/[—–-]+/).some(part => norm(part) === norm(word)));
  if (!hits.length) throw new Error(`timing: word "${word}" not in script`);
  const w = hits[Math.min(nth, hits.length) - 1];
  return Math.max(0, (edge === 'e' ? w.fe : w.fs) - lead);
}
/** Start / end frames of phrase i (0-based). */
export const ph = i => PHRASES[Math.max(0, Math.min(PHRASES.length - 1, i))];
/** Stressed-word frames inside a frame range (for head nods): long words are treated as stressed. */
export const stresses = (a, b) => WORDS.filter(w => w.fs >= a && w.fs < b && norm(w.w).length >= 5).map(w => w.fs);
