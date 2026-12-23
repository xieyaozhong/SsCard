// 對戰規則（純邏輯，不碰畫面）：3 對 3、一次上場一張、屬性相剋、能量、技能
import { RARITIES } from "./cardgen.js?v=14";

// ---------- 屬性相剋：水 → 火 → 木 → 土 → 風 → 水，光暗互剋 ----------
export const BEATS = { water: "fire", fire: "wood", wood: "earth", earth: "wind", wind: "water" };
export function elemMul(a, d) {
  if (BEATS[a] === d) return 1.5;
  if (BEATS[d] === a) return 0.7;
  if ((a === "light" && d === "dark") || (a === "dark" && d === "light")) return 1.5;
  return 1;
}

// ---------- 等級 ----------
export const MAX_LV = { N: 30, R: 40, SR: 50, SSR: 60, UR: 70 };
export const maxLv = c => MAX_LV[c.rarity] || 30;
export const expNeed = lv => Math.round(24 + 9 * lv + 1.5 * lv * lv);
const lvMul = lv => 1 + 0.07 * (lv - 1);
export function battleStats(c) {
  const m = lvMul(c.lv || 1) * (c.shiny ? 1.08 : 1), s = c.stats;
  return { atk: Math.round(s.atk * m), def: Math.round(s.def * m), spd: Math.round(s.spd * m), hp: Math.round((s.def * 2.6 + s.atk * 0.9 + 130) * m) };
}
export const power = c => { const b = battleStats(c); return Math.round(b.atk * 1.1 + b.def * 0.9 + b.spd * 0.5 + b.hp * 0.12); };
// 加經驗值，回傳升了幾級（直接改 card）
export function gainExp(c, n) {
  let up = 0; c.lv = c.lv || 1; c.exp = (c.exp || 0) + Math.round(n);
  while (c.lv < maxLv(c) && c.exp >= expNeed(c.lv)) { c.exp -= expNeed(c.lv); c.lv++; up++; }
  if (c.lv >= maxLv(c)) c.exp = 0;
  return up;
}

// ---------- 技能：由卡片類別決定 ----------
// p 威力、n 次數、cost 能量、crit 額外爆擊、heal 自我回復、team 全隊回復、shield 護盾、atkUp/defUp 強化、evade 閃避、poison 中毒回合、stun 暈眩機率、
// recoil 反傷、drain 吸血、pierce 無視防禦、fast 先攻、true 無視相剋、en 回復能量、rand 隨機效果
const S = (name, desc, o) => ({ cost: 3, n: 1, p: 0, name, desc, ...o });
export const SKILLS = {
  dog: S("忠犬守護", "攻擊並獲得護盾", { p: 1.4, shield: 0.2 }),
  cat: S("貓步連爪", "連續抓三下，容易爆擊", { p: 0.62, n: 3, crit: 0.15 }),
  mammal: S("野性衝刺", "全力衝撞對手", { p: 1.95 }),
  bird: S("俯衝突襲", "必定先手的快速攻擊", { p: 1.35, cost: 2, fast: true }),
  fish: S("水花飛濺", "攻擊並回復少量體力", { p: 1.5, heal: 0.1 }),
  sea: S("深海漩渦", "攻擊，有機會讓對手暈眩", { p: 1.55, stun: 0.28 }),
  amphib: S("黏液陷阱", "攻擊並使對手中毒", { p: 0.95, poison: 3, cost: 2 }),
  reptile: S("鱗甲反擊", "攻擊並提高防禦", { p: 1.35, defUp: 1.35 }),
  bug: S("蟲群亂舞", "連續攻擊五次", { p: 0.4, n: 5 }),
  plant: S("光合作用", "大量回復體力並提高防禦", { heal: 0.36, defUp: 1.25 }),
  flower: S("花瓣風暴", "攻擊並回復體力", { p: 1.4, heal: 0.13 }),
  fruit: S("鮮果能量", "回復體力並多得能量", { heal: 0.24, en: 1, cost: 2 }),
  food: S("飽足一擊", "攻擊並回復體力", { p: 1.3, heal: 0.17 }),
  dish: S("熱騰騰攻勢", "攻擊並燙傷對手", { p: 1.5, poison: 2 }),
  dessert: S("甜蜜誘惑", "攻擊，很可能讓對手暈頭轉向", { p: 1.05, stun: 0.45 }),
  drink: S("冰涼暢飲", "回復全隊體力", { team: 0.15, cost: 2 }),
  scene: S("天地共鳴", "無視屬性相剋的強力攻擊", { p: 2.3, true: true, cost: 4 }),
  nature: S("自然之怒", "召喚天氣的強力攻擊", { p: 2.4, cost: 4 }),
  landmark: S("世界奇觀", "攻擊並獲得厚實護盾", { p: 1.6, shield: 0.28, cost: 4 }),
  building: S("銅牆鐵壁", "獲得大量護盾並提高防禦", { shield: 0.42, defUp: 1.3 }),
  person: S("振奮鼓舞", "攻擊並大幅提高攻擊力", { p: 0.9, atkUp: 1.45 }),
  vehicle: S("全速衝撞", "超強攻擊，但自己也會受傷", { p: 2.35, recoil: 0.1 }),
  music: S("催眠旋律", "攻擊，高機率讓對手睡著", { p: 0.95, stun: 0.6 }),
  wear: S("華麗變裝", "攻擊並閃避下一次攻擊", { p: 0.95, evade: 1, cost: 2 }),
  tech: S("過載電擊", "攻擊，有機會麻痺對手", { p: 1.6, stun: 0.3 }),
  sport: S("全力一擊", "很容易爆擊的攻擊", { p: 1.75, crit: 0.35 }),
  home: S("溫暖小窩", "回復全隊體力並獲得護盾", { team: 0.14, shield: 0.14 }),
  kitchen: S("主廚特製", "攻擊並提高攻擊力", { p: 1.25, atkUp: 1.3 }),
  stationery: S("靈感爆發", "提高攻擊力並補充能量", { p: 0.7, atkUp: 1.35, en: 1, cost: 2 }),
  toy: S("玩具大進擊", "連續攻擊四次", { p: 0.5, n: 4 }),
  tool: S("精準拆解", "無視對手一半防禦", { p: 1.5, pierce: 0.5 }),
  culture: S("祈福庇佑", "回復全隊體力並提高防禦", { team: 0.13, defUp: 1.35 }),
  item: S("神奇道具", "攻擊並觸發隨機效果", { p: 1.2, rand: true, cost: 2 }),
  mystery: S("謎之力量", "誰也不知道會發生什麼事", { p: 1.6, rand: true }),
  special: S("特殊光輝", "強力攻擊並回復體力", { p: 1.9, heal: 0.14, cost: 4 }),
  // 怪獸
  slime: S("黏彈分裂", "攻擊並回復體力", { p: 1.05, heal: 0.22 }),
  beast: S("撕裂利爪", "兇猛的攻擊", { p: 1.95 }),
  mbird: S("疾風羽刃", "連續射出三片羽毛", { p: 0.66, n: 3, crit: 0.1 }),
  mfish: S("怒濤水柱", "強力水柱，可能讓對手暈眩", { p: 1.65, stun: 0.2 }),
  golem: S("巨岩重壓", "沉重的一擊並提高防禦", { p: 1.7, defUp: 1.25 }),
  ghost: S("魂魄吸取", "吸取對手的體力", { p: 1.35, drain: 0.6 }),
  mplant: S("荊棘纏繞", "攻擊並使對手中毒", { p: 1.15, poison: 3 }),
  mbug: S("尖刺突襲", "容易爆擊的突刺", { p: 1.55, crit: 0.3 }),
  dragon: S("龍之吐息", "毀滅性的吐息", { p: 2.6, cost: 4 }),
  robot: S("雷射光束", "無視部分防禦的光束", { p: 1.65, pierce: 0.4 }),
};
const MON_SKILL = { bird: "mbird", fish: "mfish", plant: "mplant", bug: "mbug" };
export function skillOf(c) {
  if (c.monster) { const f = c.monster.startsWith("boss_") ? c.family || "dragon" : c.monster.split("_")[0]; return SKILLS[MON_SKILL[f] || f] || SKILLS.slime; }
  if (c.special) return SKILLS.special;
  if (c.face) return SKILLS.person;
  return SKILLS[c.cat] || SKILLS.item;
}

// ---------- 隊伍共鳴 ----------
export function synergy(cards) {
  const out = [], n = cards.length; if (n < 3) return out;
  const el = new Set(cards.map(c => c.element)), cat = new Set(cards.map(c => (c.monster ? "monster" : c.special ? "special" : c.cat)));
  if (el.size === 1) out.push({ key: "atk", mul: 1.15, name: "屬性共鳴", desc: "三張同屬性：攻擊 +15%" });
  if (el.size === n) out.push({ key: "all", mul: 1.06, name: "元素平衡", desc: "三張不同屬性：全能力 +6%" });
  if (cat.size === 1) out.push({ key: "hp", mul: 1.12, name: "同伴情誼", desc: "三張同類別：體力 +12%" });
  return out;
}

// ---------- 對戰 ----------
function unit(c, syn, hpKeep) {
  const b = battleStats(c), mul = k => syn.reduce((a, s) => (s.key === k || s.key === "all" ? a * s.mul : a), 1);
  const hp = Math.round(b.hp * mul("hp")), sk = skillOf(c);
  return { card: c, name: c.name, el: c.element, lv: c.lv || 1, atk: b.atk * mul("atk"), def: b.def * mul("def"), spd: b.spd * mul("spd"), max: hp, hp: hpKeep != null ? Math.max(0, Math.min(hp, Math.round(hp * hpKeep))) : hp,
    sk, shield: 0, atkUp: null, defUp: null, evade: 0, poison: 0, stun: false, guard: 0, boss: !!c.boss, rage: false };
}
// cheer：連敗鼓舞（最多 8 層，每層全能力 +6%）
export const cheerPct = n => 6 * Math.min(8, n);
export function createBattle({ ally, foe, rng = Math.random, keep = null, cheer = 0 }) {
  const sa = synergy(ally), sf = synergy(foe); if (cheer > 0) sa.push({ key: "all", mul: 1 + cheerPct(cheer) / 100, name: "再接再厲", desc: `全能力 +${cheerPct(cheer)}%` });
  const B = { rng, turn: 1, over: null, need: false, perfects: 0, kos: 0, syn: [sa, sf], s: [
    { units: ally.map((c, i) => unit(c, sa, keep ? keep[i] : null)), cur: 0, en: 1 },
    { units: foe.map(c => unit(c, sf)), cur: 0, en: 0 }] };
  if (B.s[0].units[0].hp <= 0) B.s[0].cur = B.s[0].units.findIndex(u => u.hp > 0);
  B.intent = think(B, 1); return B;
}
export const cur = (B, i) => B.s[i].units[B.s[i].cur];
const alive = s => s.units.filter(u => u.hp > 0).length;
export const EN_MAX = 5;
export const canSkill = (B, i) => B.s[i].en >= cur(B, i).sk.cost;

// 電腦的決定（side 1 的意圖會先顯示給玩家看）
export function think(B, i) {
  const s = B.s[i], me = cur(B, i), he = cur(B, 1 - i), r = B.rng();
  if (i === 0) {   // 自動模式
    const adv = elemMul(me.el, he.el);
    if (adv < 1 && r < 0.5) { const k = s.units.findIndex((u, j) => j !== s.cur && u.hp > u.max * 0.45 && elemMul(u.el, he.el) > 1); if (k >= 0) return { type: "switch", to: k }; }
    if (canSkill(B, i) && !(me.sk.heal > 0.2 && !me.sk.p && me.hp > me.max * 0.75)) return { type: "skill" };
    if (B.intent?.type === "skill" && me.hp < me.max * 0.6 && r < 0.6) return { type: "guard" };
    return { type: "attack" };
  }
  if (canSkill(B, i) && r < (me.boss ? 0.85 : 0.7)) return { type: "skill" };
  if (me.hp < me.max * 0.35 && r > 0.82) return { type: "guard" };
  return { type: "attack" };
}

export const GRADES = [{ id: "miss", zh: "失準", mul: 0.75 }, { id: "good", zh: "不錯", mul: 1 }, { id: "great", zh: "很棒！", mul: 1.15 }, { id: "perfect", zh: "完美！！", mul: 1.35 }];

function strike(B, ev, i, sk, grade) {
  const me = cur(B, i), he = cur(B, 1 - i), rng = B.rng, basic = !sk;
  const o = sk || { p: 1, n: 1 }, g = GRADES[grade].mul, hits = o.p ? o.n : 0; let total = 0;
  for (let h = 0; h < hits && he.hp > 0; h++) {
    if (he.evade > 0) { he.evade--; ev.push({ t: "evade", side: 1 - i }); continue; }
    if (rng() < Math.min(0.12, Math.max(0, (he.spd / me.spd - 1) * 0.12))) { ev.push({ t: "evade", side: 1 - i }); continue; }
    const adv = o.true ? Math.max(1, elemMul(me.el, he.el)) : elemMul(me.el, he.el);
    const atk = me.atk * (me.atkUp ? me.atkUp.m : 1) * (me.rage ? 1.25 : 1), def = he.def * (he.defUp ? he.defUp.m : 1) * (1 - (o.pierce || 0));
    const crit = rng() < 0.06 + (o.crit || 0) + Math.min(0.08, Math.max(0, (me.spd / he.spd - 1) * 0.08)) + (grade === 3 ? 0.08 : 0);
    let d = atk * o.p * (atk / (atk + def * 0.9)) * 1.7 * adv * g * (crit ? 1.6 : 1) * (0.93 + rng() * 0.14);
    if (he.guard) d *= he.guard;
    d = Math.max(1, Math.round(d)); let abs = 0;
    if (he.shield > 0) { abs = Math.min(he.shield, d); he.shield -= abs; }
    he.hp = Math.max(0, he.hp - (d - abs)); total += d - abs;
    ev.push({ t: "hit", side: 1 - i, dmg: d, abs, crit, adv, hp: he.hp, shield: he.shield, basic, guard: !!he.guard });
  }
  return total;
}
function heal(ev, i, u, frac, idx) { if (u.hp <= 0) return; const a = Math.min(u.max - u.hp, Math.round(u.max * frac)); u.hp += a; ev.push({ t: "heal", side: i, amt: a, hp: u.hp, idx }); }
function useSkill(B, ev, i, grade) {
  const s = B.s[i], me = cur(B, i), he = cur(B, 1 - i), sk = me.sk; s.en -= sk.cost;
  ev.push({ t: "skill", side: i, name: sk.name });
  const g = GRADES[grade].mul, total = strike(B, ev, i, sk, grade), soft = 0.7 + 0.3 * g;
  let x = sk; if (sk.rand) x = { ...sk, ...[{ stun: 0.7 }, { heal: 0.2 }, { shield: 0.25 }, { atkUp: 1.4 }, { poison: 3 }, { en: 2 }][Math.floor(B.rng() * 6)] };
  if (x.heal) heal(ev, i, me, x.heal * soft); if (x.team) s.units.forEach((u, k) => heal(ev, i, u, x.team * soft, k));
  if (x.drain && total) heal(ev, i, me, total * x.drain / me.max);
  if (x.shield) { me.shield = Math.min(me.max * 0.6, me.shield + Math.round(me.max * x.shield * soft)); ev.push({ t: "shield", side: i, val: me.shield }); }
  if (x.atkUp) { me.atkUp = { m: x.atkUp, n: 3 }; ev.push({ t: "buff", side: i, key: "atkUp" }); } if (x.defUp) { me.defUp = { m: x.defUp, n: 3 }; ev.push({ t: "buff", side: i, key: "defUp" }); }
  if (x.evade) { me.evade = 1; ev.push({ t: "buff", side: i, key: "evade" }); } if (x.en) { s.en = Math.min(EN_MAX, s.en + x.en); }
  if (he.hp > 0 && x.poison) { he.poison = Math.max(he.poison, x.poison); ev.push({ t: "poison", side: 1 - i }); }
  if (he.hp > 0 && x.stun && B.rng() < x.stun * (he.boss ? 0.5 : 1)) { he.stun = true; ev.push({ t: "stun", side: 1 - i }); }
  if (x.recoil) { const d = Math.max(1, Math.round(me.max * x.recoil)); me.hp = Math.max(1, me.hp - d); ev.push({ t: "recoil", side: i, dmg: d, hp: me.hp }); }
}
function checkKO(B, ev) {
  for (const i of [1, 0]) {
    const s = B.s[i], u = cur(B, i); if (u.hp > 0) continue;
    if (!u.out) { u.out = true; ev.push({ t: "ko", side: i, name: u.name }); if (i === 0) B.kos++; }
    if (!alive(s)) { B.over = i === 1 ? "win" : "lose"; ev.push({ t: "end", win: i === 1 }); return true; }
    if (i === 1) { s.cur = s.units.findIndex(x => x.hp > 0); ev.push({ t: "enter", side: 1, to: s.cur }); } else B.need = true;
  }
  return false;
}
// 執行一回合。a 是玩家的行動，grade 是時機判定（0–3）
export function act(B, a, grade = 1) {
  const ev = [], e = B.intent; if (B.over || B.need) return ev;
  if (grade === 3 && a.type !== "switch") { B.perfects++; }
  const plan = [[0, a, grade], [1, e, B.rng() < 0.25 ? 2 : 1]];
  for (const [i, x, g] of plan) { const u = cur(B, i); u.guard = 0; if (x.type === "guard" && !u.stun) { u.guard = g === 3 ? 0.2 : g === 2 ? 0.32 : g === 1 ? 0.42 : 0.6; } }
  if (a.type === "switch") { B.s[0].cur = a.to; cur(B, 0).guard = 0.65; ev.push({ t: "enter", side: 0, to: a.to }); }
  const sp = i => cur(B, i).spd * (0.92 + B.rng() * 0.16) + ((i ? e : a).type === "skill" && cur(B, i).sk.fast ? 1e6 : 0) + ((i ? e : a).type === "guard" ? 1e7 : 0);
  const order = sp(0) >= sp(1) ? [0, 1] : [1, 0];
  for (const i of order) {
    const [, x, g] = plan[i], me = cur(B, i), s = B.s[i]; if (me.hp <= 0 || cur(B, 1 - i).hp <= 0 || x.type === "switch") continue;
    if (me.stun) { me.stun = false; ev.push({ t: "stunned", side: i }); continue; }
    if (x.type === "guard") { s.en = Math.min(EN_MAX, s.en + 1); ev.push({ t: "guard", side: i }); }
    else if (x.type === "skill" && s.en >= me.sk.cost) useSkill(B, ev, i, g);
    else { ev.push({ t: "attack", side: i }); strike(B, ev, i, null, g); s.en = Math.min(EN_MAX, s.en + 1); }
    if (i === 0 && g === 3) s.en = Math.min(EN_MAX, s.en + 1);
    const he = cur(B, 1 - i); if (he.boss && !he.rage && he.hp > 0 && he.hp < he.max * 0.5) { he.rage = true; ev.push({ t: "rage", side: 1 - i }); }
  }
  for (const i of [0, 1]) {
    const u = cur(B, i); if (u.hp <= 0) continue;
    if (u.poison > 0) { u.poison--; const d = Math.max(1, Math.round(u.max * (u.boss ? 0.04 : 0.07))); u.hp = Math.max(0, u.hp - d); ev.push({ t: "dot", side: i, dmg: d, hp: u.hp }); }
    for (const k of ["atkUp", "defUp"]) if (u[k] && --u[k].n <= 0) u[k] = null;
    u.guard = 0;
  }
  checkKO(B, ev); if (!B.over) { B.turn++; if (B.turn > 60) { B.over = "lose"; ev.push({ t: "end", win: false, timeout: true }); } else B.intent = think(B, 1); }
  return ev;
}
// 我方倒下後換上下一張
export function sendNext(B, k) { B.s[0].cur = k; B.need = false; return [{ t: "enter", side: 0, to: k }]; }
export const rarityRank = r => RARITIES.findIndex(x => x.id === r);
