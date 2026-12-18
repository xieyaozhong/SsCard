// 卡片收藏（存在瀏覽器 localStorage）
const KEY = "sscard.cards.v1";
const NO_KEY = "sscard.counter.v1";

export function loadCards() {
  try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch { return []; }
}
function saveAll(cards) {
  try { localStorage.setItem(KEY, JSON.stringify(cards)); return true; }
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
  saveAll(loadCards().filter(c => c.id !== id));
}
