// cast.js — flat 2D bean-head characters drawn on canvas "cards".
// Design canvas 600x1000, soles at y=975, centre x=300. Card = 1.35 m x 2.25 m, so 1 design unit = 0.00225 m.
// drawCharacter(ctx, who, opts) — who = outfit object (see OUTFIT_DEFAULT), opts = pose/face/etc.
import { shade } from './paint.js';

export const INK = '#241726';
export const DESIGN = { W: 600, H: 1000, SOLE: 975, UNIT: 0.00225, CARD_W: 1.35, CARD_H: 2.25 };
const LW = 7;           // outline width
const LIMB = 13;        // stick limb width

export const OUTFIT_DEFAULT = {
  skin: '#f1c7a0', hair: { style: 'short', color: '#4a2f22' }, top: { style: 'shirt', color: '#3f7fbf' },
  pants: '#4b4a5a', shoes: '#3b2a22', hat: null, beard: null, extras: [], build: 'normal',
};

// Proportions per build (design units)
const BUILDS = {
  normal: { hw: 230, leg: 300, torso: 190, sw: 118, hipW: 128, flare: 0 },
  stout:  { hw: 236, leg: 270, torso: 200, sw: 140, hipW: 170, flare: 0 },
  thin:   { hw: 220, leg: 320, torso: 200, sw: 100, hipW: 104, flare: 0 },
  kid:    { hw: 214, leg: 170, torso: 130, sw: 92, hipW: 100, flare: 0 },
  tall:   { hw: 226, leg: 350, torso: 215, sw: 120, hipW: 124, flare: 0 },
};

// Arm poses: [upperDeg, lowerDeg relative] measured from straight down, + = outward. [screenLeftArm, screenRightArm]
export const ARMS = {
  hang:   [[10, 4], [10, 4]],
  point:  [[10, 4], [92, -4]],
  pointL: [[92, -4], [10, 4]],
  wave:   [[10, 4], [145, 25]],
  up:     [[160, 8], [160, 8]],
  hip:    [[48, -105], [48, -105]],
  cross:  [[-8, -112], [-8, -112]],
  reach:  [[10, 4], [75, 10]],
  lift:   [[150, -40], [150, -40]],
  cheek:  [[10, 4], [18, -152]],
  temple: [[10, 4], [40, -158]],
  thumb:  [[10, 4], [55, -95]],
  shrug:  [[55, 85], [55, 85]],
  hold:   [[22, -95], [22, -95]],
  holdR:  [[10, 4], [25, -85]],
  belly:  [[28, -122], [28, -122]],
  shield: [[35, -70], [20, -40]],
  spear:  [[10, 4], [35, -60]],
  facepalm: [[10, 4], [12, -165]],
  run:    [[-35, -70], [35, -70]],
  cheer:  [[140, -30], [140, -30]],
  dig:    [[30, -60], [40, -70]],
};

// Expressions: eyes / brows / mouth parts
export const FACE = {
  neutral:   { eyes: 'dot', brows: 'flat', mouth: 'smallsmile' },
  happy:     { eyes: 'dot', brows: 'up', mouth: 'smile' },
  laugh:     { eyes: 'happy', brows: 'up', mouth: 'openbig' },
  grin:      { eyes: 'dot', brows: 'up', mouth: 'grin' },
  sad:       { eyes: 'dot', brows: 'worried', mouth: 'frown' },
  cry:       { eyes: 'closed', brows: 'worried', mouth: 'wavy', tears: true },
  angry:     { eyes: 'dot', brows: 'angry', mouth: 'grit' },
  shout:     { eyes: 'dot', brows: 'angry', mouth: 'openbig' },
  surprised: { eyes: 'big', brows: 'high', mouth: 'o' },
  shock:     { eyes: 'tiny', brows: 'high', mouth: 'opentall' },
  scared:    { eyes: 'big', brows: 'worried', mouth: 'wavy' },
  worried:   { eyes: 'dot', brows: 'worried', mouth: 'flat' },
  smug:      { eyes: 'half', brows: 'oneup', mouth: 'smirk' },
  determined:{ eyes: 'dot', brows: 'angrysoft', mouth: 'flat' },
  stubborn:  { eyes: 'half', brows: 'angrysoft', mouth: 'pout' },
  squint:    { eyes: 'squint', brows: 'angrysoft', mouth: 'flat' },
  sleepy:    { eyes: 'closed', brows: 'flat', mouth: 'flat' },
  snore:     { eyes: 'closed', brows: 'flat', mouth: 'osmall' },
  dizzy:     { eyes: 'x', brows: 'flat', mouth: 'wavy' },
  love:      { eyes: 'happy', brows: 'up', mouth: 'smile' },
  confused:  { eyes: 'dot', brows: 'oneup', mouth: 'wavy' },
  talk:      { eyes: 'dot', brows: 'flat', mouth: 'talk' },
};

const rad = d => d * Math.PI / 180;
function armPts(sx, sy, side, a1, a2, up = 112, lo = 102) {
  const d1 = rad(a1), d2 = rad(a1 + a2), s = side; // side -1 = screen left, +1 = screen right
  const ex = sx + s * Math.sin(d1) * up, ey = sy + Math.cos(d1) * up;
  return [[sx, sy], [ex, ey], [ex + s * Math.sin(d2) * lo, ey + Math.cos(d2) * lo]];
}
function stick(c, pts, w = LIMB, col = INK) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath(); c.moveTo(...pts[0]); for (const p of pts.slice(1)) c.lineTo(...p); c.stroke(); }
function dot(c, x, y, r, col = INK) { c.fillStyle = col; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); }
function fillStroke(c, fill, w = LW) { c.fillStyle = fill; c.fill(); c.strokeStyle = INK; c.lineWidth = w; c.lineJoin = 'round'; c.stroke(); }
function shadeClip(c, pathFn, col, ox, oy, rx, ry) { // inner painted shadow (lower/left) clipped to the shape
  c.save(); pathFn(); c.clip(); c.fillStyle = col; c.globalAlpha = .55; c.beginPath(); c.ellipse(ox, oy, rx, ry, 0, 0, 7); c.fill(); c.restore();
}

function beanPath(c, cx, cy, w, h) {
  c.beginPath(); c.moveTo(cx, cy - h);
  c.bezierCurveTo(cx + .62 * w, cy - h, cx + w, cy - .62 * h, cx + .98 * w, cy - .05 * h);
  c.bezierCurveTo(cx + .96 * w, cy + .55 * h, cx + .55 * w, cy + h, cx, cy + h);
  c.bezierCurveTo(cx - .55 * w, cy + h, cx - .96 * w, cy + .55 * h, cx - .98 * w, cy - .05 * h);
  c.bezierCurveTo(cx - w, cy - .62 * h, cx - .62 * w, cy - h, cx, cy - h); c.closePath();
}

// ---------- legs ----------
function legs(c, cx, hipY, B, o, who) {
  const L = B.leg, hx = B.hipW * 0.22, ph = (o.phase || 0) * Math.PI * 2, mode = o.legs || 'stand';
  const foot = (x, y, flip = 1) => { c.beginPath(); c.ellipse(x + flip * 9, y - 9, 26, 15, 0, 0, 7); fillStroke(c, who.shoes || '#3b2a22', 6); };
  const leg = (side, a1, a2) => { // a1 hip angle (deg, + forward=outward), a2 knee bend
    const up = L * .52, lo = L * .5, d1 = rad(a1), d2 = rad(a1 - a2);
    const hx0 = cx + side * hx, kx = hx0 + Math.sin(d1) * up * side * .6, ky = hipY + Math.cos(d1) * up;
    const fx = kx + Math.sin(d2) * lo * side * .6, fy = ky + Math.cos(d2) * lo;
    stick(c, [[hx0, hipY], [kx, ky], [fx, fy]]); foot(fx, fy + 4, side);
  };
  if (mode === 'walk' || mode === 'run') {
    const amp = mode === 'run' ? 34 : 22, s = Math.sin(ph), lift = mode === 'run' ? 40 : 22;
    for (const side of [-1, 1]) { const sw = s * side, up = Math.max(0, -Math.cos(ph + (side > 0 ? Math.PI : 0)));
      leg(side, 6 + sw * amp, up * lift + (mode === 'run' ? 18 : 4)); }
  } else if (mode === 'sit') {
    for (const side of [-1, 1]) { const hx0 = cx + side * hx; stick(c, [[hx0, hipY], [hx0 + side * 34, hipY + 40], [hx0 + side * 38, hipY + L * .55]]); foot(hx0 + side * 38, hipY + L * .55 + 4, side); }
  } else if (mode === 'kneel') {
    leg(-1, 8, 0); const hx0 = cx + hx; stick(c, [[hx0, hipY], [hx0 + 20, hipY + L * .5], [hx0 + 12, hipY + L * .92]]); foot(hx0 + 14, hipY + L * .97, 1);
  } else if (mode === 'jump') { leg(-1, 40, 80); leg(1, 40, 80); }
  else if (mode === 'wide') { leg(-1, 16, 0); leg(1, 16, 0); }
  else if (mode === 'tiptoe') { leg(-1, 4, 0); leg(1, 4, 0); }
  else { leg(-1, 4, 0); leg(1, 4, 0); }
}

// ---------- torso & clothes ----------
function torsoPath(c, cx, shY, hipY, B, style) {
  const sw = B.sw / 2, hw = B.hipW / 2, ext = style === 'dress' || style === 'robe' ? 130 : style === 'tunic' || style === 'coat' ? 55 : 14;
  const bw = style === 'dress' || style === 'robe' ? hw + 46 : style === 'tunic' || style === 'coat' ? hw + 14 : hw;
  return () => { c.beginPath(); c.moveTo(cx - sw + 8, shY); c.quadraticCurveTo(cx - sw - 8, shY + 4, cx - sw - 6, shY + 30);
    c.lineTo(cx - bw, hipY + ext); c.quadraticCurveTo(cx, hipY + ext + 14, cx + bw, hipY + ext);
    c.lineTo(cx + sw + 6, shY + 30); c.quadraticCurveTo(cx + sw + 8, shY + 4, cx + sw - 8, shY); c.closePath(); };
}
function torso(c, cx, shY, hipY, B, who) {
  const t = who.top || {}, style = t.style || 'shirt', col = t.color || '#3f7fbf';
  if ((who.extras || []).includes('cape')) { c.beginPath(); c.moveTo(cx - B.sw / 2, shY + 6); c.lineTo(cx - B.sw / 2 - 40, hipY + 150); c.lineTo(cx + B.sw / 2 + 40, hipY + 150); c.lineTo(cx + B.sw / 2, shY + 6); c.closePath(); fillStroke(c, who.capeColor || '#b0302a'); }
  const p = torsoPath(c, cx, shY, hipY, B, style); p(); fillStroke(c, col);
  shadeClip(c, p, shade(col, -0.35), cx - B.sw * .55, hipY + 40, B.sw * .45, 260);
  c.strokeStyle = INK; c.lineWidth = 4; c.lineCap = 'round';
  if (style === 'armor') { c.fillStyle = shade(col, .25); c.beginPath(); c.roundRect(cx - B.sw / 2 + 10, shY + 20, B.sw - 20, 80, 16); c.fill(); c.stroke();
    for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(cx - B.sw / 2 + 4, hipY - 50 + i * 22); c.lineTo(cx + B.sw / 2 - 4, hipY - 50 + i * 22); c.stroke(); } }
  if (style === 'coat' || style === 'robe') { c.beginPath(); c.moveTo(cx, shY + 12); c.lineTo(cx, hipY + 60); c.stroke(); for (let i = 0; i < 3; i++) dot(c, cx + 12, shY + 50 + i * 45, 5); }
  if (style === 'shirt') { c.beginPath(); c.moveTo(cx - 22, shY + 2); c.lineTo(cx, shY + 30); c.lineTo(cx + 22, shY + 2); c.stroke(); }
  if (style === 'vest') { c.fillStyle = t.inner || '#f0e6d0'; c.beginPath(); c.moveTo(cx - 20, shY + 4); c.lineTo(cx, shY + 80); c.lineTo(cx + 20, shY + 4); c.closePath(); c.fill(); c.stroke(); }
  if (style === 'tunic' || (who.extras || []).includes('belt')) { c.fillStyle = who.beltColor || '#5b3a24'; c.fillRect(cx - B.hipW / 2 - 6, hipY - 18, B.hipW + 12, 20); c.strokeRect(cx - B.hipW / 2 - 6, hipY - 18, B.hipW + 12, 20); c.fillStyle = '#e0b84a'; c.fillRect(cx - 12, hipY - 20, 24, 24); c.strokeRect(cx - 12, hipY - 20, 24, 24); }
  if ((who.extras || []).includes('apron')) { c.beginPath(); c.roundRect(cx - B.hipW / 2 + 6, shY + 50, B.hipW - 12, hipY - shY + 30, 14); fillStroke(c, who.apronColor || '#f4efe4', 5); }
  if ((who.extras || []).includes('tie')) { c.beginPath(); c.moveTo(cx, shY + 14); c.lineTo(cx - 12, shY + 30); c.lineTo(cx - 6, shY + 110); c.lineTo(cx, shY + 124); c.lineTo(cx + 6, shY + 110); c.lineTo(cx + 12, shY + 30); c.closePath(); fillStroke(c, who.tieColor || '#c0392b', 4); }
  if ((who.extras || []).includes('scarf')) { c.beginPath(); c.roundRect(cx - B.sw / 2, shY - 8, B.sw, 30, 14); fillStroke(c, who.scarfColor || '#d35400', 5); }
  if ((who.extras || []).includes('badge')) { dot(c, cx + 30, shY + 50, 13, '#f1c40f'); c.lineWidth = 3; c.stroke(); }
}

// ---------- head ----------
function hairBack(c, cx, cy, w, h, hair) {
  if (!hair) return; const col = hair.color || '#4a2f22';
  if (hair.style === 'long' || hair.style === 'pony') { c.beginPath(); c.moveTo(cx - w * 1.02, cy - h * .2); c.quadraticCurveTo(cx - w * 1.18, cy + h * 1.3, cx - w * .5, cy + h * 1.45); c.lineTo(cx + w * .5, cy + h * 1.45); c.quadraticCurveTo(cx + w * 1.18, cy + h * 1.3, cx + w * 1.02, cy - h * .2); c.closePath(); fillStroke(c, col); }
  if (hair.style === 'bun') { c.beginPath(); c.arc(cx, cy - h * 1.05, w * .34, 0, 7); fillStroke(c, col); }
}
function hairFront(c, cx, cy, w, h, hair) {
  if (!hair || hair.style === 'bald') return; const col = hair.color || '#4a2f22';
  if (hair.style === 'sides') { for (const s of [-1, 1]) { c.beginPath(); c.moveTo(cx + s * w * .97, cy - h * .45); c.quadraticCurveTo(cx + s * w * 1.12, cy - h * .3, cx + s * w * 1.0, cy - h * .12); c.quadraticCurveTo(cx + s * w * .86, cy - h * .3, cx + s * w * .9, cy - h * .48); c.closePath(); fillStroke(c, col, 5); } return; }
  c.beginPath(); c.moveTo(cx - w * .99, cy - h * .02);
  c.bezierCurveTo(cx - w * 1.04, cy - h * .9, cx - w * .5, cy - h * 1.12, cx, cy - h * 1.1);
  c.bezierCurveTo(cx + w * .5, cy - h * 1.12, cx + w * 1.04, cy - h * .9, cx + w * .99, cy - h * .02);
  if (hair.style === 'spiky') { for (let i = 6; i >= 0; i--) { const x = cx - w + (2 * w * i) / 6; c.lineTo(x + w / 6, cy - h * .62); c.lineTo(x, cy - h * .45); } }
  else if (hair.style === 'curly') { for (let i = 5; i >= 0; i--) { const x = cx - w + (2 * w * i) / 5; c.quadraticCurveTo(x + w / 5, cy - h * .3, x, cy - h * .5); } }
  else { c.quadraticCurveTo(cx + w * .8, cy - h * .5, cx + w * .35, cy - h * .58); c.quadraticCurveTo(cx - w * .1, cy - h * .48, cx - w * .45, cy - h * .62); c.quadraticCurveTo(cx - w * .85, cy - h * .55, cx - w * .99, cy - h * .02); }
  c.closePath(); fillStroke(c, col);
  if (hair.style === 'pony') { c.beginPath(); c.ellipse(cx + w * 1.05, cy - h * .2, w * .2, h * .5, -.4, 0, 7); fillStroke(c, col); }
}
function beard(c, cx, cy, w, h, b) {
  if (!b) return; const col = b.color || '#4a2f22', type = b.type || b;
  if (type === 'full') { c.beginPath(); c.moveTo(cx - w * .92, cy + h * .05); c.quadraticCurveTo(cx - w * .9, cy + h * 1.45, cx, cy + h * 1.5); c.quadraticCurveTo(cx + w * .9, cy + h * 1.45, cx + w * .92, cy + h * .05); c.quadraticCurveTo(cx, cy + h * .62, cx - w * .92, cy + h * .05); fillStroke(c, col); }
  if (type === 'mustache' || type === 'full') { c.beginPath(); c.moveTo(cx, cy + h * .32); c.quadraticCurveTo(cx - w * .3, cy + h * .22, cx - w * .45, cy + h * .44); c.quadraticCurveTo(cx - w * .2, cy + h * .42, cx, cy + h * .4); c.quadraticCurveTo(cx + w * .2, cy + h * .42, cx + w * .45, cy + h * .44); c.quadraticCurveTo(cx + w * .3, cy + h * .22, cx, cy + h * .32); fillStroke(c, col, 5); }
  if (type === 'goatee') { c.beginPath(); c.ellipse(cx, cy + h * .86, w * .16, h * .16, 0, 0, 7); fillStroke(c, col, 5); }
}
function eyes(c, cx, cy, w, h, kind, look) {
  const ex = w * .27, ey = cy - h * .02, lx = (look?.[0] || 0) * 7, ly = (look?.[1] || 0) * 6;
  for (const s of [-1, 1]) { const x = cx + s * ex + lx, y = ey + ly; c.strokeStyle = INK; c.lineCap = 'round'; c.lineWidth = 7;
    switch (kind) {
      case 'big': c.beginPath(); c.ellipse(x, y, 16, 21, 0, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = 5; c.stroke(); dot(c, x + lx * .3, y + 2, 8); break;
      case 'tiny': dot(c, x, y, 5); break;
      case 'happy': c.beginPath(); c.arc(x, y + 6, 13, Math.PI * 1.1, Math.PI * 1.9); c.stroke(); break;
      case 'closed': c.beginPath(); c.arc(x, y - 2, 13, Math.PI * .15, Math.PI * .85); c.stroke(); break;
      case 'half': c.beginPath(); c.ellipse(x, y + 3, 10, 9, 0, 0, Math.PI); c.fillStyle = INK; c.fill(); c.beginPath(); c.moveTo(x - 14, y + 1); c.lineTo(x + 14, y + 1); c.stroke(); break;
      case 'squint': c.beginPath(); c.moveTo(x - 13, y); c.lineTo(x + 13, y); c.stroke(); break;
      case 'x': c.lineWidth = 6; c.beginPath(); c.moveTo(x - 10, y - 10); c.lineTo(x + 10, y + 10); c.moveTo(x + 10, y - 10); c.lineTo(x - 10, y + 10); c.stroke(); break;
      default: c.fillStyle = INK; c.beginPath(); c.ellipse(x, y, 10, 14, 0, 0, 7); c.fill();
    } }
}
function brows(c, cx, cy, w, h, kind) {
  const ex = w * .27, y0 = cy - h * .3; c.strokeStyle = INK; c.lineWidth = 7; c.lineCap = 'round';
  const br = (s, inY, outY) => { c.beginPath(); c.moveTo(cx + s * (ex - 17), y0 + inY); c.lineTo(cx + s * (ex + 17), y0 + outY); c.stroke(); };
  for (const s of [-1, 1]) switch (kind) {
    case 'angry': br(s, 14, -6); break; case 'angrysoft': br(s, 7, -3); break;
    case 'worried': br(s, -10, 6); break; case 'high': br(s, -18, -18); break; case 'up': br(s, -6, -8); break;
    case 'oneup': br(s, s > 0 ? -16 : 2, s > 0 ? -12 : 2); break; default: br(s, 0, 0);
  }
}
function mouth(c, cx, cy, w, h, kind, f) {
  const y = cy + h * .45; c.strokeStyle = INK; c.lineWidth = 7; c.lineCap = 'round'; c.lineJoin = 'round';
  const dark = () => { c.fillStyle = '#5a1d2a'; c.fill(); c.stroke(); };
  switch (kind) {
    case 'smile': c.beginPath(); c.arc(cx, y - 18, 30, Math.PI * .2, Math.PI * .8); c.stroke(); break;
    case 'smallsmile': c.beginPath(); c.arc(cx, y - 12, 18, Math.PI * .25, Math.PI * .75); c.stroke(); break;
    case 'frown': c.beginPath(); c.arc(cx, y + 16, 22, Math.PI * 1.2, Math.PI * 1.8); c.stroke(); break;
    case 'flat': c.beginPath(); c.moveTo(cx - 16, y); c.lineTo(cx + 16, y); c.stroke(); break;
    case 'o': c.beginPath(); c.ellipse(cx, y + 2, 13, 17, 0, 0, 7); dark(); break;
    case 'osmall': c.beginPath(); c.ellipse(cx, y, 8, 10, 0, 0, 7); dark(); break;
    case 'opentall': c.beginPath(); c.ellipse(cx, y + 8, 17, 30, 0, 0, 7); dark(); break;
    case 'openbig': c.beginPath(); c.moveTo(cx - 36, y - 10); c.quadraticCurveTo(cx, y - 2, cx + 36, y - 10); c.quadraticCurveTo(cx + 30, y + 42, cx, y + 44); c.quadraticCurveTo(cx - 30, y + 42, cx - 36, y - 10); dark();
      c.fillStyle = '#e0707a'; c.beginPath(); c.ellipse(cx, y + 30, 16, 9, 0, 0, 7); c.fill(); break;
    case 'grin': c.beginPath(); c.moveTo(cx - 34, y - 8); c.quadraticCurveTo(cx, y + 34, cx + 34, y - 8); c.closePath(); c.fillStyle = '#fff'; c.fill(); c.stroke(); c.lineWidth = 3; c.beginPath(); c.moveTo(cx - 30, y + 2); c.lineTo(cx + 30, y + 2); c.stroke(); break;
    case 'grit': c.beginPath(); c.roundRect(cx - 26, y - 10, 52, 22, 6); c.fillStyle = '#fff'; c.fill(); c.stroke(); c.lineWidth = 3; c.beginPath(); c.moveTo(cx - 26, y + 1); c.lineTo(cx + 26, y + 1); for (let i = -1; i <= 1; i++) { c.moveTo(cx + i * 13, y - 10); c.lineTo(cx + i * 13, y + 12); } c.stroke(); break;
    case 'wavy': c.beginPath(); c.moveTo(cx - 24, y); for (let i = 1; i <= 4; i++) c.lineTo(cx - 24 + i * 12, y + (i % 2 ? -6 : 6)); c.stroke(); break;
    case 'smirk': c.beginPath(); c.moveTo(cx - 18, y + 2); c.quadraticCurveTo(cx + 6, y + 8, cx + 24, y - 8); c.stroke(); break;
    case 'pout': c.beginPath(); c.arc(cx, y + 12, 14, Math.PI * 1.15, Math.PI * 1.85); c.stroke(); break;
    case 'talk': { const open = 4 + 14 * Math.abs(Math.sin((f || 0) * 0.9)); c.beginPath(); c.ellipse(cx, y + 2, 18, open, 0, 0, 7); dark(); break; }
    default: c.beginPath(); c.arc(cx, y - 12, 18, Math.PI * .25, Math.PI * .75); c.stroke();
  }
}
function hat(c, cx, cy, w, h, hat) {
  if (!hat) return; const type = hat.type || hat, col = hat.color || '#5b3a24', top = cy - h;
  const brim = (bw, y, bh = 16) => { c.beginPath(); c.ellipse(cx, y, bw, bh, 0, 0, 7); fillStroke(c, shade(col, -0.1)); };
  switch (type) {
    case 'cap': c.beginPath(); c.moveTo(cx - w * .95, cy - h * .42); c.bezierCurveTo(cx - w * .95, top - 40, cx + w * .95, top - 40, cx + w * .95, cy - h * .42); c.closePath(); fillStroke(c, col);
      c.beginPath(); c.moveTo(cx + w * .2, cy - h * .45); c.quadraticCurveTo(cx + w * 1.3, cy - h * .5, cx + w * 1.4, cy - h * .32); c.lineTo(cx + w * .2, cy - h * .36); c.closePath(); fillStroke(c, shade(col, -0.2)); break;
    case 'top': brim(w * 1.05, cy - h * .62); c.beginPath(); c.roundRect(cx - w * .62, top - 150, w * 1.24, 175, 10); fillStroke(c, col); c.fillStyle = hat.band || '#8e2b2b'; c.fillRect(cx - w * .62 + 4, top - 4, w * 1.24 - 8, 22); break;
    case 'bowler': brim(w * 1.02, cy - h * .6, 14); c.beginPath(); c.arc(cx, cy - h * .62, w * .75, Math.PI, 0); c.closePath(); fillStroke(c, col); break;
    case 'straw': brim(w * 1.45, cy - h * .6, 22); c.beginPath(); c.arc(cx, cy - h * .64, w * .62, Math.PI, 0); c.closePath(); fillStroke(c, col); c.fillStyle = hat.band || '#b0302a'; c.fillRect(cx - w * .62, cy - h * .74, w * 1.24, 16); break;
    case 'helmet': c.beginPath(); c.moveTo(cx - w * 1.02, cy - h * .15); c.bezierCurveTo(cx - w * 1.1, top - 55, cx + w * 1.1, top - 55, cx + w * 1.02, cy - h * .15); c.lineTo(cx + w * .8, cy - h * .3); c.lineTo(cx - w * .8, cy - h * .3); c.closePath(); fillStroke(c, col);
      if (hat.crest !== false) { c.beginPath(); c.moveTo(cx - w * .7, top - 20); c.quadraticCurveTo(cx, top - 120, cx + w * .7, top - 20); c.quadraticCurveTo(cx, top - 70, cx - w * .7, top - 20); fillStroke(c, hat.crest || '#c0392b'); } break;
    case 'crown': c.beginPath(); c.moveTo(cx - w * .7, cy - h * .55); for (let i = 0; i <= 4; i++) { c.lineTo(cx - w * .7 + i * w * .35 - w * .175, top - (i % 2 ? 20 : 75)); } c.lineTo(cx + w * .7, cy - h * .55); c.closePath(); fillStroke(c, hat.color || '#f1c40f'); dot(c, cx, cy - h * .7, 10, '#c0392b'); break;
    case 'hood': c.beginPath(); c.moveTo(cx - w * 1.15, cy + h * .9); c.bezierCurveTo(cx - w * 1.35, top - 90, cx + w * 1.35, top - 90, cx + w * 1.15, cy + h * .9); c.lineTo(cx + w * .92, cy + h * .5); c.bezierCurveTo(cx + w * 1.0, top - 30, cx - w * 1.0, top - 30, cx - w * .92, cy + h * .5); c.closePath(); fillStroke(c, col); break;
    case 'chef': c.beginPath(); c.roundRect(cx - w * .65, cy - h * .9, w * 1.3, 70, 8); fillStroke(c, '#fafafa'); for (const dx of [-.45, 0, .45]) { c.beginPath(); c.arc(cx + dx * w, top - 40, w * .38, 0, 7); fillStroke(c, '#fafafa'); } break;
    case 'wizard': c.beginPath(); c.moveTo(cx - w * .8, cy - h * .6); c.quadraticCurveTo(cx + w * .1, top - 160, cx + w * .5, top - 230); c.quadraticCurveTo(cx + w * .3, top - 100, cx + w * .8, cy - h * .6); c.closePath(); fillStroke(c, col); brim(w * 1.2, cy - h * .6, 18); break;
    case 'hardhat': c.beginPath(); c.arc(cx, cy - h * .5, w * .9, Math.PI, 0); c.closePath(); fillStroke(c, hat.color || '#f1c40f'); brim(w * 1.05, cy - h * .5, 12); break;
    case 'bandana': c.beginPath(); c.moveTo(cx - w * .98, cy - h * .35); c.bezierCurveTo(cx - w, top - 15, cx + w, top - 15, cx + w * .98, cy - h * .35); c.closePath(); fillStroke(c, col); break;
  }
}
function headGear(c, cx, cy, w, h, who) {
  if ((who.extras || []).includes('glasses')) { c.strokeStyle = INK; c.lineWidth = 5; for (const s of [-1, 1]) { c.beginPath(); c.arc(cx + s * w * .27, cy - h * .02, 25, 0, 7); c.stroke(); } c.beginPath(); c.moveTo(cx - w * .27 + 25, cy - h * .05); c.lineTo(cx + w * .27 - 25, cy - h * .05); c.stroke(); }
}
export function headCenter(who, legs) { const B = BUILDS[who.build || 'normal']; const hipY = DESIGN.SOLE - B.leg + (legs === 'sit' ? B.leg * .45 : legs === 'kneel' ? B.leg * .25 : legs === 'jump' ? B.leg * .2 : 0), shY = hipY - B.torso; return { x: 300, y: shY - B.hw * .94 / 2 + 10, w: B.hw, h: B.hw * .94 }; }

// ---------- props held in a hand ----------
export function drawProp(c, kind, x, y, ang = 0, o = {}) {
  c.save(); c.translate(x, y); c.rotate(rad(ang)); c.lineJoin = 'round';
  const R = (x0, y0, w, h, col, r = 4) => { c.beginPath(); c.roundRect(x0, y0, w, h, r); fillStroke(c, col, 5); };
  switch (kind) {
    case 'sword': R(-6, -170, 12, 160, '#d7dde3'); R(-26, -14, 52, 12, '#8a6d2f'); R(-6, -2, 12, 34, '#5b3a24'); break;
    case 'spear': R(-5, -300, 10, 420, '#8a6236', 3); c.beginPath(); c.moveTo(0, -350); c.lineTo(16, -295); c.lineTo(-16, -295); c.closePath(); fillStroke(c, '#c9ced4', 5); break;
    case 'shovel': R(-5, -230, 10, 230, '#8a6236', 3); c.beginPath(); c.moveTo(-28, 0); c.lineTo(28, 0); c.lineTo(22, 60); c.quadraticCurveTo(0, 85, -22, 60); c.closePath(); fillStroke(c, '#9aa1a8', 5); break;
    case 'hammer': R(-5, -130, 10, 140, '#8a6236', 3); R(-30, -160, 60, 34, '#7c8288'); break;
    case 'pickaxe': R(-5, -150, 10, 160, '#8a6236', 3); c.beginPath(); c.moveTo(-70, -130); c.quadraticCurveTo(0, -175, 70, -130); c.quadraticCurveTo(0, -158, -70, -130); fillStroke(c, '#7c8288', 5); break;
    case 'book': R(-40, -30, 80, 60, o.color || '#8e2b2b', 6); c.fillStyle = '#f4efe4'; c.fillRect(-34, -24, 6, 48); break;
    case 'scroll': R(-50, -20, 100, 40, '#efe0bd', 18); c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(-30, -5); c.lineTo(30, -5); c.moveTo(-30, 7); c.lineTo(20, 7); c.stroke(); break;
    case 'mug': R(-22, -30, 44, 56, o.color || '#d9cbb0', 8); c.beginPath(); c.arc(26, -2, 14, -1.4, 1.4); c.lineWidth = 6; c.stroke(); break;
    case 'torch': R(-6, -120, 12, 130, '#6b4a2b', 3); c.beginPath(); c.moveTo(0, -200); c.quadraticCurveTo(40, -140, 0, -118); c.quadraticCurveTo(-40, -140, 0, -200); fillStroke(c, '#f39c12', 5); c.fillStyle = '#ffe08a'; c.beginPath(); c.ellipse(0, -140, 10, 18, 0, 0, 7); c.fill(); break;
    case 'lantern': c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 20); c.stroke(); R(-24, 20, 48, 60, '#ffd36b', 8); break;
    case 'bag': c.beginPath(); c.moveTo(-34, 10); c.quadraticCurveTo(-50, 90, 0, 96); c.quadraticCurveTo(50, 90, 34, 10); c.closePath(); fillStroke(c, o.color || '#b08a5f'); c.font = '900 40px sans-serif'; c.fillStyle = INK; c.textAlign = 'center'; if (o.text) { if (o.mirror) c.scale(-1, 1); c.fillText(o.text, 0, 70); } break;
    case 'flag': R(-5, -260, 10, 270, '#8a6236', 3); c.beginPath(); c.moveTo(5, -255); c.quadraticCurveTo(70, -270, 130, -240); c.lineTo(130, -170); c.quadraticCurveTo(70, -200, 5, -185); c.closePath(); fillStroke(c, o.color || '#c0392b', 5); break;
    case 'sign': R(-6, -40, 12, 120, '#8a6236', 3); R(-110, -150, 220, 120, '#efe0bd', 8); if (o.text) {   // auto-fit: shrink until every line fits the board; a newline makes two lines
        const lines = String(o.text).split(/\n/).slice(0, 2); let sz = o.size || 44; c.fillStyle = INK; c.textAlign = 'center'; c.textBaseline = 'middle';
        const fit = () => { c.font = `900 ${sz}px "Trebuchet MS", sans-serif`; return Math.max(...lines.map(l => c.measureText(l).width)) <= 192 && sz * 1.05 * lines.length <= 108; };
        while (!fit() && sz > 16) sz -= 2;
        if (o.mirror) c.scale(-1, 1);   // a flipped card would mirror the text: flip it back
        lines.forEach((l, i) => c.fillText(l, 0, -90 + (i - (lines.length - 1) / 2) * sz * 1.05)); } break;
    case 'umbrella': R(-4, -200, 8, 210, '#3b2a22', 3); c.beginPath(); c.moveTo(-140, -190); c.quadraticCurveTo(0, -330, 140, -190); c.quadraticCurveTo(70, -215, 0, -190); c.quadraticCurveTo(-70, -215, -140, -190); fillStroke(c, o.color || '#2c3e50', 5); break;
    case 'coin': c.beginPath(); c.arc(0, 0, 22, 0, 7); fillStroke(c, '#f1c40f', 5); break;
    case 'key': c.beginPath(); c.arc(0, -40, 18, 0, 7); fillStroke(c, '#e0b84a', 5); R(-4, -22, 8, 70, '#e0b84a', 2); R(4, 30, 16, 8, '#e0b84a', 2); break;
    case 'letter': R(-50, -34, 100, 68, '#f4efe4', 4); c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.moveTo(-50, -34); c.lineTo(0, 4); c.lineTo(50, -34); c.stroke(); break;
    case 'rod': R(-4, -300, 8, 310, '#8a6236', 3); c.strokeStyle = INK; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -300); c.quadraticCurveTo(60, -200, 70, -60); c.stroke(); break;
    case 'bucket': c.beginPath(); c.moveTo(-36, 10); c.lineTo(36, 10); c.lineTo(28, 80); c.lineTo(-28, 80); c.closePath(); fillStroke(c, o.color || '#8c939a'); c.lineWidth = 4; c.beginPath(); c.arc(0, 10, 36, Math.PI, 0); c.stroke(); break;
  }
  c.restore();
}

/**
 * Draw a character. who = outfit, o = { arms:'hang', legs:'stand', phase, face:'neutral', look:[dx,dy], blink,
 *   prop:'sword', propL:'book', propOpts:{}, f (frame, for talking), tears, headTilt (deg), bob (0..1 head nod) }
 */
export function drawCharacter(c, who0, o = {}) {
  const who = { ...OUTFIT_DEFAULT, ...who0 }, B = BUILDS[who.build || 'normal'];
  const cx = 300, walkBob = (o.legs === 'walk' || o.legs === 'run') ? Math.abs(Math.cos((o.phase || 0) * Math.PI * 2)) * (o.legs === 'run' ? 22 : 12) : 0;
  const sit = o.legs === 'sit' ? B.leg * .45 : o.legs === 'kneel' ? B.leg * .25 : o.legs === 'jump' ? B.leg * .2 : 0;
  const hipY = DESIGN.SOLE - B.leg - walkBob + sit, shY = hipY - B.torso;
  const hw = B.hw / 2, hh = B.hw * .94 / 2, hcx = cx + (o.headX || 0), hcy = shY - hh + 12 + (o.bob || 0) * 14;
  legs(c, cx, hipY, B, o, who);
  if (o.legs === 'sit' || o.legs === 'kneel') { /* legs drawn relative to hip already */ }
  torso(c, cx, shY, hipY, B, who);
  // arms
  const pose = Array.isArray(o.arms) ? o.arms : (ARMS[o.arms || 'hang'] || ARMS.hang),   // arms: a pose name or [[upperL, lowerL], [upperR, lowerR]] degrees (tweened by M.poseAt)
    sx = B.sw / 2 - 6;
  let ph = 0; if (o.arms === 'wave') ph = 18 * Math.sin((o.f || 0) * 0.5);
  if (o.arms === 'run') ph = 30 * Math.sin((o.phase || 0) * Math.PI * 2);
  if (o.arms === 'dig') ph = 20 * Math.sin((o.f || 0) * 0.35);
  const aL = armPts(cx - sx, shY + 22, -1, pose[0][0] + (o.arms === 'run' ? -ph : 0), pose[0][1]);
  const aR = armPts(cx + sx, shY + 22, 1, pose[1][0] + ph, pose[1][1]);
  const handL = aL[2], handR = aR[2];
  if (o.prop && o.prop !== 'sign') drawProp(c, o.prop, handR[0], handR[1], o.propAng ?? 0, { ...(o.propOpts || {}), mirror: o.mirror });
  if (o.propL) drawProp(c, o.propL, handL[0], handL[1], o.propAngL ?? 0, { ...(o.propOptsL || {}), mirror: o.mirror });
  const sleeve = shade((who.top && who.top.color) || '#3f7fbf', -0.05);
  for (const a of [aL, aR]) { stick(c, a); if (who.sleeves !== false) stick(c, [a[0], [a[0][0] + (a[1][0] - a[0][0]) * .45, a[0][1] + (a[1][1] - a[0][1]) * .45]], 30, INK), stick(c, [a[0], [a[0][0] + (a[1][0] - a[0][0]) * .45, a[0][1] + (a[1][1] - a[0][1]) * .45]], 18, sleeve); }
  dot(c, handL[0], handL[1], 12); dot(c, handR[0], handR[1], 12);
  if (o.prop === 'sign') { drawProp(c, 'sign', handR[0], handR[1], o.propAng ?? 0, { ...(o.propOpts || {}), mirror: o.mirror }); dot(c, handL[0], handL[1], 12); dot(c, handR[0], handR[1], 12); }   // signs go in front of the sleeves so their text is never covered
  if (o.arms === 'thumb') { stick(c, [[handR[0], handR[1]], [handR[0], handR[1] - 24]], 9); }
  // head
  c.save(); c.translate(hcx, hcy + hh); c.rotate(rad(o.headTilt || 0)); c.translate(-hcx, -(hcy + hh));
  hairBack(c, hcx, hcy, hw, hh, who.hair);
  if (who.ears !== false) for (const s of [-1, 1]) { c.beginPath(); c.ellipse(hcx + s * hw * .98, hcy + hh * .05, 16, 22, 0, 0, 7); fillStroke(c, who.skin, 6); }
  const hp = () => beanPath(c, hcx, hcy, hw, hh); hp(); fillStroke(c, who.skin);
  // cartoon form shadow: a crescent along the lower-left edge (shade fill, then the lit bean offset up-right on top)
  c.save(); hp(); c.clip(); c.fillStyle = shade(who.skin, -0.16); c.fillRect(hcx - hw * 1.2, hcy - hh * 1.2, hw * 2.4, hh * 2.4);
  c.fillStyle = who.skin; beanPath(c, hcx + hw * .07, hcy - hh * .06, hw * .97, hh * .97); c.fill(); c.restore();
  hp(); c.strokeStyle = INK; c.lineWidth = LW; c.stroke();
  const F = { ...(FACE[o.face || 'neutral'] || FACE.neutral) };
  if (o.blink && !['closed', 'happy', 'x'].includes(F.eyes)) F.eyes = 'closed';
  beard(c, hcx, hcy, hw, hh, who.beard);
  eyes(c, hcx, hcy, hw, hh, F.eyes, o.look); brows(c, hcx, hcy, hw, hh, F.brows); mouth(c, hcx, hcy, hw, hh, F.mouth, o.f);
  if (F.tears || o.tears) { c.fillStyle = '#7fc8ff'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(hcx + s * hw * .32, hcy + hh * .3 + ((o.f || 0) * 3 % 40), 7, 11, 0, 0, 7); c.fill(); } }
  if (o.face === 'love') { c.fillStyle = '#ff7f9a'; c.globalAlpha = .7; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(hcx + s * hw * .55, hcy + hh * .3, 20, 12, 0, 0, 7); c.fill(); } c.globalAlpha = 1; }
  hairFront(c, hcx, hcy, hw, hh, who.hair); hat(c, hcx, hcy, hw, hh, who.hat); headGear(c, hcx, hcy, hw, hh, who);
  c.restore();
}

// ---------- animals & effect cards (drawn on a 400x400 canvas, origin bottom-centre at y=380) ----------
export function drawAnimal(c, kind, o = {}) {
  const cx = 200, by = 380, col = o.color;
  const eyeP = (x, y, r = 9) => { dot(c, x, y, r); };
  switch (kind) {
    case 'frog': { const g = col || '#6cc04a'; c.beginPath(); c.ellipse(cx, by - 70, 120, 75, 0, 0, 7); fillStroke(c, g);
      for (const s of [-1, 1]) { c.beginPath(); c.arc(cx + s * 62, by - 150, 38, 0, 7); fillStroke(c, g); dot(c, cx + s * 62, by - 150, 14); }
      c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.arc(cx, by - 95, 60, .25, Math.PI - .25); c.stroke();
      for (const s of [-1, 1]) { c.beginPath(); c.ellipse(cx + s * 100, by - 8, 40, 14, 0, 0, 7); fillStroke(c, shade(g, -0.15), 5); } break; }
    case 'bird': { const b = col || '#4aa3df'; c.beginPath(); c.ellipse(cx, by - 120, 90, 80, 0, 0, 7); fillStroke(c, b);
      c.beginPath(); c.moveTo(cx + 80, by - 140); c.lineTo(cx + 135, by - 125); c.lineTo(cx + 80, by - 110); c.closePath(); fillStroke(c, '#f39c12', 5);
      eyeP(cx + 40, by - 150); const wing = Math.sin((o.f || 0) * 0.8) * 30; c.beginPath(); c.ellipse(cx - 20, by - 120 - wing * .3, 55, 30, -.3 + wing / 100, 0, 7); fillStroke(c, shade(b, -0.15), 5);
      stick(c, [[cx - 20, by - 45], [cx - 25, by]], 8); stick(c, [[cx + 20, by - 45], [cx + 25, by]], 8); break; }
    case 'chicken': { c.beginPath(); c.ellipse(cx, by - 110, 95, 85, 0, 0, 7); fillStroke(c, col || '#fbfbf5'); c.beginPath(); c.arc(cx + 45, by - 215, 20, 0, 7); fillStroke(c, '#e74c3c', 5);
      c.beginPath(); c.moveTo(cx + 85, by - 140); c.lineTo(cx + 130, by - 128); c.lineTo(cx + 85, by - 115); c.closePath(); fillStroke(c, '#f39c12', 5); eyeP(cx + 50, by - 160);
      stick(c, [[cx - 20, by - 30], [cx - 25, by]], 8, '#e67e22'); stick(c, [[cx + 20, by - 30], [cx + 25, by]], 8, '#e67e22'); break; }
    case 'cat': case 'dog': { const b = col || (kind === 'cat' ? '#f0a04b' : '#b07c4f'); c.beginPath(); c.ellipse(cx - 30, by - 90, 110, 60, 0, 0, 7); fillStroke(c, b);
      for (const x of [-110, -60, 20, 50]) stick(c, [[cx + x, by - 60], [cx + x, by - 6]], 14);
      c.beginPath(); c.arc(cx + 80, by - 170, 70, 0, 7); fillStroke(c, b);
      if (kind === 'cat') for (const s of [-1, 1]) { c.beginPath(); c.moveTo(cx + 80 + s * 25, by - 225); c.lineTo(cx + 80 + s * 60, by - 260); c.lineTo(cx + 80 + s * 62, by - 195); c.closePath(); fillStroke(c, b, 6); }
      else for (const s of [-1, 1]) { c.beginPath(); c.ellipse(cx + 80 + s * 66, by - 160, 22, 45, s * .3, 0, 7); fillStroke(c, shade(b, -0.25), 6); }
      eyeP(cx + 58, by - 180); eyeP(cx + 102, by - 180); dot(c, cx + 80, by - 152, 11);
      const wag = Math.sin((o.f || 0) * 0.7) * 25; stick(c, [[cx - 135, by - 100], [cx - 175, by - 150 + wag]], 14); break; }
    case 'crab': { const r = col || '#e2553a', sc = Math.sin((o.f || 0) * 0.9) * 10;
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) stick(c, [[cx + sx * 50, by - 60 + k * 14], [cx + sx * (95 + k * 8), by - 40 + k * 10 + (k % 2 ? sc : -sc) * .4], [cx + sx * (110 + k * 8), by - 4]], 9);
      for (const sx of [-1, 1]) { stick(c, [[cx + sx * 55, by - 85], [cx + sx * 90, by - 130 + sc]], 10); c.beginPath(); c.ellipse(cx + sx * 100, by - 150 + sc, 30, 22, sx * .5, 0, 7); fillStroke(c, r, 6);
        c.fillStyle = '#fff'; c.beginPath(); c.moveTo(cx + sx * 100, by - 152 + sc); c.lineTo(cx + sx * 128, by - 168 + sc); c.lineTo(cx + sx * 124, by - 140 + sc); c.closePath(); c.fill(); }
      c.beginPath(); c.ellipse(cx, by - 70, 75, 48, 0, 0, 7); fillStroke(c, r);
      for (const sx of [-1, 1]) { stick(c, [[cx + sx * 20, by - 110], [cx + sx * 26, by - 140]], 7); c.beginPath(); c.arc(cx + sx * 26, by - 148, 13, 0, 7); fillStroke(c, '#fff', 5); dot(c, cx + sx * 26, by - 148, 6); }
      break; }
    case 'fish': { const b = col || '#f39c4a', fl = Math.sin((o.f || 0) * 0.8) * 18;
      c.beginPath(); c.moveTo(cx - 60, by - 100); c.lineTo(cx - 130, by - 140 + fl); c.lineTo(cx - 130, by - 60 + fl); c.closePath(); fillStroke(c, shade(b, -0.15), 6);
      c.beginPath(); c.ellipse(cx, by - 100, 90, 55, 0, 0, 7); fillStroke(c, b);
      c.beginPath(); c.arc(cx + 50, by - 112, 12, 0, 7); fillStroke(c, '#fff', 4); dot(c, cx + 52, by - 112, 6);
      c.strokeStyle = INK; c.lineWidth = 5; c.beginPath(); c.arc(cx + 10, by - 100, 40, -1.1, 1.1); c.stroke(); break; }
    case 'gull': { const wing = Math.sin((o.f || 0) * 0.7) * 50;
      for (const sx of [-1, 1]) { c.beginPath(); c.moveTo(cx, by - 120); c.quadraticCurveTo(cx + sx * 70, by - 160 - wing, cx + sx * 150, by - 130 - wing * 1.3); c.quadraticCurveTo(cx + sx * 80, by - 120 - wing * .4, cx, by - 105); c.closePath(); fillStroke(c, '#f4f6f8', 6); }
      c.beginPath(); c.ellipse(cx, by - 112, 52, 30, 0, 0, 7); fillStroke(c, '#ffffff'); c.beginPath(); c.arc(cx + 50, by - 128, 24, 0, 7); fillStroke(c, '#ffffff');
      c.beginPath(); c.moveTo(cx + 70, by - 130); c.lineTo(cx + 100, by - 124); c.lineTo(cx + 70, by - 120); c.closePath(); fillStroke(c, '#f5b041', 4); dot(c, cx + 56, by - 134, 6); break; }
    case 'sheep': { c.fillStyle = '#fbfbf5'; for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; c.beginPath(); c.arc(cx - 20 + Math.cos(a) * 85, by - 110 + Math.sin(a) * 50, 40, 0, 7); fillStroke(c, '#fbfbf5', 6); }
      c.beginPath(); c.ellipse(cx - 20, by - 110, 95, 55, 0, 0, 7); c.fill(); c.beginPath(); c.ellipse(cx + 95, by - 140, 40, 50, 0, 0, 7); fillStroke(c, '#3d3434'); eyeP(cx + 108, by - 150, 6);
      for (const x of [-80, -40, 10, 40]) stick(c, [[cx + x, by - 60], [cx + x, by - 4]], 12); break; }
  }
}

export function drawFx(c, type, t, o = {}) { // t 0..1 progress; canvas 400x400
  const cx = 200, cy = 200, a = 1 - Math.max(0, (t - .6) / .4);
  c.globalAlpha = Math.max(0, a); c.lineCap = 'round'; c.lineJoin = 'round';
  switch (type) {
    case 'dust': case 'smoke': { const col = type === 'smoke' ? '#8b8f97' : '#d8c6a3';
      for (let i = 0; i < 7; i++) { const ang = i / 7 * 6.28, r = 40 + t * 120; c.beginPath(); c.arc(cx + Math.cos(ang) * r, cy + 80 + Math.sin(ang) * r * .35 - t * 60, 34 * (1 - t * .5), 0, 7); fillStroke(c, col, 5); } break; }
    case 'sparkle': for (let i = 0; i < 4; i++) { const x = cx + Math.cos(i * 1.7 + 1) * 120, y = cy + Math.sin(i * 2.3) * 120, s = 30 * Math.sin(Math.PI * Math.min(1, t * 1.5 + i * .1));
      c.beginPath(); c.moveTo(x, y - s); c.quadraticCurveTo(x, y, x + s, y); c.quadraticCurveTo(x, y, x, y + s); c.quadraticCurveTo(x, y, x - s, y); c.quadraticCurveTo(x, y, x, y - s); fillStroke(c, '#fff3a6', 4); } break;
    case 'zzz': c.font = '900 90px "Arial Black", sans-serif'; c.lineWidth = 8; c.strokeStyle = INK; c.fillStyle = '#fff';
      for (let i = 0; i < 3; i++) { const k = (t * 3 + i / 3) % 1, x = cx - 60 + k * 140, y = cy + 120 - k * 220; c.globalAlpha = Math.sin(k * Math.PI); const s = .5 + k * .6; c.save(); c.translate(x, y); c.scale(s, s); c.strokeText('Z', 0, 0); c.fillText('Z', 0, 0); c.restore(); } break;
    case 'exclaim': case 'question': { const s = Math.min(1, t * 4), bounce = 1 + .25 * Math.sin(Math.min(1, t * 4) * Math.PI); c.save(); c.translate(cx, cy + 40); c.scale(s * bounce, s * bounce);
      c.font = '900 230px "Arial Black", sans-serif'; c.textAlign = 'center'; c.lineWidth = 14; c.strokeStyle = INK; c.fillStyle = type === 'exclaim' ? '#ffd23f' : '#ffffff'; const ch = type === 'exclaim' ? '!' : '?'; c.strokeText(ch, 0, 70); c.fillText(ch, 0, 70); c.restore(); break; }
    case 'sweat': for (let i = 0; i < 3; i++) { const y = cy - 60 + ((t * 2 + i / 3) % 1) * 160, x = cx - 90 + i * 90; c.beginPath(); c.moveTo(x, y - 30); c.quadraticCurveTo(x + 22, y + 5, x, y + 14); c.quadraticCurveTo(x - 22, y + 5, x, y - 30); fillStroke(c, '#8fd3ff', 5); } break;
    case 'hearts': for (let i = 0; i < 3; i++) { const k = (t * 1.5 + i / 3) % 1, x = cx - 80 + i * 80, y = cy + 100 - k * 220, s = 26; c.globalAlpha = Math.sin(k * Math.PI);
      c.beginPath(); c.moveTo(x, y + s); c.bezierCurveTo(x - s * 2, y - s * .3, x - s * .6, y - s * 1.6, x, y - s * .5); c.bezierCurveTo(x + s * .6, y - s * 1.6, x + s * 2, y - s * .3, x, y + s); fillStroke(c, '#ff5d7a', 5); } break;
    case 'splash': for (let i = 0; i < 14; i++) { const ang = Math.PI * (1.08 + .84 * ((i * 0.618) % 1)), sp = .6 + ((i * 0.37) % 1) * .6, r = (30 + t * 190) * sp, x = cx + Math.cos(ang) * r, y = cy + 120 + Math.sin(ang) * r * 1.3 + t * t * 200 * sp, sz = 7 + (i % 4) * 4;
      c.beginPath(); c.ellipse(x, y, sz, sz * 1.35, ang + 1.57, 0, 7); fillStroke(c, '#7cc6f2', 4); } break;
    case 'stars': for (let i = 0; i < 5; i++) { const ang = i / 5 * 6.28 + t * 10, x = cx + Math.cos(ang) * 120, y = cy + Math.sin(ang) * 40; star(c, x, y, 22, '#ffd23f'); } break;
    case 'speed': c.strokeStyle = INK; c.lineWidth = 8; for (let i = 0; i < 6; i++) { const y = 60 + i * 55, l = 120 + ((i * 37) % 100); c.beginPath(); c.moveTo(380 - l, y); c.lineTo(380, y); c.stroke(); } break;
    case 'note': for (let i = 0; i < 2; i++) { const k = (t * 1.3 + i / 2) % 1, x = cx - 40 + i * 90 + Math.sin(k * 6) * 20, y = cy + 100 - k * 220; c.globalAlpha = Math.sin(k * Math.PI);
      c.fillStyle = INK; c.beginPath(); c.ellipse(x, y, 22, 16, -.4, 0, 7); c.fill(); c.fillRect(x + 16, y - 80, 9, 80); c.fillRect(x + 16, y - 80, 40, 14); } break;
    case 'drop': c.beginPath(); c.moveTo(cx, cy - 60); c.quadraticCurveTo(cx + 50, cy + 30, cx, cy + 50); c.quadraticCurveTo(cx - 50, cy + 30, cx, cy - 60); fillStroke(c, '#7cc6f2', 6); break;
    case 'coin': { const sx = Math.abs(Math.cos(t * 12)); c.beginPath(); c.ellipse(cx, cy, 70 * sx + 6, 70, 0, 0, 7); fillStroke(c, '#f1c40f', 7); break; }
    case 'leaf': { c.save(); c.translate(cx, cy); c.rotate(t * 8); c.beginPath(); c.moveTo(0, -50); c.quadraticCurveTo(40, 0, 0, 50); c.quadraticCurveTo(-40, 0, 0, -50); fillStroke(c, o.color || '#e08a2b', 5); c.restore(); break; }
    case 'swirl': c.strokeStyle = INK; c.lineWidth = 8; c.beginPath(); for (let k = 0; k < 60; k++) { const ang = k * .25 + t * 12, r = k * 2.2; c.lineTo(cx + Math.cos(ang) * r, cy + Math.sin(ang) * r * .6); } c.stroke(); break;
    case 'boom': { const s = .3 + t * .9; c.save(); c.translate(cx, cy); c.scale(s, s); c.beginPath(); for (let i = 0; i < 16; i++) { const r = i % 2 ? 90 : 170, ang = i / 16 * 6.28; c.lineTo(Math.cos(ang) * r, Math.sin(ang) * r); } c.closePath(); fillStroke(c, '#ffb12b', 10); c.restore(); break; }
    case 'animal': c.globalAlpha = 1; drawAnimal(c, o.species || 'frog', o); break;
  }
  c.globalAlpha = 1;
}
function star(c, x, y, r, col) { c.beginPath(); for (let i = 0; i < 10; i++) { const rr = i % 2 ? r * .45 : r, a = i / 10 * 6.28 - Math.PI / 2; c.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } c.closePath(); fillStroke(c, col, 4); }
