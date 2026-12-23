// 進入點：啟動資料、分頁導覽、相機與即時辨識、商店動作
import { initAI, onAI, aiState, canonIndex } from "./ai.js?v=14";
import { hueShift, imageDataToDataURL } from "./pixel.js?v=14";
import { luckyOf } from "./specials.js?v=14";
import { likeKeys } from "./targets.js?v=14";
import { initStore, setStoreError, loadCards, updateCard, storeMode, keepStorage } from "./store.js?v=14";
import { settings, updateStyleText, openStyle, startCamera, pauseCamera, flipCamera, setLook, stableLabel } from "./camera.js?v=14";
import { shutter, fromFile, updateLucky } from "./capture.js?v=14";
import { artOf, hasSpecies, grantMonster, grantSpecials } from "./collect.js?v=14";
import { renderDex, closeEntry, goDexTab } from "./dexview.js?v=14";
import { showCard, cardOpen, closeCard } from "./cardview.js?v=14";
import { renderPlay, pickCards } from "./play.js?v=14";
import { checkDuelLink } from "./games.js?v=14";
import { renderTasks, renderPeek, claimable, setShopApi, checkIn, packMonster, ensureDaily, track } from "./tasks.js?v=14";
import { renderMe } from "./me.js?v=14";
import { P, save, spend, onPlayer } from "./player.js?v=14";
import { loadImage } from "./render.js?v=14";
import { icon } from "./art.js?v=14";
import { $, el, toast, dialog, sfx, setSound, on, emit } from "./ui.js?v=14";

const PAGES = [["pgCam", "camera", "拍照", "像素相機"], ["pgDex", "book", "圖鑑", "卡片圖鑑"], ["pgPlay", "sword", "遊玩", "冒險與遊戲"], ["pgTask", "task", "任務", "任務與商店"], ["pgMe", "user", "我的", "紀錄與設定"]];
let page = "pgCam";

document.querySelectorAll("[data-icon]").forEach(n => n.append(icon(n.dataset.icon, n.closest(".style-row") ? 22 : 30)));
$("coinIcon").append(icon("coin", 18));
$("nav").append(...PAGES.map(([id, ic, zh]) => el("button", { type: "button", id: "nav-" + id, onclick: () => { sfx("tap"); go(id); } }, icon(ic, 26), zh)));

export function go(id) {
  if (page === id && id !== "pgCam") window.scrollTo({ top: 0 });
  page = id; for (const [p, , , name] of PAGES) { $(p).classList.toggle("hidden", p !== id); const b = $("nav-" + p); b.classList.toggle("on", p === id); if (p === id) { b.setAttribute("aria-current", "page"); $("pageName").textContent = name; } else b.removeAttribute("aria-current"); }
  window.scrollTo({ top: 0 });
  if (id === "pgCam") { openCam(); renderPeek(); } else { setLook(null); $("liveTag").classList.add("hidden"); pauseCamera(); }
  if (id === "pgDex") { closeEntry(); renderDex(); } if (id === "pgPlay") renderPlay(); if (id === "pgTask") renderTasks(); if (id === "pgMe") renderMe();
}
on("go", go); on("monsters", () => { goDexTab("monster"); go("pgDex"); });

// ---------- 相機頁 ----------
function openCam() {
  $("liveTag").classList.add("hidden");
  startCamera($("live"), (msg, retry) => { $("camMsg").classList.toggle("hidden", !msg); if (msg) { $("camMsgText").textContent = msg; $("btnRetryCam").classList.toggle("hidden", !retry); $("liveTag").classList.add("hidden"); } });
  setLook(settings.look === false ? null : showLook);
}
on("camera", () => { if (page === "pgCam") openCam(); });
let luckyKeys = null, luckyFor = -1;
function showLook(r) {
  const t = stableLabel(r), tag = $("liveTag"); if (page !== "pgCam" || cardOpen()) return; tag.classList.toggle("hidden", !t); if (!t) return;
  const L = luckyOf(new Date()).index; if (luckyFor !== L) { luckyFor = L; luckyKeys = new Set([String(L), ...likeKeys(L)]); }
  const k = t.index === "p" ? "p" : String(canonIndex(t.index)), lucky = luckyKeys.has(k), fresh = !hasSpecies(k);
  tag.className = "live-tag" + (lucky ? " lucky-now" : fresh ? " new" : ""); tag.children[0].textContent = t.zh; tag.children[1].textContent = lucky ? "今日幸運物！" : fresh ? "新物種" : `${Math.round(t.score * 100)}%`;
}
$("btnShutter").onclick = shutter; $("btnFlip").onclick = flipCamera; $("btnRetryCam").onclick = () => openCam(); $("btnStyle").onclick = openStyle; $("missionPeek").onclick = () => go("pgTask"); $("coinPill").onclick = () => go("pgTask");
document.querySelectorAll('[data-action="upload"]').forEach(b => (b.onclick = () => $("fileInput").click()));
$("fileInput").onchange = e => { const f = e.target.files?.[0]; e.target.value = ""; fromFile(f); };
$("luckyBar").onclick = () => { const L = luckyOf(new Date()); dialog({ title: `今日幸運物・${L.zh}`, body: "每天都有不同的幸運物。拍到它，那張卡的稀有度會提升一階（每天一次），還能解鎖特殊卡「幸運降臨」！" }); };
document.addEventListener("keydown", e => { if (e.code === "Space" && page === "pgCam" && !cardOpen() && !document.querySelector(".dlg-back") && $("stage").classList.contains("hidden") && !/INPUT|TEXTAREA|SELECT|BUTTON/.test(document.activeElement?.tagName || "")) { e.preventDefault(); shutter(); } });

// ---------- AI 狀態 ----------
let pillTimer; onAI(s => {
  const p = $("aiPill"), st = aiState(); p.className = "pill"; clearTimeout(pillTimer);
  if (s.pro === "loading") p.textContent = (s.progress || 0) < 0.995 ? `下載 AI 模型 ${Math.round((s.progress || 0) * 100)}%` : "AI 準備中…";
  else if (st === "loading" || st === "idle") p.textContent = "AI 載入中…";
  else if (st === "failed") { p.textContent = "AI 無法載入・改用色彩判斷"; p.classList.add("warn"); }
  else { p.textContent = s.pro === "ready" ? "AI 就緒" : "AI 就緒（基礎模型）"; p.classList.add("ok"); pillTimer = setTimeout(() => p.classList.add("gone"), 2600); }
  emit("ai", s);
});

// ---------- 商店 ----------
setShopApi({
  grant: async ev => { const got = await grantSpecials(null, null, new Date(), ev); if (got.length) await showCard(got.shift(), { reveal: true, next: got, text: "太好了", onClose: null }); },
  openPack: async () => { const shiny = Math.random() < 0.05, id = packMonster(Math.random), c = grantMonster(id, { shiny, from: shiny ? "異色怪獸！" : "怪獸卡包" }); P.packs++; save(); track("catch"); const got = await grantSpecials(c, null, new Date(), "pack"); await showCard(c, { reveal: true, next: got, text: "收下", onClose: () => renderTasks() }); },
  useShiny: async price => {
    const list = await pickCards({ title: "選一張卡變成異色", max: 1, filter: c => !c.shiny && !c.special }); const c = list?.[0]; if (!c || !spend(price)) return false;
    if (c.monster) { c.shiny = true; c.px = artOf(c); } else {
      for (const d of loadCards()) if (d.pxFrom === c.id) { delete d.pxFrom; updateCard(d); }   // 共用這張圖的特殊卡保留原本的顏色
      const im = await loadImage(c.px), cv = document.createElement("canvas"); cv.width = im.width; cv.height = im.height; const x = cv.getContext("2d"); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, cv.width, cv.height); hueShift(d, 150); c.px = imageDataToDataURL(d); delete c.pxFrom; c.shiny = true; }
    P.potions++; save(); updateCard(c); const got = await grantSpecials(c, null, new Date(), "potion"); emit("cards"); await showCard(c, { reveal: true, fresh: false, next: got, text: "太美了", onClose: null }); return true;
  },
});

// ---------- 啟動 ----------
let lastCoins = null; onPlayer(p => { const n = $("coinNum"); n.textContent = p.coins; if (lastCoins !== null && p.coins > lastCoins) { const c = $("coinPill"); c.classList.remove("bump"); void c.offsetWidth; c.classList.add("bump"); } lastCoins = p.coins; setSound(p.sound); badge(); });
function badge() { const b = $("nav-pgTask"); if (!b) return; b.querySelector(".dot")?.remove(); if (claimable()) b.append(el("i.dot")); }
on("tasks", badge);
setStoreError(e => { console.warn(e); toast(/quota/i.test(String(e?.name)) ? "儲存空間已滿，先到「我的」備份，再丟掉幾張不要的卡" : "這張卡片沒有存進圖鑑，請重新整理後再試一次", 4000); });

async function boot() {
  updateStyleText(); updateLucky(); ensureDaily();
  await initStore({ art: artOf });
  if (storeMode() === "local") console.warn("使用 localStorage 儲存");
  go("pgCam"); badge(); initAI();
  const n = loadCards().length; if (n >= 3) keepStorage(); const gift = checkIn();
  if (!P.seen.v12) { P.seen.v12 = true; save(); if (n) await dialog({ title: "SsCard 大更新", cls: "news", body: el("div", el("p", "你的卡片都還在，而且現在每張卡都有技能，可以組隊冒險了！"), el("p", { style: { marginTop: "8px" } }, "・AI 認得的東西增加到 2400 多種，取景時就會告訴你它看到什麼\n・新增冒險地圖、無盡塔、限時尋寶、猜謎、翻牌與好友對戰\n・220 種怪獸等你收服，特殊卡擴充到 900 多張")), buttons: [["開始玩", true, "primary"]] }); }
  if (gift) { sfx("coin"); toast(gift.n > 1 ? `連續第 ${gift.n} 天！獲得 ${gift.gift} 金幣` : n ? `今天的見面禮：${gift.gift} 金幣` : `歡迎！拍下身邊的東西，做出你的第一張卡（送你 ${gift.gift} 金幣）`, 3600); const got = await grantSpecials(null, null, new Date(), "login"); if (got.length) setTimeout(() => toast(got.length > 1 ? `解鎖了 ${got.length} 張特殊卡，到圖鑑看看` : `解鎖特殊卡「${got[0].name}」`, 3000), 3700); }
  checkDuelLink();
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost")) navigator.serviceWorker.register("sw.js").catch(e => console.warn("離線功能無法啟用", e));
}
boot().catch(e => { console.error(e); toast("載入時出了點問題，請重新整理", 5000); });
window.addEventListener("hashchange", checkDuelLink);

// 手機的返回鍵：先關掉最上層的畫面，回到拍照頁之後才真的離開
function goBack() {
  const d = document.querySelector(".dlg-back"); if (d) { document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" })); return true; }
  if (cardOpen()) { closeCard(); return true; }
  const layers = [...document.querySelectorAll("body > .overlay.stage:not(.hidden)")].sort((a, b) => (+a.style.zIndex || 23) - (+b.style.zIndex || 23)), top = layers.at(-1), b = top?.querySelector(".st-head .btn, .bt-top .chip:last-child, .btn-row .btn:last-child");
  if (top) { b?.click(); return true; }
  if (!$("speciesView").classList.contains("hidden")) { closeEntry(); return true; }
  if (page !== "pgCam") { go("pgCam"); return true; } return false;
}
window.addEventListener("pointerdown", () => history.pushState({ app: 1 }, ""), { once: true });
window.addEventListener("popstate", () => { if (location.hash.includes("duel=")) return; if (goBack()) history.pushState({ app: 1 }, ""); });

