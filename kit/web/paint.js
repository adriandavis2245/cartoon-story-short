// paint.js — hand-painted look textures drawn on canvas: flat colour fields, dark seams, soft blotches.
// Every painter: (ctx, size, rng, opts) draws one tileable square. Use getTex(THREE, name, opts) from the engine.

export function rng(seed = 1) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export function shade(hex, k) { // k<0 darker, k>0 lighter
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = c => Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k);
  return '#' + [f(r), f(g), f(b)].map(v => Math.max(0, Math.min(255, v)).toString(16).padStart(2, '0')).join('');
}

function blotches(c, S, R, col, n = 40, rMin = 10, rMax = 50, a = 0.18) {
  c.globalAlpha = a; c.fillStyle = col;
  for (let i = 0; i < n; i++) { const x = R() * S, y = R() * S, r = rMin + R() * (rMax - rMin);
    for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { c.beginPath(); c.ellipse(x + dx, y + dy, r, r * (0.6 + R() * 0.6), R() * 3, 0, 7); c.fill(); } }
  c.globalAlpha = 1;
}
function specks(c, S, R, col, n = 300, size = 3, a = 0.35) {
  c.globalAlpha = a; c.fillStyle = col; for (let i = 0; i < n; i++) c.fillRect(R() * S, R() * S, size * (0.5 + R()), size * (0.5 + R())); c.globalAlpha = 1;
}
const seam = (c, w, col = '#2a1d1a') => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; };

export const PAINTERS = {
  planks(c, S, R, o) {
    const base = o.color || '#b98a4e', n = o.rows || 6, h = S / n;
    for (let i = 0; i < n; i++) {
      c.fillStyle = shade(base, (R() - 0.5) * 0.18); c.fillRect(0, i * h, S, h);
      c.globalAlpha = 0.25; seam(c, 2, shade(base, -0.4));
      for (let k = 0; k < 5; k++) { const y = i * h + h * (0.2 + R() * 0.6); c.beginPath(); c.moveTo(0, y); c.bezierCurveTo(S * .3, y + (R() - .5) * 8, S * .6, y + (R() - .5) * 8, S, y); c.stroke(); }
      c.globalAlpha = 1; const x = R() * S; seam(c, 5); c.beginPath(); c.moveTo(x, i * h); c.lineTo(x, i * h + h); c.stroke();
      c.fillStyle = '#2a1d1a'; c.beginPath(); c.arc(x - 12, i * h + h * .3, 3, 0, 7); c.arc(x + 12, i * h + h * .7, 3, 0, 7); c.fill();
    }
    seam(c, 6); for (let i = 0; i <= n; i++) { c.beginPath(); c.moveTo(0, i * h); c.lineTo(S, i * h); c.stroke(); }
  },
  stone(c, S, R, o) { // cobbles / fieldstone wall
    const base = o.color || '#a89d8c'; c.fillStyle = shade(base, -0.45); c.fillRect(0, 0, S, S);
    const rows = o.rows || 5, h = S / rows;
    for (let i = 0; i < rows; i++) { let x = -R() * 60;
      while (x < S) { const w = 70 + R() * 70; c.fillStyle = shade(base, (R() - 0.5) * 0.25);
        c.beginPath(); c.roundRect(x + 4, i * h + 4, w - 8, h - 8, 14); c.fill();
        c.fillStyle = shade(base, 0.12); c.globalAlpha = .5; c.beginPath(); c.roundRect(x + 10, i * h + 8, w - 24, 8, 4); c.fill(); c.globalAlpha = 1; x += w; } }
  },
  brick(c, S, R, o) {
    const base = o.color || '#b4583f', rows = o.rows || 8, h = S / rows; c.fillStyle = o.mortar || '#d9cbb0'; c.fillRect(0, 0, S, S);
    for (let i = 0; i < rows; i++) for (let k = -1; k < 4; k++) { const w = S / 4, x = k * w + (i % 2) * w / 2;
      c.fillStyle = shade(base, (R() - 0.5) * 0.22); c.fillRect(x + 3, i * h + 3, w - 6, h - 6); }
    blotches(c, S, R, '#000', 20, 20, 60, 0.06);
  },
  plaster(c, S, R, o) {
    const base = o.color || '#ecdcb8'; c.fillStyle = base; c.fillRect(0, 0, S, S);
    blotches(c, S, R, shade(base, -0.25), 35, 15, 70, 0.12); blotches(c, S, R, shade(base, 0.3), 20, 10, 40, 0.15);
    if (o.cracks !== false) { seam(c, 2, shade(base, -0.5)); c.globalAlpha = .5; for (let i = 0; i < 3; i++) { let x = R() * S, y = R() * S; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 4; k++) { x += (R() - .5) * 40; y += 12 + R() * 15; c.lineTo(x, y); } c.stroke(); } c.globalAlpha = 1; }
  },
  roof(c, S, R, o) {
    const base = o.color || '#b94e32', rows = o.rows || 8, h = S / rows;
    for (let i = 0; i < rows; i++) for (let k = -1; k < 7; k++) { const w = S / 6, x = k * w + (i % 2) * w / 2;
      c.fillStyle = shade(base, (R() - 0.5) * 0.2); c.beginPath(); c.moveTo(x, i * h); c.lineTo(x + w, i * h); c.lineTo(x + w, i * h + h * .7); c.quadraticCurveTo(x + w / 2, i * h + h * 1.15, x, i * h + h * .7); c.closePath(); c.fill();
      seam(c, 3, shade(base, -0.55)); c.stroke(); }
  },
  grass(c, S, R, o) {
    const base = o.color || '#6aa84f'; c.fillStyle = base; c.fillRect(0, 0, S, S);
    blotches(c, S, R, shade(base, -0.25), 30, 30, 90, 0.18); blotches(c, S, R, shade(base, 0.2), 25, 20, 60, 0.15);
    c.strokeStyle = shade(base, -0.35); c.lineWidth = 2; c.globalAlpha = .45;
    for (let i = 0; i < 260; i++) { const x = R() * S, y = R() * S; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (R() - .5) * 6, y - 6 - R() * 8); c.stroke(); } c.globalAlpha = 1;
  },
  dirt(c, S, R, o) {
    const base = o.color || '#b08a5f'; c.fillStyle = base; c.fillRect(0, 0, S, S);
    blotches(c, S, R, shade(base, -0.2), 40, 15, 60, 0.18); specks(c, S, R, shade(base, -0.45), 220, 4); specks(c, S, R, shade(base, 0.35), 120, 3);
  },
  sand(c, S, R, o) {
    const base = o.color || '#e3c58b'; c.fillStyle = base; c.fillRect(0, 0, S, S);
    c.strokeStyle = shade(base, -0.15); c.lineWidth = 3; c.globalAlpha = .5;
    for (let i = 0; i < 9; i++) { const y = (i + R() * .5) * S / 9; c.beginPath(); c.moveTo(0, y); for (let x = 0; x <= S; x += 32) c.lineTo(x, y + Math.sin(x / 40 + i) * 6); c.stroke(); }
    c.globalAlpha = 1; specks(c, S, R, shade(base, -0.3), 150, 2);
  },
  marble(c, S, R, o) {
    const base = o.color || '#ece6da'; c.fillStyle = base; c.fillRect(0, 0, S, S); blotches(c, S, R, shade(base, -0.08), 20, 30, 80, .3);
    c.strokeStyle = shade(base, -0.3); c.globalAlpha = .4; c.lineWidth = 2;
    for (let i = 0; i < 6; i++) { let x = R() * S, y = 0; c.beginPath(); c.moveTo(x, y); while (y < S) { x += (R() - .5) * 50; y += 30; c.lineTo(x, y); } c.stroke(); } c.globalAlpha = 1;
    if (o.blocks) { seam(c, 4, shade(base, -0.45)); c.strokeRect(2, 2, S - 4, S - 4); }
  },
  bark(c, S, R, o) {
    const base = o.color || '#7a5536'; c.fillStyle = base; c.fillRect(0, 0, S, S); seam(c, 4, shade(base, -0.45));
    for (let i = 0; i < 14; i++) { const x = R() * S; c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + 20, S * .3, x - 20, S * .6, x + 6, S); c.stroke(); }
  },
  leaves(c, S, R, o) {
    const base = o.color || '#4f8f3a'; c.fillStyle = base; c.fillRect(0, 0, S, S);
    for (let i = 0; i < 140; i++) { const x = R() * S, y = R() * S, r = 14 + R() * 18; c.fillStyle = shade(base, (R() - 0.55) * 0.35);
      for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) { c.beginPath(); c.ellipse(x + dx, y + dy, r, r * .7, R() * 3, 0, 7); c.fill(); } }
  },
  water(c, S, R, o) {
    const base = o.color || '#3f8fc6'; c.fillStyle = base; c.fillRect(0, 0, S, S); c.strokeStyle = shade(base, 0.45); c.lineWidth = 4; c.lineCap = 'round';
    for (let i = 0; i < 30; i++) { const x = R() * S, y = R() * S, w = 20 + R() * 40; c.globalAlpha = .6; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x + w / 2, y - 6, x + w, y); c.stroke(); }
    c.globalAlpha = 1;
  },
  metal(c, S, R, o) {
    const base = o.color || '#6f7479'; c.fillStyle = base; c.fillRect(0, 0, S, S); blotches(c, S, R, shade(base, -0.3), 25, 10, 40, .2);
    c.fillStyle = shade(base, -0.5); for (let x = 32; x < S; x += 128) for (let y = 32; y < S; y += 128) { c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); }
  },
  snow(c, S, R, o) { const base = o.color || '#f3f6fb'; c.fillStyle = base; c.fillRect(0, 0, S, S); blotches(c, S, R, '#b9c8e6', 25, 30, 90, .2); },
  fabric(c, S, R, o) {
    const base = o.color || '#c0392b'; c.fillStyle = base; c.fillRect(0, 0, S, S);
    if (o.stripe) { c.fillStyle = o.stripe; for (let x = 0; x < S; x += S / 4) c.fillRect(x, 0, S / 8, S); }
    blotches(c, S, R, shade(base, -0.3), 12, 30, 90, .15);
  },
  flat(c, S, R, o) { c.fillStyle = o.color || '#cccccc'; c.fillRect(0, 0, S, S); blotches(c, S, R, shade(o.color || '#cccccc', -0.2), 15, 30, 90, 0.1); },
};

// Diegetic text panel (sign / carved message). Text reads correctly on the +Z face of a box or a plane facing the camera.
export function signCanvas(text, o = {}) {
  const W = o.w || 1024, H = o.h || 512, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d');
  const R = rng(o.seed || 7);
  if (o.style === 'carved') { PAINTERS.stone(c, W, R, { color: o.color || '#a89d8c', rows: 3 }); }
  else if (o.style === 'paper') { c.fillStyle = o.color || '#f1e3c2'; c.fillRect(0, 0, W, H); blotches(c, W, R, '#b49766', 20, 20, 60, .12); }
  else { PAINTERS.planks(c, Math.max(W, H), R, { color: o.color || '#c49a5a', rows: 3 }); }
  c.strokeStyle = '#2a1d1a'; c.lineWidth = 14; c.strokeRect(7, 7, W - 14, H - 14);
  const lines = String(text).split('\n'); let fs = o.size || Math.min(H / (lines.length * 1.3), 160);
  c.font = `900 ${fs}px ${o.font || '"Trebuchet MS", "Arial Black", sans-serif'}`; c.textAlign = 'center'; c.textBaseline = 'middle';
  while (Math.max(...lines.map(l => c.measureText(l).width)) > W * .86 && fs > 20) { fs -= 4; c.font = `900 ${fs}px ${o.font || '"Trebuchet MS", "Arial Black", sans-serif'}`; }
  lines.forEach((l, i) => { const y = H / 2 + (i - (lines.length - 1) / 2) * fs * 1.15;
    if (o.style === 'carved') { c.fillStyle = 'rgba(255,255,255,.35)'; c.fillText(l, W / 2 + 3, y + 3); c.fillStyle = '#3a2f28'; c.fillText(l, W / 2, y); }
    else { c.fillStyle = o.ink || '#2a1d1a'; c.fillText(l, W / 2, y); } });
  return cv;
}

// Soft painted cloud (alpha), used on billboards.
export function cloudCanvas(seed = 1, tint = '#ffffff') {
  const W = 512, H = 256, cv = document.createElement('canvas'); cv.width = W; cv.height = H; const c = cv.getContext('2d'), R = rng(seed);
  const puffs = []; for (let i = 0; i < 9; i++) puffs.push([90 + R() * 330, 120 + R() * 50 - (i % 3) * 25, 45 + R() * 45]);
  c.fillStyle = shade(tint, -0.18); for (const [x, y, r] of puffs) { c.beginPath(); c.arc(x, y + 14, r, 0, 7); c.fill(); }
  c.fillStyle = tint; for (const [x, y, r] of puffs) { c.beginPath(); c.arc(x - 6, y, r * .92, 0, 7); c.fill(); }
  c.fillRect(80, 160, 360, 30); return cv;
}

export function paintCanvas(name, opts = {}, size = 512) {
  const cv = document.createElement('canvas'); cv.width = cv.height = size; const c = cv.getContext('2d');
  (PAINTERS[name] || PAINTERS.flat)(c, size, rng(opts.seed || 3), opts); return cv;
}
