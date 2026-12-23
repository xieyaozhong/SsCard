// 收藏相關的共用邏輯：物種統計、給獎勵（特殊卡、怪獸卡、金幣）、教 AI 認識
import { SPECIES_KEYS, categoryOf, zhName, enNameOf, canonIndex } from "./ai.js?v=13";
import { RARITIES, CATS, speciesKey, relabel } from "./cardgen.js?v=13";
import { checkSpecials, makeSpecialCard, collectionStats, setProgress } from "./specials.js?v=13";
import { loadCards, addCard, updateCard, nextNo, loadTeach, addTeach, removeTeach } from "./store.js?v=13";
import { monsterPx, makeMonsterCard, monsterById } from "./monsters.js?v=13";
import { emblemPx } from "./art.js?v=13";
import { loadImage } from "./render.js?v=13";
import { P, save } from "./player.js?v=13";
import { newId, emit } from "./ui.js?v=13";

export const RANK = Object.fromEntries(RARITIES.map((r, i) => [r.id, i]));
export const byRank = (a, b) => RANK[b.rarity] - RANK[a.rarity] || (b.lv || 1) - (a.lv || 1) || b.createdAt - a.createdAt;
export const SPECIES_CAT = new Map(SPECIES_KEYS.map(k => [k, k === "p" ? "person" : categoryOf(+k)]));
export const CAT_TOTAL = {};
for (const c of SPECIES_CAT.values()) CAT_TOTAL[c] = (CAT_TOTAL[c] || 0) + 1;

export function groupBySpecies(cards = loadCards()) {
  const map = new Map();
  for (const c of cards) { const k = speciesKey(c); if (!SPECIES_CAT.has(k)) continue; if (!map.has(k)) map.set(k, []); map.get(k).push(c); }
  return map;
}
export const discoveredCount = () => groupBySpecies().size;
export const hasSpecies = k => loadCards().some(c => speciesKey(c) === String(k));

// 程式畫的卡面：怪獸、徽章（mon:id 或 mon:id:s 是怪獸圖，其他是圖示）
export function artOf(c) {
  if (c.monster) return monsterPx(c.monster, { shiny: c.shiny, bg: true });
  if (c.art?.startsWith("mon:")) { const [, id, s] = c.art.split(":"); return monsterPx(id, { shiny: !!s, bg: true }); }
  return c.art ? emblemPx(c.art) : c.px || "";
}

async function collage(pxList) {
  const n = Math.ceil(Math.sqrt(pxList.length)), T = 64, c = document.createElement("canvas"); c.width = c.height = n * T;
  const x = c.getContext("2d"); x.imageSmoothingEnabled = false; x.fillStyle = "#0e0f1f"; x.fillRect(0, 0, n * T, n * T);
  const imgs = await Promise.all(pxList.map(loadImage)), rows = Math.ceil(imgs.length / n), oy = Math.floor((n - rows) * T / 2);
  imgs.forEach((im, i) => { const row = Math.floor(i / n), inRow = Math.min(n, imgs.length - row * n), ox = Math.floor((n - inRow) * T / 2); x.drawImage(im, ox + (i % n) * T, oy + row * T, T, T); });
  return c.toDataURL("image/png");
}
// 檢查並發放特殊卡，回傳這次拿到的卡片
export async function grantSpecials(base, analysis, date, event, info = null) {
  const cards = loadCards(), out = [];
  for (const def of checkSpecials({ card: base, a: analysis, date, cards, speciesKey, event, P, info })) {
    let px = null;
    if (def.set) {   // 組合卡：把組合裡每一種的最佳卡拼成一張圖
      try {
        const stats = collectionStats(cards, speciesKey), groups = groupBySpecies(cards), keys = setProgress(def.set, stats).flatMap(p => (p.key ? [p.key] : p.keys || []));
        const list = keys.map(k => (groups.get(k) || []).sort(byRank)[0]?.px).filter(Boolean).slice(0, 9); if (list.length) px = await collage(list);
      } catch (e) { console.warn(e); }
    }
    const src = base || cards.find(c => c.px && !c.special) || null;
    if (!def.art && !px && !src) continue;
    const sp = { id: newId(), no: nextNo(), createdAt: date.getTime() + 1, ...makeSpecialCard(def, src, date, px) };
    if (def.art) sp.px = artOf(sp); else if (!px && src.id) sp.pxFrom = src.pxFrom || src.id;   // 共用觸發卡的圖片
    addCard(sp); out.push(sp);
  }
  if (out.length) emit("cards"); return out;
}
// 得到一張怪獸卡
export function grantMonster(id, { shiny = false, from = "", lv = 1 } = {}) {
  const c = { id: newId(), no: nextNo(), createdAt: Date.now(), ...makeMonsterCard(id, new Date(), { shiny, from }), lv, exp: 0 };
  c.px = artOf(c); addCard(c); emit("cards"); return c;
}
export const ownsMonster = id => loadCards().some(c => c.monster === id);
export const monsterCount = () => new Set(loadCards().filter(c => c.monster && !c.monster.startsWith("boss_")).map(c => c.monster)).size;

// ---------- 教 AI 認識 ----------
// 把這張照片的特徵和正確答案記下來，下次拍到很像的東西就會認得
export const packVec = v => (v ? Int8Array.from(v, x => Math.max(-127, Math.min(127, Math.round(x * 400)))) : null);
function cosine(a, b) { let s = 0, p = 0, q = 0; for (let i = 0; i < a.length; i++) { s += a[i] * b[i]; p += a[i] * a[i]; q += b[i] * b[i]; } return s / (Math.sqrt(p * q) || 1); }
export function teach(card, k) {
  removeTeach(t => t.id === card.id); if (!card.vec) return false;
  addTeach({ id: card.id, k: String(k), vec: card.vec, at: Date.now() }); P.taught++; save(); return true;
}
const SAME = 0.88, NEAR = 0.82;
// 用教過的例子修正辨識結果
export function recall(ai) {
  const mem = loadTeach(); if (!ai.vec || !mem.length) return ai;
  let best = null; for (const t of mem) { const c = cosine(ai.vec, t.vec); if (!best || c > best.c) best = { c, k: t.k }; }
  if (!best || best.c < NEAR) return ai;
  if (best.k === "p") return best.c >= SAME ? { ...ai, face: ai.face || { score: 1, area: 0.1, by: "teach" }, taught: true } : ai;
  const i = canonIndex(+best.k), item = { index: i, zh: zhName(i), en: enNameOf(i), cat: categoryOf(i) }, rest = ai.top.filter(t => t.index !== i), old = ai.top.find(t => t.index === i)?.score || 0;
  if (best.c >= SAME) { const s = Math.min(0.99, Math.max(old, 0.7 + (best.c - SAME) * 2.4)); return { ...ai, face: null, taught: true, top: [{ ...item, score: s }, ...rest.map(t => ({ ...t, score: t.score * (1 - s) }))] }; }
  const s = Math.max(old, (ai.top[0]?.score || 0) * 0.9, 0.1); return { ...ai, top: [...rest, { ...item, score: s }].sort((a, b) => b.score - a.score) };
}
// 改選答案：更新卡片並記住
export function correct(card, guess, teachIt = true) {
  const next = relabel(card, guess, new Date(card.createdAt)); updateCard(next);
  if (teachIt) teach(card, guess.index); emit("cards"); return next;
}
// 依中英文名稱搜尋物種
export function searchSpecies(q, limit = 40) {
  q = q.trim().toLowerCase(); if (!q) return [];
  const out = []; for (const k of SPECIES_KEYS) { const zh = k === "p" ? "人物" : zhName(+k), en = k === "p" ? "person human" : enNameOf(+k).toLowerCase(), i = zh.indexOf(q), j = en.indexOf(q); if (i < 0 && j < 0) continue; out.push([zh === q ? -2 : i === 0 ? -1 : 0, zh.length, k, zh]); }
  return out.sort((a, b) => a[0] - b[0] || a[1] - b[1]).slice(0, limit).map(([, , k, zh]) => ({ index: k === "p" ? "p" : +k, zh, cat: SPECIES_CAT.get(k), catName: CATS[SPECIES_CAT.get(k)], score: 1 }));
}
export { monsterById };
