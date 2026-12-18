// 由辨識結果與影像分析產生：名字、稀有度、屬性、數值、說明
import { colorName } from "./pixel.js?v=10";

export const RARITIES = [
  { id: "N", zh: "普通", stars: 1, color: "#a7adb7" },
  { id: "R", zh: "稀有", stars: 2, color: "#4aa3ff" },
  { id: "SR", zh: "超稀有", stars: 3, color: "#b36bff" },
  { id: "SSR", zh: "極稀有", stars: 4, color: "#ffc83d" },
  { id: "UR", zh: "傳說", stars: 5, color: "#ff5fa2" },
];
export const rarityById = id => RARITIES.find(r => r.id === id) || RARITIES[0];

export const ELEMENTS = {
  fire: { zh: "火", color: "#ff6a3d" },
  water: { zh: "水", color: "#3ca0ff" },
  wood: { zh: "木", color: "#4cc35a" },
  light: { zh: "光", color: "#ffd84a" },
  dark: { zh: "暗", color: "#9a6bff" },
  earth: { zh: "土", color: "#c8935a" },
  wind: { zh: "風", color: "#8fe3d6" },
};

export const CATS = {
  dog: "犬科", cat: "貓科", mammal: "哺乳類", bird: "鳥類", fish: "魚類", amphib: "兩棲類",
  reptile: "爬蟲類", bug: "蟲類", sea: "海洋生物", food: "食物", plant: "植物", scene: "風景",
  person: "人物", vehicle: "交通工具", building: "建築", music: "樂器", wear: "服飾",
  tech: "科技", sport: "運動", item: "器物", mystery: "謎", special: "特殊",
};
const WILD = new Set(["mammal", "bird", "fish", "amphib", "reptile", "bug", "sea"]);

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const pick = (rng, arr) => arr[Math.floor(rng() * arr.length)];

export function timeOfDay(date) {
  const h = date.getHours() + date.getMinutes() / 60;
  if (h >= 5 && h < 8) return { id: "dawn", zh: "清晨" };
  if (h >= 8 && h < 11) return { id: "morning", zh: "上午" };
  if (h >= 11 && h < 13.5) return { id: "noon", zh: "正午" };
  if (h >= 13.5 && h < 16.5) return { id: "afternoon", zh: "午後" };
  if (h >= 16.5 && h < 19) return { id: "dusk", zh: "黃昏" };
  if (h >= 19 && h < 23.5) return { id: "night", zh: "夜晚" };
  return { id: "midnight", zh: "深夜" };
}

export function elementOf(a) {
  if (a.bright < 0.22) return "dark";
  if (a.hueStrength < 0.08) {
    if (a.bright > 0.7) return "light";
    return a.bright < 0.38 ? "dark" : "wind";
  }
  const h = a.hue;
  if (h < 45 || h >= 315) return a.bright < 0.38 && h > 15 && h < 45 ? "earth" : "fire";
  if (h < 70) return a.bright < 0.4 ? "earth" : "light";
  if (h < 165) return "wood";
  if (h < 200) return "wind";
  if (h < 260) return "water";
  return "dark";
}

const PREFIX = {
  fire: ["赤焰", "熾熱的", "緋紅", "燃燒的", "炎之"],
  water: ["蒼藍", "潮汐的", "深海", "澄澈的", "水之"],
  wood: ["翠綠", "森林的", "青苔", "新芽", "葉之"],
  light: ["閃耀的", "晨曦", "金色", "聖光", "星輝"],
  dark: ["暗夜", "幽影", "漆黑的", "深淵", "月蝕"],
  earth: ["大地的", "琥珀", "古老的", "岩之", "沙丘"],
  wind: ["微風", "雲上的", "輕盈的", "疾風", "天空"],
};
const TIME_PREFIX = { dawn: ["黎明的"], dusk: ["黃昏的"], night: ["月下的"], midnight: ["午夜"] };
const RARE_PREFIX = { SSR: ["覺醒的", "稀世", "閃光"], UR: ["傳說的", "神話級", "究極"] };
const PERSON_TITLES = ["旅人", "冒險者", "勇者", "魔法師", "吟遊詩人", "守護者", "夢想家", "探險家", "路人", "主角", "偵探", "騎士"];

// 從前幾名猜測裡找配件，讓人物卡更有趣
const PERSON_ACCESSORY = { 836: "墨鏡", 837: "墨鏡", 457: "領結", 515: "牛仔", 808: "大帽子", 452: "帽子", 629: "紅唇", 834: "西裝", 617: "白袍", 652: "軍裝", 903: "假髮", 614: "和服", 610: "T恤", 796: "面罩", 643: "面具" };

export function makeName({ label, cat, element, rarity, tod, rng, accessory }) {
  if (cat === "person") {
    const title = pick(rng, PERSON_TITLES);
    const pre = accessory || pick(rng, PREFIX[element]);
    let name = pre + title;
    if (RARE_PREFIX[rarity]) name = pick(rng, RARE_PREFIX[rarity]) + name;
    return name;
  }
  let pre = pick(rng, PREFIX[element]);
  if (TIME_PREFIX[tod.id] && rng() < 0.3) pre = TIME_PREFIX[tod.id][0];
  if (cat === "mystery") pre = "";
  let name = pre + label;
  if (RARE_PREFIX[rarity]) {
    let r = pick(rng, RARE_PREFIX[rarity]);
    if (r.endsWith("的") && name.includes("的")) r = r.slice(0, -1); // 避免「覺醒的月下的…」
    name = (name.length + r.length <= 12) ? r + name : r + label;
  }
  if (name.length > 12) name = label;
  return name;
}

export function rollRarity({ a, cat, conf, tod, rng }) {
  const reasons = [];
  let bonus = 0;
  if (a.colorfulness > 55) { bonus += 0.02; reasons.push("色彩繽紛"); }
  if (a.contrast > 0.22) { bonus += 0.01; reasons.push("對比鮮明"); }
  if (conf > 0.7) { bonus += 0.015; reasons.push("主角明確"); }
  if (WILD.has(cat)) { bonus += 0.025; reasons.push("野生生物"); }
  else if (cat === "scene") { bonus += 0.025; reasons.push("絕景"); }
  else if (cat === "plant") { bonus += 0.015; reasons.push("自然之物"); }
  if (tod.id === "dawn" || tod.id === "dusk") { bonus += 0.015; reasons.push("魔幻時刻"); }
  else if (tod.id === "midnight") { bonus += 0.015; reasons.push("深夜拍攝"); }
  bonus = Math.min(bonus, 0.08);
  const score = rng() + bonus;
  const id = score >= 0.99 ? "UR" : score >= 0.94 ? "SSR" : score >= 0.8 ? "SR" : score >= 0.52 ? "R" : "N";
  return { id, reasons };
}

export const STAT_RANGES = { N: [30, 95], R: [60, 130], SR: [90, 170], SSR: [130, 220], UR: [180, 280] };
export function makeStats({ a, rarity, rng }) {
  const ranges = STAT_RANGES[rarity];
  const lerp = t => Math.round(ranges[0] + (ranges[1] - ranges[0]) * Math.max(0, Math.min(1, t)));
  const atk = lerp(0.35 * a.sat * 2 + 0.25 * a.warm * 2 + 0.4 * rng());
  const def = lerp(0.35 * (1 - a.bright) * 1.5 + 0.25 * (1 - a.edges * 3) + 0.4 * rng());
  const spd = lerp(0.3 * a.contrast * 3 + 0.3 * a.edges * 3 + 0.4 * rng());
  return { atk, def, spd };
}

const OPEN = {
  dog: ["{t}，{l}朝鏡頭搖了搖尾巴。", "在{t}遇見的{l}，眼神閃閃發亮。", "{t}出沒的{l}，正等著有人陪牠散步。"],
  cat: ["{t}，{l}冷冷地瞥了鏡頭一眼。", "在{t}被捕獲的{l}，看起來不太情願。", "{t}的{l}，正在思考要不要理你。"],
  mammal: ["{t}被拍下的野生{l}！", "在{t}偶遇的{l}，一溜煙就不見了。", "{t}現身的{l}，非常罕見。"],
  bird: ["{t}停在鏡頭前的{l}。", "在{t}拍到的{l}，下一秒就振翅飛走了。", "{t}的{l}，正在唱自己的歌。"],
  fish: ["{t}游過眼前的{l}。", "在{t}被封印進卡片的{l}。"],
  amphib: ["{t}在水邊發現的{l}。", "{t}，{l}靜靜地趴著。"],
  reptile: ["{t}在陽光下發現的{l}。", "在{t}被拍下的{l}，鱗片閃著微光。"],
  bug: ["{t}在角落發現的{l}。", "在{t}被捕捉到的{l}，小小的身體藏著大大的力量。"],
  sea: ["{t}從海裡來的{l}。", "在{t}被浪花帶到眼前的{l}。"],
  food: ["{t}端上桌的{l}，被封印進了卡片裡。", "在{t}遇見的{l}，看起來非常美味。", "{t}的{l}，還冒著香氣。"],
  plant: ["{t}在路邊發現的{l}。", "在{t}靜靜生長的{l}。"],
  scene: ["{t}的{l}，美得讓人忍不住按下快門。", "在{t}看見的{l}，被完整收進了卡片。"],
  person: ["{t}，一位{l}出現在鏡頭前。", "在{t}相遇的{l}，故事才正要開始。"],
  vehicle: ["{t}從眼前駛過的{l}。", "在{t}停駐的{l}，引擎還微微發熱。"],
  building: ["{t}的{l}，靜靜佇立著。", "在{t}拍下的{l}，藏著許多人的回憶。"],
  music: ["{t}發現的{l}，彷彿還在響著旋律。", "在{t}被拍下的{l}，等著有人來演奏。"],
  wear: ["{t}發現的{l}，很有品味。", "在{t}被收藏的{l}。"],
  tech: ["{t}嗡嗡運轉中的{l}。", "在{t}被拍下的{l}，閃著小小的指示燈。"],
  sport: ["{t}發現的{l}，充滿了汗水與熱血。", "在{t}被拍下的{l}，隨時準備上場。"],
  item: ["{t}在身邊發現的{l}。", "一件在{t}被拍下的{l}。", "{t}的{l}，看似平凡卻不簡單。"],
  mystery: ["{t}拍下的神秘存在，AI 也說不出它是什麼。", "在{t}出現的謎樣物體，真面目無人知曉。"],
};
const LORE = {
  dog: ["據說會把主人的拖鞋藏起來。", "對散步的熱情無人能及。", "聽到零食袋的聲音會瞬間移動。", "最大的願望是被摸摸頭。"],
  cat: ["只在自己想要的時候才會靠近。", "據說能聽見三條街外開罐頭的聲音。", "會把桌上的東西一個一個推下去。", "白天睡覺，深夜開運動會。"],
  mammal: ["行蹤飄忽，很少被人類拍到。", "據說能感知一公里外的氣息。", "看似溫和，其實非常有個性。"],
  bird: ["每天清晨都會準時報到。", "羽毛據說能帶來好運。", "飛過的地方會留下淡淡的風。"],
  fish: ["游動時會留下一道閃光。", "據說記憶不只七秒。", "鱗片在水中會映出彩虹。"],
  amphib: ["下雨天會特別有精神。", "皮膚總是濕濕涼涼的。"],
  reptile: ["曬太陽是牠最重要的工作。", "據說是恐龍的遠房親戚。"],
  bug: ["小小的身體藏著驚人的力氣。", "據說聽得懂蟲鳴的密語。", "出現在哪裡，哪裡就有小小的冒險。"],
  sea: ["身上帶著海洋的氣味。", "據說來自很深很深的海底。"],
  food: ["吃下去體力全滿。", "卡片上還殘留著香氣。", "看著看著就餓了。", "據說會讓人不知不覺多吃一碗。"],
  plant: ["靠近時能聞到淡淡的清香。", "據說會在月光下悄悄生長。", "安靜地見證了許多季節。"],
  scene: ["這一刻的光線再也不會重來。", "據說盯著看久了會聽見風聲。", "把整片天地都收進了小小的卡片。"],
  person: ["身上散發著主角的氣息。", "據說笑起來會讓周圍的人也跟著笑。", "背後似乎藏著一段不為人知的故事。"],
  vehicle: ["據說跑過的路從不重複。", "載著許多人的目的地與期待。", "引擎聲是它獨特的語言。"],
  building: ["牆裡收藏著無數個日常。", "據說每到夜晚，窗戶都會亮起溫暖的光。", "比任何人都更有耐心地等待著。"],
  music: ["據說輕輕一碰就會流洩出旋律。", "曾經陪伴某人度過重要的夜晚。"],
  wear: ["穿上它，心情就會變好。", "據說是某位旅人的遺留物。"],
  tech: ["據說能連上異世界的網路。", "電量永遠只剩下 1%。", "內部似乎住著一個小小的精靈。"],
  sport: ["承載著無數場比賽的記憶。", "據說碰到它就會想要運動。"],
  item: ["平凡的外表下，似乎藏著某種力量。", "據說被前任主人珍惜了很多年。", "只在無人注視時才會悄悄移動。", "看起來普通，其實是重要的關鍵道具。"],
  mystery: ["傳說中，只有真正的收藏家才能解讀它。", "也許它根本不屬於這個世界。"],
};
const ELEMENT_LINE = {
  fire: "卡片摸起來微微發燙。", water: "靠近耳邊彷彿能聽見潮聲。", wood: "散發著淡淡的草木香。",
  light: "在黑暗中會微微發亮。", dark: "似乎和影子簽下了某種契約。", earth: "沉穩厚重，難以撼動。",
  wind: "總是輕飄飄的，一不注意就會飛走。",
};
const RARE_LINE = {
  SSR: "極為罕見，據說一千次快門才會遇見一次。",
  UR: "傳說級的存在！據說一萬次快門才會遇見一次。",
};

export function makeDesc({ label, cat, element, rarity, tod, rng, conf, color }) {
  const t = tod.zh;
  let open;
  if (cat !== "mystery" && cat !== "person" && conf < 0.25) {
    open = `AI 有點猶豫，但這應該是${label}吧？`;
  } else {
    open = pick(rng, OPEN[cat] || OPEN.item).replace("{t}", t).replace("{l}", label);
  }
  if (cat === "mystery") open += `全身泛著${color}色的光。`;
  const lore = pick(rng, LORE[cat] || LORE.item);
  const tail = RARE_LINE[rarity] || ELEMENT_LINE[element];
  let desc = open + lore + tail;
  if (desc.length > 84) desc = open + tail;
  if (desc.length > 84) desc = open;
  return desc;
}

// 主流程：分析 + 辨識 → 卡片資料
export function generateCard({ analysis, ai, date, seed, size, paletteId }) {
  const rng = mulberry32(seed ^ (date.getTime() & 0xffffffff));
  const tod = timeOfDay(date);
  const element = elementOf(analysis);
  const color = colorName(analysis.dominant[0] || [128, 128, 128]);
  const top = ai.top || [];
  const face = ai.face;
  const isPerson = face && face.score > 0.6 && face.area > 0.02;
  let cat, label, conf, en = "", index = -1, accessory = null;
  if (isPerson) {
    cat = "person"; conf = face.score; label = "人類"; en = "person";
    for (const g of top) if (PERSON_ACCESSORY[g.index] && g.score > 0.08) { accessory = PERSON_ACCESSORY[g.index]; break; }
  } else if (top.length && top[0].score >= 0.06) {
    ({ cat, zh: label, score: conf, en, index } = top[0]);
  } else {
    cat = "mystery"; conf = 0; label = "謎之物體";
  }
  const rar = rollRarity({ a: analysis, cat, conf, tod, rng });
  const nameLabel = cat === "mystery" ? `${color}色的謎之物體` : label;
  const name = makeName({ label: nameLabel, cat, element, rarity: rar.id, tod, rng, accessory });
  const personTitle = cat === "person" ? name.replace(/^.*的/, "") : label;
  const desc = makeDesc({ label: cat === "person" ? personTitle : label, cat, element, rarity: rar.id, tod, rng, conf, color });
  return {
    name, rarity: rar.id, reasons: rar.reasons, cat, element,
    label: { zh: label, en, index, score: conf },
    guesses: top.slice(0, 5).map(g => ({ index: g.index, zh: g.zh, score: g.score, cat: g.cat })),
    face: isPerson ? { score: face.score, area: face.area } : null,
    stats: makeStats({ a: analysis, rarity: rar.id, rng }),
    desc, color, tod: tod.id, size, palette: paletteId,
    seed,
  };
}

// 使用者改選其他猜測時：保留稀有度、屬性、數值，重寫名字與說明
export function relabel(card, guess, date) {
  const rng = mulberry32(card.seed ^ (guess.index * 2654435761));
  const tod = timeOfDay(date);
  const name = makeName({ label: guess.zh, cat: guess.cat, element: card.element, rarity: card.rarity, tod, rng });
  const desc = makeDesc({ label: guess.zh, cat: guess.cat, element: card.element, rarity: card.rarity, tod, rng, conf: 1, color: card.color });
  return { ...card, name, desc, cat: guess.cat, face: null, label: { zh: guess.zh, en: "", index: guess.index, score: guess.score } };
}

// 物種代碼：同一種東西的卡片視為重複卡
export const speciesKey = c => (c.special ? "s:" + c.special : c.face ? "p" : c.cat === "mystery" ? "m" : String(c.label?.index ?? -1));
export const nextRarity = id => RARITIES[Math.min(RARITIES.findIndex(r => r.id === id) + 1, RARITIES.length - 1)].id;

// 三張同物種、同稀有度的卡合成一張高一階的卡
export function fuseCards(cards, date) {
  const base = [...cards].sort((a, b) => b.createdAt - a.createdAt)[0];
  const rarity = nextRarity(base.rarity);
  const rng = mulberry32((base.seed ^ date.getTime()) >>> 0);
  const tod = timeOfDay(new Date(base.createdAt));
  const isPerson = !!base.face;
  const label = isPerson ? "" : base.cat === "mystery" ? `${base.color}色的謎之物體` : base.label.zh;
  const name = makeName({ label, cat: isPerson ? "person" : base.cat, element: base.element, rarity, tod, rng });
  const descLabel = isPerson ? name.replace(/^.*的/, "") : base.label.zh;
  let desc = "由三張卡片合成而來。" + makeDesc({ label: descLabel, cat: isPerson ? "person" : base.cat, element: base.element, rarity, tod, rng, conf: 1, color: base.color });
  if (desc.length > 84) desc = "由三張卡片合成而來。" + (RARE_LINE[rarity] || ELEMENT_LINE[base.element]);
  const [lo, hi] = STAT_RANGES[rarity];
  const best = k => Math.max(...cards.map(c => c.stats[k]));
  const stat = k => Math.round(Math.min(hi, Math.max(lo + (hi - lo) * 0.3, best(k) * 1.15 + rng() * 15)));
  return {
    ...base,
    name, rarity, desc,
    reasons: ["三卡合成"],
    stats: { atk: stat("atk"), def: stat("def"), spd: stat("spd") },
    fusedFrom: cards.map(c => c.no),
    orig: { name, desc, cat: base.cat, label: base.label, face: base.face },
  };
}
