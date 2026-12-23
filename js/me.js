// 我的：紀錄、設定、備份與還原、AI 狀態
import { aiStatus, aiState, retryPro, SPECIES_KEYS } from "./ai.js?v=13";
import { SPECIALS } from "./specials.js?v=13";
import { loadCards, exportData, importData, storageInfo, loadTeach, removeTeach } from "./store.js?v=13";
import { discoveredCount, monsterCount } from "./collect.js?v=13";
import { settings, saveSettings } from "./camera.js?v=13";
import { download } from "./cardview.js?v=13";
import { P, save, reloadPlayer, totalStars } from "./player.js?v=13";
import { $, el, btn, toast, dialog, ask, dayKey, emit, on } from "./ui.js?v=13";

export const VERSION = "13";
const toggle = (on_, label, fn) => { const b = el("button.toggle", { type: "button", ariaLabel: label }, el("i")); b.setAttribute("aria-pressed", String(!!on_)); b.onclick = () => { const v = b.getAttribute("aria-pressed") !== "true"; b.setAttribute("aria-pressed", String(v)); fn(v); }; return b; };
const row = (title, text, ctl) => el("div.set-row2", el("div", title, text && el("small", text)), ctl);
const mb = n => (n > 1e6 ? `${(n / 1e6).toFixed(n > 1e8 ? 0 : 1)} MB` : `${Math.round(n / 1e3)} KB`);
const WHY = { save: "偵測到省流量模式，先只用基礎模型。完整模型需要下載約 26 MB", memory: "這台裝置記憶體較小，先只用基礎模型", crash: "完整模型在這台裝置上沒有順利載入，先只用基礎模型" };
const aiText = () => { const s = aiStatus(), st = aiState(); return s.pro !== "ready" && s.pro !== "loading" && s.why ? WHY[s.why] : s.pro === "ready" ? `完整模型運作中（${s.gpu ? "使用顯示晶片加速" : "使用處理器"}）` : s.pro === "loading" ? (s.progress || 0) < 0.995 ? `進階模型下載中 ${Math.round((s.progress || 0) * 100)}%` : "進階模型準備中…" : st === "ready" ? "只有基礎模型可用，能認得的東西比較少" : st === "failed" ? "無法載入，請確認網路後重新整理" : "載入中…"; };

export function renderMe(root = $("pgMe")) {
  const cards = loadCards(), sp = new Set(cards.filter(c => c.special).map(c => c.special)).size, stat = (v, t) => el("div", el("b", String(v)), t), info = el("small"), aiLine = el("small", aiText());
  storageInfo().then(i => { info.textContent = `${i.cards} 張卡片，目前使用 ${mb(i.usage)}${i.mode === "local" ? "（這個瀏覽器只能使用較小的儲存空間）" : ""}`; });
  const teachN = loadTeach().length, file = el("input", { type: "file", accept: ".json,application/json", hidden: true, onchange: async e => { const f = e.target.files[0]; e.target.value = ""; if (f) restore(f); } });
  root.replaceChildren(
    el("h2.sec", "收藏紀錄"), el("div.stat-grid", stat(`${discoveredCount()}`, `物種 / ${SPECIES_KEYS.length}`), stat(sp, `特殊卡 / ${SPECIALS.length}`), stat(monsterCount(), "怪獸 / 210"), stat(cards.filter(c => !c.special && !c.monster).length, "拍過的卡"), stat(P.wins, "勝場"), stat(totalStars(false) + totalStars(true), "冒險星星"), stat(P.tower.best, "塔的層數"), stat(P.hunt.found, "尋到的寶物"), stat(P.streak.best, "最長連續天數")),
    el("h2.sec", "設定"), row("音效", "按鍵、翻牌與對戰的聲音", toggle(P.sound, "音效", v => { P.sound = v; save(); })), row("取景時即時辨識", "拍照前先告訴你 AI 看到什麼，關掉可以省電", toggle(settings.look !== false, "即時辨識", v => { settings.look = v; saveSettings(); })),
    row("圖鑑提示", "顯示還沒發現的物種名稱", toggle(settings.hints, "圖鑑提示", v => { settings.hints = v; saveSettings(); })),
    el("h2.sec", "AI 辨識"), row("辨識模型", aiLine, aiState() === "ready" && !["ready", "loading"].includes(aiStatus().pro) || aiState() === "failed" ? btn("載入完整模型", e => { e.currentTarget.disabled = true; retryPro(); }, "sm") : null), row("教過 AI 的東西", teachN ? `記住了 ${teachN} 個例子，只存在這台裝置` : "卡片認錯時，按「都不對？教 AI」就能教它", teachN ? btn("清除", async () => { if (await ask("清除教過的內容？", "AI 會忘記你教過的例子，已經拿到的卡片不受影響。", "清除", "取消", true)) { removeTeach(() => true); renderMe(); } }, "sm ghost") : null),
    el("h2.sec", "備份"), row("卡片存在這台裝置上", info, null),
    el("div.btn-row", btn("備份全部資料", backup), btn("從備份還原", () => file.click(), "ghost")), file, el("p.hint", { style: { margin: 0 } }, "清除瀏覽器資料、換手機或刪除 App 之前，記得先備份。還原時會和現有卡片合併，不會刪掉任何一張。"),
    el("h2.sec", "關於"), el("p.credits", { innerHTML: "" }, `SsCard 像素相機　第 ${VERSION} 版`, el("br"), "照片只在你的裝置上處理，不會上傳。", el("br"), "辨識模型：TinyCLIP（Microsoft，MIT 授權）、MediaPipe（Google，Apache 2.0）", el("br"), "字型：俐方體 11 號 Cubic 11（SIL OFL 1.1）"));
  aiLine.id = "aiLine";
}
on("ai", () => { const n = $("aiLine"); if (n) n.textContent = aiText(); });

async function backup() {
  const data = exportData(), blob = new Blob([JSON.stringify(data)], { type: "application/json" }), name = `SsCard-backup-${dayKey()}.json`, file = new File([blob], name, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] }) && matchMedia("(pointer: coarse)").matches) { try { await navigator.share({ files: [file], title: name }); toast("備份完成"); return; } catch (e) { if (e.name === "AbortError") return; } }
  download(blob, name); toast(`已備份 ${data.cards.length} 張卡片`);
}
async function restore(f) {
  let o; try { o = JSON.parse(await f.text()); if (o?.app !== "SsCard") throw 0; } catch { toast("這不是 SsCard 的備份檔"); return; }
  const day = String(o.at || "").slice(0, 10), v = await dialog({ title: "還原備份", body: `這份備份有 ${o.cards?.length || 0} 張卡片${day ? `，備份日期 ${day}` : ""}。\n卡片會和目前的收藏合併。遊戲進度（金幣、冒險、任務）要怎麼處理？`, buttons: [["取消", null, "ghost"], ["保留現在的", "keep"], ["用備份的", "use", "primary"]] }); if (!v) return;
  try {
    const r = await importData(o); if (v === "use") { for (const [k, s] of Object.entries(r.local)) if (/^sscard\.(settings\.v2|lucky\.v1|player\.v1)$/.test(k) && typeof s === "string") localStorage.setItem(k, s); reloadPlayer(); }
    emit("cards"); renderMe(); toast(`還原完成，新增了 ${r.added} 張卡片`);
  } catch (e) { console.warn(e); toast("還原失敗，檔案可能不完整"); }
}
