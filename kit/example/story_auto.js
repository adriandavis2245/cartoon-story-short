// story_auto.js — a generic starter story that works for ANY script: one shot per phrase, cycling through good
// camera setups (establishing wide, hero close-up, two-shot, reaction, insert, high angle) around one set and a
// small cast. Use it as the base for long-form chapters (copy to web/story.js), then customise per phrase:
// poses/faces in BEATS, props, set pieces, effects. Works vertical or landscape (change FORMAT).
import * as M from './motion.js';
import { at, ph, PHRASES, FRAMES as F } from './timing_lib.js';

export const TITLE = 'Chapter';
export const FORMAT = 'landscape';            // 'landscape' 1920x1080 (long-form YouTube) | 'vertical' 1080x1920 (Shorts)
export const FRAMES = F;

// ---- cast (put shared outfits in shared/cast.js and import them in every chapter) ----
const HERO = { skin: '#f0c7a0', hair: { style: 'short', color: '#3b2a20' }, top: { style: 'coat', color: '#2f6f8f' }, hat: { type: 'bowler', color: '#2b2b33' }, build: 'normal' };
const PAL = { skin: '#c98d62', hair: { style: 'curly', color: '#2b1d16' }, top: { style: 'vest', color: '#a8435a', inner: '#efe3c8' }, build: 'stout' };

// ---- per-phrase beats: override pose/face/light per phrase index; anything missing uses the cycle below ----
const BEATS = {
  // 0: { hero: { arms: 'point', face: 'grin' }, pal: { face: 'surprised' }, light: 'day', fx: 'exclaim' },
};

// ---- shots: one per phrase (short phrases under 0.6 s merge into the next) ----
const cuts = []; for (const p of PHRASES) { if (!cuts.length || p.fs - cuts[cuts.length - 1] > 18) cuts.push(Math.max(0, p.fs - 3)); }
cuts[0] = 0;
export const SHOTS = cuts.map((a, i) => ({ id: 's' + i, i, a, b: cuts[i + 1] ?? F, light: (BEATS[i] && BEATS[i].light) || 'day', flashIn: false }));
export const shotAt = f => SHOTS.find(s => f >= s.a && f < s.b) || SHOTS[SHOTS.length - 1];
const phraseIndexAt = f => { let k = 0; PHRASES.forEach((p, j) => { if (p.fs - 3 <= f) k = j; }); return k; };

// stage: hero at (-0.7, 0, 0.5), pal at (0.8, 0, 0.2), prop/landmark at (0, 0, -2.5)
const HERO_P = [-0.7, 0, 0.5], PAL_P = [0.8, 0, 0.2], LAND = FORMAT === 'landscape';
const SETUPS = [
  s => ({ pos: [4.5, 3.2, 11], look: [0, 1.2, -1], fov: LAND ? 38 : 44, dof: 0 }),                         // establishing wide
  s => ({ pos: [HERO_P[0] + 0.5, 1.55, 3.3], look: [HERO_P[0], 1.45, HERO_P[2]], fov: 34, dof: 12, focus: 2.85 }), // hero MCU
  s => ({ pos: [0.2, 1.6, 5.6], look: [0.05, 1.3, 0.35], fov: 36, dof: 9, focus: 5.3 }),                    // two-shot
  s => ({ pos: [PAL_P[0] - 0.5, 1.5, 3.2], look: [PAL_P[0], 1.4, PAL_P[2]], fov: 34, dof: 12, focus: 3.0 }),     // reaction CU
  s => ({ pos: [-2.2, 4.2, 6.5], look: [0, 0.8, -0.5], fov: 40, dof: 0 }),                                  // high angle
  s => ({ pos: [3.4, 0.9, 2.6], look: [0, 1.4, -2.5], fov: 40, dof: 8, focus: 6.0 }),                       // low angle past the cast to the landmark
];
const camFor = shot => {
  const base = SETUPS[shot.i % SETUPS.length](shot);
  const k0 = { f: shot.a, pos: base.pos, look: base.look, fov: base.fov, creep: 0.0022 };
  const drift = [base.pos[0] + (shot.i % 2 ? 0.35 : -0.35), base.pos[1] + 0.08, base.pos[2] - 0.25];   // slow glide inside the shot
  return { keys: [k0, { f: shot.b, pos: drift, look: base.look, fov: base.fov - 1.5, glide: shot.b - shot.a, ease: 'smooth' }], base };
};
export function camAt(f) { const s = shotAt(f); return M.camFromKeys(camFor(s).keys, f); }
export function dofAt(f) { const b = camFor(shotAt(f)).base; return { focus: b.focus || 6, cInf: b.dof || 0 }; }
export const gradeAt = f => ({});

export function buildWorld({ lib }) {
  lib.ground(900, 'grass', { tile: 5, texOpts: { color: '#7db35a' } });
  lib.model('medieval/buildings/yellow/building_tavern_yellow', { x: 0, z: -6, height: 8 });
  lib.model('medieval/buildings/yellow/building_home_A_yellow', { x: -7, z: -5, ry: 0.5, height: 6 });
  lib.model('medieval/buildings/red/building_home_B_red', { x: 7.5, z: -6, ry: -0.5, height: 7 });
  lib.model('medieval/buildings/yellow/building_well_yellow', { x: 0, z: -2.5, height: 2.2 });
  for (const [x, z] of [[-11, -9], [11, -10], [-14, 1], [14, -1], [-4, -14], [5, -15]]) lib.tree(x, z, { type: 'round', s: 1.2 });
  lib.fence(-5, 3.5, -2, 4.5); lib.bush(2.5, 2.8, 1.2); lib.rock(-2.8, 1.8, 0.8);
  for (const [x, z, r, h] of [[-120, -260, 110, 70], [90, -290, 140, 90], [240, -200, 90, 55]]) lib.mountain(x, z, r, h, { color: '#7d8fb0', snow: true });
  lib.hill(-60, -120, 45, '#86b968'); lib.hill(70, -140, 55, '#79ad5c');
  lib.clouds(10, { arc: [-1.3, 1.3], dist: 650, h: 110 });
  return {};
}
export function worldAt() {}

const CYCLE = [['hang', 'neutral'], ['point', 'happy'], ['hip', 'smug'], ['shrug', 'confused'], ['cheer', 'laugh'], ['cross', 'determined'], ['wave', 'grin']];
export function actorsAt(f) {
  const i = phraseIndexAt(f), b = BEATS[i] || {}, c = CYCLE[i % CYCLE.length], c2 = CYCLE[(i + 3) % CYCLE.length];
  const speaking = M.nods(f, [ph(i).fs, ph(i).fs + 20]);
  return [
    { id: 'hero', who: HERO, x: HERO_P[0], z: HERO_P[2], arms: c[0], face: c[1], bob: speaking * 0.6, look: [0.4, 0], ...(b.hero || {}) },
    { id: 'pal', who: PAL, x: PAL_P[0], z: PAL_P[2], arms: c2[0], face: c2[1], flip: true, look: [-0.5, 0], ...(b.pal || {}) },
  ];
}
export function fxAt(f) {
  const i = phraseIndexAt(f), b = BEATS[i];
  if (b && b.fx) return [{ type: b.fx, x: HERO_P[0] + 0.3, y: 2.0, z: HERO_P[2], size: 0.5, t: M.prog(f, ph(i).fs, ph(i).fs + 30) }];
  return [];
}
