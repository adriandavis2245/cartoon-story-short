#!/usr/bin/env node
// qa_framing.mjs — framing check straight from web/story.js (camera + actors, no render needed). Run from the project folder.
//   node tools/qa_framing.mjs [--every 3] [--captions]
// Per shot it flags what the stills sheet would show too late:
//   EMPTY    no character's face on screen for > 2 s (a macro of a named object is fine inside a move, but not for long)
//   CROPPED  a face cut by the frame edge for > 1/4 of the shot (hat-only / half-face frames)
//   HUGE     a face wider than 60 % of the frame (over-zoom; reserve big close-ups for short reactions)
//   TINY     every face under 3 % of the frame width for > 3 s (characters lost in a wide)
//   INSIDE   the camera within 0.4 m of a character (lens inside the card)
//   CAPTION  the biggest face sits behind the caption band (y ~1170-1330 of 1920) for > 40 % of the shot (Shorts with --captions only; videos have no captions by default)
// Faces are where the cast library draws them (cast.js headCenter, incl. sit/kneel/jump), so this matches the render.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
process.removeAllListeners('warning');
const args = process.argv.slice(2), ei = args.indexOf('--every'), EVERY = ei >= 0 ? parseInt(args[ei + 1]) : 3, CAPS = args.includes('--captions');
const S = await import(pathToFileURL(path.resolve('web/story.js')).href);
const C = await import(pathToFileURL(path.resolve('web/cast.js')).href);
const D = C.DESIGN, land = S.FORMAT === 'landscape', ASPECT = land ? 16 / 9 : 9 / 16, FPS = 30;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
function basis(cam) {
  const fwd = norm(sub(cam.look, cam.pos)); let right = norm(cross(fwd, [0, 1, 0])); let up = cross(right, fwd);
  const r = (cam.roll || 0) * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
  const R = right.map((x, i) => x * c + up[i] * s), U = up.map((x, i) => up[i] * c - right[i] * s);
  const ty = Math.tan((cam.fov ?? 40) * Math.PI / 360), tx = ty * ASPECT;
  return { fwd, R, U, tx, ty };
}
function face(a) {   // head centre (world) and radius (m) of an actor
  const who = a.who || {}, hc = C.headCenter(who, a.legs), sc = a.scale || 1, B = (C.BUILDS?.[who.build || 'normal']) || { hw: 230 };
  return { p: [a.x, (a.y || 0) + (D.SOLE - hc.y) * D.UNIT * sc, a.z], r: hc.w / 2 * D.UNIT * sc };
}
const report = []; let severe = 0, warn = 0;
for (const sh of S.SHOTS) {
  let capHit = 0, capAt = -1;
  let emptyRun = 0, emptyMax = 0, emptyAt = -1, crop = 0, huge = 0, inside = 0, tinyRun = 0, tinyMax = 0, n = 0, maxW = 0;
  const marks = { crop: [], huge: [], inside: [] };
  for (let f = sh.a; f < sh.b; f += EVERY) {
    const cam = S.camAt(f), B = basis(cam); n++;
    const actors = (S.actorsAt ? S.actorsAt(f) : []).filter(a => a && a.who && a.x !== undefined);
    let visible = 0, big = 0, bigBox = null;
    for (const a of actors) {
      const F = face(a), d = sub(F.p, cam.pos), z = dot(d, B.fwd);
      if (Math.hypot(...d) < 0.4 + F.r) { inside++; marks.inside.push(f); continue; }
      if (z <= 0.05) continue;
      const x = dot(d, B.R) / (z * B.tx), y = dot(d, B.U) / (z * B.ty), rx = F.r / (z * B.tx), ry = F.r / (z * B.ty);
      if (Math.abs(x) - rx > 1 || Math.abs(y) - ry > 1) continue;        // fully off screen
      visible++;
      const wFrac = rx;                                                   // face width / frame width (2r / 2tx z)
      if (wFrac > big) { big = wFrac; bigBox = [x, y, rx, ry]; }
      const cut = Math.abs(x) + rx * 0.6 > 1 || Math.abs(y) + ry * 0.6 > 1;   // more than ~20 % of the face outside
      if (cut && Math.abs(x) < 1 && Math.abs(y) < 1) { crop++; marks.crop.push(f); }
    }
    if (big > 0.6) { huge++; marks.huge.push(f); }
    if (CAPS && !land && bigBox && big > 0.06) {             // caption band: centre y=1250 of 1920, ~160 px tall, ~70 % of the width
      const [x, y, rx, ry] = bigBox, top = 1 - 2 * 1170 / 1920, bot = 1 - 2 * 1330 / 1920;
      if (y - ry * 0.8 < top && y + ry * 0.8 > bot && Math.abs(x) - rx < 0.7) { capHit++; if (capAt < 0) capAt = f; }
    }
    maxW = Math.max(maxW, big);
    if (!visible) { emptyRun += EVERY; if (emptyRun > emptyMax) { emptyMax = emptyRun; emptyAt = f - emptyRun + EVERY; } } else emptyRun = 0;
    if (visible && big < 0.03) { tinyRun += EVERY; tinyMax = Math.max(tinyMax, tinyRun); } else tinyRun = 0;
  }
  const out = [];
  if (inside) { out.push(`INSIDE camera in a character at f${marks.inside[0]}`); severe++; }
  if (huge / n > 0.25) { out.push(`HUGE face >60% wide f${marks.huge[0]}-f${marks.huge[marks.huge.length - 1]}`); severe++; }
  if (crop / n > 0.25) { out.push(`CROPPED face at edge f${marks.crop[0]}-f${marks.crop[marks.crop.length - 1]}`); severe++; }
  if (emptyMax > 2 * FPS) { out.push(`EMPTY no face for ${(emptyMax / FPS).toFixed(1)} s from f${emptyAt}`); warn++; }
  if (capHit / n > 0.4) { out.push(`CAPTION face behind the captions from f${capAt} (raise the look point or lower the camera so faces sit above y~1150)`); warn++; }
  if (tinyMax > 3 * FPS) { out.push(`TINY faces < 3% wide for ${(tinyMax / FPS).toFixed(1)} s`); warn++; }
  console.log(`${String(sh.id).padEnd(12)} f${String(sh.a).padStart(5)}-${String(sh.b).padEnd(5)} biggest face ${(maxW * 100).toFixed(0).padStart(3)}%  ${out.length ? out.join('; ') : 'ok'}`);
}
console.log(severe ? `\nFIX ${severe} framing problem(s): move the camera key (pos/look/fov) or the actor; aim at face height (standing ~1.3-1.6 m).`
  : warn ? `\nPASS with ${warn} warning(s): check those shots on the stills sheet.` : '\nPASS framing');
process.exit(severe ? 1 : 0);
