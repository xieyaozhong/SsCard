// 每日任務、連續登入、金幣商店
import { EDIBLE, GREEN, VIEW, mulberry32, ELEMENTS } from "./cardgen.js?v=14";
import { isLucky } from "./specials.js?v=14";
import { P, save, addCoins, spend, checkIn } from "./player.js?v=14";
import { packMonster } from "./adventure.js?v=14";
import { icon } from "./art.js?v=14";
import { $, el, btn, toast, dayKey, sfx, emit, on } from "./ui.js?v=14";

const ANIMAL = new Set(["dog", "cat", "mammal", "bird", "fish", "amphib", "reptile", "bug", "sea"]), DAILY = new Set(["home", "kitchen", "stationery", "item", "tech", "toy", "tool"]);
const cat = s => c => s.has(c.card?.cat);
const elToday = () => { const d = new Date(); return ["fire", "water", "wood", "light", "dark", "earth", "wind"][Math.floor((d.getTime() / 60000 - d.getTimezoneOffset()) / 1440) % 7]; };
// 代碼、組別、說明、事件、次數、獎勵、條件
const DEFS = [
  ["shot3", 0, "拍 3 張卡片", "shot", 3, 50], ["new2", 0, "發現 2 種新物種", "new", 2, 60], ["food1", 0, "拍到一種吃的或喝的", "shot", 1, 40, cat(EDIBLE)], ["plant1", 0, "拍到植物或花卉", "shot", 1, 40, cat(GREEN)], ["animal1", 0, "拍到任何動物", "shot", 1, 60, cat(ANIMAL)],
  ["view1", 0, "拍到風景、天空或地標", "shot", 1, 50, cat(VIEW)], ["daily2", 0, "拍 2 張生活用品、文具或 3C", "shot", 2, 40, cat(DAILY)], ["sr1", 0, "拍到一張 SR 以上的卡", "shot", 1, 70, c => ["SR", "SSR", "UR"].includes(c.card?.rarity)], ["el1", 0, () => `拍到一張${ELEMENTS[elToday()].zh}屬性的卡`, "shot", 1, 50, c => c.card?.element === elToday()],
  ["lucky", 0, "拍到今日幸運物", "shot", 1, 100, c => c.card && isLucky(c.card, new Date())],
  ["win2", 1, "贏得 2 場對戰", "win", 2, 60], ["skill5", 1, "在對戰中使用 5 次技能", "skill", 5, 50], ["perf3", 1, "打出 3 次完美時機", "perfect", 3, 50], ["catch1", 1, "收服 1 隻怪獸", "catch", 1, 60], ["floor3", 1, "在無盡塔往上爬 3 層", "floor", 3, 60], ["train2", 1, "訓練卡片 2 次", "train", 2, 40],
  ["hunt1", 2, "完成 1 次限時尋寶", "hunt", 1, 60], ["found4", 2, "在尋寶中找到 4 樣東西", "found", 4, 60], ["quiz5", 2, "猜謎答對 5 題", "right", 5, 50], ["memo1", 2, "完成 1 次翻牌記憶", "memo", 1, 40], ["quiz8", 2, "猜謎答對 8 題", "right", 8, 70],
].map(([id, g, text, ev, n, coins, test]) => ({ id, g, get text() { return typeof text === "function" ? text() : text; }, ev, n, coins, test }));
const def = id => DEFS.find(d => d.id === id);

export function ensureDaily(now = new Date()) {
  const today = dayKey(now); if (P.daily.date === today) return;
  const r = mulberry32([...today].reduce((a, c) => (a * 33 + c.charCodeAt(0)) | 0, 5381)), pick = g => { const l = DEFS.filter(d => d.g === g); return l[Math.floor(r() * l.length)]; };
  P.daily = { date: today, bonus: false, tasks: [0, 1, 2].map(g => ({ id: pick(g).id, n: 0, got: false })) }; save();
}
// 記錄玩家做了什麼，推進每日任務
export function track(ev, ctx = {}, n = 1) {
  ensureDaily(); let hit = false;
  for (const t of P.daily.tasks) { const d = def(t.id); if (!d || d.ev !== ev || t.n >= d.n || (d.test && !d.test(ctx))) continue; t.n = Math.min(d.n, t.n + n); hit = true; if (t.n >= d.n) setTimeout(() => toast(`任務完成：${d.text}！到「任務」領獎`), 900); }
  if (hit) { save(); emit("tasks"); }
}
export const claimable = () => P.daily.date === dayKey() && (P.daily.tasks.some(t => !t.got && t.n >= (def(t.id)?.n || 99)) || (P.daily.tasks.every(t => t.got) && !P.daily.bonus));
export const taskList = () => { ensureDaily(); return P.daily.tasks.map(t => ({ ...t, d: def(t.id) })).filter(t => t.d); };

let api = {};   // 由 main.js 提供：openPack、useShiny、grant
export const setShopApi = a => { api = a; };
const PRICE = { pack: 100, shiny: 300, cookie: 80 };

export function renderTasks(root = $("pgTask")) {
  ensureDaily(); const list = taskList(), all = list.every(t => t.got);
  const claim = async (t, d) => { const s = P.daily.tasks.find(x => x.id === t.id); if (s.got) return; s.got = true; P.missions++; addCoins(d.coins); sfx("coin"); toast(`獲得 ${d.coins} 金幣`); renderTasks(); emit("tasks"); await api.grant?.("mission"); };
  const row = (text, n, max, coins, got, fn) => el("div.task", { className: "task" + (got ? " done" : "") }, el("div", text, el("small", `　${Math.min(n, max)}/${max}`)), el("div.bar", el("i", { style: { width: `${Math.min(1, n / max) * 100}%` } })), btn(got ? "已領取" : `${coins} 金幣`, fn, got || n < max ? "sm" : "sm primary"));
  const rows = list.map(t => { const r = row(t.d.text, t.n, t.d.n, t.d.coins, t.got, () => claim(t, t.d)); r.querySelector("button").disabled = t.got || t.n < t.d.n; return r; });
  const bonus = row("三個任務都完成：100 金幣＋怪獸卡包", list.filter(t => t.got).length, 3, 100, P.daily.bonus, async () => { if (P.daily.bonus) return; P.daily.bonus = true; addCoins(100); emit("tasks"); renderTasks(); await api.openPack?.(true); }); bonus.querySelector("button").disabled = !all || P.daily.bonus; if (all && !P.daily.bonus) bonus.querySelector("button").textContent = "領取";
  const n = P.streak.n, base = n ? Math.floor((n - 1) / 7) * 7 : 0;
  const streak = el("div.streak", Array.from({ length: 7 }, (_, i) => { const d = base + i + 1, on = d <= n; return el("div", { className: (on ? "on" : "") + (i === 6 ? " big" : "") }, icon("flame", 24), `${d} 天`); }));
  const item = (ic, color, name, text, price, fn, label) => el("div", { style: { "--mc": color } }, icon(ic, 40), el("div", name, el("small", text)), (() => { const b = btn("", fn, "sm"); b.append(icon("coin", 16), label || String(price)); b.disabled = P.coins < price || label === "生效中"; return b; })());
  root.replaceChildren(
    el("h2.sec", "今日任務", el("small", "每天午夜更新")), ...rows, bonus,
    el("h2.sec", "連續登入", el("small", `最長 ${P.streak.best} 天`)), streak,
    el("h2.sec", "金幣商店"), el("div.shop",
      item("gift", "#ff5fa2", "怪獸卡包", "打開會跳出一隻怪獸，運氣好會遇到最終型態或異色", PRICE.pack, async () => { if (!spend(PRICE.pack)) return; renderTasks(); await api.openPack?.(false); }),
      item("cookie", "#e0a15a", "幸運餅乾", "下一張拍到的卡，稀有度提升一階", PRICE.cookie, () => { if (P.cookie || !spend(PRICE.cookie)) return; P.cookie = 1; save(); sfx("coin"); toast("吃下幸運餅乾！下一張卡的稀有度會提升"); renderTasks(); }, P.cookie ? "生效中" : ""),
      item("flask", "#8f7bff", "異色藥水", "選一張卡，把它變成 ✦異色卡", PRICE.shiny, async () => { const done = await api.useShiny?.(PRICE.shiny); if (done) renderTasks(); })),
    el("p.hint", "金幣可以從拍照、任務、冒險和小遊戲獲得，也能在卡片頁面用來訓練升級。"));
}
export function renderPeek() {
  const list = taskList(), box = $("missionPeek"); box.replaceChildren(el("span.t", claimable() ? "今日任務・有獎勵可以領！" : "今日任務"), ...list.map(t => el("span.row", { className: "row" + (t.n >= t.d.n ? " ok" : "") }, el("span", t.d.text), el("span", t.got ? "已領取" : `${t.n}/${t.d.n}`))));
}
on("tasks", renderPeek);
export { checkIn, packMonster };
