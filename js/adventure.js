// 冒險地圖：10 章 × 6 關、困難模式、無盡塔；敵人與獎勵都由固定種子產生
import { mulberry32 } from "./cardgen.js?v=14";
import { MONSTERS, BOSSES, monsterById, monsterStats } from "./monsters.js?v=14";

export const CHAPTERS = [
  { name: "新手草原", els: ["wood", "wood", "earth"], fams: ["slime", "plant", "beast", "bug"], sky: ["#7ec8f2", "#bfe8f7"], ground: ["#4c9a4a", "#3a7a3c"], deco: "tree", intro: "微風吹過的翠綠草原，怪獸們正在打瞌睡。先從這裡練習吧！" },
  { name: "潮汐海灣", els: ["water", "water", "wind"], fams: ["fish", "slime", "bird", "ghost"], sky: ["#5aa9e6", "#a9dcf5"], ground: ["#e2c27a", "#c9a45c"], deco: "wave", intro: "海浪拍打著沙灘，水面下好像有什麼在移動。" },
  { name: "赤焰火山", els: ["fire", "fire", "earth"], fams: ["beast", "golem", "dragon", "slime"], sky: ["#5a1a1e", "#c2472e"], ground: ["#4a2a28", "#331a1c"], deco: "lava", intro: "空氣熱得發燙，腳下的岩漿隨時可能噴發。" },
  { name: "疾風峽谷", els: ["wind", "wind", "light"], fams: ["bird", "bug", "ghost", "dragon"], sky: ["#8fd6d0", "#e4f7f0"], ground: ["#a98a6a", "#86694c"], deco: "rock", intro: "狂風在岩壁間呼嘯，站都站不穩。" },
  { name: "遠古遺跡", els: ["earth", "earth", "light"], fams: ["golem", "bug", "ghost", "plant"], sky: ["#c9a15c", "#f0d9a0"], ground: ["#9a7b4c", "#775c36"], deco: "pillar", intro: "沙塵下埋著失落的文明，石像的眼睛突然亮了起來。" },
  { name: "霓虹都市", els: ["light", "dark", "wind"], fams: ["robot", "ghost", "slime", "bird"], sky: ["#1a1440", "#5a2a7a"], ground: ["#2a2c50", "#1a1b38"], deco: "city", intro: "永遠不睡覺的城市，招牌的光芒裡藏著怪獸。" },
  { name: "幽影森林", els: ["dark", "dark", "wood"], fams: ["ghost", "plant", "beast", "bug"], sky: ["#150f2c", "#3a2a5c"], ground: ["#22301f", "#141d14"], deco: "dead", intro: "霧氣濃得看不見前方，遠處有一盞燈在搖晃。" },
  { name: "機械工廠", els: ["earth", "fire", "light"], fams: ["robot", "golem", "bug"], sky: ["#2c3440", "#5f6b78"], ground: ["#4a4f58", "#343840"], deco: "gear", intro: "廢棄的生產線自己動了起來，零件的聲音越來越近。" },
  { name: "星空神殿", els: ["light", "dark", "water"], fams: ["dragon", "bird", "golem", "ghost"], sky: ["#0a0c2a", "#2a2f6e"], ground: ["#5a5f9a", "#3a3e70"], deco: "star", intro: "漂浮在銀河中的神殿，星星伸手就能碰到。" },
  { name: "像素核心", els: ["dark", "light", "fire", "water", "wood", "wind", "earth"], fams: ["slime", "robot", "dragon", "ghost", "golem", "beast"], sky: ["#12061e", "#4a0f3e"], ground: ["#2b1140", "#16082a"], deco: "glitch", intro: "世界的盡頭，連風景都開始碎成方塊。這就是一切的源頭。" },
];
export const STAGES_PER = 6, STAGE_TOTAL = CHAPTERS.length * STAGES_PER;
const T_BASE = [0, 0.3, 0.75, 1, 1.15, 1.35, 1.6, 1.8, 2, 2];
export const stageId = (c, k) => `${c + 1}-${k + 1}`;

const BOSS_MUL = [0.52, 0.6, 0.68, 0.74, 0.8, 0.85, 0.9, 0.95, 1, 1.05];
function foeCard(id, lv, mul = 1) {
  const m = monsterById(id), st = monsterStats(m);
  return { id: "foe", monster: id, family: m.family, boss: !!m.boss, name: m.name, rarity: m.rarity, element: m.element, cat: "monster", stats: { atk: Math.round(st.atk * mul), def: Math.round(st.def * mul), spd: Math.round(st.spd * mul) }, lv, shiny: false };
}
function pickMonster(r, els, fams, t) { const e = els[Math.floor(r() * els.length)], f = fams[Math.floor(r() * fams.length)], s = Math.min(2, Math.floor(t) + (r() < t % 1 ? 1 : 0)); return `${f}_${e}_${s}`; }

// 取得關卡：敵人陣容、推薦等級、獎勵
export function stageInfo(c, k, hard = false) {
  const g = c * STAGES_PER + k, ch = CHAPTERS[c], r = mulberry32(9001 + g * 131 + (hard ? 77777 : 0)), boss = k === STAGES_PER - 1;
  const lv = Math.round(hard ? 34 + g * 0.72 : 1 + g * 0.8), n = boss ? (c === 0 ? 1 : 2) : c === 0 ? [1, 1, 2, 2, 3][k] : [1, 2, 2, 3, 3][k], t = hard ? Math.max(1.4, T_BASE[c]) : T_BASE[c] + k * 0.05;
  const ids = []; while (ids.length < n) { const id = pickMonster(r, ch.els, ch.fams, t); if (!ids.includes(id)) ids.push(id); }
  const foes = ids.map((id, i) => foeCard(id, Math.max(1, lv - (n - 1 - i) - (boss ? 1 : 0))));
  if (boss) foes.push(foeCard(BOSSES[c].id, lv + 1, hard ? 1 : BOSS_MUL[c]));
  const prize = boss ? BOSSES[c].id : ids[ids.length - 1];
  return { c, k, hard, id: (hard ? "H" : "") + stageId(c, k), boss, lv, foes, prize, coins: Math.round((10 + g * 1.6) * (hard ? 2 : 1) * (boss ? 1.6 : 1)), exp: Math.round((26 + lv * 13 + lv * lv * 0.55) * (boss ? 1.5 : 1)), first: Math.round((30 + g * 3) * (hard ? 1.6 : 1)), par: n * 5 + (boss ? 9 : 3), title: boss ? BOSSES[c].name : `${ch.name} ${k + 1}` };
}
// 無盡塔：每層 1–3 隻，每 10 層一隻頭目
export function towerFloor(f) {
  const r = mulberry32(51000 + f * 977), lv = Math.round(2 + f * 1.15), boss = f % 10 === 0, n = boss ? 1 : 1 + Math.min(2, Math.floor(r() * (1 + Math.min(1.99, f / 8)))), t = Math.min(2, f / 14);
  const all = Object.keys({ slime: 1, beast: 1, bird: 1, fish: 1, golem: 1, ghost: 1, plant: 1, bug: 1, dragon: 1, robot: 1 }), els = ["fire", "water", "wood", "light", "dark", "earth", "wind"], ids = [];
  while (ids.length < n) { const id = pickMonster(r, els, all, t); if (!ids.includes(id)) ids.push(id); }
  const foes = ids.map(id => foeCard(id, lv)); if (boss) { const b = Math.min(9, Math.floor(f / 10) - 1); foes.push(foeCard(BOSSES[b].id, lv + 1, BOSS_MUL[b])); }
  return { f, foes, lv, boss, coins: Math.round(5 + f * 0.9) * (boss ? 3 : 1), exp: Math.round((20 + lv * 10 + lv * lv * 0.4) * 0.45), bg: Math.floor((f - 1) / 5) % CHAPTERS.length };
}
// 收服機率
export const catchRate = m => (m.boss ? 0 : { N: 0.5, R: 0.36, SR: 0.22, SSR: 0.12, UR: 0.05 }[m.rarity]);
// 怪獸卡包：權重依階段
export function packMonster(rng) { const t = rng() < 0.62 ? 0 : rng() < 0.8 ? 1 : 2, pool = MONSTERS.filter(m => m.stage === t); return pool[Math.floor(rng() * pool.length)].id; }
// 每種怪獸出沒的地點（圖鑑提示用）
export function habitat(id) {
  const m = monsterById(id); if (m.boss) return `${CHAPTERS[BOSSES.findIndex(b => b.id === id)].name}的頭目`;
  const cs = CHAPTERS.map((c, i) => [i, c]).filter(([i, c]) => c.els.includes(m.element) && c.fams.includes(m.family) && Math.abs(T_BASE[i] - m.stage) <= 1.05).map(([, c]) => c.name);
  return cs.length ? cs.slice(0, 2).join("、") : "無盡塔、怪獸卡包";
}
