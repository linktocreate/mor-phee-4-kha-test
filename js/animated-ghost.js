// Visual-only adapter for rigged ghost GLBs. Same API as models.js makeGhost:
// { root, update(dt,{speed,stunned,dashing,shield,dead}), play(name,dur), flash(), setFade(a), dispose() }
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';

// ghost type index (sim.js GHOSTS order) -> file id; add an entry when a new ghost_<id>.glb arrives
export const ANIMATED_GHOSTS = { 0: 'tailhong' };
const LOOK = { tailhong: { light: 0xd8ccff, scale: 1.15, trim: 0.95 } };
const loops = new Set(['idle', 'walk', 'run', 'stun']);
const cache = new Map();
const loader = new GLTFLoader();
export const ghostsReady = Promise.allSettled(Object.values(ANIMATED_GHOSTS).map(async (id) => {
  try {
    const gltf = await loader.loadAsync(new URL(`../assets/characters/ghost_${id}.glb`, import.meta.url).href);
    if (!['idle', 'walk', 'attack'].every((n) => gltf.animations.some((a) => a.name === n))) throw new Error('missing clips');
    cache.set(id, gltf);
  } catch (e) { console.warn('[ghost asset] keeping procedural ghost:', id, e); }
}));
export function ghostAssetReady(type) { return cache.has(ANIMATED_GHOSTS[type]); }

export function makeAnimatedGhost(type) {
  const id = ANIMATED_GHOSTS[type]; const asset = id && cache.get(id); if (!asset) return null;
  const L = LOOK[id] || {};
  const root = new THREE.Group(); root.userData.characterAsset = id;
  const body = new THREE.Group(); root.add(body);
  const visual = clone(asset.scene); visual.scale.setScalar(L.scale || 1); body.add(visual);
  const mats = []; const texs = new Map();
  visual.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry = o.geometry.clone();
    const cp = (m) => {
      const c = m.clone(); if (c.color) c.color.multiplyScalar(L.trim ?? 0.8);
      for (const k of Object.keys(c)) if (c[k]?.isTexture) { const t = c[k]; if (!texs.has(t)) texs.set(t, t.clone()); c[k] = texs.get(t); }
      if (c.emissive) c.emissive.set(0x8a5ac8);
      c.emissiveIntensity = 0; mats.push(c); return c;
    };
    o.material = Array.isArray(o.material) ? o.material.map(cp) : cp(o.material);
    o.castShadow = true; o.frustumCulled = false;
  });
  // same eerie extras the procedural ghost has: its own purple light and the pre-fight shield
  const light = new THREE.PointLight(L.light || 0xd8ccff, 1.2, 8, 1.6); light.position.set(0, 2.6, 1.2); root.add(light);
  const shield = new THREE.Mesh(new THREE.IcosahedronGeometry(1.55, 2), new THREE.MeshBasicMaterial({ color: 0x8f5cff, transparent: true, opacity: 0.14, wireframe: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  shield.position.y = 1.15; root.add(shield);

  const mixer = new THREE.AnimationMixer(visual);
  const A = new Map(asset.animations.map((c) => [c.name, mixer.clipAction(c)]));
  const has = (n) => A.has(n);
  let cur = null, curName = '', shot = null, shotT = 0, hold = false, t = 0, flashV = 0, fade = 1, deadT = 0;
  function go(name, { restart = false, speed = 1, from = 0, once = false } = {}) {
    const a = A.get(name); if (!a) return;
    if (cur === a && !restart) { a.setEffectiveTimeScale(speed); return; }
    const old = cur;
    for (const o of A.values()) if (o !== old && o !== a) o.stop();
    a.reset(); a.enabled = true; a.setEffectiveWeight(1); a.setEffectiveTimeScale(speed);
    a.setLoop(once || !loops.has(name) ? THREE.LoopOnce : THREE.LoopRepeat, once || !loops.has(name) ? 1 : Infinity);
    a.clampWhenFinished = true; a.time = from * a.getClip().duration; a.play();
    if (old && old !== a) { old.stopFading(); a.crossFadeFrom(old, 0.12, false); }
    cur = a; curName = name;
  }
  const dur = (n) => A.get(n)?.getClip().duration || 1;
  // game actions -> clips: windup/strike split the attack clip, scream uses skill
  function play(name, d = 0.5) {
    d = Math.max(0.08, Number(d) || 0.5);
    if (name === 'windup' && has('attack')) { go('attack', { restart: true, speed: (dur('attack') * 0.55) / d }); shot = 'windup'; shotT = d; hold = true; }
    else if (name === 'strike' && has('attack')) { go('attack', { restart: true, from: 0.55, speed: (dur('attack') * 0.45) / d }); shot = 'strike'; shotT = d; hold = false; }
    else if (name === 'scream') { const n = has('skill') ? 'skill' : 'attack'; go(n, { restart: true, speed: dur(n) / Math.max(d, 0.3) }); shot = n; shotT = d; hold = false; }
    else if (name === 'hit' && has('hit')) { go('hit', { restart: true }); shot = 'hit'; shotT = dur('hit'); hold = false; flashV = 1; }
  }
  function flash() { flashV = 1; }
  function update(dt, st = {}) {
    t += dt; mixer.update(dt);
    const sp = st.speed || 0;
    if (st.dead) {
      if (curName !== 'vanish' && has('vanish')) go('vanish', { restart: true, once: true });
      deadT += dt; root.scale.setScalar(Math.max(0.001, 1 - Math.max(0, deadT - 0.8) * 1.5));
    } else {
      deadT = 0; root.scale.setScalar(1);
      if (shot) { shotT -= dt; if (shotT <= 0 && !hold) shot = null; if (shotT <= -1.2) { shot = null; hold = false; } }
      if (!shot) {
        if (st.stunned && has('stun')) go('stun');
        else if (st.dashing && has('run')) go('run', { speed: 1.6 });
        else if (sp < 0.15) go('idle');
        else if (sp < 2.6 || !has('run')) go('walk', { speed: Math.max(0.6, sp / 1.6) });
        else go('run', { speed: Math.max(0.8, sp / 4) });
      }
    }
    body.rotation.z = st.stunned ? Math.sin(t * 30) * 0.05 : 0;
    flashV = Math.max(0, flashV - dt * 4);
    const glow = flashV * 1.6 + (st.stunned ? 0.3 + Math.sin(t * 20) * 0.2 : 0);
    for (const m of mats) m.emissiveIntensity = glow;
    shield.visible = !!st.shield; shield.rotation.y += dt * 0.6; shield.rotation.x += dt * 0.2;
    shield.material.opacity = 0.12 + Math.sin(t * 3) * 0.04 + flashV * 0.4;
    light.intensity = st.dead ? 0 : 1.2 + flashV * 8;
  }
  function setFade(a) {
    if (a === fade) return; fade = a;
    for (const m of mats) { m.transparent = a < 1; m.opacity = a; m.depthWrite = a >= 1; }
    light.visible = a > 0.3;
  }
  function dispose() {
    mixer.stopAllAction(); mixer.uncacheRoot(visual);
    root.traverse((o) => { o.geometry?.dispose?.(); const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []; for (const m of ms) m.dispose?.(); });
    for (const tx of texs.values()) tx.dispose();
  }
  return { root, update, play, flash, setFade, dispose };
}
