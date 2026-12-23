// 遊玩首頁、編隊、冒險地圖、無盡塔、結算
import { CHAPTERS, STAGES_PER, STAGE_TOTAL, stageInfo, stageId, towerFloor, catchRate } from "./adventure.js?v=13";
import { ELEMENTS, rarityById } from "./cardgen.js?v=13";
import { BOSSES, monsterPx, monsterById } from "./monsters.js?v=13";
import { battleStats, cheerPct, power, synergy, gainExp, expNeed, maxLv, skillOf, elemMul } from "./battle.js?v=13";
import { battle, elCanvas, artSrc } from "./battleview.js?v=13";
import { sceneURL } from "./scene.js?v=13";
import { loadCards, cardById, updateCard } from "./store.js?v=13";
import { grantMonster, grantSpecials, ownsMonster, monsterCount } from "./collect.js?v=13";
import { showCard } from "./cardview.js?v=13";
import { startHunt, startQuiz, startMemo, openDuel, gameStats } from "./games.js?v=13";
import { track } from "./tasks.js?v=13";
import { P, save, addCoins, stars, totalStars } from "./player.js?v=13";
import { icon } from "./art.js?v=13";
import { $, el, btn, fill, toast, dialog, sfx, sleep, emit, on } from "./ui.js?v=13";

const root = $("stage"), coin = n => el("span", icon("coin", 18), `${n}`);
export const closeStage = () => { root.classList.add("hidden"); root.replaceChildren(); if (!$("pgPlay").classList.contains("hidden")) renderPlay(); emit("tasks"); };
export const openStage = (...kids) => { root.replaceChildren(el("div.stage-in", ...kids.filter(Boolean))); root.classList.remove("hidden"); root.scrollTop = 0; };
export const head = (title, back, right) => el("div.st-head", btn("返回", () => { sfx("tap"); back(); }, "sm"), el("h2", title), right && el("div.r", right));
const starRow = (n, max = 3, size = 16) => el("div.stars", Array.from({ length: max }, (_, i) => { const s = icon("star", size); if (i < n) s.classList.add("on"); return s; }));

// ---------- 隊伍 ----------
export const allCards = () => loadCards();
export function autoTeam(foes = null) {
  const score = c => { const p = power(c); if (!foes) return p; const m = foes.reduce((a, f) => a + elemMul(c.element, f.element) - (elemMul(f.element, c.element) - 1) * 0.5, 0) / foes.length; return p * (0.72 + 0.28 * m); };
  return loadCards().map(c => [score(c), c]).sort((a, b) => b[0] - a[0]).slice(0, 3).map(x => x[1]);
}
export function getTeam() {
  let t = P.team.map(cardById).filter(Boolean); if (t.length < 3) for (const c of autoTeam()) if (t.length < 3 && !t.includes(c)) t.push(c);
  if (t.map(c => c.id).join() !== P.team.join() && t.length) { P.team = t.map(c => c.id); save(); } return t;
}
export function monTile(c, { onclick, sel = 0, showPower = false } = {}) {
  if (!c) return el("button.mon.empty", { type: "button", onclick, ariaLabel: "空位" }, "＋");
  return el("button", { type: "button", className: "mon" + (sel ? " sel" : ""), onclick, style: sel ? {} : { "--bc": rarityById(c.rarity).color } }, el("img", { src: artSrc(c), alt: "", loading: "lazy" }), el("div.el", elCanvas(c.element)), sel > 0 && el("div.rk", sel), el("div.nm", c.name), el("div.sub", el("span", `Lv.${c.lv || 1}`), el("span", showPower ? power(c) : skillOf(c).name)));
}
// 選卡畫面；回傳選到的卡片陣列，取消為 null
export function pickCards({ title = "選擇卡片", max = 3, chosen = [], filter = null, foes = null }) {
  return new Promise(res => {
    const all = loadCards().filter(filter || (() => true)).map(c => [power(c), c]).sort((a, b) => b[0] - a[0]).map(x => x[1]); let pick = chosen.map(c => c.id).filter(id => all.some(c => c.id === id)), elf = "all", shown = 60;
    const grid = el("div.team-row"), info = el("div.syn"), chips = el("div.chips"), layer = el("div.overlay.stage", { style: { zIndex: 26 } }), ok = btn(max === 1 ? "選好了" : "就這樣出發", () => done(pick.map(id => all.find(c => c.id === id))), "primary");
    const done = v => { layer.remove(); res(v); };
    const draw = () => {
      const list = all.filter(c => elf === "all" || c.element === elf); chips.replaceChildren(el("button.chip", { type: "button", className: "chip" + (elf === "all" ? " on" : ""), onclick: () => { elf = "all"; draw(); } }, "全部"), ...Object.entries(ELEMENTS).map(([k, e]) => el("button.chip", { type: "button", className: "chip" + (elf === k ? " on" : ""), onclick: () => { elf = k; shown = 60; draw(); } }, e.zh)));
      fill(grid, ...list.slice(0, shown).map(c => monTile(c, { sel: max === 1 ? (pick[0] === c.id ? "✓" : 0) : pick.indexOf(c.id) + 1, showPower: true, onclick: () => { sfx("tap"); if (pick.includes(c.id)) pick = pick.filter(x => x !== c.id); else { if (pick.length >= max) pick.shift(); pick.push(c.id); } draw(); } })), list.length > shown && btn(`再看 ${list.length - shown} 張`, () => { shown += 90; draw(); }, "ghost"));
      const t = pick.map(id => all.find(c => c.id === id)), syn = synergy(t); info.textContent = max === 1 ? (list.length ? "" : "沒有符合條件的卡片") : t.length ? `總戰力 ${t.reduce((a, c) => a + power(c), 0)}${syn.length ? "・" + syn.map(s => s.desc).join("、") : "　三張同屬性、三張都不同屬性或三張同類別會有加成"}` : "依序點選三張卡，第一張先上場"; ok.disabled = !pick.length;
    };
    layer.append(el("div.stage-in", el("div.st-head", btn("取消", () => done(null), "sm"), el("h2", title), max > 1 && btn("自動編隊", () => { pick = autoTeam(foes).map(c => c.id); draw(); }, "sm")), info, chips, el("div.btn-row", { style: { position: "sticky", top: "0", zIndex: 3, background: "var(--bg)", padding: "4px 0" } }, ok), grid)); document.body.append(layer); draw();
  });
}
async function editTeam(foes) { const t = await pickCards({ title: "編隊", chosen: getTeam(), foes }); if (t?.length) { P.team = t.map(c => c.id); save(); toast("隊伍已更新"); } return !!t; }

// ---------- 遊玩首頁 ----------
export function renderPlay() {
  const pg = $("pgPlay"), team = getTeam(), syn = synergy(team), n = loadCards().length, g = gameStats(); let nx = 0; while (nx < STAGE_TOTAL && stars(stageId(Math.floor(nx / STAGES_PER), nx % STAGES_PER))) nx++;
  const c = Math.min(CHAPTERS.length - 1, Math.floor(nx / STAGES_PER)), done = nx >= STAGE_TOTAL, mode = (ic, color, name, text, fn) => el("button.mode", { type: "button", style: { "--mc": color }, onclick: () => { sfx("tap"); fn(); } }, icon(ic, 34), el("b", name), el("small", text));
  const need = fn => () => { if (!loadCards().length) { dialog({ title: "還沒有卡片", body: "先到「拍照」拍下身邊的東西，拿到卡片就能組隊冒險了！", buttons: [["去拍照", true, "primary"]] }).then(v => v && emit("go", "pgCam")); return; } fn(); };
  pg.replaceChildren(
    el("div.team-box", el("div.team-head", el("h2", "我的隊伍"), el("span.pw", team.length ? `總戰力 ${team.reduce((a, x) => a + power(x), 0)}` : ""), btn("編隊", need(async () => { if (await editTeam()) renderPlay(); }), "sm")),
      el("div.team-row", [0, 1, 2].map(i => monTile(team[i], { onclick: team[i] ? () => showCard(team[i], { text: "返回", next: [], onClose: () => renderPlay() }) : need(() => emit("go", "pgCam")) }))),
      el("div.syn", syn.length ? syn.map(s => `${s.name}：${s.desc}`).join("　") : n ? "水剋火、火剋木、木剋土、土剋風、風剋水，光和暗互剋" : "拍到的每一張卡都能上場戰鬥")),
    el("button.mode.big", { type: "button", style: { "--mc": "#ffc83d" }, onclick: () => { sfx("tap"); need(() => openMap(c, false))(); } }, el("div.art", { style: { backgroundImage: `url(${sceneURL(c)})` } }, el("img", { src: monsterPx(BOSSES[c].id), alt: "" })), el("div.txt", el("b", done ? "冒險地圖・全破！" : `冒險地圖・${CHAPTERS[c].name} ${stageId(c, nx % STAGES_PER)}`), el("small", done ? `困難模式已開放　星星 ${totalStars(false)}/${STAGE_TOTAL * 3}` : `打敗怪獸、收服牠們，朝世界的盡頭前進　星星 ${totalStars(false)}/${STAGE_TOTAL * 3}`))),
    el("div.modes",
      mode("tower", "#b36bff", "無盡塔", P.tower.best ? `最高 ${P.tower.best} 層，體力會延續到下一層` : "一層一層往上，看你能爬多高", need(openTower)),
      mode("radar", "#7ee07a", "限時尋寶", g.hunt, startHunt), mode("quiz", "#5ce1e6", "像素猜謎", g.quiz, startQuiz), mode("cards", "#ff8ad0", "翻牌記憶", g.memo, startMemo),
      mode("duel", "#ff6a5c", "好友對戰", g.duel, need(openDuel)), mode("paw", "#e0a15a", "怪獸圖鑑", `收服 ${monsterCount()} / 210 種`, () => emit("monsters"))));
}
on("cards", () => { if (!$("pgPlay").classList.contains("hidden") && root.classList.contains("hidden")) renderPlay(); });

// ---------- 冒險地圖 ----------
const unlocked = (c, k, hard) => { const g = c * STAGES_PER + k; if (hard && !stars(stageId(9, STAGES_PER - 1))) return false; return g === 0 || !!stars((hard ? "H" : "") + stageId(Math.floor((g - 1) / STAGES_PER), (g - 1) % STAGES_PER)); };
export function openMap(c, hard) {
  const ch = CHAPTERS[c], pre = hard ? "H" : "", bossDone = !!stars(pre + stageId(c, STAGES_PER - 1)), hardOpen = !!stars(stageId(9, STAGES_PER - 1)), step = d => { sfx("tap"); openMap((c + d + CHAPTERS.length) % CHAPTERS.length, hard); };
  let sum = 0; for (let k = 0; k < STAGES_PER; k++) sum += stars(pre + stageId(c, k));
  openStage(head("冒險地圖", closeStage, [icon("star", 18), `${totalStars(hard)}/${STAGE_TOTAL * 3}`]),
    el("div.ch-name", btn("◀", () => step(-1), "sm"), el("b", `第 ${c + 1} 章・${ch.name}`, el("small", `${hard ? "困難模式　" : ""}星星 ${sum}/${STAGES_PER * 3}`)), btn("▶", () => step(1), "sm")),
    el("div.ch-art", { style: { backgroundImage: `url(${sceneURL(c)})` } }, el("img", { src: monsterPx(BOSSES[c].id, { shiny: hard }), alt: "", className: bossDone ? "" : "dark" })), el("p.hint", { style: { margin: 0 } }, ch.intro),
    el("div.nodes", Array.from({ length: STAGES_PER }, (_, k) => { const id = pre + stageId(c, k), s = stars(id), open = unlocked(c, k, hard), boss = k === STAGES_PER - 1; return el("button", { type: "button", className: "node" + (boss ? " boss" : "") + (open && !s ? " now" : ""), disabled: !open, onclick: () => { sfx("tap"); stageDialog(c, k, hard); } }, open ? (boss ? "頭目" : stageId(c, k)) : icon("lock", 22), starRow(s)); })),
    hardOpen ? btn(hard ? "切換到普通模式" : "切換到困難模式", () => openMap(c, !hard), "ghost") : el("p.hint", { style: { textAlign: "center" } }, "打敗第 10 章的頭目後，會開放困難模式。"));
}
async function stageDialog(c, k, hard) {
  const st = stageInfo(c, k, hard), team = getTeam(), my = team.reduce((a, x) => a + power(x), 0), his = st.foes.reduce((a, f) => a + power(f), 0), avg = my / Math.max(1, team.length), favg = his / st.foes.length, ratio = (avg / favg) * Math.sqrt(team.length / st.foes.length), first = !stars(st.id), own = ownsMonster(st.prize);
  const hope = ratio > 1.25 ? ["很有把握", "good"] : ratio > 0.92 ? ["勢均力敵", ""] : ratio > 0.72 ? ["有點吃力", "warn"] : ["非常危險", "warn"];
  const v = await dialog({ title: `${hard ? "困難 " : ""}${stageId(c, k)}　${st.title}`, cls: "stage-dlg", body: el("div", { style: { display: "flex", flexDirection: "column", gap: "14px" } },
    el("div.foes", st.foes.map(f => el("div.foe", el("img", { src: monsterPx(f.monster), alt: "" }), f.name, el("small", `Lv.${f.lv}・${ELEMENTS[f.element].zh}屬性`)))),
    el("dl.kv", el("dt", "我方戰力"), el("dd", String(my)), el("dt", "對手戰力"), el("dd", String(his)), el("dt", "勝算"), el("dd", { className: hope[1] }, hope[0]), el("dt", "獎勵"), el("dd", `${st.coins} 金幣、經驗值 ${st.exp}`), first && el("dt", "首次通關"), first && el("dd", `+${st.first} 金幣${own && !st.boss ? "" : `、收服${st.boss ? "頭目" : ""}「${monsterById(st.prize).name}」`}`))),
    buttons: [["取消", null, "ghost"], ["調整隊伍", "team"], ["出戰！", "go", "primary"]] });
  if (v === "team") { await editTeam(st.foes); return stageDialog(c, k, hard); } if (v === "go") runStage(st);
}
async function runStage(st) {
  const team = getTeam(), fails = P.cheer[st.id] || 0; const r = await battle({ ally: team, foes: st.foes, bg: st.c, title: `${st.hard ? "困難 " : ""}${stageId(st.c, st.k)}　${st.title}`, cheer: fails, tip: fails ? `連敗鼓舞！全能力 +${cheerPct(fails)}%` : st.boss ? "頭目戰！小心牠的大招。" : "" });
  if (r.fled) { openMap(st.c, st.hard); return; }
  const first = !stars(st.id), nst = r.win ? 1 + (r.kos === 0 ? 1 : 0) + (r.turns <= st.par ? 1 : 0) : 0; let got = null, coins = r.win ? st.coins + (first ? st.first : 0) : 3; const exp = Math.round(st.exp * (r.win ? 1 : 0.35));
  if (r.win) {
    delete P.cheer[st.id]; P.adv[st.id] = Math.max(stars(st.id), nst); if (st.boss && first) P.bosses++;
    const cand = st.foes.filter(f => !f.boss), f = cand[Math.floor(Math.random() * cand.length)];
    if (first && (st.boss || !ownsMonster(st.prize))) got = grantMonster(st.prize, { shiny: st.hard && st.boss, from: st.boss ? "打敗頭目" : "首次通關", lv: Math.max(1, Math.round(st.lv * 0.7)) });
    else if (f && Math.random() < catchRate(monsterById(f.monster)) * (ownsMonster(f.monster) ? 0.6 : 1.25)) { const sh = Math.random() < 0.05; got = grantMonster(f.monster, { shiny: sh, from: sh ? "異色怪獸！" : "收服成功", lv: Math.max(1, Math.round(f.lv * 0.7)) }); }
    if (got) track("catch");
  } else P.cheer[st.id] = fails + 1;
  addCoins(coins); const ups = levelUp(team, exp), sp = await grantSpecials(null, null, new Date(), "battle", { win: r.win, boss: st.boss, kos: r.kos });
  const nk = st.k + 1 < STAGES_PER ? [st.c, st.k + 1] : st.c + 1 < CHAPTERS.length ? [st.c + 1, 0] : null;
  result({ win: r.win, stars: nst, coins, exp, ups, got, sp, note: r.win ? [r.kos === 0 ? "全員存活 ✓" : "有卡片倒下了", r.turns <= st.par ? `${st.par} 回合內 ✓` : `${st.par} 回合內過關可再得一星`].join("　") : `下一次挑戰全能力 +${cheerPct(fails + 1)}%。試試訓練卡片或換上屬性有利的隊友！`,
    buttons: [r.win && nk && ["下一關", () => { openMap(nk[0], st.hard); stageDialog(nk[0], nk[1], st.hard); }, "primary"], [r.win ? "再打一次" : "再挑戰一次", () => runStage(st), r.win ? "" : "primary"], ["回地圖", () => openMap(st.c, st.hard), "ghost"]] });
}
function levelUp(team, exp) { return team.map(c => { const from = c.lv || 1, p0 = power(c), up = gainExp(c, exp); updateCard(c); return { c, from, up, dp: power(c) - p0 }; }); }

export function result({ win, title, stars: n = 0, coins = 0, exp = 0, ups = [], got = null, sp = [], note = "", buttons = [], extra = null }) {
  const nxt = async fn => { if (sp.length) { const l = [...sp]; sp = []; await showCard(l.shift(), { reveal: true, next: l, text: "繼續", onClose: fn }); } else fn(); };
  openStage(el("div", { className: "result " + (win ? "win" : "lose") }, el("h2", title || (win ? "勝利！" : "再接再厲")), win && n > 0 && starRow(n, 3, 46), el("div.gain", coin(`+${coins}`), exp > 0 && el("span", icon("bolt", 18), `經驗 +${exp}`)), note && el("p.hint", { style: { margin: 0 } }, note), extra,
    got && el("button.catch", { type: "button", style: { border: 0, color: "inherit", font: "inherit" }, onclick: () => showCard(got, { reveal: true, next: [], text: "返回", onClose: null }) }, el("img", { src: monsterPx(got.monster, { shiny: got.shiny }), alt: "" }), el("div", el("b", got.shiny ? "收服了異色怪獸！" : "收服成功！"), el("div", `${got.name}　${got.rarity}`), el("small", { style: { color: "var(--dim)" } }, "點一下看牠的卡片"))),
    ups.length > 0 && el("div.lvups", ups.map(u => { const top = (u.c.lv || 1) >= maxLv(u.c); return el("div.row", el("img", { src: artSrc(u.c), alt: "" }), el("div", u.c.name, el("div.expbar", el("i", { style: { width: top ? "100%" : `${(u.c.exp || 0) / expNeed(u.c.lv || 1) * 100}%` } }))), el("div", { className: u.up ? "up" : "" }, u.up ? `Lv.${u.from} → ${u.c.lv}` : top ? `Lv.${u.c.lv} 滿級` : `Lv.${u.c.lv || 1}`)); })),
    sp.length > 0 && el("p.hint", { style: { color: "var(--gold)" } }, `解鎖特殊卡 ×${sp.length}，按下按鈕就會翻開`), el("div.btn-row", buttons.filter(Boolean).map(([t, fn, cls]) => btn(t, () => { sfx("tap"); nxt(fn); }, cls || "")))));
  if (ups.some(u => u.up)) setTimeout(() => sfx("level"), 500); if (got) setTimeout(() => sfx("found"), 250);
}

// ---------- 無盡塔 ----------
function openTower() {
  const best = P.tower.best, start = Math.max(1, Math.floor(best / 10) * 10 + (best >= 10 ? 1 : 1)), f = towerFloor(1);
  openStage(head("無盡塔", closeStage, [icon("tower", 18), `最高 ${best} 層`]), el("div.ch-art", { style: { backgroundImage: `url(${sceneURL(8)})` } }, el("img", { src: monsterPx("dragon_dark_2"), alt: "", className: "dark" })),
    el("p.hint", { style: { margin: 0, fontSize: "14px" } }, "每一層的對手都會變強，隊伍的體力會延續到下一層（打贏後回復兩成）。每 10 層有一隻頭目守著，打贏後那裡會變成新的起點。"),
    el("div.btn-row", btn("從第 1 層開始", () => climb(1), start > 1 ? "" : "primary"), start > 1 && btn(`從第 ${start} 層開始`, () => climb(start), "primary")), btn("調整隊伍", async () => { await editTeam(f.foes); }, "ghost"));
}
async function climb(from) {
  const team = getTeam(); let keep = team.map(() => 1), f = from, coins = 0, exp = 0; const caught = [];
  for (;;) {
    const st = towerFloor(f), r = await battle({ ally: team, foes: st.foes, bg: st.bg, title: `無盡塔 第 ${f} 層`, keep, tip: st.boss ? "守關頭目出現了！" : `第 ${f} 層` }); if (r.fled || !r.win) break;
    coins += st.coins; exp += st.exp; if (f > P.tower.best) { P.tower.best = f; track("floor"); } save(); keep = r.hp.map(h => (h > 0 ? Math.min(1, h + 0.2) : st.boss ? 0.5 : 0));
    const m = st.foes.filter(x => !x.boss)[0]; if (m && Math.random() < catchRate(monsterById(m.monster)) * 0.6) { caught.push(grantMonster(m.monster, { shiny: Math.random() < 0.05, from: "無盡塔收服", lv: Math.max(1, Math.round(m.lv * 0.6)) })); track("catch"); toast(`收服了「${caught.at(-1).name}」！`); }
    f++; await sleep(250);
    if (st.boss) { const go = await dialog({ title: `突破第 ${f - 1} 層！`, body: `隊伍休息了一下，倒下的卡片也回來了。要繼續往上爬嗎？\n目前累積 ${coins} 金幣。`, buttons: [["帶著獎勵離開", false, "ghost"], ["繼續挑戰", true, "primary"]] }); if (go === false) break; }
  }
  const n = f - from; addCoins(coins); const ups = levelUp(team, exp), sp = await grantSpecials(null, null, new Date(), "tower", { win: n > 0 });
  result({ win: n > 0, title: n > 0 ? `爬了 ${n} 層！` : "還差一點", coins, exp, ups, got: caught.at(-1) || null, sp, note: `到達第 ${Math.max(0, f - 1)} 層，最高紀錄 ${P.tower.best} 層`, buttons: [["再爬一次", openTower, "primary"], ["返回", closeStage, "ghost"]] });
}
export { battleStats, coin };
