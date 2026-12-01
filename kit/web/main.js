// main.js — boots the engine with the story and exposes window.renderFrame(f) for render.mjs.
// Open http://localhost:PORT/?f=120 in a browser to preview a single frame (render.mjs serves the folder).
import * as E from './engine.js';
import * as story from './story.js';
window.__err = null;
window.addEventListener('error', e => { window.__err = String(e.message || e); });
try {
  await E.init(story);
  window.META = { frames: story.FRAMES, fps: 30, W: E.W, H: E.H, title: story.TITLE || '' };
  window.renderFrame = f => { E.renderFrame(f); };
  const f0 = new URLSearchParams(location.search).get('f');
  if (f0 !== null) E.renderFrame(parseInt(f0));
  window.ready = true;
} catch (e) { window.__err = String(e.stack || e); console.error(e); }
