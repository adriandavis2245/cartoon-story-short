#!/usr/bin/env node
// preflight.mjs — every check that needs no render, in one go (run from the project folder, after writing web/story.js):
//   node tools/preflight.mjs
// 1. syntax (check.mjs)  2. camera smoothness (qa_camera.mjs)  3. framing (qa_framing.mjs)
// Takes a second or two, so run it after every story edit, before stills and long before the full render.
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const steps = [['syntax', 'check.mjs'], ['camera', 'qa_camera.mjs'], ['framing', 'qa_framing.mjs']];
let fail = 0;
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
