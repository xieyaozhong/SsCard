// 卡片收藏（存在瀏覽器 localStorage）
// 特殊卡用 pxFrom 指向觸發它的卡片圖，不重複儲存圖片，節省空間
const KEY = "sscard.cards.v1";
const NO_KEY = "sscard.counter.v1";

export function loadCards() {
  let cards;
  try { cards = JSON.parse(localStorage.getItem(KEY)) || []; } catch { cards = []; }
  const pxById = new Map();
  for (const c of cards) if (c.px) pxById.set(c.id, c.px);
  for (const c of cards) if (c.pxFrom && !c.px) c.px = pxById.get(c.pxFrom) || "";
  return cards;
}
function saveAll(cards) {
  const slim = cards.map(c => (c.pxFrom ? { ...c, px: undefined } : c));
  try { localStorage.setItem(KEY, JSON.stringify(slim)); return true; }
  catch (e) { console.warn(e); return false; }
}
export function nextNo() {
  const n = (parseInt(localStorage.getItem(NO_KEY), 10) || 0) + 1;
  try { localStorage.setItem(NO_KEY, String(n)); } catch {}
  return n;
}
export function addCard(card) {
  const cards = loadCards();
  cards.unshift(card);
  return saveAll(cards);
}
export function updateCard(card) {
  const cards = loadCards();
  const i = cards.findIndex(c => c.id === card.id);
  if (i >= 0) cards[i] = card; else cards.unshift(card);
  return saveAll(cards);
}
export function removeCard(id) {
  const cards = loadCards();
  // 被刪除的卡如果是其他特殊卡的圖片來源，先把圖片複製過去
  for (const c of cards) if (c.pxFrom === id) { delete c.pxFrom; }
  saveAll(cards.filter(c => c.id !== id));
}
export function storageUsage() {
  try { return (localStorage.getItem(KEY) || "").length * 2; } catch { return 0; }
}
