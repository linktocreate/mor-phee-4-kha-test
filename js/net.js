// Online rooms over Firebase Realtime Database (free Spark plan).
// '#fakenet' swaps Firebase for an in-browser channel so several tabs can be tested offline.
export const firebaseConfig = {
  apiKey: 'AIzaSyARGFZ8oSl4EhydXFMAMI6CdkALfK_-fLc',
  authDomain: 'mor-phee-4-kha.firebaseapp.com',
  databaseURL: 'https://mor-phee-4-kha-default-rtdb.asia-southeast1.firebasedatabase.app',
  projectId: 'mor-phee-4-kha',
  storageBucket: 'mor-phee-4-kha.firebasestorage.app',
  messagingSenderId: '503507421988',
  appId: '1:503507421988:web:37da75cda60ea717a181b1',
};

export function myId() {
  if (location.hash === '#fakenet') return 'p' + Math.random().toString(36).slice(2, 10); // tabs/iframes in one test browser
  let id = null;
  // kept in localStorage so a player who closes the app can come back into the same match
  try { id = localStorage.getItem('m4k-id') || sessionStorage.getItem('m4k-id'); } catch (e) {}
  if (!id) id = 'p' + Math.random().toString(36).slice(2, 10);
  try { localStorage.setItem('m4k-id', id); } catch (e) {}
  return id;
}

// ---- minimal path store API: set, update, remove, on(path, cb) -> off, onDisconnectRemove
async function firebaseStore() {
  const db = await import('./fb.js?v=1797241747'); // Firebase SDK 12.19 bundled locally (no extra CDN)
  const a = db.initializeApp(firebaseConfig);
  const d = db.getDatabase(a);
  const R = (p) => db.ref(d, p);
  return {
    set: (p, v) => db.set(R(p), v),
    update: (p, v) => db.update(R(p), v),
    remove: (p) => db.remove(R(p)),
    get: async (p) => (await db.get(R(p))).val(),
    on: (p, cb) => db.onValue(R(p), (s) => cb(s.val())),
    onDisconnectRemove: (p) => db.onDisconnect(R(p)).remove(),
    onConn: (cb) => db.onValue(R('.info/connected'), (s) => cb(!!s.val())),
  };
}
function fakeStore() {
  const bc = new BroadcastChannel('m4k-fake');
  const data = {}; const subs = [];
  const getP = (p) => p.split('/').filter(Boolean).reduce((o, k) => (o == null ? undefined : o[k]), data);
  const setP = (p, v) => {
    const ks = p.split('/').filter(Boolean); let o = data;
    for (let i = 0; i < ks.length - 1; i++) { if (typeof o[ks[i]] !== 'object' || o[ks[i]] === null) o[ks[i]] = {}; o = o[ks[i]]; }
    if (v === null || v === undefined) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = JSON.parse(JSON.stringify(v));
  };
  const fire = (p) => { for (const s of subs) if (p.startsWith(s.p) || s.p.startsWith(p)) s.cb(JSON.parse(JSON.stringify(getP(s.p) ?? null))); };
  bc.onmessage = (e) => { const { op, p, v } = e.data; if (op === 'set') setP(p, v); if (op === 'update') for (const k in v) setP(p + '/' + k, v[k]); if (op === 'sync') { bc.postMessage({ op: 'state', v: data }); return; } if (op === 'state') { Object.assign(data, e.data.v); for (const s of subs) s.cb(getP(s.p) ?? null); return; } fire(p); };
  bc.postMessage({ op: 'sync' });
  const send = (op, p, v) => { bc.postMessage({ op, p, v }); if (op === 'set') setP(p, v); if (op === 'update') for (const k in v) setP(p + '/' + k, v[k]); fire(p); };
  return {
    set: async (p, v) => send('set', p, v), update: async (p, v) => send('update', p, v), remove: async (p) => send('set', p, null),
    get: async (p) => getP(p) ?? null,
    on: (p, cb) => { const s = { p, cb }; subs.push(s); setTimeout(() => cb(getP(p) ?? null), 0); return () => subs.splice(subs.indexOf(s), 1); },
    onDisconnectRemove: () => {},
    onConn: (cb) => { setTimeout(() => cb(true), 0); return () => {}; },
  };
}
let storeP = null;
export function getStore() {
  if (!storeP) storeP = (location.hash === '#fakenet' ? new Promise((r) => { const st = fakeStore(); setTimeout(() => r(st), 400); }) : firebaseStore());
  return storeP;
}

const CODE_CH = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export async function createRoom(me) {
  const st = await getStore();
  let code;
  for (let i = 0; i < 6; i++) { code = Array.from({ length: 4 }, () => CODE_CH[(Math.random() * CODE_CH.length) | 0]).join(''); if (!(await st.get(`rooms/${code}/meta`))) break; }
  await st.set(`rooms/${code}`, { meta: { host: me.id, state: 'lobby', created: Date.now(), diff: 1 }, players: { [me.id]: me } });
  st.onDisconnectRemove(`rooms/${code}`);
  await st.set(`lobbies/${code}`, { n: 1, t: Date.now() }).catch(() => {});
  st.onDisconnectRemove(`lobbies/${code}`);
  return code;
}
export async function joinRoom(code, me) {
  const st = await getStore();
  const meta = await st.get(`rooms/${code}/meta`);
  if (!meta) throw new Error('ไม่พบห้องนี้');
  if (meta.state !== 'lobby') {
    // rejoin a match in progress if this player has a seat in it
    const setup = await st.get(`rooms/${code}/setup`);
    const dog = setup?.dogs?.find((d) => d.id === me.id), gh = setup?.ghost?.id === me.id ? setup.ghost : null;
    if (!dog && !gh) throw new Error('ห้องนี้เริ่มเกมไปแล้ว');
    const back = { ...me, side: gh ? 'ghost' : 'dog', role: dog ? dog.role : 0, gtype: gh ? gh.type || 0 : 0, t: me.t || Date.now() };
    await st.set(`rooms/${code}/players/${me.id}`, back);
    st.onDisconnectRemove(`rooms/${code}/players/${me.id}`);
    return { ...meta, rejoin: true };
  }
  const players = (await st.get(`rooms/${code}/players`)) || {};
  if (Object.keys(players).length >= 5 && !players[me.id]) throw new Error('ห้องเต็มแล้ว (5 คน)');
  await st.set(`rooms/${code}/players/${me.id}`, me);
  st.onDisconnectRemove(`rooms/${code}/players/${me.id}`);
  return meta;
}
// quick match: an open room that is still in its lobby, else null
export async function findOpenRoom() {
  const st = await getStore();
  const all = (await st.get('lobbies').catch(() => null)) || {};
  const now = Date.now();
  const open = Object.entries(all).filter(([, v]) => v && v.n < 5 && now - v.t < 30 * 60 * 1000).sort((a, b) => b[1].n - a[1].n);
  return open.length ? open[0][0] : null;
}
export async function room(code) {
  const st = await getStore();
  const base = `rooms/${code}`;
  return {
    setMe: (id, patch) => st.update(`${base}/players/${id}`, patch),
    putMe: (id, v) => { st.onDisconnectRemove(`${base}/players/${id}`); return st.set(`${base}/players/${id}`, v); },
    getSetup: () => st.get(`${base}/setup`),
    getMeta: () => st.get(`${base}/meta`),
    onConn: (cb) => st.onConn(cb),
    setMeta: (patch) => st.update(`${base}/meta`, patch),
    leave: (id) => st.remove(`${base}/players/${id}`),
    close: () => Promise.all([st.remove(base), st.remove(`lobbies/${code}`).catch(() => {})]),
    setLobby: (v) => (v ? st.set(`lobbies/${code}`, v) : st.remove(`lobbies/${code}`)).catch(() => {}),
    onPlayers: (cb) => st.on(`${base}/players`, (v) => cb(v || {})),
    onMeta: (cb) => st.on(`${base}/meta`, cb),
    setSetup: (v) => st.set(`${base}/setup`, v),
    onSetup: (cb) => st.on(`${base}/setup`, cb),
    sendInput: (id, v) => st.set(`${base}/in/${id}`, v),
    onInputs: (cb) => st.on(`${base}/in`, (v) => cb(v || {})),
    sendSnap: (v) => st.set(`${base}/snap`, v),
    onSnap: (cb) => st.on(`${base}/snap`, cb),
  };
}
