// 卡片畫面：翻牌、改答案、教 AI、對戰資訊、訓練、分享
import { rarityById, speciesKey, STAT_RANGES } from "./cardgen.js?v=12";
import { aiState } from "./ai.js?v=12";
import { renderCard } from "./render.js?v=12";
import { loadCards, updateCard, removeCard, cardById } from "./store.js?v=12";
import { battleStats, power, skillOf, expNeed, maxLv, gainExp } from "./battle.js?v=12";
import { SPECIES_CAT, RANK, grantSpecials, correct, searchSpecies } from "./collect.js?v=12";
import { dexNoText } from "./dex.js?v=12";
import { icon } from "./art.js?v=12";
import { P, save, spend } from "./player.js?v=12";
import { track } from "./tasks.js?v=12";
import { $, el, btn, fill, toast, dialog, ask, sfx, buzz, emit, reduceMotion, pad } from "./ui.js?v=12";

let current = null, queue = [], closeText = "返回", onClosed = null, flipTimer = 0;
export const cardOpen = () => !$("cardView").classList.contains("hidden");

export function openScanning(img) {
  const c = $("scanImg"); c.width = img.width; c.height = img.height; c.getContext("2d").putImageData(img, 0, 0);
  $("cardView").className = "overlay"; $("scanning").classList.remove("hidden"); $("cardStage").classList.add("hidden"); $("cardInfo").classList.add("hidden");
  $("scanning").querySelector("p").textContent = aiState() === "ready" ? "辨識中…" : "AI 模型下載中…"; $("cardView").scrollTop = 0;
}
export function hideCardView() { $("cardView").classList.add("hidden"); $("rarityBurst").classList.add("hidden"); queue = []; }

// 顯示一張卡；next 是接著要翻開的卡（例如同時解鎖的特殊卡）
export async function showCard(card, { reveal = false, fresh = reveal, next = null, text = null, onClose = undefined } = {}) {
  current = card; if (next) queue = [...next]; if (text) closeText = text; if (onClose !== undefined) onClosed = onClose;
  const view = $("cardView"); view.className = "overlay r-" + card.rarity; $("scanning").classList.add("hidden");
  try { await document.fonts.load("22px Cubic11"); } catch {}
  await renderCard(card, $("cardCanvas")); $("cardStage").classList.remove("hidden");
  const c3 = $("card3d"); c3.style.transform = ""; c3.classList.remove("flip-in"); clearTimeout(flipTimer);
  if (reveal) {
    if (!reduceMotion) { void c3.offsetWidth; c3.classList.add("flip-in"); flipTimer = setTimeout(() => c3.classList.remove("flip-in"), 1050); }   // 瀏覽器沒播動畫時也一定翻回正面
    sfx("flip"); setTimeout(() => sfx(card.rarity), reduceMotion ? 0 : 560);
    const r = rarityById(card.rarity);
    if (RANK[card.rarity] >= 2) setTimeout(() => { const b = $("rarityBurst"); b.replaceChildren(el("span", `${r.id}!`)); b.style.setProperty("--bcol", r.color); b.classList.remove("hidden"); setTimeout(() => b.classList.add("hidden"), 1250); }, 600);
    if (RANK[card.rarity] >= 3) buzz([40, 60, 80]);
  }
  fillInfo(card, reveal, fresh); $("cardInfo").classList.remove("hidden");
  $("btnTakeAll").classList.toggle("hidden", queue.length < 2 || queue.length > MANY); $("btnClose").textContent = nextText(); view.scrollTop = 0;
}
const MANY = 3, nextText = () => (queue.length > MANY ? `看看另外解鎖的 ${queue.length} 張卡` : queue.length ? `翻開下一張 ×${queue.length}` : closeText);
// 一次拿到很多張時，排成一整頁一起翻開
function haul(list, done) {
  const best = [...list].sort((a, b) => RANK[b.rarity] - RANK[a.rarity]), layer = el("div.overlay.stage", { style: { zIndex: 24 } }), close = () => { layer.remove(); emit("cards"); done?.(); };
  layer.append(el("div.stage-in", el("div.st-head", el("h2", `又獲得 ${list.length} 張卡片！`)), el("p.hint", { style: { margin: 0 } }, "點一下可以看卡片的故事，之後也都能在圖鑑找到。"), el("div.dex-grid.haul", best.map((c, i) => { const b = cardItem(c, () => showCard(c, { text: "返回", next: [], onClose: null })); b.style.animationDelay = `${Math.min(i * 60, 1200)}ms`; return b; })), el("div.btn-row", { style: { position: "sticky", bottom: 0, background: "var(--bg)", padding: "8px 0" } }, btn("全部收下", () => { sfx("coin"); close(); }, "primary"))));
  document.body.append(layer); sfx(best[0].rarity);
}

function fillInfo(card, reveal, fresh = reveal) {
  const box = $("reasons"), r = rarityById(card.rarity), key = speciesKey(card), tag = (t, cls = "", style) => el("span", { className: cls, style }, t);
  const tags = [tag(`${r.id}・${r.zh}`, "", { color: r.color })];
  if (card.special) tags.push(tag(`特殊卡・${card.kind}`, fresh ? "new" : "dup"));
  else if (card.monster) { const n = loadCards().filter(c => c.monster === card.monster).length; tags.push(tag(n > 1 ? `重複怪獸・共 ${n} 張` : fresh ? "NEW！新怪獸" : "怪獸卡", n > 1 || !fresh ? "dup" : "new")); }
  else if (key !== "m") {
    if (SPECIES_CAT.has(key) && !queue.length) tags.push(el("span.link", { role: "button", tabIndex: 0, onclick: () => { hideCardView(); onClosed = null; emit("entry", key); } }, `圖鑑 ${dexNoText(key)}`));
    const same = loadCards().filter(c => c.id !== card.id && speciesKey(c) === key);
    tags.push(same.length ? tag(`重複卡・同種共 ${same.length + 1} 張`, "dup") : tag(fresh ? "NEW！新物種" : "此物種唯一一張", fresh ? "new" : "dup"));
    if (card.rarity !== "UR" && same.filter(c => c.rarity === card.rarity).length >= 2) tags.push(tag("可合成！", "canfuse"));
  }
  for (const t of card.reasons || []) tags.push(tag(card.special || card.monster ? t : "+" + t));
  if (queue.length && reveal) tags.push(tag(card.special ? `還有 ×${queue.length}` : `解鎖特殊卡 ×${queue.length}`, "canfuse"));
  box.replaceChildren(...tags);

  // 其他猜測
  const orig = card.orig || { label: card.label, face: card.face, cat: card.cat }, opts = [{ key: "orig", text: orig.face ? "人物" : orig.label?.zh || "謎之物體", score: orig.face ? null : orig.label?.score }];
  for (const g of card.guesses || []) if ((orig.face || g.index !== orig.label?.index) && g.score >= 0.01) opts.push({ key: g.index, text: g.zh, score: g.score, g });
  const isOrig = card.label?.index === orig.label?.index && !!card.face === !!orig.face, custom = !isOrig && !opts.some(o => o.key === card.label?.index);
  const apply = async (guess, back) => { const nx = back ? { ...card, ...card.orig } : correct(card, guess); if (back) updateCard(nx); const got = await grantSpecials(nx, null, new Date(), "relabel"); emit("cards"); queue.push(...got); await showCard(nx); if (!back) toast("記住了！下次拍到很像的東西就會認得"); };
  const chips = opts.slice(0, 6).map(o => { const on = o.key === "orig" ? isOrig : !isOrig && card.label?.index === o.key; return el("button.chip", { type: "button", className: "chip" + (on ? " on" : ""), onclick: () => !on && apply(o.g, o.key === "orig") }, o.text, o.score != null && el("small", `${Math.round(o.score * 100)}%`)); });
  if (custom) chips.push(el("button.chip.on", { type: "button" }, card.face ? "人物" : card.label?.zh || ""));
  chips.push(el("button.chip.teach", { type: "button", onclick: async () => { const g = await askSpecies(); if (g) apply(g); } }, "都不對？教 AI"));
  $("guesses").replaceChildren(...chips); $("guessWrap").classList.toggle("hidden", !!card.special || !!card.monster);
  fillBattle(card);
  const inTeam = P.team.includes(card.id); $("btnTeam").textContent = inTeam ? "離開隊伍" : "加入隊伍";
}

function fillBattle(card) {
  const b = battleStats(card), sk = skillOf(card), lv = card.lv || 1, top = lv >= maxLv(card), need = expNeed(lv), left = Math.max(0, need - (card.exp || 0)), cost = 12 + 5 * lv;
  fill($("battleInfo"),
    el("div.bi-top", el("b", `Lv.${lv}`), el("span", top ? "已達上限" : `上限 ${maxLv(card)}`), el("span.pw", `戰力 ${power(card)}`)),
    el("div.expbar", { title: "經驗值" }, el("i", { style: { width: top ? "100%" : `${Math.round((card.exp || 0) / need * 100)}%` } })),
    el("div", { style: { color: "var(--dim)" } }, `體力 ${b.hp}　攻擊 ${b.atk}　防禦 ${b.def}　速度 ${b.spd}`),
    el("div.bi-skill", el("b", `技能・${sk.name}`), `　${sk.desc}（能量 ${sk.cost}）`),
    !top && el("button.btn.sm", { type: "button", style: { alignSelf: "flex-start" }, onclick: () => train(card, cost, left) }, `訓練升級　${cost} 金幣`));
}
async function train(card, cost, left) {
  if (!spend(cost)) { toast(`金幣不夠，還差 ${cost - P.coins} 枚。拍照、任務和冒險都能賺金幣`); return; }
  gainExp(card, left); P.trains++; save(); updateCard(card); sfx("level"); track("train");
  const got = await grantSpecials(null, null, new Date(), "train"); await renderCard(card, $("cardCanvas")); queue.push(...got); fillInfo(card, false); $("btnClose").textContent = nextText(); toast(`升到 Lv.${card.lv}！`); emit("cards");
}

// 搜尋正確的物種
export function askSpecies(title = "這是什麼？") {
  return new Promise(res => {
    const list = el("div.pick-list"), input = el("input", { type: "search", placeholder: "輸入名稱，例如：珍珠奶茶", autocomplete: "off", ariaLabel: "物種名稱" });
    let box; const draw = () => { const r = searchSpecies(input.value); list.replaceChildren(...(r.length ? r.map(g => el("button", { type: "button", onclick: () => { box.close("x"); res(g); } }, g.zh, el("small", g.catName))) : [el("p.hint", input.value.trim() ? "圖鑑裡沒有這個名稱，換個說法試試" : "選好之後，AI 會記住這個東西長什麼樣子。")])); };
    input.oninput = draw; draw();
    dialog({ title, body: el("div.field", input, list), buttons: [["取消", null, "ghost"]] }).then(v => { if (v !== "x") res(null); }); box = input.closest(".dlg");
  });
}

export function closeCard() {
  if (queue.length > MANY) { const l = queue, done = onClosed; onClosed = null; hideCardView(); haul(l, done); return; }
  if (queue.length) { const next = queue.shift(); showCard(next, { reveal: true }); return; }
  hideCardView(); emit("cards"); const f = onClosed; onClosed = null; f?.();
}
$("btnClose").onclick = closeCard;
$("btnTakeAll").onclick = () => { const n = queue.length; queue = []; toast(`已收下 ${n} 張特殊卡，可以到圖鑑的「特殊卡」查看`); closeCard(); };
$("btnRename").onclick = async () => {
  const input = el("input", { type: "text", maxLength: 12, value: current.name, ariaLabel: "新名字" }), ok = dialog({ title: "幫卡片改名", body: input, buttons: [["取消", false, "ghost"], ["確定", true, "primary"]] });
  input.select(); input.onkeydown = e => { if (e.key === "Enter" && !e.isComposing) input.closest(".dlg").close(true); };
  const v = (await ok) && input.value.trim(); if (!v || v === current.name) return; current = { ...current, name: v.slice(0, 12) }; updateCard(current); await showCard(current); toast("已改名"); emit("cards");
};
$("btnShare").onclick = () => $("cardCanvas").toBlob(async blob => {
  if (!blob || !current) return; const name = `SsCard-No${pad(current.no)}.png`, file = new File([blob], name, { type: "image/png" });
  if (navigator.canShare?.({ files: [file] })) { try { await navigator.share({ files: [file], title: current.name }); return; } catch (e) { if (e.name === "AbortError") return; } }
  download(blob, name); toast("卡片圖片已下載");
}, "image/png");
export function download(blob, name) { const a = el("a", { href: URL.createObjectURL(blob), download: name }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
$("btnDelete").onclick = async () => {
  if (!current || !(await ask("丟棄卡片", `確定丟棄「${current.name}」嗎？丟掉就找不回來了。`, "丟棄", "留著", true))) return;
  removeCard(current.id); P.team = P.team.filter(id => id !== current.id); save(); toast("卡片已丟棄"); emit("cards"); closeCard();
};
$("btnTeam").onclick = () => {
  const id = current.id; if (P.team.includes(id)) { P.team = P.team.filter(x => x !== id); toast("已離開隊伍"); }
  else { P.team = P.team.filter(x => cardById(x)); if (P.team.length >= 3) { const out = P.team.shift(); toast(`換下「${cardById(out)?.name || ""}」，「${current.name}」加入隊伍`); } else toast(`「${current.name}」加入隊伍`); P.team.push(id); }
  save(); sfx("tap"); $("btnTeam").textContent = P.team.includes(id) ? "離開隊伍" : "加入隊伍"; emit("team");
};
// 滑鼠移動時讓卡片微微傾斜、閃卡反光跟著動
$("cardStage").addEventListener("pointermove", e => {
  if (e.pointerType !== "mouse") return; const c3 = $("card3d"); c3.classList.remove("flip-in");
  const r = c3.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5; c3.style.transform = `rotateY(${x * 16}deg) rotateX(${-y * 16}deg)`;
  const foil = c3.querySelector(".foil"); foil.style.setProperty("--fx", `${50 + x * 100}%`); foil.style.setProperty("--fy", `${50 + y * 100}%`);
});
$("cardStage").addEventListener("pointerleave", () => { $("card3d").style.transform = ""; });

// 圖鑑與選單用的小卡片
export function cardItem(card, onclick, extra = "") {
  const r = rarityById(card.rarity), b = el("button.item", { type: "button", onclick, style: { "--bc": r.color } }, el("img", { src: card.px, alt: "", loading: "lazy" }), el("div.nm", card.name), el("div.rt", { style: { color: r.color } }, `${r.id}${card.shiny ? " ✦" : ""}・`, extra || `No.${pad(card.no)}`));
  return b;
}
export { icon, STAT_RANGES };
