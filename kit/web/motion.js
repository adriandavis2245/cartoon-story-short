// motion.js — easing, cameras, idle life, walks. Every function is a pure function of the frame.

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const lerp3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
export const prog = (f, a, b) => clamp((f - a) / Math.max(1e-6, b - a)); // 0..1 progress of f over [a,b]
export const smooth = t => t * t * (3 - 2 * t);
export const smoother = t => t * t * t * (t * (t * 6 - 15) + 10);
export const easeIn = t => t * t * t;
export const easeOut = t => 1 - Math.pow(1 - t, 3);
export const easeInOut = smoother;
export const back = (t, s = 1.7) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2); // overshoot
export const spring = t => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(11 * t)); // settle wobble
export const pulse = (f, at, len = 6) => { const t = (f - at) / len; return t < 0 || t > 1 ? 0 : Math.sin(Math.PI * t); };
export const EASE = { linear: t => t, smooth, smoother, in: easeIn, out: easeOut, inout: easeInOut, back, spring };

import { ARMS } from './cast.js';

/**
 * Pose track: smooth acting instead of snapping. keys = [{f, arms:'point', face:'grin', ...any actor fields}, ...] (sorted).
 * Returns the actor fields for frame f: arms are tweened (anticipation -> overshoot -> settle over `len` frames, landing ON key.f,
 * so put key.f = at('word')); the face switches on the word with a 2-frame blink; a small squash pops on every change.
 *   const P = M.poseAt([{ f: 0, arms: 'hang', face: 'happy' }, { f: at('launched'), arms: 'up', face: 'shock' }], f);
 *   out.push({ id: 'hero', who: HERO, x, z, ...P });
 */
export function poseAt(keys, f, len = 7) {
  let i = 0; while (i + 1 < keys.length && keys[i + 1].f - Math.round(len / 2) <= f) i++;
  const cur = keys[i], prev = keys[i - 1];
  const out = { ...cur }; delete out.f;
  const ang = k => Array.isArray(k.arms) ? k.arms : (ARMS[k.arms || 'hang'] || ARMS.hang);
  if (prev && f < cur.f + len) {
    const t = clamp((f - (cur.f - Math.round(len / 2))) / len);
    const e = t < 0.18 ? -0.08 * Math.sin(Math.PI * t / 0.18) : back((t - 0.18) / 0.82, 1.4);     // tiny anticipation, then overshoot
    const A = ang(prev), B = ang(cur);
    out.arms = [0, 1].map(s => [0, 1].map(j => Math.round((A[s][j] + (B[s][j] - A[s][j]) * e) * 10) / 10));
    if (f < cur.f) { for (const k in prev) if (k !== 'f' && k !== 'arms') out[k] = prev[k]; }     // face/props change ON the word
    out.squash = 0.045 * pulse(f, cur.f - 1, 6);
    if (f >= cur.f && f < cur.f + 2 && cur.face !== prev.face) out.blink = true;
  }
  return out;
}

export function hash(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }
export const q = (x, step = 0.02) => Math.round(x / step) * step; // quantise for card keys

// Catmull-Rom through an array of [x,y,z] points, t in 0..1
export function path(points, t) {
  if (points.length === 1) return points[0];
  const n = points.length - 1, s = clamp(t) * n, i = Math.min(n - 1, Math.floor(s)), u = s - i;
  const p0 = points[Math.max(0, i - 1)], p1 = points[i], p2 = points[i + 1], p3 = points[Math.min(n, i + 2)];
  return [0, 1, 2].map(k => 0.5 * ((2 * p1[k]) + (-p0[k] + p2[k]) * u + (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * u * u + (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * u * u * u));
}

function creepState(k, frames) {
  // every hold slowly pushes in toward the look point (nothing static for 4+ frames)
  // the push-in travels a fraction of the look distance, but never more than of ~6 m: a key that looks at something far
  // away (the Moon, a mountain) must not fly the camera through the characters standing in front of it
  const c = k.creep ?? 0.0025, d = Math.hypot(k.look[0] - k.pos[0], k.look[1] - k.pos[1], k.look[2] - k.pos[2]) || 1;
  const amt = Math.min(0.3, c * Math.max(0, frames)) * Math.min(1, 6 / d);
  return { pos: lerp3(k.pos, k.look, amt), look: k.look, fov: (k.fov ?? 40) - (k.fovCreep ?? 0) * frames, roll: k.roll ?? 0 };
}

/**
 * Camera from keys. keys: [{f, pos, look, fov=40, roll=0 (deg), glide (frames, default = whole gap),
 *   ease='smoother', via:[[x,y,z]...], creep=0.0025, cut:false}]
 * opt.kicks: [{f, amp=0.06, roll=1.5}] impact flip-shakes decaying over 7 frames.
 * opt.drift (default true): a living camera — slow 1-2 deg roll drift + tiny handheld float, so holds never look locked off
 *   (top story Shorts: roll changing on ~38% of frames, small handheld jitter). drift: false for a locked tripod; a number scales it.
 */
export function camFromKeys(keys, f, opt = {}) {
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].f <= f) i++;
  const base = keys[i], next = keys[i + 1];
  let st;
  if (f < base.f) st = creepState(base, 0);
  else if (next && !next.cut) {
    const glide = next.glide ?? (next.f - base.f), gs = next.f - glide;
    if (f >= gs) {
      const from = creepState(base, gs - base.f), e = EASE[next.ease || 'smoother'];
      const t = e(prog(f, gs, next.f));
      st = {
        pos: next.via ? path([from.pos, ...next.via, next.pos], t) : lerp3(from.pos, next.pos, t),
        look: lerp3(from.look, next.look, t),
        fov: lerp(from.fov, next.fov ?? 40, t),
        roll: lerp(from.roll, next.roll ?? 0, t),
      };
    } else st = creepState(base, f - base.f);
  } else st = creepState(base, f - base.f);
  const dr = opt.drift === false ? 0 : (typeof opt.drift === 'number' ? opt.drift : 1);
  if (dr) {   // tuned with tools/qa_motion.py: roll ~0.06 deg/frame and a slow lateral float register as camera motion
    const dx = st.look[0] - st.pos[0], dy = st.look[1] - st.pos[1], dz = st.look[2] - st.pos[2], d = Math.hypot(dx, dy, dz);
    const rx = -dz / (Math.hypot(dx, dz) || 1), rz = dx / (Math.hypot(dx, dz) || 1);              // camera-right on the ground plane
    const sway = 0.012 * d * dr * Math.sin(f * 0.041 + 0.7), h = 0.0016 * d * dr;
    st.roll += dr * (1.8 * Math.sin(f * 0.031 + 1.3) + 0.7 * Math.sin(f * 0.067));
    st.pos = [st.pos[0] + rx * sway + h * Math.sin(f * 0.13), st.pos[1] + h * (Math.sin(f * 0.11 + 1) + 0.5 * Math.sin(f * 0.27)), st.pos[2] + rz * sway];
    st.look = [st.look[0] + rx * sway * 0.6, st.look[1], st.look[2] + rz * sway * 0.6];
  }
  for (const k of opt.kicks || []) {
    const n = f - k.f;
    if (n >= 0 && n < 7) {
      const s = (n % 2 ? -1 : 1) * (1 - n / 7), a = k.amp ?? 0.06;
      st.pos = [st.pos[0] + a * 0.5 * s, st.pos[1] + a * s, st.pos[2]];
      st.roll += (k.roll ?? 1.5) * s;
    }
  }
  return st;
}

// Idle life for every card: breathing + sway. seed keeps characters out of sync.
export function idle(f, seed = 0) {
  return { breathe: 0.012 * Math.sin(f * 0.21 + seed * 7.1), sway: 1.1 * Math.sin(f * 0.067 + seed * 3.3) };
}

// Blinks every 0.5-2.3 s, 4 frames long, deterministic.
const blinkCache = new Map();
export function blinkAt(f, seed = 0) {
  let list = blinkCache.get(seed);
  if (!list) {
    list = []; let t = 8 + hash(seed) * 30, k = 0;
    while (t < 20000) { list.push(t); t += 15 + hash(seed * 13.7 + ++k) * 55; }
    blinkCache.set(seed, list);
  }
  for (const b of list) { if (b > f) break; if (f - b < 4) return true; }
  return false;
}

// Walk: distance travelled (m) and step phase (cycles). Feet plant once per 0.8 m stride.
export function walk(f, f0, f1, speed = 1.3, stride = 0.8) {
  const t = clamp(f, f0, f1) - f0, dist = (t / 30) * speed;
  return { dist, phase: dist / stride, moving: f > f0 && f < f1 };
}

// Head bob on stressed words: pass word start frames. Returns 0..1 nod amount.
export function nods(f, frames, len = 7) { let v = 0; for (const a of frames) v = Math.max(v, pulse(f, a - 2, len)); return v; }

// Laugh: alternating tilt + bob
export const laugh = (f, seed = 0) => ({ tilt: 4 * Math.sin(f * 1.1 + seed), bob: Math.abs(Math.sin(f * 0.55 + seed)) * 0.03 });
