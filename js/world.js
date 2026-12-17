// The cursed temple map: visuals, colliders, nav grid.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// 3D map pieces (assets/map/map_<id>.glb). Loaded in the background at startup; a piece that is not
// loaded yet when a match starts simply uses the procedural version below.
export const MAP_PIECES = ['chedi', 'ubosot', 'wall', 'tree', 'bush', 'sala', 'shrine', 'altar']; // headless Buddha taken out on request
const pieces = new Map();
const gl = new GLTFLoader();
export const piecesReady = Promise.allSettled(MAP_PIECES.map(async (id) => {
  try {
    const g = await gl.loadAsync(new URL(`../assets/map/map_${id}.glb`, import.meta.url).href);
    // see-through parts (leaf cards) are drawn as cut-outs, so they sort correctly and cast leafy shadows
    g.scene.traverse((o) => { if (o.isMesh && o.material.transparent) { o.material.transparent = false; o.material.alphaTest = 0.5; o.material.depthWrite = true; o.material.side = THREE.DoubleSide; } });
    pieces.set(id, g.scene);
  }
  catch (e) { console.warn('[map piece] keeping procedural', id, e); }
}));
// bodhi tree model at a given scale (1 = 8 m tall), random turn
function placeTree(scene, x, z, k) {
  const src = pieces.get('tree'); if (!src) return false;
  const o = src.clone(true); o.scale.setScalar(k); o.position.set(x, 0, z); o.rotation.y = Math.random() * 6.28;
  o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
  scene.add(o); return true;
}
// a wall collider is tiled with the 3m wall piece, stretched to fit exactly, with varied heights
function placeWall(scene, cx, cz, hw, hd) {
  const src = pieces.get('wall'); if (!src) return false;
  const along = hw > hd, len = (along ? hw : hd) * 2, thick = (along ? hd : hw) * 2, n = Math.max(1, Math.round(len / 3));
  for (let i = 0; i < n; i++) {
    const o = src.clone(true), t = (i + 0.5) / n - 0.5, flip = Math.random() < 0.5 ? Math.PI : 0;
    o.scale.set(len / n / 3, 0.85 + Math.random() * 0.45, thick / 0.5);
    o.rotation.y = (along ? 0 : Math.PI / 2) + flip;
    o.position.set(cx + (along ? t * len : 0), 0, cz + (along ? 0 : t * len));
    o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    scene.add(o);
  }
  return true;
}
// place a piece so its footprint (widest side) is `size` metres; returns false when the piece is not available
function placePiece(scene, id, x, z, size, rotY = 0) {
  const src = pieces.get(id); if (!src) return false;
  const o = src.clone(true);
  const box = new THREE.Box3().setFromObject(o); const w = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) || 1;
  o.scale.setScalar(size / w); o.position.set(x, 0, z); o.rotation.y = rotY;
  o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; m.material = m.material.clone(); if (m.material.map) m.material.map = m.material.map.clone(); } });
  scene.add(o); return true;
}

// The base layout is authored at 1x and spread out by K, so the temple grounds are bigger and full of cover.
export const K = 1.45;
export const BOUNDS = { x0: -58, x1: 58, z0: -41, z1: 41 };
const sp = (a) => a.map((r) => [r[0] * K, r[1] * K, ...r.slice(2)]);
// obstacles in XZ. boxes: [cx, cz, hw, hd, kind]; circles: [x, z, r, kind]
const A_BOXES = [
  ...sp([
    [0, -15, 7.2, 4.8, 'temple'],
    [-12, 6, 4, 0.45, 'wall'], [14, 4, 0.45, 4, 'wall'], [-6, 18, 5, 0.45, 'wall'],
    [26, 20, 0.45, 4, 'wall'], [-26, -21, 4, 0.45, 'wall'], [34, 3, 0.45, 3, 'wall'], [6, -1, 2.5, 0.45, 'wall'],
    [-33, 20, 2.6, 2.1, 'sala'],
    [-22, -6, 0.45, 3, 'wall'], [-4, 12, 3, 0.45, 'wall'], [28, -6, 3, 0.45, 'wall'], [10, 18, 0.45, 2.5, 'wall'],
    [-30, 12, 3, 0.45, 'wall'], [20, -22, 0.45, 3, 'wall'], [-12, -14, 2.5, 0.45, 'wall'], [34, 18, 2.5, 0.45, 'wall'],
  ]),
  // outer ruins that screen the hidden magic points
  [-47, -2, 0.45, 4, 'wall'], [-52, 6, 3, 0.45, 'wall'], [3, 30, 4, 0.45, 'wall'], [14, 36, 0.45, 3, 'wall'],
  [45, -18, 0.45, 4, 'wall'], [54, -24, 3, 0.45, 'wall'], [-20, -30, 0.45, 3.5, 'wall'], [-30, -34, 3, 0.45, 'wall'],
  [36, 34, 3.5, 0.45, 'wall'], [-38, 30, 0.45, 3.5, 'wall'], [-24, 34, 3, 0.45, 'wall'],
  [44, 8, 0.45, 3, 'wall'], [-8, -33, 3, 0.45, 'wall'], [24, 0, 0.45, 2.5, 'wall'], [-40, -24, 0.45, 2.5, 'wall'],
  [52, 28, 2.5, 2, 'sala'], [-52, -32, 2.5, 2, 'sala'],
];
const A_HIDES = [
  ...sp([[-34, -20, 3], [12, -14, 3], [-16, 16, 3.2], [34, 10, 3], [-2, -24, 3], [-26, 6, 2.6], [22, 24, 2.6]]),
  [-50, 14, 3.4], [44, -30, 3.4], [26, 38, 3], [-40, 36, 3], [54, 0, 3], [-12, -38, 3], [8, 20, 2.8], [-30, -2, 2.8],
];
const A_CIRCLES = [
  ...sp([
    [-20, 10, 3.4, 'chedi'], [22, 10, 1.9, 'ruin'], [-30, -11, 1.8, 'ruin'], [12, -25, 1.6, 'ruin'],
    [19, -11, 1.7, 'banyan'], [-1, 24.3, 2.7, 'pond'],
    [-36, -24, 0.7, 'tree'], [36, -21, 0.7, 'tree'], [-8, 24, 0.7, 'tree'], [31, 24, 0.7, 'tree'],
    [-36, 7, 0.7, 'tree'], [4, 12, 0.7, 'tree'], [-14, -6, 0.7, 'tree'], [-2, 4, 0.6, 'tree'],
  ]),
  [-54, -14, 0.7, 'tree'], [-46, 32, 0.7, 'tree'], [-32, 38, 0.7, 'tree'], [20, 30, 0.7, 'tree'], [33, 39, 0.7, 'tree'],
  [52, -26, 0.7, 'tree'], [50, 36, 0.7, 'tree'], [-14, 34, 0.7, 'tree'], [46, -38, 0.7, 'tree'], [-30, -26, 0.7, 'tree'],
  [56, 12, 0.7, 'tree'], [-56, 24, 0.7, 'tree'], [2, -36, 0.7, 'tree'], [36, -2, 0.7, 'tree'], [-46, 8, 0.7, 'tree'],
  [38, 18, 1.6, 'ruin'], [-44, -36, 1.6, 'ruin'], [-6, 38, 1.5, 'ruin'],
];
// six hidden places a magic point can appear; each match uses three of them
const A_SEAL_SPOTS = [
  [-53, 0, 'ซากกำแพงตะวันตก'], [8, 35, 'หลังสระบัว'], [51, -18, 'มุมกำแพงตะวันออก'],
  [-21, -37, 'ป่าช้าเก่าทิศใต้'], [46, 30, 'ศาลาร้างตะวันออกเฉียงเหนือ'], [-30, 32, 'ลานเจดีย์ทิศเหนือ'],
];
const A_CHEST_SPOTS = [
  ...sp([[-24, -2], [-16, 22], [-2, 10], [10, 6], [20, 24], [36, -4], [28, -24], [4, -25],
    [-12, -22], [-36, -16], [-28, 24], [16, -18], [-6, -4], [26, 2], [-20, -14], [38, 14]]),
  [-50, -20], [30, 38], [54, 8], [-40, 22], [12, -38], [-18, 40],
];
const A_SPAWNS = sp([
  [-36, 0], [-24, 18], [-10, 12], [2, 18], [16, 14], [30, 16], [36, -8], [24, -20],
  [8, -22], [-8, -24], [-22, -16], [-4, 0],
]);


// ---- map 2: วัดป่าเงาจันทร์ (Lanna forest temple): wooden halls, bell tower, bamboo groves, ferns
const B_BOXES = [
  [0, -12, 7.5, 5, 'viharn'], [18, 6, 2, 2, 'belltower'], [-30, 22, 2.8, 2.2, 'sala'], [34, -24, 2.8, 2.2, 'sala'],
  [-22, -4, 0.35, 4, 'fence'], [10, 16, 4, 0.35, 'fence'], [30, 10, 0.35, 4, 'fence'], [-10, 24, 4, 0.35, 'fence'],
  [-40, -10, 4, 0.35, 'fence'], [44, 2, 0.35, 4, 'fence'], [-8, -30, 4, 0.35, 'fence'], [20, -30, 0.35, 3.5, 'fence'],
  [-46, 30, 3, 0.35, 'fence'], [48, 28, 0.35, 3.5, 'fence'], [6, 34, 3.5, 0.35, 'fence'], [-30, -34, 3, 0.35, 'fence'],
];
const B_CIRCLES = [
  [-14, -2, 2.6, 'stupa'], [26, -10, 1.8, 'stupa'],
  [-36, 4, 2.2, 'bamboo'], [-26, 12, 2, 'bamboo'], [-48, -22, 2.4, 'bamboo'], [-18, -22, 2, 'bamboo'], [8, -26, 2.2, 'bamboo'],
  [24, 22, 2.2, 'bamboo'], [40, 14, 2, 'bamboo'], [50, -12, 2.4, 'bamboo'], [36, -36, 2, 'bamboo'], [-4, 30, 2, 'bamboo'],
  [-52, 12, 2.2, 'bamboo'], [14, 38, 1.8, 'bamboo'], [-24, 36, 2, 'bamboo'], [54, 36, 2, 'bamboo'], [-40, -36, 2, 'bamboo'],
  [-30, -16, 0.8, 'tree'], [12, -2, 0.8, 'tree'], [-8, 12, 0.8, 'tree'], [38, -2, 0.8, 'tree'], [-46, 20, 0.8, 'tree'],
  [30, 32, 0.8, 'tree'], [-16, 38, 0.8, 'tree'], [2, -38, 0.8, 'tree'], [46, -30, 0.8, 'tree'], [-54, -2, 0.8, 'tree'],
  [20, -18, 0.8, 'tree'], [-34, -26, 0.8, 'tree'],
];
const B_HIDES = [[-30, 4, 3.2], [-8, -22, 3.2], [16, 28, 3], [44, -20, 3.2], [-44, 28, 3], [34, 4, 2.8], [-52, -30, 3], [2, 20, 2.8], [-20, 28, 2.8], [52, 18, 3], [26, -36, 3], [-38, -6, 2.6]];
const B_SEAL_SPOTS = [
  [-50, 4, 'ดงไผ่ตะวันตก'], [-2, 37, 'ลานไผ่ทิศเหนือ'], [52, -4, 'ชายป่าตะวันออก'],
  [-28, -30, 'ศาลาร้างทิศใต้'], [40, 34, 'หลังรั้วไม้ตะวันออก'], [14, -36, 'ลานหินกลางป่า'],
];
const B_CHEST_SPOTS = [[-34, -2], [-20, 16], [-2, 8], [8, 4], [24, 14], [42, -8], [30, -30], [4, -32], [-14, -30], [-50, -16], [-38, 30], [20, -20],
  [-6, -4], [36, 22], [-28, -22], [50, 10], [-48, 22], [28, 40], [54, -32], [-54, 36], [10, -12], [-18, 4]];
const B_SPAWNS = [[-44, 0], [-32, 26], [-14, 18], [2, 26], [20, 18], [40, 24], [46, -6], [32, -18], [12, -32], [-12, -36], [-30, -22], [-4, 2]];

export const MAPS = {
  ayutthaya: { name: 'วัดร้างต้องคำสาป', style: 'อยุธยา', boxes: A_BOXES, circles: A_CIRCLES, hides: A_HIDES, seals: A_SEAL_SPOTS, chests: A_CHEST_SPOTS, spawns: A_SPAWNS },
  lanna: { name: 'วัดป่าเงาจันทร์', style: 'ล้านนา', boxes: B_BOXES, circles: B_CIRCLES, hides: B_HIDES, seals: B_SEAL_SPOTS, chests: B_CHEST_SPOTS, spawns: B_SPAWNS },
};
// live arrays shared with the simulation and nav grid; setMap swaps their contents in place
export const BOXES = [], CIRCLES = [], HIDES = [], SEAL_SPOTS = [], CHEST_SPOTS = [], SPAWNS = [];
export let MAP_ID = 'ayutthaya';
export const inHide = (p) => HIDES.some(([x, z, r]) => Math.hypot(p.x - x, p.z - z) < r);
export function setMap(id) {
  const m = MAPS[id] || MAPS.ayutthaya; MAP_ID = MAPS[id] ? id : 'ayutthaya';
  for (const [dst, src] of [[BOXES, m.boxes], [CIRCLES, m.circles], [HIDES, m.hides], [SEAL_SPOTS, m.seals], [CHEST_SPOTS, m.chests], [SPAWNS, m.spawns]]) { dst.length = 0; dst.push(...src); }
  buildGrid();
}
// ---------------------------------------------------------------- collision
export function resolve(p, r) {
  for (const [x, z, rr] of CIRCLES) {
    const dx = p.x - x, dz = p.z - z, d = Math.hypot(dx, dz), m = rr + r;
    if (d < m && d > 1e-6) { p.x = x + dx / d * m; p.z = z + dz / d * m; }
  }
  for (const [cx, cz, hw, hd] of BOXES) {
    const qx = Math.max(cx - hw, Math.min(p.x, cx + hw)), qz = Math.max(cz - hd, Math.min(p.z, cz + hd));
    const dx = p.x - qx, dz = p.z - qz, d = Math.hypot(dx, dz);
    if (d < r) {
      if (d > 1e-6) { p.x = qx + dx / d * r; p.z = qz + dz / d * r; }
      else { // inside: push out along smallest axis
        const ox = hw - Math.abs(p.x - cx), oz = hd - Math.abs(p.z - cz);
        if (ox < oz) p.x = cx + Math.sign(p.x - cx || 1) * (hw + r); else p.z = cz + Math.sign(p.z - cz || 1) * (hd + r);
      }
    }
  }
  p.x = Math.max(BOUNDS.x0 + r + 0.5, Math.min(BOUNDS.x1 - r - 0.5, p.x));
  p.z = Math.max(BOUNDS.z0 + r + 0.5, Math.min(BOUNDS.z1 - r - 0.5, p.z));
}

function segCircle(ax, az, bx, bz, cx, cz, r) {
  const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((cx - ax) * dx + (cz - az) * dz) / l2));
  return Math.hypot(ax + dx * t - cx, az + dz * t - cz) < r;
}
function segBox(ax, az, bx, bz, cx, cz, hw, hd) {
  // Liang-Barsky
  let t0 = 0, t1 = 1; const dx = bx - ax, dz = bz - az;
  const p = [-dx, dx, -dz, dz], q = [ax - (cx - hw), (cx + hw) - ax, az - (cz - hd), (cz + hd) - az];
  for (let i = 0; i < 4; i++) {
    if (p[i] === 0) { if (q[i] < 0) return false; }
    else { const t = q[i] / p[i]; if (p[i] < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } }
  }
  return true;
}
// line of sight: blocked by temple, walls, chedi, sala, banyan (not thin trees)
export function los(a, b) {
  for (const [cx, cz, hw, hd] of BOXES) if (segBox(a.x, a.z, b.x, b.z, cx, cz, hw, hd)) return false;
  for (const [x, z, r, k] of CIRCLES) if (k !== 'tree' && k !== 'pond' && segCircle(a.x, a.z, b.x, b.z, x, z, r * 0.9)) return false;
  return true;
}

// ---------------------------------------------------------------- nav grid + A*
const CELL = 1, GX0 = BOUNDS.x0, GZ0 = BOUNDS.z0;
const GW = Math.round((BOUNDS.x1 - BOUNDS.x0) / CELL) + 1, GH = Math.round((BOUNDS.z1 - BOUNDS.z0) / CELL) + 1;
const grid = new Uint8Array(GW * GH);
function buildGrid() {
  const m = 0.75;
  for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
    const x = GX0 + i * CELL, z = GZ0 + j * CELL;
    let b = x < BOUNDS.x0 + 1.2 || x > BOUNDS.x1 - 1.2 || z < BOUNDS.z0 + 1.2 || z > BOUNDS.z1 - 1.2;
    if (!b) for (const [cx, cz, r] of CIRCLES) if (Math.hypot(x - cx, z - cz) < r + m) { b = true; break; }
    if (!b) for (const [cx, cz, hw, hd] of BOXES) if (Math.abs(x - cx) < hw + m && Math.abs(z - cz) < hd + m) { b = true; break; }
    grid[j * GW + i] = b ? 1 : 0;
  }
}
setMap('ayutthaya');
const toCell = (x, z) => [Math.round((x - GX0) / CELL), Math.round((z - GZ0) / CELL)];
const free = (i, j) => i >= 0 && j >= 0 && i < GW && j < GH && !grid[j * GW + i];
function nearestFree(i, j) {
  if (free(i, j)) return [i, j];
  for (let r = 1; r < 6; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (free(i + di, j + dj)) return [i + di, j + dj];
  return [i, j];
}
function gridLos(a, b) {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.5);
  for (let k = 1; k < n; k++) {
    const t = k / n, [i, j] = toCell(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t);
    if (!free(i, j)) return false;
  }
  return true;
}
export function findPath(from, to) {
  const [si, sj] = nearestFree(...toCell(from.x, from.z));
  const [ti, tj] = nearestFree(...toCell(to.x, to.z));
  const N = GW * GH, g = new Float32Array(N).fill(1e9), came = new Int32Array(N).fill(-1), closed = new Uint8Array(N);
  const heap = []; // [f, idx]
  const push = (f, idx) => { heap.push([f, idx]); let c = heap.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; } };
  const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === c) break; [heap[m], heap[c]] = [heap[c], heap[m]]; c = m; } } return top; };
  const h = (i, j) => { const dx = Math.abs(i - ti), dz = Math.abs(j - tj); return Math.max(dx, dz) + 0.414 * Math.min(dx, dz); };
  const s = sj * GW + si, t = tj * GW + ti;
  g[s] = 0; push(h(si, sj), s);
  let found = false, iter = 0;
  while (heap.length && iter++ < 20000) {
    const [, cur] = pop();
    if (cur === t) { found = true; break; }
    if (closed[cur]) continue; closed[cur] = 1;
    const ci = cur % GW, cj = (cur / GW) | 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      if (!di && !dj) continue;
      const ni = ci + di, nj = cj + dj;
      if (!free(ni, nj)) continue;
      if (di && dj && (!free(ci + di, cj) || !free(ci, cj + dj))) continue;
      const n = nj * GW + ni, cost = g[cur] + (di && dj ? 1.414 : 1);
      if (cost < g[n]) { g[n] = cost; came[n] = cur; push(cost + h(ni, nj), n); }
    }
  }
  if (!found) return [{ x: to.x, z: to.z }];
  const raw = [];
  for (let c = t; c !== -1 && c !== s; c = came[c]) raw.push({ x: GX0 + (c % GW) * CELL, z: GZ0 + ((c / GW) | 0) * CELL });
  raw.reverse(); raw.push({ x: to.x, z: to.z });
  // string-pull
  const out = []; let anchor = { x: from.x, z: from.z }, k = 0;
  while (k < raw.length) {
    let far = k;
    for (let m = raw.length - 1; m > k; m--) if (gridLos(anchor, raw[m])) { far = m; break; }
    out.push(raw[far]); anchor = raw[far]; k = far + 1;
  }
  return out;
}
export function isFree(x, z) { return free(...toCell(x, z)); }

// ---------------------------------------------------------------- visuals
const TL = new THREE.TextureLoader();
const texCache = {};
function tex(name, srgb = true) {
  if (texCache[name]) return texCache[name];
  const t = TL.load(`tex/${name}`); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return (texCache[name] = t);
}
// box-projected UVs so textures keep real-world scale on any size of mesh
function worldUV(geo, scale = 0.5, ox = 0, oz = 0) {
  geo = geo.index ? geo.toNonIndexed() : geo; geo.computeVertexNormals();
  const p = geo.attributes.position, n = geo.attributes.normal, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
    const x = p.getX(i) + ox, y = p.getY(i), z = p.getZ(i) + oz;
    let u, v; if (ay >= ax && ay >= az) { u = x; v = z; } else if (ax >= az) { u = z; v = y; } else { u = x; v = y; }
    uv[i * 2] = u * scale; uv[i * 2 + 1] = v * scale;
  }
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return geo;
}
function canvasTex(w, h, draw, rep = 1) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.92, flatShading: true, ...o });
function add(parent, geo, m, x, y, z, cast = true) {
  if (m.userData && m.userData.uv) geo = worldUV(geo, m.userData.uv, x * 0.7 + (parent.position?.x || 0), z * 0.7 + (parent.position?.z || 0));
  const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; parent.add(o); return o;
}

function roofTex() {
  const t = canvasTex(256, 256, (g, w) => {
    g.fillStyle = '#5a1418'; g.fillRect(0, 0, w, w);
    for (let r = 0; r < 16; r++) for (let c = 0; c < 9; c++) {
      const x = c * 30 + (r % 2 ? 15 : 0) - 15, y = r * 16;
      const hue = Math.random() < 0.15 ? '#2f5a3a' : Math.random() < 0.3 ? '#8a2a22' : '#a3352a';
      const gr = g.createLinearGradient(0, y, 0, y + 16); gr.addColorStop(0, hue); gr.addColorStop(1, '#3a0c10');
      g.fillStyle = gr; g.beginPath(); g.moveTo(x, y); g.lineTo(x + 28, y); g.lineTo(x + 28, y + 12); g.quadraticCurveTo(x + 14, y + 18, x, y + 12); g.closePath(); g.fill();
    }
  }, 1);
  t.repeat.set(4, 3);
  return t;
}
function bladeTex() {
  const t = canvasTex(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    for (let i = 0; i < 14; i++) {
      const x = 8 + Math.random() * (w - 16), lean = (Math.random() - 0.5) * 30, hh = h * (0.5 + Math.random() * 0.5);
      const gr = g.createLinearGradient(0, h, 0, h - hh); gr.addColorStop(0, '#3a5530'); gr.addColorStop(1, '#a3c07e');
      g.fillStyle = gr; g.beginPath(); g.moveTo(x - 3, h); g.quadraticCurveTo(x + lean * 0.3, h - hh * 0.6, x + lean, h - hh); g.quadraticCurveTo(x + lean * 0.3 + 2, h - hh * 0.6, x + 3, h); g.closePath(); g.fill();
    }
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}
export function runeTexture() {
  return canvasTex(256, 256, (g, w) => {
    g.clearRect(0, 0, w, w);
    g.strokeStyle = '#fff'; g.lineWidth = 6; g.globalAlpha = 1;
    g.beginPath(); g.arc(128, 128, 118, 0, Math.PI * 2); g.stroke();
    g.lineWidth = 3; g.beginPath(); g.arc(128, 128, 96, 0, Math.PI * 2); g.stroke();
    g.strokeRect(68, 68, 120, 120);
    g.save(); g.translate(128, 128); g.rotate(Math.PI / 4); g.strokeRect(-60, -60, 120, 120); g.restore();
    g.beginPath(); for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2; g.moveTo(128 + Math.cos(a) * 96, 128 + Math.sin(a) * 96); g.lineTo(128 + Math.cos(a) * 118, 128 + Math.sin(a) * 118); } g.stroke();
    g.font = 'bold 54px Kanit, Tahoma, sans-serif'; g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText('นะ', 128, 112); g.font = 'bold 30px Kanit, Tahoma, sans-serif'; g.fillText('มะ อะ อุ', 128, 156);
  });
}

export function buildWorld(scene, hi) {
  ruinN = 0;
  const world = { updaters: [], seals: [], chests: [] };

  // sky & fog
  const sky = new THREE.CubeTextureLoader().setPath('tex/').load(['sky_px.jpg', 'sky_nx.jpg', 'sky_py.jpg', 'sky_ny.jpg', 'sky_pz.jpg', 'sky_nz.jpg']);
  sky.colorSpace = THREE.SRGBColorSpace;
  scene.background = sky; scene.backgroundIntensity = 1.6; world.sky = sky;
  const LANNA = MAP_ID === 'lanna';
  scene.fog = LANNA ? new THREE.FogExp2(0x22304a, 0.026) : new THREE.FogExp2(0x2f2156, 0.02);
  const hemi = new THREE.HemisphereLight(0xb9a8ff, 0x3a2c3a, 1.55); scene.add(hemi);
  scene.add(new THREE.AmbientLight(0x6a5a90, 0.55));
  const moon = new THREE.DirectionalLight(0xe2d8ff, 2.6);
  moon.position.set(-30, 45, 25); moon.castShadow = hi;
  if (hi) {
    moon.shadow.mapSize.set(2048, 2048);
    const sc = moon.shadow.camera; sc.left = -66; sc.right = 66; sc.top = 56; sc.bottom = -56; sc.far = 180;
    moon.shadow.bias = -0.0008; moon.shadow.normalBias = 0.03;
  }
  scene.add(moon);
  const moonTex = tex('moon.jpg'); moonTex.wrapS = THREE.ClampToEdgeWrapping; moonTex.repeat.set(0.5, 1);
  const moonDisc = new THREE.Mesh(new THREE.CircleGeometry(10, 40), new THREE.MeshBasicMaterial({ map: moonTex, color: 0xfff4e0, fog: false }));
  moonDisc.position.set(-90, 72, 80); moonDisc.lookAt(0, 0, 0); scene.add(moonDisc);
  const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('flare.png'), color: 0xc9b4ff, transparent: true, opacity: 0.85, fog: false, depthWrite: false, blending: THREE.AdditiveBlending }));
  halo.scale.set(70, 70, 1); halo.position.copy(moonDisc.position).multiplyScalar(1.02); scene.add(halo);
  // moon light shafts
  const shaftTex = canvasTex(64, 256, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.3, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, h); const gx = g.createLinearGradient(0, 0, w, 0); gx.addColorStop(0, 'rgba(0,0,0,1)'); gx.addColorStop(0.5, 'rgba(0,0,0,0)'); gx.addColorStop(1, 'rgba(0,0,0,1)'); g.globalCompositeOperation = 'destination-out'; g.fillStyle = gx; g.fillRect(0, 0, w, h); });
  shaftTex.wrapS = shaftTex.wrapT = THREE.ClampToEdgeWrapping;
  for (const [x, z, w] of [[-20, 3, 5], [12, -6, 7], [32, 20, 4], [-40, -17, 5], [-10, 30, 5]]) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, 30), new THREE.MeshBasicMaterial({ map: shaftTex, color: 0xb9a6ff, transparent: true, opacity: hi ? 0.16 : 0.1, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
    m.position.set(x, 12, z); m.rotation.z = 0.45; m.rotation.y = -0.6; scene.add(m);
    world.updaters.push((t) => { m.material.opacity = (hi ? 0.14 : 0.09) + Math.sin(t * 0.4 + x) * 0.04; });
  }

  // ground
  const grass = canvasTex(512, 512, (g, w) => {
    g.fillStyle = '#3a4a30'; g.fillRect(0, 0, w, w);
    for (let i = 0; i < 9000; i++) {
      const v = Math.random(); g.fillStyle = v < 0.5 ? `rgba(70,92,52,${Math.random() * 0.6})` : v < 0.8 ? `rgba(92,76,56,${Math.random() * 0.5})` : `rgba(90,80,120,${Math.random() * 0.25})`;
      g.fillRect(Math.random() * w, Math.random() * w, 2 + Math.random() * 5, 2 + Math.random() * 5);
    }
  }, 14);
  // Ayutthaya: painted grass-and-dirt ground, one tile ≈ 4 m
  const gtex = LANNA ? tex('grass.jpg') : tex('ground_grass.jpg'); if (LANNA) gtex.repeat.set(36, 30); else gtex.repeat.set(60, 50);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(240, 200), new THREE.MeshStandardMaterial({ map: gtex, color: LANNA ? 0x5f7458 : 0xe2e8da, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const tiles = canvasTex(512, 512, (g, w) => {
    g.fillStyle = '#3e3a44'; g.fillRect(0, 0, w, w);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const l = 88 + Math.random() * 30, ox = (y % 2) * 32;
      g.fillStyle = `rgb(${l + 8},${l + 2},${l - 4})`; g.fillRect(x * 64 + 3 + ox - 32, y * 64 + 3, 58, 58);
      for (let k = 0; k < 40; k++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.08})`; g.fillRect(x * 64 + ox - 32 + Math.random() * 58, y * 64 + Math.random() * 58, 3 + Math.random() * 8, 2 + Math.random() * 6); }
      if (Math.random() < 0.3) { g.strokeStyle = 'rgba(20,16,24,0.7)'; g.lineWidth = 1.5; g.beginPath(); let cx = x * 64 + ox - 32 + Math.random() * 58, cy = y * 64 + 5; g.moveTo(cx, cy); for (let k = 0; k < 4; k++) { cx += (Math.random() - 0.5) * 22; cy += 14; g.lineTo(cx, cy); } g.stroke(); }
      if (Math.random() < 0.22) { g.fillStyle = 'rgba(52,84,44,0.55)'; g.beginPath(); g.arc(x * 64 + ox - 32 + Math.random() * 58, y * 64 + 60, 6 + Math.random() * 10, 0, 7); g.fill(); }
    }
  }, 4);
  const court = new THREE.Mesh(new THREE.PlaneGeometry(34, 26), new THREE.MeshStandardMaterial({ map: tiles, roughness: 0.9, bumpMap: tex('brick_bump.jpg', false), bumpScale: 1.5 }));
  { const cb = TL.load('tex/brick_bump.jpg'); cb.wrapS = cb.wrapT = THREE.RepeatWrapping; cb.repeat.set(6, 5); court.material.bumpMap = cb; }
  // Ayutthaya courtyard: old mossy brick paving, one tile ≈ 3 m
  if (!LANNA) { const bt2 = tex('ground_brick.jpg'); bt2.repeat.set(34 / 3, 26 / 3); court.material = new THREE.MeshStandardMaterial({ map: bt2, color: 0xd8ccc8, roughness: 0.95 }); }
  court.visible = !LANNA; court.rotation.x = -Math.PI / 2; court.position.set(0, 0.02, -8 * K); court.scale.set(K, K, 1); court.receiveShadow = true; scene.add(court);

  const bt = tex('brick.jpg'), bb = tex('brick_bump.jpg', false);
  const brick = new THREE.MeshStandardMaterial({ map: bt, bumpMap: bb, bumpScale: 2.2, color: 0xb89a8c, roughness: 0.95 });
  const brickDark = new THREE.MeshStandardMaterial({ map: bt, bumpMap: bb, bumpScale: 2.2, color: 0x9a7a70, roughness: 0.95 });
  const stone = new THREE.MeshStandardMaterial({ map: tex('disturb.jpg'), color: 0x9d96a8, roughness: 0.9, bumpMap: tex('disturb.jpg', false), bumpScale: 1.2 });
  const roofRed = new THREE.MeshStandardMaterial({ map: roofTex(), color: 0xffffff, roughness: 0.6, metalness: 0.1, side: THREE.DoubleSide }), gold = M(0xd6a540, { emissive: 0x3a2400, metalness: 0.5, roughness: 0.5 });
  brick.userData.uv = 0.42; brickDark.userData.uv = 0.42; stone.userData.uv = 0.35;
  world.mat = { brick, brickDark, stone, wood: new THREE.MeshStandardMaterial({ map: tex('wood.jpg'), color: 0xb08a70, roughness: 0.8 }) };
  const leaf = M(0x1d3626), leaf2 = M(0x27452e), bark = M(0x3a2a22), moss = M(0x3d5a3a);

  // perimeter wall
  const per = new THREE.Group(); scene.add(per);
  const { x0, x1, z0, z1 } = BOUNDS;
  for (const [ax, az, bx, bz] of [[x0, z0, x1, z0], [x0, z1, x1, z1], [x0, z0, x0, z1], [x1, z0, x1, z1]]) {
    const len = Math.hypot(bx - ax, bz - az), n = Math.ceil(len / 4);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, h = 1.8 + Math.random() * 1.4;
      const w = add(per, new THREE.BoxGeometry(az === bz ? len / n + 0.05 : (LANNA ? 0.4 : 0.9), h, az === bz ? (LANNA ? 0.4 : 0.9) : len / n + 0.05), LANNA ? world.mat.wood : i % 3 ? brick : brickDark, ax + (bx - ax) * t, h / 2, az + (bz - az) * t);
      w.receiveShadow = true;
    }
  }
  // far silhouettes
  const sil = new THREE.MeshBasicMaterial({ color: 0x120b22 });
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * Math.PI * 2, r = 78 + Math.random() * 30, h = 6 + Math.random() * 12;
    const tr = new THREE.Mesh(new THREE.ConeGeometry(2 + Math.random() * 2, h, 6), sil);
    tr.position.set(Math.cos(a) * r, h / 2 - 0.5, Math.sin(a) * r * 0.85); scene.add(tr);
  }
  for (const [x, z, h] of [[-86, -56, 26], [82, -62, 30], [-14, 86, 22]]) { // distant prang
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 4, h, 8), sil); p.position.set(x, h / 2, z); scene.add(p);
  }

  for (const [cx, cz, hw, hd, kind] of BOXES) {
    if (kind === 'temple') buildTemple(scene, cx, cz, hw, hd, { brick, brickDark, stone, roofRed, gold, world });
    else if (kind === 'viharn') buildViharn(scene, cx, cz, hw, hd, { stone, roofRed, gold, world });
    else if (kind === 'belltower') buildBellTower(scene, cx, cz, hw, { stone, roofRed, gold, world });
    else if (kind === 'fence') buildFence(scene, cx, cz, hw, hd, world.mat.wood);
    else if (kind === 'sala') {
      // 3D sala (long side along z in the model): turn it to match the collider's long side
      if (MAP_ID === 'ayutthaya' && placePiece(scene, 'sala', cx, cz, Math.max(hw, hd) * 2, hw > hd ? Math.PI / 2 : 0)) continue;
      const g = new THREE.Group(); g.position.set(cx, 0, cz); scene.add(g);
      add(g, new THREE.BoxGeometry(hw * 2, 0.4, hd * 2), stone, 0, 0.2, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, new THREE.CylinderGeometry(0.15, 0.15, 2.4, 6), world.mat.wood, sx * (hw - 0.3), 1.6, sz * (hd - 0.3));
      const roof = add(g, prismGeo(hd * 2 + 1, 1.4, hw * 2 + 1), roofRed, 0, 2.8, 0);
      roof.rotation.y = Math.PI / 2;
    } else { // broken brick wall
      if (MAP_ID === 'ayutthaya' && placeWall(scene, cx, cz, hw, hd)) continue;
      const g = new THREE.Group(); g.position.set(cx, 0, cz); scene.add(g);
      const along = hw > hd, len = (along ? hw : hd) * 2, n = Math.ceil(len / 1.2);
      for (let i = 0; i < n; i++) {
        const h = 1.2 + Math.random() * 1.3, t = (i + 0.5) / n - 0.5;
        add(g, new THREE.BoxGeometry(along ? len / n + 0.02 : 0.9, h, along ? 0.9 : len / n + 0.02), Math.random() < 0.3 ? brickDark : brick, along ? t * len : 0, h / 2, along ? 0 : t * len);
        if (Math.random() < 0.3) add(g, new THREE.BoxGeometry(0.5, 0.3, 0.5), moss, (along ? t * len : 0) + 0.2, h, along ? 0.1 : t * len);
      }
    }
  }
  for (const [x, z, r, kind] of CIRCLES) {
    if (kind === 'chedi') buildChedi(scene, x, z, r, { brick, brickDark, gold, moss, world });
    else if (kind === 'ruin') buildRuin(scene, x, z, r, { brick, brickDark, moss });
    else if (kind === 'banyan') buildBanyan(scene, x, z, { bark, leaf, leaf2, gold });
    else if (kind === 'pond') buildPond(scene, x, z, r, { stone, world, leaf2 });
    else if (kind === 'stupa') buildLannaStupa(scene, x, z, r, { stone, gold, world });
    else if (kind === 'bamboo') buildBamboo(scene, x, z, r, hi);
    else buildTree(scene, x, z, { bark, leaf, leaf2 });
  }
  // grass clumps: crossed alpha-cut planes, instanced
  const bg = new THREE.PlaneGeometry(0.9, 0.7); bg.translate(0, 0.35, 0);
  const bg2 = bg.clone(); bg2.rotateY(Math.PI / 2);
  const blade = new THREE.BufferGeometry();
  const merge = (a, b) => { const pa = [...a.attributes.position.array, ...b.attributes.position.array], ua = [...a.attributes.uv.array, ...b.attributes.uv.array], na = [...a.attributes.normal.array, ...b.attributes.normal.array]; const ia = [...a.index.array, ...b.index.array.map((v) => v + a.attributes.position.count)]; blade.setAttribute('position', new THREE.Float32BufferAttribute(pa, 3)); blade.setAttribute('uv', new THREE.Float32BufferAttribute(ua, 2)); blade.setAttribute('normal', new THREE.Float32BufferAttribute(na.map((v, k) => (k % 3 === 1 ? 1 : 0)), 3)); blade.setIndex(ia); };
  merge(bg, bg2);
  const bladeMat = new THREE.MeshStandardMaterial({ map: bladeTex(), alphaTest: 0.45, side: THREE.DoubleSide, color: 0xb8c8a8, roughness: 1 });
  const tufts = new THREE.InstancedMesh(blade, bladeMat, hi ? 3200 : 1000);
  const dm = new THREE.Object3D();
  for (let i = 0; i < tufts.count; i++) {
    let x, z; do { x = x0 + Math.random() * (x1 - x0); z = z0 + Math.random() * (z1 - z0); } while (!isFree(x, z) || (Math.abs(x) < 17 * K && z > -21 * K && z < 5 * K));
    dm.position.set(x, 0, z); dm.rotation.set(0, Math.random() * 3, 0); dm.scale.setScalar(0.45 + Math.random() * 0.6); dm.updateMatrix(); tufts.setMatrixAt(i, dm.matrix);
  }
  tufts.receiveShadow = true;
  scene.add(tufts);
  // tall hiding grass (หญ้าคา): dense, taller than a dog
  const tallMat = new THREE.MeshStandardMaterial({ map: bladeTex(), alphaTest: 0.4, side: THREE.DoubleSide, color: 0xa6b88c, roughness: 1 });
  const perN = hi ? 70 : 40, tall = new THREE.InstancedMesh(blade, tallMat, HIDES.length * perN);
  let ti = 0;
  for (const [hx, hz, hr] of HIDES) for (let k = 0; k < perN; k++) {
    const a = Math.random() * 6.28, d = Math.sqrt(Math.random()) * hr;
    dm.position.set(hx + Math.cos(a) * d, 0, hz + Math.sin(a) * d); dm.rotation.set(0, Math.random() * 3, 0);
    dm.scale.set(1.3 + Math.random() * 0.5, 1.9 + Math.random() * 0.7, 1.3 + Math.random() * 0.5); dm.updateMatrix(); tall.setMatrixAt(ti++, dm.matrix);
  }
  tall.castShadow = hi; tall.receiveShadow = true; scene.add(tall);
  // leafy bushes around each hiding spot (Ayutthaya), drawn as one instanced mesh
  let bushMesh = null; pieces.get('bush')?.traverse((o) => { if (o.isMesh && !bushMesh) bushMesh = o; });
  if (MAP_ID === 'ayutthaya' && bushMesh) {
    const per = 4, bm = new THREE.InstancedMesh(bushMesh.geometry, bushMesh.material, HIDES.length * per); let bi = 0;
    for (const [hx, hz, hr] of HIDES) for (let k = 0; k < per; k++) {
      const a = (k / per) * 6.28 + Math.random() * 1.2, d = hr * (0.35 + Math.random() * 0.45), sc = 1.1 + Math.random() * 0.45;
      dm.position.set(hx + Math.cos(a) * d, 0, hz + Math.sin(a) * d); dm.rotation.set(0, Math.random() * 6.28, 0);
      dm.scale.set(sc, sc * (0.9 + Math.random() * 0.3), sc); dm.updateMatrix(); bm.setMatrixAt(bi++, dm.matrix);
    }
    bm.castShadow = hi; bm.receiveShadow = true; scene.add(bm);
  }
  world.updaters.push((t) => { tall.rotation.z = Math.sin(t * 0.8) * 0.004; });
  // stone lanterns along the courtyard
  for (const [x, z, lit] of (LANNA ? [[-6, -3, true], [6, -3, false], [-26, 18, false], [22, 10, true], [-40, -2, false], [40, -14, true], [-12, -28, false]] : [[-17, 6, true], [17, 9, false], [-26, -35, false], [30, -4, true], [0, 12.5, false], [-46, 2, true], [40, -26, false]])) buildLantern(scene, x, z, lit, stone, world, hi);

  // seals
  const runeTex = runeTexture();
  world.buildSeals = (list) => list.map(([x, z], i) => buildSeal(scene, x, z, i, runeTex, stone, gold));

  // floating spirit motes
  const N = hi ? 500 : 200, pg = new THREE.BufferGeometry(), pp = new Float32Array(N * 3), pv = [];
  for (let i = 0; i < N; i++) { pp[i * 3] = x0 + Math.random() * (x1 - x0); pp[i * 3 + 1] = Math.random() * 6; pp[i * 3 + 2] = z0 + Math.random() * (z1 - z0); pv.push(Math.random()); }
  pg.setAttribute('position', new THREE.BufferAttribute(pp, 3));
  const motes = new THREE.Points(pg, new THREE.PointsMaterial({ color: 0xc9a0ff, size: 0.12, transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(motes);
  world.updaters.push((t, dt) => {
    for (let i = 0; i < N; i++) {
      pp[i * 3 + 1] += dt * (0.15 + pv[i] * 0.3); pp[i * 3] += Math.sin(t * 0.5 + pv[i] * 9) * dt * 0.2;
      if (pp[i * 3 + 1] > 6) pp[i * 3 + 1] = 0;
    }
    pg.attributes.position.needsUpdate = true;
  });
  return world;
}

function prismGeo(width, height, length) {
  const s = new THREE.Shape(); s.moveTo(-width / 2, 0); s.lineTo(width / 2, 0); s.lineTo(0, height); s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: length, bevelEnabled: false }); g.translate(0, 0, -length / 2);
  g.rotateY(Math.PI / 2);
  return g;
}

const UBOSOT_ROT = Math.PI / 2;
function templeLights(g, hd, m) {
  // candles & incense glow at the steps
  for (let i = -2; i <= 2; i++) {
    const c = add(g, new THREE.CylinderGeometry(0.06, 0.06, 0.3, 6), new THREE.MeshStandardMaterial({ color: 0xf1e6cf }), i * 0.6, 0.85, hd + 0.15, false);
    const f = add(g, new THREE.SphereGeometry(0.06, 6, 4), new THREE.MeshBasicMaterial({ color: 0xffc46b }), i * 0.6, 1.06, hd + 0.15, false);
    m.world.updaters.push((t) => { f.scale.y = 1.2 + Math.sin(t * 13 + i) * 0.3; });
  }
  const lamp = new THREE.PointLight(0xffa64d, 6, 9, 1.8); lamp.position.set(0, 1.6, hd + 1); g.add(lamp);
  m.world.updaters.push((t) => { lamp.intensity = 6 + Math.sin(t * 9) * 0.8 + Math.sin(t * 23) * 0.4; });
}
function buildTemple(scene, cx, cz, hw, hd, m) {
  const g = new THREE.Group(); g.position.set(cx, 0, cz); scene.add(g);
  // 3D model: its long side runs along z, so turn it to lie along x like the collider
  // the model's door ends up on the +x gable, so the candles and lamp go there
  if (placePiece(scene, 'ubosot', cx, cz, hw * 2, UBOSOT_ROT)) { const f = new THREE.Group(); f.rotation.y = Math.PI / 2; g.add(f); templeLights(f, hw - 0.3, m); return; }
  add(g, new THREE.BoxGeometry(hw * 2 + 0.6, 0.7, hd * 2 + 0.6), m.stone, 0, 0.35, 0);
  add(g, new THREE.BoxGeometry(hw * 2 - 0.6, 3.6, hd * 2 - 1.4), m.brick, 0, 2.5, 0);
  add(g, new THREE.BoxGeometry(2.2, 2.8, 0.1), new THREE.MeshStandardMaterial({ color: 0x0a0612 }), 0, 2.1, hd - 0.68);
  for (let i = -3; i <= 3; i++) for (const s of [-1, 1]) add(g, new THREE.CylinderGeometry(0.22, 0.26, 3.8, 8), m.brickDark, i * 2.1, 2.6, s * (hd - 0.2));
  // two-tier Thai roof with gold edges and chofa
  for (const [w, h, l, y] of [[hd * 2 + 1.2, 2.4, hw * 2 + 1.2, 4.5], [hd * 2 - 1, 2.2, hw * 2 - 2.2, 6.0]]) {
    const r = add(g, prismGeo(w, h, l), m.roofRed, 0, y, 0);
    r.rotation.y = 0; // ridge along x
    const slope = Math.atan2(h, w / 2), sl = Math.hypot(h, w / 2);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const edge = add(g, new THREE.BoxGeometry(0.12, 0.12, sl), m.gold, sx * l / 2, y + h / 2, sz * w / 4);
      edge.rotation.x = -sz * slope + 0; edge.rotation.x = sz > 0 ? slope - Math.PI / 2 + Math.PI / 2 : -slope;
      edge.rotation.set(sz > 0 ? slope : -slope, 0, 0);
    }
    for (const sx of [-1, 1]) {
      const ch = add(g, new THREE.ConeGeometry(0.16, 1.3, 5), m.gold, sx * l / 2, y + h + 0.4, 0);
      ch.rotation.z = -sx * 0.5;
    }
  }
  templeLights(g, hd, m);
}

function buildChedi(scene, x, z, r, m) {
  if (placePiece(scene, 'chedi', x, z, r * 2.1)) return;
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  add(g, new THREE.BoxGeometry(r * 2.1, 0.8, r * 2.1), m.brickDark, 0, 0.4, 0);
  add(g, new THREE.BoxGeometry(r * 1.8, 0.7, r * 1.8), m.brick, 0, 1.15, 0);
  const pts = [];
  for (let i = 0; i <= 14; i++) { const t = i / 14; pts.push(new THREE.Vector2(r * 0.95 * Math.sin(Math.PI * (0.08 + t * 0.62)) + 0.05, 1.5 + t * 4.2)); }
  add(g, new THREE.LatheGeometry(pts, 12), m.brick, 0, 0, 0);
  for (let i = 0; i < 6; i++) add(g, new THREE.TorusGeometry(0.75 - i * 0.1, 0.1, 5, 12), m.brickDark, 0, 5.8 + i * 0.38, 0).rotation.x = Math.PI / 2;
  add(g, new THREE.ConeGeometry(0.3, 3.2, 8), m.gold, 0, 9.6, 0);
  for (let i = 0; i < 5; i++) add(g, new THREE.BoxGeometry(0.6, 0.4, 0.6), m.moss, (Math.random() - 0.5) * r * 1.6, 1.55, (Math.random() - 0.5) * r * 1.6);
}
let ruinN = 0;
function buildRuin(scene, x, z, r, m) {
  // every other ruin on the Ayutthaya map becomes a weathered Buddha on a brick plinth, facing the middle of the grounds
  if (MAP_ID === 'ayutthaya' && pieces.has('buddha') && ruinN++ % 2 === 0) {
    const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
    add(g, new THREE.BoxGeometry(r * 2, 0.7, r * 2), m.brickDark, 0, 0.35, 0);
    add(g, new THREE.BoxGeometry(r * 1.6, 0.35, r * 1.4), m.brick, 0, 0.87, 0);
    for (let i = 0; i < 4; i++) add(g, new THREE.BoxGeometry(0.4, 0.3, 0.6), m.brick, Math.cos(i * 1.6) * (r + 0.4), 0.15, Math.sin(i * 1.6) * (r + 0.4));
    placePiece(g, 'buddha', 0, 0, r * 1.4, 0); g.children[g.children.length - 1].position.y = 1.04;
    g.rotation.y = Math.atan2(-x, -z);
    return;
  }
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.random() * 3; scene.add(g);
  add(g, new THREE.BoxGeometry(r * 2, 0.7, r * 2), m.brickDark, 0, 0.35, 0);
  const h = 2.2 + Math.random() * 1.6;
  add(g, new THREE.CylinderGeometry(r * 0.45, r * 0.8, h, 8), m.brick, 0, 0.7 + h / 2, 0).rotation.z = 0.08;
  add(g, new THREE.BoxGeometry(0.7, 0.5, 0.7), m.moss, r * 0.3, 0.7 + h, 0);
  for (let i = 0; i < 4; i++) add(g, new THREE.BoxGeometry(0.4, 0.3, 0.6), m.brick, Math.cos(i * 1.6) * (r + 0.4), 0.15, Math.sin(i * 1.6) * (r + 0.4));
}
function buildTree(scene, x, z, m) {
  if (MAP_ID === 'ayutthaya' && placeTree(scene, x, z, 0.72 + Math.random() * 0.2)) return;
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  const h = 3 + Math.random() * 2;
  add(g, new THREE.CylinderGeometry(0.18, 0.3, h, 6), m.bark, 0, h / 2, 0);
  for (let i = 0; i < 3; i++) add(g, new THREE.IcosahedronGeometry(1.3 - i * 0.25, 0), i % 2 ? m.leaf2 : m.leaf, (Math.random() - 0.5) * 0.6, h + i * 0.8, (Math.random() - 0.5) * 0.6);
}
function buildBanyan(scene, x, z, m) {
  if (MAP_ID === 'ayutthaya' && placeTree(scene, x, z, 1.35)) return;
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  add(g, new THREE.CylinderGeometry(0.9, 1.5, 5, 8), m.bark, 0, 2.5, 0);
  for (let i = 0; i < 10; i++) {
    const a = i / 10 * Math.PI * 2, rr = 2 + Math.random() * 2.5;
    add(g, new THREE.CylinderGeometry(0.05, 0.08, 5.5, 4), m.bark, Math.cos(a) * rr, 2.75, Math.sin(a) * rr, false);
  }
  const ribbon = add(g, new THREE.TorusGeometry(1.25, 0.12, 5, 16), new THREE.MeshStandardMaterial({ color: 0xc23b8f, emissive: 0x3a0a2a, flatShading: true }), 0, 1.6, 0);
  ribbon.rotation.x = Math.PI / 2;
  const r2 = add(g, new THREE.TorusGeometry(1.2, 0.08, 5, 16), m.gold, 0, 1.9, 0); r2.rotation.x = Math.PI / 2;
  for (let i = 0; i < 9; i++) add(g, new THREE.IcosahedronGeometry(2 + Math.random() * 1.2, 0), i % 2 ? m.leaf2 : m.leaf, (Math.random() - 0.5) * 6, 5.5 + Math.random() * 2, (Math.random() - 0.5) * 6);
}

function buildViharn(scene, cx, cz, hw, hd, m) { // Lanna wooden hall with stacked steep roofs and crossed kalae boards
  const g = new THREE.Group(); g.position.set(cx, 0, cz); scene.add(g);
  const wood = m.world.mat.wood;
  add(g, new THREE.BoxGeometry(hw * 2 + 0.8, 0.8, hd * 2 + 0.8), m.stone, 0, 0.4, 0);
  add(g, new THREE.BoxGeometry(hw * 2 - 0.6, 2.8, hd * 2 - 1.2), wood, 0, 2.2, 0);
  add(g, new THREE.BoxGeometry(2.0, 2.4, 0.1), new THREE.MeshStandardMaterial({ color: 0x0a0612 }), 0, 2.0, hd - 0.55);
  for (let i = -3; i <= 3; i++) for (const sd of [-1, 1]) add(g, new THREE.CylinderGeometry(0.2, 0.24, 3.2, 8), wood, i * 2.1, 2.3, sd * (hd - 0.1));
  const tiers = [[hd * 2 + 2.2, 2.6, hw * 2 + 1.6, 3.6], [hd * 2 + 0.6, 2.4, hw * 2 - 1.0, 5.2], [hd * 2 - 1.4, 2.2, hw * 2 - 3.6, 6.7]];
  for (const [w, h, l, y] of tiers) {
    add(g, prismGeo(w, h, l), m.roofRed, 0, y, 0);
    for (const sx of [-1, 1]) { // kalae: crossed boards at the gable peak
      for (const r of [0.7, -0.7]) { const k = add(g, new THREE.BoxGeometry(0.08, 1.4, 0.18), m.gold, sx * l / 2, y + h + 0.35, 0); k.rotation.x = r; }
    }
  }
  for (const sd of [-1, 1]) { // naga stair rails
    const n = add(g, new THREE.CylinderGeometry(0.12, 0.2, 3.2, 8), m.gold, sd * 1.4, 0.8, hd + 1.4); n.rotation.x = 1.2;
  }
}
function buildBellTower(scene, cx, cz, hw, m) {
  const g = new THREE.Group(); g.position.set(cx, 0, cz); scene.add(g);
  const wood = m.world.mat.wood;
  add(g, new THREE.BoxGeometry(hw * 2 + 0.4, 1.0, hw * 2 + 0.4), m.stone, 0, 0.5, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, new THREE.CylinderGeometry(0.16, 0.18, 5, 8), wood, sx * (hw - 0.2), 3.5, sz * (hw - 0.2));
  add(g, new THREE.BoxGeometry(hw * 2, 0.2, hw * 2), wood, 0, 3.0, 0);
  add(g, new THREE.ConeGeometry(hw * 1.7, 2.4, 4), m.roofRed, 0, 7.1, 0).rotation.y = Math.PI / 4;
  add(g, new THREE.ConeGeometry(0.12, 1.2, 6), m.gold, 0, 8.8, 0);
  const bell = add(g, new THREE.LatheGeometry([0.05, 0.35, 0.5, 0.62, 0.66].map((r, i) => new THREE.Vector2(r, -i * 0.22)), 14), new THREE.MeshStandardMaterial({ color: 0x8a6a2a, metalness: 0.7, roughness: 0.35, side: THREE.DoubleSide }), 0, 5.7, 0);
  m.world.updaters.push((t) => { bell.rotation.z = Math.sin(t * 0.9) * 0.05; });
}
function buildFence(scene, cx, cz, hw, hd, wood) {
  const g = new THREE.Group(); g.position.set(cx, 0, cz); scene.add(g);
  const along = hw > hd, len = (along ? hw : hd) * 2, n = Math.ceil(len / 1.1);
  for (let i = 0; i <= n; i++) { const t = i / n - 0.5; add(g, new THREE.BoxGeometry(0.16, 1.6 + Math.random() * 0.3, 0.16), wood, along ? t * len : 0, 0.8, along ? 0 : t * len); }
  for (const y of [0.55, 1.25]) add(g, new THREE.BoxGeometry(along ? len : 0.1, 0.12, along ? 0.1 : len), wood, 0, y, 0);
}
function buildLannaStupa(scene, x, z, r, m) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  for (let i = 0; i < 3; i++) add(g, new THREE.CylinderGeometry(r * (1 - i * 0.18), r * (1.05 - i * 0.18), 0.6, 8), m.stone, 0, 0.3 + i * 0.6, 0);
  const pts = []; for (let k = 0; k <= 12; k++) { const t = k / 12; pts.push(new THREE.Vector2(r * 0.6 * Math.sin(Math.PI * (0.1 + t * 0.6)) + 0.05, 1.8 + t * 2.6)); }
  add(g, new THREE.LatheGeometry(pts, 12), m.gold, 0, 0, 0);
  add(g, new THREE.ConeGeometry(0.22, 2.6, 8), m.gold, 0, 5.6, 0);
  for (let i = 0; i < 3; i++) add(g, new THREE.CylinderGeometry(0.45 - i * 0.12, 0.45 - i * 0.12, 0.05, 12), m.gold, 0, 6.2 + i * 0.35, 0); // chatra umbrella
}
function buildBamboo(scene, x, z, r, hi) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  const stalk = new THREE.MeshStandardMaterial({ color: 0x8aa04a, roughness: 0.7 }), node = new THREE.MeshStandardMaterial({ color: 0x5a6a2a }), leaf = new THREE.MeshStandardMaterial({ color: 0x3a5a2a, flatShading: true });
  const n = hi ? 14 : 8;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * 6.28, d = Math.random() * r * 0.8, h = 7 + Math.random() * 4, lean = (Math.random() - 0.5) * 0.25;
    const s = new THREE.Group(); s.position.set(Math.cos(a) * d, 0, Math.sin(a) * d); s.rotation.set(lean, 0, (Math.random() - 0.5) * 0.25); g.add(s);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, h, 6), stalk); c.position.y = h / 2; c.castShadow = true; s.add(c);
    for (let y = 1; y < h; y += 1.1) { const nd = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 6), node); nd.position.y = y; s.add(nd); }
    const l = new THREE.Mesh(new THREE.IcosahedronGeometry(0.9 + Math.random() * 0.5, 0), leaf); l.position.y = h; l.scale.set(1, 0.6, 1); s.add(l);
  }
}
function buildPond(scene, x, z, r, m) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  const rim = add(g, new THREE.TorusGeometry(r, 0.28, 6, 28), m.stone, 0, 0.12, 0); rim.rotation.x = Math.PI / 2;
  const nrm = tex('waternormals.jpg', false); nrm.repeat.set(2, 2);
  const water = new THREE.Mesh(new THREE.CircleGeometry(r, 40), new THREE.MeshStandardMaterial({ color: 0x14203a, roughness: 0.06, metalness: 0.4, normalMap: nrm, normalScale: new THREE.Vector2(0.6, 0.6), envMap: m.world.sky, envMapIntensity: 1.4 }));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.08; g.add(water);
  m.world.updaters.push((t) => { nrm.offset.set(t * 0.02, t * 0.013); });
  const pad = new THREE.MeshStandardMaterial({ color: 0x2f5a34, roughness: 0.7, side: THREE.DoubleSide });
  const petal = new THREE.MeshStandardMaterial({ color: 0xf2b6cf, emissive: 0x5a1a3a, emissiveIntensity: 0.6, roughness: 0.5 });
  for (let i = 0; i < 7; i++) {
    const a = Math.random() * 6.28, d = Math.random() * (r - 0.6);
    const p = new THREE.Mesh(new THREE.CircleGeometry(0.35 + Math.random() * 0.2, 14, 0.3, 5.9), pad); p.rotation.x = -Math.PI / 2; p.rotation.z = Math.random() * 6; p.position.set(Math.cos(a) * d, 0.1, Math.sin(a) * d); g.add(p);
    if (i % 2 === 0) { const l = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.3, 6, 1, true), petal); l.position.set(p.position.x, 0.25, p.position.z); g.add(l); }
  }
}
function buildLantern(scene, x, z, lit, stone, world, hi) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  // on the Ayutthaya map the lit lanterns become old spirit houses (ศาลพระภูมิ) facing the middle, candle glow kept
  if (MAP_ID === 'ayutthaya' && lit && placePiece(g, 'shrine', 0, 0, 1.3)) { g.rotation.y = Math.atan2(-x, -z); }
  else {
    add(g, new THREE.CylinderGeometry(0.35, 0.45, 0.3, 6), stone, 0, 0.15, 0);
    add(g, new THREE.CylinderGeometry(0.12, 0.16, 1.0, 6), stone, 0, 0.8, 0);
    add(g, new THREE.BoxGeometry(0.55, 0.45, 0.55), stone, 0, 1.5, 0);
    add(g, new THREE.ConeGeometry(0.55, 0.45, 4), stone, 0, 1.95, 0).rotation.y = Math.PI / 4;
  }
  const fl = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb35a })); fl.position.y = 1.5; g.add(fl);
  const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('flare.png'), color: 0xffa040, transparent: true, opacity: 0.7, blending: THREE.AdditiveBlending, depthWrite: false }));
  glow.scale.set(2.2, 2.2, 1); glow.position.y = 1.5; g.add(glow);
  let light = null;
  if (lit && hi) { light = new THREE.PointLight(0xff9a40, 5, 8, 1.8); light.position.y = 1.6; g.add(light); }
  world.updaters.push((t) => { const f = 0.85 + Math.sin(t * 11 + x) * 0.08 + Math.sin(t * 23 + z) * 0.05; glow.material.opacity = 0.6 * f; if (light) light.intensity = 5 * f; });
}

// the seal altar: tiered stone base, small stupa bound by sacred cord, four candle posts with yantra flags
function buildSeal(scene, x, z, i, runeTex, stone, gold) {
  const g = new THREE.Group(); g.position.set(x, 0, z); scene.add(g);
  // 3D altar (Ayutthaya): the model replaces the stone tiers and small stupa; the magic effects move out around it
  // kept about as small as the old stupa (seals are not solid, so a dog channelling stands right next to it)
  const A = MAP_ID === 'ayutthaya' && placePiece(g, 'altar', 0, 0, 2.6);
  const postR = A ? 1.75 : 1.55, topY = A ? 1.95 : 1.9, orbY = A ? 2.5 : 3.05, ringR = A ? 2.1 : 2.0, discY = A ? 0.05 : 0.32, discS = A ? 4.8 : 3.6;
  if (A) g.rotation.y = Math.atan2(-x, -z);
  if (!A) {
  add(g, new THREE.CylinderGeometry(1.75, 1.95, 0.3, 8), stone, 0, 0.15, 0);
  add(g, new THREE.CylinderGeometry(1.35, 1.5, 0.3, 8), stone, 0, 0.45, 0);
  add(g, new THREE.CylinderGeometry(0.95, 1.05, 0.3, 8), stone, 0, 0.75, 0);
  const trim = add(g, new THREE.TorusGeometry(1.0, 0.04, 4, 8), gold, 0, 0.9, 0); trim.rotation.x = Math.PI / 2; trim.rotation.z = Math.PI / 8;
  // small stupa
  const pts = []; for (let k = 0; k <= 10; k++) { const t = k / 10; pts.push(new THREE.Vector2(0.55 * Math.sin(Math.PI * (0.1 + t * 0.62)) + 0.03, 0.9 + t * 0.9)); }
  add(g, new THREE.LatheGeometry(pts, 12), stone, 0, 0, 0);
  for (let k = 0; k < 4; k++) add(g, new THREE.TorusGeometry(0.24 - k * 0.04, 0.05, 5, 10), stone, 0, 1.85 + k * 0.14, 0).rotation.x = Math.PI / 2;
  add(g, new THREE.ConeGeometry(0.1, 0.6, 8), gold, 0, 2.6, 0);
  }
  const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(0.17, 1), new THREE.MeshBasicMaterial({ color: 0xc8a0ff })); orb.position.y = orbY; g.add(orb);
  // floating rune disc on the ground
  const runeMat = new THREE.MeshBasicMaterial({ map: runeTex, color: 0xa26bff, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const disc = new THREE.Mesh(new THREE.PlaneGeometry(discS, discS), runeMat); disc.rotation.x = -Math.PI / 2; disc.position.y = discY; g.add(disc);
  // candle posts, sacred cord, yantra flags
  const cordMat = new THREE.MeshBasicMaterial({ color: 0xf6f0e0 });
  const flagTex = runeTex.clone(); flagTex.needsUpdate = true;
  const flagMat = new THREE.MeshStandardMaterial({ color: 0xe9dcc0, map: flagTex, emissive: 0x2a1a40, side: THREE.DoubleSide, roughness: 0.9 });
  const flags = [], cords = new THREE.Group(); g.add(cords);
  const posts = [];
  for (let k = 0; k < 4; k++) {
    const a = k / 4 * Math.PI * 2 + Math.PI / 4, px = Math.cos(a) * postR, pz = Math.sin(a) * postR;
    add(g, new THREE.CylinderGeometry(0.06, 0.07, 1.3, 6), new THREE.MeshStandardMaterial({ color: 0x4a3020, roughness: 0.9 }), px, 0.95, pz);
    const candle = add(g, new THREE.CylinderGeometry(0.06, 0.06, 0.18, 8), new THREE.MeshStandardMaterial({ color: 0xf3ead2 }), px, 1.7, pz, false);
    const fl = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('flare.png'), color: 0xffb050, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    fl.scale.set(0.7, 0.9, 1); fl.position.set(px, 1.9, pz); g.add(fl);
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.55, 1, 4), flagMat); flag.position.set(px, 1.25, pz); flag.rotation.y = -a; g.add(flag);
    flags.push({ fl, flag, ph: k });
    posts.push(new THREE.Vector3(px, 1.45, pz));
  }
  for (let k = 0; k < 4; k++) { // cords from each post to the stupa top and to the next post
    for (const [a, b] of [[posts[k], new THREE.Vector3(0, topY, 0)], [posts[k], posts[(k + 1) % 4]]]) {
      const mid = a.clone().add(b).multiplyScalar(0.5); mid.y -= 0.15;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, b);
      cords.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 10, 0.012, 4), cordMat));
    }
  }
  const beamMat = new THREE.MeshBasicMaterial({ color: 0x9a5cff, transparent: true, opacity: 0.18, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 1.3, 16, 16, 1, true), beamMat); beam.position.y = 8; g.add(beam);
  const light = new THREE.PointLight(0x9a5cff, 5, 9, 1.8); light.position.y = A ? 2.4 : 2.2; g.add(light);
  setTimeout(() => {}, 0);
  const ringMat = new THREE.MeshBasicMaterial({ color: 0xffd27a, side: THREE.DoubleSide, transparent: true, opacity: 0.95, depthWrite: false });
  const ring = new THREE.Mesh(new THREE.RingGeometry(ringR, ringR + 0.2, 48, 1, 0, 0.001), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = discY + 0.02; g.add(ring);
  const seal = { x, z, i, progress: 0, open: false, occupant: null, lastShown: -1, group: g, pulse: 0, found: true };
  seal.setFound = (f) => { if (seal.found === f) return; seal.found = f; beam.visible = f; light.distance = f ? 9 : 5; };
  seal.setProgress = (p) => {
    const q = Math.round(p * 60) / 60;
    if (q === seal.lastShown) return; seal.lastShown = q;
    ring.geometry.dispose(); ring.geometry = new THREE.RingGeometry(ringR, ringR + 0.2, 48, 1, Math.PI / 2, Math.max(0.001, q * Math.PI * 2));
  };
  seal.setOpen = () => {
    runeMat.color.set(0xffc95a); beamMat.color.set(0xffc95a); light.color.set(0xffb84d); orb.material.color.set(0xffe2a0);
    cords.visible = false; flagMat.emissive.set(0x6a4a10); seal.pulse = 1;
  };
  seal.update = (t, dt) => {
    disc.rotation.z += dt * (seal.open ? 1.2 : 0.35);
    orb.position.y = orbY + Math.sin(t * 2 + i) * 0.12; orb.rotation.y += dt;
    beamMat.opacity = (seal.open ? 0.3 : 0.14) + Math.sin(t * 2 + i) * 0.04 + seal.pulse * 0.5;
    light.intensity = (seal.open ? 6 : 4) + seal.pulse * 20 + (seal.occupant ? Math.sin(t * 10) * 1.5 : 0);
    for (const f of flags) { f.flag.rotation.x = Math.sin(t * 2.5 + f.ph) * 0.25; f.fl.scale.y = 0.85 + Math.sin(t * 14 + f.ph * 2) * 0.12; }
    cords.children.forEach((c, k) => { c.material.color.setHSL(0, 0, seal.occupant ? 0.85 + Math.sin(t * 8 + k) * 0.15 : 0.92); });
    seal.pulse = Math.max(0, seal.pulse - dt * 0.8);
  };
  return seal;
}

export function buildChest(scene, x, z) {
  const g = new THREE.Group(); g.position.set(x, 0, z); g.rotation.y = Math.random() * Math.PI * 2; scene.add(g);
  const wood = new THREE.MeshStandardMaterial({ map: tex('wood.jpg'), color: 0x9a6a48, roughness: 0.8 }), gold = M(0xd6a540, { emissive: 0x4a3000, metalness: 0.5, roughness: 0.4 });
  add(g, new THREE.BoxGeometry(0.9, 0.5, 0.6), wood, 0, 0.25, 0);
  add(g, new THREE.BoxGeometry(0.94, 0.08, 0.64), gold, 0, 0.42, 0);
  const lidPivot = new THREE.Group(); lidPivot.position.set(0, 0.5, -0.3); g.add(lidPivot);
  add(lidPivot, new THREE.BoxGeometry(0.9, 0.18, 0.6), wood, 0, 0.09, 0.3);
  add(lidPivot, new THREE.BoxGeometry(0.16, 0.2, 0.62), gold, 0, 0.1, 0.3);
  const glow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 10, 8), new THREE.MeshBasicMaterial({ color: 0xffc46b, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false })); glow.position.y = 0.55; g.add(glow);
  return { x, z, group: g, lid: lidPivot, glow, opened: false };
}
