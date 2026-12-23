// 對戰畫面：把 battle.js 的事件播放成動畫，並接收玩家操作
import { createBattle, act, sendNext, think, cur, canSkill, elemMul, GRADES, EN_MAX } from "./battle.js?v=14";
import { ELEMENTS, rarityById } from "./cardgen.js?v=14";
import { monsterPx } from "./monsters.js?v=14";
import { drawScene } from "./scene.js?v=14";
import { elementIcon } from "./render.js?v=14";
import { P, save } from "./player.js?v=14";
import { track } from "./tasks.js?v=14";
import { icon } from "./art.js?v=14";
import { $, el, btn, ask, sleep, sfx, buzz } from "./ui.js?v=14";

export function elCanvas(e) { const c = document.createElement("canvas"); c.width = c.height = 8; elementIcon(c.getContext("2d"), e, 0, 0, 1); c.setAttribute("role", "img"); c.setAttribute("aria-label", ELEMENTS[e].zh); return c; }
export const artSrc = c => c.px || (c.monster ? monsterPx(c.monster, { shiny: c.shiny }) : "");
const foeSrc = c => (c.monster ? monsterPx(c.monster, { shiny: c.shiny }) : c.px || "");

export function battle({ ally, foes, bg = 0, title = "", keep = null, cheer = 0, tip = "" }) {
  const root = $("stage"), B = createBattle({ ally, foe: foes, keep, cheer }), spd = () => (P.fast ? 0.5 : 1), T = ms => sleep(ms * spd());
  let choose = null, fled = false, closed = false;
  // ---------- 畫面 ----------
  const scene = document.createElement("canvas"); drawScene(scene, bg, foes.length);
  const mk = side => { const nm = el("b"), ic = el("span"), lv = el("span"), bar = el("i"), sh = el("u"), num = el("span"), st = el("span.st"); return { box: el("div", { className: "hud " + (side ? "f" : "a") }, el("div.n", ic, nm, lv), el("div.hp", bar, sh), el("div.m", num, st)), nm, ic, lv, bar, sh, num, st }; };
  const hud = [mk(0), mk(1)], sp = [el("div.sp.ally.idle"), el("div.sp.foe.idle")], intent = el("div.intent"), fx = el("div.fx"), log = el("div.log", { ariaLive: "polite" }, tip || "選擇行動吧！"), arena = el("div.arena", scene, sp[1], sp[0], hud[1].box, hud[0].box, intent, fx);
  const pips = el("div.en"), bAtk = el("button.btn", { type: "button" }), bSk = el("button.btn.skill", { type: "button" }), bGd = el("button.btn", { type: "button" }), team = el("div.bt-team"), foesLeft = el("span");
  const bAuto = el("button.chip", { type: "button" }, "自動"), bFast = el("button.chip", { type: "button" }, "加速"), bFlee = el("button.chip", { type: "button" }, "撤退");
  const box = el("div.stage-in.bt", el("div.bt-top", el("b", title), foesLeft, bAuto, bFast, bFlee), arena, log, pips, el("div.acts", bAtk, bSk, bGd), team);
  root.replaceChildren(box); root.classList.remove("hidden"); root.scrollTop = 0;
  const say = t => { log.textContent = t; };
  const mine = i => (i === 0 ? "" : "對手");

  function setHud(i, u = cur(B, i)) {
    const h = hud[i]; h.nm.textContent = u.name; h.lv.textContent = `Lv.${u.lv}`; h.ic.replaceChildren(elCanvas(u.el)); hp(i, u.hp, u.shield, u);
    h.st.textContent = [u.shield > 0 && "護盾", u.atkUp && "攻↑", u.defUp && "防↑", u.evade > 0 && "閃避", u.poison > 0 && "中毒", u.stun && "暈眩", u.rage && "狂暴"].filter(Boolean).join(" ");
  }
  function hp(i, v, shield = 0, u = cur(B, i)) { const h = hud[i], p = Math.max(0, v) / u.max; h.bar.style.width = `${p * 100}%`; h.bar.className = p < 0.25 ? "low" : p < 0.5 ? "mid" : ""; h.sh.style.width = `${Math.min(100, shield / u.max * 100)}%`; h.num.textContent = `${Math.max(0, v)} / ${u.max}`; }
  function setSprite(i, u = cur(B, i)) {
    const c = u.card, s = sp[i], rc = rarityById(c.rarity).color; s.style.setProperty("--rc", rc); s.className = "sp idle " + (i ? "foe" : "ally") + (u.boss ? " boss" : "") + (i && !c.monster ? " foe-card" : "");
    const im = el("img", { src: i ? foeSrc(c) : artSrc(c), alt: "" }); s.replaceChildren(i && c.monster ? im : el("div.frame", im));
  }
  const order = () => {
    const s = B.s[0], u = cur(B, 0), adv = elemMul(u.el, cur(B, 1).el), my = !!choose && !B.need;
    pips.replaceChildren("能量", ...Array.from({ length: EN_MAX }, (_, k) => el("i", { className: k < s.en ? "on" : "" })), el("span", { style: { color: adv > 1 ? "#7ee07a" : adv < 1 ? "#ff9c9c" : "" } }, adv > 1 ? "屬性有利" : adv < 1 ? "屬性不利" : ""));
    bAtk.replaceChildren("攻擊", el("small", "能量 +1")); bSk.replaceChildren(u.sk.name, el("small", `能量 ${u.sk.cost}・${u.sk.desc}`)); bGd.replaceChildren("防禦", el("small", "能量 +1"));
    bAtk.disabled = bGd.disabled = !my; bSk.disabled = !my || !canSkill(B, 0);
    team.replaceChildren(...s.units.map((x, k) => { const p = x.hp / x.max, b = el("button", { type: "button", className: (k === s.cur ? "cur" : "") + (x.hp <= 0 ? " ko" : B.need || (my && k !== s.cur) ? (B.need ? " pickme" : "") : ""), disabled: x.hp <= 0 || k === s.cur || !choose, onclick: () => choose?.({ type: "switch", to: k }) }, el("img", { src: artSrc(x.card), alt: "" }), el("div.bd", el("span", x.name), el("div.hp", el("i", { className: p < 0.25 ? "low" : p < 0.5 ? "mid" : "", style: { width: `${p * 100}%` } })), el("span", { style: { color: ELEMENTS[x.el].color } }, `${ELEMENTS[x.el].zh}屬性`))); return b; }));
    foesLeft.textContent = B.s[1].units.length > 1 ? `對手 ${B.s[1].units.filter(x => x.hp > 0).length}/${B.s[1].units.length}` : "";
    const e = B.intent, f = cur(B, 1); intent.className = "intent" + (e?.type === "guard" ? " guard" : ""); intent.replaceChildren(icon(e?.type === "skill" ? "bolt" : e?.type === "guard" ? "shield" : "sword", 14), f.stun ? "暈眩中" : e?.type === "skill" ? f.sk.name : e?.type === "guard" ? "準備防禦" : "準備攻擊"); intent.classList.toggle("hidden", !!B.over || B.need);
    bAuto.classList.toggle("on", P.auto); bFast.classList.toggle("on", P.fast);
  };
  // ---------- 特效 ----------
  function pop(i, text, cls = "") { const d = el("div", { className: "dmg " + cls, style: { left: (i ? 70 : 27) + (Math.random() * 10 - 5) + "%", top: (i ? 32 : 62) + (cls === "txt" ? -11 : Math.random() * 8) + "%" } }, text); fx.append(d); setTimeout(() => d.remove(), 950); }
  function burst(i, color, n = 12) {
    for (let k = 0; k < n; k++) { const s = 4 + Math.random() * 7, d = el("i", { style: { position: "absolute", left: (i ? 71 : 26) + "%", top: (i ? 46 : 76) + "%", width: s + "px", height: s + "px", background: color } }); fx.append(d); const a = Math.random() * 6.28, r = 30 + Math.random() * 60; d.animate([{ transform: "translate(0,0)", opacity: 1 }, { transform: `translate(${Math.cos(a) * r}px,${Math.sin(a) * r}px)`, opacity: 0 }], { duration: 420 + Math.random() * 260, easing: "steps(9)" }).onfinish = () => d.remove(); setTimeout(() => d.remove(), 900); }
  }
  const flash = (n, cls, ms) => { n.classList.remove(cls); void n.offsetWidth; n.classList.add(cls); setTimeout(() => n.classList.remove(cls), ms); };
  async function play(ev) {
    for (const e of ev) {
      const i = e.side, u = i != null ? cur(B, i) : null, nm = u ? mine(i) + u.name : "";
      if (e.t === "attack") { say(`${nm}的攻擊！`); flash(sp[i], i ? "lunge-f" : "lunge-a", 190); await T(170); }
      else if (e.t === "skill") { say(`${nm}使出了「${e.name}」！`); sfx("skill"); burst(i, ELEMENTS[u.el].color, 8); await T(430); flash(sp[i], i ? "lunge-f" : "lunge-a", 190); await T(150); if (i === 0) track("skill"); }
      else if (e.t === "hit") {
        const c = cur(B, 1 - i); hp(i, e.hp, e.shield); flash(sp[i], "hurt", 280); burst(i, ELEMENTS[c.el].color, e.crit ? 18 : 9); pop(i, String(e.dmg), e.crit ? "crit" : e.adv > 1 ? "weak" : e.adv < 1 ? "res" : "");
        sfx(e.crit ? "crit" : e.guard ? "guard" : "hit"); if (e.crit) { flash(arena, "shake", 320); buzz(30); } if (e.crit) pop(i, "爆擊！", "txt"); else if (e.adv > 1 && Math.random() < 0.6) pop(i, "效果絕佳", "txt"); await T(e.crit ? 360 : 250);
      }
      else if (e.t === "evade") { pop(i, "閃開了", "txt"); await T(260); }
      else if (e.t === "heal") { if (e.idx == null || e.idx === B.s[i].cur) { hp(i, e.hp, cur(B, i).shield); if (e.amt > 0) { pop(i, `+${e.amt}`, "heal"); sfx("heal"); await T(260); } } }
      else if (e.t === "shield") { pop(i, "護盾", "txt"); sfx("guard"); await T(220); }
      else if (e.t === "buff") { pop(i, { atkUp: "攻擊上升", defUp: "防禦上升", evade: "閃避準備" }[e.key], "txt"); await T(200); }
      else if (e.t === "poison") { pop(i, "中毒", "txt"); await T(200); }
      else if (e.t === "stun") { pop(i, "暈眩！", "txt"); await T(240); }
      else if (e.t === "stunned") { say(`${nm}頭暈目眩，動不了！`); await T(620); }
      else if (e.t === "guard") { say(`${nm}擺出防禦姿勢。`); sfx("guard"); await T(380); }
      else if (e.t === "recoil") { hp(i, e.hp); pop(i, `-${e.dmg}`, "res"); await T(240); }
      else if (e.t === "dot") { hp(i, e.hp); pop(i, `-${e.dmg}`, "res"); say(`${nm}受到中毒傷害。`); await T(420); }
      else if (e.t === "rage") { say(`${nm}進入狂暴狀態，攻擊力上升！`); burst(i, "#ff5f6d", 24); flash(arena, "shake", 320); sfx("ko"); await T(760); }
      else if (e.t === "ko") { say(`${mine(i)}${e.name}倒下了！`); sfx("ko"); sp[i].classList.remove("idle"); sp[i].classList.add("out"); await T(640); }
      else if (e.t === "enter") { setSprite(i); setHud(i); say(i ? `對手派出了${cur(B, 1).name}！` : `${cur(B, 0).name}上場！`); sp[i].animate([{ transform: `translateX(${i ? 60 : -60}px)`, opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260, easing: "steps(6)" }); await T(480); }
    }
    setHud(0); setHud(1); if (!B.over) order();
  }
  // ---------- 時機判定 ----------
  function timing(kind) {
    return new Promise(res => {
      const w = kind === "skill" ? 0.8 : 1, c = 0.3 + Math.random() * 0.42, z = (a, cls) => el("span", { className: "z " + cls, style: { left: `${(c - a) * 100}%`, width: `${a * 200}%` } }), mark = el("span.mk"), bar = el("div.tb", z(0.24 * w, "g"), z(0.115 * w, "r"), z(0.042 * w, "p"), mark), pane = el("div.timing", bar, "點一下畫面，停在黃色區塊！"), catcher = el("div.tapall"); arena.append(pane); root.append(catcher);
      const t0 = performance.now(), sweep = kind === "skill" ? 780 : 900; let pos = 0, raf, end = false;
      const step = t => { const k = (t - t0) / sweep; pos = k % 2 < 1 ? k % 1 : 1 - (k % 1); mark.style.left = `${pos * 100}%`; if (k > 4) finish(true); else raf = requestAnimationFrame(step); };
      const finish = late => { if (end) return; end = true; cancelAnimationFrame(raf); clearTimeout(guard); catcher.remove(); document.removeEventListener("keydown", key, true); const d = Math.abs(pos - c), g = late ? 0 : d <= 0.042 * w ? 3 : d <= 0.115 * w ? 2 : d <= 0.24 * w ? 1 : 0; pane.remove(); const G = GRADES[g], n = el("div", { className: "grade " + G.id }, G.zh); arena.append(n); setTimeout(() => n.remove(), 700); if (g === 3) { sfx("perfect"); P.perfects++; track("perfect"); } else sfx("tick"); res(g); };
      const tap = e => { e.preventDefault(); e.stopPropagation(); finish(false); }, key = e => { if (e.code === "Space" || e.code === "Enter") { e.preventDefault(); e.stopPropagation(); finish(false); } };
      const guard = setTimeout(() => finish(true), sweep * 4 + 900);   // 分頁在背景時動畫會停，避免卡住
      catcher.addEventListener("pointerdown", tap); document.addEventListener("keydown", key, true); raf = requestAnimationFrame(step);
    });
  }
  const wait = () => new Promise(res => { choose = a => { choose = null; res(a); }; order(); });
  bAtk.onclick = () => choose?.({ type: "attack" }); bSk.onclick = () => canSkill(B, 0) && choose?.({ type: "skill" }); bGd.onclick = () => choose?.({ type: "guard" });
  bAuto.onclick = () => { P.auto = !P.auto; save(); order(); if (P.auto && choose) choose({ type: "auto" }); }; bFast.onclick = () => { P.fast = !P.fast; save(); order(); };
  bFlee.onclick = async () => { if (closed) return; if (await ask("要撤退嗎？", "撤退不會失去任何卡片，但這場對戰就不算數了。", "撤退", "繼續打")) { fled = true; if (choose) choose({ type: "flee" }); } };
  const autoNext = () => { const u = B.s[0].units, f = cur(B, 1), ok = u.map((x, k) => [x, k]).filter(([x]) => x.hp > 0); return (ok.find(([x]) => elemMul(x.el, f.el) > 1) || ok.find(([x]) => elemMul(x.el, f.el) === 1) || ok[0])[1]; };

  return (async () => {
    setSprite(0); setSprite(1); setHud(0); setHud(1); order();
    if (B.syn[0].length) { say(B.syn[0].map(s => `${s.name}！${s.desc}`).join("　")); await T(1100); }
    while (!B.over && !fled) {
      if (B.need) { say("選擇下一張上場的卡！"); let k; if (P.auto) { await T(300); k = autoNext(); } else { const a = await wait(); if (fled) break; k = a.type === "switch" ? a.to : autoNext(); } await play(sendNext(B, k)); continue; }
      let a = P.auto ? think(B, 0) : await wait(); if (fled) break; if (a.type === "auto") a = think(B, 0);
      order(); let g = 1; if (!P.auto && a.type !== "switch") { g = await timing(a.type); if (fled) break; }
      await play(act(B, a, g));
      if (P.auto) await T(140);
    }
    closed = true; const win = B.over === "win"; order(); if (!fled) { say(win ? "勝利！" : "全隊都倒下了…"); sfx(win ? "win" : "lose"); await T(900); }
    if (win) { P.wins++; track("win"); } else if (!fled) P.losses++; save();
    return { win, fled, turns: B.turn, kos: B.kos, perfects: B.perfects, hp: B.s[0].units.map(u => u.hp / u.max) };
  })();
}
export { btn };
