#!/usr/bin/env node
// preflight.mjs — every check that needs no render, in one go (run from the project folder, after writing web/story.js):
//   node tools/preflight.mjs
// 1. syntax (check.mjs)  2. camera smoothness (qa_camera.mjs)  3. framing (qa_framing.mjs)
// Takes a second or two, so run it after every story edit, before stills and long before the full render.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const steps = [['syntax', 'check.mjs'], ['camera', 'qa_camera.mjs'], ['framing', 'qa_framing.mjs'], ['cues', 'qa_cues.mjs']];
let fail = 0;
try {   // the shot table (id start-end), so stills and fixes can target frames without another lookup
  const { pathToFileURL } = await import('node:url');
  process.removeAllListeners('warning');
  const S = await import(pathToFileURL(path.resolve('web/story.js')).href);
  console.log('shots: ' + S.SHOTS.map(s => `${s.id} ${s.a}-${s.b}`).join(' | '));
  console.log('stills (mid of each shot + joins): ' + [...new Set(S.SHOTS.flatMap(s => [Math.round((s.a + s.b) / 2), s.a + 4]))].sort((a, b) => a - b).join(','));
} catch { /* syntax step below reports it */ }
for (const [name, file] of steps) {
  const r = spawnSync(process.execPath, ['--no-warnings', path.join(HERE, file)], { encoding: 'utf8' });
  const out = ((r.stdout || '') + (r.stderr || '')).split('\n').filter(l => l.trim() && !/MODULE_TYPELESS|Reparsing|To eliminate|trace-warnings/.test(l));
  const bad = out.filter(l => /FIX|EMPTY|TINY|CAPTION|CROPPED|HUGE|INSIDE|ADVICE|Error|error/.test(l));
  console.log(`\n== ${name}: ${r.status === 0 ? (bad.length ? 'PASS with warnings' : 'PASS') : 'FIX'}`);
  for (const l of (r.status === 0 && !bad.length ? out.slice(-1) : bad.length ? bad : out.slice(-8))) console.log('  ' + l.trim());
  if (r.status !== 0) { fail++; if (name === 'syntax') break; }
}
console.log(fail ? `\nPREFLIGHT: ${fail} check(s) to fix before rendering.` : '\nPREFLIGHT PASS: go to stills.');
process.exit(fail ? 1 : 0);
