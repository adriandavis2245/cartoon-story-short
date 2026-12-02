#!/usr/bin/env node
// qa_camera.mjs — camera smoothness check straight from web/story.js (no render needed).
//   node tools/qa_camera.mjs            (run from the project folder)
// Flags, per shot: jolts (speed changes faster than 6 deg per frame per frame inside a shot) and moves faster than
// 30 deg per frame (even with motion blur these strobe). Fix by lengthening that key's `glide`, moving its pos/look closer,
// or using `via` to round a sharp turn. Shot changes (dissolve/whip/cut) are not counted.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
process.removeAllListeners('warning');
const S = await import(pathToFileURL(path.resolve('web/story.js')).href);
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], len = v => Math.hypot(...v);
function speed(f) {   // deg of view change per frame around frame f
  const a = S.camAt(f), b = S.camAt(f + 1), da = sub(a.look, a.pos), db = sub(b.look, b.pos), La = len(da), Lb = len(db);
  const ang = Math.acos(Math.max(-1, Math.min(1, (da[0] * db[0] + da[1] * db[1] + da[2] * db[2]) / (La * Lb)))) * 180 / Math.PI;
  return ang + (len(sub(b.pos, a.pos)) / Math.max(0.5, La)) * 180 / Math.PI + Math.abs((b.fov ?? 40) - (a.fov ?? 40)) * 0.5 + Math.abs((b.roll || 0) - (a.roll || 0));
}
const shotOf = f => S.SHOTS.find(s => f >= s.a && f < s.b);
let bad = 0;
for (const sh of S.SHOTS) {
  const v = []; for (let f = sh.a; f < sh.b - 1; f++) v.push(speed(f));
  const jolts = [], fast = [];
  for (let i = 1; i < v.length; i++) if (Math.abs(v[i] - v[i - 1]) > 6) jolts.push(sh.a + i);
  v.forEach((x, i) => { if (x > 30) fast.push(sh.a + i); });
  const peak = Math.max(...v, 0), still = v.filter(x => x < 0.02).length / Math.max(1, v.length);
  const msg = [];
  if (jolts.length) msg.push(`jolts at f${[...new Set(jolts)].slice(0, 6).join(', f')}`);
  if (fast.length) msg.push(`too fast (>30 deg/f) f${fast[0]}-f${fast[fast.length - 1]}`);
  if (still > 0.17) msg.push(`camera parked ${Math.round(still * 100)}% of the shot`);
  if (msg.length) bad++;
  console.log(`${(sh.id + '').padEnd(12)} f${String(sh.a).padStart(5)}-${String(sh.b).padEnd(5)} peak ${peak.toFixed(1).padStart(5)} deg/f  ${msg.length ? 'FIX ' + msg.join('; ') : 'ok'}`);
}
console.log(bad ? `\n${bad} shot(s) to smooth: lengthen the glide into the flagged key, or bring pos/look closer.` : '\nPASS camera is smooth');
process.exit(bad ? 1 : 0);
