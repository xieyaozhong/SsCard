// 特殊卡：拍攝條件（現象）、收集成就、節日限定
import { STAT_RANGES, mulberry32 } from "./cardgen.js?v=8";

const md = d => `${d.getMonth() + 1}/${d.getDate()}`;
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const LUNAR_NEW_YEAR = ["2027-02-06", "2028-01-26", "2029-02-13", "2030-02-03", "2031-01-23"];
const MID_AUTUMN = ["2027-09-15", "2028-10-03", "2029-09-22", "2030-09-12", "2031-10-01"];
const within = (d, list, days) => list.some(s => { const t = new Date(s + "T00:00:00"); const diff = (d - t) / 86400000; return diff >= 0 && diff < days; });
const hueIn = (a, lo, hi) => a.hue >= lo && a.hue < hi;
const isNight = t => t === "night" || t === "midnight";

// test(ctx)：ctx = { card, a, date, stats, event }
export const SPECIALS = [
  // ---- 現象：拍攝條件 ----
  { id: "sunset", kind: "現象", name: "夕陽之心", rarity: "SR", hint: "在清晨或黃昏拍下暖色的天空",
    lore: "太陽沉入地平線前的最後一道光，被小心翼翼地收進了卡片。據說握著它，心裡會暖暖的。",
    test: c => (c.card.tod === "dusk" || c.card.tod === "dawn") && c.a.warm > 0.3 && c.a.bright > 0.25 },
  { id: "starry", kind: "現象", name: "星夜旅人", rarity: "SR", hint: "在夜晚拍下幾乎全暗的畫面",
    lore: "漆黑之中藏著點點微光。只有不睡覺的收藏家，才會遇見這張卡。",
    test: c => isNight(c.card.tod) && c.a.bright < 0.18 },
  { id: "sky", kind: "現象", name: "晴空萬里", rarity: "R", hint: "拍下一大片藍色",
    lore: "抬頭就能看見的藍。據說在陰天拿出這張卡，雲就會散開。",
    test: c => hueIn(c.a, 190, 250) && c.a.hueStrength > 0.18 && c.a.bright > 0.45 },
  { id: "snow", kind: "現象", name: "雪白世界", rarity: "R", hint: "拍下幾乎全白的畫面",
    lore: "一片純白，什麼都沒有，卻也什麼都有。",
    test: c => c.a.bright > 0.8 && c.a.sat < 0.15 },
  { id: "rainbow", kind: "現象", name: "彩虹碎片", rarity: "SSR", hint: "拍下顏色非常繽紛的東西",
    lore: "七種顏色同時出現在一個畫面裡，是極為罕見的現象。據說集滿七片就能許一個願。",
    test: c => c.a.colorfulness > 85 },
  { id: "mono", kind: "現象", name: "黑白默片", rarity: "R", hint: "拍下幾乎沒有顏色的畫面",
    lore: "世界忽然安靜下來，只剩下光與影。",
    test: c => c.a.sat < 0.06 && c.a.contrast > 0.12 && c.a.bright > 0.2 && c.a.bright < 0.8 },
  { id: "forest", kind: "現象", name: "森林浴", rarity: "R", hint: "拍下大片的綠色",
    lore: "深呼吸，空氣裡都是葉子的味道。持有者的疲勞會慢慢消失。",
    test: c => c.card.element === "wood" && c.a.hueStrength > 0.25 },
  { id: "midnightFood", kind: "現象", name: "深夜食堂", rarity: "SR", hint: "在深夜拍下食物",
    lore: "明知道不該吃，卻還是忍不住。深夜的食物總是特別美味。",
    test: c => c.card.cat === "food" && c.card.tod === "midnight" },
  { id: "breakfast", kind: "現象", name: "早安早餐", rarity: "R", hint: "在早上拍下食物",
    lore: "一天的冒險從一頓好早餐開始。攻擊力暫時提升！",
    test: c => c.card.cat === "food" && (c.card.tod === "dawn" || c.card.tod === "morning") },
  { id: "ocean", kind: "現象", name: "海的呼喚", rarity: "SR", hint: "拍下海邊或海洋生物",
    lore: "耳邊響起浪花的聲音。這張卡的背面似乎還留著一點沙子。",
    test: c => [973, 975, 977, 978].includes(c.card.label?.index) || c.card.cat === "sea" || c.card.cat === "fish" },
  { id: "mountain", kind: "現象", name: "山之王", rarity: "SR", hint: "拍下高山、懸崖或山谷",
    lore: "站在高處，風很大，世界很小。",
    test: c => [970, 972, 979, 980].includes(c.card.label?.index) },
  { id: "selfie", kind: "現象", name: "自拍達人", rarity: "R", hint: "拍下一張大大的臉",
    lore: "鏡頭裡的主角，就是你自己。今天的狀態滿分！",
    test: c => c.card.face && (c.card.face.area || 0) > 0.12 },
  { id: "petLover", kind: "現象", name: "毛孩之友", rarity: "R", hint: "拍下狗或貓",
    lore: "毛茸茸的生物對你敞開了心。據說走在路上會被貓狗多看一眼。",
    test: c => c.card.cat === "dog" || c.card.cat === "cat" },
  { id: "unknown", kind: "現象", name: "未知接觸", rarity: "SR", hint: "拍下 AI 也認不出來的東西",
    lore: "連 AI 都說不出它是什麼。也許，這是第三類接觸的證據。",
    test: c => c.card.cat === "mystery" },
  { id: "shinyHunter", kind: "現象", name: "閃光降臨", rarity: "SSR", hint: "抽到一張異色卡",
    lore: "顏色不一樣的它，出現的機率只有二十分之一。你被幸運之神眷顧了。",
    test: c => !!c.card.shiny },
  { id: "legend", kind: "現象", name: "傳說見證者", rarity: "UR", hint: "抽到一張 UR 卡",
    lore: "親眼見證傳說誕生的人並不多，你是其中之一。",
    test: c => c.card.rarity === "UR" },

  // ---- 成就：收集進度 ----
  { id: "first", kind: "成就", name: "冒險的開始", rarity: "R", hint: "拍下第一張卡",
    lore: "第一次按下快門的那一刻，收藏之旅正式展開。", test: c => c.stats.shots >= 1 },
  { id: "col10", kind: "成就", name: "小小收藏家", rarity: "R", hint: "發現 10 種物種",
    lore: "身邊的世界原來這麼豐富。收藏家的眼光正在覺醒。", test: c => c.stats.species >= 10 },
  { id: "col50", kind: "成就", name: "圖鑑研究員", rarity: "SR", hint: "發現 50 種物種",
    lore: "筆記本已經寫滿了一半。你開始能叫出許多東西的名字。", test: c => c.stats.species >= 50 },
  { id: "col100", kind: "成就", name: "百物通", rarity: "SSR", hint: "發現 100 種物種",
    lore: "上百種事物都住進了你的圖鑑，見多識廣的程度令人佩服。", test: c => c.stats.species >= 100 },
  { id: "col300", kind: "成就", name: "博物學者", rarity: "UR", hint: "發現 300 種物種",
    lore: "走遍各地、拍遍萬物。傳說中的博物學者，指的就是你。", test: c => c.stats.species >= 300 },
  { id: "dogs", kind: "成就", name: "狗狗博士", rarity: "SR", hint: "發現 5 種犬科",
    lore: "從小型犬到大型犬都難不倒你，是狗狗們一致認可的專家。", test: c => (c.stats.byCat.dog || 0) >= 5 },
  { id: "cats", kind: "成就", name: "貓咪觀察家", rarity: "SR", hint: "發現 3 種貓科",
    lore: "能分辨不同貓咪的細微差異，是貓奴中的貓奴。", test: c => (c.stats.byCat.cat || 0) >= 3 },
  { id: "birds", kind: "成就", name: "鳥類學家", rarity: "SR", hint: "發現 5 種鳥類",
    lore: "抬頭的次數變多了。每一種鳥鳴都是一段故事。", test: c => (c.stats.byCat.bird || 0) >= 5 },
  { id: "foods", kind: "成就", name: "美食家", rarity: "SR", hint: "發現 5 種食物",
    lore: "吃遍、拍遍、收藏遍。美食的記憶都化成了卡片。", test: c => (c.stats.byCat.food || 0) >= 5 },
  { id: "fusion", kind: "成就", name: "合成師", rarity: "SR", hint: "完成一次三卡合成",
    lore: "三張卡化為一張更強的卡，你掌握了合成的奧義。", test: c => c.event === "fuse" },
  { id: "elements", kind: "成就", name: "七屬性大師", rarity: "SSR", hint: "收集火水木光暗土風七種屬性",
    lore: "火、水、木、光、暗、土、風，七種力量都已集齊。", test: c => c.stats.elements >= 7 },
  { id: "shots50", kind: "成就", name: "快門狂人", rarity: "SR", hint: "拍滿 50 張卡",
    lore: "已經按下五十次快門，手指的速度越來越快了。", test: c => c.stats.shots >= 50 },

  // ---- 節日限定 ----
  { id: "xmas", kind: "節日", name: "聖誕奇蹟", rarity: "SSR", hint: "12/24–12/25 拍照",
    lore: "聖誕節拍下的卡片，閃著溫暖的燈光。Merry Christmas！", test: c => ["12/24", "12/25"].includes(md(c.date)) },
  { id: "newyear", kind: "節日", name: "新年煙火", rarity: "SSR", hint: "12/31–1/1 拍照",
    lore: "倒數聲中按下快門，新的一年也要繼續收集喔！", test: c => ["12/31", "1/1"].includes(md(c.date)) },
  { id: "lunar", kind: "節日", name: "新春大吉", rarity: "SSR", hint: "農曆春節初一到初三拍照",
    lore: "紅包、鞭炮與年菜，新春的好運都封進了這張卡。", test: c => within(c.date, LUNAR_NEW_YEAR, 3) },
  { id: "valentine", kind: "節日", name: "情人節之約", rarity: "SR", hint: "2/14 拍照",
    lore: "在情人節拍下的卡片，帶著淡淡的甜味。", test: c => md(c.date) === "2/14" },
  { id: "april", kind: "節日", name: "愚人節玩笑", rarity: "R", hint: "4/1 拍照",
    lore: "這張卡是真的嗎？還是愚人節的玩笑？", test: c => md(c.date) === "4/1" },
  { id: "kids", kind: "節日", name: "童心未泯", rarity: "R", hint: "4/4 兒童節拍照",
    lore: "不管幾歲，都要保有好奇心。祝你兒童節快樂！", test: c => md(c.date) === "4/4" },
  { id: "moon", kind: "節日", name: "中秋賞月", rarity: "SR", hint: "中秋節當天拍照",
    lore: "月圓人團圓，中秋的月光灑在卡片上。", test: c => within(c.date, MID_AUTUMN, 1) },
  { id: "halloween", kind: "節日", name: "萬聖夜", rarity: "SR", hint: "10/31 拍照",
    lore: "Trick or Treat！這張卡在夜裡會發出南瓜色的光。", test: c => md(c.date) === "10/31" },
];
export const SPECIAL_KINDS = ["現象", "成就", "節日"];
export const specialById = id => SPECIALS.find(s => s.id === id);

// 收集統計（不含特殊卡）
export function collectionStats(cards, speciesKey) {
  const normal = cards.filter(c => !c.special);
  const keys = new Set(), byCatSets = {}, elements = new Set();
  for (const c of normal) {
    const k = speciesKey(c);
    elements.add(c.element);
    if (k === "m") continue;
    keys.add(k);
    (byCatSets[c.cat] ||= new Set()).add(k);
  }
  const byCat = Object.fromEntries(Object.entries(byCatSets).map(([k, v]) => [k, v.size]));
  return { shots: normal.length, species: keys.size, byCat, elements: elements.size };
}

// 找出這次新解鎖的特殊卡
export function checkSpecials({ card, a, date, cards, speciesKey, event = "capture" }) {
  const owned = new Set(cards.filter(c => c.special).map(c => c.special));
  const stats = collectionStats(cards, speciesKey);
  const ctx = { card, a: a || {}, date, stats, event };
  return SPECIALS.filter(s => {
    if (owned.has(s.id)) return false;
    if (s.kind === "現象" && !a && !["shinyHunter", "legend"].includes(s.id)) return false;
    try { return !!s.test(ctx); } catch { return false; }
  });
}

// 以觸發的那張卡為底圖，做出特殊卡
export function makeSpecialCard(def, base, date) {
  const rng = mulberry32(((base.seed || 1) ^ date.getTime() ^ def.id.length * 977) >>> 0);
  const [lo, hi] = STAT_RANGES[def.rarity];
  const st = () => Math.round(lo + (hi - lo) * (0.4 + rng() * 0.6));
  return {
    name: def.name, rarity: def.rarity, cat: "special", special: def.id, kind: def.kind,
    element: base.element, color: base.color, tod: base.tod, size: base.size, palette: base.palette,
    seed: base.seed, px: base.px, shiny: false, face: null,
    label: { zh: def.name, en: "", index: -1, score: 0 }, guesses: [],
    stats: { atk: st(), def: st(), spd: st() },
    desc: def.lore, reasons: [`${def.kind}解鎖：${def.hint}`],
  };
}
