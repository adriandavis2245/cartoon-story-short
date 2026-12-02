#!/usr/bin/env node
// qa_cues.mjs — checks cues.json without building any audio (run from the project folder):
//   node tools/qa_cues.mjs
// Every "word:<w>[#n]" must be in the voice timing, every "sound" must exist in the CC0 library, every time inside the video.
// Catches the typo that would otherwise stop RENDER.bat halfway through the user's build.
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
process.removeAllListeners('warning');
if (!fs.existsSync('cues.json')) { console.log('no cues.json yet (skipped)'); process.exit(0); }
let C;
try { C = JSON.parse(fs.readFileSync('cues.json', 'utf8')); } catch (e) { console.log('FIX cues.json is not valid JSON: ' + e.message); process.exit(1); }
const T = await import(pathToFileURL(path.resolve('web/timing_lib.js')).href);
const dur = T.FRAMES / T.FPS;
const nw = s => String(s).toLowerCase().replace(/[^a-z0-9']/g, '');
const kitDir = fs.existsSync('.kit') ? fs.readFileSync('.kit', 'utf8').trim() : path.resolve('..');
const SOUNDS = process.env.CARTOON_SOUNDS || path.join(kitDir, 'sounds');
const bad = [];
function when(at, offset = 0, where) {
  if (at === undefined) return null;
  if (typeof at === 'number') return at + offset;
  at = String(at);
  if (at.startsWith('f:')) return +at.slice(2) / T.FPS + offset;
  if (at.startsWith('word:')) {
    const [w, n] = at.slice(5).split('#');
    let hits = T.WORDS.filter(x => nw(x.w) === nw(w));
    if (!hits.length) hits = T.WORDS.filter(x => String(x.w).split(/[—–-]+/).some(p => nw(p) === nw(w)));
    if (!hits.length) { bad.push(`FIX ${where}: word "${w}" is not in the voiceover`); return null; }
    return hits[Math.min(+(n || 1), hits.length) - 1].s + offset;
  }
  if (isNaN(+at)) { bad.push(`FIX ${where}: can't read "at": ${at}`); return null; }
  return +at + offset;
}
function sound(id, where) {
  if (!id || fs.existsSync(id)) return;
  const p = path.join(SOUNDS, id + (/\.(ogg|wav|mp3)$/.test(id) ? '' : '.ogg'));
  if (fs.existsSync(SOUNDS) && !fs.existsSync(p)) bad.push(`FIX ${where}: sound "${id}" not found (python tools/sounds.py <words>)`);
}
const m = C.music || {};
if (m.track) sound(m.track, 'music');
for (const k of ['stop', 'start']) if (typeof m[k] === 'string') when(m[k], 0, `music.${k}`);
(C.sfx || []).forEach((c, i) => {
  const where = `sfx #${i + 1}`;
  if (c.sound) sound(c.sound, where); else if (!c.type) bad.push(`FIX ${where}: needs "sound" or "type"`);
  const t = when(c.at, c.offset || 0, where);
  if (t !== null && (t < 0 || t > dur)) bad.push(`FIX ${where}: at ${t.toFixed(2)} s is outside the video (0-${dur.toFixed(1)} s)`);
});
const n = (C.sfx || []).length;
if (bad.length) { bad.forEach(l => console.log(l)); process.exit(1); }
console.log(`PASS ${n} story sounds, music ${m.track || 'none'} (${(n / dur * 10).toFixed(1)} hand-placed per 10 s; auto_sfx adds the whooshes)`);
