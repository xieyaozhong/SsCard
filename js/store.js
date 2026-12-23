// 資料儲存
// - 卡片與「教 AI 認識」的特徵放在 IndexedDB（容量比 localStorage 大很多），啟動時載入記憶體，讀取是同步的
// - 舊版存在 localStorage 的卡片會自動搬過來：先複製並核對，下一次啟動確認讀得到，才清掉舊資料
// - 特殊卡用 pxFrom 指向觸發它的卡片圖，不重複儲存圖片
const OLD_KEY = "sscard.cards.v1", NO_KEY = "sscard.counter.v1", MOVED = "sscard.moved.v1";
const DB_NAME = "sscard", DB_VER = 1;

let db = null, CARDS = [], TEACH = [], onError = () => {}, ready = null, mode = "memory";
const byTime = (a, b) => b.createdAt - a.createdAt || (b.no || 0) - (a.no || 0);
export const setStoreError = fn => { onError = fn; };
export const storeMode = () => mode;

const req = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
const done = t => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error || new Error("abort")); });
function open() {
  return new Promise((res, rej) => {
    if (!self.indexedDB) return rej(new Error("no idb"));
    const r = indexedDB.open(DB_NAME, DB_VER), timer = setTimeout(() => rej(new Error("idb timeout")), 6000);
    r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains("cards")) d.createObjectStore("cards", { keyPath: "id" }); if (!d.objectStoreNames.contains("teach")) d.createObjectStore("teach", { keyPath: "id" }); };
    r.onsuccess = () => { clearTimeout(timer); r.result.onversionchange = () => r.result.close(); res(r.result); };
    r.onerror = () => { clearTimeout(timer); rej(r.error); };
    r.onblocked = () => { clearTimeout(timer); rej(new Error("idb blocked")); };
  });
}
const slim = c => { const o = { ...c }; if (o.pxFrom || o.monster || o.art) delete o.px; return o; };
const plain = c => { const o = slim(c); delete o.vec; return o; };   // 存成文字時不帶辨識特徵
function write(name, fn) {
  if (mode === "local") { try { localStorage.setItem(OLD_KEY, JSON.stringify(CARDS.map(plain))); } catch (e) { onError(e); } return; }
  if (!db) return;
  try { const t = db.transaction(name, "readwrite"); fn(t.objectStore(name)); t.onerror = t.onabort = () => onError(t.error); } catch (e) { onError(e); }
}
let artOf = () => "";   // 怪獸卡與徽章的圖片是用程式畫的，不佔儲存空間
// 補上共用的圖片（特殊卡、怪獸卡）
function attach(list) {
  const px = new Map(); for (const c of list) if (c.px) px.set(c.id, c.px);
  for (const c of list) { if (c.monster || c.art) c.px = artOf(c); else if (c.pxFrom && !c.px) c.px = px.get(c.pxFrom) || ""; }
  return list;
}
const readOld = () => { try { return JSON.parse(localStorage.getItem(OLD_KEY)) || []; } catch { return []; } };

export function initStore({ art } = {}) {
  if (art) artOf = art;
  return ready || (ready = (async () => {
    const old = readOld();
    try {
      db = await open(); mode = "idb";
      const t = db.transaction(["cards", "teach"]); let [cards, teach] = await Promise.all([req(t.objectStore("cards").getAll()), req(t.objectStore("teach").getAll())]);
      let moved = null; try { moved = JSON.parse(localStorage.getItem(MOVED)); } catch {}
      if (!cards.length) moved = null;   // 新的儲存區是空的：不管之前有沒有搬過，都從舊資料重新來過
      if (old.length) {
        const have = new Set(cards.map(c => c.id));
        // 第一次搬家：全部；之後只補上搬家後才出現的（例如用舊版頁面又拍了卡）
        const add = old.filter(c => c && c.id && !have.has(c.id) && (!moved || c.createdAt > moved.at));
        if (add.length) { const w = db.transaction("cards", "readwrite"); for (const c of add) w.objectStore("cards").put(c); await done(w); cards = await req(db.transaction("cards").objectStore("cards").getAll()); }
        const now = new Set(cards.map(c => c.id));
        if (moved && moved.checked) { /* 已確認過 */ localStorage.removeItem(OLD_KEY); }
        else if (moved) { if (cards.length >= Math.min(moved.n, 1)) localStorage.setItem(MOVED, JSON.stringify({ ...moved, checked: true })); }
        else if (old.every(c => !c?.id || now.has(c.id))) localStorage.setItem(MOVED, JSON.stringify({ at: Date.now(), n: old.length }));
      }
      CARDS = attach(cards.sort(byTime)); TEACH = teach;
    } catch (e) {
      // 無法使用 IndexedDB（例如某些無痕模式）：退回舊的儲存方式
      console.warn("改用 localStorage", e); db = null; mode = "local"; CARDS = attach(old.sort(byTime));
    }
    return { mode, count: CARDS.length };
  })());
}

// localStorage 滿了：舊卡片都確認在新的儲存區裡，才提早清掉舊資料，讓遊戲進度存得進去
export function freeOld() {
  if (mode !== "idb") return false; const old = readOld(); if (!old.length) return false;
  const have = new Set(CARDS.map(c => c.id)); if (!old.every(c => !c?.id || have.has(c.id))) return false;
  localStorage.removeItem(OLD_KEY); return true;
}
export const loadCards = () => CARDS.slice();
export const cardById = id => CARDS.find(c => c.id === id) || null;
export function nextNo() {
  const n = Math.max(parseInt(localStorage.getItem(NO_KEY), 10) || 0, CARDS.reduce((m, c) => Math.max(m, c.no || 0), 0)) + 1;
  try { localStorage.setItem(NO_KEY, String(n)); } catch {}
  return n;
}
export function addCard(card) {
  if (!card.px) attach([card, ...(card.pxFrom ? [cardById(card.pxFrom)].filter(Boolean) : [])]);
  CARDS.unshift(card); write("cards", s => s.put(slim(card))); return true;
}
export function updateCard(card) {
  const i = CARDS.findIndex(c => c.id === card.id); if (i >= 0) CARDS[i] = card; else CARDS.unshift(card);
  write("cards", s => s.put(slim(card))); return true;
}
export function removeCard(id) {
  const deps = CARDS.filter(c => c.pxFrom === id); for (const c of deps) delete c.pxFrom;   // 圖片來源被刪除：把圖片留給其他特殊卡
  CARDS = CARDS.filter(c => c.id !== id);
  write("cards", s => { for (const c of deps) s.put(slim(c)); s.delete(id); });
}

// ---------- 教 AI 認識 ----------
export const loadTeach = () => TEACH;
export function addTeach(t) { TEACH.push(t); if (db) write("teach", s => s.put(t)); }
export function removeTeach(fn) { const out = TEACH.filter(fn); TEACH = TEACH.filter(t => !fn(t)); if (db) write("teach", s => out.forEach(t => s.delete(t.id))); return out.length; }

// ---------- 備份 ----------
const PLAIN = ["sscard.counter.v1", "sscard.settings.v2", "sscard.lucky.v1", "sscard.player.v1"];
export function exportData() {
  const local = {}; for (const k of PLAIN) { const v = localStorage.getItem(k); if (v !== null) local[k] = v; }
  return { app: "SsCard", v: 1, at: new Date().toISOString(), cards: CARDS.map(plain), teach: TEACH.map(t => ({ ...t, vec: Array.from(t.vec) })), local };
}
// 還原：與現有收藏合併，不會刪除任何卡片
export async function importData(o) {
  if (!o || o.app !== "SsCard" || !Array.isArray(o.cards)) throw new Error("這不是 SsCard 的備份檔");
  const have = new Set(CARDS.map(c => c.id)), okPx = p => !p || /^data:image\/(png|webp|jpeg);base64,[A-Za-z0-9+/=]+$/.test(p);
  const add = o.cards.filter(c => c && typeof c.id === "string" && !have.has(c.id) && c.stats && typeof c.name === "string" && okPx(c.px));
  if (db && add.length) { const w = db.transaction("cards", "readwrite"); for (const c of add) w.objectStore("cards").put(slim(c)); await done(w); }
  CARDS = attach([...CARDS, ...add].sort(byTime));
  for (const t of o.teach || []) if (t && t.id && Array.isArray(t.vec) && !TEACH.some(x => x.id === t.id)) addTeach({ ...t, vec: Int8Array.from(t.vec) });
  if (mode === "local") write("cards", () => {});
  return { added: add.length, local: o.local || {} };
}
export async function storageInfo() {
  let e = {}; try { e = await navigator.storage?.estimate?.() || {}; } catch {}
  return { mode, cards: CARDS.length, usage: e.usage || 0, quota: e.quota || 0 };
}
// 請瀏覽器不要在空間不足時清掉收藏（Firefox 會跳出詢問，所以略過）
export async function keepStorage() { try { if (navigator.storage?.persist && !/firefox/i.test(navigator.userAgent) && !(await navigator.storage.persisted())) await navigator.storage.persist(); } catch {} }
