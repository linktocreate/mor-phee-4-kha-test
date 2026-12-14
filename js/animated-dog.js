// Visual-only adapter. The simulation owns world position, heading, damage and timing.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone } from 'three/addons/utils/SkeletonUtils.js';
const names = ['idle','walk','trot','gallop','bark','attack','dodge','skill','hit','down','revive','heal','channel'];
const loops = new Set(['idle','walk','trot','gallop','channel']);
const cache = new Map();
// add a role id here when its dog_<id>.glb is in assets/characters
export const ANIMATED = ['mystic','fighter','detective','soldier'];
const files = Object.fromEntries(ANIMATED.map(id => [id, new URL(`../assets/characters/dog_${id}.glb`, import.meta.url).href]));
// per-dog colour trim for the bright night lighting (dark coats need more)
const TRIM = { mystic: 0.55, fighter: 0.8, detective: 0.6, soldier: 0.7 };
const loader = new GLTFLoader();
const pending = Object.entries(files).map(async ([id,url]) => {
  try {
    const gltf = await loader.loadAsync(url);
    if (!names.every(n => gltf.animations.some(a => a.name === n))) throw new Error('missing animation clips');
    cache.set(id,gltf);
  } catch (e) { console.warn('[character asset] keeping procedural fallback:',id,e); }
});
// Bound startup delay; if a slow asset arrives later it is available for the next model creation.
export async function preloadDogs() {
  let timer;
  await Promise.race([Promise.allSettled(pending),new Promise(resolve => { timer=setTimeout(resolve,6500); })]);
  clearTimeout(timer);
}
export function makeAnimatedDog(id) {
  const asset=cache.get(id); if (!asset) return null;
  const root=new THREE.Group();
  const visual=clone(asset.scene); root.add(visual);
  const materials=[]; const textures=new Map();
  visual.traverse(o => {
    if (!o.isMesh) return;
    // The existing game disposes scene geometry/materials/maps on match exit.
    // Keep cached templates independent of each instance's disposable resources.
    o.geometry=o.geometry.clone();
    const copyMat=m=>{
      const c=m.clone();
      // the game's night scene is lit brightly for readability; tone the scanned colours down so the dog keeps its dark coat
      if(c.color) c.color.multiplyScalar(TRIM[id] ?? 0.8);
      for(const k of Object.keys(c)) if(c[k]?.isTexture) {
        const tex=c[k]; if(!textures.has(tex)) textures.set(tex,tex.clone()); c[k]=textures.get(tex);
      }
      materials.push(c); return c;
    };
    o.material=Array.isArray(o.material)?o.material.map(copyMat):copyMat(o.material);
    o.castShadow=true; o.receiveShadow=true; o.frustumCulled=false;
  });
  // GLB authored in meters, +Y up, +Z forward; preserve its original scale.
  const mixer=new THREE.AnimationMixer(visual);
  const actions=new Map(asset.animations.map(c=>[c.name,mixer.clipAction(c)]));
  let current=null, currentName='', shot=null, remaining=0, lastMode='move', disposed=false;
  function activate(name, duration, restart=false) {
    const a=actions.get(name); if(!a) return;
    if(current===a && !restart) return;
    const old=current;
    // Keep the active set bounded even during rapid state changes.
    for(const other of actions.values()) if(other!==old && other!==a) other.stop();
    a.reset(); a.enabled=true; a.setEffectiveWeight(1); a.setEffectiveTimeScale(1);
    a.setLoop(loops.has(name)?THREE.LoopRepeat:THREE.LoopOnce,loops.has(name)?Infinity:1);
    a.clampWhenFinished=!loops.has(name);
    if(duration>0) a.setDuration(duration);
    a.play();
    if(old && old!==a) { old.stopFading(); a.crossFadeFrom(old, name==='down'||name==='revive'?0.06:0.08,false); }
    current=a; currentName=name;
  }
  function play(name,dur) {
    if(!actions.has(name)||loops.has(name)||name==='down') return;
    // Revive must match the down pose; gameplay duration remains authoritative.
    shot=name; remaining=Math.max(0.08,Number(dur)||actions.get(name).getClip().duration);
    activate(name,remaining,true);
  }
  function update(dt,st={}) {
    if(disposed) return;
    const mode=st.mode||'move'; const speed=Number(st.speed)||0;
    if(mode==='down'||mode==='dead') {
      if(currentName!=='down') { shot=null; remaining=0; activate('down',0,true); }
    } else {
      if((lastMode==='down'||lastMode==='dead') && shot!=='revive') play('revive',0.5);
      if(shot && remaining<=0) shot=null;
      if(!shot) {
        const name=mode==='channel'?'channel':speed<0.15?'idle':speed<1.8?'walk':speed<4.2?'trot':'gallop';
        activate(name,0);
      }
    }
    mixer.update(dt); if(shot) remaining-=dt; lastMode=mode;
  }
  function setTint(v) { for(const m of materials) if(m.emissive) m.emissive.setRGB(v,v*0.7,v*0.15); }
  function dispose() {
    if(disposed) return; disposed=true; mixer.stopAllAction(); mixer.uncacheRoot(visual);
    visual.traverse(o=>{if(o.isMesh){o.geometry.dispose(); o.skeleton?.dispose();}});
    for(const m of materials) m.dispose(); for(const t of textures.values()) t.dispose();
    root.remove(visual);
  }
  activate('idle',0);
  root.userData.characterAsset=id;
  return {root,update,play,setTint,dispose};
}
export function dogAssetStatus(){return Object.fromEntries(Object.keys(files).map(id=>[id,cache.has(id)]));}
