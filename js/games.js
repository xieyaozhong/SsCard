// 小遊戲：限時尋寶、像素猜謎、翻牌記憶、好友對戰
import { TARGETS } from "./targets.js?v=14";
import { aiState, aiStatus, initAI, liveDeep, recognize, grab, zhName, categoryOf, enNameOf, canonIndex, SPECIES_KEYS } from "./ai.js?v=14";
import { startCamera, pauseCamera, setLook, snapBest, camOn } from "./camera.js?v=14";
import { pixelate, mint } from "./capture.js?v=14";
import { imageDataToDataURL, medianCut } from "./pixel.js?v=14";
import { FACTS } from "./dexinfo.js?v=14";
import { SPECIALS } from "./specials.js?v=14";
import { MONSTERS, FAMILIES, monsterPx, monsterById, monsterStats } from "./monsters.js?v=14";
import { ELEMENTS, CATS, RARITIES, STAT_RANGES, speciesKey } from "./cardgen.js?v=14";
import { BEATS, power, maxLv } from "./battle.js?v=14";
import { CHAPTERS } from "./adventure.js?v=14";
import { battle, artSrc } from "./battleview.js?v=14";
import { loadCards } from "./store.js?v=14";
import { loadImage } from "./render.js?v=14";
import { openStage, closeStage, head, result, getTeam, monTile } from "./play.js?v=14";
import { showCard } from "./cardview.js?v=14";
import { grantSpecials } from "./collect.js?v=14";
import { track } from "./tasks.js?v=14";
import { P, save, addCoins } from "./player.js?v=14";
import { icon } from "./art.js?v=14";
import { el, btn, toast, dialog, ask, sfx, sleep, buzz, dayKey } from "./ui.js?v=14";

const shuffle = a => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const pickN = (a, n) => shuffle(a).slice(0, n);
const HUNTS = [["home", "在家尋寶", "杯子、遙控器、枕頭…家裡就能玩", t => t.lv <= 2], ["out", "出門尋寶", "街道、樹木、招牌，散步時來一場", t => t.lv === 3], ["mix", "混合挑戰", "什麼都有可能出現", () => true]];
export const gameStats = () => ({
  hunt: P.hunt.plays ? `累積找到 ${P.hunt.found} 樣東西` : "120 秒內用鏡頭找出指定的東西", quiz: P.quiz.plays ? `最佳 ${P.quiz.best} / 8 題` : "從模糊的方塊猜出是什麼",
  memo: P.memo.plays ? `玩過 ${P.memo.plays} 次` : "用你的卡片來玩翻牌配對", duel: P.duel.w + P.duel.l ? `${P.duel.w} 勝 ${P.duel.l} 敗` : "把隊伍做成戰帖，傳給朋友",
});
const backCam = () => { setLook(null); pauseCamera(); };

// ---------- 限時尋寶 ----------
export function startHunt() {
  const st = aiStatus(); if (aiState() !== "ready") initAI();
  openStage(head("限時尋寶", closeStage, [icon("radar", 18), `找到過 ${P.hunt.found} 樣`]), el("p.hint", { style: { margin: 0, fontSize: "14px" } }, "用鏡頭對準清單上的東西，AI 認出來就算找到。每找到一樣加 8 秒，找到的東西最後都能做成卡片！"),
    ...HUNTS.map(([id, name, text], i) => el("button.mode", { type: "button", style: { "--mc": ["#7ee07a", "#5ce1e6", "#ff8ad0"][i] }, onclick: () => hunt(id) }, el("b", name), el("small", text), P.hunt.best[id] && el("small", { style: { color: "var(--gold)" } }, `最佳紀錄：${P.hunt.best[id]} 樣`))),
    el("p.hint", st.pro === "ready" ? "玩的時候記得注意周圍，不要邊走邊盯著螢幕喔。" : "AI 進階模型還沒準備好，現在會先從基礎模型認得的東西出題。"));
}
async function hunt(mode) {
  if (aiState() !== "ready") { toast("AI 還在載入，請稍等一下再開始"); return; }
  const pro = liveDeep(), rule = HUNTS.find(h => h[0] === mode), list = pickN(TARGETS.filter(t => rule[3](t) && (pro || t.base.length)), 6).map(t => ({ t, got: null, streak: 0 })), cv = document.createElement("canvas"); cv.width = cv.height = 64; cv.style.cssText = "width:100%;height:100%;image-rendering:pixelated;display:block";
  const msg = el("div.cam-msg.hidden", el("p"), btn("離開", () => finish(true))), timer = el("div.timer", "120"), seen = el("div.seen", "把鏡頭對準東西…"), grid = el("div.hunt-list"), tag = el("div.live-tag.hidden", el("b"), el("small"));
  let left = 120, over = false, last = performance.now(), found = [];
  const draw = near => grid.replaceChildren(...list.map(x => el("div", { className: x.got ? "got" : near === x ? "near" : "" }, x.got ? "✓" : "・", el("span", x.t.name), x.got && el("img", { src: x.got.url, alt: "" }))));
  openStage(el("div.st-head", btn("結束", async () => { if (over) return; if (await ask("要結束尋寶嗎？", "已經找到的東西還是可以做成卡片。", "結束", "繼續找")) finish(false); }, "sm"), el("h2", rule[1]), timer), el("div.viewfinder", { style: { "--bc": "#7ee07a" } }, cv, el("div.corners", el("i"), el("i"), el("i"), el("i")), tag, msg), seen, grid); draw();
  const ok = await startCamera(cv, m => { msg.classList.toggle("hidden", !m); if (m) msg.firstChild.textContent = m; }); if (!ok) { over = true; msg.lastChild.onclick = () => { backCam(); startHunt(); }; return; }
  last = performance.now();
  const clock = setInterval(() => { const now = performance.now(); if (!document.hidden && !document.querySelector(".dlg-back")) left -= (now - last) / 1000; last = now; timer.textContent = Math.max(0, Math.ceil(left)); timer.classList.toggle("low", left <= 10); if (left <= 10 && left > 0 && Math.ceil(left) !== timer._s) { timer._s = Math.ceil(left); sfx("tick"); } if (left <= 0) finish(false); }, 200);
  setLook(async r => {
    if (over) return; const top = r.top[0]; tag.classList.toggle("hidden", !top || top.score < 0.12); if (top) { tag.children[0].textContent = top.zh; tag.children[1].textContent = `${Math.round(top.score * 100)}%`; }
    let near = null, best = 0; for (const x of list) { if (x.got) continue; let s = 0, b = null; for (const g of r.top) if (x.t.keys.has(canonIndex(g.index))) { s += g.score; if (!b || g.score > b.score) b = g; } x.streak = s > 0.3 ? x.streak + 1 : 0; if (s > best && s > 0.14) { best = s; near = x; } if (s > 0.62 || x.streak >= 2) { await take(x, b); return; } }
    draw(near); seen.replaceChildren(near ? el("b", `好像是「${near.t.name}」，再靠近一點！`) : "把鏡頭對準東西，讓它佔滿畫面");
  }, 320, true);
  async function take(x, guess) {
    if (x.got || over || !camOn()) return; x.got = { url: "" }; const c = await snapBest(1), px = pixelate(c, 0, 0, c.width); x.got = { c, guess, url: imageDataToDataURL(px.img) }; found.push(x); left += 8; sfx("found"); buzz(40); draw(); seen.replaceChildren(el("b", { style: { color: "#7ee07a" } }, `找到「${x.t.name}」了！+8 秒`)); if (found.length === list.length) { await sleep(700); finish(false); }
  }
  async function finish(quiet) {
    if (over) return; over = true; clearInterval(clock); backCam(); if (quiet) { startHunt(); return; }
    const n = found.length, all = n === list.length, coins = n * 12 + (all ? 40 + Math.round(Math.max(0, left) / 2) : 0); P.hunt.plays++; P.hunt.found += n; if (all) P.hunt.clears++; P.hunt.best[mode] = Math.max(P.hunt.best[mode] || 0, n); addCoins(coins); track("hunt"); if (n) track("found", {}, n); sfx(n ? "win" : "lose");
    const sp = await grantSpecials(null, null, new Date(), "hunt");
    result({ win: n > 0, title: all ? "全部找到了！" : n ? `找到 ${n} 樣！` : "時間到", coins, sp, extra: n > 0 && el("div.team-row", { style: { width: "100%" } }, found.map(x => el("div.mon", el("img", { src: x.got.url, alt: "" }), el("div.nm", x.t.name)))), note: n ? "把找到的東西做成卡片，收進圖鑑吧！" : "先從最近的東西開始找，讓它佔滿畫面最容易認出來。", buttons: [n > 0 && [`做成 ${n} 張卡片`, () => makeCards(found), "primary"], ["再玩一次", () => hunt(mode), n ? "" : "primary"], ["返回", closeStage, "ghost"]] });
  }
}
async function makeCards(found) {
  const p = el("p.blink", "製作卡片中…"); openStage(el("div", { style: { paddingTop: "30vh" } }, p)); const out = []; let coins = 0;
  for (const [i, x] of found.entries()) {
    p.textContent = `製作卡片中 ${i + 1} / ${found.length}`; const c = x.got.c, ai = await recognize(grab(c, 0, 0, c.width, 640, false)), g = x.got.guess, k = canonIndex(g.index);
    ai.face = null; if (!ai.top.length || !x.t.keys.has(canonIndex(ai.top[0].index))) ai.top = [{ index: k, score: Math.max(g.score, 0.35), zh: zhName(k), en: enNameOf(k), cat: categoryOf(k) }, ...ai.top.filter(t => t.index !== k)];
    const r = await mint(pixelate(c, 0, 0, c.width), ai); coins += r.coins; out.push(r.card, ...r.specials);
  }
  closeStage(); toast(`多了 ${out.length} 張卡片，+${coins} 金幣`); await showCard(out.shift(), { reveal: true, next: out, text: "完成", onClose: null });
}

// ---------- 像素猜謎 ----------
const names4 = (right, pool) => shuffle([right, ...pickN([...new Set(pool)].filter(n => n && n !== right), 3)]);
function makeQuestions() {
  const qs = [], own = loadCards().filter(c => !c.special && !c.monster && !c.face && c.cat !== "mystery" && c.label?.index >= 0 && c.px), used = new Set();
  for (const c of shuffle(own)) { const k = speciesKey(c); if (used.has(k)) continue; used.add(k); const n = zhName(+k), same = SPECIES_KEYS.filter(x => x !== "p" && categoryOf(+x) === categoryOf(+k)).map(x => zhName(+x)); qs.push({ kind: "pixel", q: "這張是你拍的哪一種東西？", px: c.px, right: n, opts: names4(n, same.length > 8 ? same : SPECIES_KEYS.filter(x => x !== "p").map(x => zhName(+x))) }); if (qs.length >= 3) break; }
  const fk = Object.keys(FACTS).filter(k => k !== "p" && zhName(+k)), hide = (t, n) => t.split(n).join("＿＿");
  for (const k of pickN(fk, 6)) { if (qs.length >= 5) break; const n = zhName(+k), c = categoryOf(+k), same = fk.filter(x => categoryOf(+x) === c).map(x => zhName(+x)); qs.push({ kind: "fact", q: "這段話說的是誰？", text: hide(FACTS[k], n), right: n, opts: names4(n, same.length > 5 ? same : fk.map(x => zhName(+x))) }); }
  const m = MONSTERS[Math.floor(Math.random() * MONSTERS.length)], fams = Object.values(FAMILIES).map(f => f.names[m.stage]); qs.push({ kind: "sil", q: "這是哪隻怪獸的影子？", px: monsterPx(m.id), full: monsterPx(m.id, { bg: true }), right: FAMILIES[m.family].names[m.stage], opts: names4(FAMILIES[m.family].names[m.stage], fams) });
  const es = Object.keys(BEATS), e = es[Math.floor(Math.random() * es.length)], win = es.find(x => BEATS[x] === e); qs.push({ kind: "text", q: `對手是${ELEMENTS[e].zh}屬性，派哪一種屬性最有利？`, right: ELEMENTS[win].zh, opts: names4(ELEMENTS[win].zh, es.filter(x => x !== e).map(x => ELEMENTS[x].zh)) });
  const terms = SPECIALS.filter(s => s.kind === "節氣"), days = SPECIALS.filter(s => s.kind === "紀念日"), t = Math.random() < 0.5; const s = pickN(t ? terms : days, 1)[0];
  qs.push(t ? { kind: "fact", q: "這是哪一個節氣？", text: hide(s.lore.replace(/^二十四節氣・.*?。/, ""), s.name), right: s.name, opts: names4(s.name, terms.map(x => x.name)) } : { kind: "text", q: `${s.hint.replace(" 拍照", "").replace("/", " 月 ")} 日是什麼日子？`, right: s.name, opts: names4(s.name, days.map(x => x.name)) });
  return shuffle(qs).slice(0, 8);
}
export async function startQuiz() {
  const qs = makeQuestions(), marks = []; let coins = 0, quit = false; const leave = async () => { if (await ask("要離開猜謎嗎？", "這一輪的成績不會保存。", "離開", "繼續玩")) { quit = true; closeStage(); } };
  for (const [i, q] of qs.entries()) {
    const im = q.px ? await loadImage(q.px) : null; if (quit) return;
    const cv = document.createElement("canvas"), draw = n => { const t = document.createElement("canvas"); t.width = t.height = n; const a = t.getContext("2d"); a.imageSmoothingEnabled = true; a.imageSmoothingQuality = "high"; let s = im, w = im.width; while (w > n * 2) { const h = document.createElement("canvas"); h.width = h.height = Math.max(n, w >> 1); h.getContext("2d").drawImage(s, 0, 0, h.width, h.width); s = h; w = h.width; } a.drawImage(s, 0, 0, n, n); cv.width = cv.height = n; cv.getContext("2d").drawImage(t, 0, 0); };
    const art = q.kind === "pixel" ? el("div.qz-art", cv) : q.kind === "sil" ? el("div.qz-art.sil", el("img", { src: q.px, alt: "" })) : q.text ? el("div.qz-fact", q.text) : null, bar = el("i", { style: { width: "100%", transition: "none" } }), LV = [6, 9, 14, 24], T = q.kind === "pixel" ? 14 : 16; if (q.kind === "pixel") draw(LV[0]);
    const ans = await new Promise(res => {
      const t0 = performance.now(); let lv = 0; const timer = setInterval(() => { if (quit) { clearInterval(timer); res(null); return; } const s = (performance.now() - t0) / 1000; bar.style.width = `${Math.max(0, 1 - s / T) * 100}%`; if (q.kind === "pixel") { const n = Math.min(3, Math.floor(s / 3.2)); if (n !== lv) { lv = n; draw(LV[n]); } } if (s >= T) { clearInterval(timer); res({ v: null, s }); } }, 100);
      const opts = q.opts.map(o => btn(o, () => { clearInterval(timer); res({ v: o, s: (performance.now() - t0) / 1000 }); }));
      openStage(head(`像素猜謎 ${i + 1}/${qs.length}`, leave, [icon("coin", 18), `${coins}`]), el("div.dots", qs.map((_, k) => el("i", { className: k < marks.length ? (marks[k] ? "ok" : "no") : k === i ? "cur" : "" }))), el("div.bar", { style: { height: "6px" } }, bar), art, el("p.qz-q", q.q), el("div.qz-opts", opts)); q.btns = opts;
    });
    if (quit || !ans) return; const good = ans.v === q.right; marks.push(good); q.btns.forEach(b => { b.disabled = true; if (b.textContent === q.right) b.classList.add("right"); else if (b.textContent === ans.v) b.classList.add("wrong"); });
    if (good) { const c = 4 + Math.max(0, Math.round((1 - ans.s / T) * 5)); coins += c; sfx("coin"); P.quiz.right++; track("right"); } else sfx("wrong"); if (q.kind === "pixel") { cv.width = cv.height = im.width; cv.getContext("2d").drawImage(im, 0, 0); } if (q.kind === "sil") { art.classList.remove("sil"); art.firstChild.src = q.full; } save(); await sleep(good ? 1000 : 1700);
  }
  const n = marks.filter(Boolean).length, all = n === qs.length; if (all) { coins += 30; P.quiz.perfect++; } P.quiz.plays++; P.quiz.best = Math.max(P.quiz.best, n); addCoins(coins); sfx(n >= qs.length / 2 ? "win" : "lose"); const sp = await grantSpecials(null, null, new Date(), "quiz");
  result({ win: n >= qs.length / 2, title: all ? "滿分！" : `答對 ${n} 題`, coins, sp, note: all ? "全部答對，額外獲得 30 金幣！" : "拍越多東西，題目就會越豐富。", buttons: [["再玩一次", startQuiz, "primary"], ["返回", closeStage, "ghost"]] });
}

// ---------- 翻牌記憶 ----------
const MEMO = [["easy", "輕鬆", 3, 6, 12], ["mid", "普通", 4, 8, 20], ["hard", "困難", 4, 12, 36]];
export function startMemo() {
  openStage(head("翻牌記憶", closeStage, [icon("cards", 18), `玩過 ${P.memo.plays} 次`]), el("p.hint", { style: { margin: 0, fontSize: "14px" } }, "翻開兩張一樣的卡就能配對成功。牌面來自你的收藏，卡片不夠時怪獸會來幫忙。"), ...MEMO.map((m, i) => el("button.mode", { type: "button", style: { "--mc": ["#7ee07a", "#ffc83d", "#ff5fa2"][i] }, onclick: () => memo(m) }, el("b", `${m[1]}・${m[3]} 對`), el("small", P.memo.best[m[0]] ? `最佳紀錄：${P.memo.best[m[0]]} 次翻完` : `完成可得 ${m[4]} 金幣`))));
}
async function memo(m) {
  const [id, name, cols, pairs, prize] = m, own = shuffle([...new Set(loadCards().filter(c => c.px && !c.monster).map(c => c.px))]).slice(0, pairs), mons = pickN(MONSTERS, pairs).map(x => monsterPx(x.id, { bg: true })), faces = [...own, ...mons].slice(0, pairs), deck = shuffle([...faces, ...faces]); let open = [], moves = 0, done = 0, lock = false, combo = 0, bonus = 0;
  const info = el("span", "0 次"), grid = el("div.memo", { style: { gridTemplateColumns: `repeat(${cols}, 1fr)` } }, deck.map((px, i) => el("button", { type: "button", ariaLabel: `第 ${i + 1} 張牌`, onclick: e => flip(e.currentTarget, px) }, el("img", { src: px, alt: "" }))));
  openStage(head(`翻牌記憶・${name}`, startMemo, info), grid);
  async function flip(b, px) {
    if (lock || b.classList.contains("open") || b.classList.contains("done")) return; b.classList.add("open"); sfx("tap"); open.push([b, px]); if (open.length < 2) return; lock = true; moves++; info.textContent = `${moves} 次`; const [[a, p], [c, q]] = open; open = [];
    if (p === q) { await sleep(220); a.className = c.className = "done"; done++; combo++; if (combo > 1) { bonus += combo; toast(`連續配對 ×${combo}！`, 900); } sfx("found"); lock = false; if (done === pairs) end(); } else { combo = 0; await sleep(720); a.classList.remove("open"); c.classList.remove("open"); lock = false; }
  }
  async function end() {
    const great = moves <= Math.ceil(pairs * 1.75), best = !P.memo.best[id] || moves < P.memo.best[id]; if (best) P.memo.best[id] = moves; P.memo.plays++; const coins = prize + bonus + (great ? Math.round(prize * 0.6) : 0); addCoins(coins); track("memo"); sfx("win"); const sp = await grantSpecials(null, null, new Date(), "memo"); await sleep(400);
    result({ win: true, title: "完成！", coins, sp, note: `用了 ${moves} 次翻完${best ? "，刷新最佳紀錄！" : `（最佳 ${P.memo.best[id]} 次）`}`, buttons: [["再玩一次", () => memo(m), "primary"], ["換難度", startMemo], ["返回", closeStage, "ghost"]] });
  }
}

// ---------- 好友對戰：把隊伍壓縮進網址 ----------
const TN = 24, EL = Object.keys(ELEMENTS), CT = Object.keys(CATS), b64 = u => btoa(String.fromCharCode(...u)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""), unb64 = s => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), c => c.charCodeAt(0));
const pipe = async (u, S, ...a) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(new S(...a))).arrayBuffer());
async function thumb(src) {   // 24×24、8 色
  const im = await loadImage(src), c = document.createElement("canvas"); c.width = c.height = TN; const x = c.getContext("2d", { willReadFrequently: true }); x.imageSmoothingQuality = "high"; x.drawImage(im, 0, 0, TN, TN); const d = x.getImageData(0, 0, TN, TN), pal = medianCut(d, 8); while (pal.length < 8) pal.push([0, 0, 0]);
  const out = new Uint8Array(24 + TN * TN * 3 / 8); pal.slice(0, 8).forEach((p, i) => p.forEach((v, j) => { out[i * 3 + j] = Math.max(0, Math.min(255, Math.round(v))); }));
  for (let i = 0; i < TN * TN; i++) { let b = 0, bd = 1e9; for (let k = 0; k < 8; k++) { const q = (d.data[i * 4] - out[k * 3]) ** 2 + (d.data[i * 4 + 1] - out[k * 3 + 1]) ** 2 + (d.data[i * 4 + 2] - out[k * 3 + 2]) ** 2; if (q < bd) { bd = q; b = k; } } const p = i * 3; for (let j = 0; j < 3; j++) if (b >> j & 1) out[24 + ((p + j) >> 3)] |= 1 << ((p + j) & 7); }
  return out;
}
function unthumb(u) { const c = document.createElement("canvas"); c.width = c.height = TN; const x = c.getContext("2d"), d = x.createImageData(TN, TN); for (let i = 0; i < TN * TN; i++) { let b = 0; for (let j = 0; j < 3; j++) if (u[24 + ((i * 3 + j) >> 3)] >> ((i * 3 + j) & 7) & 1) b |= 1 << j; d.data.set([u[b * 3], u[b * 3 + 1], u[b * 3 + 2], 255], i * 4); } x.putImageData(d, 0, 0); return c.toDataURL("image/png"); }
export async function encodeTeam(team, name) {
  const meta = [name.slice(0, 10), team.map(c => [c.name, RARITIES.findIndex(r => r.id === c.rarity), EL.indexOf(c.element), c.special ? -1 : c.face ? CT.indexOf("person") : CT.indexOf(c.cat), c.stats.atk, c.stats.def, c.stats.spd, c.lv || 1, c.shiny ? 1 : 0, c.monster || 0])], js = new TextEncoder().encode(JSON.stringify(meta)), th = await Promise.all(team.filter(c => !c.monster).map(c => thumb(artSrc(c)))), raw = new Uint8Array(2 + js.length + th.length * 240); raw[0] = js.length >> 8; raw[1] = js.length & 255; raw.set(js, 2); th.forEach((t, i) => raw.set(t, 2 + js.length + i * 240));
  return typeof CompressionStream === "undefined" ? "0" + b64(raw) : "1" + b64(await pipe(raw, CompressionStream, "deflate-raw"));
}
// 網址內容不可信：格式、範圍全部檢查，文字一律當純文字顯示
export async function decodeTeam(s) {
  if (typeof s !== "string" || s.length > 6000 || !/^[01][\w-]+$/.test(s)) throw new Error("format"); let u = unb64(s.slice(1)); if (s[0] === "1") u = await pipe(u, DecompressionStream, "deflate-raw"); if (u.length > 8000) throw new Error("size");
  const n = u[0] << 8 | u[1], [name, list] = JSON.parse(new TextDecoder().decode(u.subarray(2, 2 + n))); if (typeof name !== "string" || !Array.isArray(list) || !list.length || list.length > 3) throw new Error("team");
  const int = (v, lo, hi) => { if (!Number.isInteger(v)) throw new Error("number"); return Math.max(lo, Math.min(hi, v)); }; let at = 2 + n;
  const team = list.map(a => {
    const [nm, r, e, c, atk, def, spd, lv, sh, mon] = a, rar = RARITIES[int(r, 0, 4)].id, m = mon ? monsterById(String(mon)) : null, hi = Math.round(STAT_RANGES[rar][1] * 1.15); if (mon && !m) throw new Error("monster");
    const card = { id: "duel", name: String(nm).slice(0, 12), rarity: rar, element: EL[int(e, 0, EL.length - 1)], cat: c === -1 ? "special" : CT[int(c, 0, CT.length - 1)], special: c === -1 ? "duel" : undefined, kind: "", stats: { atk: int(atk, 10, hi), def: int(def, 10, hi), spd: int(spd, 10, hi) }, shiny: !!sh, lv: 1 }; card.lv = int(lv, 1, maxLv(card));
    if (m) Object.assign(card, { monster: m.id, family: m.family, name: m.name, element: m.element, rarity: m.rarity, cat: "monster", special: undefined }); else { if (u.length < at + 240) throw new Error("image"); card.px = unthumb(u.subarray(at, at + 240)); at += 240; } return card;
  });
  return { name: name.slice(0, 10) || "神祕的對手", team };
}
const linkOf = s => { const m = String(s).match(/#?duel=([\w-]+)/); return m ? m[1] : null; };
export function openDuel() {
  const team = getTeam(); openStage(head("好友對戰", closeStage, `${P.duel.w} 勝 ${P.duel.l} 敗`), el("p.hint", { style: { margin: 0, fontSize: "14px" } }, "把你的隊伍做成戰帖連結，傳給朋友。朋友打開連結，就能用自己的隊伍挑戰你！"), el("div.team-box", el("div.team-row", team.map(c => monTile(c, { showPower: true }))), el("div.syn", `總戰力 ${team.reduce((a, c) => a + power(c), 0)}`)),
    btn("製作戰帖並分享", async () => {
      const input = el("input", { type: "text", maxLength: 10, value: P.name || "", placeholder: "例如：小明" }), v = await dialog({ title: "你的名字", body: el("div.field", el("span", "朋友會看到這個名字"), input), buttons: [["取消", false, "ghost"], ["製作", true, "primary"]] }); if (!v) return; P.name = input.value.trim() || "神祕的對手"; save();
      const url = `${location.origin}${location.pathname}#duel=${await encodeTeam(getTeam(), P.name)}`, text = `${P.name} 在 SsCard 向你下戰帖！`;
      if (navigator.share) { try { await navigator.share({ title: "SsCard 戰帖", text, url }); return; } catch (e) { if (e.name === "AbortError") return; } }
      try { await navigator.clipboard.writeText(`${text}\n${url}`); toast("戰帖已複製，貼給朋友吧！"); } catch { const t = el("textarea", { value: url, readOnly: true, rows: 5 }); setTimeout(() => t.select(), 50); dialog({ title: "複製這個連結傳給朋友", body: t }); }
    }, "primary"),
    btn("貼上朋友的戰帖", async () => { const t = el("textarea", { rows: 4, placeholder: "把朋友傳來的連結貼在這裡" }), v = await dialog({ title: "貼上戰帖", body: t, buttons: [["取消", false, "ghost"], ["迎戰", true, "primary"]] }); if (!v) return; const s = linkOf(t.value); s ? accept(s) : toast("這不是戰帖連結"); }, "ghost"));
}
const borrow = lv => ["slime_water_1", "beast_fire_1", "plant_wood_1"].map(id => { const m = monsterById(id); return { id: "loan", monster: id, family: m.family, name: m.name, rarity: m.rarity, element: m.element, cat: "monster", stats: monsterStats(m), lv: Math.max(1, Math.min(40, lv)), loan: true }; });
async function accept(code) {
  let d; try { d = await decodeTeam(code); } catch (e) { console.warn(e); toast("這張戰帖壞掉了，請朋友再傳一次"); return; }
  const mine = getTeam(), loan = !mine.length, avg = Math.round(d.team.reduce((a, c) => a + c.lv, 0) / d.team.length), team = loan ? borrow(avg + 2) : mine;
  const go = await dialog({ title: `${d.name} 向你下戰帖！`, body: el("div", { style: { display: "flex", flexDirection: "column", gap: "12px" } }, el("div.team-row", d.team.map(c => monTile(c, { showPower: true }))), el("p", loan ? "你還沒有卡片，先借你三隻怪獸上場！" : `對手總戰力 ${d.team.reduce((a, c) => a + power(c), 0)}，你的隊伍 ${mine.reduce((a, c) => a + power(c), 0)}`)), buttons: [["下次再說", false, "ghost"], ["迎戰！", true, "primary"]] }); if (!go) return;
  const r = await battle({ ally: team, foes: d.team, bg: Math.floor(Math.random() * CHAPTERS.length), title: `對戰 ${d.name}`, tip: `${d.name} 的隊伍登場！` }); if (r.fled) { closeStage(); return; }
  const key = "d" + [...code].reduce((a, c) => (Math.imul(a, 31) + c.charCodeAt(0)) | 0, 7), today = dayKey(), fresh = P.seen[key] !== today; r.win ? P.duel.w++ : P.duel.l++; const coins = fresh ? (r.win ? 40 : 10) : 2; P.seen[key] = today; addCoins(coins); const sp = await grantSpecials(null, null, new Date(), "duel", { win: r.win });
  result({ win: r.win, title: r.win ? "你贏了！" : "惜敗", coins, sp, note: fresh ? `和 ${d.name} 的對戰結束了，記得回傳一張戰帖！` : "同一張戰帖一天只有第一次有完整獎勵。", buttons: [["再戰一次", () => accept(code), "primary"], ["回傳戰帖", () => (loadCards().length ? openDuel() : closeStage())], ["返回", closeStage, "ghost"]] });
}
export function checkDuelLink() { const s = linkOf(location.hash); if (!s) return; history.replaceState(null, "", location.pathname + location.search); accept(s); }
