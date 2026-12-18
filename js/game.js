// หมอผีสี่ขา – Prototype v2: rendering, input, HUD, lobby. Simulation lives in sim.js, rooms in net.js.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { makeDog as makeProceduralDog, makeGhost } from './models.js?v=1797587756';
import { buildWorld, buildChest, resolve, los, setMap, MAPS, BOUNDS, BOXES, CIRCLES, runeTexture, findPath } from './world.js?v=1797587756';
import { createSim, CFG, ROLES, ITEMS, ITEM_DESC, CHATS, GHOST_CHATS, GHOST_INFO, GHOSTS, ctxTargetFor, speedOf, dist, angLerp } from './sim.js?v=1797587756';
import { myId, createRoom, joinRoom, findOpenRoom, room as openRoom } from './net.js?v=1797587756';

import { preloadDogs, makeAnimatedDog, dogAssetStatus, ANIMATED } from './animated-dog.js?v=1797587756';

// load the 3D dog in the background: the menu works at once, and a match uses it once it has arrived
preloadDogs().then(() => { if (PK.r && PK.model && PK.idx < 6) pkSetModel(PK.idx); });
function makeDogForRole(role) {
  const r = ROLES[role];
  return makeAnimatedDog(r.id) || makeProceduralDog(r.look);
}
window.__dogAssetStatus = dogAssetStatus;
import { makeAnimatedGhost, ghostsReady, ghostAssetReady, ANIMATED_GHOSTS } from './animated-ghost.js?v=1797587756';
const makeGhostFor = (type) => makeAnimatedGhost(type) || makeGhost(type);
ghostsReady.then(() => { if (PK.r && PK.model && PK.idx >= 6 && ghostAssetReady(PK.idx - 6)) pkSetModel(PK.idx); });

const $ = (id) => document.getElementById(id);
const AUTO = location.hash === '#autotest';
// presentation mode: open the game with ?demo (or #demo) → shorter seals, weaker ghost, 4-min clock
const DEMO = (() => { try { if (/[?&#]demo/.test(location.search + location.hash)) sessionStorage.setItem('m4k-demo', '1'); if (/[?&#]nodemo/.test(location.search + location.hash)) sessionStorage.removeItem('m4k-demo'); return sessionStorage.getItem('m4k-demo') === '1'; } catch (e) { return /demo/.test(location.search + location.hash); } })();
const ME = myId();
const rnd = (a, b) => a + Math.random() * (b - a);

// ---------------------------------------------------------------- renderer
let quality = 'hi';
try { quality = localStorage.getItem('m4k-q') || 'hi'; } catch (e) {}
const canvas = $('c');
let renderer, composer, scene, camera, world;
function initRenderer() {
  if (renderer) return;
  const hi = quality === 'hi';
  renderer = new THREE.WebGLRenderer({ canvas, antialias: hi, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, hi ? 1.6 : 1));
  renderer.setSize(innerWidth, (window.__appH || innerHeight), false);
  renderer.shadowMap.enabled = hi; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.4;
  camera = new THREE.PerspectiveCamera(60, innerWidth / (window.__appH || innerHeight), 0.1, 220);
  composer = null;
  if (hi) {
    composer = new EffectComposer(renderer);
    composer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6));
    composer.setSize(innerWidth, (window.__appH || innerHeight));
    composer.addPass(new RenderPass(new THREE.Scene(), camera));
    composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, (window.__appH || innerHeight)), 0.75, 0.55, 0.78));
    composer.addPass(new OutputPass());
  }
}
addEventListener('resize', () => {
  if (!renderer) return;
  const H = window.__appH || innerHeight;
  renderer.setSize(innerWidth, H, false);
  camera.aspect = innerWidth / H; camera.updateProjectionMatrix();
  if (composer) composer.setSize(innerWidth, H);
});

// ---------------------------------------------------------------- audio (synth, no files)
let AC = null, master = null;
let REV = null, SPK = null;
function audioInit() {
  if (AC) { AC.resume?.(); return; }
  try {
    AC = new (window.AudioContext || window.webkitAudioContext)();
    master = AC.createGain(); master.gain.value = 0.6; master.connect(AC.destination);
    // long dark reverb (generated impulse) so everything sounds like an empty temple at night
    const len = AC.sampleRate * 3.2, ir = AC.createBuffer(2, len, AC.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
    REV = AC.createConvolver(); REV.buffer = ir; const rg = AC.createGain(); rg.gain.value = 0.55; REV.connect(rg).connect(master);
    SPK = AC.createGain(); SPK.gain.value = 1; SPK.connect(master); SPK.connect(REV);
    MUS.bus = AC.createGain(); MUS.bus.gain.value = MUS.on ? 0.5 : 0; MUS.bus.connect(master); MUS.bus.connect(REV); MUS.next = AC.currentTime + 0.2;
    // drone: two slightly detuned saws beat against each other + a low tritone underneath
    const f = AC.createBiquadFilter(), g = AC.createGain(); f.type = 'lowpass'; f.frequency.value = 220; g.gain.value = 0.045; f.connect(g).connect(master); g.connect(REV);
    for (const fr of [55, 55.6, 77.8]) { const o = AC.createOscillator(); o.type = 'sawtooth'; o.frequency.value = fr; o.connect(f); o.start(); }
    const lfo = AC.createOscillator(), lg = AC.createGain(); lfo.frequency.value = 0.07; lg.gain.value = 90; lfo.connect(lg).connect(f.frequency); lfo.start();
  } catch (e) { AC = null; }
}
function tone(freq, dur, type = 'sine', vol = 0.3, slide = 0, at = 0, out = null) {
  if (!AC) return;
  const o = AC.createOscillator(), g = AC.createGain(), t = at || AC.currentTime;
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(out || master); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, vol = 0.3, freq = 1200, q = 1, at = 0, out = null) {
  if (!AC) return;
  const n = AC.createBufferSource(), b = AC.createBuffer(1, Math.max(1, AC.sampleRate * dur), AC.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const f = AC.createBiquadFilter(), g = AC.createGain(), t = at || AC.currentTime;
  f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  n.buffer = b; n.connect(f).connect(g).connect(out || master); n.start(t);
}
const SFX = {
  // a lone dog howling in the night: rising, quivering, falling; through the temple reverb
  howl: (v = 0.1, pitch = 1) => {
    if (!AC) return; const t = AC.currentTime, d = 2.4 + Math.random() * 0.8;
    const o = AC.createOscillator(), o2 = AC.createOscillator(), f1 = AC.createBiquadFilter(), f2 = AC.createBiquadFilter(), g = AC.createGain(), lfo = AC.createOscillator(), lg = AC.createGain();
    o.type = 'sawtooth'; o2.type = 'triangle'; f1.type = 'bandpass'; f1.frequency.value = 850; f1.Q.value = 2.5; f2.type = 'bandpass'; f2.frequency.value = 2100; f2.Q.value = 4;
    const p = 430 * pitch;
    for (const x of [o, o2]) { x.frequency.setValueAtTime(p * 0.8, t); x.frequency.exponentialRampToValueAtTime(p * 1.45, t + 0.55); x.frequency.setValueAtTime(p * 1.45, t + d * 0.6); x.frequency.exponentialRampToValueAtTime(p * 0.85, t + d); }
    lfo.frequency.value = 6.5; lg.gain.value = 9 * pitch; lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + 0.35); g.gain.setValueAtTime(v, t + d * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    const mix = AC.createGain(); mix.gain.value = 1; o.connect(f1); o.connect(f2); o2.connect(mix); f1.connect(g); f2.connect(g); mix.connect(g);
    const pan = AC.createStereoPanner ? AC.createStereoPanner() : null; if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; g.connect(pan).connect(REV); pan.connect(master); } else { g.connect(REV); g.connect(master); }
    for (const x of [o, o2, lfo]) { x.start(t); x.stop(t + d + 0.1); }
  },
  bark: (v = 0.35) => { noise(0.12, v, 900, 2); tone(420, 0.14, 'square', v * 0.5, 0.55); },
  bite: (v = 0.25) => { noise(0.08, v, 2400, 1.5); tone(180, 0.1, 'triangle', v, 0.5); },
  hurt: () => { tone(110, 0.3, 'sawtooth', 0.35, 0.4); noise(0.2, 0.3, 300, 1); },
  ghostHit: (v = 0.2) => { tone(660, 0.25, 'sine', v, 0.5); noise(0.15, v * 0.75, 3000, 4); },
  chime: (v = 0.22) => { [784, 988, 1175].forEach((f, i) => setTimeout(() => tone(f, 0.9, 'sine', v), i * 110)); },
  big: () => { tone(98, 1.6, 'sawtooth', 0.35, 0.5); [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 1.2, 'triangle', 0.2), i * 120)); },
  scream: (v = 0.35) => { noise(1.2, v, 1800, 6, 0, SPK); tone(900, 1.2, 'sawtooth', v * 0.35, 1.6, 0, SPK); tone(1350, 1.0, 'sine', v * 0.2, 0.6, 0, SPK); },
  // heartbeat pitched high enough for phone speakers (low thump + click)
  beat: (v = 0.6) => {
    if (!AC) return;
    const th = (d, k) => { const t = AC.currentTime + d;
      tone(70, 0.22, 'sine', v * k, 0.55, t); tone(140, 0.16, 'sine', v * 0.8 * k, 0.5, t);
      tone(280, 0.07, 'triangle', v * 0.45 * k, 0.5, t); noise(0.06, v * 0.55 * k, 420, 1.2, t); };
    th(0, 1); th(0.19, 0.7);
  },
  sting: (v = 0.3) => { tone(73, 1.4, 'sawtooth', v * 0.6, 0.5, 0, SPK); tone(622, 1.2, 'sawtooth', v * 0.2, 0.7, 0, SPK); tone(659, 1.2, 'sawtooth', v * 0.2, 0.7, 0, SPK); tone(988, 1.0, 'sine', v * 0.15, 1.4, 0, SPK); noise(1.2, v * 0.5, 2600, 3, 0, SPK); },
  // ghostly female wail: gliding sine with vibrato, drenched in reverb
  wail: (v = 0.12) => { if (!AC) return; const t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(), vib = AC.createOscillator(), vg = AC.createGain(), f0 = 520 + Math.random() * 200;
    o.type = 'sine'; o.frequency.setValueAtTime(f0, t); o.frequency.linearRampToValueAtTime(f0 * 1.35, t + 0.9); o.frequency.exponentialRampToValueAtTime(f0 * 0.6, t + 3);
    vib.frequency.value = 5.5; vg.gain.value = f0 * 0.025; vib.connect(vg).connect(o.frequency);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.6); g.gain.exponentialRampToValueAtTime(0.001, t + 3.1);
    o.connect(g).connect(SPK); o.start(t); vib.start(t); o.stop(t + 3.2); vib.stop(t + 3.2); },
  // breathy whisper: flutter of filtered noise
  whisper: (v = 0.08) => { if (!AC) return; const t = AC.currentTime; for (let k = 0; k < 7; k++) noise(0.09 + Math.random() * 0.08, v * (0.5 + Math.random()), 2600 + Math.random() * 1800, 5, t + k * 0.11, SPK); },
  // far temple bell with inharmonic partials
  bell: (v = 0.1) => { const t = AC ? AC.currentTime : 0; [[392, 1], [1037, 0.45], [1610, 0.25], [2470, 0.12]].forEach(([fr, k]) => tone(fr, 4, 'sine', v * k, 0.995, t, SPK)); },
  // wooden creak
  creak: (v = 0.1) => { tone(70 + Math.random() * 40, 0.9, 'sawtooth', v, 1.5, 0, SPK); noise(0.8, v * 0.5, 900, 12, 0, SPK); },
  // ---- action effects
  ward: (v = 0.3) => { tone(160, 0.18, 'sine', v, 0.5); noise(0.1, v * 0.6, 900, 1.5); tone(1320, 0.35, 'sine', v * 0.25, 1.5, 0, SPK); },          // shove + holy shimmer
  chomp: (v = 0.35) => { noise(0.07, v, 2200, 1.2); tone(120, 0.14, 'square', v * 0.6, 0.45); noise(0.12, v * 0.6, 500, 1, AC ? AC.currentTime + 0.05 : 0); },
  slash: (v = 0.35) => { noise(0.22, v, 3800, 2); tone(240, 0.25, 'sawtooth', v * 0.5, 0.35); tone(80, 0.3, 'sine', v * 0.7, 0.5); },              // ghost claw hit
  claw: (v = 0.35) => { [0, 0.06, 0.12].forEach((d) => noise(0.08, v, 4200 - d * 8000, 3, AC ? AC.currentTime + d : 0)); tone(200, 0.2, 'sawtooth', v * 0.5, 0.4); },
  shield: (v = 0.3) => { tone(523, 0.6, 'triangle', v * 0.5, 1.5); tone(784, 0.6, 'sine', v * 0.35, 1.5); noise(0.4, v * 0.3, 5000, 4); },
  reveal: (v = 0.3) => { tone(1760, 1.2, 'sine', v * 0.35, 0.995, 0, SPK); tone(2640, 1.0, 'sine', v * 0.2, 0.995, 0, SPK); tone(880, 0.3, 'triangle', v * 0.3, 2); },
  boost: (v = 0.3) => { tone(220, 0.35, 'sawtooth', v * 0.35, 3); noise(0.35, v * 0.4, 1200, 0.8); },
  yan: (v = 0.35) => { tone(880, 0.5, 'square', v * 0.25, 0.5); tone(1320, 0.6, 'sine', v * 0.35, 0.7, 0, SPK); noise(0.5, v * 0.5, 6000, 6); tone(110, 0.6, 'sine', v * 0.6, 0.5); },
  chest: (v = 0.35) => { tone(90, 0.5, 'sawtooth', v * 0.4, 1.6); noise(0.4, v * 0.4, 700, 8); [659, 880, 1046, 1318].forEach((f, i) => tone(f, 0.5, 'triangle', v * 0.25, 1, AC ? AC.currentTime + 0.25 + i * 0.07 : 0)); },
  trap: (v = 0.4) => { noise(0.05, v, 3000, 2); tone(300, 0.12, 'square', v * 0.6, 0.3); tone(60, 0.4, 'sine', v * 0.6, 0.5); },
  vanish: (v = 0.3) => { tone(900, 0.8, 'sine', v * 0.35, 0.3, 0, SPK); noise(0.8, v * 0.4, 2500, 3, 0, SPK); },
  sealDone: (v = 0.4) => { tone(220, 2.2, 'sine', v * 0.5, 1, 0, SPK); tone(330, 2.2, 'sine', v * 0.35, 1, 0, SPK); tone(440, 2, 'triangle', v * 0.2, 1, 0, SPK); noise(0.25, v * 0.4, 4500, 2); },
  // chanting hum while restoring a magic point; pitch climbs with progress
  chant: (p = 0, v = 0.12) => { const f = 147 * (1 + p * 0.5); tone(f, 0.5, 'sawtooth', v * 0.5, 1, 0, SPK); tone(f * 1.5, 0.5, 'sine', v * 0.35, 1, 0, SPK); tone(f * 4, 0.08, 'sine', v * 0.4, 1); },
  tick: (p = 0, v = 0.12) => tone(600 + p * 600, 0.06, 'square', v * 0.5),
  boom: (v = 0.5) => { tone(55, 1.2, 'sine', v, 0.35); noise(0.5, v * 0.6, 160, 0.8); },
  yelp: () => { tone(1100, 0.16, 'square', 0.16, 0.55); tone(760, 0.22, 'triangle', 0.22, 0.6); },
  windup: (v = 0.25) => { tone(260, 0.5, 'sawtooth', v * 0.5, 3.2); noise(0.5, v * 0.6, 1400, 3); },
  gong: () => { tone(110, 4, 'sine', 0.4, 0.98, 0, SPK); tone(220, 3.5, 'sine', 0.18, 0.99, 0, SPK); tone(331, 3, 'triangle', 0.08, 1, 0, SPK); tone(117, 4, 'sine', 0.12, 0.98, 0, SPK); },
  heal: () => { [660, 880, 1320].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'sine', 0.18), i * 90)); },
  click: () => tone(880, 0.05, 'square', 0.08),
  whoosh: (v = 0.18) => noise(0.25, v, 700, 0.8),
};

// ---------------------------------------------------------------- music (procedural, Thai pentatonic ranat + ching + drum)
// Thai classical tuning: 7 equal steps per octave; pentatonic degrees like a piphat ensemble
const TH = (k) => 196 * Math.pow(2, k / 7);
const PENTA = [0, 1, 2, 4, 5, 7, 8, 9, 11, 12, 14, 15, 16];
const PF = (i) => TH(PENTA[Math.max(0, Math.min(PENTA.length - 1, i))]);
// pi (Thai oboe) lines: slow, lonely, sliding between notes. -1 = hold/rest
const PI_HUNT = [6, -1, -1, -1, 7, -1, 6, -1, 4, -1, -1, -1, -1, -1, -1, -1, 5, -1, 4, -1, 3, -1, 4, -1, 2, -1, -1, -1, -1, -1, -1, -1];
const PI_CALM = [7, -1, -1, -1, -1, -1, 8, -1, 7, -1, -1, -1, 5, -1, -1, -1, 4, -1, -1, -1, 5, -1, 4, -1, 2, -1, -1, -1, -1, -1, -1, -1];
const PI_FIGHT = [9, -1, 8, 7, 8, -1, 7, 5, 7, -1, 5, 4, 5, -1, 4, 2, 4, 5, 7, -1, 8, 7, 5, -1, 4, 5, 4, 2, 4, -1, -1, -1];
// ranat ek (xylophone): sparse doubled-octave plucks while hunting, running eighths in the fight
const RAN_HUNT = [9, -1, -1, 8, -1, -1, 7, -1, -1, -1, 5, -1, -1, -1, -1, -1, 8, -1, -1, 7, -1, -1, 5, -1, -1, -1, 4, -1, -1, -1, -1, -1];
const RAN_FIGHT = [7, 8, 9, 8, 7, 5, 7, 8, 9, 10, 9, 8, 7, 8, 7, 5, 4, 5, 7, 5, 4, 2, 4, 5, 7, 5, 4, 5, 7, 8, 9, 8];
function piVoice(freq, dur, at, out, vol, from) {
  if (!AC) return;
  const o = AC.createOscillator(), bp = AC.createBiquadFilter(), lp = AC.createBiquadFilter(), g = AC.createGain(), lfo = AC.createOscillator(), lg = AC.createGain();
  o.type = 'sawtooth'; bp.type = 'bandpass'; bp.frequency.value = 1150; bp.Q.value = 1.1; lp.type = 'lowpass'; lp.frequency.value = 2600;
  if (from) { o.frequency.setValueAtTime(from, at); o.frequency.exponentialRampToValueAtTime(freq, at + 0.16); } else { o.frequency.setValueAtTime(freq * 0.97, at); o.frequency.exponentialRampToValueAtTime(freq, at + 0.08); }
  lfo.frequency.value = 5.2; lg.gain.setValueAtTime(0, at); lg.gain.linearRampToValueAtTime(freq * 0.014, at + Math.min(0.5, dur * 0.5)); lfo.connect(lg).connect(o.frequency);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.07); g.gain.setValueAtTime(vol, at + dur * 0.75); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
  o.connect(bp).connect(lp).connect(g).connect(out); o.start(at); lfo.start(at); o.stop(at + dur + 0.05); lfo.stop(at + dur + 0.05);
}
function ranat(freq, at, out, vol) {
  tone(freq, 0.42, 'triangle', vol, 0, at, out); tone(freq * 2, 0.22, 'sine', vol * 0.55, 0, at, out); tone(freq * 3.98, 0.08, 'sine', vol * 0.25, 0, at, out);
  noise(0.025, vol * 0.5, 4200, 3, at, out); // mallet click
}
function gongCircle(freq, at, out, vol) { // khong wong: inharmonic bronze partials, slightly beating
  tone(freq, 1.8, 'sine', vol, 0, at, out); tone(freq * 1.004, 1.8, 'sine', vol * 0.6, 0, at, out);
  tone(freq * 2.76, 0.9, 'sine', vol * 0.35, 0, at, out); tone(freq * 5.4, 0.45, 'sine', vol * 0.15, 0, at, out);
}
const MUS = { on: true, bus: null, next: 0, step: 0, piLast: 0 };
try { MUS.on = localStorage.getItem('m4k-mus') !== '0'; } catch (e) {}
function setMusic(on) {
  MUS.on = on; try { localStorage.setItem('m4k-mus', on ? '1' : '0'); } catch (e) {}
  if (MUS.bus) MUS.bus.gain.setTargetAtTime(on ? 0.5 : 0, AC.currentTime, 0.2);
  $('bMusic').textContent = `เพลงประกอบ: ${on ? 'เปิด' : 'ปิด'}`;
  for (const b of document.querySelectorAll('#mSeg button')) b.classList.toggle('sel', (b.dataset.m === '1') === on);
}
function musicTick() {
  if (!AC || !MUS.bus || !MUS.on) return;
  const s = state(), fight = s?.phase === 'fight', calm = !s;
  const spb = 60 / (MUS.final && !calm ? 150 : fight ? 128 : calm ? 58 : 72) / 2, dg = MUS.danger || 0;
  MUS.bus.gain.setTargetAtTime(0.5 * (1 - dg * 0.3), AC.currentTime, 0.3);
  if (MUS.next < AC.currentTime - 0.5) MUS.next = AC.currentTime + 0.05;
  while (MUS.next < AC.currentTime + 0.3) {
    const t = MUS.next, i = MUS.step % 32, out = MUS.bus;
    // pi melody: holds until the next note, scooping up into each new pitch
    const pl = fight ? PI_FIGHT : calm ? PI_CALM : PI_HUNT, pn = pl[i];
    if (pn >= 0) { let len = 1; while (len < 8 && pl[(i + len) % 32] < 0) len++; const f = PF(pn) * (fight ? 1 : 1); piVoice(f, spb * len * 1.02, t, out, fight ? 0.07 : 0.055, MUS.piLast || 0); MUS.piLast = f; }
    // ranat
    const rl = fight ? RAN_FIGHT : RAN_HUNT, rn = rl[i];
    if (rn >= 0 && (fight || !calm || i % 2 === 0)) { const f = PF(rn); ranat(f, t, out, fight ? 0.07 : 0.06); if (!fight) ranat(f / 2, t + 0.01, out, 0.04); }
    if (!fight && i % 4 === 2 && Math.random() < 0.25) ranat(PF(6 + ((Math.random() * 4) | 0)) * 2, t, out, 0.025); // a stray high note, like a ghost touching the keys
    // khong wong on the strong beats
    if (i % 8 === 0) gongCircle(PF(fight ? [0, 2, 1, 2][(i / 8) | 0] : [0, 1, 0, 2][(i / 8) | 0]), t, out, calm ? 0.07 : 0.09);
    // ching (closed) and chap (open) keep time the Thai way
    if (i % 4 === 0) noise(0.05, 0.05, 6500, 8, t, out);
    if (i % 8 === 6 || (fight && i % 8 === 2)) noise(0.35, 0.045, 5200, 6, t, out);
    // thon / klong drums: soft heartbeat while hunting, klong khaek pattern in the fight
    if (!calm && !fight && (i % 16 === 0 || i % 16 === 3)) { tone(92, 0.3, 'sine', 0.2, 0.55, t, out); noise(0.05, 0.04, 180, 1, t, out); }
    if (fight && [0, 3, 6, 8, 11, 14].includes(i % 16)) { tone(i % 8 === 0 ? 88 : 130, 0.2, 'sine', i % 8 === 0 ? 0.3 : 0.16, 0.5, t, out); noise(0.05, 0.06, i % 8 === 0 ? 160 : 700, 1, t, out); }
    if (fight && i >= 28) { tone(150 - (i - 28) * 14, 0.16, 'sine', 0.18, 0.6, t, out); }
    if (i % 16 === 0) tone(TH(-7), 2.6, 'sawtooth', 0.025, 0, t, out); // low drone
    if (!calm && dg > 0.15 && i % 2 === 0) { piVoice(PF(9) * 1.02, spb * 2, t, out, 0.02 + dg * 0.04, PF(9)); } // the pi wavers sharp when the ghost is near
    if (MUS.final && !calm && i % 2 === 1) noise(0.03, 0.05, 7000, 6, t, out);
    // dogs howling far away, sometimes answered by another
    if (!fight && i % 16 === 4 && Math.random() < (calm ? 0.12 : 0.1)) { SFX.howl(0.07 + Math.random() * 0.05); if (Math.random() < 0.45) setTimeout(() => SFX.howl(0.05, 0.86 + Math.random() * 0.1), 1300 + Math.random() * 900); }
    if (!calm && i % 8 === 0 && Math.random() < 0.04 + dg * 0.22) { const r = Math.random(); (dg > 0.35 && r < 0.5 ? SFX.whisper : r < 0.3 ? SFX.wail : r < 0.6 ? SFX.bell : r < 0.8 ? SFX.creak : SFX.whisper)(); }
    MUS.next += spb; MUS.step++;
  }
}

// ---------------------------------------------------------------- FX
const fx = [];
function ring(x, z, color, size = 3, dur = 0.5, y = 0.3) {
  const m = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.85, 32), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m);
  fx.push({ m, t: 0, dur, upd: (k) => { m.scale.setScalar(0.3 + k * size); m.material.opacity = 0.9 * (1 - k); } });
}
function burst(x, z, color, n = 18, y = 1, speed = 4) {
  const g = new THREE.BufferGeometry(), p = new Float32Array(n * 3), v = [];
  for (let i = 0; i < n; i++) { p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z; v.push(new THREE.Vector3(rnd(-1, 1), rnd(0, 1.5), rnd(-1, 1)).normalize().multiplyScalar(rnd(0.4, 1) * speed)); }
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const m = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.18, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  scene.add(m);
  fx.push({ m, t: 0, dur: 0.7, upd: (k, dt) => { for (let i = 0; i < n; i++) { p[i * 3] += v[i].x * dt; p[i * 3 + 1] += v[i].y * dt; p[i * 3 + 2] += v[i].z * dt; v[i].y -= 6 * dt; } g.attributes.position.needsUpdate = true; m.material.opacity = 1 - k; } });
}
function updateFx(dt) {
  for (let i = fx.length - 1; i >= 0; i--) {
    const f = fx[i]; f.t += dt; const k = Math.min(1, f.t / f.dur); f.upd(k, dt);
    if (k >= 1) { scene.remove(f.m); const mm = f.sub || f.m; mm.geometry?.dispose(); mm.material?.dispose(); f.tex?.dispose(); fx.splice(i, 1); }
  }
}
const pings = [];
function addPing(x, z, kind) {
  const col = kind === 'ghost' ? 0xff5a6a : kind === 'help' ? 0xffd27a : 0x9fe6ff;
  const g = new THREE.Group(); g.position.set(x, 0, z);
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 6, 6), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.8, depthWrite: false })); pillar.position.y = 3; g.add(pillar);
  const pin = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.9, 4), new THREE.MeshBasicMaterial({ color: col, depthTest: false })); pin.rotation.x = Math.PI; pin.position.y = 6.4; pin.renderOrder = 15; g.add(pin);
  scene.add(g); const p = { x, z, kind, t: 5, g, col }; pings.push(p);
  fx.push({ m: g, t: 0, dur: 5, upd: (k, dt) => { p.t = 5 * (1 - k); pin.rotation.y += dt * 3; pillar.material.opacity = 0.8 * (1 - k * k); if (k >= 1) pings.splice(pings.indexOf(p), 1); }, sub: pillar });
}
function floatText(x, y, z, text, color = '#ffffff', big = false) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96;
  const g = c.getContext('2d'); g.font = `700 ${big ? 64 : 48}px Kanit, Tahoma, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.lineWidth = 9; g.strokeStyle = 'rgba(12,6,22,.9)'; g.strokeText(text, 256, 48); g.fillStyle = color; g.fillText(text, 256, 48);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
  m.renderOrder = 20; m.scale.set(2.6, 0.49, 1); m.position.set(x + rnd(-0.2, 0.2), y, z + rnd(-0.2, 0.2)); scene.add(m);
  fx.push({ m, t: 0, dur: 1.3, upd: (k, dt) => { m.position.y += dt * 1.1; m.material.opacity = k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3; const sc = k < 0.12 ? 0.6 + k * 3.4 : 1; m.scale.set(2.6 * sc, 0.49 * sc, 1); } });
  fx[fx.length - 1].tex = tex;
}
function slash(x, z, h, color = 0xffffff) {
  const geo = new THREE.RingGeometry(0.9, 1.7, 24, 1, -Math.PI / 2 - 0.9, 1.8);
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }));
  const g = new THREE.Group(); g.position.set(x, 0.7, z); g.rotation.y = h; m.rotation.x = -Math.PI / 2; g.add(m); scene.add(g);
  fx.push({ m: g, t: 0, dur: 0.25, upd: (k) => { m.material.opacity = 0.85 * (1 - k); m.scale.setScalar(0.8 + k * 0.5); }, sub: m });
}
function hpBarSprite() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 20;
  const tex = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false }));
  s.renderOrder = 9; s.scale.set(1.0, 0.16, 1);
  s.userData.draw = (frac, col, segs = 0) => {
    const g = c.getContext('2d'); g.clearRect(0, 0, 128, 20);
    g.fillStyle = 'rgba(10,6,20,.85)'; g.fillRect(0, 0, 128, 20);
    g.fillStyle = col; g.fillRect(3, 3, 122 * Math.max(0, frac), 14);
    if (segs > 1) { g.fillStyle = 'rgba(10,6,20,.9)'; for (let i = 1; i < segs; i++) g.fillRect(3 + 122 * i / segs - 1, 3, 3, 14); }
    tex.needsUpdate = true;
  };
  return s;
}
// held-item badge above a dog: one shared texture per item, drawn once
const ITEM_ICON = { yan: '📜', water: '💧', bell: '🔔', charm: '🧿' };
const itemTex = {};
function itemTexture(k) {
  if (itemTex[k]) return itemTex[k];
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  g.beginPath(); g.arc(64, 64, 54, 0, Math.PI * 2); g.fillStyle = 'rgba(20,12,36,.82)'; g.fill();
  g.lineWidth = 7; g.strokeStyle = '#ffd27a'; g.stroke();
  g.font = '64px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(ITEM_ICON[k] || '?', 64, 70);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return (itemTex[k] = t);
}
function itemSprite() {
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
  sp.scale.set(0.42, 0.42, 1); sp.visible = false; sp.renderOrder = 5; return sp;
}
function labelSprite(text, color = '#f3ece0') {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const g = c.getContext('2d');
  const draw = (t, col) => {
    g.clearRect(0, 0, 256, 64); g.font = '600 30px Kanit, Tahoma, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.lineWidth = 6; g.strokeStyle = 'rgba(10,6,20,.85)'; g.strokeText(t, 128, 32); g.fillStyle = col; g.fillText(t, 128, 32);
  };
  draw(text, color);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
  s.scale.set(1.7, 0.42, 1); s.renderOrder = 10;
  return s;
}

// ---------------------------------------------------------------- session state
// mode: 'solo' | 'host' | 'client'. SIM = authoritative state (solo/host). V = view state (client, built from snapshots).
const SES = { mode: 'solo', side: 'dog', role: 5, map: 'random', diff: 1, name: 'คุณ', code: null, room: null, offs: [], players: {}, meta: null };
let SIM = null, V = null, R = null; // R = render scene objects for the current match
const net = { lastSnap: 0, lastIn: 0, snapAt: 0, lastEv: 0, setup: null };

// local input -> counters (works for every mode)
const input = { jx: 0, jy: 0, hold: false, keys: {}, selfRev: false, n: { atk: 0, bark: 0, dodge: 0, skill: 0, item: 0 }, dd: null, chat: { n: 0, m: 0 }, loot: { n: 0, c: -1, swap: false }, ping: { n: 0, x: 0, z: 0 } };
function press(k) { input.n[k]++; if (k === 'dodge') { const m = moveDir(); input.dd = m ? Math.atan2(m.x, m.z) : null; } localPress(k); }

const state = () => (SES.mode === 'client' ? V : SIM);
function myDog() { const s = state(); return s ? s.dogs.find((d) => d.id === ME) : null; }
function amGhost() { const s = state(); return !!s && s.ghost.id === ME; }

// ---------------------------------------------------------------- build a match scene
function buildMatch(setup) {
  teardown();
  setMap(setup.map || 'ayutthaya');
  scene = new THREE.Scene();
  if (composer) composer.passes[0].scene = scene;
  world = buildWorld(scene, quality === 'hi');
  R = { dogs: [], ghost: null, chests: [], seals: world.buildSeals(setup.seals), prevPhase: '', beatT: 0, spectate: -1 };
  for (const d of setup.dogs) {
    const model = makeDogForRole(d.role); scene.add(model.root);
    const mine = d.id === ME;
    const ringM = new THREE.Mesh(new THREE.RingGeometry(0.55, 0.68, 28), new THREE.MeshBasicMaterial({ color: mine ? 0xffd27a : 0x9fe6ff, transparent: true, opacity: mine ? 0.85 : 0.35, side: THREE.DoubleSide, depthWrite: false }));
    ringM.rotation.x = -Math.PI / 2; ringM.position.y = 0.05; model.root.add(ringM);
    let label = null;
    if (!mine) { label = labelSprite(d.name); label.position.y = 1.45; model.root.add(label); }
    const hpb = hpBarSprite(); hpb.position.y = mine ? 1.25 : 1.2; model.root.add(hpb);
    if (label) label.position.y = 1.5;
    const bubble = new THREE.Mesh(new THREE.SphereGeometry(0.85, 16, 12), new THREE.MeshBasicMaterial({ color: 0x9fe6ff, transparent: true, opacity: 0.22, blending: THREE.AdditiveBlending, depthWrite: false }));
    bubble.position.y = 0.55; bubble.visible = false; model.root.add(bubble);
    const aura = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 1.6, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0x8dffb0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
    aura.position.y = 0.8; model.root.add(aura);
    const itemB = itemSprite(); itemB.position.y = mine ? 1.6 : 1.85; model.root.add(itemB);
    const itemPop = itemSprite(); model.root.add(itemPop);
    R.dogs.push({ model, ringM, label, hpb, bubble, aura, itemB, itemPop, itemKey: null, popT: 0, auraT: 0, hpKey: '', rx: null, rz: 0, rh: 0, lastAc: 0 });
  }
  const gm = makeGhostFor(setup.ghost.type ?? 0); scene.add(gm.root);
  const marker = labelSprite('ผี', '#ff8a96'); marker.position.y = 3.3; marker.visible = false; gm.root.add(marker);
  const tele = new THREE.Mesh(new THREE.CircleGeometry(CFG.G_RANGE + 0.35, 28, -Math.PI / 2 - 1.47, 2.94), new THREE.MeshBasicMaterial({ color: 0xff2a40, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
  tele.rotation.x = -Math.PI / 2; tele.position.y = 0.07; tele.visible = false;
  const teleG = new THREE.Group(); teleG.add(tele); scene.add(teleG);
  const redM = () => new THREE.MeshBasicMaterial({ color: 0xff2a40, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide });
  const teleLine = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 6.5), redM()); teleLine.rotation.x = -Math.PI / 2; teleLine.position.set(0, 0.07, 3.25); teleLine.visible = false; teleG.add(teleLine);
  const teleSlam = new THREE.Mesh(new THREE.CircleGeometry(4.5, 40), redM()); teleSlam.rotation.x = -Math.PI / 2; teleSlam.position.y = 0.06; teleSlam.visible = false; teleG.add(teleSlam);
  const rt = runeTexture(); const traps = [0, 1].map(() => { const m = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), new THREE.MeshBasicMaterial({ map: rt, color: 0xd8c070, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending })); m.rotation.x = -Math.PI / 2; m.position.y = 0.08; m.visible = false; scene.add(m); return m; });
  const stars = new THREE.Group(); stars.position.y = 3.15; gm.root.add(stars);
  for (let i = 0; i < 5; i++) { const st = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), new THREE.MeshBasicMaterial({ color: 0xffe27a })); st.position.set(Math.cos(i / 5 * 6.28) * 0.45, 0, Math.sin(i / 5 * 6.28) * 0.45); stars.add(st); }
  stars.visible = false;
  const ghb = hpBarSprite(); ghb.scale.set(1.8, 0.24, 1); ghb.position.y = 3.6; gm.root.add(ghb); ghb.visible = false;
  R.ghost = { model: gm, marker, tele, teleLine, teleSlam, teleG, traps, stars, hpb: ghb, hpKey: '', rx: null, rz: 0, rh: 0, lastAc: 0, fade: 1 };
  const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.4, 0.9, 4), new THREE.MeshBasicMaterial({ color: 0xffd27a })); arrow.rotation.x = Math.PI; arrow.visible = false; scene.add(arrow);
  R.arrow = arrow; R.shake = 0;
  // tutorial path: glowing chevrons on the ground from the player to the target
  const chevG = new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-0.45, -0.25), new THREE.Vector2(0, 0.25), new THREE.Vector2(0.45, -0.25), new THREE.Vector2(0.45, -0.05), new THREE.Vector2(0, 0.45), new THREE.Vector2(-0.45, -0.05)]));
  R.chev = []; for (let k = 0; k < 24; k++) { const m = new THREE.Mesh(chevG, new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.9, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide })); m.rotation.order = 'YXZ'; m.visible = false; scene.add(m); R.chev.push(m); }
  R.chevPath = null; R.chevT = 0;
  setup.chests.forEach(([x, z, rot]) => { const c = buildChest(scene, x, z); c.group.rotation.y = rot; R.chests.push(c); });
  fx.length = 0;
}
function teardown() {
  MUS.final = false; pings.length = 0;
  if (!scene) return;
  R?.dogs.forEach(v => v.model.dispose?.()); R?.ghost?.model.dispose?.();
  scene.traverse((o) => { if (o.geometry) o.geometry.dispose(); if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.map?.dispose(); m.dispose(); }); });
  scene = null; R = null; fx.length = 0;
}

// ---------------------------------------------------------------- client view state from snapshots
function makeView(setup) {
  return {
    phase: 'prep', prepT: CFG.PREP, time: CFG.MATCH, revealT: 0, ended: false, result: null,
    dogs: setup.dogs.map((d, i) => ({ idx: i, id: d.id, name: d.name, role: d.role, x: 0, z: 0, h: 0, sp: 0, hp: ROLES[d.role].hp, maxHp: ROLES[d.role].hp, state: 'alive', chan: null, downT: 0, revProg: 0, item: null, cd: { atk: 0, bark: 0, dodge: 0, skill: 0 }, an: '', ad: 0, ac: 0, slowT: 0, boostT: 0, selfRevUsed: false, chestProg: 0, ctl: 'remote' })),
    ghost: { id: setup.ghost.id, name: setup.ghost.name, type: setup.ghost.type ?? 0, maxHp: setup.ghost.maxHp || GHOSTS[setup.ghost.type ?? 0].hp, invisT: 0, phaseT: 0, windKind: 'atk', traps: [], seeT: 0, x: 0, z: 0, h: 0, sp: 0, hp: GHOSTS[setup.ghost.type ?? 0].hp, stunT: 0, dashT: 0, windT: 0, dead: false, cd: { atk: 0, dash: 0, scream: 0 }, an: '', ad: 0, ac: 0 },
    seals: setup.seals.map(([x, z, zone], i) => ({ x, z, i, zone, progress: 0, open: false, occ: null, fd: 0, fg: false })),
    chests: setup.chests.map(([x, z]) => ({ x, z, opened: false, lid: false })),
    pred: null, got: false,
  };
}
function applySnap(sn) {
  if (!V || !sn) return;
  V.phase = sn.ph; V.prepT = sn.pt; V.time = sn.tm; V.revealT = sn.rv; V.ended = !!sn.end; if (sn.res) V.result = sn.res;
  sn.d.forEach((a, i) => {
    const d = V.dogs[i]; if (!d) return;
    const mine = d.id === ME;
    if (!mine || !V.got) { d.x = a[0]; d.z = a[1]; d.h = a[2]; }
    if (!mine) d.sp = a[3];
    d.hp = a[4]; d.state = a[5]; d.chan = a[6] ? { kind: a[6] } : null; d.downT = a[7]; d.revProg = a[8]; d.item = a[9] || null;
    d.cd.atk = a[10]; d.cd.bark = a[11]; d.cd.dodge = a[12]; d.cd.skill = a[13]; d.an = a[14]; d.ad = a[15]; d.ac = a[16];
    d.slowT = a[17] ? 1 : 0; d.boostT = a[18] ? 1 : 0; d.selfRevUsed = !!a[19]; d.chestProg = a[20]; d.ctl = a[21] ? 'bot' : 'remote';
    const fl = a[22] || 0; d.shieldT = fl & 1 ? 1 : 0; d.charmT = fl & 2 ? 1 : 0; d.invulT = fl & 4 ? 1 : 0; d.hidden = !!(fl & 8); d.seenT = fl & 16 ? 1 : 0;
  });
  const g = V.ghost, a = sn.g, mineG = g.id === ME;
  if (!mineG || !V.got) { g.x = a[0]; g.z = a[1]; g.h = a[2]; }
  if (!mineG) g.sp = a[3];
  g.hp = a[4]; g.stunT = a[5]; g.dashT = a[6]; g.windT = a[7]; g.dead = !!a[8]; g.cd.atk = a[9]; g.cd.dash = a[10]; g.cd.scream = a[11]; g.an = a[12]; g.ad = a[13]; g.ac = a[14];
  g.invisT = a[16] || 0; g.phaseT = a[17] || 0; g.windKind = a[18] || 'atk'; g.traps = (a[19] || []).map(([x, z]) => ({ x, z })); g.seeT = a[20] || 0;
  sn.s.forEach((x, i) => { const s = V.seals[i]; s.progress = x[0]; s.open = !!x[1]; s.occ = x[2] < 0 ? null : x[2]; s.n = x[3] || 0; s.fg = !!((x[4] || 0) & 1); s.fd = (x[4] || 0) >> 1; });
  sn.c.forEach((x, i) => { V.chests[i].opened = !!x[0]; V.chests[i].lid = !!x[1]; });
  for (const e of sn.ev || []) if (e.i > net.lastEv) { net.lastEv = e.i; handleEvent(e); }
  V.got = true;
}

// ---------------------------------------------------------------- events from the simulation
function nameOf(idx) { const s = state(); const d = s?.dogs[idx]; if (!d) return '?'; return d.id === ME ? 'คุณ' : d.name; }
function fmt(t) { return t.replace(/@(\d+)/g, (_, i) => nameOf(+i)); }
function myPos() { const s = state(); if (!s) return null; if (amGhost()) return s.ghost; return myDog(); }
const s0 = () => state();
// a seal shows for me only once I have found it myself (or it is open)
function sealKnown(x) { if (x.open) return true; if (amGhost()) return !!x.fg; const me = myDog(); return me ? !!(x.fd & (1 << me.idx)) : !!x.fd; }
function handleEvent(e) {
  const me = myPos(), mi = myDog()?.idx;
  const near = (x, z) => (x == null || !me ? 1 : Math.max(0, 1 - Math.hypot(me.x - x, me.z - z) / 20));
  switch (e.k) {
    case 'ring': ring(e.x, e.z, e.c, e.s, e.d, e.y); break;
    case 'burst': burst(e.x, e.z, e.c, e.n, e.y, e.sp); break;
    case 'sfx': { const v = near(e.x, e.z); if (v > 0.05 && SFX[e.n]) { if (['big', 'gong'].includes(e.n)) SFX[e.n](); else SFX[e.n](Math.max(0.1, v * 0.4)); } break; }
    case 'feed': if (e.to == null || e.to === mi || (e.to === 'dogs' && !amGhost())) feed(fmt(e.t)); break;
    case 'banner': banner(e.t, e.d); break;
    case 'ping': if (!amGhost()) { addPing(e.x, e.z, e.t); const who = nameOf(e.d); if (e.t === 'mark') feed(`${who} ปักหมุด`); SFX.click(); } break;
    case 'hurt': {
      const d = state().dogs[e.d]; if (d) floatText(d.x, 1.9, d.z, '-1 พลัง', '#ff5a6a', e.d === mi);
      if (e.d === mi) {
        SFX.hurt(); SFX.yelp(); R.shake = 0.45; $('hitfx').style.opacity = 1; setTimeout(() => { $('hitfx').style.opacity = 0; }, 160);
        $('me').classList.remove('shake'); void $('me').offsetWidth; $('me').classList.add('shake');
        try { navigator.vibrate?.([80, 40, 80]); } catch (err) {}
        feed(e.hp > 0 ? `โดนผีตี! พลังเหลือ ${e.hp}` : 'พลังหมด!');
      } else if (d) SFX.yelp && near(d.x, d.z) > 0.4 && SFX.bite(0.12);
      break;
    }
    case 'heal': { const d = state().dogs[e.d]; if (d) { floatText(d.x, 1.9, d.z, '+1 พลัง', '#8dffb0', e.d === mi); burst(d.x, d.z, 0x8dffb0, 26, 0.6, 2.2); const v = R.dogs[e.d]; v.auraT = 1.2; } if (e.d === mi) SFX.heal(); break; }
    case 'float': if (e.to == null || e.to === mi || (e.to === -1 && amGhost())) floatText(e.x, e.y, e.z, e.t, e.c); break;
    case 'slow': if (e.d === mi) feed('ผีกรีดร้อง! ความเร็วลดลง 3 วิ'); break;
    case 'sealOpen': R.seals[e.s].setOpen(); SFX.boom(0.45); break;
    case 'found': if (!amGhost() && e.d === myDog()?.idx) { banner(`พบจุดอาคม ${s0().seals.filter(sealKnown).length}/3`, 1.6); SFX.chime(0.15); } break;
    case 'loot': if (e.d === mi) showLoot(e); break;
    case 'end': showResult(); break;
  }
}

// ---------------------------------------------------------------- HUD helpers
function feed(text) {
  const el = document.createElement('div'); el.textContent = text;
  const f = $('feed'); f.appendChild(el); while (f.children.length > 5) f.firstChild.remove();
  setTimeout(() => el.remove(), 4200);
}
let bannerT = 0;
function banner(text, dur = 2.2) { const b = $('banner'); b.textContent = text; b.classList.add('on'); bannerT = dur; }
function showLoot(e) {
  const t = $('lootT'); t.innerHTML = '';
  t.append('พบ ', Object.assign(document.createElement('b'), { textContent: ITEMS[e.item] }), ` (${ITEM_DESC[e.item]})`, document.createElement('br'), `ในกระเป๋ามี ${ITEMS[e.have]}`);
  $('loot').style.display = 'block'; $('loot').dataset.c = e.c;
}
function answerLoot(swap) {
  $('loot').style.display = 'none';
  input.loot = { n: input.loot.n + 1, c: +$('loot').dataset.c, swap };
}
function configureButtons() {
  const g = amGhost();
  const GT = GHOSTS[state().ghost.type ?? 0];
  $('skillName').textContent = g ? GT.s1 : ROLES[myDog()?.role ?? 0].skill;
  $('barkName').textContent = g ? GT.s2 : 'เห่า'; $('barkSub').textContent = g ? 'สกิล 2' : 'ผีชะงัก';
  for (const id of ['bDodge', 'bItem']) $(id).style.display = g ? 'none' : 'flex';
  $('vig').style.display = g ? 'none' : 'block';
  const me = myDog();
  $('meName').textContent = g ? GT.name : `${ROLES[me.role].nick} · ${ROLES[me.role].name}`;
  $('meRole').textContent = g ? 'ฝ่ายผี' : ROLES[me.role].breed;
  $('gbar').style.display = g ? 'block' : 'none';
  $('feed').innerHTML = '';
  buildChatMenu();
}
function buildChatMenu() {
  const m = $('chatMenu'); m.innerHTML = ''; m.style.display = 'none';
  (amGhost() ? GHOST_CHATS : CHATS).forEach((msg, i) => {
    const b = document.createElement('button'); b.textContent = msg;
    b.addEventListener('pointerdown', (e) => { e.stopPropagation(); m.style.display = 'none'; input.chat = { n: input.chat.n + 1, m: i }; });
    m.appendChild(b);
  });
}
const cdStyle = (id, v, max) => {
  const el = $(id), f = max ? Math.max(0, Math.min(1, v / max)) : 0;
  let n = el.querySelector('.cdn'); if (!n) { n = document.createElement('b'); n.className = 'cdn'; el.appendChild(n); }
  el.classList.toggle('cooling', f > 0);
  if (f > 0) { el.querySelector('.cd').style.setProperty('--p', (f * 100).toFixed(1) + '%'); const t = v >= 1 ? String(Math.ceil(v)) : v.toFixed(1); if (n.textContent !== t) n.textContent = t; }
};
let hudT = 0;
function updateHud(dt) {
  const s = state(), g = amGhost(), me = myDog();
  const atkLbl = g ? 'โจมตี' : s.phase === 'fight' ? 'กัด!' : 'ไล่ผี';
  const ab = $('bAtk'); if (ab.dataset.l !== atkLbl) { ab.dataset.l = atkLbl; ab.querySelector('span').textContent = atkLbl; ab.classList.toggle('empower', atkLbl === 'กัด!'); ab.classList.toggle('ward', atkLbl === 'ไล่ผี'); }
  if (g) {
    cdStyle('bAtk', s.ghost.cd.atk, CFG.G_ATK_CD); cdStyle('bSkill', s.ghost.cd.dash, GHOSTS[s.ghost.type].c1); cdStyle('bBark', s.ghost.cd.scream, GHOSTS[s.ghost.type].c2);
    $('ctx').style.display = 'none'; $('down').style.display = 'none';
  } else {
    cdStyle('bAtk', me.cd.atk, CFG.ATK_CD); cdStyle('bBark', me.cd.bark, CFG.BARK_CD); cdStyle('bDodge', me.cd.dodge, CFG.DODGE_CD); cdStyle('bSkill', me.cd.skill, ROLES[me.role].cd);
    const t = ctxTargetFor(me, s.dogs, s.seals, s.chests), ctx = $('ctx');
    if (t) {
      ctx.style.display = 'block'; let label = '', prog = 0;
      if (t.kind === 'seal') { label = `ฟื้นพลังอาคม ${Math.round(t.obj.progress * 100)}%${t.obj.n > 1 ? ` · ช่วยกัน ×${t.obj.n}` : ''}`; prog = t.obj.progress; }
      if (t.kind === 'revive') { label = `ช่วย ${t.obj.id === ME ? 'คุณ' : t.obj.name}`; prog = t.obj.revProg; }
      if (t.kind === 'chest') { label = 'เปิดกล่อง'; prog = me.chestProg; }
      $('ctxT').textContent = label + (input.hold ? '' : ' (กดค้าง)'); ctx.querySelector('.pg').style.width = (prog * 100) + '%';
    } else ctx.style.display = 'none';
    // working sounds: a chant at magic points, ticks for chests, reviving and self-revive
    const working = (t && input.hold && me.chan) || (me.state === 'down' && input.selfRev);
    if (working) { R.chanT = (R.chanT || 0) - (dt || 0.016); if (R.chanT <= 0) { if (t?.kind === 'seal' && me.state === 'alive') { SFX.chant(t.obj.progress); R.chanT = 0.5; } else { SFX.tick(t?.kind === 'chest' ? me.chestProg : t?.kind === 'revive' ? t.obj.revProg : me.revProg || 0); R.chanT = 0.28; } } } else R.chanT = 0;
    const dn = $('down');
    if (me.state === 'down') {
      dn.style.display = 'block'; dn.querySelector('b').textContent = 'คุณล้ม!';
      const canSelf = ROLES[me.role].id === 'nurse' && !me.selfRevUsed, pr = Math.max(0, Math.min(1, me.revProg || 0));
      const selfing = canSelf && pr > 0;
      $('downT').textContent = pr > 0 && !selfing ? `เพื่อนกำลังช่วย ${Math.round(pr * 100)}% · เหลือเวลา ${Math.ceil(me.downT)} วิ` : `รอเพื่อนมากดค้างช่วย 5 วิ · เหลือเวลา ${Math.ceil(me.downT)} วิ`;
      $('downPg').style.display = pr > 0 && !selfing ? 'block' : 'none'; $('downPg').firstChild.style.width = (pr * 100) + '%';
      $('bSelfRev').style.display = canSelf ? 'inline-block' : 'none';
      if (canSelf) { $('bSelfRev').querySelector('.pg').style.width = (pr * 100) + '%'; $('selfRevT').textContent = input.selfRev && pr > 0 ? `กำลังฟื้นตัวเอง… อีก ${Math.max(0, CFG.SELF_REV * (1 - pr)).toFixed(1)} วิ` : pr > 0 ? `ฟื้นแล้ว ${Math.round(pr * 100)}% · กดค้างต่อ` : `ฟื้นตัวเอง · กดค้าง ${CFG.SELF_REV} วิ`; }
    }
    else if (me.state === 'out') { dn.style.display = 'block'; dn.querySelector('b').textContent = 'คุณออกจากรอบ'; $('downT').textContent = 'กำลังรับชมเพื่อน'; $('bSelfRev').style.display = 'none'; }
    else dn.style.display = 'none';
  }
  hudT -= dt; if (hudT > 0) return; hudT = 0.15;
  const m = Math.max(0, Math.ceil(s.time)); $('timer').textContent = TUT.on ? 'ห้องฝึก' : `${(m / 60) | 0}:${String(m % 60).padStart(2, '0')}`;
  $('team').style.display = TUT.on ? 'none' : 'block';
  $('timer').classList.toggle('warn', s.time <= 60);
  const n = s.seals.filter((x) => x.open).length;
  const known = s.seals.filter(sealKnown).length;
  $('seals').textContent = s.phase === 'fight' ? (g ? 'อาคมกลับคืน! เอาตัวรอดจนหมดเวลา' : 'สู้กลับ! ปราบผีให้ได้') : `ฟื้นพลังอาคม ${n}/3 · ${g ? 'รู้ตำแหน่ง' : 'ค้นพบ'} ${known}/3`;
  $('gbar').style.display = s.phase === 'fight' || g ? 'block' : 'none';
  $('gbar').firstChild.style.width = (s.ghost.hp / s.ghost.maxHp * 100) + '%';
  if (g) $('meHp').innerHTML = `<span class="small">พลัง ${Math.ceil(s.ghost.hp)} / ${s.ghost.maxHp}${s.ghost.invisT > 0 ? ' · หายตัว' : ''}${s.ghost.phaseT > 0 ? ' · ทะลุกำแพง' : ''}${s.ghost.traps?.length ? ` · กับดัก ${s.ghost.traps.length}/2` : ''}${s.phase === 'fight' ? '' : ' · หมายังทำร้ายไม่ได้'}</span>`;
  else $('meHp').innerHTML = '<span class="lbl">พลังชีวิต</span>' + Array.from({ length: me.maxHp }, (_, i) => `<i class="${i < me.hp ? '' : 'off'}"></i>`).join('');
  const it = g ? null : me.item; $('itemName').textContent = it ? ITEMS[it] : 'ว่าง'; $('bItem').style.opacity = it ? 1 : 0.5;
  $('team').innerHTML = '';
  for (const d of s.dogs) {
    if (d.id === ME) continue;
    const st = d.state === 'alive' ? `${'●'.repeat(d.hp)}${'○'.repeat(Math.max(0, d.maxHp - d.hp))}` : d.state === 'down' ? `ล้ม ${Math.ceil(d.downT)}s` : 'ออก';
    const row = document.createElement('div'); row.className = d.state === 'down' ? 'dn' : d.state === 'out' ? 'out' : '';
    row.textContent = `${d.name}${d.ctl === 'bot' && SES.mode !== 'solo' ? ' (Bot)' : ''} ${st}`; $('team').append(row);
  }
  drawMini();
}
const miniC = $('miniC'), mg = miniC.getContext('2d');
function drawMini() {
  const s = state(), W = miniC.width, H = miniC.height, sx = W / (BOUNDS.x1 - BOUNDS.x0), sz = H / (BOUNDS.z1 - BOUNDS.z0);
  const X = (x) => (x - BOUNDS.x0) * sx, Z = (z) => (z - BOUNDS.z0) * sz;
  mg.clearRect(0, 0, W, H); mg.fillStyle = '#3c4a37'; mg.fillRect(0, 0, W, H);
  mg.fillStyle = '#7a6658'; for (const [cx, cz, hw, hd] of BOXES) mg.fillRect(X(cx - hw), Z(cz - hd), hw * 2 * sx, hd * 2 * sz);
  mg.fillStyle = '#2a3a2a'; for (const [x, z, r] of CIRCLES) { mg.beginPath(); mg.arc(X(x), Z(z), Math.max(2, r * sx), 0, 7); mg.fill(); }
  mg.font = 'bold 13px Kanit, sans-serif'; mg.textAlign = 'center'; mg.textBaseline = 'middle';
  for (const x of s.seals) { if (!sealKnown(x)) continue; mg.fillStyle = x.open ? '#e0b45a' : '#9a5cff'; mg.beginPath(); mg.arc(X(x.x), Z(x.z), 9, 0, 7); mg.fill(); mg.fillStyle = '#140b22'; mg.fillText(String(x.i + 1), X(x.x), Z(x.z) + 1); }
  const g = amGhost(), me = myDog();
  for (const d of s.dogs) {
    if (d.id === ME || d.state === 'out') continue;
    const show = g ? d.chan?.kind === 'seal' || s.revealT > 0 || d.seenT > 0 : ROLES[me.role].id === 'detective';
    if (show) { mg.fillStyle = g ? '#ff9aa4' : d.state === 'down' ? '#ff9aa4' : '#9fe6ff'; mg.beginPath(); mg.arc(X(d.x), Z(d.z), 4, 0, 7); mg.fill(); }
  }
  if (!g && s.revealT > 0 && !s.ghost.dead) { mg.fillStyle = '#ff5a6a'; mg.beginPath(); mg.arc(X(s.ghost.x), Z(s.ghost.z), 6, 0, 7); mg.fill(); }
  for (const pg of pings) { mg.strokeStyle = '#' + pg.col.toString(16).padStart(6, '0'); mg.lineWidth = 3; mg.beginPath(); mg.arc(X(pg.x), Z(pg.z), 7 + (performance.now() / 120 % 6), 0, 7); mg.stroke(); }
  const p = g ? s.ghost : me;
  mg.save(); mg.translate(X(p.x), Z(p.z)); mg.rotate(-p.h + Math.PI);
  mg.fillStyle = g ? '#c9a0ff' : '#ffd27a'; mg.beginPath(); mg.moveTo(0, -8); mg.lineTo(6, 6); mg.lineTo(0, 3); mg.lineTo(-6, 6); mg.closePath(); mg.fill(); mg.restore();
}

// ---------------------------------------------------------------- input binding
const cam = { yaw: 0, pitch: 0.42, dist: 5.4 };
(function bindInput() {
  const joy = $('joy'), base = $('joyBase'), knob = $('joyKnob'); let jid = null, jcx = 0, jcy = 0;
  joy.addEventListener('pointerdown', (e) => {
    jid = e.pointerId; joy.setPointerCapture(jid); jcx = e.clientX; jcy = e.clientY;
    base.style.display = 'block'; base.style.left = jcx + 'px'; base.style.top = (jcy - joy.getBoundingClientRect().top) + 'px'; $('joyHint').style.display = 'none';
  });
  joy.addEventListener('pointermove', (e) => {
    if (e.pointerId !== jid) return;
    let dx = e.clientX - jcx, dy = e.clientY - jcy; const l = Math.hypot(dx, dy), Rr = 56;
    if (l > Rr) { dx = dx / l * Rr; dy = dy / l * Rr; }
    knob.style.transform = `translate(${dx}px,${dy}px)`; input.jx = dx / Rr; input.jy = dy / Rr;
  });
  const jend = (e) => { if (e.pointerId !== jid) return; jid = null; input.jx = input.jy = 0; knob.style.transform = ''; base.style.display = 'none'; $('joyHint').style.display = 'block'; };
  joy.addEventListener('pointerup', jend); joy.addEventListener('pointercancel', jend);
  const look = $('look'); let lid = null, lx = 0, ly = 0;
  look.addEventListener('pointerdown', (e) => { lid = e.pointerId; look.setPointerCapture(lid); lx = e.clientX; ly = e.clientY; });
  look.addEventListener('pointermove', (e) => {
    if (e.pointerId !== lid) return;
    cam.yaw -= (e.clientX - lx) * 0.0065; cam.pitch = Math.max(0.12, Math.min(0.95, cam.pitch + (e.clientY - ly) * 0.004)); lx = e.clientX; ly = e.clientY;
  });
  const lend = (e) => { if (e.pointerId === lid) lid = null; };
  look.addEventListener('pointerup', lend); look.addEventListener('pointercancel', lend);
  const tap = (id, k) => $(id).addEventListener('pointerdown', (e) => {
    e.preventDefault(); e.stopPropagation(); if (!state() || paused || state().phase === 'prep' || state().ended) return;
    const b = $(id); b.classList.add('pressed'); setTimeout(() => b.classList.remove('pressed'), 120); press(k);
  });
  tap('bAtk', 'atk'); tap('bBark', 'bark'); tap('bDodge', 'dodge'); tap('bSkill', 'skill'); tap('bItem', 'item');
  $('bChat').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const m = $('chatMenu'); m.style.display = m.style.display === 'flex' ? 'none' : 'flex'; });
  const hold = (id, key) => {
    const el = $(id);
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); el.setPointerCapture(e.pointerId); input[key] = true; });
    for (const ev of ['pointerup', 'pointercancel']) el.addEventListener(ev, () => { input[key] = false; });
  };
  hold('ctx', 'hold'); hold('bSelfRev', 'selfRev');
  $('mini').addEventListener('pointerdown', (e) => {
    e.stopPropagation(); const mm = $('mini');
    if (!mm.classList.contains('big')) { mm.classList.add('big'); if (!amGhost() && state()) feed('แตะบนแผนที่เพื่อปักหมุดบอกเพื่อน'); return; }
    if (state() && !amGhost()) {
      const r = $('miniC').getBoundingClientRect(), fx = (e.clientX - r.left) / r.width, fz = (e.clientY - r.top) / r.height;
      if (fx >= 0 && fx <= 1 && fz >= 0 && fz <= 1) input.ping = { n: input.ping.n + 1, x: +(BOUNDS.x0 + fx * (BOUNDS.x1 - BOUNDS.x0)).toFixed(1), z: +(BOUNDS.z0 + fz * (BOUNDS.z1 - BOUNDS.z0)).toFixed(1) };
    }
    mm.classList.remove('big');
  });
  $('pauseB').addEventListener('pointerdown', (e) => { e.stopPropagation(); if (state() && !state().ended) { if (SES.mode === 'solo') paused = true; show('pauseMenu', true); $('bResume').textContent = SES.mode === 'solo' ? 'เล่นต่อ' : 'กลับเข้าเกม'; } });
  $('bResume').onclick = () => { $('pauseMenu').classList.remove('on'); paused = false; };
  $('bQuit').onclick = () => { $('pauseMenu').classList.remove('on'); paused = false; quitMatch(); };
  $('lootKeep').onclick = () => answerLoot(false);
  $('lootSwap').onclick = () => answerLoot(true);
  const keymap = { KeyJ: 'atk', KeyK: 'bark', KeyL: 'dodge', KeyU: 'skill', KeyI: 'item' };
  addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT') return;
    input.keys[e.code] = true; if (!state() || state().phase === 'prep') return;
    if (keymap[e.code] && !e.repeat) press(keymap[e.code]);
    if (e.code === 'KeyE') input.hold = true;
  });
  addEventListener('keyup', (e) => { input.keys[e.code] = false; if (e.code === 'KeyE') input.hold = false; });
})();
function moveDir() {
  let jx = input.jx, jy = input.jy;
  const k = input.keys; if (k.KeyW || k.KeyA || k.KeyS || k.KeyD) { jx = (k.KeyD ? 1 : 0) - (k.KeyA ? 1 : 0); jy = (k.KeyS ? 1 : 0) - (k.KeyW ? 1 : 0); }
  const mag = Math.min(1, Math.hypot(jx, jy)); if (mag < 0.12) return null;
  const fx = -Math.sin(cam.yaw), fz = -Math.cos(cam.yaw), rx = -fz, rz = fx;
  const x = rx * jx + fx * -jy, z = rz * jx + fz * -jy, l = Math.hypot(x, z) || 1;
  return { x: x / l, z: z / l, mag };
}
function inputRecord(withPos) {
  const m = moveDir();
  const r = { n: { ...input.n }, dd: input.dd, mag: m ? m.mag : 0, mx: m ? m.x : 0, mz: m ? m.z : 0, hold: input.hold, selfRev: input.selfRev, chat: { ...input.chat }, loot: { ...input.loot }, ping: { ...input.ping } };
  if (withPos && V?.pred) { const p = V.pred; r.px = +p.x.toFixed(2); r.pz = +p.z.toFixed(2); r.h = +p.h.toFixed(2); r.sp = +p.sp.toFixed(2); }
  return r;
}

// ---------------------------------------------------------------- client-side prediction (own entity)
function localPress(k) {
  if (SES.mode !== 'client' || !V?.pred) return;
  const p = V.pred, g = amGhost();
  if (!g && k === 'dodge') { const me = myDog(); if (me.state === 'alive' && me.cd.dodge <= 0 && !p.dodgeT) { const a = input.dd ?? p.h; p.dodgeT = 0.26; p.dx = Math.sin(a); p.dz = Math.cos(a); p.h = a; } }
  if (g && k === 'bark' && V.ghost.type === 1 && V.ghost.cd.scream <= 0) p.phaseT = 4;
  if (g && k === 'skill' && V.ghost.type === 0 && V.ghost.cd.dash <= 0 && V.ghost.stunT <= 0) { const m = moveDir(); const a = m ? Math.atan2(m.x, m.z) : p.h; p.dashT = 0.5; p.dx = Math.sin(a); p.dz = Math.cos(a); p.h = a; }
}
function predict(dt) {
  const p = V.pred, g = amGhost(), m = moveDir();
  let sp = 0;
  if (g) {
    const gh = V.ghost;
    if (p.dashT > 0) { p.dashT -= dt; p.x += p.dx * 15 * dt; p.z += p.dz * 15 * dt; sp = 15; }
    else if (gh.stunT > 0 || gh.dead) sp = 0;
    else if (m) { sp = CFG.RUN * GHOSTS[gh.type].spd * (m.mag > 0.8 ? 1 : 0.65) * (gh.windT > 0 ? CFG.G_WIND_MOVE : 1); p.x += m.x * sp * dt; p.z += m.z * sp * dt; p.h = angLerp(p.h, Math.atan2(m.x, m.z), 1 - Math.exp(-dt * 10)); }
    if (p.phaseT > 0) { p.phaseT -= dt; p.x = Math.max(BOUNDS.x0 + 1.2, Math.min(BOUNDS.x1 - 1.2, p.x)); p.z = Math.max(BOUNDS.z0 + 1.2, Math.min(BOUNDS.z1 - 1.2, p.z)); } else resolve(p, 0.7);
    gh.x = p.x; gh.z = p.z; gh.h = p.h; gh.sp = sp;
  } else {
    const me = myDog();
    if (p.dodgeT > 0) { p.dodgeT -= dt; p.x += p.dx * 14 * dt; p.z += p.dz * 14 * dt; sp = 6; }
    else if (me.state === 'alive' && m && !(input.hold && me.chan)) {
      sp = speedOf(me) * (m.mag > 0.8 ? 1 : 0.65 * Math.min(1, m.mag / 0.8));
      p.x += m.x * sp * dt; p.z += m.z * sp * dt; p.h = angLerp(p.h, Math.atan2(m.x, m.z), 1 - Math.exp(-dt * 12));
    }
    resolve(p, 0.42);
    me.x = p.x; me.z = p.z; me.h = p.h; me.sp = sp;
  }
  p.sp = sp;
}

// ---------------------------------------------------------------- per-frame
let paused = false;
function step(dt) {
  const s = state(); if (!s || !R) return;
  // 1) simulation / networking
  if (SES.mode === 'solo' || SES.mode === 'host') {
    if (net.wait && SES.mode === 'host') {
      const ready = net.wait.ids.filter((id) => SES.players[id]?.ready === net.wait.round).length, key = `${ready}/${net.wait.ids.length}`;
      if (key !== net.wait.last) { net.wait.last = key; SES.room.setMeta({ wait: { r: ready, n: net.wait.ids.length } }); }
      if (ready >= net.wait.ids.length || performance.now() > net.wait.until) { net.wait = null; SES.room.setMeta({ wait: null }); SFX.chime(0.2); }
    }
    if ((!paused || SES.mode === 'host') && !(SES.mode === 'host' && net.wait)) {
      SIM.setInput(ME, inputRecord(false));
      SIM.step(dt);
      if (TUT.on) tutTick(dt);
      for (const e of SIM.ev) if (e.i > net.lastEv) { net.lastEv = e.i; handleEvent(e); }
    }
    if (SES.mode === 'host') {
      net.snapAt -= dt;
      if (net.snapAt <= 0) { net.snapAt = 0.1; SES.room.sendSnap(SIM.snapshot()).catch(() => {}); }
    }
  } else if (V.got) {
    predict(dt);
    net.lastIn -= dt;
    if (net.lastIn <= 0) { net.lastIn = 1 / 12; SES.room.sendInput(ME, inputRecord(true)).catch(() => {}); }
  }
  // 2) visuals
  for (const u of world.updaters) u(performance.now() / 1000, dt);
  if (bannerT > 0) { bannerT -= dt; if (bannerT <= 0) $('banner').classList.remove('on'); }
  $('prep').style.display = 'none'; const wt = SES.mode === 'host' ? (net.wait && { r: +net.wait.last.split('/')[0] || 0, n: net.wait.ids.length }) : SES.mode === 'client' ? SES.meta?.wait : null;
  $('storyCd').textContent = s.phase === 'prep' ? (wt ? `รอเพื่อนโหลดเกม ${wt.r}/${wt.n}…` : `เริ่มใน ${Math.ceil(s.prepT)}`) : '';
  $('story').style.display = s.phase === 'prep' ? 'block' : 'none';
  if (R.prevPhase !== s.phase) {
    if (R.prevPhase === 'prep' && s.phase !== 'fight') { SFX.sting(0.35); SFX.boom(0.4); }
    if (s.phase === 'fight') {
      for (const x of R.seals) x.setOpen();
      s.dogs.forEach((d, i) => { if (d.state !== 'out') { R.dogs[i].model.setTint(R.dogs[i].model.root.userData.characterAsset ? 0.22 : 0.07); burst(d.x, d.z, 0xffd27a, 30, 0.8, 3); } });
      if (!amGhost()) feed('อาคมเข้าสู่ตัวหมาวัด! ปุ่ม "ไล่ผี" กลายเป็น "กัด!" แล้ว');
      SFX.boom(0.6); SFX.gong();
    }
    R.prevPhase = s.phase;
  }
  const gSide = amGhost();
  s.seals.forEach((x, i) => { const v = R.seals[i]; v.setFound(sealKnown(x)); v.progress = x.progress; v.occupant = x.occ != null; if (x.open && !v.open) { v.open = true; v.setOpen(); } v.setProgress(x.progress); v.update(performance.now() / 1000, dt); });
  s.chests.forEach((c, i) => { const v = R.chests[i]; if (c.lid) v.lid.rotation.x = -1.9; v.glow.visible = !c.opened; });
  const smooth = SES.mode === 'client' ? 1 - Math.exp(-dt * 12) : 1;
  s.dogs.forEach((d, i) => {
    const v = R.dogs[i], mine = d.id === ME;
    if (v.rx == null || mine || smooth === 1) { v.rx = d.x; v.rz = d.z; v.rh = d.h; }
    else { v.rx += (d.x - v.rx) * smooth; v.rz += (d.z - v.rz) * smooth; v.rh = angLerp(v.rh, d.h, smooth); }
    v.model.root.position.set(v.rx, 0, v.rz); v.model.root.rotation.y = v.rh;
    if (d.ac !== v.lastAc) { v.lastAc = d.ac; if (d.an) { v.model.play(d.an, d.ad); if (d.an === 'attack') slash(v.rx + Math.sin(v.rh) * 0.4, v.rz + Math.cos(v.rh) * 0.4, v.rh, mine ? 0xffffff : 0xc9e8ff); } }
    // floating hp bar, shield bubble, heal aura
    const key = `${d.hp}/${d.maxHp}/${d.state}`;
    if (v.hpKey !== key) { v.hpKey = key; const fr = d.state === 'alive' ? d.hp / d.maxHp : d.state === 'down' ? 0 : 0; v.hpb.userData.draw(fr, d.hp <= 1 ? '#ff5a6a' : mine ? '#ffd27a' : '#7fe08a', d.maxHp); }
    // what the ghost player can see of a dog: name/HP tags only up close (they draw through walls),
    // and a dog hidden in the grass vanishes unless the ghost is right on top of it or it has been revealed
    const gd = amGhost() ? Math.hypot(d.x - s.ghost.x, d.z - s.ghost.z) : 0;
    const exposed = d.seenT > 0 || s.revealT > 0;
    const hideFromMe = amGhost() && (d.hidden ? !exposed && gd > 2.5 : false);
    const tagsForGhost = !amGhost() || (!d.hidden && gd < 7) || exposed;
    v.hpb.visible = d.state === 'alive' && !hideFromMe && tagsForGhost; if (v.label) v.label.visible = !hideFromMe && tagsForGhost;
    v.bubble.visible = d.state === 'alive' && (d.shieldT > 0 || d.charmT > 0);
    if (v.bubble.visible) { v.bubble.material.color.set(d.shieldT > 0 ? 0x9fe6ff : 0xffd27a); v.bubble.material.opacity = 0.18 + Math.sin(performance.now() / 150) * 0.06; }
    v.auraT = Math.max(0, v.auraT - dt); v.aura.material.opacity = Math.min(0.45, v.auraT * 0.5); v.aura.rotation.y += dt * 3;
    const mode = d.state === 'down' ? 'down' : d.state === 'out' ? 'dead' : d.chan?.kind === 'seal' ? 'channel' : 'move';
    v.model.update(dt, { speed: d.sp, mode });
    v.model.root.visible = d.state !== 'out' && !hideFromMe;
    v.ringM.material.color.set(d.state === 'down' ? 0xff5a6a : mine ? 0xffd27a : 0x9fe6ff);
    v.ringM.material.opacity = d.state === 'down' ? 0.5 + Math.sin(performance.now() / 125) * 0.4 : mine ? 0.85 : 0.35;
    if (v.label) v.label.position.y = d.state === 'down' ? 0.9 : 1.45;
    // held item: badge for the dog team (the ghost never sees what dogs carry); a big pop when it is used
    if (v.itemKey !== d.item) {
      if (v.itemKey && !d.item && d.state !== 'out') { v.itemPop.material.map = itemTexture(v.itemKey); v.itemPop.material.needsUpdate = true; v.popT = 1; }
      v.itemKey = d.item; if (d.item) { v.itemB.material.map = itemTexture(d.item); v.itemB.material.needsUpdate = true; }
    }
    v.itemB.visible = !!d.item && d.state !== 'out' && !amGhost();
    if (v.itemB.visible) v.itemB.position.y = (d.state === 'down' ? 1.2 : mine ? 1.6 : 1.85) + Math.sin(performance.now() / 300 + i) * 0.04;
    v.popT = Math.max(0, v.popT - dt * 1.1); v.itemPop.visible = v.popT > 0 && d.state !== 'out';
    if (v.itemPop.visible) { const k = 1 - v.popT; const sc = 0.5 + k * 1.1; v.itemPop.scale.set(sc, sc, 1); v.itemPop.position.y = 1.7 + k * 0.9; v.itemPop.material.opacity = Math.min(1, v.popT * 2.2); }
  });
  const g = s.ghost, gv = R.ghost, gMine = g.id === ME;
  if (gv.rx == null || gMine || smooth === 1) { gv.rx = g.x; gv.rz = g.z; gv.rh = g.h; }
  else { gv.rx += (g.x - gv.rx) * smooth; gv.rz += (g.z - gv.rz) * smooth; gv.rh = angLerp(gv.rh, g.h, smooth); }
  gv.model.root.position.set(gv.rx, 0, gv.rz); gv.model.root.rotation.y = gv.rh;
  if (g.ac !== gv.lastAc) { gv.lastAc = g.ac; if (g.an === 'flash') gv.model.flash(); else if (g.an) { gv.model.play(g.an, g.ad); if (g.an === 'hit') gv.model.flash(); } }
  gv.model.update(dt, { speed: g.sp, stunned: g.stunT > 0, dashing: g.dashT > 0, shield: s.phase !== 'fight', dead: g.dead });
  gv.marker.visible = s.revealT > 0 && !g.dead && !gMine;
  // attack telegraph (red fan on the ground while the ghost winds up)
  const wk = g.windT > 0 && !g.dead ? g.windKind || 'atk' : '';
  gv.tele.visible = wk === 'atk'; gv.teleLine.visible = wk === 'line'; gv.teleSlam.visible = wk === 'slam';
  gv.teleG.position.set(gv.rx, 0, gv.rz); gv.teleG.rotation.y = gv.rh;
  for (const m of [gv.teleLine, gv.teleSlam]) if (m.visible) m.material.opacity = 0.3 + Math.sin(performance.now() / 60) * 0.15;
  // invisibility: dogs cannot see a vanished ghost unless revealed or very close
  const meP = myPos(), closeG = meP && !gMine ? dist(meP, g) < 3 : true;
  const fadeT = g.invisT > 0 ? (gMine ? 0.35 : s.revealT > 0 || closeG ? 0.25 : 0) : 1;
  gv.fade += (fadeT - gv.fade) * Math.min(1, dt * 6); gv.model.setFade(gv.fade); gv.model.root.visible = gv.fade > 0.02 || g.dead;
  if (g.invisT > 0 && !gMine && fadeT === 0) { gv.tele.visible = gv.teleLine.visible = gv.teleSlam.visible = false; }
  (g.traps || []).forEach((t, i) => { const m = gv.traps[i]; const show = gMine || (meP && dist(meP, t) < 3); m.visible = show; m.position.x = t.x; m.position.z = t.z; m.rotation.z += dt; m.material.opacity = gMine ? 0.75 : 0.35; });
  for (let i = (g.traps || []).length; i < 2; i++) gv.traps[i].visible = false;
  if (gv.tele.visible) { gv.tele.material.opacity = 0.35 + Math.sin(performance.now() / 60) * 0.15; }
  gv.stars.visible = g.stunT > 0 && !g.dead; gv.stars.rotation.y += dt * 5;
  gv.hpb.visible = s.phase === 'fight' && !g.dead && gv.fade > 0.5;
  const gk = Math.round(g.hp); if (gv.hpKey !== gk) { gv.hpKey = gk; gv.hpb.userData.draw(g.hp / g.maxHp, '#c9a0ff'); }
  // footprints: running dogs leave glowing paw prints that only the ghost can see (3 s)
  if (amGhost()) s.dogs.forEach((d, i) => {
    const v = R.dogs[i]; v.printT = (v.printT || 0) - dt;
    if (d.state === 'alive' && d.sp > 4.2 && v.printT <= 0) {
      v.printT = 0.28; v.pside = !v.pside;
      const off = (v.pside ? 0.12 : -0.12), m = new THREE.Mesh(new THREE.CircleGeometry(0.13, 10), new THREE.MeshBasicMaterial({ color: 0xc9a0ff, transparent: true, opacity: 0.8, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.set(v.rx + Math.cos(v.rh) * off, 0.05, v.rz - Math.sin(v.rh) * off); scene.add(m);
      fx.push({ m, t: 0, dur: 3, upd: (k) => { m.material.opacity = 0.8 * (1 - k); } });
    }
  });
  // final minute
  if (s.phase !== 'prep' && !s.ended && s.time <= 60 && !R.finalMin) { R.finalMin = true; banner('นาทีสุดท้าย!', 2.5); SFX.gong(); MUS.final = true; }
  updateFx(dt);
  updateCamera(dt);
  // danger cue for dogs
  const me = myDog();
  MUS.danger = 0;
  if (me && !amGhost()) {
    const gd = g.dead ? 99 : dist(me, g), danger = me.state === 'alive' && s.phase !== 'prep' ? Math.max(0, 1 - gd / 16) : 0;
    MUS.danger = danger;
    if (danger > 0.6 && !R.scared) { R.scared = true; SFX.sting(0.28); } else if (danger < 0.2) R.scared = false;  // jump-scare sting when the ghost closes in
    const low = me.state === 'alive' && me.hp === 1;
    $('vig').style.opacity = Math.max(danger * 0.75, low ? 0.35 + Math.sin(performance.now() / 200) * 0.15 : 0).toFixed(2);
    $('lowhp').style.display = low && s.phase !== 'prep' ? 'block' : 'none';
    $('hideTag').style.display = me.hidden ? 'block' : 'none';
    $('heart').style.opacity = danger > 0.1 ? Math.min(1, danger * 1.6).toFixed(2) : 0;
    R.beatT -= dt;
    if (danger > 0.05 && R.beatT <= 0) {
      SFX.beat(0.5 + danger * 0.6); R.beatT = 1.05 - danger * 0.65;
      const h = $('heart'); h.classList.add('b'); setTimeout(() => h.classList.remove('b'), 150);
      if (danger > 0.6) { try { navigator.vibrate?.(30); } catch (err) {} }
    }
  }
  updateHud(dt);
}
const camTarget = new THREE.Vector3(), camPos = new THREE.Vector3();
function updateCamera(dt) {
  const s = state(), g = amGhost();
  let f = g ? s.ghost : myDog(), fv = g ? R.ghost : R.dogs[f.idx];
  if (!g && f.state === 'out') {
    let i = R.spectate; if (i < 0 || s.dogs[i].state === 'out') i = s.dogs.findIndex((d) => d.state !== 'out');
    R.spectate = i; if (i >= 0) { f = s.dogs[i]; fv = R.dogs[i]; }
  }
  const fx = fv.rx ?? f.x, fz = fv.rz ?? f.z, ty = g ? 1.9 : 1.0, D = g ? 6.6 : cam.dist;
  camTarget.set(fx, ty, fz);
  const off = (dd) => ({ x: fx + Math.sin(cam.yaw) * Math.cos(cam.pitch) * dd, z: fz + Math.cos(cam.yaw) * Math.cos(cam.pitch) * dd });
  let d = D; for (; d > 1.6; d -= 0.4) { if (los({ x: fx, z: fz }, off(d))) break; }
  const o = off(d);
  camPos.set(o.x, ty + Math.sin(cam.pitch) * d + 0.6, o.z);
  camera.position.lerp(camPos, 1 - Math.exp(-dt * 10));
  camera.lookAt(camTarget);
  if (R.shake > 0) { R.shake = Math.max(0, R.shake - dt); const a = R.shake * 0.35; camera.position.x += rnd(-a, a); camera.position.y += rnd(-a, a); }
}
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
if (DEMO) { const b = document.createElement('div'); b.textContent = 'โหมดพรีเซน · เกมสั้น'; b.style.cssText = 'position:fixed;right:10px;top:8px;z-index:70;font:600 12px Kanit,sans-serif;color:#160F27;background:#E0B45A;border-radius:99px;padding:3px 10px;pointer-events:none;opacity:.85'; document.body.appendChild(b); }
  let dt = Math.min(0.05, (now - last) / 1000); last = now; window.__frames = (window.__frames || 0) + 1;
  musicTick();
  if (!R || !scene) return;
  if (AUTO) { for (let i = 0; i < 3; i++) step(dt); } else step(dt);
  if (composer) composer.render(); else renderer.render(scene, camera);
}

// ---------------------------------------------------------------- match lifecycle
function enterHud() {
  configureButtons();
  const p = myPos(); cam.yaw = Math.atan2(p.x - 0, p.z - (-4)); cam.pitch = 0.42;
  camera.position.set(p.x, 4, p.z + 6);
  input.n = { atk: 0, bark: 0, dodge: 0, skill: 0, item: 0 }; input.hold = false; input.selfRev = false;
  $('loot').style.display = 'none'; $('resWait').style.display = 'none';
  show('hud');
}
function startSolo() {
  SES.mode = 'solo'; initRenderer();
  const seat = { id: ME, name: 'คุณ', side: SES.side, role: SES.role, gtype: SES.gtype || 0, ctl: AUTO ? 'bot' : 'local' };
  SIM = createSim({ seats: [seat], diff: SES.diff, auto: AUTO, map: SES.map, quick: DEMO }); V = null; net.lastEv = 0;

  buildMatch(SIM.setup());
  enterHud();
  feed(`แผนที่: ${MAPS[SIM.setup().map].name} (${MAPS[SIM.setup().map].style})`);
  if (!AUTO) feed(SES.side === 'ghost' ? 'คุณคือผี: ขวางไม่ให้หมาฟื้นพลังอาคม แล้วเอาตัวรอดจนหมดเวลา' : `ไอเทมเริ่มต้นของคุณ: ${ITEMS[myDog().item]}`);
}
function startHostMatch() {
  SES.mode = 'host'; initRenderer();
  const order = Object.values(SES.players).sort((a, b) => (a.pickT || a.t || 0) - (b.pickT || b.t || 0));
  const usedR = new Set(), seats = []; let ghostOn = false;
  for (const p of order) {
    let side = p.side, role = p.role;
    if (side === 'ghost' && ghostOn) side = 'dog';
    if (side === 'dog' && (role == null || usedR.has(role))) role = ROLES.map((_, i) => i).find((i) => !usedR.has(i));
    if (side === 'ghost') ghostOn = true; else usedR.add(role);
    seats.push({ id: p.id, name: p.name, side, role, gtype: p.gtype || 0, ctl: p.id === ME ? 'local' : 'remote' });
  }
  SIM = createSim({ seats, diff: SES.diff, map: SES.meta?.map || 'random', quick: DEMO }); V = null; net.lastEv = 0; net.snapAt = 0;
  for (const d of SIM.dogs) d.lastIn = 0; SIM.ghost.lastIn = 0;
  const setup = SIM.setup(), round = Date.now();
  // nobody's clock runs until every player has loaded the map (or 15 s pass)
  const others = Object.keys(SES.players).filter((id) => id !== ME);
  net.wait = others.length ? { round, ids: others, until: performance.now() + 15000, last: '' } : null;
  SES.room.setSetup(setup).then(() => SES.room.setMeta({ state: 'play', round, wait: net.wait ? { r: 0, n: others.length } : null })); SES.room.setLobby(null);
  buildMatch(setup);
  // remote inputs
  SES.offs.push(SES.room.onInputs((all) => { if (SIM) for (const id in all) if (id !== ME) SIM.setInput(id, all[id]); }));
  enterHud();
  feed(`ห้อง ${SES.code} · ${MAPS[setup.map].name} · ที่นั่งว่างใช้ Bot`);
}
function startClientMatch(setup) {
  SES.mode = 'client'; initRenderer();
  SIM = null; buildMatch(setup); V = makeView(setup); net.lastEv = 0; net.lastIn = 0;
  if (SES.meta?.round) SES.room.setMe(ME, { ready: SES.meta.round }).catch(() => {});
  const mine = setup.dogs.find((d) => d.id === ME);
  V.pred = { x: 0, z: 0, h: 0, sp: 0, dodgeT: 0, dashT: 0, dx: 0, dz: 0 };
  // first snapshot sets the predicted start position
  const offSnap = SES.room.onSnap((sn) => {
    if (!sn || !V) return;
    const first = !V.got; applySnap(sn);
    if (first) { const e = mine ? V.dogs.find((d) => d.id === ME) : V.ghost; V.pred.x = e.x; V.pred.z = e.z; V.pred.h = e.h; enterHud(); }
  });
  SES.offs.push(offSnap);
  input.n = { atk: 0, bark: 0, dodge: 0, skill: 0, item: 0 };
  $('feed').innerHTML = ''; feed('กำลังรอข้อมูลจากหัวห้อง…');
}
function showResult() {
  const s = state(); const r = s.result; if (!r) return;
  const g = amGhost(), win = g ? !r.dogsWin : r.dogsWin;
  $('resT').textContent = r.dogsWin ? (win ? 'หมาชนะ! ปราบผีสำเร็จ' : 'หมาปราบผีสำเร็จ') : (win ? 'ผีชนะ!' : 'ผีชนะ');
  $('resS').textContent = (win ? 'คุณชนะ · ' : 'คุณแพ้ · ') + (r.dogsWin ? `ใช้เวลา ${(r.used / 60) | 0}:${String(Math.round(r.used % 60)).padStart(2, '0')} นาที` : r.why);
  const box = $('stats'); box.innerHTML = '';
  const add = (k, v) => { const d = document.createElement('div'); d.className = 'panel'; d.append(Object.assign(document.createElement('b'), { textContent: v }), k); box.append(d); };
  if (g) { add('ตีโดนหมา', r.ghost.hits); add('ทำให้หมาล้ม', r.ghost.downs); add('พลังที่เหลือ', Math.round(r.ghostHp)); add('จุดอาคมที่ถูกฟื้น', `${r.seals} / 3`); }
  else {
    const me = r.dogs[myDog().idx];
    add('จุดอาคมที่ช่วยฟื้น', `${me.seal.toFixed(1)} จุด`); add('ช่วยเพื่อน', me.revives); add('ดาเมจใส่ผี', Math.round(me.dmg)); add('เวลาล่อผี', `${Math.round(me.lure)} วิ`);
  }
  window.__result = { ...r, mode: SES.mode };
  const canAgain = SES.mode !== 'client';
  $('bAgain').style.display = canAgain ? 'inline-flex' : 'none'; $('resWait').style.display = canAgain ? 'none' : 'block';
  $('bAgain').textContent = SES.mode === 'host' ? 'กลับห้อง (เล่นอีกรอบ)' : 'เล่นอีกรอบ';
  show('result', true);
}
function quitMatch() {
  if (TUT.on) { endTut(); show('menu'); return; }
  if (SES.mode === 'solo') { SIM = null; teardown(); show('menu'); return; }
  leaveRoom();
}

// ---------------------------------------------------------------- menus / lobby
function show(id, overlay = false) {
  for (const s of document.querySelectorAll('.screen')) if (!(overlay && s.id === 'hud')) s.classList.toggle('on', s.id === id);
  if (overlay) $(id).classList.add('on');
}
// ---------------------------------------------------------------- character picker: live 3D preview + details + name tabs with portraits
const PK = { r: null, scene: null, cam: null, holder: null, model: null, idx: 5, t: 0, thumbs: null, canvas: null, raf: 0, actT: 0, ghost: false };
function pkInit() {
  if (PK.r) return;
  PK.canvas = document.createElement('canvas');
  PK.r = new THREE.WebGLRenderer({ canvas: PK.canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  PK.r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); PK.r.toneMapping = THREE.ACESFilmicToneMapping; PK.r.toneMappingExposure = 1.3;
  PK.scene = new THREE.Scene();
  PK.hemi = new THREE.HemisphereLight(0xd8ccff, 0x3a2a4a, 1.6); PK.scene.add(PK.hemi);
  const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(3, 5, 4); PK.scene.add(key);
  const rim = PK.rim = new THREE.DirectionalLight(0xb48cff, 2.5); rim.position.set(-4, 3, -4); PK.scene.add(rim);
  const floor = new THREE.Mesh(new THREE.CircleGeometry(1.6, 40), new THREE.MeshBasicMaterial({ color: 0xe0b45a, transparent: true, opacity: 0.18 })); floor.rotation.x = -Math.PI / 2; PK.scene.add(floor);
  const ring = new THREE.Mesh(new THREE.RingGeometry(1.5, 1.6, 48), new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.6, side: THREE.DoubleSide })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.01; PK.scene.add(ring);
  PK.cam = new THREE.PerspectiveCamera(32, 1, 0.1, 50);
  PK.holder = new THREE.Group(); PK.scene.add(PK.holder);
}
function pkSetModel(idx) {
  pkInit();
  if (PK.model) { PK.holder.remove(PK.model.root); if (PK.model.dispose) PK.model.dispose(); else PK.model.root.traverse((o) => { o.geometry?.dispose(); }); }
  PK.idx = idx; PK.ghost = idx >= 6;
  PK.model = PK.ghost ? makeGhostFor(idx - 6) : makeDogForRole(idx);
  // painted 3D characters keep their true colours: neutral light instead of the purple stage light
  const real = !!PK.model.root.userData.characterAsset;
  PK.hemi.color.set(real ? 0xf4f0ff : 0xd8ccff); PK.rim.color.set(real ? 0xece6ff : 0xb48cff); PK.rim.intensity = real ? 1.1 : 2.5;
  PK.holder.add(PK.model.root); PK.holder.rotation.y = -0.5; PK.actT = 0;
  PK.model.play(PK.ghost ? 'scream' : 'skill', PK.ghost ? 0.9 : 0.6);
  if (PK.ghost && PK.model.root.userData.characterAsset) { PK.cam.position.set(0, 1.35, 4.3); PK.cam.lookAt(0, 1.05, 0); }
  else if (PK.ghost) { const tall = idx === 9; PK.cam.position.set(0, tall ? 2.8 : 2.1, tall ? 8.4 : 6.4); PK.cam.lookAt(0, tall ? 2.3 : 1.7, 0); } else { PK.cam.position.set(0, 0.95, 2.5); PK.cam.lookAt(0, 0.38, 0); }
}
function pkThumbs() {
  if (PK.thumbs) return PK.thumbs;
  pkInit(); PK.thumbs = [];
  PK.r.setSize(160, 110, false); PK.cam.aspect = 160 / 110; PK.cam.updateProjectionMatrix();
  for (let i = 0; i < 10; i++) {
    pkSetModel(i); PK.holder.rotation.y = -0.7;
    for (let k = 0; k < 40; k++) PK.model.update(1 / 60, i >= 6 ? { speed: 0, shield: false } : { speed: 0, mode: 'move' });
    if (i >= 6) { const hy = i === 9 ? 3.5 : 2.3; PK.cam.position.set(0, hy + 0.2, i === 9 ? 3.6 : 3.2); PK.cam.lookAt(0, hy, 0); } else { PK.cam.position.set(0.3, 0.85, 1.6); PK.cam.lookAt(0, 0.62, 0); }
    PK.r.render(PK.scene, PK.cam); PK.thumbs.push(PK.canvas.toDataURL('image/png'));
  }
  return PK.thumbs;
}
// full-body pictures for the manual (2:1, whole character in frame), rendered once
function pkFullThumbs() {
  if (PK.full) return PK.full;
  pkInit(); PK.full = [];
  PK.r.setSize(320, 160, false); PK.cam.aspect = 2; PK.cam.updateProjectionMatrix();
  for (let i = 0; i < 10; i++) {
    pkSetModel(i); PK.holder.rotation.y = -0.6;
    for (let k = 0; k < 40; k++) PK.model.update(1 / 60, i >= 6 ? { speed: 0, shield: false } : { speed: 0, mode: 'move' });
    const box = new THREE.Box3().setFromObject(PK.model.root); const h = Math.max(0.5, box.max.y - Math.max(0, box.min.y));
    const cy = h * 0.5, dist = h * 1.55 + 0.6;
    PK.cam.position.set(dist * 0.25, cy + h * 0.12, dist); PK.cam.lookAt(0, cy, 0);
    PK.r.render(PK.scene, PK.cam); PK.full.push(PK.canvas.toDataURL('image/png'));
  }
  PK.r.setSize(160, 110, false);
  return PK.full;
}
function pkLoop() {
  cancelAnimationFrame(PK.raf);
  let lastT = performance.now();
  const tick = (now) => {
    const box = PK.canvas.parentElement; if (!box || !box.isConnected || box.offsetParent === null) return;
    PK.raf = requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now; PK.t += dt; PK.actT += dt;
    const w = box.clientWidth, h = box.clientHeight;
    if (PK.canvas.width !== Math.round(w * PK.r.getPixelRatio())) { PK.r.setSize(w, h, false); PK.cam.aspect = w / h; PK.cam.updateProjectionMatrix(); }
    PK.holder.rotation.y += dt * 0.5;
    // demo cycle: idle, trot, run, bark
    const ph = PK.t % 8, sp = PK.ghost ? 0 : ph < 2.5 ? 0 : ph < 4.5 ? 2 : ph < 7 ? 5.5 : 0;
    if (!PK.ghost && Math.abs(ph - 7.2) < dt) PK.model.play('bark', 0.38);
    if (PK.ghost && Math.abs(ph - 5) < dt) PK.model.play('windup', 0.5);
    if (PK.ghost && Math.abs(ph - 5.5) < dt) PK.model.play('strike', 0.3);
    PK.model.update(dt, PK.ghost ? { speed: 0, shield: false } : { speed: sp, mode: 'move' });
    PK.r.render(PK.scene, PK.cam);
  };
  PK.raf = requestAnimationFrame(tick);
}
const pct = (v) => `${Math.round(v * 100)}%`;
function pkDetails(el, idx) {
  el.innerHTML = '';
  const h = (t, c, txt) => { const e = document.createElement(t); if (c) e.className = c; if (txt != null) e.textContent = txt; el.append(e); return e; };
  const bars = (rows) => { const b = h('div', 'bars'); for (const [k, v, lbl] of rows) { b.append(Object.assign(document.createElement('span'), { textContent: k })); const i = document.createElement('i'); const f = document.createElement('b'); f.style.width = pct(Math.min(1, v)); i.append(f); b.append(i, Object.assign(document.createElement('span'), { textContent: lbl })); } };
  const sk = (title, txt) => { const d = h('div', 'sk'); d.append(Object.assign(document.createElement('b'), { textContent: title + ' ' }), txt); };
  if (idx >= 6) {
    const G = GHOSTS[idx - 6];
    h('h3', '', G.name); h('div', 'br', 'ฝ่ายผี · ผู้เล่น 1 คน');
    bars([['พลัง', G.hp / 170, String(G.hp)], ['ความเร็ว', G.spd / 1.15, `${Math.round(G.spd * 100)}%`], ['ท่าตี', 0.45 / G.wind, `ชูมือ ${G.wind} วิ`]]);
    sk('โจมตี:', 'ชูมือแล้วตีทุกตัวด้านหน้า (หมาเห็นพัดแดงเตือน)');
    sk(`${G.s1} (${G.c1} วิ):`, G.s1d);
    sk(`${G.s2} (${G.c2} วิ):`, G.s2d);
    sk('จุดอ่อน:', G.weak);
    h('div', 'tip', `${G.tip} · ชนะเมื่อหมดเวลา หรือไม่เหลือหมาที่เล่นต่อได้`);
    return;
  }
  const r = ROLES[idx];
  h('h3', '', `${r.nick} · ${r.name}`); h('div', 'br', r.breed);
  bars([['พลังชีวิต', r.hp / 4, `${r.hp} ขีด`], ['ความเร็ว', (r.id === 'runner' ? 1.15 : 1) / 1.15, r.id === 'runner' ? '115%' : '100%'], ['ฟื้นพลังอาคม', (r.id === 'mystic' ? 1.25 : 1) / 1.25, r.id === 'mystic' ? '125%' : '100%']]);
  sk('ติดตัว:', r.passive);
  sk(`สกิล "${r.skill}" (${r.cd} วิ):`, r.active);
  sk('ทุกตัวทำได้:', 'ไล่ผี/กัด · เห่า · หลบ · ฟื้นพลังอาคม · ช่วยเพื่อน · ใช้ไอเทม');
  h('div', 'tip', ROLE_TIPS[r.id]);
}
// mount a picker in a container. opts: { selected, taken:Set, ghostTaken, onPick(idx) }
function renderPicker(id, opts) {
  const root = $(id); root.innerHTML = '';
  const pv = document.createElement('div'); pv.className = 'pv';
  const pd = document.createElement('div'); pd.className = 'pd';
  const tabs = document.createElement('div'); tabs.className = 'tabs';
  root.append(pv, pd, tabs);
  pkInit(); const thumbs = pkThumbs();
  pv.append(PK.canvas); const tag = document.createElement('span'); tag.className = 'tagl'; pv.append(tag);
  const sel = opts.selected;
  if (PK.idx !== sel || !PK.model || (ANIMATED.includes(ROLES[sel]?.id) && !PK.model.root.userData.characterAsset && dogAssetStatus()[ROLES[sel].id])) pkSetModel(sel);
  tag.textContent = sel >= 6 ? 'ฝ่ายผี' : 'ฝ่ายหมา';
  pkDetails(pd, sel);
  for (let i = 0; i < 10; i++) {
    if (i === 0 || i === 6) { const g = document.createElement('div'); g.className = 'grp ' + (i ? 'ghost' : 'dog'); g.textContent = i ? 'ฝ่ายผี' : 'ฝ่ายหมา'; tabs.append(g); }
    const b = document.createElement('button'); const taken = i >= 6 ? opts.ghostTaken : opts.taken?.has(i);
    b.className = (i >= 6 ? 'ghost ' : 'dog ') + (i === sel ? 'sel ' : '') + (taken ? 'taken' : '');
    const img = document.createElement('img'); img.src = charImg(i, thumbs); img.alt = '';
    b.append(img, Object.assign(document.createElement('span'), { textContent: i >= 6 ? GHOSTS[i - 6].name : ROLES[i].nick }));
    if (taken) b.append(Object.assign(document.createElement('small'), { textContent: 'มีคนเลือกแล้ว' }));
    b.onclick = () => { if (taken) { pkSetModel(i); pkDetails(pd, i); return; } SFX.click(); opts.onPick(i); };
    tabs.append(b);
  }

  pkLoop();
}
function buildCards() {
  const sel = SES.side === 'ghost' ? 6 + (SES.gtype || 0) : SES.role;
  renderPicker('pickSolo', { selected: sel, onPick: (i) => { if (i >= 6) { SES.side = 'ghost'; SES.gtype = i - 6; } else { SES.side = 'dog'; SES.role = i; } buildCards(); } });
}
const segs = (sel, cb) => { for (const b of document.querySelectorAll(sel + ' button')) b.onclick = () => { for (const x of document.querySelectorAll(sel + ' button')) x.classList.toggle('sel', x === b); cb(b.dataset); }; };
segs('#qSeg', (d) => { quality = d.q; try { localStorage.setItem('m4k-q', quality); } catch (e) {} if (renderer) { renderer.dispose(); renderer = null; composer = null; } });
for (const b of document.querySelectorAll('#qSeg button')) b.classList.toggle('sel', b.dataset.q === quality);
segs('#dSeg', (d) => { SES.diff = +d.d; });
segs('#mapSeg', (d) => { SES.map = d.m; });
segs('#lMap', (d) => { if (SES.room && SES.meta?.host === ME) SES.room.setMeta({ map: d.m }); });
segs('#lDiff', (d) => { SES.diff = +d.d; if (SES.room && SES.meta?.host === ME) SES.room.setMeta({ diff: SES.diff }); });
const fullscreen = () => { try { document.documentElement.requestFullscreen?.().catch(() => {}); } catch (e) {} };
$('bPlay').onclick = () => { audioInit(); SFX.click(); fullscreen(); buildCards(); show('select'); };
$('bHow').onclick = () => { manual('story'); for (const x of document.querySelectorAll('#manTabs button')) x.classList.toggle('sel', x.dataset.t === 'story'); show('howto'); };
$('bHowBack').onclick = () => show('menu');
$('bSelBack').onclick = () => show('menu');
$('bStart').onclick = () => { audioInit(); startSolo(); };
$('bAgain').onclick = () => {
  if (SES.mode === 'host') { backToLobby(true); return; }
  startSolo();
};
$('bMenu').onclick = () => { if (SES.mode === 'solo') { SIM = null; teardown(); show('menu'); } else leaveRoom(); };

// online
try { $('nameIn').value = localStorage.getItem('m4k-name') || ''; } catch (e) {}
const getName = () => { const n = ($('nameIn').value || '').trim().slice(0, 12) || 'ผู้เล่น'; try { localStorage.setItem('m4k-name', n); } catch (e) {} return n; };
$('bOnline').onclick = () => { audioInit(); fullscreen(); $('onErr').textContent = ''; show('online'); checkRejoin(); };
// a match this player dropped out of (closed the app, lost signal) can be rejoined
async function checkRejoin() {
  const b = $('bRejoin'); b.style.display = 'none';
  let last = null; try { last = JSON.parse(localStorage.getItem('m4k-last') || 'null'); } catch (e) {}
  if (!last || Date.now() - last.t > 3 * 3600e3 || SES.code) return;
  try {
    const r = await withTimeout(openRoom(last.code), 8000), meta = await withTimeout(r.getMeta(), 8000);
    if (!meta || meta.state !== 'play' || meta.host === ME) return;
    const setup = await withTimeout(r.getSetup(), 8000);
    if (!(setup?.dogs?.some((d) => d.id === ME) || setup?.ghost?.id === ME)) return;
    b.textContent = `กลับเข้าเกมที่ค้าง (ห้อง ${last.code})`; b.style.display = 'inline-flex';
    b.onclick = async () => {
      $('onErr').textContent = 'กำลังกลับเข้าเกม…';
      try { await withTimeout(joinRoom(last.code, { id: ME, name: getName(), t: Date.now() }), 12000); lastRound = 0; await enterRoom(last.code); $('onErr').textContent = ''; }
      catch (e) { $('onErr').textContent = 'กลับเข้าเกมไม่สำเร็จ: ' + (e.message || e); b.style.display = 'none'; }
    };
  } catch (e) {}
}
$('bOnBack').onclick = () => show('menu');
$('bQuick').onclick = async () => {
  $('onErr').textContent = 'กำลังหาห้องที่เปิดรออยู่…';
  try {
    const code = await withTimeout(findOpenRoom(), 12000);
    if (code) { $('codeIn').value = code; $('bJoin').onclick(); }
    else { $('onErr').textContent = 'ยังไม่มีห้องว่าง กำลังสร้างห้องใหม่ให้…'; $('bCreate').onclick(); }
  } catch (e) { $('onErr').textContent = 'สุ่มห้องไม่สำเร็จ: ' + (e.message || e); }
};
$('bCreate').onclick = async () => {
  $('onErr').textContent = 'กำลังสร้างห้อง…';
  try {
    const me = { id: ME, name: getName(), side: 'dog', role: 0, t: Date.now() };
    const code = await withTimeout(createRoom(me), 12000);
    await enterRoom(code);
  } catch (e) { $('onErr').textContent = 'สร้างห้องไม่สำเร็จ: ' + (e.message || e); }
};
$('bJoin').onclick = async () => {
  const code = ($('codeIn').value || '').trim().toUpperCase();
  if (code.length !== 4) { $('onErr').textContent = 'ใส่รหัสห้อง 4 ตัว'; return; }
  $('onErr').textContent = 'กำลังเข้าห้อง…';
  try {
    const st = await withTimeout(openRoom(code), 12000);
    const pl = await withTimeout(new Promise((res) => { const off = st.onPlayers((v) => { off?.(); res(v); }); }), 12000);
    const taken = new Set(Object.values(pl).filter((p) => p.side === 'dog').map((p) => p.role));
    const role = [0, 1, 2, 3, 4, 5].find((r) => !taken.has(r)) ?? 0;
    await withTimeout(joinRoom(code, { id: ME, name: getName(), side: 'dog', role, t: Date.now() }), 12000);
    await enterRoom(code);
  } catch (e) { $('onErr').textContent = 'เข้าห้องไม่สำเร็จ: ' + (e.message || e); }
};
function withTimeout(p, ms) { return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('เชื่อมต่อไม่ได้ ลองเช็กอินเทอร์เน็ต')), ms))]); }
async function enterRoom(code) {
  SES.code = code; SES.room = await openRoom(code); SES.players = {}; SES.meta = null;
  for (const off of SES.offs) off?.(); SES.offs = [];
  $('roomCode').textContent = code; $('lobErr').textContent = '';
  SES.offs.push(SES.room.onPlayers((v) => { SES.players = v || {}; if (SES.players[ME]) SES.lastMe = SES.players[ME];
    else if (SES.lastMe && (V || SIM) && SES.meta?.host !== ME && SES.code === code) SES.room.putMe(ME, SES.lastMe).catch(() => {}); // dropped by a network blip mid-match: put ourselves back
    renderLobby(); if (SES.meta?.host === ME && SES.meta.state === 'lobby') SES.room.setLobby({ n: Object.keys(SES.players).length, t: Date.now() }); }));
  SES.offs.push(SES.room.onMeta((m) => onMeta(m)));
  try { localStorage.setItem('m4k-last', JSON.stringify({ code, t: Date.now() })); } catch (e) {}
  let wasOff = false;
  SES.offs.push(SES.room.onConn((on) => {
    if (!on) { wasOff = true; if (SES.mode === 'client' || SES.mode === 'host') feed('อินเทอร์เน็ตหลุด กำลังเชื่อมต่อใหม่…'); return; }
    if (wasOff && SES.code === code && SES.players[ME] === undefined && SES.lastMe) { SES.room.putMe(ME, SES.lastMe).catch(() => {}); feed('เชื่อมต่อกลับมาแล้ว'); }
    else if (wasOff) feed('เชื่อมต่อกลับมาแล้ว');
    wasOff = false;
  }));
  show('lobby');
}
let lastRound = 0;
function onMeta(m) {
  const prev = SES.meta; SES.meta = m;
  if (!m) { // room closed by host (or the host lost connection)
    if (SES.code) { const playing = !!(V || SIM); cleanupRoomState(); forgetRoom(); show('online'); $('onErr').textContent = playing ? 'หัวห้องหลุดการเชื่อมต่อ เกมรอบนี้จบแล้ว' : 'หัวห้องปิดห้องแล้ว'; }
    return;
  }
  if (m.diff != null) SES.diff = m.diff;
  const isHost = m.host === ME;
  if (m.state === 'play' && !isHost && m.round !== lastRound) {
    lastRound = m.round;
    const offS = SES.room.onSetup((setup) => { if (setup && (!V || V.setupRound !== m.round)) { offS?.(); startClientMatch(setup); if (V) V.setupRound = m.round; } });
  }
  if (m.state === 'lobby' && prev && prev.state !== 'lobby') { SES.room.setMe(ME, { ready: false }).catch(() => {}); teardownMatchOnly(); show('lobby'); renderLobby(); } // new round: everyone presses ready again
  renderLobby();
}
function renderLobby() {
  if (!SES.meta) return;
  const isHost = SES.meta.host === ME, pl = Object.values(SES.players).sort((a, b) => a.t - b.t);
  const box = $('plist'); box.innerHTML = '';
  for (let i = 0; i < 5; i++) {
    const p = pl[i], d = document.createElement('div'); d.className = 'panel';
    if (p) {
      d.append(Object.assign(document.createElement('b'), { textContent: (p.id === ME ? '★ ' : '') + p.name }));
      d.append(Object.assign(document.createElement('span'), { className: 'small', textContent: (p.side === 'ghost' ? GHOSTS[p.gtype || 0].name : `${ROLES[p.role].nick} (${ROLES[p.role].name})`) }));
      const host = p.id === SES.meta.host, ok = host || p.ready;
      d.append(Object.assign(document.createElement('span'), { className: 'small ' + (ok ? 'rdy' : 'nrdy'), textContent: host ? '👑 หัวห้อง' : ok ? '✔ พร้อมแล้ว' : '… ยังไม่พร้อม' }));;
    } else d.append(Object.assign(document.createElement('span'), { className: 'small', textContent: 'ว่าง · Bot เล่นแทน' }));
    box.append(d);
  }
  const me = SES.players[ME];
  const takenDog = new Set(pl.filter((p) => p.id !== ME && p.side === 'dog').map((p) => p.role));
  if (me && SES.meta?.state === 'lobby') {
    const before = (o) => (o.pickT || o.t || 0) < (me.pickT || me.t || 0) || ((o.pickT || o.t || 0) === (me.pickT || me.t || 0) && o.id < ME);
    const clash = pl.some((o) => o.id !== ME && o.side === me.side && (me.side === 'ghost' || o.role === me.role) && before(o));
    if (clash) {
      const free = ROLES.map((_, i) => i).find((i) => !takenDog.has(i));
      if (free !== undefined && !SES.fixing) {
        SES.fixing = true;
        SES.room.setMe(ME, { side: 'dog', role: free, pickT: Date.now(), ready: false }).finally(() => { SES.fixing = false; });
        $('lobErr').textContent = me.side === 'ghost' ? 'มีเพื่อนเลือกผีไปก่อนแล้ว เลยเปลี่ยนคุณเป็นหมาให้ เลือกตัวใหม่ได้' : 'เพื่อนเลือกหมาตัวนี้ไปก่อนแล้ว เลยเปลี่ยนเป็นตัวที่ว่างให้';
      }
    }
  }
  const ghostTaken = pl.some((p) => p.id !== ME && p.side === 'ghost');
  const mySel = me ? (me.side === 'ghost' ? 6 + (me.gtype || 0) : me.role) : 0;
  const key = JSON.stringify([mySel, [...takenDog], ghostTaken]);
  if (SES.pickKey !== key || !$('pickLobby').firstChild) {
    SES.pickKey = key;
    renderPicker('pickLobby', { selected: mySel, taken: takenDog, ghostTaken, onPick: (i) => SES.room.setMe(ME, i >= 6 ? { side: 'ghost', gtype: i - 6, pickT: Date.now(), ready: false } : { side: 'dog', role: i, pickT: Date.now(), ready: false }) });
  }
  // ready check: the host can start once every other player has pressed ready
  const others = pl.filter((p) => p.id !== SES.meta.host), nReady = others.filter((p) => p.ready).length, allReady = nReady === others.length;
  $('bLobStart').style.display = isHost ? 'inline-flex' : 'none';
  $('bLobStart').disabled = !allReady;
  $('bLobStart').textContent = allReady ? 'เริ่มเกม' : `รอเพื่อนพร้อม ${nReady}/${others.length}`;
  $('bReady').style.display = isHost ? 'none' : 'inline-flex';
  $('bReady').classList.toggle('on', !!me?.ready);
  $('bReady').textContent = me?.ready ? '✔ พร้อมแล้ว (กดเพื่อยกเลิก)' : 'กดพร้อม';
  $('waitT').style.display = isHost ? 'none' : 'inline';
  $('waitT').textContent = me?.ready ? (allReady ? 'ทุกคนพร้อมแล้ว รอหัวห้องกดเริ่ม' : `รอเพื่อนพร้อม ${nReady}/${others.length}`) : 'เลือกตัวละครแล้วกด “พร้อม”';
  $('hostDiffWrap').style.visibility = isHost ? 'visible' : 'hidden';
  $('diffPart').style.display = pl.length >= 5 ? 'none' : ''; // a full room has no bots, so no bot difficulty to pick
  for (const b of document.querySelectorAll('#lDiff button')) b.classList.toggle('sel', +b.dataset.d === SES.diff);
  for (const b of document.querySelectorAll('#lMap button')) { b.classList.toggle('sel', b.dataset.m === (SES.meta.map || 'random')); b.disabled = !isHost; }
}
$('bReady').onclick = () => { const me = SES.players[ME]; if (me) SES.room.setMe(ME, { ready: !me.ready }); };
$('bLobStart').onclick = () => {
  const pl = Object.values(SES.players);
  if (pl.some((p) => p.id !== SES.meta.host && !p.ready)) { $('lobErr').textContent = 'ยังมีเพื่อนที่ยังไม่กดพร้อม'; return; }
  const dogs = pl.filter((p) => p.side === 'dog'); const roles = dogs.map((p) => p.role);
  if (new Set(roles).size !== roles.length) { $('lobErr').textContent = 'มีหมาบทบาทซ้ำกัน ให้เลือกใหม่ก่อน'; return; }
  if (pl.filter((p) => p.side === 'ghost').length > 1) { $('lobErr').textContent = 'ผีมีได้คนเดียว ให้อีกคนเปลี่ยนเป็นหมาก่อน'; return; }
  if (dogs.length > 4) { $('lobErr').textContent = 'หมามีได้ 4 ตัว เล่น 5 คนต้องมี 1 คนเป็นผี'; return; }
  audioInit(); startHostMatch();
};
$('bLeave').onclick = () => leaveRoom();
function teardownMatchOnly() {
  for (const off of SES.offs.splice(2)) off?.(); // keep players + meta listeners
  SIM = null; V = null; teardown();
}
function backToLobby() {
  SES.room.setMeta({ state: 'lobby' }); SES.room.setLobby({ n: Object.keys(SES.players).length, t: Date.now() });
  SES.room.sendSnap(null); SES.room.setSetup(null);
  teardownMatchOnly(); show('lobby'); renderLobby();
}
function cleanupRoomState() { for (const off of SES.offs) off?.(); SES.offs = []; SIM = null; V = null; teardown(); SES.code = null; SES.room = null; SES.meta = null; }
function forgetRoom() { try { localStorage.removeItem('m4k-last'); } catch (e) {} }
async function leaveRoom() {
  const r = SES.room, host = SES.meta?.host === ME;
  cleanupRoomState(); forgetRoom(); show('menu');
  try { if (r) { if (host) await r.close(); else await r.leave(ME); } } catch (e) {}
}

// ---------------------------------------------------------------- manual
const ROLE_TIPS = {
  soldier: 'เหมาะกับคนชอบยืนหน้า: เปิดเกราะแล้วล่อผีให้เพื่อนฟื้นพลังอาคม',
  nurse: 'อยู่หลังทีม คอยรักษาเพื่อนที่พลังเหลือน้อย และฟื้นตัวเองได้ 1 ครั้ง',
  fighter: 'ตัวทำดาเมจหลักช่วงสู้กลับ เก็บสกิลกรงเล็บไว้ใช้ตอนพลังอาคมกลับคืน',
  detective: 'ดูแผนที่ย่อ เห็นเพื่อนทุกตัว และเผยตำแหน่งผีให้ทีมก่อนผีบุก',
  runner: 'วิ่งเร็วที่สุด เหมาะกับการล่อผีให้วิ่งตามออกห่างจากจุดอาคม',
  mystic: 'ฟื้นพลังอาคมเร็วที่สุด ใช้ยันต์หยุดผีตอนเพื่อนกำลังถูกไล่',
};
const svgBox = (inner) => `<svg viewBox="0 0 320 160" role="img" aria-label="ภาพประกอบ" xmlns="http://www.w3.org/2000/svg"><rect width="320" height="160" rx="12" fill="#1c1233"/>${inner}</svg>`;
const ITEM_SVG = {
  yan: svgBox('<g transform="translate(160 80) rotate(-6)"><rect x="-38" y="-58" width="76" height="116" rx="4" fill="#f2e6c4" stroke="#c9a45a" stroke-width="3"/><rect x="-26" y="-44" width="52" height="52" fill="none" stroke="#a3262a" stroke-width="3"/><path d="M-26 -44 L26 8 M26 -44 L-26 8" stroke="#a3262a" stroke-width="2"/><circle cx="0" cy="-18" r="12" fill="none" stroke="#a3262a" stroke-width="2.5"/><path d="M-22 22 h44 M-22 34 h44 M-16 46 h32" stroke="#a3262a" stroke-width="3"/></g>'),
  water: svgBox('<ellipse cx="160" cy="118" rx="70" ry="14" fill="#0e0a1a"/><path d="M95 70 Q160 150 225 70 Z" fill="#c9a45a" stroke="#7a5a20" stroke-width="3"/><ellipse cx="160" cy="70" rx="65" ry="16" fill="#6fd3ff" stroke="#c9a45a" stroke-width="4"/><path d="M150 40 q10 -20 20 0 q-10 14 -20 0z" fill="#9fe6ff"/><circle cx="130" cy="66" r="4" fill="#fff" opacity=".8"/>'),
  bell: svgBox('<path d="M160 22 v10" stroke="#c9a45a" stroke-width="6"/><path d="M118 112 Q118 40 160 34 Q202 40 202 112 Z" fill="#d6a540" stroke="#7a5a20" stroke-width="4"/><rect x="108" y="108" width="104" height="12" rx="6" fill="#b8862e"/><circle cx="160" cy="128" r="9" fill="#7a5a20"/><path d="M226 60 q14 20 0 40 M240 50 q22 30 0 60 M94 60 q-14 20 0 40 M80 50 q-22 30 0 60" stroke="#ffe2a0" stroke-width="4" fill="none"/>'),
  charm: svgBox('<path d="M160 18 v18" stroke="#f2e6c4" stroke-width="3"/><circle cx="160" cy="86" r="52" fill="none" stroke="#ffd27a" stroke-width="3" opacity=".6"/><rect x="138" y="36" width="44" height="90" rx="22" fill="#d6a540" stroke="#7a5a20" stroke-width="4"/><path d="M146 56 h28 M146 72 h28 M146 88 h28 M146 104 h28" stroke="#7a5a20" stroke-width="3"/>'),
  chest: svgBox('<rect x="100" y="70" width="120" height="62" rx="6" fill="#6a3f22" stroke="#d6a540" stroke-width="4"/><path d="M100 70 Q160 20 220 70 Z" fill="#7a4a28" stroke="#d6a540" stroke-width="4"/><rect x="152" y="62" width="16" height="22" rx="3" fill="#d6a540"/><circle cx="160" cy="70" r="70" fill="#ffc46b" opacity=".12"/>'),
};
const HUD_SVG = `<svg viewBox="0 0 480 220" role="img" aria-label="ผังหน้าจอในเกม" xmlns="http://www.w3.org/2000/svg" font-family="Kanit, Tahoma, sans-serif" font-size="11">
<rect width="480" height="220" rx="14" fill="#2a3a2a"/><rect x="4" y="4" width="472" height="212" rx="11" fill="#33452f"/>
<rect x="12" y="10" width="92" height="30" rx="6" fill="#1c1233" stroke="#e0b45a"/><text x="20" y="22" fill="#e0b45a">พลังชีวิต</text><rect x="20" y="27" width="10" height="9" fill="#ff5a6a"/><rect x="33" y="27" width="10" height="9" fill="#ff5a6a"/><rect x="46" y="27" width="10" height="9" fill="#ff5a6a"/>
<rect x="12" y="46" width="70" height="34" rx="6" fill="#1c1233" stroke="#e0b45a" opacity=".9"/><text x="18" y="60" fill="#f3ece0">สถานะเพื่อน</text><text x="18" y="73" fill="#c9bedd">●●● ●●○</text>
<rect x="190" y="10" width="100" height="32" rx="6" fill="#1c1233" stroke="#e0b45a"/><text x="240" y="24" fill="#f3ece0" text-anchor="middle" font-size="13">9:42</text><text x="240" y="37" fill="#e0b45a" text-anchor="middle">จุดอาคม 1/3</text>
<rect x="300" y="10" width="34" height="26" rx="6" fill="#1c1233" stroke="#e0b45a"/><text x="317" y="27" fill="#f3ece0" text-anchor="middle">แชท</text>
<rect x="338" y="10" width="24" height="26" rx="6" fill="#1c1233" stroke="#e0b45a"/><text x="350" y="27" fill="#f3ece0" text-anchor="middle">II</text>
<rect x="368" y="10" width="100" height="60" rx="6" fill="#3c4a37" stroke="#e0b45a"/><text x="418" y="44" fill="#f3ece0" text-anchor="middle">แผนที่ย่อ</text>
<circle cx="62" cy="168" r="34" fill="none" stroke="#f3ece0" stroke-opacity=".5" stroke-dasharray="4 4"/><circle cx="62" cy="168" r="13" fill="#f3ece0" opacity=".45"/><text x="62" y="214" fill="#f3ece0" text-anchor="middle">จอยเดิน/วิ่ง</text>
<text x="300" y="110" fill="#f3ece0" opacity=".75" text-anchor="middle">ลากครึ่งจอขวา = หมุนกล้อง</text>
<rect x="196" y="178" width="88" height="26" rx="8" fill="#2b1a4a" stroke="#e0b45a"/><text x="240" y="195" fill="#f3ece0" text-anchor="middle">ปุ่มกลาง (กดค้าง)</text>
<circle cx="440" cy="186" r="26" fill="#1e3250" stroke="#9fe6ff" stroke-width="2"/><text x="440" y="190" fill="#f3ece0" text-anchor="middle" font-size="12">ไล่ผี/กัด</text>
<circle cx="392" cy="196" r="17" fill="#2b1a4a" stroke="#e0b45a"/><text x="392" y="200" fill="#f3ece0" text-anchor="middle">เห่า</text>
<circle cx="392" cy="154" r="17" fill="#2b1a4a" stroke="#e0b45a"/><text x="392" y="158" fill="#f3ece0" text-anchor="middle">หลบ</text>
<circle cx="440" cy="136" r="19" fill="#2b1a4a" stroke="#e0b45a"/><text x="440" y="140" fill="#f3ece0" text-anchor="middle">สกิล</text>
<circle cx="344" cy="190" r="18" fill="#2b1a4a" stroke="#e0b45a"/><text x="344" y="194" fill="#f3ece0" text-anchor="middle">ไอเทม</text>
</svg>`;
// picture of a character: the painted portrait for the 3D ones, else the rendered thumbnail
function charImg(i, thumbs) {
  if (i < 6 && ANIMATED.includes(ROLES[i]?.id)) return `assets/characters/dog_${ROLES[i].id}_portrait.jpg?v=${window.BUILD}`;
  if (i >= 6 && ANIMATED_GHOSTS[i - 6]) return `assets/characters/ghost_${ANIMATED_GHOSTS[i - 6]}_portrait.jpg?v=${window.BUILD}`;
  return thumbs[i];
}
function manual(tab) {
  const body = $('manBody'); body.innerHTML = '';
  const card = (title, lines, stats, img) => {
    const d = document.createElement('div'); d.className = 'panel';
    if (img) { if (typeof img === 'string' && !img.startsWith('<')) { const im = document.createElement('img'); im.className = 'mimg'; im.src = img; im.alt = title; im.loading = 'lazy'; d.append(im); } else { const w = document.createElement('div'); w.className = 'mimg svg'; w.innerHTML = img; d.append(w); } }
    d.append(Object.assign(document.createElement('b'), { textContent: title }));
    if (stats) { const st = document.createElement('div'); st.className = 'st'; for (const x of stats) st.append(Object.assign(document.createElement('span'), { textContent: x })); d.append(st); }
    for (const l of lines) d.append(Object.assign(document.createElement('div'), { textContent: l }));
    body.append(d);
  };
  if (tab === 'story') {
    card('ตำนานหมอผีสี่ขา', ['วัดร้างแห่งนี้มีจุดพลังอาคมคุ้มครองอยู่ 3 จุด คอยกันวิญญาณร้ายไม่ให้ทำอันตราย', 'วันหนึ่งพลังอาคมเสื่อมลง วิญญาณร้ายจึงออกอาละวาด เขี้ยวของหมาธรรมดาทำร้ายวิญญาณไม่ได้ ทำได้แค่ไล่ให้ถอย', 'เหล่าหมาวัดต้องร่วมมือกันฟื้นพลังอาคมทั้ง 3 จุด เมื่ออาคมกลับคืน พลังจะเข้าสู่ตัวหมาวัด ทำให้กัดและปราบวิญญาณร้ายได้'], null, 'tex/man/story.jpg');
    card('จุดพลังอาคม', ['แท่นหินที่มีสถูปเล็ก มัดด้วยสายสิญจน์ และเสาเทียนพร้อมธงยันต์ 4 ต้น', 'ตอนอาคมเสื่อมเป็นแสงสีม่วง พอฟื้นพลังครบ สายสิญจน์จะขาด และทุกอย่างเปลี่ยนเป็นสีทอง'], null, 'tex/man/seal.jpg');
    card('ที่มาของเรื่อง', ['ได้รับแรงบันดาลใจจากคติความเชื่อพื้นบ้านของไทยเกี่ยวกับผี วิญญาณ คาถาอาคม และเครื่องรางของขลัง ซึ่งปรากฏในวัฒนธรรมและวรรณคดีไทย โดยเฉพาะความเชื่อเรื่องการใช้ยันต์และคาถาป้องกันหรือขับไล่สิ่งชั่วร้าย']);
    card('หมายเหตุ', ['เนื้อเรื่องและกลไกการฟื้นพลังอาคมสร้างขึ้นเพื่อเกม ไม่ได้จำลองพิธีกรรมทางพระพุทธศาสนาหรือไสยศาสตร์ที่มีอยู่จริง']);
  } else if (tab === 'rules') {
    card('เป้าหมาย', ['หมา 4 ตัว ปะทะ ผี 1 ตน รอบละไม่เกิน 10 นาที', 'หมาชนะ: ฟื้นพลังอาคมครบ 3 จุด แล้วปราบผีให้พลังหมด', 'ผีชนะ: หมดเวลา หรือไม่เหลือหมาที่เล่นต่อได้'], null, 'tex/man/map.jpg');
    card('ช่วงที่ 1 · ฟื้นพลังอาคม', ['เดินไปที่จุดอาคม (ลำแสงม่วง) แล้วกดค้างจนครบ 100%', 'ช่วยกันกดหลายตัวที่จุดเดียวกัน = เร็วขึ้นตามจำนวน', 'อาคมยังเสื่อม: ปุ่ม "ไล่ผี" ทำได้แค่ดันผีถอยและขัดจังหวะการตี พลังผียังไม่ลด'], null, 'tex/man/ward.jpg');
    card('ช่วงที่ 2 · ปราบวิญญาณร้าย', ['ฟื้นพลังอาคมครบ 3 จุด อาคมเข้าสู่ตัวหมาวัด (ตัวเรืองทอง) ผีหยุดนิ่ง 1.5 วิ', 'ปุ่มเปลี่ยนจาก "ไล่ผี" เป็น "กัด!" ทุกตัวรุมกัดจนพลังผีหมด จะเห็นตัวเลขดาเมจเด้งเหนือหัวผี', 'แถบพลังผีอยู่บนกลางจอ และเหนือหัวผี'], null, 'tex/man/bite.jpg');
    card('พลังชีวิต · ล้ม · ชุบ', ['พลังชีวิตคือกล่องแดงซ้ายบน และแถบเหนือหัวหมา', 'โดนตี 1 ครั้ง = พลังลด 1 (ทหารมี 4 ขีด ตัวอื่น 3 ขีด)', 'พลังหมดครั้งแรก = ล้ม รอเพื่อนกดค้างช่วย 5 วิ ภายใน 30 วิ', 'ล้มครั้งที่สอง = ออกจากรอบ ดูเพื่อนเล่นต่อ'], null, 'tex/man/down.jpg');
    card('สัญญาณอันตราย', ['ขอบจอแดง + เสียงหัวใจ + หัวใจเต้นบนจอ = ผีอยู่ใกล้', 'วงสีแดงใต้ผี = ผีกำลังจะตี ให้กด "หลบ" หรือ "เห่า"', 'ขอบจอแดงกะพริบตลอด = พลังเหลือ 1'], null, 'tex/man/fan.jpg');
    card('แผนที่ 2 แบบ', ['วัดร้างต้องคำสาป (อยุธยา): วิหารอิฐ เจดีย์ สระบัว กำแพงพัง', 'วัดป่าเงาจันทร์ (ล้านนา): วิหารไม้ หอระฆัง ดงไผ่ รั้วไม้ หมอกหนา', 'จุดอาคมสุ่ม 3 จาก 6 ที่ในแต่ละรอบ ต้องออกสำรวจหาเอง']);
    card('ค้นหาจุดอาคม', ['ตอนเริ่มไม่มีใครรู้ว่าจุดอาคมอยู่ไหน ไม่มีลำแสงให้เห็นจากไกล', 'หมาตัวไหนเดินไปเจอ (ระยะ 9 ม.) ทั้งทีมจะเห็นบนแผนที่ย่อ', 'ผีต้องเจอเอง หรือได้ยินเสียงตอนหมากำลังฟื้นอาคม (ระยะ 30 ม.)']);
    card('ปักหมุด · รอยเท้า · นาทีสุดท้าย', ['แตะแผนที่ย่อให้ขยาย แล้วแตะจุดที่ต้องการ = ปักหมุดให้เพื่อนเห็น 5 วิ', 'แชท "มาช่วยหน่อย!" / "ผีอยู่ตรงนี้!" จะปักหมุดตรงตัวเราอัตโนมัติ', 'หมาที่วิ่งจะทิ้งรอยเท้าเรืองแสงให้ผีเห็น 3 วิ · เดินช้าไม่ทิ้งรอย', 'เหลือ 60 วิ: เสียงฆ้อง เพลงเร่ง และเวลาเป็นสีแดง']);
    card('ซ่อนตัวในหญ้าสูง', ['ทั่วแผนที่มีพงหญ้าสูงกว่าตัวหมา', 'เดินหรือยืนอยู่ในหญ้า = ผีมองไม่เห็น (ต้องเข้ามาใกล้มาก ๆ ถึงจะเจอ)', 'ถ้าวิ่ง โจมตี หรือกดฟื้นพลังอาคม จะถูกมองเห็นทันที · ใช้หลบตอนถูกไล่'], null, 'tex/man/hide.jpg');
  } else if (tab === 'ctrl') {
    card('หน้าจอในเกม', ['แตะแผนที่ย่อเพื่อขยาย · ปุ่มกลางจอขึ้นเฉพาะตอนอยู่ใกล้จุดอาคม กล่อง หรือเพื่อนที่ล้ม'], null, HUD_SVG);
    card('เดิน / วิ่ง', ['ลากนิ้วครึ่งจอซ้าย = จอยเดิน', 'ดันจอยเบา ๆ = เดิน · ดันสุด = วิ่ง']);
    card('กล้อง', ['ลากนิ้วครึ่งจอขวา = หมุนกล้องรอบตัว', 'แตะแผนที่ย่อมุมขวาบน = ขยาย']);
    card('ไล่ผี → กัด!', [`ปุ่มเดียวกัน คูลดาวน์ ${CFG.ATK_CD} วิ`, 'ช่วงอาคมเสื่อม = "ไล่ผี" ดันผีถอยและขัดจังหวะการตี', 'อาคมครบ 3 จุด = "กัด!" ลดพลังผีครั้งละ 5 (นักสู้ 7.5)']);
    card('เห่า', [`ผีในระยะ 6 ม. ชะงัก 0.5 วิ คูลดาวน์ ${CFG.BARK_CD} วิ`, 'ผีที่เพิ่งโดนหยุดจะต้านทานต่ออีก 5 วิ']);
    card('หลบ', [`พุ่งไปทางที่ดันจอย ไม่โดนตีชั่วขณะ คูลดาวน์ ${CFG.DODGE_CD} วิ`]);
    card('ปุ่มกลางจอ (กดค้าง)', ['ฟื้นพลังอาคม · เปิดกล่อง (3 วิ) · ช่วยเพื่อนที่ล้ม (5 วิ)', 'ปล่อยนิ้วหรือเดิน = หยุด ความคืบหน้าจุดอาคมไม่หาย']);
    card('สกิล · ไอเทม · แชท', ['สกิล: แตกต่างตามสายพันธุ์ (ดูแท็บตัวละคร)', 'ไอเทม: ถือได้ 1 ชิ้น ใช้ครั้งเดียว', 'แชท: ข้อความด่วนถึงทีม "มาช่วยหน่อย!" เรียก Bot มาหาได้']);
  } else if (tab === 'chars') {
    const th = pkFullThumbs();
    ROLES.forEach((r, ri) => card(`${r.nick} · ${r.name} · ${r.breed}`, [`ติดตัว: ${r.passive}`, `สกิล "${r.skill}": ${r.active} (คูลดาวน์ ${r.cd} วิ)`, ROLE_TIPS[r.id]],
      [`พลังชีวิต ${r.hp}`, `ความเร็ว ${r.id === 'runner' ? '115%' : '100%'}`, r.id === 'mystic' ? 'ฟื้นพลังอาคม 125%' : 'ฟื้นพลังอาคม 100%'], charImg(ri, th)));
    GHOSTS.forEach((G, gi) => card(`${G.name} (ฝ่ายผี)`, ['โจมตี: ชูมือแล้วตีทุกตัวด้านหน้า (มีพัดแดงเตือน)', `${G.s1}: ${G.s1d} (คูลดาวน์ ${G.c1} วิ)`, `${G.s2}: ${G.s2d} (คูลดาวน์ ${G.c2} วิ)`, `จุดอ่อน: ${G.weak}`, G.tip],
      [`พลัง ${G.hp}`, `ความเร็ว ${Math.round(G.spd * 100)}%`, 'ทำร้ายไม่ได้จนอาคมครบ'], charImg(6 + gi, th)));
  } else {
    for (const k of Object.keys(ITEMS)) card(ITEMS[k], [ITEM_DESC[k], k === 'yan' ? 'ต้องอยู่ห่างผีไม่เกิน 8 ม.' : k === 'bell' ? 'ทั้งทีมเห็นผีบนแผนที่และมีป้าย "ผี" ลอยเหนือหัว' : k === 'charm' ? 'เห็นเป็นฟองสีทองรอบตัว' : 'ใช้ได้เมื่อพลังไม่เต็ม'], null, ITEM_SVG[k]);
    card('กล่องสมบัติ', ['มี 8 กล่องต่อรอบ เรืองแสงสีทอง', 'กดค้าง 3 วิ เพื่อเปิด ถ้ามีของอยู่แล้วเลือกเก็บของเดิมหรือสลับได้'], null, ITEM_SVG.chest);
  }
}
for (const b of document.querySelectorAll('#manTabs button')) b.onclick = () => { for (const x of document.querySelectorAll('#manTabs button')) x.classList.toggle('sel', x === b); manual(b.dataset.t); };

// ---------------------------------------------------------------- guided training room
const TUT = { on: false, i: 0, t: 0, steps: [], start: null, yaw0: 0, runT: 0, atkT: 0, wait: 0 };
function tutGhostTo(dx, dz) { const p = myDog(), g = SIM.ghost; g.x = p.x + dx; g.z = p.z + dz; resolve(g, 0.7); }
function tutChase(dt, stopAt = 2.6, speed = 1.6) {
  const p = myDog(), g = SIM.ghost, k = dist(p, g);
  g.h = Math.atan2(p.x - g.x, p.z - g.z);
  if (k > stopAt && g.stunT <= 0 && g.windT <= 0) { g.x += (p.x - g.x) / k * speed * dt; g.z += (p.z - g.z) / k * speed * dt; g.sp = speed; resolve(g, 0.7); } else g.sp = 0;
}
function tutSwing(dt, every = 3, wind = 0.9) {
  const p = myDog(), g = SIM.ghost; TUT.atkT -= dt;
  if (TUT.atkT <= 0 && g.windT <= 0 && g.stunT <= 0 && dist(p, g) < 3.6) { TUT.atkT = every; g.windT = wind; g.cd.atk = 0; SIM.api.anim(g, 'windup', wind); SIM.api.sfx('windup', g); p.cd.dodge = 0; }
}
function buildTutSteps() {
  const S = SIM, p = () => myDog(), seal = S.seals[0], chest = S.chests[0], bot = S.dogs[1];
  return [
    { t: 'เดิน: แตะนิ้วในวงกลมซ้ายล่าง แล้วลากไปทางที่อยากไป · เดินตามลูกศรทองบนพื้น (คอม: W A S D)', hl: 'joyHint', gest: 'joy', tgt: () => ({ x: -41, z: 6 }), done: () => dist(p(), TUT.start) > 3 },
    { t: 'วิ่ง: ลากนิ้วออกไปให้สุดขอบวงกลม ค้างไว้ หมาจะเปลี่ยนจากเดินเป็นวิ่ง', hl: 'joyHint', gest: 'run', done: (dt) => { TUT.runT = p().sp > 4.6 ? TUT.runT + dt : 0; return TUT.runT > 0.8; } },
    { t: 'หมุนกล้อง: ปัดนิ้วไปซ้าย–ขวาที่ครึ่งจอขวา (ตามมือที่ขึ้นบนจอ) เพื่อมองรอบตัว (คอม: ลากเมาส์)', gest: 'look', enter: () => { TUT.yaw0 = cam.yaw; }, done: () => Math.abs(cam.yaw - TUT.yaw0) > 1.2 },
    { t: 'เดินตามลูกศรบนพื้นไปที่กล่องเรืองแสง พอถึงจะมีปุ่ม “เปิดกล่อง” ขึ้นกลางจอ ให้กดค้างจนแถบเต็ม', hl: 'ctx', gest: 'walkhold', tgt: () => chest, done: () => !!p().item },
    { t: 'เดินตามลูกศรบนพื้นไปที่จุดอาคม (ลำแสงม่วง) แล้วกดค้าง "ฟื้นพลังอาคม" จนครบ 100% · ในเกมจริง ถ้าเพื่อนช่วยกันกดที่จุดอาคมเดียวกันจะเร็วขึ้น', gest: 'walkhold', hl: 'ctx', tgt: () => seal, done: () => seal.open },
    { t: 'ผีมาแล้ว! ตอนพลังอาคมยังเสื่อม เขี้ยวหมาธรรมดาทำร้ายวิญญาณไม่ได้ ทำได้แค่ไล่ให้ถอย ลองกด "ไล่ผี" ใส่ผี', gest: 'tap', hl: 'bAtk', enter: () => { tutGhostTo(0, 5); SIM.ghost.antiT = 0; TUT.n0 = 0; TUT.hits0 = TUT.pushes = 0; },
      tick: (dt) => tutChase(dt, 1.8, 1.4), done: () => SIM.ev.some((e) => e.k === 'float' && e.t.startsWith('ไล่ถอย') && e.i > TUT.evMark) },
    { t: 'กด "เห่า" ตอนผีอยู่ใกล้ เพื่อให้ผีชะงัก (ขึ้นคำว่า ชะงัก! เหนือหัวผี)', gest: 'tap', hl: 'bBark', enter: () => { p().cd.bark = 0; SIM.ghost.antiT = 0; TUT.b0 = S.tc.barkHit; }, tick: (dt) => tutChase(dt, 2.2, 1.4), done: () => S.tc.barkHit > TUT.b0 },
    { t: 'เห็น "พัดสีแดง" ที่พื้นใต้ผีไหม? นั่นคือผีกำลังจะตี กด "หลบ" ตอนพัดแดงขึ้น', gest: 'tap', hl: 'bDodge', enter: () => { TUT.d0 = S.tc.dodgeOK; TUT.atkT = 1; SIM.ghost.antiT = 99; }, tick: (dt) => { tutChase(dt, 2.0, 1.6); tutSwing(dt); }, done: () => S.tc.dodgeOK > TUT.d0 },
    { t: 'ถ้าโดนตี พลังชีวิต (กล่องแดงซ้ายบน) จะลด จอแดงและสั่น ลองกด "ไอเทม" ใช้น้ำมนต์ฟื้นพลัง 1 ขีด', gest: 'tap', hl: 'bItem',
      enter: () => { const d = p(); d.invulT = 0; d.shieldT = 0; d.charmT = 0; if (d.hp >= d.maxHp) S.api.damageDog(d); d.item = 'water'; SIM.ghost.x = d.x + 9; SIM.ghost.z = d.z + 9; resolve(SIM.ghost, 0.7); SIM.ghost.antiT = 0; TUT.i0 = S.tc.items; },
      done: () => S.tc.items > TUT.i0 },
    { t: 'สกิลของจอมอาคมคือ "ยันต์" หยุดผี 3 วิ กด "สกิล" ตอนผีอยู่ไม่เกิน 8 เมตร', gest: 'tap', hl: 'bSkill', enter: () => { p().cd.skill = 0; SIM.ghost.antiT = 0; SIM.ghost.stunT = 0; tutGhostTo(0, 4.5); TUT.s0 = S.tc.skill; }, tick: (dt) => tutChase(dt, 3, 1), done: () => S.tc.skill > TUT.s0 },
    { t: 'เพื่อนล้ม! เดินตามลูกศรบนพื้นไปหาเพื่อน แล้วกดค้างปุ่ม “ช่วย” 5 วิ', hl: 'ctx', gest: 'walkhold', tgt: () => bot,
      enter: () => { const d = p(); SIM.ghost.x = -20; SIM.ghost.z = 26; bot.x = d.x + 4; bot.z = d.z - 2; resolve(bot, 0.42); bot.state = 'down'; bot.hp = 0; bot.downT = 999; bot.revProg = 0; S.api.anim(bot, 'hit', 0.4); TUT.r0 = S.tc.revived; },
      done: () => S.tc.revived > TUT.r0 },
    { t: 'ฟื้นพลังอาคมครบ 3 จุดแล้ว! อาคมเข้าสู่ตัวหมาวัด (ตัวเรืองทอง) ปุ่มเปลี่ยนเป็น "กัด!" เดินเข้าใกล้ผีแล้วกดจนพลังผีหมด (เห็นพัดแดงให้หลบ)', gest: 'tap', hl: 'bAtk',
      enter: () => { for (const x of S.seals) { x.progress = 1; x.open = true; } S.api.enterFight(); SIM.ghost.hp = 40; SIM.ghost.antiT = 0; tutGhostTo(0, 2.6); TUT.atkT = 2.5; },
      tick: (dt) => { tutChase(dt, 1.6, 1.6); tutSwing(dt, 3.5, 1.0); const d = p(); if (d.hp <= 1) d.hp = d.maxHp; }, done: () => SIM.ghost.dead },
  ];
}
// one short line per step; the full explanation sits behind the "?" button
const TUT_SHORT = ['ลากวงกลมซ้ายเพื่อเดิน ตามลูกศรทอง', 'ลากให้สุดขอบวงกลมเพื่อวิ่ง', 'ปัดครึ่งจอขวาเพื่อหมุนกล้อง', 'ไปที่กล่องเรืองแสง แล้วกดค้าง “เปิดกล่อง”', 'ไปที่ลำแสงม่วง แล้วกดค้าง “ฟื้นพลังอาคม”', 'ผีมาแล้ว! กด “ไล่ผี”', 'กด “เห่า” ให้ผีชะงัก', 'พัดแดงใต้ผี = กด “หลบ”', 'กด “ไอเทม” ใช้น้ำมนต์ฟื้นพลัง', 'กด “สกิล” ใช้ยันต์หยุดผี', 'ไปหาเพื่อนที่ล้ม แล้วกดค้าง “ช่วย”', 'ปุ่มกลายเป็น “กัด!” แล้ว เข้าไปกัดผี'];
const tutMe = () => (TUT.ghost ? SIM.ghost : myDog());
function buildGhostTutSteps() {
  const S = SIM, g = () => S.ghost, d0 = S.dogs[0], d1 = S.dogs[1], seal = S.seals[0];
  const keepAlive = () => { for (const d of [d0, d1]) if (d.state === 'alive' && d.hp < d.maxHp && TUT.i < 6) d.hp = d.maxHp; };
  const place = (d, dx, dz) => { d.x = g().x + dx; d.z = g().z + dz; resolve(d, 0.42); d.state = 'alive'; d.downT = 0; d.invulT = 0; d.shieldT = 0; d.charmT = 0; d.chan = null; d.sp = 0; };
  return [
    { s: 'ลากวงกลมซ้ายเพื่อเดิน ตามลูกศรทอง', t: 'เดิน: แตะนิ้วในวงกลมซ้ายล่างแล้วลากไปทางที่อยากไป ดันสุดคือวิ่ง · เดินตามลูกศรทองบนพื้น (คอม: W A S D)', hl: 'joyHint', gest: 'joy', tgt: () => ({ x: -41, z: 6 }), done: () => dist(g(), TUT.start) > 3 },
    { s: 'ปัดครึ่งจอขวาเพื่อหมุนกล้อง', t: 'หมุนกล้อง: ปัดนิ้วไปซ้าย–ขวาที่ครึ่งจอขวาเพื่อมองหาหมา (คอม: ลากเมาส์)', gest: 'look', enter: () => { TUT.yaw0 = cam.yaw; }, done: () => Math.abs(cam.yaw - TUT.yaw0) > 1.2 },
    { s: 'ตามรอยเท้าไปหาหมา', t: 'หมาที่วิ่งจะทิ้งรอยเท้าไว้ให้ผีเห็น เดินตามรอยเท้า (และลูกศรทอง) ไปจนเจอหมา', gest: 'joy', hl: 'joyHint', tgt: () => d0,
      enter: () => { place(d0, 3, 3); place(d1, -30, -30); TUT.run = { x: g().x + 14, z: g().z + 10 }; },
      tick: (dt) => { const k = Math.hypot(TUT.run.x - d0.x, TUT.run.z - d0.z); if (k > 0.6) { d0.h = Math.atan2(TUT.run.x - d0.x, TUT.run.z - d0.z); d0.x += Math.sin(d0.h) * 5 * dt; d0.z += Math.cos(d0.h) * 5 * dt; resolve(d0, 0.42); d0.sp = 5; } else d0.sp = 0; },
      done: () => dist(g(), d0) < 3.2 },
    { s: 'กด “ตี” · วงแดงจะขึ้นเตือนหมาก่อนฟาด', t: 'กด "ตี" ผีจะชูมือ มีวงแดงขึ้นที่พื้นเตือนหมาก่อนฟาดลง หมาจึงมีเวลาหลบ ต้องกะจังหวะให้ดี', gest: 'tap', hl: 'bAtk', tgt: () => d0,
      enter: () => { g().cd.atk = 0; d0.sp = 0; TUT.h0 = S.tc.hurt; }, tick: keepAlive, done: () => S.tc.hurt > TUT.h0 },
    { s: 'กด “พุ่ง” ชนหมาที่อยู่ไกล', t: 'สกิล "พุ่ง": ผีพุ่งไปข้างหน้าชนหมาตัวแรกที่เจอ ใช้ไล่ตามหมาที่วิ่งหนี (คูลดาวน์ 20 วิ)', gest: 'tap', hl: 'bSkill',
      enter: () => { g().cd.dash = 0; const a = cam.yaw + Math.PI; place(d1, Math.sin(g().h) * 7, Math.cos(g().h) * 7); }, tick: keepAlive, done: () => g().cd.dash > 0 && g().dashT <= 0 },
    { s: 'หมากำลังฟื้นอาคม! กด “กรีดร้อง”', t: 'สกิล "กรีดร้อง": หมาในระยะ 9 ม. ช้าลง และหลุดจากจุดอาคม ใช้ขัดหมาที่กำลังฟื้นพลังอาคม', gest: 'tap', hl: 'bBark', tgt: () => seal,
      enter: () => { g().cd.scream = 0; d1.x = seal.x + 1.2; d1.z = seal.z; resolve(d1, 0.42); d1.state = 'alive'; d1.chan = { kind: 'seal', obj: seal }; seal.occ = d1.idx; seal.progress = 0.35; S.api.anim(d1, 'channel', 9); g().x = seal.x + 4.5; g().z = seal.z + 2; resolve(g(), 0.7); },
      tick: (dt) => { keepAlive(); if (d1.chan) { seal.progress = Math.min(0.9, seal.progress + dt / 30); } }, done: () => !d1.chan && g().cd.scream > 0 },
    { s: 'ตีหมาให้ล้ม!', t: 'หมาเหลือพลัง 1 ขีด ตีให้โดนอีกครั้งหมาจะล้ม ในเกมจริงผีชนะเมื่อไม่เหลือหมาที่เล่นต่อได้ หรือหมดเวลา', gest: 'tap', hl: 'bAtk', tgt: () => d0,
      enter: () => { seal.occ = null; g().cd.atk = 0; place(d0, Math.sin(g().h) * 2.2, Math.cos(g().h) * 2.2); d0.hp = 1; }, done: () => d0.state === 'down' },
  ];
}
function startTutorial(side = 'dog') {
  SES.mode = 'solo'; initRenderer();
  TUT.ghost = side === 'ghost';
  SIM = createSim({ seats: [TUT.ghost ? { id: ME, name: 'คุณ', side: 'ghost', gtype: 0, ctl: 'local' } : { id: ME, name: 'คุณ', side: 'dog', role: 5, ctl: 'local' }], diff: 0, tutorial: true }); V = null; net.lastEv = 0;
  const d = SIM.dogs[0]; d.x = -38; d.z = 3; d.item = null; d.h = -1.6;
  const b = SIM.dogs[1]; b.x = -34; b.z = 10;
  const g = SIM.ghost; g.x = -20; g.z = 26;
  if (TUT.ghost) { g.x = -38; g.z = 3; g.h = -1.6; g.cd.dash = 99; g.cd.scream = 99; d.x = -20; d.z = 26; b.x = -22; b.z = 30; }
  buildMatch(SIM.setup()); enterHud();
  TUT.on = true; TUT.i = -1; TUT.steps = TUT.ghost ? buildGhostTutSteps() : buildTutSteps(); TUT.evMark = 0; TUT.wait = 0;
  cam.yaw = Math.PI / 2 + 0.3;
  nextTut();
}
function nextTut() {
  TUT.wait = 0;
  document.querySelectorAll('.hl').forEach((e) => e.classList.remove('hl'));
  TUT.i++; const st = TUT.steps[TUT.i];
  const box = $('tut'), btns = $('tutBtns'); box.style.display = 'block'; btns.innerHTML = '';
  const mk = (txt, fn, primary) => { const b = document.createElement('button'); b.className = 'btn' + (primary ? ' primary' : ''); b.textContent = txt; b.onclick = fn; btns.append(b); };
  if (!st) {
    // finished: hide the line, let the ghost's vanish play, then a clear victory popup in the middle
    box.style.display = 'none'; R.arrow.visible = false; clearTutHints();
    setTimeout(() => {
      if (!TUT.on) return;
      $('banner').classList.remove('on'); bannerT = 0;
      box.classList.remove('mini'); box.classList.add('win'); $('tutD').style.display = 'none'; box.style.display = 'block';
      $('tutK').textContent = `ฝึกครบ ${TUT.steps.length} ขั้น`; $('tutT').innerHTML = TUT.ghost ? '<b>คุณชนะแล้ว! ล้มหมาได้สำเร็จ</b><br>คุณเดิน หมุนกล้อง ตามรอยเท้า ตี พุ่ง และกรีดร้องได้แล้ว' : '<b>คุณชนะแล้ว! ปราบผีสำเร็จ</b><br>คุณเดิน วิ่ง เปิดกล่อง ฟื้นพลังอาคม เห่า หลบ ใช้ไอเทม ใช้สกิล ช่วยเพื่อน และกัดผีได้แล้ว';
      mk('ฝึกอีกครั้ง', () => { const sd = TUT.ghost ? 'ghost' : 'dog'; box.classList.remove('win'); endTut(); startTutorial(sd); });
      mk('เล่นกับ Bot', () => { box.classList.remove('win'); endTut(); buildCards(); show('select'); }, true);
      mk('กลับเมนูหลัก', () => { box.classList.remove('win'); endTut(); show('menu'); });
      SFX.big();
    }, 1600);
    return;
  }
  box.classList.add('mini'); $('tutD').style.display = 'none'; $('tutD').textContent = st.t;
  $('tutK').textContent = `${TUT.i + 1}/${TUT.steps.length}`; $('tutT').textContent = st.s || TUT_SHORT[TUT.i] || st.t;
  mk('?', () => { const d = $('tutD'); d.style.display = d.style.display === 'none' ? 'block' : 'none'; });
  mk('ข้าม', () => nextTut()); mk('ออก', () => { endTut(); show('menu'); });
  TUT.start = { x: tutMe().x, z: tutMe().z }; TUT.evMark = SIM.evSeq || (SIM.ev.length ? SIM.ev[SIM.ev.length - 1].i : 0);
  st.enter?.();
  if (st.hl) $(st.hl).classList.add('hl');
  if (TUT.i > 0) SFX.chime(0.15);
}
function tutTick(dt) {
  const st = TUT.steps[TUT.i]; if (!st) return;
  // after a step succeeds, hold the scene ~1.5 s so the player sees the result (ghost pushed back, stunned, healed…)
  if (TUT.wait > 0) { TUT.wait -= dt; R.arrow.visible = false; if (!TUT.ghost && SIM.ghost.windT <= 0) SIM.ghost.sp = 0; if (TUT.wait <= 0) nextTut(); return; }
  st.tick?.(dt);
  if (TUT.ghost) SIM.dogs.forEach((d) => { d.seenT = Math.max(d.seenT || 0, 0.5); }); // training dogs stay visible to the ghost
  const tg = st.tgt?.();
  R.arrow.visible = !!tg && !(tg.open);
  if (tg) { R.arrow.position.set(tg.x, 3.2 + Math.sin(performance.now() / 250) * 0.3, tg.z); R.arrow.rotation.y += dt * 2; }
  tutPath(dt, tg && !tg.open ? tg : null);
  tutGesture(st);
  if (st.done(dt)) { feed('สำเร็จ!'); $('tutT').textContent = 'สำเร็จ! ✔'; SFX.chime?.(0.2); clearTutHints(); TUT.wait = TUT.i === TUT.steps.length - 1 ? 0.01 : 1.5; }
}
function tutPath(dt, tg) {
  const me = tutMe(); R.chevT -= dt;
  if (!tg || !me || dist(me, tg) < 2.2) { R.chev.forEach((m) => { m.visible = false; }); R.chevPath = null; return; }
  if (R.chevT <= 0 || !R.chevPath) { R.chevT = 0.4; R.chevPath = [{ x: me.x, z: me.z }, ...findPath(me, tg)]; R.chevPath[0] = { x: me.x, z: me.z }; }
  // walk the polyline, dropping a chevron every 1.4 m, flowing toward the target
  const P = R.chevPath, step = 1.7, flow = (performance.now() / 1000 * 2.2) % step;
  let k = 0, seg = 0, along = flow + 1.0, acc = 0;
  for (; seg < P.length - 1 && k < R.chev.length; seg++) {
    const a = P[seg], b = P[seg + 1], L = Math.hypot(b.x - a.x, b.z - a.z); if (L < 1e-3) continue;
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    while (along - acc <= L && k < R.chev.length) {
      const u = (along - acc) / L, x = a.x + (b.x - a.x) * u, z = a.z + (b.z - a.z) * u, left = Math.hypot(tg.x - x, tg.z - z);
      if (left < 1.6) { along = 1e9; break; }
      const m = R.chev[k++]; m.visible = true; m.position.set(x, 0.09, z); m.rotation.set(Math.PI / 2, yaw, 0); m.scale.setScalar(1.8);
      m.material.opacity = Math.min(0.95, 0.35 + 0.6 * Math.min(1, left / 4)) * (0.75 + 0.25 * Math.sin(performance.now() / 160 - k));
      along += step;
    }
    acc += L;
  }
  for (; k < R.chev.length; k++) R.chev[k].visible = false;
}
// animated hand hints for gestures (swipe, drag, tap, hold)
function tutGesture(st) {
  const el = $('gest'); if (!el) return;
  let mode = st?.gest || '';
  if (mode === 'walkhold') mode = $('ctx').style.display === 'block' ? 'hold' : 'joy';
  if (el.dataset.m !== mode) { el.dataset.m = mode; el.className = mode ? 'g-' + mode : ''; $('gestT').textContent = { joy: 'ลากนิ้วเพื่อเดิน', run: 'ลากสุดขอบ = วิ่ง', look: 'ปัดซ้าย–ขวา หมุนกล้อง', tap: 'แตะปุ่มนี้', hold: 'กดค้างไว้' }[mode] || ''; }
  if (mode === 'tap' || mode === 'hold') {
    const b = $(st.hl); if (!b) return; const r = b.getBoundingClientRect();
    el.style.left = (r.left + r.width / 2) + 'px'; el.style.top = (r.top + r.height / 2) + 'px';
  } else { el.style.left = ''; el.style.top = ''; }
}
function clearTutHints() { const ge = $('gest'); if (ge) { ge.className = ''; ge.dataset.m = ''; ge.style.left = ''; ge.style.top = ''; } if (R?.chev) R.chev.forEach((m) => { m.visible = false; }); if (R) R.chevPath = null; }
function endTut() { clearTutHints(); $('tut').classList.remove('win'); $('banner').classList.remove('on'); bannerT = 0;
  TUT.on = false; $('tut').style.display = 'none'; document.querySelectorAll('.hl').forEach((e) => e.classList.remove('hl')); SIM = null; teardown(); }
if (location.hash.includes('dbg')) window.__sim = () => SIM; // test hook
$('bTut').onclick = () => { audioInit(); fullscreen(); $('tutPick').style.display = 'flex'; };
$('tutPickDog').onclick = () => { $('tutPick').style.display = 'none'; startTutorial('dog'); };
$('tutPickGhost').onclick = () => { $('tutPick').style.display = 'none'; startTutorial('ghost'); };
$('tutPickX').onclick = () => { $('tutPick').style.display = 'none'; };
$('bMusic').onclick = () => { audioInit(); setMusic(!MUS.on); };
segs('#mSeg', (d) => { audioInit(); setMusic(d.m === '1'); });
setMusic(MUS.on);

if (AUTO) { initRenderer(); SES.role = (Math.random() * 6) | 0; startSolo(); }
requestAnimationFrame(frame);
window.__dbg = () => ({ tut: TUT.on && SIM && { gh: SIM.ghost.hp, d: dist(SIM.ghost, SIM.dogs[0]), st: SIM.ghost.stunT, ph: SIM.phase, cd: SIM.dogs[0].cd.atk, chan: !!SIM.dogs[0].chan, state: SIM.dogs[0].state }, fr: window.__frames, R: !!R, sc: !!scene, simPhase: SIM && SIM.phase, simT: SIM && SIM.t, vis: document.visibilityState, meta: SES.meta && SES.meta.state, mode: SES.mode, sim: !!SIM, view: !!V, got: V?.got, phase: state()?.phase, time: state()?.time, me: myPos() && [myPos().x, myPos().z], players: Object.keys(SES.players).length });
