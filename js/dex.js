// 編號圖鑑：1080 種物種的編號、英文名與圖鑑說明
import { SPECIES_KEYS, categoryOf, zhName, COCO_LIST } from "./ai.js?v=10";
import { LABELS_EN } from "./labels.js?v=10";

export const DEX_CAT_ORDER = ["mammal", "dog", "cat", "bird", "fish", "sea", "amphib", "reptile", "bug", "plant", "food", "scene", "person", "vehicle", "building", "music", "wear", "tech", "sport", "item"];
export const catOfKey = k => (k === "p" ? "person" : categoryOf(+k));
const keyNum = k => (k === "p" ? -1 : +k);

// 依類別排序後編號：No.0001 ～ No.1080
export const DEX_ORDER = [...SPECIES_KEYS].sort((a, b) =>
  DEX_CAT_ORDER.indexOf(catOfKey(a)) - DEX_CAT_ORDER.indexOf(catOfKey(b)) || keyNum(a) - keyNum(b));
const NO = new Map(DEX_ORDER.map((k, i) => [k, i + 1]));
export const dexNo = k => NO.get(k) || 0;
export const dexNoText = k => "No." + String(dexNo(k)).padStart(4, "0");

export const entryName = k => (k === "p" ? "人物" : zhName(+k));
export function enName(k) {
  const s = k === "p" ? "human" : +k >= 1000 ? COCO_LIST[+k - 1000][0] : LABELS_EN[+k];
  return (s || "").replace(/\b\w/g, c => c.toUpperCase());
}

const TEXT = {
  mammal: ["{n}是溫血的哺乳動物，靠著敏銳的感官在自然中生存。若在野外遇見，請保持距離安靜觀察。", "{n}以母乳哺育幼崽，通常有固定的活動範圍。牠的行蹤往往比想像中更難捕捉。", "關於{n}的研究還在持續。據說有耐心的觀察者，才能看見牠最自然的一面。"],
  dog: ["{n}是人類最古老的夥伴之一。不同犬種的體型與個性差異很大，但同樣重視與主人的連結。", "{n}擁有比人類敏銳許多的嗅覺，散步時總是忙著蒐集各種氣味情報。", "{n}的尾巴會透露牠的心情。據說被牠信任的人，會收到熱情的迎接。"],
  cat: ["{n}是優雅又獨立的貓科動物，擁有柔軟的身體與出色的平衡感。", "{n}擅長在暗處行動，瞳孔會隨著光線改變大小。牠只在自己願意時才會靠近。", "{n}花很多時間整理毛髮與睡覺。看似慵懶，其實隨時保持著警戒。"],
  bird: ["{n}是鳥類，輕盈的骨骼與羽毛讓牠能在空中自在移動。", "{n}會用鳴叫聲彼此溝通。清晨時分，最容易聽見牠們的聲音。", "觀察{n}需要耐心與好眼力。牠們往往在你舉起相機的瞬間飛走。"],
  fish: ["{n}是用鰓呼吸的魚類，靠著擺動尾鰭在水中前進。", "{n}的鱗片會反射光線，在水中閃閃發亮。", "{n}生活在水中，對水溫與水質的變化十分敏感。"],
  sea: ["{n}是生活在水中的生物，造型往往讓人意想不到。", "海洋裡還有許多像{n}這樣的奇妙生物，等著被發現。", "{n}適應了水中的生活，有著獨特的身體構造。"],
  amphib: ["{n}是兩棲類，小時候在水中生活，長大後能到陸地上活動。", "{n}的皮膚需要保持濕潤，下雨天特別容易見到牠。"],
  reptile: ["{n}是爬蟲類，身上覆蓋著鱗片，喜歡在陽光下取暖。", "{n}靠外界溫度調節體溫，天冷時動作會變得緩慢。", "{n}的祖先可以追溯到非常古老的年代。"],
  bug: ["{n}屬於節肢動物，種類多得驚人，身體分成好幾個部分。", "{n}雖然體型小，卻在生態系中扮演重要的角色。", "仔細觀察{n}，會發現許多精巧的身體構造。"],
  plant: ["{n}是植物或菌類，靜靜地在原地生長，見證季節的變化。", "{n}靠陽光、空氣和水生活，也是許多生物的重要資源。", "{n}的樣貌會隨季節改變，不同時間拍下可能會有不同驚喜。"],
  food: ["{n}是一種食物。拍照前先別急著吃，好好記錄它的樣子吧。", "{n}的香氣與味道因地方而異，每個人心中都有自己最愛的版本。", "{n}常常出現在餐桌上，也藏著許多人的回憶。"],
  scene: ["{n}是自然的景觀，光線與天氣會讓它每次看起來都不一樣。", "要拍好{n}，最好挑在清晨或黃昏的柔和光線下。", "{n}的壯麗，只有親眼看見才能真正體會。"],
  person: ["{n}。每一個人都是獨一無二的，都有屬於自己的故事。", "{n}。笑容是讓卡片最閃亮的元素。"],
  vehicle: ["{n}是交通工具，載著人或貨物前往各種目的地。", "{n}的設計結合了速度、安全與實用性。", "看見{n}時，不妨想像它接下來要去哪裡。"],
  building: ["{n}是人類打造的場所或建築，承載著生活與歷史。", "{n}在不同的光線下，會呈現不同的表情。", "每一處{n}，都有一群在這裡來來去去的人。"],
  music: ["{n}是一種樂器，能演奏出獨特的音色。", "學會{n}需要時間與練習，但美妙的聲音值得等待。"],
  wear: ["{n}是穿戴在身上的物品，兼具實用與時尚。", "{n}能展現主人的品味與個性。"],
  tech: ["{n}是科技產品，讓生活變得更方便。", "{n}的內部藏著精密的零件與電路。", "{n}更新換代的速度很快，今天的新款明天就可能變成經典。"],
  sport: ["{n}和運動有關，陪伴無數人流下汗水。", "使用{n}之前，記得先好好暖身。"],
  item: ["{n}是生活中常見的物品，雖然平凡卻不可或缺。", "{n}的設計經過長時間的演變，才成為現在的樣子。", "仔細看看{n}，或許會發現以前沒注意到的細節。"],
};
export function entryText(k, offset = 0) {
  const pool = TEXT[catOfKey(k)] || TEXT.item;
  const i = Math.abs(keyNum(k) * 7 + 3 + offset) % pool.length;
  return pool[i].replace("{n}", entryName(k));
}
