// Procedural low-poly characters with real limb animation.
import * as THREE from 'three';

const TAU = Math.PI * 2;
const lerp = (a, b, k) => a + (b - a) * k;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

function mat(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.0, flatShading: true, ...extra });
}
function mesh(geo, m, cast = true) {
  const o = new THREE.Mesh(geo, m);
  o.castShadow = cast; o.receiveShadow = true;
  return o;
}

// ---------------------------------------------------------------- DOG
export function makeDog(c) {
  const coat = mat(c.coat), coat2 = mat(c.coat2), dark = mat(c.dark), accent = mat(c.accent, { roughness: 0.6 });
  const eyeM = new THREE.MeshStandardMaterial({ color: 0x111111, emissive: c.eye || 0x000000, emissiveIntensity: 0.8 });

  const root = new THREE.Group();          // world transform (position / heading)
  const rig = new THREE.Group();           // pose offsets (lunge, lying down)
  root.add(rig);
  const torso = new THREE.Group();
  torso.position.y = 0.58;
  rig.add(torso);

  const body = mesh(new THREE.CapsuleGeometry(0.2, 0.46, 3, 8), coat);
  body.rotation.x = Math.PI / 2;
  torso.add(body);
  const chest = mesh(new THREE.SphereGeometry(0.215, 8, 6), coat2);
  chest.position.set(0, -0.03, 0.2); chest.scale.set(0.95, 1, 0.9);
  torso.add(chest);
  if (c.lean) torso.scale.set(0.88, 0.95, 1.04);           // slim, athletic build (Thai Ridgeback)
  if (c.ridge) { // the ridge of hair growing the wrong way along the spine
    const rg = mesh(new THREE.BoxGeometry(0.06, 0.035, 0.46), mat(c.dark)); rg.position.set(0, 0.2, -0.02); torso.add(rg);
    for (const k of [-1, 1]) { const w = mesh(new THREE.SphereGeometry(0.035, 6, 4), mat(c.dark)); w.position.set(0.025 * k, 0.205, 0.2); torso.add(w); }
  }
  if (c.saddle) { // darker patch on the back (Bangkaew)
    const s = mesh(new THREE.CapsuleGeometry(0.205, 0.3, 3, 8), dark);
    s.rotation.x = Math.PI / 2; s.position.set(0, 0.03, -0.05); s.scale.set(1.02, 1, 0.95);
    torso.add(s);
  }
  if (c.ruff) { // thick fluffy mane around the neck (Bangkaew)
    const ruff = mesh(new THREE.SphereGeometry(0.2, 9, 7), coat2); ruff.position.set(0, 0.07, 0.3); ruff.scale.set(1.1, 1.05, 0.75); torso.add(ruff);
  }
  // gear by role
  const gear = new THREE.Group(); torso.add(gear);
  if (c.gear === 'vest' || c.gear === 'medic') {
    const v = mesh(new THREE.CylinderGeometry(0.225, 0.225, 0.3, 8, 1, true), accent);
    v.rotation.x = Math.PI / 2; v.position.z = 0.02; gear.add(v);
    if (c.gear === 'medic') {
      const w = mat(0xf3ece0);
      const a = mesh(new THREE.BoxGeometry(0.02, 0.12, 0.04), w); a.position.set(0.23, 0.02, 0.02); gear.add(a);
      const b = mesh(new THREE.BoxGeometry(0.02, 0.04, 0.12), w); b.position.set(0.23, 0.02, 0.02); gear.add(b);
    }
  }
  if (c.gear === 'beads' || c.gear === 'scarf') {
    const ring = mesh(new THREE.TorusGeometry(0.17, 0.035, 6, 14), accent);
    ring.position.set(0, 0.1, 0.36); ring.rotation.x = Math.PI / 2.4; torso.add(ring);
    if (c.gear === 'beads') {
      const cloth = mesh(new THREE.BoxGeometry(0.3, 0.02, 0.32), mat(0xd9b04a, { emissive: 0x3a2a00 }));
      cloth.position.set(0, 0.215, -0.02); torso.add(cloth);
    }
  }

  // neck + head
  const neck = new THREE.Group(); neck.position.set(0, 0.08, 0.32); torso.add(neck);
  const neckM = mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.26, 7), coat);
  neckM.position.set(0, 0.1, 0.04); neckM.rotation.x = 0.55; neck.add(neckM);
  const head = new THREE.Group(); head.position.set(0, 0.22, 0.12); neck.add(head);
  const skull = mesh(new THREE.SphereGeometry(0.14, 8, 6), coat); skull.scale.set(1, 0.92, 1.08); head.add(skull);
  const snout = mesh(new THREE.BoxGeometry(0.12, 0.09, 0.17), c.mask ? dark : coat2); snout.position.set(0, -0.03, 0.15); head.add(snout);
  const nose = mesh(new THREE.BoxGeometry(0.06, 0.045, 0.04), dark); nose.position.set(0, 0.0, 0.245); head.add(nose);
  const jaw = new THREE.Group(); jaw.position.set(0, -0.07, 0.08); head.add(jaw);
  const jawM = mesh(new THREE.BoxGeometry(0.1, 0.035, 0.15), coat2); jawM.position.set(0, 0, 0.07); jaw.add(jawM);
  for (const s of [-1, 1]) {
    const e = mesh(new THREE.SphereGeometry(0.024, 6, 4), eyeM, false); e.position.set(0.065 * s, 0.035, 0.115); head.add(e);
    if (c.brows) { const b = mesh(new THREE.SphereGeometry(0.022, 6, 4), coat2, false); b.position.set(0.06 * s, 0.085, 0.11); b.scale.set(1.2, 0.8, 0.6); head.add(b); } // "four eyes": tan spots above the eyes
    const ear = new THREE.Group(); ear.position.set(0.075 * s, 0.11, -0.02); head.add(ear);
    const earM = mesh(new THREE.ConeGeometry(0.055, c.floppy ? 0.13 : 0.15, 4), c.earDark ? dark : coat);
    earM.position.y = 0.065; ear.add(earM);
    if (c.floppy) { ear.rotation.z = 2.3 * s; ear.position.y = 0.06; }
    else ear.rotation.z = -0.18 * s;
  }
  if (c.gear === 'goggles') {
    const strap = mesh(new THREE.TorusGeometry(0.135, 0.018, 5, 14), dark); strap.position.set(0, 0.07, 0.0); strap.rotation.x = Math.PI / 2 - 0.25; head.add(strap);
    for (const s2 of [-1, 1]) { const lens = mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 8), accent); lens.rotation.x = Math.PI / 2 - 0.25; lens.position.set(0.055 * s2, 0.1, 0.11); head.add(lens); }
  }
  if (c.gear === 'hat') {
    const hat = mesh(new THREE.CylinderGeometry(0.1, 0.12, 0.08, 8), accent); hat.position.set(0, 0.15, -0.01); head.add(hat);
    const brim = mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.015, 10), accent); brim.position.set(0, 0.115, 0.02); head.add(brim);
  }

  // tail
  const tail = new THREE.Group(); tail.position.set(0, 0.1, -0.32); torso.add(tail);
  const tailM = mesh(new THREE.ConeGeometry(c.fluffy ? 0.07 : 0.045, 0.32, 5), c.tailTip ? coat2 : coat);
  tailM.rotation.x = -Math.PI / 2; tailM.position.z = -0.15; tail.add(tailM);
  const tailBase = c.curl ? 0.85 : 0; // Thai dogs carry the tail curled up over the back
  if (c.curl) { const tip = mesh(new THREE.ConeGeometry(c.fluffy ? 0.05 : 0.034, 0.16, 5), c.tailTip ? coat2 : coat); tip.position.set(0, 0.06, -0.3); tip.rotation.x = Math.PI * 0.15; tail.add(tip); }

  // legs: FL, FR, HL, HR
  const legs = [];
  const legDefs = [[0.115, 0.23, 1], [-0.115, 0.23, 1], [0.115, -0.23, 0], [-0.115, -0.23, 0]];
  for (const [x, z, front] of legDefs) {
    const hip = new THREE.Group(); hip.position.set(x, -0.05, z); torso.add(hip);
    const up = mesh(new THREE.CylinderGeometry(front ? 0.052 : 0.065, 0.045, 0.25, 6), coat);
    up.position.y = -0.12; hip.add(up);
    const knee = new THREE.Group(); knee.position.y = -0.24; hip.add(knee);
    const low = mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.22, 6), c.socks ? coat2 : coat);
    low.position.y = -0.11; knee.add(low);
    const paw = mesh(new THREE.BoxGeometry(0.08, 0.04, 0.11), c.socks ? coat2 : dark);
    paw.position.set(0, -0.225, 0.025); knee.add(paw);
    legs.push({ hip, knee, front });
  }

  // animation state
  const P = { phase: 0, t: 0, act: null, actT: 0, actDur: 0 };
  // smoothed pose channels
  const S = { ty: 0.58, tpx: 0, tpz: 0, trz: 0, tz: 0, hx: 0, hy: 0, jaw: 0, tailX: 0.5, tailY: 0, legs: [0, 0, 0, 0], knees: [0, 0, 0, 0], legZ: [0, 0, 0, 0], rigY: 0 };

  function play(name, dur) { P.act = name; P.actT = 0; P.actDur = dur; }

  // state: {speed, mode: 'move'|'down'|'channel'|'dead', slowed}
  function update(dt, st) {
    P.t += dt;
    const sp = st.speed || 0;
    const run = smooth(3.0, 5.0, sp);
    const moveAmt = smooth(0.15, 1.2, sp);
    const stride = lerp(0.85, 1.7, run);
    P.phase = (P.phase + (sp / stride) * dt * TAU) % TAU;
    const ph = P.phase;
    // trot offsets vs gallop offsets
    const offT = [0, Math.PI, Math.PI, 0];
    const offG = [0, 0.55, Math.PI * 0.95, Math.PI * 1.5];
    const T = {
      ty: 0.58, tpx: 0, tpz: 0, trz: 0, tz: 0, hx: 0, hy: 0, jaw: 0,
      tailX: 0.55, tailY: 0, legs: [0, 0, 0, 0], knees: [0, 0, 0, 0], legZ: [0, 0, 0, 0], rigY: 0,
    };
    const amp = lerp(0.45, 0.85, run) * moveAmt;
    for (let i = 0; i < 4; i++) {
      const off = lerp(offT[i], offG[i], run);
      const s = Math.sin(ph + off), c = Math.cos(ph + off);
      T.legs[i] = amp * s;
      const lift = Math.max(0, c) * amp * 1.3;
      T.knees[i] = legs[i].front ? lift : -lift;
    }
    T.ty = 0.58 + Math.abs(Math.sin(ph)) * 0.035 * moveAmt + run * 0.02 * Math.sin(ph * 1);
    T.tpx = -run * 0.09 * Math.sin(ph) + (1 - moveAmt) * Math.sin(P.t * 2) * 0.01;
    T.hx = moveAmt * (0.1 + run * 0.15) + (1 - moveAmt) * (Math.sin(P.t * 0.7) * 0.06);
    T.hy = (1 - moveAmt) * Math.sin(P.t * 0.45) * 0.35;
    T.tailX = lerp(0.65, 0.15, run);
    T.tailY = Math.sin(P.t * (moveAmt > 0.5 ? 9 : 12)) * lerp(0.6, 0.2, moveAmt);

    const mode = st.mode || 'move';
    if (mode === 'channel') { // sit, front paws up working the seal
      T.ty = 0.46; T.tpx = -0.55; T.tz = -0.05;
      T.legs = [0.55, 0.55, -1.3, -1.3]; T.knees = [0, 0, 1.9, 1.9];
      T.hx = 0.25 + Math.sin(P.t * 6) * 0.05; T.hy = 0; T.tailX = 1.1;
      T.tailY = Math.sin(P.t * 4) * 0.3;
    }
    if (mode === 'down' || mode === 'dead') { // lying on its side
      T.ty = 0.24; T.trz = 1.45; T.tpx = 0;
      T.legs = [0.35, 0.15, -0.3, -0.45]; T.knees = [0.3, 0.2, -0.3, -0.2];
      T.hx = mode === 'dead' ? 0.4 : 0.2 + Math.sin(P.t * 1.5) * 0.08; T.hy = 0; T.tailX = 1.4; T.tailY = 0;
      T.jaw = 0.12;
    }

    // one-shot actions layered on top
    if (P.act) {
      P.actT += dt;
      const k = clamp(P.actT / P.actDur, 0, 1);
      const bell = Math.sin(Math.PI * k);
      if (P.act === 'bark') {
        T.hx = -0.55 * bell; T.jaw = 0.55 * bell; T.ty += 0.05 * bell; T.tpx = -0.12 * bell;
        T.legs[0] += -0.25 * bell; T.legs[1] += -0.25 * bell;
      } else if (P.act === 'attack') {
        const lunge = k < 0.35 ? -0.4 * (k / 0.35) : Math.sin(Math.PI * (k - 0.35) / 0.65);
        T.tz = 0.38 * Math.max(0, lunge) - 0.08 * Math.max(0, -lunge);
        T.tpx = 0.18 * Math.max(0, lunge) - 0.2 * Math.max(0, -lunge);
        T.hx = 0.35 * bell; T.jaw = 0.6 * bell;
        T.legs[0] += -0.8 * Math.max(0, lunge); T.legs[1] += -0.8 * Math.max(0, lunge);
        T.legs[2] += 0.6 * Math.max(0, lunge); T.legs[3] += 0.6 * Math.max(0, lunge);
      } else if (P.act === 'dodge') {
        T.trz = Math.sin(TAU * k) * 0.35; T.ty += 0.18 * bell;
        T.legs = [-0.9 * bell, -0.9 * bell, 0.9 * bell, 0.9 * bell];
      } else if (P.act === 'skill') {
        T.ty += 0.3 * bell; T.tpx = -0.6 * bell; T.hx = -0.4 * bell; T.jaw = 0.4 * bell;
        T.legs[0] -= 1.1 * bell; T.legs[1] -= 1.1 * bell;
      } else if (P.act === 'hit') { // flinch: recoil, head jerk, legs buckle
        T.trz += 0.35 * bell; T.tz -= 0.25 * bell; T.hx -= 0.5 * bell; T.ty -= 0.08 * bell; T.jaw = 0.4 * bell;
        T.legs[0] += 0.5 * bell; T.legs[1] += 0.5 * bell;
      } else if (P.act === 'heal') { // sit and lift head, glowing
        T.ty = 0.5; T.tpx = -0.35 * bell; T.hx = -0.35 * bell; T.legs[2] = -1.0 * bell; T.legs[3] = -1.0 * bell; T.knees[2] = 1.5 * bell; T.knees[3] = 1.5 * bell;
        T.tailY = Math.sin(P.t * 14) * 0.6;
      } else if (P.act === 'revive') {
        T.ty += 0.15 * bell;
      }
      if (k >= 1) P.act = null;
    }

    // smooth toward targets
    const a = 1 - Math.exp(-dt * 16);
    for (const key of ['ty', 'tpx', 'tpz', 'trz', 'tz', 'hx', 'hy', 'jaw', 'tailX', 'tailY', 'rigY']) S[key] = lerp(S[key], T[key], a);
    for (let i = 0; i < 4; i++) {
      S.legs[i] = lerp(S.legs[i], T.legs[i], a);
      S.knees[i] = lerp(S.knees[i], T.knees[i], a);
      legs[i].hip.rotation.x = S.legs[i];
      legs[i].knee.rotation.x = S.knees[i];
    }
    torso.position.y = S.ty; torso.position.z = S.tz;
    torso.rotation.x = S.tpx; torso.rotation.z = S.trz;
    neck.rotation.x = S.hx; neck.rotation.y = S.hy;
    jaw.rotation.x = S.jaw;
    tail.rotation.x = S.tailX + tailBase * Math.max(0, 1 - Math.max(0, S.tailX - 0.7)); tail.rotation.y = S.tailY;
  }

  return { root, update, play, setTint(v) { for (const m of [coat, coat2, dark]) m.emissive.setRGB(v, v * 0.7, v * 0.15); } };
}

// ---------------------------------------------------------------- GHOST
const ghostVS = `
uniform float uTime; varying vec3 vN; varying vec3 vV; varying float vY; varying vec2 vUv;
void main(){
  vUv = uv; vec3 p = position; vY = p.y;
  float low = clamp(1.0 - p.y / 2.2, 0.0, 1.0);
  float a = atan(p.z, p.x);
  float w = sin(uTime * 2.6 + a * 3.0 + p.y * 2.5) * 0.09 * low + sin(uTime * 4.1 + a * 7.0) * 0.03 * low;
  p.xz *= 1.0 + w;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`;
const ghostFS = `
uniform float uTime; uniform vec3 uColor; uniform vec3 uRim; uniform float uFlash; uniform float uAlpha;
varying vec3 vN; varying vec3 vV; varying float vY; varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
void main(){
  float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.0);
  float t = vY / 2.2;
  float flow = n2(vec2(vUv.x * 14.0, vY * 3.0 - uTime * 0.8)) * 0.6 + n2(vec2(vUv.x * 30.0, vY * 6.0 - uTime * 1.6)) * 0.4;
  float tatter = smoothstep(0.0, 0.35, t + (flow - 0.5) * 0.45);
  float alpha = (0.55 + fr * 0.6) * tatter * uAlpha;
  vec3 col = mix(uColor, uRim, fr) + uRim * flow * 0.25 * (1.0 - t) + vec3(uFlash);
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(col, alpha);
}`;
function gradTex(top, bottom, w = 32, h = 128) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(1, bottom); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  // ragged edges
  g.globalCompositeOperation = 'destination-out';
  for (let y = 0; y < h; y += 4) { const e = Math.random() * w * 0.25 * (y / h); g.fillRect(0, y, e, 4); g.fillRect(w - e, y, e, 4); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const GHOST_LOOKS = [
  { c: 0x2a1048, rim: 0xc7a2ff, skin: 0xcfc2e6, skinE: 0x5a3f94, light: 0x9a5cff, crown: true, sx: 1, sy: 1, hair: '#0c0616' },           // ตายโหง
  { c: 0x2b3038, rim: 0xe6eeff, skin: 0xe2e6ee, skinE: 0x6a7488, light: 0xbcd0ff, crown: false, sx: 0.95, sy: 1, hair: '#d6dbe6' },       // สัมภเวสี
  { c: 0x14301e, rim: 0xe0c870, skin: 0xb9c8a0, skinE: 0x4a5a2a, light: 0xd8c070, crown: true, sx: 1.1, sy: 0.95, hair: '#0f1a0c', urn: true }, // เฝ้าทรัพย์
  { c: 0x2a2018, rim: 0xc8b49a, skin: 0x8a7a6a, skinE: 0x3a2a1a, light: 0xb07a50, crown: false, sx: 0.72, sy: 1.45, hair: '#1a120c', thin: true }, // เปรต
];
export function makeGhost(type = 0) {
  const L = GHOST_LOOKS[type] || GHOST_LOOKS[0];
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const U = { uTime: { value: 0 }, uColor: { value: new THREE.Color(L.c) }, uRim: { value: new THREE.Color(L.rim) }, uFlash: { value: 0 }, uAlpha: { value: 1 } };
  const dressMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: ghostVS, fragmentShader: ghostFS, transparent: true, side: THREE.DoubleSide, depthWrite: false });
  const skin = new THREE.MeshStandardMaterial({ color: L.skin, emissive: L.skinE, emissiveIntensity: 0.45, roughness: 0.55 });
  const hairM = new THREE.MeshStandardMaterial({ map: gradTex(L.hair, 'rgba(12,6,22,0)'), color: 0xffffff, transparent: true, roughness: 0.8, side: THREE.DoubleSide, depthWrite: false });
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a845, emissive: 0x5a3a00, metalness: 0.7, roughness: 0.35 });
  const eyeM = new THREE.MeshBasicMaterial({ color: 0xf6ecff });
  const socketM = new THREE.MeshBasicMaterial({ color: 0x0a0414 });

  // flowing dress (lathe) with shader
  const pts = [];
  for (let k = 0; k <= 18; k++) { const y = k / 18; pts.push(new THREE.Vector2(0.17 + Math.pow(1 - y, 1.8) * 0.85 + Math.sin(y * 9) * 0.02, y * 2.2)); }
  const dress = new THREE.Mesh(new THREE.LatheGeometry(pts, 28), dressMat); dress.position.y = -0.3; body.add(dress);
  // torn cloth ribbons trailing behind
  const ribbonMat = new THREE.MeshBasicMaterial({ map: gradTex('rgba(170,120,255,0.75)', 'rgba(60,20,120,0)'), transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
  const ribbons = [];
  for (let k = 0; k < 7; k++) {
    const a = Math.PI + (k / 6 - 0.5) * 2.2, rg = new THREE.Group(); rg.position.set(Math.sin(a) * 0.3, 1.6, Math.cos(a) * 0.3); rg.rotation.y = a; body.add(rg);
    const len = 1.4 + Math.random() * 0.8, m = new THREE.Mesh(new THREE.PlaneGeometry(0.22, len, 1, 6), ribbonMat); m.position.y = -len / 2; rg.add(m);
    ribbons.push({ g: rg, ph: Math.random() * 6.28, base: m.geometry.attributes.position.array.slice(), m });
  }
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.35, 4, 10), dressMat); chest.position.y = 2.05; body.add(chest);
  const sash = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 5, 16), gold); sash.rotation.x = Math.PI / 2; sash.position.y = 1.82; body.add(sash);
  const neckl = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 5, 16), gold); neckl.rotation.x = Math.PI / 2.3; neckl.position.set(0, 2.3, 0.02); body.add(neckl);

  const headG = new THREE.Group(); headG.position.y = 2.56; body.add(headG);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 14), skin); head.scale.set(0.88, 1.12, 0.95); headG.add(head);
  const crown = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.26, 8), gold); crown.position.y = 0.27; headG.add(crown); crown.visible = L.crown;
  const crownBand = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.02, 4, 16), gold); crownBand.rotation.x = Math.PI / 2; crownBand.position.y = 0.15; headG.add(crownBand); crownBand.visible = L.crown;
  if (L.thin) { head.scale.set(0.6, 0.85, 0.7); const mouth = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 4), socketM); mouth.position.set(0, -0.08, 0.11); headG.add(mouth); }
  for (const sd of [-1, 1]) {
    const so = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 6), socketM); so.position.set(0.058 * sd, 0.02, 0.13); so.scale.set(1.3, 0.8, 0.6); headG.add(so);
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.018, 6, 4), eyeM); e.position.set(0.058 * sd, 0.02, 0.152); headG.add(e);
  }
  // long hair: many tapered strands down the back and over the shoulders
  const hair = [];
  for (let k = 0; k < 18; k++) {
    const a = (k / 17 - 0.5) * 3.6, front = Math.abs(a) > 1.4;
    const strand = new THREE.Group(); strand.position.set(Math.sin(a) * 0.15, 0.1, -Math.cos(a) * 0.13 + (front ? 0.05 : -0.02)); strand.rotation.y = a * 0.5;
    const len = (front ? 1.0 : 1.5) + Math.random() * 0.6;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.13, len, 1, 5), hairM); m.position.y = -len / 2; strand.add(m); headG.add(strand);
    hair.push({ g: strand, ph: Math.random() * 6.28 });
  }
  // thin arms with long nails, sleeves of the same ghostly cloth
  const arms = [];
  for (const sd of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(0.24 * sd, 2.25, 0); body.add(sh);
    const sleeve = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.5, 10, 1, true), dressMat); sleeve.position.y = -0.22; sleeve.rotation.x = Math.PI; sh.add(sleeve);
    const up = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.6, 8), skin); up.position.y = -0.3; sh.add(up);
    const el = new THREE.Group(); el.position.y = -0.6; sh.add(el);
    const lo = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.026, 0.55, 8), skin); lo.position.y = -0.27; el.add(lo);
    const br = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.012, 4, 10), gold); br.rotation.x = Math.PI / 2; br.position.y = -0.42; el.add(br);
    for (let f = 0; f < 4; f++) { const claw = new THREE.Mesh(new THREE.ConeGeometry(0.011, 0.2, 4), skin); claw.position.set((f - 1.5) * 0.02, -0.63, 0.02); claw.rotation.x = Math.PI + 0.15; el.add(claw); }
    arms.push({ sh, el, s: sd });
  }
  if (L.urn) { // treasure urn held at the chest
    const urn = new THREE.Mesh(new THREE.LatheGeometry([0, 0.12, 0.17, 0.15, 0.09, 0.11].map((r, i) => new THREE.Vector2(r, i * 0.07)), 12), gold);
    urn.position.set(0, 1.55, 0.32); body.add(urn);
    const glow = new THREE.PointLight(0xffd27a, 2, 3, 2); glow.position.set(0, 1.9, 0.35); body.add(glow);
  }
  body.scale.set(L.sx, L.sy, L.sx);
  const light = new THREE.PointLight(L.light, 7, 11, 1.6); light.position.y = 1.8; root.add(light);
  // phase-1 barrier: hex shield with soft glow
  const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(1.55, 2), new THREE.MeshBasicMaterial({ color: 0x8f5cff, transparent: true, opacity: 0.14, wireframe: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  shield.position.y = 1.4 * L.sy; shield.scale.set(1, L.sy, 1); root.add(shield);
  // mist: soft sprites drifting up from the hem
  const cc = document.createElement('canvas'); cc.width = cc.height = 64; const cg = cc.getContext('2d');
  const rg = cg.createRadialGradient(32, 32, 0, 32, 32, 32); rg.addColorStop(0, 'rgba(255,255,255,0.9)'); rg.addColorStop(0.4, 'rgba(255,255,255,0.35)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
  cg.fillStyle = rg; cg.fillRect(0, 0, 64, 64); const cloudTex = new THREE.CanvasTexture(cc);
  const mist = [];
  for (let k = 0; k < 14; k++) {
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: cloudTex, color: 0x9d70ff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
    root.add(sp); mist.push({ sp, t: Math.random(), a: Math.random() * 6.28, r: 0.3 + Math.random() * 0.6 });
  }

  const P = { t: 0, act: null, actT: 0, actDur: 0, flash: 0 };
  const S = { lean: 0, armX: [0.2, 0.2], armZ: [0, 0], elb: [-0.3, -0.3], bob: 0, tilt: 0, scale: 1 };
  function play(name, dur) { P.act = name; P.actT = 0; P.actDur = dur; }
  function flash() { P.flash = 1; }
  function update(dt, st) {
    P.t += dt;
    const sp = st.speed || 0;
    const T = { lean: Math.min(0.35, sp * 0.05), armX: [0.25, 0.25], armZ: [0.15, -0.15], elb: [-0.35, -0.35], bob: Math.sin(P.t * 1.6) * 0.15, tilt: 0, scale: 1 };
    T.armX = [0.25 + Math.sin(P.t * 1.3) * 0.12, 0.25 + Math.sin(P.t * 1.3 + 1) * 0.12];
    if (st.dashing) { T.lean = 0.75; T.armX = [-1.2, -1.2]; T.elb = [0, 0]; }
    if (st.stunned) { T.tilt = Math.sin(P.t * 30) * 0.12; T.lean = -0.25; T.armX = [0.6, 0.6]; }
    if (P.act) {
      P.actT += dt;
      const k = Math.min(1, P.actT / P.actDur);
      if (P.act === 'windup') { T.armX = [-2.4 * k, -2.4 * k]; T.armZ = [0.5, -0.5]; T.lean = -0.2 * k; T.elb = [-0.6, -0.6]; }
      else if (P.act === 'strike') { const b = Math.sin(Math.PI * k); T.armX = [-2.4 + 3.4 * Math.min(1, k * 2), -2.4 + 3.4 * Math.min(1, k * 2)]; T.lean = 0.6 * b; T.elb = [0, 0]; }
      else if (P.act === 'scream') { const b = Math.sin(Math.PI * k); T.armX = [-1.4 * b, -1.4 * b]; T.armZ = [1.0 * b, -1.0 * b]; T.lean = -0.35 * b; }
      else if (P.act === 'hit') { const b = Math.sin(Math.PI * k); T.lean = -0.3 * b; T.tilt = 0.2 * b; }
      if (k >= 1) P.act = null;
    }
    if (st.dead) { T.scale = 0.001; T.lean = -0.5; }
    const a = 1 - Math.exp(-dt * 10);
    S.lean += (T.lean - S.lean) * a; S.bob += (T.bob - S.bob) * a; S.tilt += (T.tilt - S.tilt) * a;
    S.scale += (T.scale - S.scale) * (st.dead ? dt * 1.2 : a);
    for (let k = 0; k < 2; k++) {
      S.armX[k] += (T.armX[k] - S.armX[k]) * a; S.armZ[k] += (T.armZ[k] - S.armZ[k]) * a; S.elb[k] += (T.elb[k] - S.elb[k]) * a;
      arms[k].sh.rotation.x = S.armX[k]; arms[k].sh.rotation.z = S.armZ[k]; arms[k].el.rotation.x = S.elb[k];
    }
    body.position.y = 0.35 + S.bob; body.rotation.x = S.lean; body.rotation.z = S.tilt;
    root.scale.setScalar(Math.max(0.001, S.scale));
    U.uTime.value = P.t; P.flash = Math.max(0, P.flash - dt * 4);
    U.uFlash.value = P.flash * 0.8 + (st.stunned ? 0.15 + Math.sin(P.t * 20) * 0.1 : 0);
    skin.emissiveIntensity = 0.45 + P.flash * 2;
    for (const h of hair) { h.g.rotation.x = -0.12 - S.lean * 0.8 - sp * 0.05 + Math.sin(P.t * 2 + h.ph) * 0.08; h.g.rotation.z = Math.sin(P.t * 1.7 + h.ph) * 0.07; }
    for (const r of ribbons) { r.g.rotation.x = -0.25 - sp * 0.09 + Math.sin(P.t * 2.2 + r.ph) * 0.2; r.g.rotation.z = Math.sin(P.t * 1.5 + r.ph) * 0.15; }
    for (const m of mist) {
      m.t += dt * 0.35; if (m.t > 1) { m.t = 0; m.a = Math.random() * 6.28; m.r = 0.3 + Math.random() * 0.6; }
      m.sp.position.set(Math.cos(m.a + P.t * 0.3) * m.r * (1 + m.t), 0.1 + m.t * 1.4, Math.sin(m.a + P.t * 0.3) * m.r * (1 + m.t));
      const sc = 0.7 + m.t * 1.3; m.sp.scale.set(sc, sc, 1); m.sp.material.opacity = Math.sin(Math.PI * m.t) * 0.35 * (st.dead ? 0 : 1);
    }
    shield.visible = !!st.shield; shield.rotation.y += dt * 0.6; shield.rotation.x += dt * 0.2;
    shield.material.opacity = 0.12 + Math.sin(P.t * 3) * 0.04 + P.flash * 0.4;
    light.intensity = st.dead ? 0 : 7 + P.flash * 10;
  }
  function setFade(a) { U.uAlpha.value = a; skin.transparent = a < 1; skin.opacity = a; hairM.opacity = a; ribbonMat.opacity = a; for (const m of mist) m.sp.visible = a > 0.5; light.visible = a > 0.3; }
  return { root, update, play, flash, setFade };
}
