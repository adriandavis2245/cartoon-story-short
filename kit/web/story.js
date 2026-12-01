// story.js — EVERYTHING specific to one video lives here. This is the worked example
// "The Well That Filled With Frogs" (original, ~9 s). Copy its structure for a new story.
//
// Script: "Old Tomas dug a well in the driest village on earth. Everyone laughed. For forty days, nothing.
//          Then, on day forty-one, the well filled up. With frogs."
// Phrases (from timing.js): 0 hook | 1 laughed | 2 forty days | 3 nothing | 4 then | 5 day 41 | 6 filled up | 7 frogs
import * as M from './motion.js';
import { at, ph, FRAMES as F } from './timing_lib.js';

export const TITLE = 'The Well That Filled With Frogs';
export const FRAMES = F;

// ---------- cast (outfits) ----------
const TOMAS = { skin: '#e9b98f', hair: { style: 'sides', color: '#d8d2c8' }, beard: { type: 'full', color: '#e6e1d8' }, top: { style: 'tunic', color: '#c9772e' }, shoes: '#5b3a24', hat: { type: 'straw', color: '#e3c27a', band: '#8e2b2b' }, build: 'normal' };
const NEIGHBOR_A = { skin: '#c98d62', hair: { style: 'short', color: '#2b1d16' }, top: { style: 'vest', color: '#3d7a5a', inner: '#efe3c8' }, build: 'stout', beard: { type: 'mustache', color: '#2b1d16' } };
const NEIGHBOR_B = { skin: '#f0c7a0', hair: { style: 'long', color: '#7a3b1e' }, top: { style: 'dress', color: '#a8435a' }, extras: ['apron'], build: 'thin' };

// ---------- shots (cut a few frames before each phrase so the picture leads the word) ----------
const cut = i => Math.max(0, ph(i).fs - 3);
export const SHOTS = [
  { id: 'hook',    a: 0,      b: cut(1), light: 'day' },
  { id: 'laugh',   a: cut(1), b: cut(2), light: 'day' },
  { id: 'nights',  a: cut(2), b: cut(4), light: 'night', flashIn: true },
  { id: 'filled',  a: cut(4), b: cut(7), light: 'day', flashIn: true },
  { id: 'frogs',   a: cut(7), b: F,      light: 'day' },
];
export const shotAt = f => SHOTS.find(s => f >= s.a && f < s.b) || SHOTS[SHOTS.length - 1];

// ---------- cameras (one key list per shot; frames are absolute) ----------
const S = Object.fromEntries(SHOTS.map(s => [s.id, s]));
const FROGS = at('frogs');
const CAMS = {
  hook: [ // MCU on Tomas digging, then a long pull back to reveal the dry village
    { f: S.hook.a, pos: [2.25, 1.55, 3.3], look: [1.55, 1.45, 0.7], fov: 36, creep: 0.002 },
    { f: S.hook.b - 2, pos: [6.5, 5.5, 15], look: [0, 1.2, 0], fov: 42, glide: Math.round((S.hook.b - S.hook.a) * 0.62), ease: 'smoother', via: [[3.5, 2.4, 7]] },
  ],
  laugh: [
    { f: S.laugh.a, pos: [-1.2, 1.55, 6.9], look: [-1.75, 1.45, 2.6], fov: 34, roll: -2, creep: 0.004 },
  ],
  nights: [
    { f: S.nights.a, pos: [3.2, 1.4, 5.6], look: [0.8, 0.9, 0.6], fov: 38, creep: 0.003 },
    { f: S.nights.b, pos: [2.2, 1.2, 3.8], look: [0.9, 0.85, 0.7], fov: 36, glide: Math.round((S.nights.b - S.nights.a) * .7) },
  ],
  filled: [ // insert: looking down into the well, tilt up to Tomas on "filled"
    { f: S.filled.a, pos: [0.35, 4.1, 2.7], look: [0, 0.35, 0], fov: 38, creep: 0.003 },
    { f: at('filled') + 6, pos: [1.0, 1.75, 3.4], look: [1.5, 1.55, 0.6], fov: 34, glide: 16, ease: 'out' },
  ],
  frogs: [ // the sting: push in with a roll as the frogs erupt
    { f: S.frogs.a, pos: [1.0, 1.85, 6.9], look: [0.6, 1.15, 0.5], fov: 40 },
    { f: Math.min(F - 1, S.frogs.a + 24), pos: [0.9, 1.7, 5.5], look: [0.62, 1.25, 0.5], fov: 38, roll: 4, glide: 22, ease: 'out', creep: 0.004 },
  ],
};
const KICKS = [{ f: FROGS + 2, amp: 0.07, roll: 2 }];
export function camAt(f) { const s = shotAt(f); return M.camFromKeys(CAMS[s.id], f, { kicks: KICKS }); }

// Depth of field: focus distance (m) and blur size in px at 1080 wide. Wides stay sharp.
export function dofAt(f) {
  const s = shotAt(f).id;
  if (s === 'hook') return { focus: M.lerp(2.75, 15, M.smoother(M.prog(f, S.hook.a + 10, S.hook.b - 10))), cInf: M.lerp(12, 0, M.prog(f, S.hook.a + 10, S.hook.b - 20)) };
  if (s === 'laugh') return { focus: 4.5, cInf: 12 };
  if (s === 'nights') return { focus: 3.4, cInf: 10 };
  if (s === 'filled') return { focus: f < at('filled') ? 4.4 : 2.9, cInf: f < at('filled') ? 8 : 11 };
  return { focus: 4.6, cInf: 8 };
}
export const gradeAt = f => ({ flash: M.pulse(f, FROGS, 4) * 0.2 });

// ---------- world ----------
export function buildWorld({ lib, tbox, toon, add, THREE }) {
  lib.ground(900, 'sand', { tile: 5, texOpts: { color: '#dcb97e' } });
  for (let i = 0; i < 7; i++) lib.rock(-8 + i * 3.1, -4 - (i % 3) * 2.5, 0.6 + (i % 2) * .5, '#b39a78');
  const well = lib.well(0, 0, { water: '#2e6c8c', level: 0.05 });
  // village: real 3D buildings (KayKit medieval pack, CC0), scaled to metres and turned to face the well.
  const MB = 'medieval/buildings/', homes = ['yellow/building_home_A_yellow', 'yellow/building_home_B_yellow', 'yellow/building_tavern_yellow',
    'yellow/building_market_yellow', 'red/building_home_A_red', 'yellow/building_church_yellow', 'red/building_home_B_red', 'yellow/building_windmill_yellow', 'yellow/building_blacksmith_yellow'];
  lib.ring(9, 19, (x, z, i) => { if (z > 6) return; lib.model(MB + homes[i % homes.length], { x, z, ry: Math.atan2(-x, -z), height: [6, 7.5, 8, 5, 6, 9, 7.5, 9, 5.5][i % 9] }); });
  lib.model(MB + 'yellow/building_home_B_yellow', { x: -7, z: -8, ry: 0.5, height: 7 });
  lib.model(MB + 'yellow/building_tavern_yellow', { x: 8, z: -10, ry: -0.4, height: 8 });
  for (const [x, z, s] of [[-9, 2, 1.1], [10, -2, 1], [-14, -14, 1.2], [13, -16, 1], [4, -21, 1.1]]) lib.tree(x, z, { type: 'palm', s });
  lib.model('medieval/decoration/nature/trees_B_small', { x: -11, z: -4, height: 4.5 });
  for (const [x, z, r, h, c] of [[-110, -220, 100, 60, '#c49a6c'], [80, -250, 120, 75, '#b98d62'], [210, -190, 90, 50, '#c8a274'], [-230, -150, 90, 45, '#bf9466']])
    lib.mountain(x, z, r, h, { color: c, snow: false, round: true });                     // soft desert dunes
  lib.clouds(8, { arc: [-1.2, 1.2], dist: 650, h: 110 });
  const pile = add(new THREE.SphereGeometry(0.6, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), toon({ tex: 'dirt' }), { x: 2.6, z: -0.6, s: [1.3, .7, 1] });
  const sign = lib.sign('DAY 40', { x: -1.9, z: 0.9, ry: 0.35, w: 1.1, post: 0.9, style: 'paper' });
  return { well, pile, sign };
}
export function worldAt(f, W) {
  const s = shotAt(f).id;
  W.well.scale.y = s === 'hook' || s === 'laugh' ? 0.45 : 1;
  W.sign.visible = s === 'nights';               // half-built ring in the first days
  const rise = M.smoother(M.prog(f, at('filled') - 4, at('up') + 10));
  W.well.userData.water.position.y = s === 'filled' || s === 'frogs' ? M.lerp(0.05, 0.82, s === 'frogs' ? 1 : rise) : 0.05;
}

// ---------- actors (2D cards) ----------
export function actorsAt(f) {
  const s = shotAt(f).id, out = [];
  if (s === 'hook' || s === 'laugh') {
    const dig = Math.sin(f * 0.35);
    out.push({ id: 'tomas', who: TOMAS, x: 1.55, z: 0.6, arms: 'dig', prop: 'shovel', propAng: 15 + dig * 12, face: s === 'hook' ? 'determined' : 'stubborn', legs: 'wide', look: [-0.3, 0.2], bob: Math.max(0, dig) * .5 });
  }
  if (s === 'laugh' || s === 'hook') {
    const L = M.laugh(f, 1), L2 = M.laugh(f, 2.5);
    const laughing = f >= at('laughed') - 2;
    out.push({ id: 'na', who: NEIGHBOR_A, x: -2.12, z: 2.7, arms: laughing ? 'belly' : 'cross', face: laughing ? 'laugh' : 'smug', tilt: laughing ? L.tilt : 0, y: laughing ? L.bob : 0, groundY: 0 });
    out.push({ id: 'nb', who: NEIGHBOR_B, x: -1.38, z: 3.1, arms: laughing ? 'point' : 'hip', face: laughing ? 'laugh' : 'smug', tilt: laughing ? -L2.tilt : 0, flip: true, y: laughing ? L2.bob : 0, groundY: 0 });
  }
  if (s === 'nights') out.push({ id: 'tomas', who: TOMAS, x: 1.15, z: 0.75, legs: 'sit', arms: 'cross', face: 'snore', tilt: -7, noBlink: true });
  if (s === 'filled') {
    const up = f >= at('filled');
    out.push({ id: 'tomas', who: TOMAS, x: 1.5, z: 0.6, arms: up ? 'shrug' : 'hang', face: up ? 'surprised' : 'sleepy', look: [-0.6, 0.4] });
  }
  if (s === 'frogs') out.push({ id: 'tomas', who: TOMAS, x: 0.72, z: 1.6, arms: 'shrug', face: f >= FROGS ? 'shock' : 'happy', look: [-0.7, 0], headTilt: f >= FROGS ? -5 : 0 });
  return out;
}

// ---------- effect cards ----------
export function fxAt(f) {
  const s = shotAt(f).id, out = [];
  if (s === 'hook') { const k = (f % 22) / 22; out.push({ type: 'dust', x: 2.2, y: 0, z: 0.9, size: 0.7, t: k }); }
  if (s === 'nights') out.push({ type: 'zzz', x: 1.6, y: 1.2, z: 0.8, size: 0.9, t: (f % 45) / 45 });
  if (s === 'filled' && f >= at('filled')) out.push({ type: 'sparkle', x: 0, y: 0.9, z: 0.2, size: 1.2, t: M.prog(f, at('filled'), at('filled') + 24) });
  if (s === 'frogs') {
    for (let i = 0; i < 7; i++) {
      const t0 = FROGS + i * 2, t = M.prog(f, t0, t0 + 16);
      if (f < t0) continue;
      const ang = i * 0.9 - 2.6, r = M.easeOut(t) * (0.9 + (i % 3) * .35);
      const y = 0.8 + Math.sin(Math.PI * Math.min(1, t)) * (1.1 + (i % 2) * .5) - (t >= 1 ? 0.8 : 0);
      out.push({ id: 'frog' + i, type: 'animal', species: 'frog', x: Math.cos(ang) * r, y: Math.max(0, y) * (t >= 1 ? 0 : 1) + (t >= 1 ? 0 : 0), z: Math.sin(ang) * r * .6 + .3, size: 0.62, t: 0, flip: i % 2 === 1, blob: t >= 1, f: f + i * 3 });
    }
    out.push({ type: 'exclaim', x: 1.15, y: 2.05, z: 1.65, size: 0.55, t: M.prog(f, FROGS + 1, FROGS + 30) });
    out.push({ type: 'splash', x: 0, y: 0.7, z: 0.2, size: 1.6, t: M.prog(f, FROGS, FROGS + 14) });
  }
  return out;
}
