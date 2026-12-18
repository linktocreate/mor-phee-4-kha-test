// Authoritative match simulation (runs on the host / solo device). No rendering here.
import { setMap, MAPS, resolve, los, findPath, SEAL_SPOTS, CHEST_SPOTS, SPAWNS, HIDES, inHide, BOUNDS } from './world.js?v=1797587756';

export const CFG = {
  MATCH: 600, PREP: 5, SEAL: 45, CHEST: 3, REVIVE: 5, SELF_REV: 3, DOWN_WAIT: 30,
  RUN: 5.2, GHOST_K: 1.10, GHOST_HP: 150, DMG: 5, ATK_CD: 1.5, G_ATK_CD: 2,
  DODGE_CD: 8, BARK_CD: 15, BARK_STUN: 0.5, ANTI: 5, DOG_RANGE: 1.7, G_RANGE: 2.7,
  DASH_CD: 20, SCREAM_CD: 35, HUMAN_WINDUP: 0.45, G_RANGE_H: 3.2, G_WIND_MOVE: 0.55,
};
export const DIFF = [
  { windup: 0.65, sense: 12, dashChance: 0.4, think: 0.6 },
  { windup: 0.48, sense: 16, dashChance: 0.75, think: 0.35 },
  { windup: 0.36, sense: 20, dashChance: 1, think: 0.2 },
];
export const ROLES = [
  { id: 'soldier', nick: 'ไอ้มอม', name: 'ทหาร', breed: 'ไทยหลังอาน (สีสวาด)', hp: 4, cd: 45, skill: 'เกราะ', passive: 'พลังชีวิต 4 ขีด', active: 'เกราะกันโจมตี 1 ครั้ง ภายใน 5 วิ', sw: '#2a2120',
    look: { coat: 0x5d6270, coat2: 0x7a7f8c, dark: 0x22242b, accent: 0x55663a, gear: 'vest', ridge: true, lean: true } },
  { id: 'nurse', nick: 'ไอ้นวล', name: 'พยาบาล', breed: 'หมาวัดพื้นบ้าน (ขาวนวล)', hp: 3, cd: 60, skill: 'รักษา', passive: 'ฟื้นตัวเองได้ 1 ครั้ง', active: 'รักษาเพื่อนใกล้ ๆ 1 ขีด', sw: '#d9a45a',
    look: { coat: 0xe9dfcc, coat2: 0xf6efe2, dark: 0x3a2a20, accent: 0xb8333f, gear: 'medic', curl: true } },
  { id: 'fighter', nick: 'ไอ้ปุย', name: 'นักสู้', breed: 'บางแก้ว', hp: 3, cd: 25, skill: 'กรงเล็บ', passive: 'ช่วงสู้กลับ ดาเมจ +50%', active: 'กรงเล็บ 15 ดาเมจ', sw: '#9b5a33',
    look: { coat: 0xf3eee4, coat2: 0xfaf7f0, dark: 0x3a2c24, accent: 0x7a1f2a, gear: 'scarf', saddle: true, ruff: true, fluffy: true, curl: true, earDark: true } },
  { id: 'detective', nick: 'ไอ้สี่ตา', name: 'นักสืบ', breed: 'หมาสี่ตา', hp: 3, cd: 45, skill: 'เผยผี', passive: 'เห็นตำแหน่งเพื่อนบนแผนที่', active: 'เผยตำแหน่งผีให้ทีม 5 วิ', sw: '#1d1b22',
    look: { coat: 0x1b1819, coat2: 0xb8743a, dark: 0x0e0c0c, accent: 0x6b4a8a, gear: 'hat', brows: true, socks: true, mask: true, curl: true } },
  { id: 'runner', nick: 'ไอ้แดง', name: 'นักวิ่ง', breed: 'ไทยหลังอาน (สีแดง)', hp: 3, cd: 30, skill: 'เร่งฝีเท้า', passive: 'ความเร็ว +15%', active: 'เร่งความเร็ว +25% นาน 5 วิ', sw: '#8a8f9c',
    look: { coat: 0xa9582c, coat2: 0xc27a48, dark: 0x2e1a10, accent: 0x9a7a3a, gear: 'goggles', ridge: true, lean: true, mask: true } },
  { id: 'mystic', nick: 'ไอ้ดำ', name: 'จอมอาคม', breed: 'หมาวัดขนดำ', hp: 3, cd: 40, skill: 'ยันต์', passive: 'ฟื้นพลังอาคมเร็วขึ้น 25%', active: 'ยันต์หยุดผี 3 วิ', sw: '#c98b4a',
    look: { coat: 0x1e1b1f, coat2: 0x34303a, dark: 0x0d0b0e, accent: 0x3a1a4a, gear: 'beads', eye: 0x9a5cff, curl: true } },
];
export const GHOSTS = [
  { id: 'tailhong', name: 'ผีตายโหง', hp: 150, spd: 1.10, wind: 0.45, s1: 'พุ่ง', s1d: 'พุ่งโจมตีไปข้างหน้า ชนหมาตัวแรกที่เจอ', c1: 20, s2: 'กรีดร้อง', s2d: 'หมาในระยะ 9 ม. ช้าลง 30% 3 วิ และหลุดจากจุดอาคม', c2: 35, weak: 'พักสกิลนาน', tip: 'กรีดร้องตอนหมารวมกลุ่มที่จุดอาคม แล้วพุ่งปิดเกม' },
  { id: 'sambhavesi', name: 'สัมภเวสี', hp: 120, spd: 1.10, wind: 0.45, s1: 'หายตัว', s1d: 'หมามองไม่เห็น 5 วิ (โจมตีเมื่อไรจะปรากฏตัว)', c1: 30, s2: 'ทะลุกำแพง', s2d: 'เดินทะลุกำแพงและสิ่งกีดขวางได้ 4 วิ', c2: 25, weak: 'เปราะบาง: พลังเพียง 120', tip: 'หายตัวเข้าหาจุดอาคม แล้วทะลุกำแพงตัดหน้าหมาที่หนี' },
  { id: 'guardian', name: 'ผีเฝ้าทรัพย์', hp: 150, spd: 1.0, wind: 0.45, s1: 'วางกับดัก', s1d: 'วางกับดักล่องหนได้ 2 จุด หมาที่เหยียบจะช้าลง และผีรู้ตำแหน่ง', c1: 25, s2: 'ตรวจจับ', s2d: 'เห็นหมาทุกตัวที่อยู่ใกล้กับดัก (9 ม.) 5 วิ', c2: 30, weak: 'ช้า: ความเร็วเท่าหมา', tip: 'วางกับดักไว้ที่จุดอาคม แล้วตรวจจับว่าใครแอบมาฟื้นพลัง' },
  { id: 'pret', name: 'เปรต', hp: 150, spd: 1.05, wind: 0.7, s1: 'ตีไกล', s1d: 'ยื่นแขนยาวตีเป็นแนวตรงไกล 6.5 ม.', c1: 15, s2: 'ทุบพื้น', s2d: 'ทุบพื้นวงกว้าง 4.5 ม. รอบตัว โดนทุกตัว', c2: 30, weak: 'ออกท่าช้า: ชูมือนานกว่าผีตนอื่น', tip: 'ตัวสูงตีไกล รอให้หมาเข้ามาใกล้จุดอาคมแล้วทุบพื้น' },
];
export const GHOST_INFO = GHOSTS[0];
export const ITEMS = { yan: 'ยันต์', water: 'น้ำมนต์', bell: 'ระฆัง', charm: 'เครื่องราง' };
export const ITEM_DESC = { yan: 'หยุดผี 3 วิ', water: 'ฟื้นพลัง 1 ขีด', bell: 'เผยตำแหน่งผี 5 วิ', charm: 'กันโจมตี 1 ครั้ง (10 วิ)' };
const ITEM_KEYS = Object.keys(ITEMS);
export const CHATS = ['มาช่วยหน่อย!', 'ผีอยู่ตรงนี้!', 'กำลังฟื้นพลังอาคม', 'มารวมตัวกัน', 'ถอยก่อน!', 'ขอบคุณ!'];
// the ghost's quick lines: eerie taunts every dog sees (they never give away where the ghost is)
export const GHOST_CHATS = ['ข้าเห็นเจ้าแล้ว…', 'หนีไปไหนก็ไม่พ้น', 'วัดนี้เป็นของข้า', 'มาเล่นกับข้าสิ…', 'ฮิ ฮิ ฮิ…', 'อีกตัวเดียว…'];

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[(Math.random() * a.length) | 0];
export const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const angLerp = (a, b, k) => { const d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * k; };
export function speedOf(d) {
  let s = CFG.RUN * (ROLES[d.role].id === 'runner' ? 1.15 : 1);
  if (d.boostT > 0) s *= 1.25;
  if (d.slowT > 0) s *= 0.7;
  return s;
}
// shared by host and clients (clients pass view data)
export function ctxTargetFor(me, dogs, seals, chests) {
  if (!me || me.state !== 'alive') return null;
  let best = null, bd = 1e9;
  for (const o of dogs) if (o !== me && o.state === 'down') { const k = dist(o, me); if (k < 2 && k < bd) { best = { kind: 'revive', obj: o }; bd = k; } }
  if (best) return best;
  for (const s of seals) if (!s.open) { const k = dist(s, me); if (k < 2.4 && k < bd) { best = { kind: 'seal', obj: s }; bd = k; } }
  if (best) return best;
  for (const c of chests) if (!c.opened) { const k = dist(c, me); if (k < 1.7 && k < bd) { best = { kind: 'chest', obj: c }; bd = k; } }
  return best;
}

export function createSim({ seats, diff = 1, auto = false, tutorial = false, map = 'ayutthaya', quick = false }) {
  if (tutorial) map = 'ayutthaya';
  if (map === 'random') map = Math.random() < 0.5 ? 'ayutthaya' : 'lanna';
  setMap(map);
  const S = {
    phase: auto ? 'hunt' : 'prep', prepT: CFG.PREP, time: CFG.MATCH, t: 0, revealT: 0, ended: false, result: null,
    ev: [], evSeq: 0, inputs: {}, diff, tut: tutorial, sealTime: tutorial ? 8 : 55,
    tc: { barkHit: 0, dodgeOK: 0, skill: 0, items: 0, revived: 0, dmg: 0, hurt: 0 },
  };
  if (tutorial) { S.phase = 'hunt'; S.time = 9999; }
  if (quick && !tutorial) { S.time = 240; S.sealTime = 20; S.quick = true; } // presentation mode: one full match in ~3 min
  const P = DIFF[diff];
  // ---- events for renderers (local + network)
  const emit = (k, o = {}) => { o.k = k; o.i = ++S.evSeq; S.ev.push(o); if (S.ev.length > 60) S.ev.shift(); };
  const fxRing = (p, color, size = 3, dur = 0.5, y = 0.3) => emit('ring', { x: +p.x.toFixed(2), z: +p.z.toFixed(2), c: color, s: size, d: dur, y });
  const fxBurst = (p, color, n = 18, y = 1, sp = 4) => emit('burst', { x: +p.x.toFixed(2), z: +p.z.toFixed(2), c: color, n, y, sp });
  const sfx = (name, p) => emit('sfx', { n: name, x: p ? +p.x.toFixed(1) : null, z: p ? +p.z.toFixed(1) : null });
  const feed = (text, to = null) => emit('feed', { t: text, to }); // "@3" in text = dog #3's name
  const banner = (text, dur = 2.2) => emit('banner', { t: text, d: dur });
  const anim = (e, name, dur) => { e.an = name; e.ad = dur; e.ac = (e.ac || 0) + 1; };
  const float = (p, t, c = '#ffffff', y = 2, to = null) => emit('float', { x: +p.x.toFixed(2), z: +p.z.toFixed(2), y, t, c, to });

  // ---- spawns
  const sp = [...SPAWNS].sort(() => Math.random() - 0.5);
  const dogSp = sp.slice(0, 4);
  const gsp = sp.slice(4).sort((a, b) => Math.min(...dogSp.map((d) => Math.hypot(b[0] - d[0], b[1] - d[1]))) - Math.min(...dogSp.map((d) => Math.hypot(a[0] - d[0], a[1] - d[1]))))[0];
  const dogSeats = seats.filter((s) => s.side === 'dog');
  const used = new Set(dogSeats.map((s) => s.role));
  const free = ROLES.map((r, i) => i).filter((i) => !used.has(i)).sort(() => Math.random() - 0.5);
  while (dogSeats.length < (tutorial ? 2 : 4)) { const r = free.shift(); dogSeats.push({ id: 'bot' + dogSeats.length, name: ROLES[r].nick, side: 'dog', role: r, ctl: 'bot' }); }
  S.dogs = dogSeats.map((s, i) => {
    const r = ROLES[s.role];
    return {
      idx: i, id: s.id, name: s.name, role: s.role, ctl: tutorial && s.ctl === 'bot' ? 'idle' : s.ctl, x: dogSp[i][0], z: dogSp[i][1], h: rnd(0, 6.28), sp: 0,
      hp: r.hp, maxHp: r.hp, state: 'alive', downOnce: false, downT: 0, selfRevUsed: false, revProg: 0,
      cd: { atk: 0, bark: 0, dodge: 0, skill: 0 }, item: pick(ITEM_KEYS), slowT: 0, invulT: 0, shieldT: 0, shieldHits: 0, charmT: 0, boostT: 0,
      dodgeT: 0, dodgeDir: null, chan: null, chestProg: 0, pendingHit: null, an: '', ad: 0, ac: 0,
      stats: { seal: 0, revives: 0, dmg: 0, lure: 0 }, prev: null, lastIn: 0,
      ai: { goal: null, path: [], pathT: 0, lastX: dogSp[i][0], lastZ: dogSp[i][1], stuckT: 0, followT: 0, followId: null, chatT: 0 },
    };
  });
  const gSeat = seats.find((s) => s.side === 'ghost') || { id: 'botg', name: '', ctl: tutorial ? 'dummy' : 'bot', gtype: tutorial ? 0 : (Math.random() * 4) | 0 };
  const gtype = gSeat.gtype ?? 0, GT = GHOSTS[gtype];
  S.ghost = {
    id: gSeat.id, name: gSeat.name || GT.name, ctl: gSeat.ctl, type: gtype, maxHp: GT.hp, x: gsp[0], z: gsp[1], h: 0, sp: 0, hp: GT.hp,
    invisT: 0, phaseT: 0, windKind: 'atk', traps: [], seeT: 0,
    cd: { atk: 0, dash: 8, scream: 15 }, stunT: 0, antiT: 0, antiPending: false, windT: 0, dashT: 0, dashDir: null, dashHit: false,
    target: null, targetT: 0, path: [], pathT: 0, thinkT: 0, dead: false, patrol: null, camp: false, an: '', ad: 0, ac: 0, prev: null, lastIn: 0,
    stats: { hits: 0, downs: 0 },
  };
  if (S.quick) { S.ghost.hp = S.ghost.maxHp = Math.round(GT.hp * 0.45); }
  const gResolve = (g) => { if (g.phaseT > 0) { g.x = Math.max(BOUNDS.x0 + 1.2, Math.min(BOUNDS.x1 - 1.2, g.x)); g.z = Math.max(BOUNDS.z0 + 1.2, Math.min(BOUNDS.z1 - 1.2, g.z)); } else resolve(g, 0.7); };
  // three of the six hidden spots, spread apart; nobody knows where until they find them
  let pickIdx = [0, 1, 2];
  if (!tutorial) {
    let best = null, bd = -1;
    for (let t = 0; t < 40; t++) {
      const c = [0, 1, 2, 3, 4, 5].sort(() => Math.random() - 0.5).slice(0, 3);
      const m = Math.min(...c.flatMap((a, i) => c.slice(i + 1).map((b) => Math.hypot(SEAL_SPOTS[a][0] - SEAL_SPOTS[b][0], SEAL_SPOTS[a][1] - SEAL_SPOTS[b][1]))));
      if (m > 38) { best = c; break; } if (m > bd) { bd = m; best = c; }
    }
    pickIdx = best;
  }
  S.seals = pickIdx.map((k, i) => ({ x: SEAL_SPOTS[k][0], z: SEAL_SPOTS[k][1], i, spot: k, zone: SEAL_SPOTS[k][2], progress: 0, open: false, occ: null, fd: tutorial ? 15 : 0, fg: false }));
  S.searched = new Set();
  S.chests = tutorial ? [{ x: -40, z: -2, item: 'water', opened: false, lid: false, rot: 0.4 }] : [...CHEST_SPOTS].sort(() => Math.random() - 0.5).slice(0, 8).map(([x, z]) => ({ x, z, item: pick(ITEM_KEYS), opened: false, lid: false, rot: rnd(0, 6.28) }));
  const alive = (d) => d.state === 'alive';
  const nm = (d) => `@${d.idx}`;

  function botChat(d, msg) { if (d.ai.chatT > 0) return; d.ai.chatT = 6; feed(`${nm(d)}: ${msg}`, 'dogs'); }
  function reveal(sec) { S.revealT = Math.max(S.revealT, sec); }
  function stunGhost(dur) {
    const g = S.ghost; if (g.dead || g.antiT > 0) return false;
    g.stunT = Math.max(g.stunT, dur); g.windT = 0; g.dashT = 0; g.antiPending = true; anim(g, 'hit', 0.3);
    float(g, `หยุดนิ่ง ${dur} วิ!`, '#ffd27a', 3.4);
    return true;
  }
  // ---- dog actions
  function doAttack(d) {
    if (!alive(d) || d.cd.atk > 0 || d.chan) return;
    d.cd.atk = CFG.ATK_CD; d.invulT = 0;
    const g = S.ghost;
    if (!g.dead && dist(d, g) < 3.2 && d.ctl !== 'remote') d.h = Math.atan2(g.x - d.x, g.z - d.z);
    anim(d, 'attack', 0.42); d.pendingHit = 0.16;
  }
  function resolveAttack(d) {
    const g = S.ghost; if (g.dead) return;
    const dd = dist(d, g), fx = Math.sin(d.h), fz = Math.cos(d.h);
    const dot = ((g.x - d.x) * fx + (g.z - d.z) * fz) / (dd || 1);
    const near = dd < CFG.DOG_RANGE + 0.6 && (dot > 0.2 || dd < 1.4);
    if (!near) { sfx('whoosh', d); float(d, 'พลาด', '#c9bedd', 1.6, d.idx); return; }
    hitGhost(d, S.phase === 'fight' ? CFG.DMG * (ROLES[d.role].id === 'fighter' ? 1.5 : 1) : 0, 1.4);
  }
  function hitGhost(d, dmg, push) {
    const g = S.ghost;
    if (S.phase === 'fight' && dmg > 0) {
      g.hp = Math.max(0, g.hp - dmg); d.stats.dmg += dmg; S.tc.dmg += dmg; anim(g, 'hit', 0.25); sfx('chomp', g); sfx('ghostHit', g); fxBurst(g, 0xd7b8ff, 14, 1.6, 4);
      float(g, `-${dmg % 1 ? dmg.toFixed(1) : dmg}`, '#ffd27a', 3.1);
    } else {
      if (g.ctl !== 'remote') { const dx = g.x - d.x, dz = g.z - d.z, l = Math.hypot(dx, dz) || 1; g.x += dx / l * push; g.z += dz / l * push; resolve(g, 0.7); }
      if (g.antiT <= 0 && g.windT > 0) { g.windT = 0; g.cd.atk = Math.max(g.cd.atk, 0.8); g.antiT = CFG.ANTI; float(g, 'ขัดจังหวะการตี!', '#ffd27a', 3.7); }
      anim(g, 'hit', 0.3); sfx('ward', g); fxBurst(g, 0x9fe6ff, 8, 1.4, 3);
      float(g, 'ไล่ถอย! (ยังทำร้ายผีไม่ได้)', '#9fe6ff', 3.1);
    }
  }
  function doBark(d) {
    if (!alive(d) || d.cd.bark > 0) return;
    d.cd.bark = CFG.BARK_CD; anim(d, 'bark', 0.38); fxRing(d, 0xffd27a, 9, 0.5, 0.6); sfx('bark', d);
    const g = S.ghost;
    float(d, 'โฮ่ง!', '#ffd27a', 1.7);
    if (!g.dead && dist(d, g) < 6) {
      if (g.antiT <= 0) { g.windT = 0; g.dashT = 0; g.stunT = Math.max(g.stunT, CFG.BARK_STUN); g.antiPending = true; anim(g, 'hit', 0.3); float(g, 'ชะงัก!', '#ffd27a', 3.4); S.tc.barkHit++; }
      else float(g, 'ผีต้านทาน', '#c9bedd', 3.4);
    }
  }
  function doDodge(d, dir) {
    if (!alive(d) || d.cd.dodge > 0) return;
    d.cd.dodge = CFG.DODGE_CD; d.chan = null;
    const a = dir ?? d.h;
    d.dodgeDir = { x: Math.sin(a), z: Math.cos(a) }; d.dodgeT = d.ctl === 'remote' ? 0 : 0.26; d.invulT = Math.max(d.invulT, 0.32);
    d.h = a; anim(d, 'dodge', 0.32); sfx('whoosh', d);
    if (S.ghost.windT > 0 && dist(d, S.ghost) < 4) S.tc.dodgeOK++;
  }
  function doSkill(d) {
    if (!alive(d) || d.cd.skill > 0) return false;
    const g = S.ghost, r = ROLES[d.role].id;
    if (r === 'soldier') { sfx('shield', d); d.shieldT = 5; d.shieldHits = 1; fxRing(d, 0x9fe6ff, 2.5, 0.6, 0.8); float(d, 'เกราะ 5 วิ', '#9fe6ff'); }
    else if (r === 'nurse') {
      const c = S.dogs.filter((o) => alive(o) && o.hp < o.maxHp && dist(o, d) < 4.5).sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
      if (!c) { feed('ไม่มีเพื่อนที่ต้องรักษาในระยะ', d.idx); return false; }
      c.hp += 1; emit('heal', { d: c.idx }); anim(c, 'heal', 1.0); if (c !== d) feed(`${nm(d)} รักษา ${nm(c)}`);
    } else if (r === 'fighter') {
      if (g.dead || dist(d, g) > 2.8) { feed('ผีอยู่ไกลเกินไป', d.idx); return false; }
      sfx('claw', g); d.h = Math.atan2(g.x - d.x, g.z - d.z); hitGhost(d, S.phase === 'fight' ? 15 * 1.5 : 0, 3); fxBurst(g, 0xff7a5a, 20, 1.5, 5);
    } else if (r === 'detective') { sfx('reveal', d); reveal(5); feed(`${nm(d)} เผยตำแหน่งผี 5 วิ`); }
    else if (r === 'runner') { sfx('boost', d); d.boostT = 5; fxRing(d, 0x9fe6ff, 3, 0.5); float(d, 'เร่งฝีเท้า!', '#9fe6ff'); }
    else if (r === 'mystic') {
      if (g.dead || dist(d, g) > 8) { feed('ผีอยู่ไกลเกิน 8 เมตร', d.idx); return false; }
      if (!stunGhost(3)) { feed('ผีกำลังต้านทาน ลองใหม่อีกสักครู่', d.idx); return false; }
      fxBurst(g, 0xffd27a, 24, 1.8, 3); sfx('yan', g);
    }
    d.cd.skill = ROLES[d.role].cd; anim(d, 'skill', 0.5); S.tc.skill++;
    return true;
  }
  function useItem(d) {
    if (!alive(d) || !d.item) return false;
    const it = d.item, g = S.ghost;
    if (it === 'yan') { if (g.dead || dist(d, g) > 8) { feed('ผีต้องอยู่ในระยะ 8 เมตร', d.idx); return false; } if (!stunGhost(3)) { feed('ผีกำลังต้านทาน', d.idx); return false; } fxBurst(g, 0xffd27a, 24, 1.8, 3); sfx('yan', g); }
    else if (it === 'water') { if (d.hp >= d.maxHp) { feed('พลังเต็มอยู่แล้ว', d.idx); return false; } d.hp += 1; emit('heal', { d: d.idx }); anim(d, 'heal', 1.0); }
    else if (it === 'bell') { reveal(5); sfx('bell', d); }
    else if (it === 'charm') { sfx('shield', d); d.charmT = 10; fxRing(d, 0xffd27a, 2.4, 0.6, 0.8); }
    feed(`${nm(d)} ใช้${ITEMS[it]}`); float(d, ITEMS[it], '#ffe2a0', 2.1); d.item = null; S.tc.items++; S.tc.lastItem = it;
    return true;
  }
  function damageDog(d) {
    if (!alive(d) || d.invulT > 0) return false;
    if (d.shieldT > 0 && d.shieldHits > 0) { d.shieldHits = 0; d.shieldT = 0; fxRing(d, 0x9fe6ff, 3, 0.4, 1); float(d, 'เกราะกันได้!', '#9fe6ff'); return false; }
    if (d.charmT > 0) { d.charmT = 0; fxRing(d, 0xffd27a, 3, 0.4, 1); float(d, 'เครื่องรางกันได้!', '#ffd27a'); return false; }
    d.hp -= 1; d.chan = null; anim(d, 'hit', 0.45); fxBurst(d, 0xff5a6a, 12, 0.9, 3); emit('hurt', { d: d.idx, hp: Math.max(0, d.hp) }); S.ghost.stats.hits++; S.tc.hurt++;
    if (S.tut && d.hp <= 0 && S.ghost.ctl === 'dummy') d.hp = 1;
    if (d.hp <= 0) {
      d.hp = 0; S.ghost.stats.downs++;
      if (!d.downOnce) { d.state = 'down'; d.downOnce = true; d.downT = CFG.DOWN_WAIT; d.revProg = 0; feed(`${nm(d)} ล้ม! เหลือเวลารอช่วย 30 วิ`); if (d.ctl === 'bot') botChat(d, 'มาช่วยหน่อย!'); }
      else { d.state = 'out'; feed(`${nm(d)} ออกจากรอบ`); }
    }
    return true;
  }
  function reviveDog(d, by) {
    d.state = 'alive'; d.hp = 1; d.invulT = 3; d.downT = 0; d.revProg = 0; anim(d, 'revive', 0.5);
    fxBurst(d, 0x8dffb0, 22, 1, 3); sfx('chime', d); float(d, 'ฟื้นแล้ว!', '#8dffb0'); S.tc.revived++;
    if (by && by !== d) { by.stats.revives++; feed(`${nm(by)} ช่วย ${nm(d)} สำเร็จ`); } else feed(`${nm(d)} ฟื้นตัวเองสำเร็จ`);
  }
  const ctxTarget = (d) => ctxTargetFor(d, S.dogs, S.seals, S.chests);
  function channel(d, tgt, dt) {
    if (!tgt) { d.chan = null; return false; }
    d.chan = tgt;
    if (tgt.kind === 'seal') {
      const s = tgt.obj;
      if (s.n >= 1 && !d.coop && s.occ !== d.idx) { d.coop = true; float(s, `ช่วยกันเปิด ×${s.n + 1}`, '#ffd27a', 2.6); }
      s.occ = s.occ ?? d.idx;
      const add = dt / S.sealTime * (ROLES[d.role].id === 'mystic' ? 1.25 : 1);
      s.progress = Math.min(1, s.progress + add); d.stats.seal += add;
      if (s.progress >= 1) {
        s.open = true; s.occ = null; d.chan = null;
        fxBurst(s, 0xffd27a, 40, 1.5, 6); fxRing(s, 0xffd27a, 10, 0.9, 0.5); sfx('chime', s); sfx('sealDone', s); emit('sealOpen', { s: s.i });
        const n = S.seals.filter((x) => x.open).length;
        feed(`จุดอาคม ${s.i + 1} (${s.zone}) ฟื้นพลังแล้ว · ${n}/3`);
        if (n === 3) enterFight(); else banner(`ฟื้นพลังอาคม ${n} / 3`, 1.6);
      }
    } else if (tgt.kind === 'revive') {
      const o = tgt.obj; o.revProg += dt / CFG.REVIVE;
      if (o.revProg >= 1) { reviveDog(o, d); d.chan = null; }
    } else if (tgt.kind === 'chest') {
      const c = tgt.obj; d.chestProg += dt / CFG.CHEST;
      if (d.chestProg >= 1) { d.chestProg = 0; d.chan = null; openChest(d, c); }
    }
    return true;
  }
  function openChest(d, c) {
    c.lid = true; sfx('chest', c);
    if (!d.item) { d.item = c.item; c.item = null; c.opened = true; feed(`${nm(d)} ได้${ITEMS[d.item]}`); return; }
    if (d.ctl === 'bot') return;
    emit('loot', { d: d.idx, c: S.chests.indexOf(c), item: c.item, have: d.item });
  }
  function lootAnswer(d, ci, swap) {
    const c = S.chests[ci]; if (!c || !swap || c.opened || !c.item || dist(c, d) > 3) return;
    const old = d.item; d.item = c.item; c.item = old; feed(`${nm(d)} สลับเป็น${ITEMS[d.item]}`);
  }
  function enterFight() {
    S.phase = 'fight'; banner('พลังอาคมกลับคืน! หมาวัดปราบผีได้แล้ว', 3); sfx('big');
    const g = S.ghost; g.stunT = 1.5; g.antiPending = false; g.antiT = 0;
    fxBurst(g, 0xb48cff, 60, 1.6, 8); fxRing(g, 0xb48cff, 14, 1, 1);
    for (const d of S.dogs) if (d.ctl === 'bot' && d.item === 'bell') useItem(d);
  }

  // ---- movement (host-simulated entities)
  function moveDog(d, dir, mag, dt) {
    let sp = 0;
    if (d.dodgeT > 0) { d.dodgeT -= dt; d.x += d.dodgeDir.x * 14 * dt; d.z += d.dodgeDir.z * 14 * dt; sp = 6; }
    else if (dir) {
      const max = speedOf(d); sp = max * (mag > 0.8 ? 1 : 0.65 * Math.min(1, mag / 0.8));
      d.x += dir.x * sp * dt; d.z += dir.z * sp * dt; d.h = angLerp(d.h, Math.atan2(dir.x, dir.z), 1 - Math.exp(-dt * 12));
    }
    resolve(d, 0.42);
    for (const o of S.dogs) if (o !== d && o.state !== 'out') { const k = dist(o, d); if (k < 0.8 && k > 1e-4) { d.x += (d.x - o.x) / k * (0.8 - k) * 0.5; d.z += (d.z - o.z) / k * (0.8 - k) * 0.5; } }
    d.sp = sp;
  }
  function tickTimers(d, dt) {
    for (const k in d.cd) d.cd[k] = Math.max(0, d.cd[k] - dt);
    for (const k of ['slowT', 'invulT', 'shieldT', 'charmT', 'boostT']) d[k] = Math.max(0, d[k] - dt);
    d.ai.chatT = Math.max(0, d.ai.chatT - dt); d.ai.followT = Math.max(0, d.ai.followT - dt);
    if (d.pendingHit != null) { d.pendingHit -= dt; if (d.pendingHit <= 0) { d.pendingHit = null; resolveAttack(d); } }
  }
  // edge-triggered counters from an input record
  function pressed(e, inp, key) {
    if (!inp || !inp.n) return false;
    if (!e.prev) e.prev = { ...inp.n };
    const v = inp.n[key] || 0, was = e.prev[key] || 0;
    if (v > was) { e.prev[key] = v; return true; }
    if (v < was) e.prev[key] = v;
    return false;
  }
  function handleChat(e, inp, isDog) {
    if (!inp?.chat || !inp.chat.n) return;
    if (e.prevChat == null) e.prevChat = 0; // (was: first message after joining got swallowed)
    if (inp.chat.n <= e.prevChat) return; e.prevChat = inp.chat.n;
    if (!isDog) { const t = GHOST_CHATS[inp.chat.m]; if (t) feed(`👻 ${GHOSTS[S.ghost.type]?.name || 'ผี'}: ${t}`); return; }
    const msg = CHATS[inp.chat.m] || ''; if (!msg) return;
    // dog chat stays inside the dog team
    feed(`${nm(e)}: ${msg}${msg === 'กำลังฟื้นพลังอาคม' && e.chan?.kind === 'seal' ? ` (${e.chan.obj.zone})` : ''}`, 'dogs');
    if (msg === 'มาช่วยหน่อย!' || msg === 'ผีอยู่ตรงนี้!' || msg === 'มารวมตัวกัน') emit('ping', { x: +e.x.toFixed(1), z: +e.z.toFixed(1), d: e.idx, t: msg === 'ผีอยู่ตรงนี้!' ? 'ghost' : 'help' });
    if (msg === 'มาช่วยหน่อย!' || msg === 'มารวมตัวกัน') {
      const bots = S.dogs.filter((b) => b.ctl === 'bot' && alive(b)).sort((a, b) => dist(a, e) - dist(b, e));
      bots.slice(0, msg === 'มารวมตัวกัน' ? 4 : 1).forEach((b) => { b.ai.followT = 10; b.ai.followId = e.idx; feed(`${nm(b)}: กำลังไป!`, 'dogs'); });
    }
  }
  function updateHumanDog(d, dt) {
    const inp = S.inputs[d.id];
    if (inp?.ping?.n && inp.ping.n !== d.prevPing) { d.prevPing = inp.ping.n; emit('ping', { x: inp.ping.x, z: inp.ping.z, d: d.idx, t: 'mark' }); }
    if (inp && inp.loot && inp.loot.n && inp.loot.n !== d.prevLoot) { d.prevLoot = inp.loot.n; lootAnswer(d, inp.loot.c, inp.loot.swap); }
    handleChat(d, inp, true);
    if (d.state === 'down') {
      if (ROLES[d.role].id === 'nurse' && !d.selfRevUsed && inp?.selfRev) { d.revProg += dt / CFG.SELF_REV; if (d.revProg >= 1) { d.selfRevUsed = true; reviveDog(d, d); } }
      return;
    }
    if (!alive(d)) return;
    if (pressed(d, inp, 'atk')) doAttack(d);
    if (pressed(d, inp, 'bark')) doBark(d);
    if (pressed(d, inp, 'dodge')) doDodge(d, inp.dd);
    if (pressed(d, inp, 'skill')) doSkill(d);
    if (pressed(d, inp, 'item')) useItem(d);
    const moving = inp && inp.mag > 0.12;
    if (moving && d.chan) { d.chan = null; d.coop = false; }
    if (inp?.hold && !moving) channel(d, ctxTarget(d), dt); else if (!inp?.hold) { d.chan = null; d.coop = false; d.chestProg = 0; }
    if (d.ctl === 'remote') {
      if (inp && inp.px != null) { d.x = inp.px; d.z = inp.pz; d.h = inp.h; d.sp = d.chan ? 0 : inp.sp; }
    } else moveDog(d, d.chan || !moving ? null : { x: inp.mx, z: inp.mz }, moving ? inp.mag : 0, dt);
  }

  // ---- bots
  function followPath(d, goal, dt, stopAt = 0.5) {
    const ai = d.ai; ai.pathT -= dt;
    if (!ai.goal || dist(ai.goal, goal) > 1.5 || ai.pathT <= 0 || !ai.path.length) { ai.goal = { x: goal.x, z: goal.z }; ai.path = findPath(d, goal); ai.pathT = 0.7 + Math.random() * 0.3; }
    while (ai.path.length && dist(ai.path[0], d) < 0.6) ai.path.shift();
    if (dist(goal, d) <= stopAt) return null;
    const wp = ai.path[0] || goal, dx = wp.x - d.x, dz = wp.z - d.z, l = Math.hypot(dx, dz) || 1;
    return { x: dx / l, z: dz / l, mag: 1 };
  }
  function fleePoint(d) {
    const g = S.ghost; let best = null, bs = -1e9;
    for (const p of [...SPAWNS, ...CHEST_SPOTS, ...HIDES]) {
      const pt = { x: p[0], z: p[1] };
      const s = (p.length === 3 ? 8 : 0) + dist(pt, g) * 1.2 - dist(pt, d) * 0.6 - (((pt.x - d.x) * (g.x - d.x) + (pt.z - d.z) * (g.z - d.z)) > 0 ? 40 : 0);
      if (s > bs) { bs = s; best = pt; }
    }
    return best;
  }
  function updateBot(d, dt) {
    const ai = d.ai, g = S.ghost;
    if (d.state === 'down') {
      if (ROLES[d.role].id === 'nurse' && !d.selfRevUsed && d.downT < CFG.DOWN_WAIT - 2) { d.revProg += dt / CFG.SELF_REV; if (d.revProg >= 1) { d.selfRevUsed = true; reviveDog(d, d); } }
      return;
    }
    if (!alive(d)) return;
    const gd = g.dead || (g.invisT > 0 && dist(d, g) > 3 && S.revealT <= 0) ? 99 : dist(d, g);
    // notice a human ghost only after a moment; a dog busy on a magic point only bolts when it is really close
    if (!g.dead && g.ctl !== 'bot' && gd < 6) ai.aware = (ai.aware || 0) + dt; else if (gd > 8) ai.aware = 0;
    const humanThreat = !g.dead && g.ctl !== 'bot' && gd < (d.chan ? 3.2 : 6) && (ai.aware || 0) > (ai.awareNeed ??= rnd(0.5, 1.1));
    if (gd > 8) ai.awareNeed = undefined;
    const hunted = !g.dead && g.target === d && gd < 9 || humanThreat;
    const role = ROLES[d.role].id;
    // human-like reaction to the ghost's wind-up: a delay, and only sometimes
    const threat = !g.dead && gd < 3.2 && (g.windT > 0 || g.dashT > 0);
    if (threat) {
      if (ai.reactAt == null) { ai.reactAt = S.t + rnd(0.22, 0.55); ai.reactDo = Math.random() < (g.ctl === 'bot' ? [0.2, 0.32, 0.5] : [0.15, 0.26, 0.4])[S.diff ?? 1]; }
      else if (ai.reactDo && S.t >= ai.reactAt) {
        ai.reactDo = false;
        if (d.cd.dodge <= 0 && Math.random() < 0.65) doDodge(d, Math.atan2(d.x - g.x, d.z - g.z) + rnd(-0.8, 0.8));
        else if (d.cd.bark <= 0) doBark(d);
      }
    } else ai.reactAt = null;
    if (hunted && gd < 5) {
      if (d.item === 'charm' || d.item === 'yan') useItem(d);
      if (['soldier', 'runner', 'mystic'].includes(role)) doSkill(d);
      if (d.cd.bark <= 0 && gd < 3.5 && S.phase === 'hunt' && g.windT > 0 && Math.random() < dt * 2) doBark(d);
    }
    if (role === 'nurse' && d.cd.skill <= 0 && S.dogs.some((o) => alive(o) && o.hp < o.maxHp && dist(o, d) < 4.5)) doSkill(d);
    if (d.hp === 1 && d.item === 'water') useItem(d);
    if (role === 'detective' && d.cd.skill <= 0 && gd < 14) doSkill(d);
    if (gd < 12 && !g.dead && Math.random() < dt * 0.15) botChat(d, 'ผีอยู่ตรงนี้!');

    let dir = null, want = null;
    const downed = S.dogs.filter((o) => o !== d && o.state === 'down').sort((a, b) => dist(a, d) - dist(b, d))[0];
    const tryChan = (kind) => { const t = ctxTarget(d); return t && t.kind === kind ? t : null; };
    if (S.phase === 'hunt') {
      const leader = ai.followT > 0 ? S.dogs[ai.followId] : null;
      if (hunted && gd < 7.5) dir = followPath(d, fleePoint(d), dt, 0.3);
      else if (downed && dist(downed, g) > 7) { want = tryChan('revive'); if (!want) dir = followPath(d, downed, dt, 1.2); }
      else if (leader && alive(leader)) dir = followPath(d, leader, dt, 2);
      else {
        if (!d.item) {
          const c = S.chests.filter((c2) => !c2.opened).sort((a, b) => dist(a, d) - dist(b, d))[0];
          if (c && dist(c, d) < 9) { want = tryChan('chest'); if (!want) dir = followPath(d, c, dt, 1.0); }
        }
        if (!want && !dir) {
          const pen = (x) => dist(x, d) + (dist(x, g) < 7 ? 30 : 0) + (x.occ != null && x.occ !== d.idx ? 6 : 0);
          const s = S.seals.filter((x) => !x.open && (x.fd & (1 << d.idx))).sort((a, b) => pen(a) - pen(b))[0];
          const unexplored = SEAL_SPOTS.map((p, k) => ({ x: p[0], z: p[1], k })).filter((p) => !(d.searched ??= new Set()).has(p.k) && !S.seals.some((x) => x.spot === p.k && (x.fd & (1 << d.idx))));
          const explore = !s && unexplored.sort((a, b) => dist(a, d) + (d.idx * 13 % 7) - dist(b, d))[0];
          if (explore) dir = followPath(d, explore, dt, 3);
          else if (s) {
            if (dist(s, d) < 2.0) { want = { kind: 'seal', obj: s }; if (Math.random() < dt * 0.1) botChat(d, `กำลังฟื้นพลังอาคม (${s.zone})`); }
            else dir = followPath(d, s, dt, 1.6);
          } else { const o = S.seals.find((x) => !x.open); if (o) dir = followPath(d, { x: o.x + 3, z: o.z + 2 }, dt, 1.5); }
        }
      }
    } else if (S.phase === 'fight' && !g.dead) {
      if (downed && dist(downed, g) > 5) { want = tryChan('revive'); if (!want) dir = followPath(d, downed, dt, 1.2); }
      else {
        if ((role === 'fighter' || role === 'mystic') && gd < 2.6) doSkill(d);
        if (role === 'soldier' && gd < 4) doSkill(d);
        if (role === 'runner' && gd > 8) doSkill(d);
        if (gd > CFG.DOG_RANGE - 0.1) dir = followPath(d, g, dt, CFG.DOG_RANGE - 0.2);
        else { d.h = angLerp(d.h, Math.atan2(g.x - d.x, g.z - d.z), 0.3); doAttack(d); }
        if (dir && gd < 4) { const side = (d.idx % 2 ? 1 : -1) * 0.5; dir = { x: dir.x - dir.z * side, z: dir.z + dir.x * side, mag: 1 }; const l = Math.hypot(dir.x, dir.z); dir.x /= l; dir.z /= l; }
      }
    }
    if (want && !dir) channel(d, want, dt); else { if (d.chan?.kind === 'seal') d.chan.obj.occ = null; d.chan = null; d.chestProg = 0; }
    ai.stuckT += dt;
    if (ai.stuckT > 1.2) { if (dir && Math.hypot(d.x - ai.lastX, d.z - ai.lastZ) < 0.4) { ai.path = []; ai.pathT = 0; d.x += rnd(-0.5, 0.5); d.z += rnd(-0.5, 0.5); } ai.lastX = d.x; ai.lastZ = d.z; ai.stuckT = 0; }
    moveDog(d, d.chan ? null : dir, dir ? dir.mag : 0, dt);
  }

  // ---- ghost
  function ghostStrike(g) {
    const kind = g.windKind || 'atk'; g.windKind = 'atk'; g.invisT = 0;
    anim(g, 'strike', 0.3); if (kind === 'atk') g.cd.atk = CFG.G_ATK_CD;
    const human = g.ctl !== 'bot' && kind === 'atk';
    if (human) {
      // aim assist for players: turn toward the closest dog in reach and lunge a little
      let best = null, bk = 1e9;
      for (const d of S.dogs) {
        if (!alive(d)) continue;
        const k = dist(d, g); if (k > CFG.G_RANGE_H + 1.4 || (d.hidden && !(d.seenT > 0) && k > 2.5)) continue;
        const da = Math.abs(((Math.atan2(d.x - g.x, d.z - g.z) - g.h + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
        if (da < 1.9 && k < bk) { bk = k; best = d; }
      }
      if (best) {
        g.h = Math.atan2(best.x - g.x, best.z - g.z);
        if (bk > 1.6 && g.ctl !== 'remote') { const step = Math.min(bk - 1.4, 1.0); g.x += Math.sin(g.h) * step; g.z += Math.cos(g.h) * step; gResolve(g); }
      }
    }
    const fx = Math.sin(g.h), fz = Math.cos(g.h), reach = human ? CFG.G_RANGE_H + (g.ctl === 'remote' ? 0.6 : 0.35) : CFG.G_RANGE + 0.35;
    const inShape = (d) => {
      const k = dist(d, g), dx = d.x - g.x, dz = d.z - g.z, along = dx * fx + dz * fz, dot = along / (k || 1);
      if (kind === 'slam') return k < 4.5;
      if (kind === 'line') return along > 0 && along < 6.5 && Math.abs(dx * fz - dz * fx) < 0.9;
      return k < reach && dot > (human ? -0.05 : 0.1);
    };
    if (kind === 'slam') { fxRing(g, 0xff6a5a, 9, 0.6, 0.2); fxBurst(g, 0xffb08a, 30, 0.3, 6); sfx('big'); }
    if (kind === 'line') { fxBurst({ x: g.x + fx * 4, z: g.z + fz * 4 }, 0xffb08a, 16, 1, 3); }
    const victims = S.dogs.filter((d) => alive(d) && inShape(d));
    let hit = false;
    for (const v of victims) if (damageDog(v)) { hit = true; if (v.ctl !== 'remote') { const k = dist(v, g) || 1; v.x += (v.x - g.x) / k * 1.2; v.z += (v.z - g.z) / k * 1.2; resolve(v, 0.42); } }
    if (hit) { g.lastHitT = S.t; g.targetT = 0; sfx('slash', g); if (g.ctl !== 'bot') float(g, `ตีโดน ${victims.length > 1 ? victims.length + ' ตัว' : ''}!`, '#ff9aa4', 3.4); }
    else { sfx('whoosh', g); if (g.ctl !== 'bot') float(g, victims.length ? 'หมากันได้' : 'ตีพลาด (ต้องอยู่ใกล้กว่านี้)', '#c9bedd', 3.4); }
  }
  function ghostScream(g) {
    g.cd.scream = GHOSTS[g.type].c2; g.invisT = 0; anim(g, 'scream', 0.9); sfx('scream', g); fxRing(g, 0xb48cff, 18, 0.9, 1);
    for (const d of S.dogs) if (alive(d) && dist(d, g) < 9) { d.slowT = 3; if (d.chan?.kind === 'seal') d.chan.obj.occ = null; d.chan = null; emit('slow', { d: d.idx }); float(d, 'ช้าลง!', '#9fc8ff', 1.7); }
  }
  function skill1(g, a) {
    const t = GHOSTS[g.type]; if (g.cd.dash > 0 || g.windT > 0 || g.stunT > 0) return;
    if (t.id === 'tailhong') { startDash(g, a); return; }
    g.cd.dash = t.c1;
    if (t.id === 'sambhavesi') { g.invisT = 5; fxBurst(g, 0xdfe8ff, 30, 1.5, 3); float(g, 'หายตัว 5 วิ', '#dfe8ff', 3.4, -1); sfx('vanish', g); }
    if (t.id === 'guardian') { g.traps.push({ x: g.x, z: g.z }); if (g.traps.length > 2) g.traps.shift(); fxRing(g, 0xd8c070, 3, 0.6, 0.1); float(g, `วางกับดัก (${g.traps.length}/2)`, '#d8c070', 3.4, -1); }
    if (t.id === 'pret') { g.h = a; g.windT = 0.6; g.windKind = 'line'; anim(g, 'windup', 0.6); sfx('windup', g); }
  }
  function skill2(g) {
    const t = GHOSTS[g.type]; if (g.cd.scream > 0 || g.windT > 0 || g.stunT > 0) return;
    if (t.id === 'tailhong') { ghostScream(g); return; }
    g.cd.scream = t.c2;
    if (t.id === 'sambhavesi') { g.phaseT = 4; fxRing(g, 0xdfe8ff, 4, 0.5, 1); float(g, 'ทะลุกำแพง 4 วิ', '#dfe8ff', 3.4, -1); }
    if (t.id === 'guardian') { g.seeT = 5; fxRing(g, 0xd8c070, 12, 0.8, 0.5); float(g, 'ตรวจจับรอบกับดัก 5 วิ', '#d8c070', 3.4, -1); }
    if (t.id === 'pret') { g.windT = 0.9; g.windKind = 'slam'; anim(g, 'scream', 0.9); sfx('windup', g); }
  }
  function startDash(g, a) {
    g.cd.dash = GHOSTS[g.type].c1; g.invisT = 0; g.dashT = 0.5; g.dashHit = false; g.dashDir = { x: Math.sin(a), z: Math.cos(a) }; g.h = a;
    anim(g, 'dash', 0.5); fxRing(g, 0xb48cff, 4, 0.4, 1); sfx('whoosh', g);
  }
  function ghostTimers(g, dt) {
    for (const k in g.cd) g.cd[k] = Math.max(0, g.cd[k] - dt);
    g.antiT = Math.max(0, g.antiT - dt);
    g.invisT = Math.max(0, g.invisT - dt); g.seeT = Math.max(0, g.seeT - dt);
    if (g.phaseT > 0) { g.phaseT -= dt; if (g.phaseT <= 0) resolve(g, 0.7); }
    for (const d of S.dogs) {
      d.seenT = Math.max(0, (d.seenT || 0) - dt);
      if (!alive(d)) continue;
      for (let i = g.traps.length - 1; i >= 0; i--) {
        const tr = g.traps[i];
        if (Math.hypot(d.x - tr.x, d.z - tr.z) < 1.1) { g.traps.splice(i, 1); d.slowT = 3; d.seenT = 4; d.chan = null; fxRing(tr, 0xd8c070, 4, 0.5, 0.2); sfx('trap', d); float(d, 'ติดกับดัก!', '#ffd27a'); sfx('bite', d); }
      }
      if (g.seeT > 0 && g.traps.some((tr) => Math.hypot(d.x - tr.x, d.z - tr.z) < 9)) d.seenT = Math.max(d.seenT, 0.4);
    }
    if (g.stunT > 0) { g.stunT -= dt; if (g.stunT <= 0 && g.antiPending) { g.antiPending = false; g.antiT = CFG.ANTI; } }
  }
  function dashContact(g) {
    if (g.dashHit) return;
    for (const d of S.dogs) if (alive(d) && dist(d, g) < 1.4) { if (damageDog(d) || d.invulT > 0) { g.dashHit = true; sfx('bite', g); } break; }
  }
  function updateHumanGhost(g, dt) {
    const inp = S.inputs[g.id];
    handleChat(g, inp, false);
    if (g.dead) return;
    if (g.stunT > 0) { g.sp = 0; if (g.ctl === 'remote' && inp?.px != null) { /* frozen: ignore client motion */ } return; }
    if (g.windT > 0) { g.windT -= dt; if (g.windT <= 0) ghostStrike(g); }
    else if (pressed(g, inp, 'atk') && g.cd.atk <= 0) { const w = GHOSTS[g.type].wind; g.windT = w; g.windKind = 'atk'; anim(g, 'windup', w); sfx('windup', g); }
    if (pressed(g, inp, 'skill')) skill1(g, inp && inp.mag > 0.12 ? Math.atan2(inp.mx, inp.mz) : g.h);
    if (pressed(g, inp, 'bark')) skill2(g);
    if (g.dashT > 0) {
      g.dashT -= dt;
      if (g.ctl !== 'remote') { g.x += g.dashDir.x * 15 * dt; g.z += g.dashDir.z * 15 * dt; gResolve(g); g.sp = 15; }
    }
    if (g.ctl === 'remote') { if (inp && inp.px != null) { g.x = inp.px; g.z = inp.pz; g.h = inp.h; g.sp = inp.sp; } }
    else if (g.dashT <= 0) {
      const moving = inp && inp.mag > 0.12, sp = CFG.RUN * GHOSTS[g.type].spd * (moving && inp.mag > 0.8 ? 1 : 0.65) * (g.windT > 0 ? CFG.G_WIND_MOVE : 1);
      if (moving) { g.x += inp.mx * sp * dt; g.z += inp.mz * sp * dt; g.h = angLerp(g.h, Math.atan2(inp.mx, inp.mz), 1 - Math.exp(-dt * 10)); }
      gResolve(g); g.sp = moving ? sp : 0;
    }
    if (g.dashT > 0) dashContact(g);
    // lure stat: closest dog within 9m counts as being chased
    const near = S.dogs.filter(alive).sort((a, b) => dist(a, g) - dist(b, g))[0];
    if (near && dist(near, g) < 9) near.stats.lure += dt;
  }
  function updateBotGhost(g, dt) {
    if (g.dead) { g.sp = 0; return; }
    if (g.stunT > 0) { g.sp = 0; return; }
    const live = S.dogs.filter(alive);
    g.thinkT -= dt;
    if (g.thinkT <= 0) {
      g.thinkT = P.think; let best = null, bs = 1e9;
      for (const d of live) {
        const k = dist(d, g);
        const sensed = d.seenT > 0 || (d.hidden ? k < 2.5 || S.revealT > 0 : k < 7 || (k < P.sense && los(g, d)) || (d.chan?.kind === 'seal' && k < 26) || S.revealT > 0);
        if (!sensed) continue;
        const tired = d === g.target && g.targetT > 9 ? 18 : 0;
        const s = k - (d.chan ? 14 : 0) - (d.hp === 1 ? 2 : 0) - (d === g.target ? 3 : 0) + (d.invulT > 0 ? 8 : 0) + tired;
        if (s < bs) { bs = s; best = d; }
      }
      if (best !== g.target) g.targetT = 0;
      g.target = best;
    }
    if (g.target && !alive(g.target)) g.target = null;
    if (g.target) { g.targetT += dt; g.target.stats.lure += dt; }
    if (g.dashT > 0) { g.dashT -= dt; g.x += g.dashDir.x * 15 * dt; g.z += g.dashDir.z * 15 * dt; gResolve(g); g.sp = 15; dashContact(g); return; }
    if (g.windT > 0) {
      g.windT -= dt; g.sp = 0;
      if (g.target) g.h = angLerp(g.h, Math.atan2(g.target.x - g.x, g.target.z - g.z), dt * 5);
      if (g.windT <= 0) ghostStrike(g);
      return;
    }
    const near = live.filter((d) => dist(d, g) < 9), T = GHOSTS[g.type].id;
    if (T === 'tailhong' && g.cd.scream <= 0 && (near.length >= 2 || near.some((d) => d.chan))) { ghostScream(g); return; }
    if (T === 'pret' && g.cd.scream <= 0 && (live.filter((d) => dist(d, g) < 4.2).length >= 2 || live.some((d) => d.chan && dist(d, g) < 4))) { skill2(g); return; }
    if (T === 'guardian') {
      const hot = S.seals.filter((x) => !x.open && x.fg).sort((a, b) => dist(a, g) - dist(b, g))[0];
      if (g.cd.dash <= 0 && hot && dist(hot, g) < 3.5 && !g.traps.some((tr) => dist(tr, hot) < 4)) skill1(g, g.h);
      if (g.cd.scream <= 0 && g.traps.length && !g.target) skill2(g);
    }
    if (T === 'sambhavesi' && g.target && g.cd.scream <= 0 && !los(g, g.target) && dist(g, g.target) < 14) skill2(g);
    if (T === 'sambhavesi' && g.target && g.cd.dash <= 0 && dist(g, g.target) > 7) skill1(g, g.h);
    let dir = null;
    const toward = (pt) => { g.pathT -= dt; if (g.pathT <= 0 || !g.path.length) { g.path = findPath(g, pt); g.pathT = 0.45; } while (g.path.length && dist(g.path[0], g) < 0.7) g.path.shift(); const wp = g.path[0] || pt, l = dist(wp, g) || 1; return { x: (wp.x - g.x) / l, z: (wp.z - g.z) / l }; };
    if (g.target) {
      const t = g.target, k = dist(t, g), see = los(g, t);
      if (k < CFG.G_RANGE && g.cd.atk <= 0) { const w = P.windup + (T === 'pret' ? 0.22 : 0); g.windT = w; g.windKind = 'atk'; anim(g, 'windup', w); sfx('windup', g); return; }
      if (T === 'tailhong' && see && k > 4.5 && k < 11 && g.cd.dash <= 0 && Math.random() < P.dashChance * dt * 3) { startDash(g, Math.atan2(t.x - g.x, t.z - g.z)); return; }
      if (T === 'pret' && see && k > 3 && k < 6.3 && g.cd.dash <= 0 && Math.random() < P.dashChance * dt * 3) { skill1(g, Math.atan2(t.x - g.x, t.z - g.z)); return; }
      const direct = see || g.phaseT > 0;
      dir = direct && k < 6 ? { x: (t.x - g.x) / k, z: (t.z - g.z) / k } : toward(t);
    } else {
      const downedDog = S.dogs.find((d) => d.state === 'down');
      if (downedDog && !g.camp) { g.patrol = { x: downedDog.x + rnd(-2.5, 2.5), z: downedDog.z + rnd(-2.5, 2.5) }; g.camp = true; g.path = []; }
      if (!downedDog) g.camp = false;
      const hot = S.seals.filter((s) => !s.open && s.fg).sort((a, b) => b.progress - a.progress)[0];
      if (!g.camp && (!g.patrol || dist(g.patrol, g) < 2)) { g.patrol = hot && Math.random() < 0.6 ? { x: hot.x + rnd(-3, 3), z: hot.z + rnd(-3, 3) } : (() => { const s = Math.random() < 0.5 ? pick(SEAL_SPOTS) : pick(SPAWNS); return { x: s[0] + rnd(-2, 2), z: s[1] + rnd(-2, 2) }; })(); g.path = []; }
      if (g.camp && dist(g.patrol, g) < 1.5) { g.sp = 0; g.camp = false; return; }
      dir = toward(g.patrol);
    }
    const sp = CFG.RUN * GHOSTS[g.type].spd * (g.target ? 1 : 0.6) * (g.phaseT > 0 ? 1.05 : 1);
    if (dir) { g.x += dir.x * sp * dt; g.z += dir.z * sp * dt; g.h = angLerp(g.h, Math.atan2(dir.x, dir.z), 1 - Math.exp(-dt * 8)); }
    gResolve(g); g.sp = dir ? sp : 0;
  }

  function checkEnd() {
    const g = S.ghost;
    if (S.tut) { if (g.hp <= 0 && !g.dead) { g.dead = true; anim(g, 'die', 1); fxBurst(g, 0xd7b8ff, 80, 1.6, 9); sfx('big'); } return; }
    if (g.hp <= 0 && !g.dead) { g.dead = true; anim(g, 'die', 1); fxBurst(g, 0xd7b8ff, 80, 1.6, 9); fxRing(g, 0xffd27a, 20, 1.2, 1); sfx('big'); finish(true, '', 1.8); return; }
    if (S.time <= 0) { finish(false, 'หมดเวลา', 0); return; }
    const anyAlive = S.dogs.some(alive);
    const pendingSelf = S.dogs.some((d) => d.state === 'down' && ROLES[d.role].id === 'nurse' && !d.selfRevUsed);
    if (!anyAlive && !pendingSelf) finish(false, 'ไม่เหลือหมาที่เล่นต่อได้', 1.2);
  }
  function finish(dogsWin, why, delay) {
    S.ended = true; S.endDelay = delay;
    S.result = { dogsWin, why, used: CFG.MATCH - Math.max(0, S.time), ghostHp: S.ghost.hp, seals: S.seals.filter((s) => s.open).length,
      dogs: S.dogs.map((d) => ({ name: d.name, ...d.stats })), ghost: { ...S.ghost.stats } };
  }

  // ---- public
  S.step = (dt) => {
    S.t += dt;
    if (S.ended) { if (S.endDelay > 0) { S.endDelay -= dt; if (S.endDelay <= 0) emit('end', {}); } return; }
    if (S.phase === 'prep') { S.prepT -= dt; if (S.prepT <= 0) { S.phase = 'hunt'; banner('The Hunt · ฟื้นพลังอาคมให้ครบ 3 จุด'); } return; }
    S.time -= dt; S.revealT = Math.max(0, S.revealT - dt);
    for (const d of S.dogs) {
      tickTimers(d, dt);
      if (d.state === 'down') { d.downT -= dt; if (d.downT <= 0) { d.state = 'out'; feed(`${nm(d)} ออกจากรอบ`); } }
      // a remote human who stopped sending for 6s is handed to a bot
      if (d.ctl === 'remote' && S.t - (d.lastIn || 0) > 6 && S.t > 8) { d.ctl = 'bot'; d.wasRemote = true; feed(`${nm(d)} หลุดการเชื่อมต่อ · Bot เล่นแทน`); }
      if (d.ctl === 'bot') updateBot(d, dt); else updateHumanDog(d, dt);
    }
    for (const d of S.dogs) { const was = d.hidden; d.hidden = alive(d) && inHide(d) && d.sp < 3.6 && !d.chan && d.pendingHit == null; if (d.hidden && !was && d.ctl !== 'bot') float(d, 'ซ่อนตัว', '#a6e3a1', 1.6, d.idx); }
    const g = S.ghost;
    ghostTimers(g, dt);
    if (g.ctl === 'remote' && S.t - (g.lastIn || 0) > 6 && S.t > 8) { g.ctl = 'bot'; g.wasRemote = true; feed('ผู้เล่นฝั่งผีหลุด · AI เล่นแทน'); }
    if (g.ctl === 'bot') updateBotGhost(g, dt); else updateHumanGhost(g, dt);
    for (const s of S.seals) { const who = S.dogs.filter((o) => alive(o) && o.chan?.obj === s); s.n = who.length; s.occ = who.length ? who[0].idx : null; }
    // discovery: dogs find a point within 9 m (shared by the team); the ghost finds it up close or hears dogs working on it
    for (const s of S.seals) {
      // each dog has to find a point for themselves (teammates can still tell each other by chat or ping)
      for (const o of S.dogs) if (alive(o) && !(s.fd & (1 << o.idx)) && dist(o, s) < 9) { s.fd |= 1 << o.idx; emit('found', { s: s.i, d: o.idx }); }
      if (!s.fg && !S.ghost.dead && (dist(S.ghost, s) < 9 || (s.n > 0 && dist(S.ghost, s) < 30))) { s.fg = true; float(S.ghost, s.n > 0 ? 'ได้ยินเสียงฟื้นอาคม!' : 'พบจุดอาคม', '#c9a0ff', 3.6, -1); }
    }
    SEAL_SPOTS.forEach((p, k) => { for (const o of S.dogs) if (alive(o) && Math.hypot(o.x - p[0], o.z - p[1]) < 7) (o.searched ??= new Set()).add(k); });
    checkEnd();
  };
  S.setInput = (id, inp) => {
    S.inputs[id] = inp;
    const e = S.dogs.find((d) => d.id === id) || (S.ghost.id === id ? S.ghost : null);
    if (e) {
      e.lastIn = S.t;
      // a player who dropped out and came back takes their seat over from the bot again
      if (e.wasRemote && e.ctl === 'bot') { e.ctl = 'remote'; e.wasRemote = false; feed(e === S.ghost ? "ผู้เล่นฝั่งผีกลับเข้าเกมแล้ว" : `${nm(e)} กลับเข้าเกมแล้ว`); }
    }
  };
  // compact network snapshot
  const r2 = (v) => Math.round(v * 100) / 100;
  S.snapshot = () => ({
    t: r2(S.t), ph: S.phase, pt: r2(S.prepT), tm: r2(S.time), rv: r2(S.revealT), end: S.ended ? 1 : 0, res: S.result,
    d: S.dogs.map((d) => [r2(d.x), r2(d.z), r2(d.h), r2(d.sp), d.hp, d.state, d.chan ? d.chan.kind : '', r2(d.downT), r2(d.revProg), d.item || '',
      r2(d.cd.atk), r2(d.cd.bark), r2(d.cd.dodge), r2(d.cd.skill), d.an, d.ad, d.ac, d.slowT > 0 ? 1 : 0, d.boostT > 0 ? 1 : 0, d.selfRevUsed ? 1 : 0, r2(d.chestProg), d.ctl === 'bot' ? 1 : 0, (d.shieldT > 0 ? 1 : 0) | (d.charmT > 0 ? 2 : 0) | (d.invulT > 0 ? 4 : 0) | (d.hidden ? 8 : 0) | (d.seenT > 0 ? 16 : 0)]),
    g: [r2(S.ghost.x), r2(S.ghost.z), r2(S.ghost.h), r2(S.ghost.sp), r2(S.ghost.hp), r2(S.ghost.stunT), r2(S.ghost.dashT), r2(S.ghost.windT), S.ghost.dead ? 1 : 0,
      r2(S.ghost.cd.atk), r2(S.ghost.cd.dash), r2(S.ghost.cd.scream), S.ghost.an, S.ghost.ad, S.ghost.ac,
      S.ghost.type, r2(S.ghost.invisT), r2(S.ghost.phaseT), S.ghost.windKind, S.ghost.traps.map((t) => [r2(t.x), r2(t.z)]), r2(S.ghost.seeT)],
    s: S.seals.map((s) => [r2(s.progress), s.open ? 1 : 0, s.occ == null ? -1 : s.occ, s.n || 0, (s.fg ? 1 : 0) | (s.fd << 1)]),
    c: S.chests.map((c) => [c.opened ? 1 : 0, c.lid ? 1 : 0]),
    ev: S.ev.slice(-25),
  });
  S.api = { damageDog, stunGhost, enterFight, reviveDog, anim, emit, feed, banner, float, sfx, fxRing, fxBurst };
  S.setup = () => ({ dogs: S.dogs.map((d) => ({ id: d.id, name: d.name, role: d.role })), ghost: { id: S.ghost.id, name: S.ghost.name, type: S.ghost.type, maxHp: S.ghost.maxHp }, chests: S.chests.map((c) => [c.x, c.z, r2(c.rot)]), seals: S.seals.map((x) => [x.x, x.z, x.zone]), map, diff });
  return S;
}
