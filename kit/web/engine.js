// engine.js — story-agnostic renderer. Toon world + ink outlines + 2D character cards + DOF + grade.
// The story module (story.js) supplies everything that changes per video. Don't put story logic here.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { drawCharacter, drawFx, DESIGN } from './cast.js';
import { paintCanvas, signCanvas, cloudCanvas, shade } from './paint.js';
import * as M from './motion.js';

// Size is set in init(): story.FORMAT 'vertical' (1080x1920, default) or 'landscape' (1920x1080), times {scale} / ?scale=.
export let W = 1080, H = 1920; let PX = 1;
export let ASSET_BASE = './assets/';   // where models/ live (Remotion passes staticFile('assets/'))

// ---------- light presets (hex in sRGB) ----------
export const LIGHTS = {
  day:    { skyTop: '#3f80d4', skyHor: '#bcd4ee', fogNear: 35, fogFar: 460, sunAz: 55, sunEl: 48, sun: '#fff1dc', sunI: 2.7, hemiSky: '#cfe2ff', hemiGround: '#8c7a62', hemiI: 1.15, card: '#ffffff', sat: 1.08, gain: 1.0, lift: 0.025, liftCol: '#3050a0', vig: 0.16, sunDisc: 0 },
  golden: { skyTop: '#6f6db0', skyHor: '#ffc982', fogNear: 25, fogFar: 330, sunAz: 20, sunEl: 9, sun: '#ffb46b', sunI: 3.0, hemiSky: '#8f86c8', hemiGround: '#6a4a40', hemiI: 0.9, card: '#ffe4c6', sat: 1.1, gain: 1.0, lift: 0.04, liftCol: '#4a3f90', vig: 0.24, sunDisc: 1 },
  night:  { skyTop: '#0b1438', skyHor: '#2c4280', fogNear: 20, fogFar: 260, sunAz: 40, sunEl: 35, sun: '#9fb8ff', sunI: 1.2, hemiSky: '#4a5fa8', hemiGround: '#1c1e30', hemiI: 0.75, card: '#a9b8e6', sat: 0.95, gain: 1.05, lift: 0.05, liftCol: '#203070', vig: 0.32, sunDisc: 0, stars: 1 },
  storm:  { skyTop: '#4b5361', skyHor: '#9aa3ad', fogNear: 15, fogFar: 200, sunAz: 50, sunEl: 40, sun: '#d8dde4', sunI: 1.3, hemiSky: '#aab3bf', hemiGround: '#4a4a48', hemiI: 1.1, card: '#d6dbe2', sat: 0.85, gain: 1.0, lift: 0.03, liftCol: '#3a4050', vig: 0.28, sunDisc: 0 },
  interior: { skyTop: '#5a4632', skyHor: '#8a6a48', fogNear: 30, fogFar: 120, sunAz: 30, sunEl: 55, sun: '#ffd9a8', sunI: 2.0, hemiSky: '#ffe3c0', hemiGround: '#5a4030', hemiI: 1.1, card: '#fff0dc', sat: 1.05, gain: 1.0, lift: 0.03, liftCol: '#503a30', vig: 0.3, sunDisc: 0 },
};
function blendPreset(a, b, t) {
  const o = {};
  for (const k in a) {
    if (typeof a[k] === 'number') o[k] = M.lerp(a[k], b[k] ?? a[k], t);
    else if (typeof a[k] === 'string' && a[k][0] === '#') o[k] = '#' + new THREE.Color(a[k]).lerp(new THREE.Color(b[k] ?? a[k]), t).getHexString();
    else o[k] = t < .5 ? a[k] : b[k];
  }
  return o;
}
const presetOf = L => typeof L === 'string' ? LIGHTS[L] : L.a ? blendPreset(presetOf(L.a), presetOf(L.b), L.t) : { ...LIGHTS.day, ...L };

// ---------- renderer & scene ----------
export let canvas = null, renderer = null;
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(40, W / H, 0.1, 4000);
scene.fog = new THREE.Fog(0xbcd4ee, 30, 380);

const sun = new THREE.DirectionalLight(0xffffff, 2.5); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 3;
scene.add(sun, sun.target);
const hemi = new THREE.HemisphereLight(0xcfe2ff, 0x8c7a62, 1.1); scene.add(hemi);

// 2-step toon ramp
const ramp = new THREE.DataTexture(new Uint8Array([118, 118, 118, 255, 255, 255, 255, 255]), 2, 1, THREE.RGBAFormat);
ramp.minFilter = ramp.magFilter = THREE.NearestFilter; ramp.needsUpdate = true;

// ---------- textures & materials ----------
const texCache = new Map();
export function tex(name, opts = {}, repeat = [1, 1]) {
  const key = name + JSON.stringify(opts) + repeat.join(',');
  if (texCache.has(key)) return texCache.get(key);
  const baseKey = name + JSON.stringify(opts);
  let base = texCache.get('__cv' + baseKey);
  if (!base) { base = paintCanvas(name, opts); texCache.set('__cv' + baseKey, base); }
  const t = new THREE.CanvasTexture(base); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]); t.anisotropy = 8; texCache.set(key, t); return t;
}
export function toon(o = {}) {
  if (typeof o === 'string') o = { color: o };
  const m = new THREE.MeshToonMaterial({ color: o.color ? new THREE.Color(o.color) : 0xffffff, gradientMap: ramp, side: o.side ?? THREE.FrontSide });
  if (o.tex) m.map = typeof o.tex === 'string' ? tex(o.tex, o.texOpts || {}, o.repeat || [1, 1]) : o.tex;
  if (o.emissive) { m.emissive = new THREE.Color(o.emissive); m.emissiveIntensity = o.emissiveI ?? 1; }
  if (o.transparent) { m.transparent = true; m.opacity = o.opacity ?? 1; }
  return m;
}
export function unlit(o = {}) { const m = new THREE.MeshBasicMaterial({ color: o.color || 0xffffff, side: THREE.DoubleSide }); if (o.map) { m.map = o.map; m.map.colorSpace = THREE.SRGBColorSpace; } return m; }

// add(geometry, material, {x,y,z, rx,ry,rz, s, parent, cast, receive, nd})
export function add(geo, mat, o = {}) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(o.x || 0, o.y || 0, o.z || 0); m.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0);
  if (o.s) Array.isArray(o.s) ? m.scale.set(...o.s) : m.scale.setScalar(o.s);
  m.castShadow = o.cast ?? true; m.receiveShadow = o.receive ?? true; if (o.nd) m.userData.nd = o.nd;
  (o.parent || scene).add(m); return m;
}
// Textured box with constant texel density. Bottom of the box sits at y. tile = metres per texture repeat.
export function tbox(w, h, d, look, o = {}) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, tile = o.tile || 2;
  const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) { const i = f * 4 + v; uv.setXY(i, uv.getX(i) * faces[f][0] / tile, uv.getY(i) * faces[f][1] / tile); }
  g.translate(0, h / 2, 0);
  const mat = look && look.isMaterial ? look : toon(typeof look === 'string' ? (PAINTER_NAMES.has(look) ? { tex: look, texOpts: o.texOpts || {}, color: o.color } : { color: look }) : look || {});
  return add(g, mat, o);
}
const PAINTER_NAMES = new Set(['planks', 'stone', 'brick', 'plaster', 'roof', 'grass', 'dirt', 'sand', 'marble', 'bark', 'leaves', 'water', 'metal', 'snow', 'fabric', 'flat']);

// ---------- sky ----------
const skyMat = new THREE.ShaderMaterial({
  side: THREE.BackSide, depthWrite: false, fog: false,
  uniforms: { top: { value: new THREE.Color() }, hor: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color() }, disc: { value: 0 }, stars: { value: 0 } },
  vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); vec4 p = modelViewMatrix*vec4(position,1.); gl_Position = projectionMatrix*p; }`,
  fragmentShader: `uniform vec3 top, hor, sunCol, sunDir; uniform float disc, stars; varying vec3 vDir;
    float h21(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
    void main(){ float y = clamp(vDir.y, 0., 1.); vec3 c = mix(hor, top, pow(y, .55));
      float s = max(dot(normalize(vDir), normalize(sunDir)), 0.); c += disc * (sunCol * smoothstep(.9985, .9992, s) * 2. + sunCol * pow(s, 24.) * .35);
      if (stars > 1.5) { vec3 d = normalize(vDir); vec3 g = floor(d * 260.); float st = step(.9975, h21(g.xy + g.z * 17.31)); c += st * (.6 + .4 * h21(g.zx)); }   // space: stars everywhere
      else if (stars > 0.) { vec2 g = floor(vDir.xz / max(vDir.y, .05) * 140.); float st = step(.9965, h21(g)); c += stars * st * smoothstep(.15, .5, y) * .9; }
      gl_FragColor = vec4(c, 1.); }`,
});
const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), skyMat); sky.userData.nd = 'sky'; sky.renderOrder = -1; sky.frustumCulled = false; scene.add(sky);

// ---------- cards (characters / fx / clouds) ----------
const cards = new Map();
const blobTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); const g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, 'rgba(20,12,24,.55)'); g.addColorStop(.6, 'rgba(20,12,24,.32)'); g.addColorStop(1, 'rgba(20,12,24,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); const t = new THREE.CanvasTexture(c); return t; })();
const cardNdMat = map => new THREE.ShaderMaterial({ uniforms: { map: { value: map } }, side: THREE.DoubleSide,
  vertexShader: `varying vec2 vUv; varying float vD; void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `uniform sampler2D map; varying vec2 vUv; varying float vD; void main(){ if (texture2D(map, vUv).a < .5) discard; gl_FragColor = vec4(0.,0.,0.,vD); }` });

function makeCard(id, wM, hM, cw, ch, originY) {
  const cv = document.createElement('canvas'); cv.width = cw; cv.height = ch;
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  const g = new THREE.PlaneGeometry(wM, hM); g.translate(0, hM / 2 - originY, 0);
  const mat = new THREE.MeshBasicMaterial({ map: t, alphaTest: 0.5, side: THREE.DoubleSide, fog: true });
  const mesh = new THREE.Mesh(g, mat); mesh.castShadow = true; mesh.receiveShadow = false; mesh.rotation.order = 'YXZ';
  mesh.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: t, alphaTest: 0.5 });
  mesh.userData.nd = 'card'; mesh.userData.ndMat = cardNdMat(t);
  const blob = new THREE.Mesh(new THREE.CircleGeometry(0.5, 24), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, fog: true }));
  blob.rotation.x = -Math.PI / 2; blob.userData.nd = 'hide'; blob.renderOrder = 1;
  scene.add(mesh, blob);
  const card = { id, cv, ctx: cv.getContext('2d'), tex: t, mesh, blob, key: '', used: true }; cards.set(id, card); return card;
}
function billboard(card, x, y, z, camPos, o = {}) {
  const m = card.mesh; m.visible = true; m.position.set(x, y, z);
  const yaw = o.yaw ?? Math.atan2(camPos.x - x, camPos.z - z);
  m.rotation.set(0, yaw, M.clamp(o.tilt || 0, -90, 90) * Math.PI / 180);
  const s = o.scale || 1; m.scale.set(s * (o.flip ? -1 : 1), s * (1 + (o.breathe || 0)), s);
  card.blob.visible = o.blob !== false; card.blob.position.set(x, (o.groundY ?? y) + 0.015, z); card.blob.scale.setScalar(s * (o.blobSize || 0.85));
  card.mesh.material.color.copy(o.tint || new THREE.Color(1, 1, 1)); card.used = true;
}

// ---------- render targets & post ----------
let rtColor = null, rtND = null, rtInk = null;
const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quadScene = new THREE.Scene();
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quadScene.add(quad);
const VS = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }`;
const ndWorld = new THREE.ShaderMaterial({ side: THREE.DoubleSide,
  vertexShader: `varying vec3 vN; varying float vD; void main(){ vec4 mv = modelViewMatrix*vec4(position,1.); vN = normalize(normalMatrix*normal); vD = -mv.z; gl_Position = projectionMatrix*mv; }`,
  fragmentShader: `varying vec3 vN; varying float vD; void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; gl_FragColor = vec4(n, vD); }` });
const ndSky = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, vertexShader: `void main(){ gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }`, fragmentShader: `void main(){ gl_FragColor = vec4(0.,0.,0.,10000.); }` });

const inkMat = new THREE.ShaderMaterial({ vertexShader: VS,
  uniforms: { tColor: { value: null }, tND: { value: null }, res: { value: new THREE.Vector2(W, H) }, px: { value: PX }, inkCol: { value: new THREE.Color('#0b0a0c') }, inkAmt: { value: 1 } },
  fragmentShader: `uniform sampler2D tColor, tND; uniform vec2 res; uniform float px, inkAmt; uniform vec3 inkCol; varying vec2 vUv;
    float ring(vec2 uv, vec4 c, float rad){ float h = 0.;
      for (int i = 0; i < 8; i++){ float a = float(i)*0.7853982 + rad*.13; vec2 o = vec2(cos(a), sin(a))*rad/res; vec4 nb = texture2D(tND, uv + o);
        bool card = length(nb.xyz) < .5 && nb.w < 9000.; if (card) continue;
        float dj = nb.w - c.w;
        if (dj > c.w*0.03 + 0.05) h += 1.;
        else if (nb.w < 9000. && dot(nb.xyz, c.xyz) < 0.80 && abs(dj) < c.w*0.08 + 0.25) h += .7; }
      return h; }
    void main(){ vec4 col = texture2D(tColor, vUv); vec4 c = texture2D(tND, vUv); float ink = 0.;
      if (length(c.xyz) > .5){ float r = mix(4.4, 2.8, smoothstep(6., 90., c.w))*px;
        ink = clamp((ring(vUv, c, r) + ring(vUv, c, r*.55)) / 2.5, 0., 1.) * (1. - smoothstep(140., 520., c.w)); }
      col.rgb = mix(col.rgb, inkCol, ink*inkAmt); gl_FragColor = vec4(col.rgb, 1.); }` });

const postMat = new THREE.ShaderMaterial({ vertexShader: VS,
  uniforms: { tIn: { value: null }, tND: { value: null }, res: { value: new THREE.Vector2(W, H) }, focus: { value: 5 }, cInf: { value: 0 },
    sat: { value: 1 }, gain: { value: 1 }, lift: { value: 0 }, liftCol: { value: new THREE.Color() }, vig: { value: .2 }, flash: { value: 0 }, flashCol: { value: new THREE.Color(1, 1, 1) }, fade: { value: 0 } },
  fragmentShader: `uniform sampler2D tIn, tND; uniform vec2 res; uniform float focus, cInf, sat, gain, lift, vig, flash, fade; uniform vec3 liftCol, flashCol; varying vec2 vUv;
    float coc(float d){ return min(cInf * abs(d - focus) / max(d, .001), cInf * 1.6); }
    void main(){ vec3 col;
      if (cInf < .3) col = texture2D(tIn, vUv).rgb;
      else { float cd = texture2D(tND, vUv).w; float cc = coc(cd); vec3 acc = texture2D(tIn, vUv).rgb; float wsum = 1.; float R = cInf * 1.6;
        for (int i = 1; i < 48; i++){ float fi = float(i); float r = sqrt(fi / 48.) * R; float a = fi * 2.39996323; vec2 o = vec2(cos(a), sin(a)) * r / res;
          float sd = texture2D(tND, vUv + o).w; float sc = coc(sd);
          float w = smoothstep(r - 1.5, r + .5, sc);
          if (sd > cd) w *= smoothstep(r - 1.5, r + .5, cc);
          acc += texture2D(tIn, vUv + o).rgb * w; wsum += w; }
        col = acc / wsum; }
      float l = dot(col, vec3(.2126, .7152, .0722)); col = mix(vec3(l), col, sat) * gain; col += lift * liftCol * (1. - clamp(l*2., 0., 1.));
      col = col / (1. + max(col - .85, 0.) * .6);
      vec2 q = vUv - .5; col *= 1. - vig * smoothstep(.25, .85, length(q * vec2(1., 1.25)) * 1.25);
      col = mix(col, flashCol, clamp(flash, 0., 1.)); col *= 1. - fade;
      gl_FragColor = vec4(clamp(col, 0., 1.), 1.);
      #include <colorspace_fragment>
    }` });

// ---------- 3D models (KayKit CC0 packs in assets/models; see references/MODELS.md) ----------
const PENDING = []; const gltfCache = new Map(); const loader = new GLTFLoader();
function loadGltf(name) {
  if (!gltfCache.has(name)) {
    const cat = name.split('/')[0];
    const tryExt = ext => new Promise((res, rej) => loader.load(`${ASSET_BASE}models/${name}.${ext}`, res, undefined, rej));
    gltfCache.set(name, tryExt('gltf').catch(() => tryExt('glb')).catch(e => { throw new Error(`model "${name}" not found in assets/models (${cat} pack). Check references/MODELS.md`); }));
  }
  return gltfCache.get(name);
}
function toonify(root, o) {
  root.traverse(m => {
    if (!m.isMesh) return;
    const src = Array.isArray(m.material) ? m.material : [m.material];
    const conv = src.map(mm => { const t = toon({ color: o.color || (mm.color ? '#' + mm.color.getHexString() : '#ffffff') });
      if (mm.map && !o.color) { t.map = mm.map; t.map.colorSpace = THREE.SRGBColorSpace; }
      if (mm.transparent) { t.transparent = true; t.opacity = mm.opacity; }
      if (o.tint) t.color.multiply(new THREE.Color(o.tint));
      if (o.emissive) { t.emissive = new THREE.Color(o.emissive); t.emissiveIntensity = o.emissiveI ?? 0.6; }
      return t; });
    m.material = Array.isArray(m.material) ? conv : conv[0]; m.castShadow = o.cast ?? true; m.receiveShadow = true;
  });
}
/** model('medieval/buildings/blue/building_tavern_blue', {x,y,z, ry, s | height | width, tint, color, parent}) -> THREE.Group (fills in once loaded) */
function model(name, o = {}) {
  const g = new THREE.Group(); g.position.set(o.x || 0, o.y || 0, o.z || 0); g.rotation.set(o.rx || 0, o.ry || 0, o.rz || 0); (o.parent || scene).add(g);
  g.userData.model = name;
  const p = loadGltf(name).then(gl => {
    const obj = gl.scene.clone(true); toonify(obj, o);
    const box = new THREE.Box3().setFromObject(obj), size = box.getSize(new THREE.Vector3());
    let s = o.s ?? 1; if (o.height) s = o.height / Math.max(size.y, 1e-3); if (o.width) s = o.width / Math.max(size.x, size.z, 1e-3);
    obj.scale.multiplyScalar(s);
    if (o.ground !== false) obj.position.y -= box.min.y * s;            // sit on y=0 of the group
    if (o.center) { obj.position.x -= (box.min.x + box.max.x) / 2 * s; obj.position.z -= (box.min.z + box.max.z) / 2 * s; }
    g.add(obj); g.userData.size = size.multiplyScalar(s);
  });
  PENDING.push(p); return g;
}

// ---------- world helper library (handed to story.buildWorld) ----------
const R = M.hash;
export const lib = {
  model,
  ground(size = 800, look = 'grass', o = {}) { const g = new THREE.PlaneGeometry(size, size); g.rotateX(-Math.PI / 2);
    return add(g, toon({ tex: look, texOpts: o.texOpts || {}, repeat: [size / (o.tile || 4), size / (o.tile || 4)], color: o.color }), { y: o.y || 0, cast: false }); },
  hill(x, z, r, color = '#79b35a', o = {}) { return add(new THREE.SphereGeometry(r, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), toon({ tex: 'grass', texOpts: { color }, repeat: [r / 6, r / 12] }), { x, y: o.y ?? -r * (o.sink ?? 0.55), z, cast: false, s: [1, o.squash || 0.8, 1] }); },
  mountain(x, z, r, h, o = {}) { const grp = new THREE.Group(); grp.position.set(x, 0, z); scene.add(grp);
    if (o.round) add(new THREE.SphereGeometry(r, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), toon({ color: o.color || '#8a8fa8' }), { s: [1, h / r, 1], parent: grp, cast: false });
    else add(new THREE.ConeGeometry(r, h, 9), toon({ color: o.color || '#8a8fa8' }), { y: h / 2, parent: grp, cast: false });
    if (o.snow !== false) add(new THREE.ConeGeometry(r * .32, h * .32, 7), toon({ color: '#f4f7fb' }), { y: h - h * .16 + .05, parent: grp, cast: false }); return grp; },
  tree(x, z, o = {}) { const t = o.type || 'round', s = o.s || 1, grp = new THREE.Group(); grp.position.set(x, o.y || 0, z); grp.scale.setScalar(s); scene.add(grp);
    add(new THREE.CylinderGeometry(.12, .2, t === 'palm' ? 4 : 1.6, 7), toon({ tex: 'bark', repeat: [1, 1] }), { y: t === 'palm' ? 2 : .8, parent: grp });
    const leaf = toon({ tex: 'leaves', texOpts: { color: o.color || (t === 'pine' ? '#2f6b45' : t === 'cypress' ? '#2e5e3a' : '#4f9a3c') }, repeat: [2, 2] });
    if (t === 'pine') for (let i = 0; i < 3; i++) add(new THREE.ConeGeometry(1.25 - i * .3, 1.6, 8), leaf, { y: 1.6 + i * .8, parent: grp });
    else if (t === 'cypress') add(new THREE.SphereGeometry(.7, 12, 10), leaf, { y: 2.8, s: [1, 3, 1], parent: grp });
    else if (t === 'palm') for (let i = 0; i < 6; i++) add(new THREE.ConeGeometry(.3, 2.2, 4), leaf, { y: 4, rz: Math.PI / 2.4, ry: i * 1.047, parent: grp });
    else { add(new THREE.IcosahedronGeometry(1.25, 1), leaf, { y: 2.3, parent: grp }); add(new THREE.IcosahedronGeometry(.8, 1), leaf, { x: .7, y: 2.0, z: .3, parent: grp }); }
    return grp; },
  bush(x, z, s = 1, color = '#4f9a3c') { return add(new THREE.IcosahedronGeometry(.6 * s, 1), toon({ tex: 'leaves', texOpts: { color } }), { x, y: .35 * s, z, s: [1, .75, 1] }); },
  rock(x, z, s = 1, color = '#9a958c') { return add(new THREE.DodecahedronGeometry(.6 * s, 0), toon({ color }), { x, y: .25 * s, z, ry: R(x * z) * 6, s: [1, .7, 1.1] }); },
  house(x, z, o = {}) { const w = o.w || 5, d = o.d || 4.5, h = o.h || 4.2, grp = new THREE.Group(); grp.position.set(x, o.y || 0, z); grp.rotation.y = o.ry || 0; scene.add(grp);
    tbox(w, h, d, toon({ tex: o.wallTex || 'plaster', texOpts: { color: o.wall || '#ecdcb8' }, repeat: [1, 1] }), { parent: grp, tile: 2.5 });
    const roofH = o.roofH || 2.2, rg = new THREE.CylinderGeometry(0.001, Math.max(w, d) * .78, roofH, 4, 1); rg.rotateY(Math.PI / 4);
    add(rg, toon({ tex: 'roof', texOpts: { color: o.roof || '#b94e32' }, repeat: [3, 2] }), { y: h + roofH / 2, s: [w / Math.max(w, d) * 1.02, 1, d / Math.max(w, d) * 1.02], parent: grp });
    tbox(1.1, 2.1, .12, toon({ tex: 'planks', texOpts: { color: o.door || '#7a4f2c', rows: 1 } }), { z: d / 2, parent: grp, tile: 2.2 });
    for (const sx of [-1, 1]) { tbox(.9, .9, .1, toon({ color: '#2b3550' }), { x: sx * w * .3, y: h * .52, z: d / 2 + .01, parent: grp });
      tbox(1.1, .12, .22, toon({ color: '#d7c8a8' }), { x: sx * w * .3, y: h * .52 - .1, z: d / 2 + .05, parent: grp }); }
    if (o.chimney !== false) tbox(.6, 1.6, .6, toon({ tex: 'brick', repeat: [1, 1] }), { x: w * .25, y: h + roofH * .4, z: -d * .15, parent: grp, tile: 1 });
    return grp; },
  well(x, z, o = {}) { const grp = new THREE.Group(); grp.position.set(x, 0, z); scene.add(grp);
    add(new THREE.CylinderGeometry(1, 1.05, .9, 16, 1, true), toon({ tex: 'stone', texOpts: { rows: 2 }, repeat: [3, 1], side: THREE.DoubleSide }), { y: .45, parent: grp });
    add(new THREE.TorusGeometry(1.02, .1, 6, 20), toon({ color: '#8f877a' }), { y: .9, rx: Math.PI / 2, parent: grp });
    const water = add(new THREE.CircleGeometry(.95, 20), toon({ color: o.water || '#2d5a7a' }), { y: o.level ?? .3, rx: -Math.PI / 2, parent: grp, cast: false });
    for (const s of [-1, 1]) tbox(.14, 2.2, .14, toon({ tex: 'planks', texOpts: { rows: 1 } }), { x: s * .95, parent: grp, tile: 1 });
    const roofG = new THREE.CylinderGeometry(.001, 1.6, .9, 4); roofG.rotateY(Math.PI / 4); add(roofG, toon({ tex: 'roof' , repeat: [2, 1] }), { y: 2.55, s: [1, 1, .6], parent: grp });
    grp.userData.water = water; return grp; },
  fence(x0, z0, x1, z1, o = {}) { const grp = new THREE.Group(); scene.add(grp); const n = Math.max(2, Math.round(Math.hypot(x1 - x0, z1 - z0) / 1.2)), mat = toon({ tex: 'planks', texOpts: { color: o.color || '#a07a4a', rows: 1 } });
    for (let i = 0; i <= n; i++) { const t = i / n; tbox(.12, 1, .12, mat, { x: M.lerp(x0, x1, t), z: M.lerp(z0, z1, t), parent: grp }); }
    const len = Math.hypot(x1 - x0, z1 - z0), ang = Math.atan2(x1 - x0, z1 - z0);
    for (const y of [.45, .8]) tbox(.06, .1, len, mat, { x: (x0 + x1) / 2, y, z: (z0 + z1) / 2, ry: ang, parent: grp, tile: 2 }); return grp; },
  water(x, z, w, d, o = {}) { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); const t = tex('water', { color: o.color || '#3f8fc6' }, [w / 6, d / 6]);
    const m = add(g, toon({ tex: t }), { x, y: o.y ?? 0.02, z, cast: false }); m.userData.flow = o.flow || [0.005, 0.003]; m.userData.flowTex = t; return m; },
  sign(text, o = {}) { const cv = signCanvas(text, { ...o, w: o.px || 1024, h: o.pxH || 512 }), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
    const w = o.w || 2, h = w * cv.height / cv.width, grp = new THREE.Group(); grp.position.set(o.x || 0, o.y || 0, o.z || 0); grp.rotation.y = o.ry || 0; scene.add(grp);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: t })); face.position.set(0, (o.post ?? 1) + h / 2 + .05, .052); face.material.polygonOffset = true; face.material.polygonOffsetFactor = -4; face.material.polygonOffsetUnits = -4; grp.add(face);   // polygon offset: no z-fighting at any distance
    tbox(w + .1, h + .1, .1, toon({ tex: 'planks', texOpts: { color: '#8a6236', rows: 1 } }), { y: o.post ?? 1, parent: grp });
    if ((o.post ?? 1) > 0) tbox(.14, o.post ?? 1, .14, toon({ tex: 'planks', texOpts: { rows: 1 } }), { parent: grp });
    return grp; },
  clouds(n = 10, o = {}) { const list = [];
    for (let i = 0; i < n; i++) { const cv = cloudCanvas(i + 1, o.tint || '#ffffff'), t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace;
      const s = 40 + R(i) * 50, m = new THREE.Mesh(new THREE.PlaneGeometry(s, s / 2), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, fog: false }));
      const ang = (o.arc ? o.arc[0] + (o.arc[1] - o.arc[0]) * (i / n) : R(i * 3.1) * 6.28), dist = o.dist || 600;
      m.position.set(Math.sin(ang) * dist, (o.h || 90) + R(i * 7.7) * 120, Math.cos(ang) * dist); m.userData.nd = 'hide'; m.userData.cloud = true; scene.add(m); list.push(m); }
    return list; },
  /** starfield(x, y, z, {n=9000, r=150, size=1.5, spin=0.0028}) -> Points: a drifting, twinkling star shell for space sets.
   *  Always-on background life (it covers the black sky that otherwise reads as dead frames). Two calls with different r/spin = parallax. */
  starfield(x = 0, y = 0, z = 0, o = {}) { const n = o.n || 9000, r = o.r || 150, pos = new Float32Array(n * 3), col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { const u = R(i * 1.31) * 2 - 1, th = R(i * 2.71 + 5) * Math.PI * 2, k = Math.sqrt(1 - u * u), w = 0.6 + R(i * 3.7) * 0.4, t = R(i * 9.1);
      pos.set([k * Math.cos(th) * r, u * r, k * Math.sin(th) * r], i * 3); col.set(t < 0.15 ? [w, w * 0.85, w * 0.6] : t < 0.3 ? [w * 0.7, w * 0.8, w] : [w, w, w], i * 3); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: o.size || 1.5, vertexColors: true, transparent: true, opacity: 0.9, depthWrite: false, fog: false }));
    pts.position.set(x, y, z); pts.userData.nd = 'hide'; pts.userData.spin = o.spin ?? 0.0028; scene.add(pts); return pts; },
  /** rain({amount=1 | f => 0..1, speed=1, slant=0.08, near=3.2, far=7.5}) -> Group: cartoon rain as two scrolling streak sheets
   *  riding in front of the lens (near = big fast streaks, far = fine ones). It is real full-frame motion (thin 1-px line rain is
   *  invisible to the motion gate and to phone viewers). Set `.userData.rain.amount` in worldAt, or pass a function of f. */
  rain(o = {}) { const grp = new THREE.Group(); grp.userData.rain = { amount: o.amount ?? 1, speed: o.speed ?? 1 }; grp.userData.nd = 'hide'; scene.add(grp);
    [[o.near ?? 3.2, 1.6, 11, 0.07, 0.4], [o.far ?? 7.5, 2.4, 23, 0.045, 0.45]].forEach(([d, rep, seed, sp, op]) => {
      const cv = document.createElement('canvas'); cv.width = 256; cv.height = 512; const c = cv.getContext('2d'); let q = seed; const r = () => ((q = (q * 16807) % 2147483647) / 2147483647); c.lineCap = 'round';
      for (let i = 0; i < 60; i++) { const x = r() * 256, y = r() * 512, L = 30 + r() * 50; c.strokeStyle = `rgba(${o.color || '225,235,248'},${0.3 + r() * 0.45})`; c.lineWidth = 1 + r() * 1.2;
        for (const oy of [0, 512]) { c.beginPath(); c.moveTo(x, y - oy); c.lineTo(x - L * (o.slant ?? 0.08), y + L - oy); c.stroke(); } }
      const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep);
      const h = 2 * d * Math.tan(THREE.MathUtils.degToRad(32)) * 1.3;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(h * 1.2, h), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, depthTest: false, fog: false, opacity: op }));
      m.position.z = -d; m.renderOrder = 999; m.frustumCulled = false; m.userData.nd = 'hide'; m.userData.sheet = { sp, op }; grp.add(m); });
    return grp; },
  ring(n, r, fn) { for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2 + R(i) * .3; fn(Math.sin(a) * r * (0.85 + R(i * 5) * .3), Math.cos(a) * r * (0.85 + R(i * 9) * .3), i); } },
};

// ---------- frame rendering ----------
let STORY = null, WORLD = null; const shotYaw = new Map();
const v3 = a => new THREE.Vector3(a[0], a[1], a[2]);
function setLight(P, focus, camPos, camLook) {
  const top = new THREE.Color(P.skyTop), hor = new THREE.Color(P.skyHor);
  skyMat.uniforms.top.value.copy(top); skyMat.uniforms.hor.value.copy(hor); skyMat.uniforms.disc.value = P.sunDisc || 0; skyMat.uniforms.stars.value = P.stars || 0;
  scene.fog.color.copy(hor); scene.fog.near = P.fogNear; scene.fog.far = P.fogFar;
  sun.color.set(P.sun); sun.intensity = P.sunI; hemi.color.set(P.hemiSky); hemi.groundColor.set(P.hemiGround); hemi.intensity = P.hemiI;
  sky.position.copy(camPos);
  return { cardTint: new THREE.Color(P.card), P };
}
function placeSun(P, shotId, camPos, camLook) {
  let yaw = shotYaw.get(shotId);
  if (yaw === undefined) { yaw = Math.atan2(camPos.x - camLook.x, camPos.z - camLook.z); shotYaw.set(shotId, yaw); }
  const az = (P.sunRelative === false ? 0 : yaw) + P.sunAz * Math.PI / 180, el = P.sunEl * Math.PI / 180;
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const span = M.clamp(camPos.distanceTo(camLook) * 1.1, 8, 60);
  sun.target.position.copy(camLook); sun.position.copy(camLook).addScaledVector(dir, 120);
  const sc = sun.shadow.camera; sc.left = -span; sc.right = span; sc.top = span; sc.bottom = -span; sc.near = 1; sc.far = 300; sc.updateProjectionMatrix();
  skyMat.uniforms.sunDir.value.copy(dir); skyMat.uniforms.sunCol.value.set(P.sun);
}

/**
 * init(story, {canvas, scale, assetBase}) — creates the renderer (on your canvas, or a new one appended to <body>),
 * builds the world (buildWorld may be async), waits for every 3D model and font, then returns {W, H}.
 */
export async function init(story, opts = {}) {
  let scale = opts.scale;
  if (scale === undefined) { try { scale = parseFloat(new URLSearchParams(globalThis.location?.search || '').get('scale') || '1'); } catch { scale = 1; } }
  let FAST = opts.fast; if (FAST === undefined) { try { FAST = new URLSearchParams(globalThis.location?.search || '').get('fast') === '1'; } catch { FAST = false; } }
  let mb = opts.mblur; if (mb === undefined) { try { const v = new URLSearchParams(globalThis.location?.search || '').get('mblur'); mb = v === null ? undefined : v === '1'; } catch { mb = undefined; } }
  MBLUR = mb === undefined ? !FAST : !!mb;   // CPU renders: cheaper shadows + MSAA
  const land = (opts.format || story.FORMAT) === 'landscape', bw = land ? 1920 : 1080, bh = land ? 1080 : 1920;
  W = Math.round(bw * scale / 2) * 2; H = Math.round(bh * scale / 2) * 2; PX = Math.min(W, H) / 1080;   // pixel sizes are per 1080 short side
  // re-init safe (Remotion Studio hot reload): drop the previous world, cards and GPU targets
  if (renderer) { try { renderer.dispose(); rtColor.dispose(); rtND.dispose(); rtInk.dispose(); for (const r of [rtA, rtB, rtS, rtP, rtQ]) r?.dispose(); } catch {} rtA = rtB = rtS = rtP = rtQ = null; }
  for (const o of [...scene.children]) if (o !== sky && o !== sun && o !== sun.target && o !== hemi) scene.remove(o);
  cards.clear(); PENDING.length = 0; shotYaw.clear(); if (rtA) { rtA.dispose(); rtB.dispose(); rtA = rtB = null; }
  if (opts.assetBase) ASSET_BASE = opts.assetBase.endsWith('/') ? opts.assetBase : opts.assetBase + '/';
  canvas = opts.canvas || (() => { const c = document.createElement('canvas'); document.body.appendChild(c); return c; })();
  renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(1); renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = FAST ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap; sun.shadow.mapSize.set(FAST ? 1024 : 2048, FAST ? 1024 : 2048); renderer.outputColorSpace = THREE.SRGBColorSpace;
  camera.aspect = W / H; camera.updateProjectionMatrix();
  rtColor = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: FAST ? 0 : 4 });
  rtND = new THREE.WebGLRenderTarget(W, H, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  rtInk = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
  Object.assign(inkMat.uniforms, {}); inkMat.uniforms.tColor.value = rtColor.texture; inkMat.uniforms.tND.value = rtND.texture; inkMat.uniforms.res.value.set(W, H); inkMat.uniforms.px.value = PX;
  postMat.uniforms.tIn.value = rtInk.texture; postMat.uniforms.tND.value = rtND.texture; postMat.uniforms.res.value.set(W, H);
  STORY = story;
  WORLD = (story.buildWorld ? await story.buildWorld({ THREE, scene, add, tbox, toon, unlit, tex, lib, M, camera, model: lib.model }) : null) || {};
  await Promise.all(PENDING);
  await document.fonts?.ready; return { W, H };
}
export async function dispose() { try { renderer?.dispose(); rtColor?.dispose(); rtND?.dispose(); rtInk?.dispose(); } catch {} }

function drawFrame(f, target = null, camF = f) {
  const S = STORY, shot = S.shotAt(f);
  const C = S.camAt(camF); const camPos = v3(C.pos), camLook = v3(C.look);
  camera.fov = C.fov ?? 40; camera.position.copy(camPos); camera.up.set(0, 1, 0); camera.lookAt(camLook); camera.rotateZ((C.roll || 0) * Math.PI / 180); camera.updateProjectionMatrix();
  const P = presetOf(S.lightAt ? S.lightAt(f) : shot.light || 'day');
  const { cardTint } = setLight(P, 0, camPos, camLook); cardTint.lerp(new THREE.Color(1, 1, 1), 1 - (S.cardLight ?? 0.35)); placeSun(P, shot.id, camPos, camLook);
  // world animation
  if (S.worldAt) S.worldAt(f, WORLD, { THREE, scene, camera, M });
  scene.traverse(o => { if (o.userData.flowTex) { o.userData.flowTex.offset.set(f * o.userData.flow[0], f * o.userData.flow[1]); } if (o.userData.spin && o.isPoints) { o.rotation.set(0.2 + f * o.userData.spin * 0.6, f * o.userData.spin, 0); o.material.opacity = 0.75 + 0.2 * Math.sin(f * 0.21); } if (o.userData.rain) { const R0 = o.userData.rain, amt = typeof R0.amount === 'function' ? R0.amount(f) : R0.amount; o.position.copy(camera.position); o.quaternion.copy(camera.quaternion); o.visible = amt > 0.02;
    for (const m of o.children) { const sh = m.userData.sheet; m.material.map.offset.set(-f * sh.sp * 0.07 * R0.speed, f * sh.sp * R0.speed); m.material.opacity = sh.op * Math.min(1, amt * 1.3); } } if (o.userData.cloud) { o.userData.base = o.userData.base || o.position.clone(); o.position.set(o.userData.base.x + f * 0.06, o.userData.base.y, o.userData.base.z); o.lookAt(camPos); o.material.color.set(P.card); } });   // clouds always drift
  // cards
  for (const c of cards.values()) { c.used = false; }
  for (const a of (S.actorsAt ? S.actorsAt(f) : [])) {
    const seed = a.seed ?? hashStr(a.id), life = M.idle(f, seed);
    const opts = { arms: Array.isArray(a.arms) ? a.arms.map(p => p.map(v => Math.round(v))) : a.arms, legs: a.legs, phase: a.phase !== undefined ? M.q(a.phase, 0.05) : undefined, face: a.face, look: a.look ?? (a.still || a.noDarts ? undefined : M.eyeDart(f, seed)), prop: a.prop, propL: a.propL, propOpts: a.propOpts, propOptsL: a.propOptsL, mirror: a.flip ? true : undefined,
      propAng: a.propAng !== undefined ? Math.round(a.propAng) : undefined, propAngL: a.propAngL, headTilt: Math.round(a.headTilt || 0), bob: M.q(a.bob || 0, .1), tears: a.tears,
      blink: a.blink ?? (a.noBlink ? false : M.blinkAt(f, seed)), f: (a.arms === 'wave' || a.arms === 'dig' || a.face === 'talk' || a.face === 'cry' || a.tears) ? f : 0 };
    let card = cards.get(a.id) || makeCard(a.id, DESIGN.CARD_W, DESIGN.CARD_H, 1200, 2000, (1000 - DESIGN.SOLE) * DESIGN.UNIT);
    const key = JSON.stringify([a.who, opts]);
    if (key !== card.key) { const c = card.ctx; c.setTransform(1, 0, 0, 1, 0, 0); c.clearRect(0, 0, 1200, 2000); c.setTransform(2, 0, 0, 2, 0, 0); drawCharacter(c, a.who, opts); card.tex.needsUpdate = true; card.key = key; }
    billboard(card, a.x, a.y || 0, a.z, camPos, { scale: a.scale || 1, flip: a.flip, tilt: (a.tilt || 0) + (a.still ? 0 : life.sway), breathe: (a.still ? 0 : life.breathe) - (a.squash || 0), groundY: a.groundY ?? (a.y || 0), blob: a.blob, tint: cardTint, yaw: a.yaw });
  }
  let fi = 0;
  for (const e of (S.fxAt ? S.fxAt(f) : [])) {
    const id = e.id || `fx${fi++}`; let card = cards.get(id) || makeCard(id, 1, 1, 400, 400, 0.05);
    const t = M.clamp(e.t ?? 0), key = JSON.stringify([e.type, e.species, e.color, Math.round(t * 60) / 60, e.type === 'animal' ? Math.round((e.f ?? f) / 2) : 0]);
    if (key !== card.key) { card.ctx.clearRect(0, 0, 400, 400); drawFx(card.ctx, e.type, t, { ...e, f: e.f ?? f }); card.tex.needsUpdate = true; card.key = key; }
    billboard(card, e.x, e.y || 0, e.z, camPos, { scale: e.size || 1, flip: e.flip, tilt: e.tilt || 0, blob: e.blob ?? (e.type === 'animal'), blobSize: .6, tint: e.unlit ? new THREE.Color(1, 1, 1) : cardTint });
  }
  for (const c of cards.values()) if (!c.used) { c.mesh.visible = false; c.blob.visible = false; }

  // pass 1: colour
  renderer.setRenderTarget(rtColor); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.shadowMap.autoUpdate = true; renderer.render(scene, camera);
  // pass 2: normal + depth
  const saved = new Map(); const fog = scene.fog; scene.fog = null; renderer.shadowMap.autoUpdate = false;
  scene.traverse(o => { if (!o.isMesh) return; saved.set(o, [o.material, o.visible]); const k = o.userData.nd;
    if (k === 'hide') o.visible = false; else if (k === 'card') o.material = o.userData.ndMat; else if (k === 'sky') o.material = ndSky; else o.material = ndWorld; });
  renderer.setRenderTarget(rtND); renderer.setClearColor(0x000000, 1); renderer.clear(); renderer.render(scene, camera);
  for (const [o, [m, v]] of saved) { o.material = m; o.visible = v; } scene.fog = fog;
  // pass 3: ink
  quad.material = inkMat; renderer.setRenderTarget(rtInk); renderer.render(quadScene, quadCam);
  // pass 4: DOF + grade to screen
  const D = S.dofAt ? S.dofAt(f) : null, G = S.gradeAt ? S.gradeAt(f) : {};
  const U = postMat.uniforms; U.focus.value = D?.focus ?? 5; U.cInf.value = (D?.cInf ?? 0) * PX;
  U.sat.value = P.sat * (G.sat ?? 1); U.gain.value = P.gain * (G.gain ?? 1); U.lift.value = P.lift; U.liftCol.value.set(P.liftCol); U.vig.value = P.vig;
  let flash = G.flash ?? 0; if ((shot.flashIn || shot.in === 'flash') && f - shot.a < 6) flash = Math.max(flash, 1 - (f - shot.a) / 6);
  U.flash.value = flash; U.flashCol.value.set(G.flashCol || '#ffffff'); U.fade.value = G.fade ?? 0;
  quad.material = postMat; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam);
}

// Transitions between shots (shot.in): 'dissolve' = moving cross-dissolve (the outgoing picture keeps drifting while the
// new one fades in; the most common scene change in top story Shorts), 'whip' = speed-whip with directional motion blur,
// 'flash' (or flashIn: true) = 6-frame white flash (use only for literal light: explosions, lightning). Default: cut.
const TR = { dissolve: 10, whip: 6 };
let rtA = null, rtB = null;
const blendMat = new THREE.ShaderMaterial({ vertexShader: VS,
  uniforms: { tA: { value: null }, tB: { value: null }, t: { value: 0 }, zoomA: { value: 0 }, rblurA: { value: 0 }, rblurB: { value: 0 }, blurA: { value: 0 }, blurB: { value: 0 }, dir: { value: new THREE.Vector2(1, 0) }, res: { value: new THREE.Vector2(1, 1) } },
  fragmentShader: `uniform sampler2D tA, tB; uniform float t, zoomA, blurA, blurB, rblurA, rblurB; uniform vec2 dir, res; varying vec2 vUv;
    vec3 smp(sampler2D tex, vec2 uv, float blur){ if (blur < .5) return texture2D(tex, uv).rgb; vec3 a = vec3(0.);
      for (int i = 0; i < 16; i++){ float k = (float(i) / 15. - .5) * blur; a += texture2D(tex, clamp(uv + dir * k / res, 0., 1.)).rgb; } return a / 16.; }
    vec3 rsmp(sampler2D tex, vec2 uv, float r, float blur){ if (r < .002) return smp(tex, uv, blur); vec3 a = vec3(0.);   // zoom blur: streaks out from the centre
      for (int i = 0; i < 16; i++){ float k = 1. - r * float(i) / 15.; a += texture2D(tex, clamp((uv - .5) * k + .5, 0., 1.)).rgb; } return a / 16.; }
    void main(){ vec2 ua = (vUv - .5) / (1. + zoomA) + .5;
      vec3 c = mix(rsmp(tA, ua, rblurA, blurA), rsmp(tB, vUv, rblurB, blurB), t); gl_FragColor = vec4(c, 1.);
      #include <colorspace_fragment>
    }` });
// Camera motion blur (a light 90-degree shutter): on fast camera moves the frame is the average of several camera positions
// inside the shutter window, so whip-ins and crane moves streak like real footage instead of strobing. Slow drift costs
// nothing (one sample). Off in fast CPU mode unless ?mblur=1; ?mblur=0 turns it off.
let MBLUR = true, rtS = null, rtP = null, rtQ = null;
function camSpeedPx(f) {   // approx. screen motion (px at output height) of the camera between f-0.5 and f+0.5
  const a = STORY.camAt(f - 0.5), b = STORY.camAt(f + 0.5), dir = c => { const d = v3(c.look).sub(v3(c.pos)); return { n: d.clone().normalize(), L: d.length() }; };
  const A = dir(a), B = dir(b), ang = Math.acos(M.clamp(A.n.dot(B.n), -1, 1)) * 180 / Math.PI;
  const par = (v3(b.pos).distanceTo(v3(a.pos)) / Math.max(0.5, A.L)) * 180 / Math.PI;
  const fov = a.fov ?? 40, roll = Math.abs((b.roll || 0) - (a.roll || 0)) * 0.5, zoom = Math.abs((b.fov ?? 40) - fov) * 0.5;
  return (ang + par + roll + zoom) * H / fov;
}
function ensureRT() {
  const mk = () => new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType });
  if (!rtA) { rtA = mk(); rtB = mk(); }
  if (!rtS) { rtS = mk(); rtP = mk(); rtQ = mk(); }
}
function blit(src, other, t, target) {   // target = mix(src, other, t), no blur/zoom
  const U = blendMat.uniforms; U.tA.value = src.texture; U.tB.value = (other || src).texture; U.t.value = t;
  U.blurA.value = 0; U.blurB.value = 0; U.zoomA.value = 0; U.rblurA.value = 0; U.rblurB.value = 0; U.res.value.set(W, H);
  quad.material = blendMat; renderer.setRenderTarget(target); renderer.render(quadScene, quadCam);
}
function drawBlurred(f, target) {
  const shot = STORY.shotAt(f);
  // 90-degree shutter (a quarter of the per-frame motion), streak capped at 2.5 % of the frame height: fast moves read as
  // motion, but faces never smear into mush (cartoon look, not a film camera)
  // (v3: 160-degree shutter, streaks up to 5 % of the frame: measured on top story Shorts, fast moves streak hard)
  const speed = MBLUR && f > shot.a && f < shot.b - 1 ? camSpeedPx(f) : 0, cap = 0.05 * H;
  const shutter = Math.min(0.45, speed > 0 ? cap / speed : 0), px = speed * shutter;
  if (px < 3 * PX) { drawFrame(f, target); return; }
  ensureRT();
  const n = Math.min(14, Math.max(3, Math.ceil(px / (4 * PX)) + 1));
  let acc = rtP, spare = rtQ;
  for (let i = 0; i < n; i++) {
    const cf = M.clamp(f + (i / (n - 1) - 0.5) * shutter, shot.a, shot.b - 1);
    if (i === 0) { drawFrame(f, acc, cf); continue; }
    drawFrame(f, rtS, cf); blit(acc, rtS, 1 / (i + 1), spare); [acc, spare] = [spare, acc];   // running mean
  }
  blit(acc, null, 0, target);
}
// Loop ending (vertical Shorts by default; story `export const LOOP = false` to turn off, or a number of frames): the last
// ~8 frames dissolve into frame 0, so when the Short replays it flows straight back into the hook instead of a dead stop.
function loopLen() {
  const L = STORY.LOOP ?? ((STORY.FORMAT || 'vertical') !== 'landscape');
  return L === true ? 8 : (typeof L === 'number' ? L : 0);
}
export function renderFrame(f) {
  const shot = STORY.shotAt(f), kind = shot.in || null, len = shot.inLen || TR[kind] || 0, k = f - shot.a;
  const LL = loopLen(), FR = STORY.FRAMES, inTr = len && k < len && shot.a > 0;
  if (LL && FR && f >= FR - LL && !inTr) {
    ensureRT(); drawBlurred(f, rtA); drawFrame(0, rtB);
    const U = blendMat.uniforms; U.tA.value = rtA.texture; U.tB.value = rtB.texture; U.res.value.set(W, H);
    U.t.value = M.smooth((f - (FR - LL) + 1) / (LL + 1)); U.blurA.value = 0; U.blurB.value = 0; U.zoomA.value = 0.03 * U.t.value; U.rblurA.value = 0.05 * U.t.value; U.rblurB.value = 0.05 * (1 - U.t.value);
    quad.material = blendMat; renderer.setRenderTarget(null); renderer.render(quadScene, quadCam);
    return canvas;
  }
  if (!len || k >= len || shot.a <= 0) { drawBlurred(f, null); return canvas; }
  if (!rtA) { rtA = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }); rtB = new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType }); }
  drawFrame(shot.a - 1, rtA); drawFrame(f, rtB);                       // last frame of the outgoing shot + the new frame
  const t = (k + 1) / (len + 1), U = blendMat.uniforms;
  U.tA.value = rtA.texture; U.tB.value = rtB.texture; U.res.value.set(W, H);
  if (kind === 'whip') {
    const dx = shot.whipDir ?? 1; U.dir.value.set(dx, 0); U.t.value = M.smoother(t);
    U.blurA.value = 260 * PX * M.easeIn(t) + 40 * PX; U.blurB.value = 260 * PX * (1 - M.easeOut(t)); U.zoomA.value = 0.04 * t; U.rblurA.value = 0; U.rblurB.value = 0;
  } else {   // moving dissolve, v3: the outgoing picture rushes forward with a zoom blur while the new one settles out of it
    U.t.value = M.smooth(t); U.blurA.value = 0; U.blurB.value = 0; U.zoomA.value = 0.12 * M.easeIn(t) + 0.03 * t;
    U.rblurA.value = 0.15 * M.easeIn(t) + 0.02; U.rblurB.value = 0.08 * (1 - M.easeOut(t));
  }
  quad.material = blendMat; renderer.setRenderTarget(null); renderer.render(quadScene, quadCam);
  return canvas;
}
function hashStr(s) { let h = 0; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0; return Math.abs(h % 1000) / 10; }

