#!/usr/bin/env node
// check.mjs — syntax-check web/story.js (or any ES module) in any shell, PowerShell included.
//   node tools/check.mjs [web/story.js]
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
const file = process.argv[2] || 'web/story.js';
if (!fs.existsSync(file)) { console.error(`not found: ${file}`); process.exit(2); }
const r = spawnSync(process.execPath, ['--input-type=module', '--check'], { input: fs.readFileSync(file, 'utf8'), encoding: 'utf8' });
if (r.status === 0) { console.log(`OK ${file}`); process.exit(0); }
console.error((r.stderr || '').replace(/\[stdin\]/g, file).trim());
process.exit(1);
