// sets.js — ready-made sets at CARTOON scale (heads are 0.52 m wide, a seated face is at ~1.0 m), plus camera helpers.
// Use from story.js:
//   import * as SETS from './sets.js';
//   buildWorld(ctx) { const cab = SETS.cabin(ctx, { kind: 'plane' }); const sky = SETS.sky(ctx, { x: 400 }); return { cab, sky }; }
//   worldAt(f, W)  { W.cab.update(f); W.sky.update(f); }
//   cameras:       { f, ...SETS.shot(SETS.face(x, z, { legs: 'sit' }), 'cu', { yaw: 0.3 }), glide: 16, ease: 'out' }
// Every builder returns { group, update(f), spots, ... }. `spots` are clear places to put characters ({x, z, legs}),
// with nothing between them and a camera on the +z side. Sets face +z (the camera side); move them with x/z.
import { headCenter, DESIGN } from './cast.js';

// ---------- camera helpers ----------
/** Face centre [x, y, z] of a character standing/sitting at x, z (matches the render and qa_framing). */
export function face(x, z, o = {}) {
  const hc = headCenter({ build: o.build || 'normal' }, o.legs);
  return [x, (o.y || 0) + (DESIGN.SOLE - hc.y) * DESIGN.UNIT * (o.scale || 1), z];
}
const DIST = { macro: 0.8, cu: 3.2, mcu: 3.9, medium: 5.0, wide: 8.0, establish: 13 };
const TILT = { macro: 0.05, cu: 0.07, mcu: 0.09, medium: 0.12, wide: 0.2, establish: 0.3 };
/** A camera key {pos, look, fov} that frames `target` at a cartoon-correct distance.
 *  size: 'macro' | 'cu' (face ~40 % of a 9:16 frame) | 'mcu' | 'medium' | 'wide' | 'establish' | a distance in metres.
 *  o.yaw: radians around the target (0 = camera straight on +z), o.tilt: rise per metre, o.fov (default 44),
 *  o.lookOffset: [dx, dy, dz] added to the look point (e.g. [0.3, 0, 0] to put a prop beside the face). */
export function shot(target, size = 'mcu', o = {}) {
  const d = typeof size === 'number' ? size : DIST[size] ?? 3.4, t = o.tilt ?? (typeof size === 'number' ? 0.1 : TILT[size]), yaw = o.yaw || 0;
  const fov = o.fov ?? 44, lo = o.lookOffset || [0, 0, 0];
  const look = [target[0] + lo[0], target[1] + lo[1], target[2] + lo[2]];
  return { pos: [look[0] + Math.sin(yaw) * d, look[1] + d * t, look[2] + Math.cos(yaw) * d], look, fov };
}

// ---------- small helpers ----------
function canvasTex(THREE, w, h, draw) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; draw(cv.getContext('2d'), w, h); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t; }
const rnd = seed => { let q = seed; return () => ((q = (q * 16807) % 2147483647) / 2147483647); };
const glassMat = (THREE, color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide });
function puffy(c, x, y, s, fill) { c.fillStyle = fill; for (let k = 0; k < 5; k++) { c.beginPath(); c.arc(x + (k - 2) * s * 0.6, y - Math.sin(k / 4 * Math.PI) * s * 0.45, s * (0.5 + 0.3 * Math.sin(k / 4 * Math.PI)), 0, 7); c.fill(); } }

/** A view painted on a long strip, scrolled in update(): 'sky' (clouds), 'country' (hills, poles, trees), 'city' (skyline). */
function viewTex(THREE, kind) {
  const t = canvasTex(THREE, 2048, 256, (c, w, h) => {
    const r = rnd(kind.length * 7 + 3), g = c.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#4f8fe0'); g.addColorStop(0.6, '#a9cdf2'); g.addColorStop(1, '#e8f2fb'); c.fillStyle = g; c.fillRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) { const x = r() * w; for (const ox of [-w, 0, w]) puffy(c, x + ox, h * (0.15 + r() * 0.3), 14 + r() * 20, 'rgba(255,255,255,0.95)'); }
    if (kind === 'sky') { for (let i = 0; i < 30; i++) { const x = r() * w; for (const ox of [-w, 0, w]) puffy(c, x + ox, h * (0.6 + r() * 0.4), 22 + r() * 34, 'rgba(255,255,255,0.97)'); } return; }
    if (kind === 'city') {
      for (const [base, col, hmax] of [[0.75, '#8fa6c4', 0.55], [0.9, '#5d7394', 0.45]]) { let x = 0; while (x < w) { const bw = 30 + r() * 60, bh = h * (0.15 + r() * hmax);
        c.fillStyle = col; c.fillRect(x, h * base - bh, bw, bh + h); c.fillStyle = 'rgba(255,240,180,0.7)';
        for (let yy = h * base - bh + 8; yy < h * base - 6; yy += 14) for (let xx = x + 6; xx < x + bw - 8; xx += 12) if (r() < 0.5) c.fillRect(xx, yy, 5, 7); x += bw + 4; } }
      return; }
    c.fillStyle = '#7fbf5a'; for (let i = 0; i < 9; i++) { const x = r() * w, rr = 120 + r() * 200; for (const ox of [-w, 0, w]) { c.beginPath(); c.ellipse(x + ox, h * 0.82, rr, h * 0.3, 0, Math.PI, 0); c.fill(); } }
    c.fillStyle = '#5fa04a'; c.fillRect(0, h * 0.8, w, h);
    for (let i = 0; i < 26; i++) { const x = r() * w, s = 10 + r() * 14; c.fillStyle = '#6b4a2a'; c.fillRect(x - 2, h * 0.78 - s, 4, s * 1.4); c.fillStyle = '#3f8a3a'; c.beginPath(); c.arc(x, h * 0.78 - s * 1.3, s, 0, 7); c.fill(); }
    c.strokeStyle = '#4a3a2a'; c.lineWidth = 4; for (let x = 0; x < w; x += 256) { c.beginPath(); c.moveTo(x, h * 0.85); c.lineTo(x, h * 0.25); c.stroke(); }
    c.lineWidth = 1.5; c.beginPath(); for (let x = 0; x <= w; x += 256) { c.moveTo(x, h * 0.28); c.quadraticCurveTo(x + 128, h * 0.36, x + 256, h * 0.28); } c.stroke();
  });
  t.wrapS = THREE.RepeatWrapping; return t;
}

// ---------- SKY: a cloud deck with puffs streaming past (planes, birds, balloons, anything airborne) ----------
/** sky(ctx, {x=0, y=0, z=0, deckY=-14, puffs=34, spread=80, color}) -> { group, update(f, speed=0.55) }
 *  The puffs stream toward -x (so a subject at x looks like it flies +x). Keep the camera on +z of the subject. */
export function sky(ctx, o = {}) {
  const { THREE, scene, add, toon } = ctx, X = o.x || 0, Y = o.y || 0, Z = o.z || 0, spread = o.spread || 80;
  const group = new THREE.Group(); scene.add(group);
  const deckT = canvasTex(THREE, 512, 512, (c, w, h) => { c.fillStyle = '#eef4fb'; c.fillRect(0, 0, w, h); const r = rnd(11);
    for (let i = 0; i < 90; i++) { const x = r() * w, y = r() * h, s = 14 + r() * 40; c.fillStyle = r() < 0.5 ? 'rgba(200,218,240,0.7)' : 'rgba(255,255,255,0.95)';
      for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) { c.beginPath(); c.arc(x + ox, y + oy, s, 0, 7); c.fill(); } } });
  deckT.wrapS = deckT.wrapT = THREE.RepeatWrapping; deckT.repeat.set(10, 10);
  const deck = add(new THREE.PlaneGeometry(700, 700).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: deckT, color: o.color || '#ffffff' }), { parent: group, x: X, y: Y + (o.deckY ?? -14), z: Z, cast: false, nd: 'hide' });
  const puffM = toon({ color: o.color || '#ffffff', emissive: o.color || '#e4ecf7', emissiveI: 0.7 }), puffs = [];
  for (let i = 0; i < (o.puffs ?? 34); i++) { const g = new THREE.Group(); group.add(g); const s = 2 + ctx.M.hash(i * 3.3) * 2.5;
    for (let k = 0; k < 3; k++) add(new THREE.IcosahedronGeometry(s * (0.7 + 0.3 * ctx.M.hash(i + k)), 3), puffM, { parent: g, x: (k - 1) * s * 0.9, y: (k === 1 ? 0.4 : 0) * s, cast: false });
    g.scale.set(1, 0.55, 1); g.userData.bx = ctx.M.hash(i * 1.7) * spread * 2; g.userData.y = Y + (o.deckY ?? -14) + 1 + ctx.M.hash(i * 2.9) * 2; g.userData.z = Z - 75 + ctx.M.hash(i * 5.1) * 63; puffs.push(g); }
  return { group, deck, puffs, spots: [],
    update(f, speed = 0.55) { for (const g of puffs) { const x = ((g.userData.bx - f * speed) % (spread * 2) + spread * 2) % (spread * 2) - spread; g.position.set(X + x, g.userData.y, g.userData.z); } deckT.offset.x = f * speed * 0.0073; } };
}

// ---------- AIRLINER: a cartoon passenger jet, nose to +x, windows on the +z side ----------
/** airliner(ctx, {x, y, z, s=1, body, stripe, tail}) -> { group, update(f) }   (30 m long fuselage, radius 2; s scales it) */
export function airliner(ctx, o = {}) {
  const { THREE, scene, add, toon, tbox } = ctx, s = o.s || 1;
  const group = new THREE.Group(); group.position.set(o.x || 0, o.y || 0, o.z || 0); group.scale.setScalar(s); scene.add(group);
  const hull = toon({ color: o.body || '#f7f7f4' }), stripe = toon({ color: o.stripe || '#1f4e8c' }), tail = toon({ color: o.tail || '#e63946' }), grey = toon({ color: '#a7b0bc' }), dark = toon({ color: '#28354f' });
  add(new THREE.CylinderGeometry(2, 2, 30, 36), hull, { parent: group, rz: Math.PI / 2 });
  add(new THREE.SphereGeometry(2, 32, 20), hull, { parent: group, x: 15, s: [1.7, 1, 1] });
  add(new THREE.ConeGeometry(2, 7, 36), hull, { parent: group, x: -18.5, rz: Math.PI / 2 });
  tbox(30, 0.22, 0.05, stripe, { parent: group, y: -0.25, z: 1.985 });
  tbox(30, 0.1, 0.05, tail, { parent: group, y: -0.45, z: 1.94 });
  for (let x = -12.5; x <= 11.5; x += 0.9) { const g = new THREE.CircleGeometry(1, 24); g.scale(0.17, 0.24, 1); add(g, dark, { parent: group, x, y: 0.45, z: 1.955, cast: false }); }
  const cg = new THREE.CircleGeometry(1, 24); cg.scale(0.5, 0.32, 1); add(cg, dark, { parent: group, x: 16.2, y: 0.8, z: 1.2, ry: 0.7 });
  const wingS = new THREE.Shape(); wingS.moveTo(3, 0); wingS.lineTo(-3.5, 0); wingS.lineTo(-7, 12); wingS.lineTo(-4.6, 12); wingS.lineTo(3, 0);
  for (const sz of [-1, 1]) { const wg = new THREE.ExtrudeGeometry(wingS, { depth: 0.3, bevelEnabled: false }); wg.rotateX(sz * Math.PI / 2); add(wg, toon({ color: '#e9ecf0' }), { parent: group, x: 0, y: -1.1 + (sz > 0 ? 0.3 : 0), z: 0 }); }
  for (const z of [-5.2, 5.2]) { add(new THREE.CylinderGeometry(0.75, 0.6, 3.2, 20), grey, { parent: group, x: 0.6, y: -2.0, z, rz: Math.PI / 2 }); add(new THREE.CircleGeometry(0.62, 20), toon({ color: '#2b2f38' }), { parent: group, x: 2.21, y: -2.0, z, ry: Math.PI / 2 }); }
  add(new THREE.BoxGeometry(4, 5, 0.3), tail, { parent: group, x: -17, y: 3.2, rz: -0.45 });
  add(new THREE.BoxGeometry(3, 0.2, 9), hull, { parent: group, x: -18, y: 0.6 });
  const y0 = group.position.y;
  return { group, spots: [], update(f) { group.rotation.x = 0.02 * Math.sin(f * 0.04); group.position.y = y0 + 0.15 * s * Math.sin(f * 0.05); } };
}

// ---------- CABIN: a vehicle interior (plane / train / bus) seen from the aisle ----------
const CABINS = {
  plane: { win: 'oval', wa: 0.3, wb: 0.42, wy: 1.0, pitch: 1.6, wall: '#efe6d6', seat: '#2f5d9e', floor: '#3b4a7a', view: 'sky', speed: 0.0016, bins: true },
  train: { win: 'rect', wa: 0.55, wb: 0.36, wy: 1.12, pitch: 1.7, wall: '#d9e2e4', seat: '#b0413e', floor: '#4a4f58', view: 'country', speed: 0.006, bins: true },
  bus: { win: 'rect', wa: 0.6, wb: 0.4, wy: 1.2, pitch: 1.5, wall: '#e8e1cf', seat: '#2f7f6f', floor: '#3a3d44', view: 'city', speed: 0.004, bins: false },
};
/** cabin(ctx, {x=0, z=0, kind:'plane'|'train'|'bus', length=24, rows:[x...], light}) ->
 *  { group, update(f), windows:[{x, y, z}], spots:[{x, z, legs:'sit'}] (window seats, then middle seats), aisle:{z},
 *    view (the scrolling outside material: .color.set('#ffcf9e') for a golden hour) }
 *  The window wall is at z-1.4 (inner face); the aisle and the camera are on +z (floor runs to z+6.3).
 *  Window seats sit at z-1.0, face height ~1.02 m: SETS.face(spot.x, spot.z, {legs:'sit'}). Window centre = windows[i]. */
export function cabin(ctx, o = {}) {
  const { THREE, scene, add, toon, tbox } = ctx, K = { ...CABINS[o.kind || 'plane'], ...(o.style || {}) }, X = o.x || 0, Z = o.z || 0, L = o.length || 24;
  const group = new THREE.Group(); group.position.set(X, 0, Z); scene.add(group);
  const P = { parent: group, cast: false };
  const shape = new THREE.Shape(); shape.moveTo(-L / 2, -0.6); shape.lineTo(L / 2, -0.6); shape.lineTo(L / 2, 3.2); shape.lineTo(-L / 2, 3.2); shape.lineTo(-L / 2, -0.6);
  const xs = []; for (let x = -L / 2 + K.pitch * 0.75; x < L / 2 - 0.5; x += K.pitch) xs.push(+x.toFixed(3));
  const holeGeo = (a, b) => { if (K.win === 'oval') { const g = new THREE.CircleGeometry(1, 48); g.scale(a, b, 1); return g; } return new THREE.PlaneGeometry(a * 2, b * 2); };
  for (const x of xs) { const h = new THREE.Path();
    if (K.win === 'oval') h.absellipse(x, K.wy, K.wa + 0.01, K.wb + 0.01, 0, Math.PI * 2, true);
    else { const a = K.wa, b = K.wb, r = 0.08; h.moveTo(x - a + r, K.wy - b); h.lineTo(x + a - r, K.wy - b); h.quadraticCurveTo(x + a, K.wy - b, x + a, K.wy - b + r); h.lineTo(x + a, K.wy + b - r); h.quadraticCurveTo(x + a, K.wy + b, x + a - r, K.wy + b);
      h.lineTo(x - a + r, K.wy + b); h.quadraticCurveTo(x - a, K.wy + b, x - a, K.wy + b - r); h.lineTo(x - a, K.wy - b + r); h.quadraticCurveTo(x - a, K.wy - b, x - a + r, K.wy - b); }
    shape.holes.push(h); }
  add(new THREE.ExtrudeGeometry(shape, { depth: 0.2, bevelEnabled: false, curveSegments: 32 }), toon({ color: K.wall }), { ...P, z: -1.6 });
  add(new THREE.ShapeGeometry(shape, 32), toon({ color: '#f7f7f4', side: THREE.DoubleSide }), { ...P, z: -1.605 });
  for (const x of xs) {
    if (K.win === 'oval') { const rg = new THREE.TorusGeometry(1, 0.04, 8, 56); rg.scale(K.wa + 0.035, K.wb + 0.035, 1); add(rg, toon({ color: '#d9cfbd' }), { ...P, x, y: K.wy, z: -1.39 }); }
    else { tbox(K.wa * 2 + 0.12, 0.06, 0.06, toon({ color: '#9aa3ad' }), { ...P, x, y: K.wy - K.wb - 0.03, z: -1.37 }); tbox(K.wa * 2 + 0.12, 0.06, 0.06, toon({ color: '#9aa3ad' }), { ...P, x, y: K.wy + K.wb - 0.03, z: -1.37 }); }
    add(holeGeo(K.wa, K.wb), glassMat(THREE, '#dff0ff', 0.12), { ...P, x, y: K.wy, z: -1.45, nd: 'hide' });
  }
  const viewT = viewTex(THREE, K.view), view = new THREE.MeshBasicMaterial({ map: viewT, fog: false });
  add(new THREE.PlaneGeometry(L + 20, 11), view, { ...P, z: -9, y: 1.2, nd: 'hide' });
  tbox(L, 0.1, 8, toon({ tex: 'fabric', texOpts: { color: K.floor } }), { ...P, y: -0.1, z: 2.3, tile: 1.5 });
  tbox(L, 0.1, 8, toon({ color: '#f4efe6' }), { ...P, y: 2.55, z: 2.3 });
  tbox(L, 0.04, 0.25, toon({ color: '#fff6dd', emissive: '#ffe6b0' }), { ...P, y: 2.52, z: 0.4 });
  if (K.bins) { tbox(L, 0.42, 0.8, toon({ color: '#f1ebe0' }), { ...P, y: 1.98 + (K.wy - 1.0), z: -1.0 }); tbox(L, 0.04, 0.02, toon({ color: '#9a8f80' }), { ...P, y: 2.12 + (K.wy - 1.0), z: -0.59 }); }
  else for (let x = -L / 2; x < L / 2; x += 1.2) add(new THREE.TorusGeometry(0.07, 0.015, 6, 14), toon({ color: '#d8b53a' }), { ...P, x, y: 2.05, z: -0.3 });
  const seatM = toon({ tex: 'fabric', texOpts: { color: K.seat } }), headM = toon({ color: '#e8eef6' }), armM = toon({ color: '#5a6170' });
  // seats sit BEHIND the card (cushion front at the card's z, back rest behind), so they never cover a character
  const seat = (x, z, arm = 1) => { tbox(0.62, 0.14, 0.4, seatM, { ...P, x, y: 0.38, z: z - 0.26, tile: 0.6 }); tbox(0.62, 0.78, 0.12, seatM, { ...P, x, y: 0.38, z: z - 0.42, tile: 0.6 });
    tbox(0.4, 0.14, 0.13, headM, { ...P, x, y: 1.0, z: z - 0.41 }); tbox(0.06, 0.38, 0.36, armM, { ...P, x: x + arm * 0.34, y: 0, z: z - 0.25 }); };
  const rows = o.rows || xs.map(x => +(x + 0.9).toFixed(3)).filter(x => x < L / 2 - 0.6);
  const spots = [];
  for (const x of rows) { seat(x, -1.0); spots.push({ x: X + x, z: Z - 1.0, legs: 'sit' }); }
  for (const x of rows) { seat(x - 0.72, -0.45, -1); spots.push({ x: X + x - 0.72, z: Z - 0.45, legs: 'sit' }); }
  return { group, view, spots, aisle: { z: Z + 0.5 }, windows: xs.map(x => ({ x: X + x, y: K.wy, z: Z - 1.5, a: K.wa, b: K.wb })),
    update(f) { viewT.offset.x = f * K.speed; } };
}

// ---------- ROOM: lab / classroom / office ----------
/** room(ctx, {x=0, z=0, kind:'lab'|'classroom'|'office', w=14, text}) -> { group, update(f), spots:[{x, z, legs}], board }
 *  Back wall at z-5, open toward +z (floor runs to z+9 so the camera can back off 6-8 m). `text` goes on the chalkboard /
 *  big screen / whiteboard (use \n for lines). spots[0] is the presenter spot in front of the board; the rest are
 *  seats or stations with furniture BEHIND them. */
export function room(ctx, o = {}) {
  const { THREE, scene, add, toon, tbox, lib } = ctx, X = o.x || 0, Z = o.z || 0, w = o.w || 14, kind = o.kind || 'lab';
  const group = new THREE.Group(); group.position.set(X, 0, Z); scene.add(group); const P = { parent: group, cast: false };
  const wallT = kind === 'lab'
    ? canvasTex(THREE, 512, 512, (c, cw, ch) => { c.fillStyle = '#244a86'; c.fillRect(0, 0, cw, ch); c.strokeStyle = 'rgba(190,220,255,0.35)'; c.lineWidth = 2;
        for (let i = 0; i <= 16; i++) { c.beginPath(); c.moveTo(i * 32, 0); c.lineTo(i * 32, ch); c.stroke(); c.beginPath(); c.moveTo(0, i * 32); c.lineTo(cw, i * 32); c.stroke(); } })
    : null;
  if (wallT) { wallT.wrapS = wallT.wrapT = THREE.RepeatWrapping; wallT.repeat.set(4, 2); }
  const wallM = wallT ? toon({ tex: wallT }) : toon({ tex: 'plaster', texOpts: { color: kind === 'classroom' ? '#f3e2b8' : '#e4e9ee' } });
  const floorM = kind === 'lab' ? toon({ color: '#33456b' }) : kind === 'classroom' ? toon({ tex: 'planks', texOpts: { color: '#b98a55' } }) : toon({ tex: 'fabric', texOpts: { color: '#5a6478' } });
  tbox(w + 4, 0.1, 15, floorM, { ...P, y: -0.1, z: 2.5, tile: 2 });
  add(new THREE.PlaneGeometry(w + 4, 7), wallM, { ...P, y: 3.5, z: -5 });
  for (const sx of [-1, 1]) add(new THREE.PlaneGeometry(14, 7), wallM, { ...P, x: sx * (w / 2 + 2), y: 3.5, z: 2, ry: -sx * Math.PI / 2 });
  // the board: chalkboard (classroom), whiteboard (office), glowing screen (lab)
  const bw = o.boardW || Math.min(4, w * 0.4), bh = 2.0;
  const bT = canvasTex(THREE, 1024, 342, (c, cw, ch) => {
    c.fillStyle = kind === 'classroom' ? '#2f5a3e' : kind === 'office' ? '#f7f7f2' : '#0f2340'; c.fillRect(0, 0, cw, ch);
    const ink = kind === 'classroom' ? 'rgba(245,245,235,0.92)' : kind === 'office' ? '#1f4e8c' : '#7fe0ff';
    c.strokeStyle = ink; c.fillStyle = ink; c.lineWidth = 3;
    if (o.text) { const lines = String(o.text).split('\n'); let fs = 120; c.font = `bold ${fs}px "Lilita One", sans-serif`;
      while (fs > 30 && Math.max(...lines.map(l => c.measureText(l).width)) > cw * 0.86) { fs -= 6; c.font = `bold ${fs}px "Lilita One", sans-serif`; }
      c.textAlign = 'center'; c.textBaseline = 'middle'; lines.forEach((l, i) => c.fillText(l, cw / 2, ch / 2 + (i - (lines.length - 1) / 2) * fs * 1.1)); }
    else { const r = rnd(5); for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(70, 70 + i * 50); c.lineTo(180 + r() * 300, 70 + i * 50); c.stroke(); }   // notes + a rising bar chart
      c.beginPath(); c.moveTo(560, 300); c.lineTo(960, 300); c.stroke(); for (let i = 0; i < 5; i++) c.fillRect(590 + i * 72, 300 - (50 + i * 40), 46, 50 + i * 40); }
  });
  const board = add(new THREE.PlaneGeometry(bw, bh), new THREE.MeshBasicMaterial({ map: bT }), { ...P, y: 2.4, z: -4.93, nd: 'hide' });
  tbox(bw + 0.2, bh + 0.2, 0.06, toon({ color: kind === 'classroom' ? '#8a5a2c' : '#9aa3ad' }), { ...P, y: 1.3, z: -4.99 });
  const spots = [{ x: X + bw / 2 + 0.35, z: Z - 3.2, legs: 'stand' }];
  const anim = [];
  if (kind === 'classroom') {
    tbox(1.8, 0.9, 0.8, toon({ tex: 'planks', texOpts: { color: '#8a5a2c' } }), { ...P, x: -bw / 2 - 0.8, z: -3.8, tile: 1 });
    for (const [dx, dz] of [[-3.2, -0.8], [-1.8, -0.8], [-0.4, -0.8], [1.0, -0.8]]) {   // one row: desks behind each kid, nothing in front of anyone
      tbox(1.1, 0.72, 0.6, toon({ tex: 'planks', texOpts: { color: '#c79a62' } }), { ...P, x: dx, z: dz - 0.45, tile: 1 }); spots.push({ x: X + dx, z: Z + dz, legs: 'stand', build: 'kid' }); }
    lib.sign('CLASS', { x: X - w / 2 + 1.4, y: 3.4, z: Z - 4.9, w: 1.4, post: 0, style: 'paper' });
    const clock = new THREE.Group(); clock.position.set(bw / 2 + 1.2, 3.6, -4.9); group.add(clock);
    add(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 28), toon({ color: '#fbf6e8' }), { parent: clock, rx: Math.PI / 2 });
    const hand = new THREE.Group(); hand.position.z = 0.04; clock.add(hand); add(new THREE.BoxGeometry(0.03, 0.26, 0.02), toon({ color: '#2a2018' }), { parent: hand, y: 0.11 });
    anim.push(f => { hand.rotation.z = -f * 0.05; });
  }
  if (kind === 'lab') {
    for (const sx of [-1, 1]) { const bx = sx * (bw / 2 + 2.2);
      tbox(2.4, 0.95, 0.9, toon({ color: '#e9ecf0' }), { ...P, x: bx, z: -4.2 });
      ['#3db37a', '#f6c445', '#e63946', '#4d8fff'].forEach((col, i) => { const fl = add(new THREE.CylinderGeometry(0.09, 0.14, 0.32, 14), toon({ color: col, emissive: col, emissiveI: 0.25 }), { ...P, x: bx - 0.8 + i * 0.5, y: 1.11, z: -4.2 });
        anim.push(f => { fl.scale.y = 1 + 0.08 * Math.sin(f * 0.3 + i * 1.7); }); });
    }
    spots.push({ x: X - bw / 2 - 2.2, z: Z - 3.0, legs: 'stand' }, { x: X + bw / 2 + 2.2, z: Z - 3.0, legs: 'stand' });
  }
  if (kind === 'office') {
    const skyT = viewTex(THREE, 'city');
    for (const sx of [-1, 1]) { const wx = sx * (bw / 2 + 2.3);
      add(new THREE.PlaneGeometry(2.6, 1.9), new THREE.MeshBasicMaterial({ map: skyT, fog: false }), { ...P, x: wx, y: 2.3, z: -4.94, nd: 'hide' });
      tbox(2.8, 0.12, 0.1, toon({ color: '#9aa3ad' }), { ...P, x: wx, y: 1.3, z: -4.9 }); tbox(2.8, 0.12, 0.1, toon({ color: '#9aa3ad' }), { ...P, x: wx, y: 3.25, z: -4.9 }); }
    anim.push(f => { skyT.offset.x = f * 0.0004; });
    for (const sx of [-1, 1]) { const dx = sx * (bw / 2 + 2.2);   // desks behind the workers, clear of the presenter, glowing monitors
      tbox(1.6, 0.74, 0.8, toon({ color: '#d8c3a0' }), { ...P, x: dx, z: -1.2 });
      tbox(0.7, 0.45, 0.06, toon({ color: '#20242c' }), { ...P, x: dx, y: 0.78, z: -1.45 });
      const scr = add(new THREE.PlaneGeometry(0.62, 0.37), toon({ color: '#7fd1ff', emissive: '#4fb0ff', emissiveI: 0.8 }), { ...P, x: dx, y: 1.005, z: -1.415 });
      anim.push(f => { scr.material.emissiveIntensity = 0.7 + 0.15 * Math.sin(f * 0.21 + sx); });
      spots.push({ x: X + dx, z: Z - 0.55, legs: 'stand' }); }
    lib.bush(X - w / 2 + 0.8, Z - 4.2, 1.2); lib.bush(X + w / 2 - 0.8, Z - 4.2, 1.2);
  }
  // shots.board: a wide key that shows the whole board with the presenter (spots[0]) beside it
  const bl = [X + 0.35 + 0.2, 1.85, Z - 3.9], bd = (bw + 1.5) / (2 * 0.2273);
  const shots = { board: { pos: [bl[0] + 0.8, bl[1] + 0.5, bl[2] + bd], look: bl, fov: 44 } };
  return { group, board, spots, shots, update(f) { for (const a of anim) a(f); } };
}

// ---------- STREET: a town street seen from the near sidewalk, traffic passing BEHIND the characters ----------
const SHOPS = ['BAKERY', 'BANK', 'CAFE', 'BOOKS', 'TOYS', 'PIZZA', 'SHOES', 'FLOWERS', 'HOTEL', 'MARKET'];
const FACADES = ['#e07a5f', '#f2cc8f', '#81b29a', '#9fb7d9', '#e9c46a', '#c98bb9', '#f4a261', '#a8dadc'];
function car(ctx, parent, color) {
  const { THREE, add, toon, tbox } = ctx, g = new THREE.Group(); parent.add(g);
  tbox(3.6, 0.75, 1.7, toon({ color }), { parent: g, y: 0.35 });
  tbox(2.0, 0.65, 1.5, toon({ color }), { parent: g, x: -0.2, y: 1.1 });
  for (const sz of [-1, 1]) tbox(1.7, 0.42, 0.04, toon({ color: '#cfe8ff', emissive: '#9cc9ff', emissiveI: 0.3 }), { parent: g, x: -0.2, y: 1.2, z: sz * 0.76 });
  for (const [wx, wz] of [[-1.15, -0.85], [-1.15, 0.85], [1.15, -0.85], [1.15, 0.85]]) add(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 18), toon({ color: '#22252c' }), { parent: g, x: wx, y: 0.36, z: wz, rx: Math.PI / 2 });
  for (const sz of [-0.5, 0.5]) add(new THREE.SphereGeometry(0.12, 10, 8), toon({ color: '#fff3c4', emissive: '#ffe9a0', emissiveI: 0.8 }), { parent: g, x: 1.8, y: 0.75, z: sz });
  return g;
}
/** street(ctx, {x=0, z=0, w=40, shops:[names], cars=2, night=false}) -> { group, update(f), spots, shops:[{x, name}] }
 *  Near sidewalk z-1.5..z+10 (camera room), road z-8..z-1.5 with cars looping both ways (background life),
 *  far sidewalk and a row of shop fronts (signs from `shops`) at z-10. spots: 4 standing places on the near sidewalk at z-0.5. */
export function street(ctx, o = {}) {
  const { THREE, scene, add, toon, tbox, lib } = ctx, X = o.x || 0, Z = o.z || 0, w = o.w || 40, names = o.shops || SHOPS;
  const group = new THREE.Group(); group.position.set(X, 0, Z); scene.add(group); const P = { parent: group, cast: false };
  tbox(w + 20, 0.12, 11.5, toon({ tex: 'stone', texOpts: { color: '#c9c3b6', rows: 6 } }), { ...P, y: -0.1, z: 4.25, tile: 1.2 });
  tbox(w + 20, 0.04, 6.5, toon({ color: '#3d4048' }), { ...P, y: -0.1, z: -4.75 });
  for (let x = -w / 2 - 10; x < w / 2 + 10; x += 3) tbox(1.6, 0.02, 0.16, toon({ color: '#f4e4a0' }), { ...P, x, y: -0.06, z: -4.75 });
  tbox(w + 20, 0.16, 0.25, toon({ color: '#a59f92' }), { ...P, y: -0.1, z: -1.55 });
  tbox(w + 20, 0.12, 2.2, toon({ tex: 'stone', texOpts: { color: '#c9c3b6', rows: 3 } }), { ...P, y: -0.1, z: -9.1, tile: 1.2 });
  const shops = []; let x = -w / 2, i = 0;
  while (x < w / 2) {
    const bw = 4.5 + ((i * 37) % 5) * 0.4, bh = 6 + ((i * 53) % 4) * 1.3, col = FACADES[i % FACADES.length], cx = x + bw / 2;
    tbox(bw - 0.1, bh, 3, toon({ tex: 'plaster', texOpts: { color: col } }), { ...P, x: cx, z: -11.7, tile: 3 });
    tbox(bw - 0.1, 0.3, 0.4, toon({ color: '#f7f2e8' }), { ...P, x: cx, y: bh - 0.3, z: -10.1 });
    tbox(1.1, 2.1, 0.1, toon({ tex: 'planks', texOpts: { color: '#6b4a2a', rows: 1 } }), { ...P, x: cx - bw * 0.25, z: -10.15 });
    tbox(bw * 0.4, 1.6, 0.06, toon({ color: '#cfe6f7', emissive: '#bfe0ff', emissiveI: 0.25 }), { ...P, x: cx + bw * 0.15, y: 0.6, z: -10.15 });
    for (let r = 0; r < Math.floor((bh - 3.6) / 1.5); r++) for (const sx of [-0.28, 0, 0.28]) tbox(0.8, 0.9, 0.06, toon({ color: '#2b3550' }), { ...P, x: cx + sx * bw, y: 3.6 + r * 1.5, z: -10.15 });
    add(new THREE.BoxGeometry(bw * 0.8, 0.08, 1.1), toon({ color: i % 2 ? '#e63946' : '#2a9d8f' }), { ...P, x: cx, y: 2.55, z: -9.65, rx: 0.35 });
    const name = names[i % names.length];
    lib.sign(name, { x: X + cx, y: 2.75, z: Z - 10.12, w: Math.min(bw * 0.7, 3.2), post: 0 });
    shops.push({ x: X + cx, name }); x += bw; i++;
  }
  for (const sx of [-1, 1]) { const lx = sx * 7;   // lamps away from the spots: posts must not cross faces
    add(new THREE.CylinderGeometry(0.07, 0.09, 4.2, 10), toon({ color: '#2f3540' }), { ...P, x: lx, y: 2.1, z: -1.3 });
    add(new THREE.SphereGeometry(0.26, 14, 10), toon({ color: '#fff4c8', emissive: '#ffe08a', emissiveI: o.night ? 1.2 : 0.3 }), { ...P, x: lx, y: 4.3, z: -1.3 }); }
  for (const tx of [-w / 2 + 3, -12, 12, w / 2 - 3]) lib.tree(X + tx, Z - 9.2, { s: 1.1 });
  const cars = [], COLS = ['#e63946', '#4d8fff', '#f6c445', '#3db37a', '#ffffff', '#9b5de5'];
  for (let k = 0; k < (o.cars ?? 2) * 2; k++) { const dir = k % 2 ? -1 : 1, c = car(ctx, group, COLS[k % COLS.length]); c.rotation.y = dir > 0 ? 0 : Math.PI;
    cars.push({ c, dir, z: dir > 0 ? -3.3 : -6.2, off: k * 23, speed: 0.16 + (k % 3) * 0.03 }); }
  const span = w + 30;
  return { group, shops, spots: [-3, -1.2, 1.2, 3].map(dx => ({ x: X + dx, z: Z - 0.5, legs: 'stand' })),
    update(f) { for (const k of cars) { const u = ((k.off + f * k.speed) % span + span) % span - span / 2; k.c.position.set(k.dir * u, 0, k.z); } } };
}

// ---------- HOME: living room or kitchen ----------
/** home(ctx, {x=0, z=0, kind:'living'|'kitchen', w=12, wall, view:'country'|'city'}) -> { group, update(f), spots }
 *  Back wall z-5 with a window (drifting clouds), floor to z+9. living: sofa with 2 seats (spots[0..1], legs 'sit', sofa
 *  behind them), a standing spot (spots[2]), TV glow, lamp, rug, plant. kitchen: counter, stove with a rattling pot lid,
 *  fridge, 2 standing spots in front of the counter. Furniture is always behind the spots. */
export function home(ctx, o = {}) {
  const { THREE, scene, add, toon, tbox, lib } = ctx, X = o.x || 0, Z = o.z || 0, w = o.w || 12, kind = o.kind || 'living';
  const group = new THREE.Group(); group.position.set(X, 0, Z); scene.add(group); const P = { parent: group, cast: false };
  const wallM = toon({ tex: 'plaster', texOpts: { color: o.wall || (kind === 'kitchen' ? '#f6e7c1' : '#cfe3d4') } });
  tbox(w + 4, 0.1, 14, toon({ tex: kind === 'kitchen' ? 'marble' : 'planks', texOpts: { color: kind === 'kitchen' ? '#e9e4da' : '#b07d4f' } }), { ...P, y: -0.1, z: 2, tile: 2 });
  add(new THREE.PlaneGeometry(w + 4, 7), wallM, { ...P, y: 3.5, z: -5 });
  for (const sx of [-1, 1]) add(new THREE.PlaneGeometry(14, 7), wallM, { ...P, x: sx * (w / 2 + 2), y: 3.5, z: 2, ry: -sx * Math.PI / 2 });
  tbox(w + 4, 0.18, 0.06, toon({ color: '#f7f2e8' }), { ...P, y: 0, z: -4.97 });
  const viewT = viewTex(THREE, o.view || 'country'); viewT.repeat.set(0.35, 1);
  const wx = -1.6, wy = 2.6;
  add(new THREE.PlaneGeometry(2.6, 1.7), new THREE.MeshBasicMaterial({ map: viewT, fog: false }), { ...P, x: wx, y: wy, z: -4.95, nd: 'hide' });
  for (const [dx, dy, ww, hh] of [[0, 0.9, 2.8, 0.12], [0, -0.9, 2.9, 0.16], [-1.35, 0, 0.12, 1.9], [1.35, 0, 0.12, 1.9], [0, 0, 0.06, 1.7]])
    tbox(ww, hh, 0.1, toon({ color: '#f7f2e8' }), { ...P, x: wx + dx, y: wy + dy - hh / 2, z: -4.9 });
  const anim = [f => { viewT.offset.x = f * 0.0005; }], spots = [];
  if (kind === 'living') {
    const sofa = toon({ tex: 'fabric', texOpts: { color: '#e07a5f' } });
    tbox(3.2, 0.45, 0.9, sofa, { ...P, x: -1.0, z: -3.75 }); tbox(3.2, 0.75, 0.3, sofa, { ...P, x: -1.0, y: 0.45, z: -4.1 });
    for (const sx of [-1, 1]) tbox(0.3, 0.75, 0.9, sofa, { ...P, x: -1.0 + sx * 1.6, z: -3.75 });
    spots.push({ x: X - 1.75, z: Z - 3.2, legs: 'sit' }, { x: X - 0.25, z: Z - 3.2, legs: 'sit' }, { x: X + 2.6, z: Z - 2.6, legs: 'stand' });
    add(new THREE.CircleGeometry(1, 40).scale(2.6, 1.4, 1), toon({ color: '#f2cc8f' }), { ...P, x: -0.6, y: 0.01, z: -1.6, rx: -Math.PI / 2 });
    tbox(1.6, 0.95, 0.05, toon({ color: '#1d2027' }), { ...P, x: 3.4, y: 1.3, z: -4.94 });
    const tv = add(new THREE.PlaneGeometry(1.45, 0.82), toon({ color: '#7fd1ff', emissive: '#4fb0ff', emissiveI: 0.8 }), { ...P, x: 3.4, y: 1.775, z: -4.91 });
    anim.push(f => { tv.material.emissiveIntensity = 0.6 + 0.25 * Math.abs(Math.sin(f * 0.17)); });
    add(new THREE.CylinderGeometry(0.03, 0.03, 1.6, 8), toon({ color: '#2f3540' }), { ...P, x: -3.3, y: 0.8, z: -4.3 });
    add(new THREE.CylinderGeometry(0.22, 0.32, 0.4, 16, 1, true), toon({ color: '#fff3c4', emissive: '#ffe08a', emissiveI: 0.6, side: THREE.DoubleSide }), { ...P, x: -3.3, y: 1.75, z: -4.3 });
  } else {
    tbox(5.6, 0.95, 0.75, toon({ tex: 'planks', texOpts: { color: '#8fb9c9', rows: 2 } }), { ...P, x: 0.4, z: -4.6 });
    tbox(5.7, 0.06, 0.8, toon({ tex: 'marble', texOpts: { color: '#f2efe9' } }), { ...P, x: 0.4, y: 0.95, z: -4.6 });
    tbox(1.0, 2.1, 0.8, toon({ color: '#eef2f5' }), { ...P, x: 3.8, z: -4.6 }); tbox(0.05, 0.6, 0.05, toon({ color: '#9aa3ad' }), { ...P, x: 3.4, y: 1.2, z: -4.18 });
    for (const sx of [-0.25, 0.25]) add(new THREE.CylinderGeometry(0.16, 0.16, 0.02, 18), toon({ color: '#2b2f38' }), { ...P, x: 1.6 + sx * 2, y: 1.0, z: -4.6 });
    add(new THREE.CylinderGeometry(0.26, 0.22, 0.32, 20), toon({ color: '#e63946' }), { ...P, x: 2.1, y: 1.17, z: -4.6 });
    const lid = add(new THREE.CylinderGeometry(0.28, 0.28, 0.04, 20), toon({ color: '#c0c6cf' }), { ...P, x: 2.1, y: 1.36, z: -4.6 });
    anim.push(f => { lid.position.y = 1.36 + 0.03 * Math.max(0, Math.sin(f * 0.9)) * (Math.sin(f * 0.07) > 0 ? 1 : 0); lid.rotation.z = 0.06 * Math.sin(f * 0.9); });
    ['#f6c445', '#3db37a', '#e07a5f'].forEach((c, k) => add(new THREE.SphereGeometry(0.12, 12, 10), toon({ color: c }), { ...P, x: -1.6 + k * 0.28, y: 1.08, z: -4.5 }));
    spots.push({ x: X - 1.2, z: Z - 3.3, legs: 'stand' }, { x: X + 1.2, z: Z - 3.3, legs: 'stand' });
  }
  lib.bush(X + w / 2 - 0.6, Z - 4.3, 1.1);
  tbox(1.0, 0.8, 0.05, toon({ color: '#8a5a2c' }), { ...P, x: kind === 'living' ? 1.1 : -3.6, y: 2.4, z: -4.95 });
  return { group, spots, update(f) { for (const a of anim) a(f); } };
}
