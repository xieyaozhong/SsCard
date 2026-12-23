// 特殊卡：現象、色彩、時光、曆法、節日、紀念日、節氣、星座、生肖、日曆、成就、大師、怪獸、冒險、挑戰、工匠、組合
import { STAT_RANGES, mulberry32, CATS, ELEMENTS, EDIBLE } from "./cardgen.js?v=13";
import { SPECIES_KEYS, categoryOf, zhName, keyByZh, canonIndex } from "./ai.js?v=13";
import { MORE, SETS2, expand, HOUSE_CATS } from "./specials2.js?v=13";
import { likeKeys } from "./targets.js?v=13";

const md = d => `${d.getMonth() + 1}/${d.getDate()}`;
const dayKey = d => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
const LUNAR = {
  newyear: ["2027-02-06", "2028-01-26", "2029-02-13", "2030-02-03", "2031-01-23"],
  lantern: ["2027-02-20", "2028-02-09", "2029-02-27", "2030-02-17", "2031-02-06"],
  dragon: ["2027-06-09", "2028-05-28", "2029-06-16", "2030-06-05", "2031-06-24"],
  qixi: ["2027-08-08", "2028-08-26", "2029-08-16", "2030-08-05", "2031-08-24"],
  moon: ["2027-09-15", "2028-10-03", "2029-09-22", "2030-09-12", "2031-10-01"],
};
const within = (d, list, days) => list.some(s => { const t = new Date(s + "T00:00:00"); const diff = (d - t) / 86400000; return diff >= 0 && diff < days; });
const hueIn = (a, lo, hi) => (lo > hi ? a.hue >= lo || a.hue < hi : a.hue >= lo && a.hue < hi);
const isNight = t => t === "night" || t === "midnight";
const vivid = a => a.hueStrength > 0.2 && a.sat > 0.35;
// 五月第二個星期日
const isMothersDay = d => d.getMonth() === 4 && d.getDay() === 0 && d.getDate() >= 8 && d.getDate() <= 14;

// ---- 日曆：每一天一張；每天有幸運色與幸運物 ----
const LUCKY_COLORS = ["琥珀", "珊瑚紅", "薄荷綠", "天空藍", "薰衣草紫", "檸檬黃", "櫻花粉", "海軍藍", "橄欖綠", "奶茶棕", "銀灰", "象牙白"];
const LUCKY_ITEMS = [487, 620, 504, 968, 898, 879, 414, 999, 409, 508, 673, 851, 670, 954, 950, 951, 949, 963, 928, 967, 418, 767, 850, 470, 770,
  610, 608, 836, 545, 760, 651, 882, 589, 937, 947, 1056, 1058, 1039, 761, 664, 846, 883, 917, 1073, 737, 505, 849, 909, 567, 813, 892, 531, 806, 1079, 1076, 1028];
const dayHash = (m, d) => { let h = m * 131 + d * 7919; h = Math.imul(h ^ (h >>> 13), 2654435761); return (h ^ (h >>> 16)) >>> 0; };
export function luckyOf(date) {
  const m = date.getMonth() + 1, d = date.getDate(), h = dayHash(m, d);
  const index = LUCKY_ITEMS[h % LUCKY_ITEMS.length];
  return { index, zh: zhName(index), color: LUCKY_COLORS[(h >>> 8) % LUCKY_COLORS.length] };
}
// 拍到的東西算不算今天的幸運物（同類的細分物種也算，例如杯子包含玻璃杯、茶杯）
const luckyCache = new Map();
export function isLucky(card, date) {
  if (card.face || card.special || card.monster) return false;
  const i = luckyOf(date).index; if (!luckyCache.has(i)) luckyCache.set(i, new Set([...expand([String(i)]), ...likeKeys(i)]));
  return luckyCache.get(i).has(String(canonIndex(card.label?.index ?? -1)));
}
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const CALENDAR = [];
for (let m = 1; m <= 12; m++) for (let d = 1; d <= DAYS_IN[m - 1]; d++) {
  const L = luckyOf(new Date(2028, m - 1, d));
  CALENDAR.push({ id: `day_${m}_${d}`, kind: "日曆", name: `${m}月${d}日`, month: m, day: d,
    rarity: m === 2 && d === 29 ? "SSR" : d === 1 ? "R" : "N", hint: `${m}/${d} 拍照`,
    lore: m === 2 && d === 29 ? "四年才出現一次的 2 月 29 日！能拿到這張卡的人非常幸運。" : `在 ${m} 月 ${d} 日留下的紀念卡。這一天的幸運色是${L.color}，幸運物是「${L.zh}」。`,
    test: c => c.date.getMonth() + 1 === m && c.date.getDate() === d });
}

// ---- 二十四節氣（前後一天內都算）----
const TERMS = [["立春", ["2/3", "2/4"], "春天的第一天，萬物開始甦醒。"], ["雨水", ["2/18", "2/19"], "雨量漸漸變多，大地開始濕潤。"],
  ["驚蟄", ["3/5", "3/6"], "春雷響起，驚醒了在土裡冬眠的蟲子。"], ["春分", ["3/20", "3/21"], "白天和黑夜一樣長，春天正好過了一半。"],
  ["清明", ["4/4", "4/5"], "天氣清爽明朗，是踏青與掃墓的時節。"], ["穀雨", ["4/19", "4/20"], "雨水滋潤穀物，是春天最後一個節氣。"],
  ["立夏", ["5/5", "5/6"], "夏天正式開始，氣溫漸漸升高。"], ["小滿", ["5/20", "5/21"], "穀物的顆粒開始飽滿，但還沒完全成熟。"],
  ["芒種", ["6/5", "6/6"], "有芒的穀物成熟了，也是忙著播種的時候。"], ["夏至", ["6/21", "6/22"], "一年中白天最長的一天，太陽爬得最高。"],
  ["小暑", ["7/6", "7/7"], "天氣開始炎熱，但還不是最熱的時候。"], ["大暑", ["7/22", "7/23"], "一年中最熱的時節，記得多喝水！"],
  ["立秋", ["8/7", "8/8"], "秋天開始了，雖然暑氣還沒完全退去。"], ["處暑", ["8/22", "8/23"], "「處」是結束的意思，炎熱的暑氣即將退場。"],
  ["白露", ["9/7", "9/8"], "夜裡變涼，清晨的草葉上凝結了白色露珠。"], ["秋分", ["9/22", "9/23"], "白天和黑夜再次一樣長，秋天過了一半。"],
  ["寒露", ["10/8", "10/9"], "露水變得更冷，快要凝結成霜了。"], ["霜降", ["10/23", "10/24"], "天氣漸冷，開始出現霜。"],
  ["立冬", ["11/7", "11/8"], "冬天開始了，台灣習俗會在這天吃補。"], ["小雪", ["11/22", "11/23"], "北方開始下起小雪。"],
  ["大雪", ["12/6", "12/7"], "雪下得更大了，天氣越來越冷。"], ["冬至", ["12/21", "12/22"], "一年中夜晚最長的一天，習俗要吃湯圓。"],
  ["小寒", ["1/5", "1/6"], "開始進入一年中最寒冷的時段。"], ["大寒", ["1/20", "1/21"], "一年中最冷的時候，也是最後一個節氣。"]]
  .map(([name, days, lore], i) => ({ id: "term_" + i, kind: "節氣", name, rarity: ["春分", "夏至", "秋分", "冬至"].includes(name) ? "SR" : "R",
    hint: `${name}（約 ${days.join(" 或 ")}）拍照`, lore: `二十四節氣・${name}。${lore}`, test: c => days.includes(md(c.date)) }));

// ---- 十二星座 ----
const ZODIAC = [["牡羊座", [3, 21], [4, 19], "熱情又勇敢，總是第一個衝向新冒險。"], ["金牛座", [4, 20], [5, 20], "穩重踏實，懂得享受美食與生活。"],
  ["雙子座", [5, 21], [6, 21], "好奇心旺盛，腦袋裡總有說不完的點子。"], ["巨蟹座", [6, 22], [7, 22], "溫柔體貼，把家人和朋友放在心上。"],
  ["獅子座", [7, 23], [8, 22], "自信耀眼，天生就是舞台上的主角。"], ["處女座", [8, 23], [9, 22], "細心又講究，任何細節都逃不過他的眼睛。"],
  ["天秤座", [9, 23], [10, 23], "優雅和諧，最懂得欣賞美的事物。"], ["天蠍座", [10, 24], [11, 22], "神秘而專注，一旦決定就會全力以赴。"],
  ["射手座", [11, 23], [12, 21], "熱愛自由與旅行，總在尋找遠方的風景。"], ["摩羯座", [12, 22], [1, 19], "腳踏實地，一步一步朝目標前進。"],
  ["水瓶座", [1, 20], [2, 18], "獨立又有創意，想法常常走在時代前面。"], ["雙魚座", [2, 19], [3, 20], "浪漫又富有想像力，心思像海一樣深。"]]
  .map(([name, a, b, lore], i) => {
    const v = d => (d.getMonth() + 1) * 100 + d.getDate(), lo = a[0] * 100 + a[1], hi = b[0] * 100 + b[1];
    return { id: "zodiac_" + i, kind: "星座", name, rarity: "R", hint: `在${name}期間（${a.join("/")}–${b.join("/")}）拍照`,
      lore: `${name}的守護卡。${lore}`, test: c => (lo <= hi ? v(c.date) >= lo && v(c.date) <= hi : v(c.date) >= lo || v(c.date) <= hi) };
  });

// ---- 大師：各類別與各屬性的收集階段 ----
const CAT_TOTAL = {};
for (const k of SPECIES_KEYS) { const c = k === "p" ? "person" : categoryOf(+k); CAT_TOTAL[c] = (CAT_TOTAL[c] || 0) + 1; }
const ALIVE = new Set(["dog", "cat", "mammal", "bird", "fish", "amphib", "reptile", "bug", "sea"]);
const CAT_MASTERY = Object.entries(CAT_TOTAL).flatMap(([cat, total]) => {
  const t2 = Math.min(Math.max(5, Math.ceil(total * 0.25)), total - 1), t1 = Math.max(1, Math.min(3, t2 - 1));
  const zh = CATS[cat];
  return [[t1, "見習生", "R", `踏進了${zh}的世界，開始認識${ALIVE.has(cat) ? "牠" : cat === "person" ? "他" : "它"}們的不同。`], [t2, "達人", "SR", `對${zh}已經相當熟悉，能分辨許多不同的種類。`], [total, "大師", "UR", `收集了全部的${zh}！你是這個領域真正的大師。`]]
    .map(([n, title, rarity, lore], i) => ({ id: `master_${cat}_${i}`, kind: "大師", name: `${zh}${title}`, rarity, hint: `發現 ${n} 種${zh}${i === 2 ? "（全部）" : ""}`,
      lore, test: c => (c.stats.byCat[cat] || 0) >= n }));
});
const EL_MASTERY = Object.entries(ELEMENTS).flatMap(([el, info]) =>
  [[10, "之使者", "R"], [30, "之守護者", "SR"], [100, "之王", "SSR"]].map(([n, title, rarity], i) => ({
    id: `elem_${el}_${i}`, kind: "大師", name: `${info.zh}${title}`, rarity, hint: `收集 ${n} 張${info.zh}屬性的卡`,
    lore: `${info.zh}屬性的力量在你身邊聚集。已經收集了 ${n} 張${info.zh}屬性的卡片。`, test: c => (c.stats.byElement[el] || 0) >= n })));

// ---- 組合：集滿一組物種（鍵為物種代碼；{cat, count} 表示該類別任 N 種）----
const r = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => String(a + i));
const SETS1 = [
  { id: "set_breakfast", name: "完美早餐", rarity: "SR", items: [["咖啡", ["967", "505"]], ["麵包", ["930", "931"]], ["柳橙", ["950", "1049"]], ["香蕉", ["954", "1046"]]] },
  { id: "set_fastfood", name: "速食套餐", rarity: "SR", items: [["漢堡", ["933"]], ["熱狗", ["934", "1052"]], ["披薩", ["963", "1053"]], ["飲料", ["737", "968", "1041"]]] },
  { id: "set_fruit", name: "水果籃", rarity: "SR", items: [["香蕉", ["954", "1046"]], ["鳳梨", ["953"]], ["草莓", ["949"]], ["柳橙", ["950", "1049"]], ["檸檬", ["951"]], ["蘋果", ["948", "1047"]]] },
  { id: "set_veggie", name: "蔬菜園", rarity: "SR", items: [["高麗菜", ["936"]], ["青花菜", ["937", "1050"]], ["小黃瓜", ["943"]], ["甜椒", ["945"]], ["蘑菇", ["947"]]] },
  { id: "set_dessert", name: "甜點時光", rarity: "SR", items: [["冰淇淋", ["928"]], ["冰棒", ["929"]], ["蛋糕", ["927", "1055"]], ["甜甜圈", ["1054"]]] },
  { id: "set_cafe", name: "咖啡廳", rarity: "SR", items: [["濃縮咖啡", ["967"]], ["咖啡壺", ["505"]], ["咖啡機", ["550"]], ["馬克杯", ["504", "1041"]]] },
  { id: "set_stationery", name: "文具盒", rarity: "R", items: [["原子筆", ["418"]], ["鋼筆", ["563"]], ["橡皮擦", ["767"]], ["鉛筆盒", ["709"]], ["尺", ["769"]]] },
  { id: "set_desk", name: "電腦桌", rarity: "R", items: [["鍵盤", ["508", "1066"]], ["滑鼠", ["673", "1064"]], ["螢幕", ["664", "782", "1062"]], ["電腦", ["620", "681", "527", "1063"]]] },
  { id: "set_kitchen", name: "廚房", rarity: "SR", items: [["平底鍋", ["567"]], ["炒鍋", ["909"]], ["湯勺", ["618"]], ["鍋鏟", ["813"]], ["茶壺", ["849"]]] },
  { id: "set_appliance", name: "家電大集合", rarity: "SR", items: [["冰箱", ["760", "1072"]], ["洗衣機", ["897"]], ["吸塵器", ["882"]], ["電風扇", ["545"]], ["微波爐", ["651", "1068"]], ["烤麵包機", ["859", "1070"]]] },
  { id: "set_bathroom", name: "浴室", rarity: "R", items: [["浴缸", ["435"]], ["馬桶", ["861", "1061"]], ["洗手台", ["896", "1071"]], ["牙刷", ["1079"]]] },
  { id: "set_wardrobe", name: "衣櫃", rarity: "R", items: [["上衣", ["610", "841"]], ["褲子", ["608"]], ["鞋子", ["770", "514", "630", "774"]], ["墨鏡", ["836", "837"]]] },
  { id: "set_travel", name: "旅行準備", rarity: "SR", items: [["背包", ["414", "1024"]], ["行李箱", ["1028"]], ["墨鏡", ["836", "837"]], ["相機", ["759", "732"]], ["水瓶", ["898", "1039"]]] },
  { id: "set_band", name: "搖滾樂團", rarity: "SSR", items: [["電吉他", ["546"]], ["鼓", ["541"]], ["鋼琴", ["579", "881"]], ["麥克風", ["650"]]] },
  { id: "set_orchestra", name: "管弦樂團", rarity: "SSR", items: [["小提琴", ["889"]], ["大提琴", ["486"]], ["長笛", ["558"]], ["法國號", ["566"]], ["長號", ["875"]]] },
  { id: "set_balls", name: "球類大全", rarity: "SR", items: [["足球", ["805"]], ["籃球", ["430"]], ["棒球", ["429"]], ["網球", ["852"]], ["排球", ["890"]], ["桌球", ["722"]]] },
  { id: "set_gym", name: "健身房", rarity: "SR", items: [["啞鈴", ["543"]], ["槓鈴", ["422"]], ["單槓", ["602"]], ["雙槓", ["702"]]] },
  { id: "set_street", name: "街頭風景", rarity: "SR", items: [["紅綠燈", ["920", "1009"]], ["路牌", ["919", "1011"]], ["人孔蓋", ["640"]], ["消防栓", ["1010"]]] },
  { id: "set_transport", name: "交通網", rarity: "SR", items: [["機車", ["670", "665", "1003"]], ["汽車", ["436", "468", "511", "609", "656", "717", "817", "1002"]], ["公車", ["654", "779", "874", "1005"]], ["火車", ["466", "547", "705", "820", "829", "1006"]], ["飛機", ["404", "1004"]]] },
  { id: "set_rescue", name: "緊急出動", rarity: "SSR", items: [["消防車", ["555"]], ["救護車", ["407"]], ["警車", ["734"]]] },
  { id: "set_harbor", name: "港口", rarity: "SSR", items: [["貨櫃輪", ["510"]], ["快艇", ["814"]], ["帆船", ["780", "914"]], ["燈塔", ["437"]]] },
  { id: "set_dogpark", name: "狗狗公園", rarity: "SR", items: [{ n: "任 5 種犬科", cat: "dog", count: 5 }] },
  { id: "set_catcafe", name: "貓咪咖啡廳", rarity: "SR", items: [{ n: "任 3 種貓", keys: HOUSE_CATS, count: 3 }] },
  { id: "set_birdwatch", name: "賞鳥日記", rarity: "SR", items: [{ n: "任 5 種鳥類", cat: "bird", count: 5 }] },
  { id: "set_safari", name: "野生動物園", rarity: "SSR", items: [["獅子", ["291"]], ["老虎", ["292"]], ["大象", ["385", "386", "1020"]], ["斑馬", ["340", "1022"]], ["長頸鹿", ["1023"]]] },
  { id: "set_farm", name: "快樂農場", rarity: "SR", items: [["雞", ["7", "8"]], ["豬", ["341"]], ["牛", ["345", "1019"]], ["羊", ["348", "1018"]], ["馬", ["339", "1017"]]] },
  { id: "set_petshop", name: "寵物店", rarity: "SR", items: [["倉鼠", ["333"]], ["天竺鼠", ["338"]], ["兔子", ["330", "331", "332"]], ["金魚", ["1"]], ["鸚鵡", ["87", "88", "89", "90"]]] },
  { id: "set_ocean", name: "海底世界", rarity: "SSR", items: [["小丑魚", ["393"]], ["河豚", ["397"]], ["水母", ["107"]], ["海星", ["327"]], ["珊瑚礁", ["973"]]] },
  { id: "set_insects", name: "昆蟲記", rarity: "SR", items: [["瓢蟲", ["301"]], ["蜜蜂", ["309"]], ["螞蟻", ["310"]], ["蝴蝶", r(321, 326)], ["蜻蜓", ["319", "320"]], ["螳螂", ["315"]]] },
  { id: "set_garden", name: "小花園", rarity: "R", items: [["花", ["984", "985", "986"]], ["盆栽", ["738", "1058"]], ["花瓶", ["883", "1075"]], ["蜜蜂", ["309"]]] },
  { id: "set_nature", name: "壯麗山河", rarity: "SSR", items: [["高山", ["970"]], ["湖畔", ["975"]], ["海岸", ["978"]], ["山谷", ["979"]], ["懸崖", ["972"]]] },
  { id: "set_world", name: "世界建築巡禮", rarity: "UR", items: [["城堡", ["483"]], ["宮殿", ["698"]], ["佛塔", ["832"]], ["教堂", ["497"]], ["清真寺", ["668"]]] },
  { id: "set_ancient", name: "遠古時代", rarity: "UR", items: [["三角龍", ["51"]], ["三葉蟲", ["69"]], ["鸚鵡螺", ["117"]]] },
  { id: "set_space", name: "太空任務", rarity: "UR", items: [["太空梭", ["812"]], ["電波望遠鏡", ["755"]], ["天文館", ["727"]]] },
];
for (const st of SETS1) st.items = st.items.map(it => (Array.isArray(it) ? [it[0], expand(it[1])] : it));
export const SETS = [...SETS1, ...SETS2];

export function setProgress(set, stats) {
  return set.items.map(it => {
    if (Array.isArray(it)) {
      const hit = it[1].find(k => stats.keys.has(k));
      return { n: it[0], done: !!hit, key: hit || null };
    }
    const have = it.cat ? [...stats.keys].filter(k => stats.catOf[k] === it.cat) : it.keys.filter(k => stats.keys.has(k));
    return { n: it.n + `（${Math.min(have.length, it.count)}/${it.count}）`, done: have.length >= it.count, keys: have.slice(0, it.count) };
  });
}

const zk = t => t.split(" ").map(z => String(keyByZh(z)));
const SEA = new Set(["973", "975", "977", "978", "976", ...zk("大海 海浪 沙灘 島嶼 海底世界 珊瑚")]), MOUNT = new Set(["970", "972", "979", "980", ...zk("雪山 峽谷 富士山 太魯閣峽谷 大峽谷 雲海")]);
// test(ctx)：ctx = { card, key, a, date, stats, event, P（玩家紀錄）, info, maxLv, has(id), count(prefix) }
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
    lore: "一片純白，什麼都沒有，卻也什麼都有。", test: c => c.a.bright > 0.8 && c.a.sat < 0.15 },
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
    test: c => EDIBLE.has(c.card.cat) && c.card.tod === "midnight" },
  { id: "breakfast", kind: "現象", name: "早安早餐", rarity: "R", hint: "在早上拍下食物",
    lore: "一天的冒險從一頓好早餐開始。攻擊力暫時提升！",
    test: c => EDIBLE.has(c.card.cat) && (c.card.tod === "dawn" || c.card.tod === "morning") },
  { id: "ocean", kind: "現象", name: "海的呼喚", rarity: "SR", hint: "拍下海邊或海洋生物",
    lore: "耳邊響起浪花的聲音。這張卡的背面似乎還留著一點沙子。",
    test: c => SEA.has(c.key) || c.card.cat === "sea" || c.card.cat === "fish" },
  { id: "mountain", kind: "現象", name: "山之王", rarity: "SR", hint: "拍下高山、懸崖或山谷",
    lore: "站在高處，風很大，世界很小。", test: c => MOUNT.has(c.key) },
  { id: "selfie", kind: "現象", name: "自拍達人", rarity: "R", hint: "拍下一張大大的臉",
    lore: "鏡頭裡的主角，就是你自己。今天的狀態滿分！", test: c => c.card.face && (c.card.face.area || 0) > 0.12 },
  { id: "petLover", kind: "現象", name: "毛孩之友", rarity: "R", hint: "拍下狗或貓",
    lore: "毛茸茸的生物對你敞開了心。據說走在路上會被貓狗多看一眼。", test: c => c.card.cat === "dog" || c.card.cat === "cat" },
  { id: "unknown", kind: "現象", name: "未知接觸", rarity: "SR", hint: "拍下 AI 也認不出來的東西",
    lore: "連 AI 都說不出它是什麼。也許，這是第三類接觸的證據。", test: c => c.card.cat === "mystery" },
  { id: "shinyHunter", kind: "現象", name: "閃光降臨", rarity: "SSR", hint: "抽到一張異色卡",
    lore: "顏色不一樣的它，出現的機率只有二十分之一。你被幸運之神眷顧了。", test: c => !!c.card.shiny },
  { id: "legend", kind: "現象", name: "傳說見證者", rarity: "UR", hint: "抽到一張 UR 卡",
    lore: "親眼見證傳說誕生的人並不多，你是其中之一。", test: c => c.card.rarity === "UR" },
  { id: "minimal", kind: "現象", name: "極簡主義", rarity: "R", hint: "拍下顏色很少、很乾淨的畫面",
    lore: "少即是多。留白的地方，藏著最多的想像。", test: c => c.a.colors < 40 && c.a.edges < 0.08 },
  { id: "detail", kind: "現象", name: "細節控", rarity: "SR", hint: "拍下紋路非常複雜的東西",
    lore: "每一條線、每一個點都不放過。你的眼睛比顯微鏡還厲害。", test: c => c.a.edges > 0.32 },
  { id: "contrast", kind: "現象", name: "光影對決", rarity: "SR", hint: "拍下明暗對比非常強烈的畫面",
    lore: "最亮的光旁邊，總是有最深的影子。", test: c => c.a.contrast > 0.33 },
  { id: "darkFood", kind: "現象", name: "宵夜幽靈", rarity: "R", hint: "在夜晚拍下任何食物或飲料",
    lore: "冰箱的燈一亮，它就悄悄出現了。", test: c => EDIBLE.has(c.card.cat) && c.card.tod === "night" },

  // ---- 色彩：畫面主色 ----
  ...[["red", "紅之結晶", 345, 15, "熱情的紅色凝結成的結晶，握在手裡會感到一股勇氣。"],
    ["orange", "橙之結晶", 15, 40, "像夕陽和橘子一樣溫暖的顏色，能讓人打起精神。"],
    ["yellow", "黃之結晶", 40, 70, "閃耀的黃色結晶，據說能把陰天變成好天氣。"],
    ["green", "綠之結晶", 90, 160, "充滿生命力的綠色，放在身邊會讓植物長得更好。"],
    ["cyan", "青之結晶", 160, 195, "像湖水一樣清澈的青色，讓心情平靜下來。"],
    ["blue", "藍之結晶", 195, 250, "深邃的藍色結晶，裡面似乎封印著一片天空。"],
    ["purple", "紫之結晶", 250, 290, "神秘的紫色，傳說是魔法師最喜歡的顏色。"],
    ["pink", "粉之結晶", 290, 345, "甜甜的粉色結晶，看著看著就會不自覺地微笑。"]]
    .map(([id, name, lo, hi, lore]) => ({ id: "color_" + id, kind: "色彩", name, rarity: "R", hint: `拍下以${name[0]}色為主、顏色鮮豔的畫面`, lore, test: c => vivid(c.a) && hueIn(c.a, lo, hi) })),

  // ---- 時光：時段與季節 ----
  ...[["dawn", "清晨之光", "清晨（5–8 點）"], ["morning", "上午時光", "上午（8–11 點）"], ["noon", "正午烈陽", "正午（11–13:30）"],
    ["afternoon", "午後慵懶", "午後（13:30–16:30）"], ["dusk", "黃昏約定", "黃昏（16:30–19 點）"], ["night", "夜之序曲", "夜晚（19–23:30）"], ["midnight", "深夜守望", "深夜（23:30–5 點）"]]
    .map(([t, name, when]) => ({ id: "time_" + t, kind: "時光", name, rarity: t === "midnight" || t === "dawn" ? "R" : "N", hint: `在${when}拍照`,
      lore: `在${when.replace(/（.*）/, "")}按下快門的紀念。這個時刻的光線，只屬於這個時刻。`, test: c => c.card.tod === t })),
  ...[["spring", "春之芽", [2, 3, 4], "春天（3–5 月）", "萬物甦醒的季節，卡片上彷彿冒出了小小的新芽。"],
    ["summer", "夏之風", [5, 6, 7], "夏天（6–8 月）", "蟬聲、冰品與大太陽，夏天的熱度全都封印在這裡。"],
    ["autumn", "秋之葉", [8, 9, 10], "秋天（9–11 月）", "涼風吹起，落葉在卡片上留下了金黃色的痕跡。"],
    ["winter", "冬之雪", [11, 0, 1], "冬天（12–2 月）", "冷冷的空氣裡，捧著這張卡就覺得溫暖。"]]
    .map(([id, name, months, when, lore]) => ({ id: "season_" + id, kind: "時光", name, rarity: "R", hint: `在${when}拍照`, lore, test: c => months.includes(c.date.getMonth()) })),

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
    lore: "吃遍、拍遍、收藏遍。美食的記憶都化成了卡片。", test: c => Object.entries(c.stats.byCat).reduce((n, [k, v]) => n + (EDIBLE.has(k) ? v : 0), 0) >= 5 },
  { id: "fusion", kind: "成就", name: "合成師", rarity: "SR", hint: "完成一次三卡合成",
    lore: "三張卡化為一張更強的卡，你掌握了合成的奧義。", test: c => c.event === "fuse" },
  { id: "elements", kind: "成就", name: "七屬性大師", rarity: "SSR", hint: "收集火水木光暗土風七種屬性",
    lore: "火、水、木、光、暗、土、風，七種力量都已集齊。", test: c => c.stats.elements >= 7 },
  { id: "shots50", kind: "成就", name: "快門狂人", rarity: "SR", hint: "拍滿 50 張卡",
    lore: "已經按下五十次快門，手指的速度越來越快了。", test: c => c.stats.shots >= 50 },
  { id: "shots200", kind: "成就", name: "攝影大師", rarity: "SSR", hint: "拍滿 200 張卡",
    lore: "兩百次快門，兩百個瞬間。你的眼睛已經學會看見美。", test: c => c.stats.shots >= 200 },
  { id: "days7", kind: "成就", name: "七日旅程", rarity: "SR", hint: "在 7 個不同的日子拍照",
    lore: "一週七天，每天都有新的發現。收藏已經成為你的日常。", test: c => c.stats.days >= 7 },
  { id: "days30", kind: "成就", name: "三十日的約定", rarity: "SSR", hint: "在 30 個不同的日子拍照",
    lore: "一個月的堅持，是最珍貴的收藏。", test: c => c.stats.days >= 30 },
  { id: "allcats", kind: "成就", name: "全類別探險家", rarity: "SSR", hint: "在 20 個不同的類別都至少發現 1 種",
    lore: "從動物到樂器、從美食到交通工具，世界的每個角落都有你的足跡。", test: c => c.stats.catsFound >= 20 },
  { id: "ur3", kind: "成就", name: "傳說收藏家", rarity: "UR", hint: "擁有 3 張 UR 卡",
    lore: "三張傳說同時在手，你的收藏已經成為傳說。", test: c => c.stats.ur >= 3 },
  { id: "shiny5", kind: "成就", name: "異色獵人", rarity: "SSR", hint: "收集 5 種異色卡",
    lore: "在千篇一律中找到與眾不同，這是獵人的直覺。", test: c => c.stats.shinySpecies >= 5 },
  { id: "colors8", kind: "成就", name: "八色結晶", rarity: "SSR", hint: "集齊 8 張色彩結晶",
    lore: "八種顏色的結晶聚在一起，發出了彩虹般的光芒。", test: c => c.stats.colors >= 8 },
  { id: "sets5", kind: "成就", name: "組合達人", rarity: "SSR", hint: "完成 5 個組合",
    lore: "把零散的收藏拼成完整的故事，是收藏家最大的樂趣。", test: c => c.stats.sets >= 5 },
  { id: "sp20", kind: "成就", name: "特殊卡收藏家", rarity: "SSR", hint: "擁有 20 張特殊卡",
    lore: "特別的卡片越來越多，你的圖鑑也越來越閃亮。", test: c => c.stats.specials >= 20 },
  { id: "sp60", kind: "成就", name: "特殊卡大師", rarity: "UR", hint: "擁有 60 張特殊卡",
    lore: "能收集到這麼多特殊卡的人，世界上屈指可數。", test: c => c.stats.specials >= 60 },

  // ---- 節日限定 ----
  { id: "xmas", kind: "節日", name: "聖誕奇蹟", rarity: "SSR", hint: "12/24–12/25 拍照",
    lore: "聖誕節拍下的卡片，閃著溫暖的燈光。Merry Christmas！", test: c => ["12/24", "12/25"].includes(md(c.date)) },
  { id: "newyear", kind: "節日", name: "新年煙火", rarity: "SSR", hint: "12/31–1/1 拍照",
    lore: "倒數聲中按下快門，新的一年也要繼續收集喔！", test: c => ["12/31", "1/1"].includes(md(c.date)) },
  { id: "lunar", kind: "節日", name: "新春大吉", rarity: "SSR", hint: "農曆春節初一到初三拍照",
    lore: "紅包、鞭炮與年菜，新春的好運都封進了這張卡。", test: c => within(c.date, LUNAR.newyear, 3) },
  { id: "lantern", kind: "節日", name: "元宵燈會", rarity: "SR", hint: "元宵節（農曆正月十五）拍照",
    lore: "提著燈籠、猜著燈謎，滿街的燈火都映在卡片上。", test: c => within(c.date, LUNAR.lantern, 1) },
  { id: "valentine", kind: "節日", name: "情人節之約", rarity: "SR", hint: "2/14 拍照",
    lore: "在情人節拍下的卡片，帶著淡淡的甜味。", test: c => md(c.date) === "2/14" },
  { id: "whiteday", kind: "節日", name: "白色情人節", rarity: "R", hint: "3/14 拍照",
    lore: "收到心意的人，在這一天把溫柔還回去。", test: c => md(c.date) === "3/14" },
  { id: "april", kind: "節日", name: "愚人節玩笑", rarity: "R", hint: "4/1 拍照",
    lore: "這張卡是真的嗎？還是愚人節的玩笑？", test: c => md(c.date) === "4/1" },
  { id: "kids", kind: "節日", name: "童心未泯", rarity: "R", hint: "4/4 兒童節拍照",
    lore: "不管幾歲，都要保有好奇心。祝你兒童節快樂！", test: c => md(c.date) === "4/4" },
  { id: "earth", kind: "節日", name: "地球日", rarity: "R", hint: "4/22 世界地球日拍照",
    lore: "這顆藍色星球是所有收藏的起點，好好愛護它吧。", test: c => md(c.date) === "4/22" },
  { id: "mothers", kind: "節日", name: "謝謝媽媽", rarity: "SR", hint: "母親節（5 月第二個星期日）拍照",
    lore: "今天記得對媽媽說一聲謝謝。", test: c => isMothersDay(c.date) },
  { id: "dragon", kind: "節日", name: "端午龍舟", rarity: "SR", hint: "端午節（農曆五月初五）拍照",
    lore: "鼓聲咚咚，龍舟破浪而來。別忘了吃粽子！", test: c => within(c.date, LUNAR.dragon, 1) },
  { id: "qixi", kind: "節日", name: "七夕鵲橋", rarity: "SR", hint: "七夕（農曆七月初七）拍照",
    lore: "喜鵲搭起了橋，讓相隔遙遠的兩人相會。", test: c => within(c.date, LUNAR.qixi, 1) },
  { id: "fathers", kind: "節日", name: "爸爸萬歲", rarity: "SR", hint: "8/8 父親節拍照",
    lore: "「八八」唸起來就像「爸爸」。今天也謝謝爸爸！", test: c => md(c.date) === "8/8" },
  { id: "moon", kind: "節日", name: "中秋賞月", rarity: "SR", hint: "中秋節當天拍照",
    lore: "月圓人團圓，中秋的月光灑在卡片上。", test: c => within(c.date, LUNAR.moon, 1) },
  { id: "teachers", kind: "節日", name: "感謝師恩", rarity: "R", hint: "9/28 教師節拍照",
    lore: "謝謝每一位教會我們看世界的老師。", test: c => md(c.date) === "9/28" },
  { id: "halloween", kind: "節日", name: "萬聖夜", rarity: "SR", hint: "10/31 拍照",
    lore: "Trick or Treat！這張卡在夜裡會發出南瓜色的光。", test: c => md(c.date) === "10/31" },
  { id: "solstice", kind: "節日", name: "冬至湯圓", rarity: "R", hint: "冬至（12/21–12/22）拍照",
    lore: "一年之中夜晚最長的一天，吃碗湯圓暖暖身子。", test: c => ["12/21", "12/22"].includes(md(c.date)) },

  { id: "lucky", kind: "現象", name: "幸運降臨", rarity: "SSR", hint: "拍到「今日幸運物」",
    lore: "今天的幸運物被你找到了！好運會跟著這張卡一起留下來。", test: c => isLucky(c.card, c.date) },
  { id: "sp150", kind: "成就", name: "特殊卡傳奇", rarity: "UR", hint: "擁有 150 張特殊卡",
    lore: "一百五十張特殊卡，每一張都是一段特別的回憶。", test: c => c.stats.specials >= 150 },
  ...TERMS, ...ZODIAC, ...CALENDAR, ...CAT_MASTERY, ...EL_MASTERY,
  ...MORE.calendar, ...MORE.days, ...MORE.animals, ...MORE.craft, ...MORE.achievements, ...MORE.monsters, ...MORE.adventure, ...MORE.challenge,
  // ---- 組合 ----
  ...SETS.map(s => ({
    id: s.id, kind: "組合", name: s.name, rarity: s.rarity, set: s,
    hint: "集滿：" + s.items.map(it => (Array.isArray(it) ? it[0] : it.n)).join("、"),
    lore: `集齊了「${s.name}」的全部成員！把它們放在一起，就是一個完整的故事。`,
    test: c => setProgress(s, c.stats).every(p => p.done),
  })),
];
export const SPECIAL_KINDS = ["現象", "色彩", "時光", "曆法", "節日", "紀念日", "節氣", "星座", "生肖", "日曆", "組合", "成就", "大師", "怪獸", "冒險", "挑戰", "工匠"];
const BY_ID = new Map(SPECIALS.map(s => [s.id, s]));
export const specialById = id => BY_ID.get(id);

// 收集統計（不含特殊卡）
export function collectionStats(cards, speciesKey) {
  const normal = cards.filter(c => !c.special && !c.monster), mons = cards.filter(c => c.monster);
  const keys = new Set(), byCatSets = {}, elements = new Set(), days = new Set(), shiny = new Set(), catOf = {}, byElement = {};
  let ur = 0, ssr = 0;
  for (const c of cards) if (!c.special && (c.rarity === "SSR" || c.rarity === "UR")) ssr++;
  for (const c of normal) {
    const k = speciesKey(c);
    elements.add(c.element);
    byElement[c.element] = (byElement[c.element] || 0) + 1;
    days.add(dayKey(new Date(c.createdAt)));
    if (c.rarity === "UR") ur++;
    if (k === "m") continue;
    keys.add(k);
    catOf[k] = c.face ? "person" : c.cat;
    if (c.shiny) shiny.add(k);
    (byCatSets[catOf[k]] ||= new Set()).add(k);
  }
  const specials = cards.filter(c => c.special), kinds = {}, monIds = new Set(mons.map(c => c.monster)), family = {};
  for (const c of specials) kinds[c.kind] = (kinds[c.kind] || 0) + 1;
  for (const id of monIds) { const f = id.split("_")[0]; family[f] = (family[f] || 0) + 1; }
  const byCat = Object.fromEntries(Object.entries(byCatSets).map(([k, v]) => [k, v.size]));
  return {
    shots: normal.length, species: keys.size, keys, catOf, byCat, byElement, elements: elements.size, days: days.size, ur,
    shinySpecies: shiny.size, catsFound: Object.keys(byCat).length,
    specials: specials.length, kinds, ssr, monsters: monIds.size, bosses: family.boss || 0, family,
    monElements: new Set(mons.map(c => c.element)).size, monShiny: mons.filter(c => c.shiny).length,
    colors: specials.filter(c => c.special.startsWith("color_")).length,
    sets: specials.filter(c => c.special.startsWith("set_")).length,
  };
}

// 找出這次新解鎖的特殊卡（同一次解鎖的也會計入「特殊卡收藏家」等成就）
// event："capture" 拍照、"relabel" 改選答案、"fuse" 合成；其他（battle、hunt、quiz…）是玩法事件，只檢查玩法相關的卡
export function checkSpecials({ card, a, date, cards, speciesKey, event = "capture", P = null, info = null }) {
  const owned = new Set(cards.filter(c => c.special).map(c => c.special));
  const shot = event === "capture" || event === "relabel" || event === "fuse", key = card ? speciesKey(card) : "", maxLv = cards.reduce((m, c) => Math.max(m, c.lv || 1), 1);
  const stats = collectionStats(cards, speciesKey);
  const earned = [];
  for (let pass = 0; pass < 3; pass++) {
    const ctx = { card: card || {}, key, a: a || {}, date, stats, event, P, info, maxLv, has: id => owned.has(id), count: p => { let n = 0; for (const id of owned) if (id.startsWith(p)) n++; return n; } };
    const found = SPECIALS.filter(s => {
      if (owned.has(s.id)) return false;
      if (!shot && !s.game && s.kind !== "成就" && s.kind !== "大師") return false;
      if ((s.kind === "現象" || s.kind === "色彩") && !a && !["shinyHunter", "legend"].includes(s.id)) return false;
      try { return !!s.test(ctx); } catch { return false; }
    });
    if (!found.length) break;
    for (const s of found) {
      owned.add(s.id); earned.push(s);
      stats.specials++; stats.kinds[s.kind] = (stats.kinds[s.kind] || 0) + 1;
      if (s.id.startsWith("color_")) stats.colors++;
      if (s.id.startsWith("set_")) stats.sets++;
    }
  }
  return earned;
}

// 以觸發的那張卡為底圖（組合卡可傳入拼貼圖），做出特殊卡
// def.art 是固定的徽章或怪獸圖，不需要儲存圖片
export function makeSpecialCard(def, base, date, px) {
  base = base || { element: ["light", "fire", "water", "wood", "wind", "earth", "dark"][def.id.length % 7], color: "", tod: "", size: 36, palette: "", seed: def.id.length * 7919 };
  const rng = mulberry32(((base.seed || 1) ^ date.getTime() ^ def.id.length * 977) >>> 0);
  const [lo, hi] = STAT_RANGES[def.rarity];
  const st = () => Math.round(lo + (hi - lo) * (0.4 + rng() * 0.6));
  const reason = def.kind === "組合" ? `組合完成：${def.name}` : `${def.kind}解鎖：${def.hint}`;
  return {
    name: def.name, rarity: def.rarity, cat: "special", special: def.id, kind: def.kind,
    element: base.element, color: base.color, tod: base.tod, size: base.size, palette: base.palette,
    seed: base.seed, px: def.art ? "" : px || base.px, art: def.art || undefined, shiny: false, face: null, lv: 1, exp: 0,
    label: { zh: def.name, en: "", index: -1, score: 0 }, guesses: [],
    stats: { atk: st(), def: st(), spd: st() },
    desc: def.lore, reasons: [reason],
  };
}
