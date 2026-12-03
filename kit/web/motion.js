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
// Camera moves must never jump from still to full speed in one frame (reads as a jolt). softStart/softEnd warp time so a
// move ramps up over its first ~18 % (about 3 frames of a 16-frame glide) and keeps its punchy shape after that.
const softStart = (e, r = 0.26) => t => { t = clamp(t); const w = t < r ? t * t / (2 * r) : t - r / 2; return e(w / (1 - r / 2)); };
const softEnd = (e, r = 0.26) => t => 1 - softStart(u => 1 - e(1 - u), r)(1 - t);
// 'flow' (the default camera ease): measured from top story Shorts, a move ramps up over its first ~20 %, cruises at an
// even speed and settles over its last ~35 %; velocity and acceleration are continuous, so nothing jolts or snaps.
export function flow(t, a = 0.2, d = 0.35) {
  t = clamp(t); const v = 1 / (1 - a / 2 - d / 2), S = u => u * u * u - u * u * u * u / 2;
  if (t < a) return v * a * S(t / a);
  if (t > 1 - d) return 1 - v * d * S((1 - t) / d);
  return v * (a / 2 + (t - a));
}
export const EASE = { flow, linear: softEnd(softStart(t => t)), smooth, smoother, in: softEnd(easeIn), out: softStart(easeOut), inout: easeInOut, back: softStart(back), spring: softStart(spring), snap: easeOut };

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
  const c = k.creep ?? 0.0035, d = Math.hypot(k.look[0] - k.pos[0], k.look[1] - k.pos[1], k.look[2] - k.pos[2]) || 1;
  // creep < 0 slowly PULLS BACK instead (a drifting reveal; leave room behind the camera)
  const n = Math.max(0, frames), raw = Math.abs(c) * n, amt = Math.sign(c) * 0.3 * (1 - Math.exp(-raw / 0.3)) * Math.min(1, 6 / d);   // eases out instead of stopping dead
  const p = lerp3(k.pos, k.look, amt);
  // and it slowly ORBITS the look point (k.orbit rad/frame, sign = direction; default alternates per key): the parallax of a
  // camera that never parks, like the reference Shorts where the frame keeps travelling between the big moves
  const o = k.orbit ?? (((Math.round(k.f || 0) >> 3) & 1 ? 1 : -1) * 0.003), ang = Math.sign(o) * Math.min(0.3, Math.abs(o) * n * (1 - Math.min(0.5, n / 400)));
  if (ang) { const dx = p[0] - k.look[0], dz = p[2] - k.look[2], cs = Math.cos(ang), sn = Math.sin(ang); p[0] = k.look[0] + dx * cs - dz * sn; p[2] = k.look[2] + dx * sn + dz * cs; }
  return { pos: p, look: k.look, fov: (k.fov ?? 40) - (k.fovCreep ?? 0) * frames, roll: k.roll ?? 0 };
}

// The view direction turns along an arc (slerp) and the look distance eases between the keys. Sliding the look point in a
// straight line instead lets it pass right next to the lens on turning moves, which whips the view 50-80 deg in a frame.
function turnLook(from, to, pos, t) {
  const a = [from.look[0] - from.pos[0], from.look[1] - from.pos[1], from.look[2] - from.pos[2]];
  const b = [to.look[0] - to.pos[0], to.look[1] - to.pos[1], to.look[2] - to.pos[2]];
  const La = Math.hypot(...a) || 1, Lb = Math.hypot(...b) || 1, na = a.map(x => x / La), nb = b.map(x => x / Lb);
  const dot = clamp(na[0] * nb[0] + na[1] * nb[1] + na[2] * nb[2], -1, 1), om = Math.acos(dot);
  let d;
  if (om < 1e-4) d = na;
  else if (om > Math.PI - 1e-3) return lerp3(from.look, to.look, t);   // exact reversal: no unique arc
  else { const so = Math.sin(om), ka = Math.sin((1 - t) * om) / so, kb = Math.sin(t * om) / so; d = [0, 1, 2].map(i => na[i] * ka + nb[i] * kb); }
  const L = Math.exp(lerp(Math.log(La), Math.log(Lb), t));
  return [pos[0] + d[0] * L, pos[1] + d[1] * L, pos[2] + d[2] * L];
}

/**
 * Camera from keys. keys: [{f, pos, look, fov=40, roll=0 (deg), glide (frames, default = whole gap),
 *   ease='smoother', via:[[x,y,z]...], creep=0.0025, cut:false}]
 * opt.kicks: [{f, amp=0.06, roll=1.5}] impact shakes: a damped ~9 Hz wobble over 12 frames.
 * opt.drift (default true): a living camera — slow 1-2 deg roll drift + tiny handheld float, so holds never look locked off
 *   (top story Shorts: roll changing on ~38% of frames, small handheld jitter). drift: false for a locked tripod; a number scales it.
 */
// v3 flow waypoints: a key held for longer than ~2.8 s gets extra in-between keys every ~45 frames that arc around the same
// subject (about 9 deg each, plus a little crane and lens push), so a long line of narration plays over a travelling camera
// instead of a parked one. Keys with hold: true (or flow: false on camFromKeys) are left alone.
function flowKeys(keys) {
  const out = [];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i], next = keys[i + 1]; out.push(k);
    if (!next || next.cut || k.hold || next.f - k.f < 84) continue;
    const d = Math.hypot(k.look[0] - k.pos[0], k.look[1] - k.pos[1], k.look[2] - k.pos[2]) || 1;
    const dir = (Math.round(k.f) >> 4) & 1 ? 1 : -1, up = (Math.round(k.f) >> 5) & 1 ? 1 : -1;
    for (let j = 1, fj = k.f + 45; fj < next.f - 36; j++, fj += 45) {
      const c = creepState({ ...k, orbit: 0 }, fj - k.f), ang = dir * 0.16 * j, cs = Math.cos(ang), sn = Math.sin(ang);
      const dx = c.pos[0] - k.look[0], dz = c.pos[2] - k.look[2];
      out.push({ f: fj, pos: [k.look[0] + dx * cs - dz * sn, c.pos[1] + up * Math.min(0.5, 0.05 * d) * j, k.look[2] + dx * sn + dz * cs],
        look: k.look, fov: (k.fov ?? 40) * (1 - 0.025 * j), roll: k.roll ?? 0, creep: k.creep, glide: 42, ease: 'flow', auto: true });
    }
  }
  return out;
}
export function camFromKeys(keys, f, opt = {}) {
  // a key whose f is undefined/NaN (e.g. W.typo) or out of order silently freezes the camera for seconds: fail loudly instead
  for (let k = 0; k < keys.length; k++) {
    if (!Number.isFinite(keys[k].f)) throw new Error(`camera key #${k + 1} has f = ${keys[k].f} (an undefined W.<word>? add it to W)`);
    if (k && keys[k].f < keys[k - 1].f) throw new Error(`camera keys out of order: key #${k + 1} f=${keys[k].f} comes before key #${k} f=${keys[k - 1].f}`);
  }
  if (opt.flow !== false) keys = flowKeys(keys);
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].f <= f) i++;
  const base = keys[i], next = keys[i + 1];
  let st;
  if (f < base.f) st = creepState(base, 0);
  else if (next && !next.cut) {
    const gap = next.f - base.f;
    // v3 flow floor: a move takes at least ~65 % of the time since the last key (24-48 frames), so the camera cruises from
    // one composition into the next instead of darting 0.5 s and parking; it still lands exactly on the key's word.
    // Opt out per key with snap: true, or for the whole story with camFromKeys(..., { flow: false }).
    const floor = opt.flow === false || next.snap ? 0 : Math.min(gap, Math.max(24, Math.min(60, 0.8 * gap)));
    const glide = Math.min(Math.max(next.glide ?? gap, floor), gap), gs = next.f - glide;   // a glide can't start before the camera has arrived at the previous key (that would snap)
    if (f >= gs) {
      const from = creepState(base, gs - base.f), e = EASE[next.ease || 'flow'];
      const t = e(prog(f, gs, next.f));
      const pos = next.via ? path([from.pos, ...next.via, next.pos], t) : lerp3(from.pos, next.pos, t);
      st = {
        pos, look: turnLook(from, next, pos, t),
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
    if (n >= 0 && n < 12) {   // damped ~9 Hz shake: a hit you feel, not a per-frame strobe
      const s = Math.sin(n * 1.9 + 0.9) * Math.exp(-n * 0.32), a = (k.amp ?? 0.06) * 1.15;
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

// Eye darts: when a story gives no 'look', the eyes glance around on their own (hold 0.6-2 s, then a quick saccade),
// mostly back to centre, so faces never stare. Deterministic per seed.
const dartCache = new Map();
const DARTS = [[0, 0], [0, 0], [0.45, 0], [-0.45, 0], [0.35, 0.3], [-0.35, 0.3], [0.3, -0.25], [0, 0]];
export function eyeDart(f, seed = 0) {
  let list = dartCache.get(seed);
  if (!list) {
    list = []; let t = hash(seed * 3.1) * 25, k = 0;
    while (t < 20000) { list.push([t, DARTS[Math.floor(hash(seed * 5.7 + ++k) * DARTS.length)]]); t += 18 + hash(seed * 9.3 + k) * 42; }
    dartCache.set(seed, list);
  }
  let cur = [0, 0]; for (const [t, d] of list) { if (t > f) break; cur = d; }
  return cur;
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
