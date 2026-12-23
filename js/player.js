// 玩家進度：金幣、隊伍、冒險進度、任務、各玩法紀錄（localStorage，很小）
import { dayKey } from "./ui.js?v=13";
import { freeOld } from "./store.js?v=13";
const KEY = "sscard.player.v1";
const fresh = () => ({
  v: 1, coins: 60, name: "", team: [], sound: true, auto: false, fast: false, live: true,
  adv: {}, cheer: {}, tower: { best: 0 }, wins: 0, losses: 0, perfects: 0, bosses: 0, duel: { w: 0, l: 0 },
  hunt: { plays: 0, found: 0, best: {}, clears: 0 }, quiz: { plays: 0, right: 0, best: 0, perfect: 0 }, memo: { plays: 0, best: {} },
  daily: { date: "", tasks: [], bonus: false }, streak: { last: "", n: 0, best: 0 }, missions: 0, cookie: 0, trains: 0, packs: 0, potions: 0, taught: 0, days: 0, seen: {},
});
const merge = (d, s) => { for (const [k, v] of Object.entries(s || {})) d[k] = v && typeof v === "object" && !Array.isArray(v) && d[k] && typeof d[k] === "object" && !Array.isArray(d[k]) ? merge({ ...d[k] }, v) : v; return d; };
const read = () => { try { return merge(fresh(), JSON.parse(localStorage.getItem(KEY))); } catch { return fresh(); } };
export let P = read();
export const reloadPlayer = () => { P = read(); emit(); };
const subs = new Set(); export const onPlayer = f => { subs.add(f); f(P); };
function emit() { subs.forEach(f => f(P)); }
export function save() {
  const put = () => localStorage.setItem(KEY, JSON.stringify(P));
  try { put(); } catch (e) { try { if (freeOld()) put(); else console.warn(e); } catch (e2) { console.warn(e2); } }
  emit();
}
export function addCoins(n) { P.coins = Math.max(0, Math.round(P.coins + n)); save(); }
export function spend(n) { if (P.coins < n) return false; P.coins -= n; save(); return true; }

// 每天第一次開啟：連續登入
export function checkIn(now = new Date()) {
  const today = dayKey(now); if (P.streak.last === today) return null;
  const y = new Date(now); y.setDate(y.getDate() - 1);
  P.streak.n = P.streak.last === dayKey(y) ? P.streak.n + 1 : 1; P.streak.last = today; P.streak.best = Math.max(P.streak.best, P.streak.n); P.days++;
  const gift = 20 + Math.min(6, P.streak.n - 1) * 10 + (P.streak.n % 7 === 0 ? 100 : 0); P.coins += gift; save();
  return { n: P.streak.n, gift };
}
// 冒險進度
export const stars = id => P.adv[id] || 0;
export const totalStars = hard => Object.entries(P.adv).reduce((a, [k, v]) => a + (k.startsWith("H") === !!hard ? v : 0), 0);
export const cleared = hard => Object.keys(P.adv).filter(k => k.startsWith("H") === !!hard).length;
