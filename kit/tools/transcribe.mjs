#!/usr/bin/env node
// transcribe.mjs — exact word timestamps for the voiceover with Whisper.cpp (via @remotion/install-whisper-cpp).
//   node tools/transcribe.mjs voice.mp3 [--model base.en|small.en|medium.en]
// Writes work/asr.json ([{w, s, e}] seconds). timing.py then matches these words to YOUR script text, so
// spelling in the script always wins and every word gets an exact start/end.
// First run downloads Whisper.cpp + the model once into ~/.cartoon-story-short/whisper (base.en ~150 MB).
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const input = args.find(a => !a.startsWith('--'));
const mi = args.indexOf('--model'); const MODEL = mi >= 0 ? args[mi + 1] : 'base.en';
if (!input) { console.log('usage: node tools/transcribe.mjs voice.mp3 [--model base.en]'); process.exit(1); }

let W;
try { W = await import('@remotion/install-whisper-cpp'); }
catch { console.error('@remotion/install-whisper-cpp not found: run setup.py for this project (it links the shared install).'); process.exit(2); }

const ROOT = path.join(os.homedir(), '.cartoon-story-short', 'whisper');
const VERSION = '1.5.5';
const whisperPath = path.join(ROOT, 'whisper.cpp');
fs.mkdirSync(ROOT, { recursive: true });
fs.mkdirSync(path.join(PROJECT, 'work'), { recursive: true });

await W.installWhisperCpp({ to: whisperPath, version: VERSION, printOutput: false });
await W.downloadWhisperModel({ model: MODEL, folder: whisperPath, printOutput: false });

// Whisper.cpp needs 16 kHz mono 16-bit WAV
const wav16 = path.join(PROJECT, 'work', 'voice_16k.wav');
execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', path.resolve(input), '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav16]);

const { transcription } = await W.transcribe({
  inputPath: wav16, whisperPath, whisperCppVersion: VERSION, model: MODEL, modelFolder: whisperPath,
  tokenLevelTimestamps: true, splitOnWord: true, printOutput: false,
});
const { captions } = W.toCaptions({ whisperCppOutput: { transcription } });
const words = captions
  .map(c => ({ w: c.text.trim(), s: +(c.startMs / 1000).toFixed(3), e: +(c.endMs / 1000).toFixed(3) }))
  .filter(x => x.w && !/^\[.*\]$/.test(x.w));
fs.writeFileSync(path.join(PROJECT, 'work', 'asr.json'), JSON.stringify(words, null, 1));
console.log(`whisper.cpp ${VERSION} (${MODEL}): ${words.length} words -> work/asr.json`);
console.log('  ' + words.slice(0, 12).map(x => `${x.w}@${x.s}`).join('  ') + (words.length > 12 ? ' ...' : ''));
