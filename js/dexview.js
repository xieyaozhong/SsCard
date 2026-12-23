// 圖鑑頁：我的卡片、編號圖鑑、特殊卡、怪獸
import { RARITIES, CATS, rarityById, fuseCards, nextRarity, ELEMENTS } from "./cardgen.js?v=13";
import { SPECIES_KEYS } from "./ai.js?v=13";
import { SPECIALS, SPECIAL_KINDS, collectionStats, setProgress } from "./specials.js?v=13";
import { DEX_ORDER, DEX_CAT_ORDER, dexNo, dexNoText, entryName, enName, entryText } from "./dex.js?v=13";
import { FACTS, WHERE, TIPS, difficulty, starText } from "./dexinfo.js?v=13";
import { loadCards, addCard, removeCard, nextNo } from "./store.js?v=13";
import { MONSTERS, BOSSES, FAMILIES, monsterPx } from "./monsters.js?v=13";
import { habitat } from "./adventure.js?v=13";
import { power } from "./battle.js?v=13";
import { settings, saveSettings } from "./camera.js?v=13";
import { groupBySpecies, byRank, SPECIES_CAT, CAT_TOTAL, grantSpecials, monsterCount } from "./collect.js?v=13";
import { showCard, cardItem } from "./cardview.js?v=13";
import { speciesKey } from "./cardgen.js?v=13";
import { track } from "./tasks.js?v=13";
import { P, save } from "./player.js?v=13";
import { $, el, btn, toast, ask, newId, on, emit, pad, dialog } from "./ui.js?v=13";

let spKind = "全部", dexSort = "new", dexTab = "cards", dexCat = "all", dexFilter = "all", dexQuery = "", openKey = null;
const view = c => showCard(c, { text: "返回圖鑑", next: [], onClose: null });
const chip = (text, on_, fn, cnt) => el("button.chip", { type: "button", className: "chip" + (on_ ? " on" : ""), onclick: fn }, text, cnt != null && el("span.cnt", cnt));

// 大量格子分批畫：先畫一批，捲到底再補
function lazyGrid(grid, items, make, first = 60, step = 90) {
  grid._io?.disconnect(); let i = 0; const more = el("div.more", { style: { gridColumn: "1 / -1" } });
  const add = n => { const f = document.createDocumentFragment(); for (const end = Math.min(items.length, i + n); i < end; i++) f.append(make(items[i])); more.before(f); if (i >= items.length) { io.disconnect(); more.remove(); } };
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) add(step); }, { rootMargin: "900px" });
  grid.replaceChildren(more); grid._io = io; add(first); if (i < items.length) io.observe(more);
}

export function renderDex() {
  const cards = loadCards(), groups = groupBySpecies(cards), total = SPECIES_KEYS.length;
  $("progText").textContent = `${groups.size} / ${total} 種`; $("progBar").style.width = `${Math.max(groups.size ? 1 : 0, groups.size / total * 100)}%`;
  const owned = new Map(); for (const c of cards) if (c.special && !owned.has(c.special)) owned.set(c.special, c);
  const shiny = new Set(cards.filter(c => c.shiny && !c.special).map(speciesKey));
  $("progSub").replaceChildren(el("span", `特殊卡 ${owned.size} / ${SPECIALS.length}`), el("span", `怪獸 ${monsterCount()} / ${MONSTERS.length}`), el("span", `✦ 異色 ${shiny.size}`));
  document.querySelectorAll("#pgDex .tab").forEach(t => t.classList.toggle("on", t.dataset.tab === dexTab));
  for (const [id, t] of [["tabCards", "cards"], ["tabSpecies", "species"], ["tabSpecial", "special"], ["tabMonster", "monster"]]) $(id).classList.toggle("hidden", dexTab !== t);
  if (dexTab === "cards") renderCards(cards); else if (dexTab === "species") renderSpecies(groups); else if (dexTab === "special") renderSpecial(cards, owned); else renderMonsters(cards);
}

function renderCards(cards) {
  const list = [...cards], pw = new Map(); if (dexSort === "power") for (const c of list) pw.set(c, power(c));
  if (dexSort === "rare") list.sort(byRank); else if (dexSort === "power") list.sort((a, b) => pw.get(b) - pw.get(a)); else if (dexSort === "lv") list.sort((a, b) => (b.lv || 1) - (a.lv || 1) || byRank(a, b));
  $("dexStats").replaceChildren(el("span", `共 ${list.length} 張`), ...[...RARITIES].reverse().map(r => el("span", { style: { color: r.color } }, `${r.id} ${list.filter(x => x.rarity === r.id).length}`)));
  $("dexEmpty").classList.toggle("hidden", list.length > 0);
  document.querySelectorAll("#tabCards .dex-sort .chip").forEach(b => b.classList.toggle("on", b.dataset.sort === dexSort));
  lazyGrid($("dexGrid"), list, c => cardItem(c, () => view(c), dexSort === "power" ? `戰力 ${pw.get(c)}` : (c.lv || 1) > 1 || dexSort === "lv" ? `Lv.${c.lv || 1}` : ""));
}

function renderSpecies(groups) {
  const found = {}; for (const k of groups.keys()) { const c = SPECIES_CAT.get(k); found[c] = (found[c] || 0) + 1; }
  $("dexCatSel").replaceChildren(el("option", { value: "all" }, "全部類別"), ...DEX_CAT_ORDER.map(c => el("option", { value: c, selected: dexCat === c }, `${CATS[c]} ${found[c] || 0}/${CAT_TOTAL[c]}`)));
  $("dexFilter").replaceChildren(...[["all", "全部"], ["found", "已發現"], ["missing", "未發現"], ["shiny", "✦異色"]].map(([id, t]) => chip(t, dexFilter === id, () => { dexFilter = id; renderDex(); })));
  $("btnHints").setAttribute("aria-pressed", String(!!settings.hints));
  const q = dexQuery.trim().toLowerCase(), num = /^\d+$/.test(q) ? q : null;
  const keys = DEX_ORDER.filter(k => {
    const list = groups.get(k); if (dexCat !== "all" && SPECIES_CAT.get(k) !== dexCat) return false;
    if ((dexFilter === "found" && !list) || (dexFilter === "missing" && list) || (dexFilter === "shiny" && !list?.some(c => c.shiny))) return false;
    if (!q) return true; if (num !== null) return String(dexNo(k)).includes(num);
    return (list || settings.hints) && (entryName(k).toLowerCase().includes(q) || enName(k).toLowerCase().includes(q));
  });
  $("dexCount2").textContent = q && !num && !settings.hints ? `顯示 ${keys.length} 筆・打開「提示」可以搜尋還沒發現的物種` : `顯示 ${keys.length} 筆・點一下查看圖鑑頁`;
  $("speciesEmpty").classList.toggle("hidden", keys.length > 0); lazyGrid($("speciesGrid"), keys, k => entryTile(k, groups.get(k)), 100, 120);
}
function entryTile(k, list) {
  const best = list && [...list].sort(byRank)[0], no = el("span.no", pad(dexNo(k)));
  return el("button.entry-tile", { type: "button", className: "entry-tile" + (list ? "" : " missing"), onclick: () => openEntry(k), style: best ? { "--bc": rarityById(best.rarity).color } : {} }, no,
    best ? el("img", { src: best.px, alt: "", loading: "lazy" }) : el("div.q", "？"), el("span.nm", list || settings.hints ? entryName(k) : "？？？"), list?.some(c => c.shiny) && el("span.sh", "✦"));
}

function renderSpecial(cards, owned) {
  const have = l => l.filter(d => owned.has(d.id)).length;
  $("spKindChips").replaceChildren(...["全部", ...SPECIAL_KINDS].map(k => { const l = k === "全部" ? SPECIALS : SPECIALS.filter(d => d.kind === k); return chip(k, spKind === k, () => { spKind = k; renderDex(); }, `${have(l)}/${l.length}`); }));
  const box = $("specialList"), stats = collectionStats(cards, speciesKey); box.replaceChildren();
  for (const kind of SPECIAL_KINDS) {
    if (spKind !== "全部" && spKind !== kind) continue; const defs = SPECIALS.filter(d => d.kind === kind);
    box.append(el("h3.sp-kind", `${kind}（${have(defs)}/${defs.length}）`));
    if (spKind === "全部" && !have(defs) && defs.length > 12) { box.append(btn(`查看 ${defs.length} 張的解鎖條件`, () => { spKind = kind; renderDex(); }, "ghost sm")); continue; }
    if (kind === "組合") { box.append(setList(spKind === "全部" ? defs.filter(d => owned.has(d.id) || setProgress(d.set, stats).some(p => p.done)).slice(0, 30) : defs, cards, stats, owned)); continue; }
    if (kind === "日曆") { box.append(calendarView(defs, owned)); continue; }
    const grid = el("div.dex-grid"); box.append(grid);
    const list = spKind === "全部" ? [...defs].sort((a, b) => owned.has(b.id) - owned.has(a.id)).slice(0, Math.max(6, have(defs))) : defs;
    lazyGrid(grid, list, d => { const c = owned.get(d.id); return c ? cardItem(c, () => view(c)) : el("div.slot", el("div.q", "？"), el("div.nm", "？？？"), el("div.tip", d.hint)); });
    if (list.length < defs.length) box.append(btn(`查看全部 ${defs.length} 張`, () => { spKind = kind; renderDex(); }, "ghost sm"));
  }
}
function calendarView(defs, owned) {
  const now = new Date(), tm = now.getMonth() + 1, td = now.getDate();
  return el("div.cal-wrap", Array.from({ length: 12 }, (_, i) => i + 1).map(m => {
    const days = defs.filter(d => d.month === m);
    return el("div.cal-month", el("h4", `${m} 月`, el("span", `${days.filter(d => owned.has(d.id)).length}/${days.length}`)), el("div.cal-grid", days.map(d => {
      const c = owned.get(d.id), cls = "cal-cell" + (c ? " got" : "") + (m === tm && d.day === td ? " today" : "") + (d.rarity !== "N" ? " r-" + d.rarity : "");
      return c ? el("button", { type: "button", className: cls, onclick: () => view(c), style: { backgroundImage: `url(${c.px})` } }, el("span", d.day)) : el("div", { className: cls }, el("span", d.day)); })));
  }));
}
function setList(defs, cards, stats, owned) {
  const rows = defs.map(d => ({ d, prog: setProgress(d.set, stats), c: owned.get(d.id) })), part = x => x.prog.filter(p => p.done).length / x.prog.length;
  rows.sort((a, b) => !!b.c - !!a.c || part(b) - part(a));
  return el("div.set-list", rows.map(({ d, prog, c }) => { const n = prog.filter(p => p.done).length, r = rarityById(d.rarity);
    return el(c ? "button.set-row.done" : "div.set-row", c ? { type: "button", onclick: () => view(c) } : null, el("div.set-art", { style: { "--bc": c ? r.color : "#25274a" } }, c ? el("img", { src: c.px, alt: "" }) : "？"),
      el("div.set-body", el("div.set-top", el("b", d.name), el("span", { style: { color: r.color } }, r.id), el("span.cnt", c ? "完成！" : `${n}/${prog.length}`)), el("div.bar", el("i", { style: { width: `${n / prog.length * 100}%` } })), el("div.set-items", prog.map(p => el("span", { className: p.done ? "ok" : "" }, (p.done ? "✓" : "・") + p.n))))); }));
}

// ---------- 怪獸圖鑑 ----------
let monIO = null;
function renderMonsters(cards) {
  const own = new Map(); for (const c of cards) if (c.monster) { if (!own.has(c.monster)) own.set(c.monster, []); own.get(c.monster).push(c); }
  const tile = m => { const l = own.get(m.id), sh = l?.some(c => c.shiny); return el("button", { type: "button", className: "mon-tile" + (l ? "" : " missing"), style: l ? { "--bc": rarityById(m.rarity).color } : {}, onclick: () => (l ? view([...l].sort(byRank)[0]) : dialog({ title: "還沒收服的怪獸", body: `屬性：${ELEMENTS[m.element].zh}　出沒地點：${habitat(m.id)}` })) }, el("img", { src: monsterPx(m.id, { shiny: !!sh && l.every(c => c.shiny) }), alt: "" }), el("span", l ? m.name : "？？？")); };
  const box = $("monList"); box.replaceChildren(el("h3.sp-kind", `頭目（${BOSSES.filter(b => own.has(b.id)).length}/${BOSSES.length}）`), el("div.dex-grid.entries", BOSSES.map(tile)));
  // 每個家族捲到附近才畫（圖片是即時繪製的）
  monIO?.disconnect(); monIO = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) { monIO.unobserve(e.target); e.target.style.minHeight = ""; e.target.replaceChildren(...MONSTERS.filter(m => m.family === e.target.dataset.f).map(tile)); } }, { rootMargin: "700px" });
  for (const [f, info] of Object.entries(FAMILIES)) { const l = MONSTERS.filter(m => m.family === f), g = el("div.dex-grid.entries", { data: { f }, style: { minHeight: "720px" } }); box.append(el("h3.sp-kind", `${info.zh}（${l.filter(m => own.has(m.id)).length}/${l.length}）`), g); monIO.observe(g); }
}

// ---------- 圖鑑頁 ----------
const TOD_ZH = { dawn: "清晨", morning: "上午", noon: "正午", afternoon: "午後", dusk: "黃昏", night: "夜晚", midnight: "深夜" };
const dl = rows => rows.flatMap(([k, v, cls]) => [el("dt", k), el("dd", { className: cls || "" }, v)]);
export function openEntry(key) {
  openKey = key; const groups = groupBySpecies(), list = (groups.get(key) || []).sort(byRank), found = list.length > 0, known = found || settings.hints, cat = SPECIES_CAT.get(key);
  $("entryNo").textContent = dexNoText(key); $("spTitle").replaceChildren(known ? entryName(key) : "？？？", el("small", known ? enName(key) : "尚未發現"));
  const art = $("entryArt"); art.style.setProperty("--bc", found ? rarityById(list[0].rarity).color : "#25274a"); art.replaceChildren(found ? el("img", { src: list[0].px, alt: "" }) : "？");
  const rows = [["編號", dexNoText(key)], ["類別", CATS[cat] || "—"]];
  if (found) { const f = [...list].sort((a, b) => a.createdAt - b.createdAt)[0], d = new Date(f.createdAt); rows.push(["首次發現", `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${TOD_ZH[f.tod] || ""}`], ["收藏", `${list.length} 張`], ["最高稀有度", list[0].rarity], ["異色", list.some(c => c.shiny) ? "✦ 已收集" : "未收集"]); } else rows.push(["狀態", "尚未發現"]);
  $("entryMeta").replaceChildren(...dl(rows));
  $("entryText").textContent = found ? entryText(key) : settings.hints ? `還沒拍到「${entryName(key)}」。找找看身邊有沒有吧！` : "還沒拍到這個物種。在圖鑑開啟「提示」可以看到它的名字。";
  $("entryFact").replaceChildren(el("b", found ? "小知識" : "小知識（未解鎖）"), el("span", found ? FACTS[key] || entryText(key, 1) : "拍到這個物種後，就能解鎖它的小知識。")); $("entryFact").classList.toggle("locked", !found);
  const diff = difficulty(key, cat); $("entryInfo").replaceChildren(...dl([["常見地點", WHERE[cat] || "—"], ["發現難度", starText(diff), "stars d" + diff], ["拍攝技巧", TIPS[cat] || "—"]]));
  const idx = DEX_ORDER.indexOf(key), near = [-2, -1, 1, 2].map(d => DEX_ORDER[idx + d]).filter(k => k && SPECIES_CAT.get(k) === cat);
  $("entryNear").replaceChildren(...near.map(k => entryTile(k, groups.get(k)))); $("entryNear").previousElementSibling.classList.toggle("hidden", !near.length);
  $("entryRar").replaceChildren(...(found ? RARITIES.map(r => { const n = list.filter(c => c.rarity === r.id).length; return el("span", { className: n ? "" : "zero", style: { color: r.color } }, `${r.id} ×${n}`); }) : []));
  const fuse = found ? RARITIES.slice(0, -1).map(r => [r, list.filter(c => c.rarity === r.id)]).filter(([, l]) => l.length >= 3).map(([r, l]) => btn(`合成：3 張 ${r.id} → 1 張 ${nextRarity(r.id)}（持有 ${l.length} 張）`, () => doFuse(key, r.id))) : [];
  $("fuseBox").replaceChildren(...(fuse.length ? fuse : found ? [el("p", "同物種集滿 3 張相同稀有度，就能合成更高一階的卡。")] : []));
  $("spSub").textContent = found ? `收藏的卡片（${list.length}）` : ""; $("spGrid").replaceChildren(...list.map(c => cardItem(c, () => showCard(c, { text: "返回圖鑑", next: [], onClose: null }), (c.lv || 1) > 1 ? `Lv.${c.lv}` : "")));
  $("speciesView").classList.remove("hidden"); $("speciesView").scrollTop = 0;
}
const stepEntry = d => openKey && openEntry(DEX_ORDER[(DEX_ORDER.indexOf(openKey) + d + DEX_ORDER.length) % DEX_ORDER.length]);
export function closeEntry() { openKey = null; $("speciesView").classList.add("hidden"); }

async function doFuse(key, rarity) {
  // 優先用等級低、沒有上場的卡
  const list = (groupBySpecies().get(key) || []).filter(c => c.rarity === rarity).sort((a, b) => P.team.includes(a.id) - P.team.includes(b.id) || (a.lv || 1) - (b.lv || 1) || a.createdAt - b.createdAt).slice(0, 3); if (list.length < 3) return;
  if (!(await ask("三卡合成", `要把 3 張 ${rarity}「${entryName(key)}」合成為 1 張 ${nextRarity(rarity)} 嗎？原本的 3 張會消失，等級保留最高的那一張。`, "合成"))) return;
  const date = new Date(), team = list.some(c => P.team.includes(c.id)), fused = { ...fuseCards(list, date), id: newId(), no: nextNo(), createdAt: date.getTime(), shiny: list.some(c => c.shiny) };
  delete fused.pxFrom; list.forEach(c => removeCard(c.id)); addCard(fused); P.team = P.team.filter(id => !list.some(c => c.id === id)); if (team) P.team.push(fused.id); save(); track("fuse");
  const got = await grantSpecials(fused, null, date, "fuse"); emit("cards"); await showCard(fused, { reveal: true, fresh: false, next: got, text: "返回圖鑑", onClose: null });
}

on("cards", () => { if (!$("pgDex").classList.contains("hidden")) renderDex(); if (openKey) openEntryKeepScroll(); });
function openEntryKeepScroll() { const y = $("speciesView").scrollTop; openEntry(openKey); $("speciesView").scrollTop = y; }
on("entry", k => openEntry(k));
$("btnSpClose").onclick = closeEntry; $("btnEntryPrev").onclick = () => stepEntry(-1); $("btnEntryNext").onclick = () => stepEntry(1);
$("btnHints").onclick = () => { settings.hints = !settings.hints; saveSettings(); renderDex(); };
$("dexCatSel").onchange = e => { dexCat = e.target.value; renderDex(); };
let searchTimer; $("dexSearch").oninput = e => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { dexQuery = e.target.value; renderDex(); }, 200); };
document.querySelectorAll("#pgDex .tab").forEach(t => (t.onclick = () => { dexTab = t.dataset.tab; renderDex(); }));
document.querySelectorAll("#tabCards .dex-sort .chip").forEach(b => (b.onclick = () => { dexSort = b.dataset.sort; renderDex(); }));
{ // 圖鑑頁左右滑動切換
  let x0 = null, y0 = null; const v = $("speciesView");
  v.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  v.addEventListener("touchend", e => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0; if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) stepEntry(dx < 0 ? 1 : -1); x0 = null; }, { passive: true });
}
export const goDexTab = t => { dexTab = t; };
