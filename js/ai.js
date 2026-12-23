// 辨識介面：把影像交給背景執行緒的辨識核心（ai-core.js），並提供物種資料
import { LABELS_ZH, LABELS_EN } from "./labels.js?v=14";
import { EXTRA, EXTRA_BASE, CANON, LABEL_ROWS } from "./vocab.js?v=14";

const V = "?v=14";
const SELF_TEST = "+vzxCv4L8ggMAQIJA/v4/RH9/vX7AP76+wf//wAFAQP+BgIKB/v2+QUCAP/Y+/gH+voJBPb9///7BPkI+f/9/uv5AgUDAA3/APj6B/n7+P0SAPj1BAH8DwEB7wQBA/v//wL4AP4C/hMGAPz5/gAABAD+/voGABAR/P37BwbyBv0I/f0C/Qb/+/0BAW35Bv0RAOv8BQP4AfwG9PsC+PkB+/n2+QkC+/YD//78Afn7BPwDBAMB/f//AfsD9/wH/gQB/QAUBhAC+gYCAwANAv78/Qf6AwX+/fzz/vgABgIGCAQFBQwJAQf//v4CAwAD8f3/9wEA/PsC5gH5+QUDAP/9Cw3rBwX5+wEB8/38+wD+CAT7Bv/8APoDAO/9+/76BOn9//7+fwEE//78+wkCA/z1/wwK+wH+BAb1AwMD/PwHAwACBQH7/f4CChEUBgoDBgUF9//3Av8E9fYJCQD0//YE/v72AADz+9f4Au8BAPsO+f/6/vv+/AUC3vj8BAIBA/4J+hP+Af38APoA/wj4A/38/P4BAAAfAfYD/RH2BvQFAfzqAv4BAgUD9wL3/PwCBAQGAAUE/AX9/wQB+/79B/cBCvj5BAL///n8DfUF+//58f3/+wEN/v77Fv/3A/v/APr7+gH7Ew0AAwP+//v/8wcCAgAEBgr7GQcEFfsA+f/4AgA=";

// ---------- 物種資料 ----------
// COCO 類別：[英文, 中文, 類別, 相容的 ImageNet 代碼（數字或 [起, 迄]）, 相容的擴充物種（中文名）]
const R = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);
export const COCO_LIST = [
  ["person", "人物", "person", []],
  ["bicycle", "腳踏車", "vehicle", [444, 671, 870], "摺疊腳踏車 自行車道"],
  ["car", "汽車", "vehicle", [407, 436, 468, 475, 479, 511, 581, 609, 627, 656, 661, 717, 734, 751, 817, 864], "古董車 電動車 紅色跑車 車內 停車場 玩具車"],
  ["motorcycle", "機車", "vehicle", [670, 665], "電動機車"],
  ["airplane", "飛機", "vehicle", [404, 895, 908]],
  ["bus", "公車", "vehicle", [654, 779, 874], "雙層巴士 遊覽車"],
  ["train", "火車", "vehicle", [466, 547, 565, 705, 820, 829], "捷運列車 輕軌電車 月台 火車站"],
  ["truck", "卡車", "vehicle", [555, 569, 675, 717, 734, 864, 867], "小貨車 油罐車 水泥車 餐車"],
  ["boat", "船", "vehicle", [403, 472, 484, 510, 554, 576, 625, 628, 694, 724, 780, 814, 833, 871, 913, 914], "遊艇 渡輪 帆船 竹筏 龍舟 模型船 港口"],
  ["traffic light", "紅綠燈", "item", [920]],
  ["fire hydrant", "消防栓", "item", []],
  ["stop sign", "停車標誌", "item", [919]],
  ["parking meter", "停車收費表", "item", [704]],
  ["bench", "長椅", "item", [703]],
  ["bird", "鳥", "bird", [...R(7, 24), ...R(80, 100), ...R(127, 146)], "@bird"],
  ["cat", "貓", "cat", R(281, 287), "@cat"],
  ["dog", "狗", "dog", R(151, 275), "@dog"],
  ["horse", "馬", "mammal", [339, 603], "白馬 迷你馬 賽馬"],
  ["sheep", "綿羊", "mammal", [348, 349], "小羊 山羊"],
  ["cow", "牛", "mammal", [345, 346, 347], "乳牛 犛牛"],
  ["elephant", "大象", "mammal", [101, 385, 386]],
  ["bear", "熊", "mammal", [294, 295, 296, 297, 388], "台灣黑熊"],
  ["zebra", "斑馬", "mammal", [340]],
  ["giraffe", "長頸鹿", "mammal", []],
  ["backpack", "背包", "wear", [414]],
  ["umbrella", "雨傘", "item", [879], "油紙傘 雨傘架"],
  ["handbag", "手提包", "wear", [748], "側背包 名牌包 帆布袋 紙袋"],
  ["tie", "領帶", "wear", [451, 457, 906]],
  ["suitcase", "行李箱", "item", []],
  ["frisbee", "飛盤", "sport", []],
  ["skis", "滑雪板", "sport", [795], "滑雪"],
  ["snowboard", "單板滑雪板", "sport", [795], "滑雪"],
  ["sports ball", "球", "sport", [429, 430, 522, 574, 722, 768, 805, 852, 890]],
  ["kite", "風箏", "item", []],
  ["baseball bat", "球棒", "sport", [], "棒球比賽"],
  ["baseball glove", "棒球手套", "sport", [], "棒球比賽"],
  ["skateboard", "滑板", "sport", [], "滑板場"],
  ["surfboard", "衝浪板", "sport", [], "衝浪"],
  ["tennis racket", "網球拍", "sport", [752], "羽球拍"],
  ["bottle", "瓶子", "item", [440, 720, 737, 898, 901, 907], "玻璃瓶 瓶裝水 保溫瓶 醬油 番茄醬 辣椒醬 食用油 洗髮精 寶特瓶 清酒 洗碗精 酒精噴瓶 膠水"],
  ["wine glass", "酒杯", "item", [441, 572, 966], "香檳 玻璃杯 雞尾酒 威士忌"],
  ["cup", "杯子", "item", [968, 441, 504, 967], "玻璃杯 茶杯 紙杯 外帶咖啡 珍珠奶茶 奶茶 冰紅茶 綠茶 熱茶 拿鐵咖啡 卡布奇諾 黑咖啡 抹茶拿鐵 冰咖啡 牛奶 果昔 啤酒"],
  ["fork", "叉子", "item", [], "餐具組"],
  ["knife", "刀子", "item", [499, 623], "餐具組"],
  ["spoon", "湯匙", "item", [618, 910], "餐具組"],
  ["bowl", "碗", "item", [659, 809], "木碗"],
  ["banana", "香蕉", "food", [954]],
  ["apple", "蘋果", "food", [948]],
  ["sandwich", "三明治", "food", [933], "吐司"],
  ["orange", "柳橙", "food", [950, 951], "橘子 葡萄柚 金桔"],
  ["broccoli", "青花菜", "food", [937, 938]],
  ["carrot", "紅蘿蔔", "food", []],
  ["hot dog", "熱狗", "food", [934], "香腸"],
  ["pizza", "披薩", "food", [963]],
  ["donut", "甜甜圈", "food", []],
  ["cake", "蛋糕", "food", [927], "生日蛋糕 起司蛋糕 巧克力蛋糕 草莓蛋糕 提拉米蘇 杯子蛋糕 千層蛋糕 蛋糕捲"],
  ["chair", "椅子", "item", [423, 559, 765, 857], "辦公椅 凳子 懶骨頭沙發"],
  ["couch", "沙發", "item", [831], "客廳 懶骨頭沙發"],
  ["potted plant", "盆栽", "plant", [738], "多肉植物 龜背芋 虎尾蘭 黃金葛 琴葉榕 盆景 發財樹 仙人掌 石蓮花 綠之鈴 盆栽架 蘆薈"],
  ["bed", "床", "item", [431, 516, 520, 564, 750], "臥室 床墊"],
  ["dining table", "餐桌", "item", [532, 526], "折疊桌"],
  ["toilet", "馬桶", "item", [861], "浴室"],
  ["tv", "電視", "tech", [851, 598, 664, 782], "映像管電視"],
  ["laptop", "筆電", "tech", [527, 590, 620, 681]],
  ["mouse", "滑鼠", "tech", [673]],
  ["remote", "遙控器", "tech", [761], "遊戲手把"],
  ["keyboard", "鍵盤", "tech", [508, 810, 878], "電競鍵盤"],
  ["cell phone", "手機", "tech", [487, 590, 605], "平板電腦"],
  ["microwave", "微波爐", "tech", [651]],
  ["oven", "烤箱", "tech", [827]],
  ["toaster", "烤麵包機", "tech", [859]],
  ["sink", "水槽", "item", [896], "水龍頭 髒碗盤 浴室鏡櫃"],
  ["refrigerator", "冰箱", "tech", [760]],
  ["book", "書", "item", [446, 917, 921], "書堆 筆記本 字典 手帳 雜誌"],
  ["clock", "時鐘", "item", [409, 530, 892], "鬧鐘 手錶"],
  ["vase", "花瓶", "item", [883], "青花瓷 花藝 花束"],
  ["scissors", "剪刀", "item", [], "園藝剪"],
  ["teddy bear", "泰迪熊", "item", [850], "絨毛玩偶"],
  ["hair drier", "吹風機", "tech", [589]],
  ["toothbrush", "牙刷", "item", []],
];
const EX = new Map(EXTRA.map(e => [e.k, e]));
const EX_ZH = new Map(EXTRA.map(e => [e.zh, e.k]));
const ZH0 = LABELS_ZH.map(s => s.split("@"));

// 舊卡片裡重複收錄的類別統一到同一個物種
export const canonIndex = i => CANON[i] ?? i;
export const isDupKey = i => i in CANON;

export function categoryOf(index) {
  const i = canonIndex(index);
  if (i < 0) return "mystery";
  if (i >= EXTRA_BASE) return EX.get(i)?.cat || "item";
  if (i >= 1000) return COCO_LIST[i - 1000]?.[2] || "item";
  if (i <= 6 || (i >= 389 && i <= 397)) return "fish";
  if ((i >= 7 && i <= 24) || (i >= 80 && i <= 100) || (i >= 127 && i <= 146)) return "bird";
  if (i >= 25 && i <= 32) return "amphib";
  if (i >= 33 && i <= 68) return "reptile";
  if ((i >= 69 && i <= 79) || (i >= 300 && i <= 326)) return "bug";
  if ((i >= 107 && i <= 126) || (i >= 147 && i <= 150) || (i >= 327 && i <= 329)) return "sea";
  if (i >= 151 && i <= 280) return "dog";
  if (i >= 281 && i <= 293) return "cat";
  if ((i >= 101 && i <= 106) || (i >= 294 && i <= 388)) return "mammal";
  if (i === 958 || (i >= 984 && i <= 998)) return "plant";
  if (i >= 924 && i <= 969) return "food";
  if (i >= 970 && i <= 980) return "scene";
  if (i >= 981 && i <= 983) return "person";
  return { v: "vehicle", e: "building", m: "music", o: "wear", t: "tech", s: "sport" }[ZH0[i]?.[1]] || "item";
}
export function zhName(index) {
  const i = canonIndex(index);
  return (i >= EXTRA_BASE ? EX.get(i)?.zh : i >= 1000 ? COCO_LIST[i - 1000]?.[1] : ZH0[i]?.[0]) || "";
}
export function enNameOf(index) {
  const i = canonIndex(index);
  return (i >= EXTRA_BASE ? EX.get(i)?.en : i >= 1000 ? COCO_LIST[i - 1000]?.[0] : LABELS_EN[i]) || "";
}
export const keyByZh = zh => EX_ZH.get(zh) ?? null;
const extraByCat = c => EXTRA.filter(e => e.cat === c).map(e => e.k);

// 所有可收集物種（字串代碼）。OLD_KEYS 是舊版 1080 種的順序，用來保持圖鑑編號不變
export const OLD_KEYS = (() => {
  const keys = [];
  for (let i = 0; i < 1000; i++) keys.push(String(i));
  COCO_LIST.forEach((c, i) => { if (i > 0) keys.push(String(1000 + i)); });
  keys.push("p");
  return keys;
})();
export const SPECIES_KEYS = [...OLD_KEYS.filter(k => k === "p" || !isDupKey(+k)), ...EXTRA.map(e => String(e.k))];

// ---------- 與辨識核心溝通 ----------
const rowKeys = [...R(0, 999), ...COCO_LIST.map((_, i) => 1000 + i).filter(k => k > 1000 && !isDupKey(k)), ...EXTRA.map(e => e.k), ...R(1, 10).map(i => -i)];
if (rowKeys.length !== LABEL_ROWS) console.error("詞彙列數不符", rowKeys.length, LABEL_ROWS);
const cocoSpec = {};
COCO_LIST.forEach(([en, , , ids, extra], i) => {
  const own = canonIndex(1000 + i), ex = !extra ? [] : extra[0] === "@" ? extraByCat(extra.slice(1)) : extra.split(" ").map(z => EX_ZH.get(z)).filter(Boolean);
  cocoSpec[en] = [...new Set([own, ...ids, ...ex])];
});

let worker = null, core = null, seq = 0, status = { base: "idle", pro: "idle", progress: 0 }, readyP = null;
const wait = new Map(), subs = new Set();
export const aiStatus = () => status;
export const aiState = () => (status.base === "ready" || status.pro === "ready" ? "ready" : status.base === "failed" && status.pro !== "loading" ? "failed" : status.base === "idle" ? "idle" : "loading");
export const onAI = fn => { subs.add(fn); fn(status); return () => subs.delete(fn); };

// 安全機制：有些裝置的顯示晶片在載入大模型時會當掉。每次開始載入先記一筆，成功才清掉；
// 連續兩次沒有完成就改用處理器，再兩次沒有完成就只用基礎模型（可在「我的」重新嘗試）
const GUARD = "sscard.ai.v1";
let guard = (() => { try { return { g: 0, c: 0, ...JSON.parse(localStorage.getItem(GUARD)) }; } catch { return { g: 0, c: 0 }; } })(), useGpu = true, marked = false, dog = 0, note = "";
const keepGuard = () => { try { localStorage.setItem(GUARD, JSON.stringify(guard)); } catch {} };
function setStatus(s) {
  if (s.pro === "loading" && s.progress >= 1 && !marked) { marked = true; guard[useGpu ? "g" : "c"]++; keepGuard(); dog = setTimeout(stuck, 60000); }
  if ((s.pro === "ready" || s.pro === "failed") && marked) { marked = false; clearTimeout(dog); guard = { g: s.pro === "ready" && !s.gpu && useGpu ? 2 : s.gpu ? 0 : guard.g, c: s.pro === "ready" ? 0 : guard.c }; keepGuard(); }
  status = { ...s, why: note }; subs.forEach(f => f(status));
}
// 背景執行緒卡住太久：重開一個，改用處理器
function stuck() {
  if (!worker) return; console.warn("進階模型載入太久，重新啟動辨識"); worker.terminate(); worker = null; for (const [, rej] of wait.values()) rej(new Error("restart")); wait.clear();
  marked = false; if (useGpu) guard.g = 2; else guard.c = 2; keepGuard(); readyP = null; initAI();
}
export const liveDeep = () => status.pro === "ready" && (status.gpu || status.clipMs < 1500);
// 重新嘗試載入完整模型
export function retryPro() { guard = { g: 0, c: 0 }; keepGuard(); note = ""; try { worker?.terminate(); } catch {} for (const [, rej] of wait.values()) rej(new Error("restart")); wait.clear(); worker = null; readyP = null; return initAI({ force: true }); }

function call(op, payload = {}, transfer = []) {
  if (core) {
    if (op === "recognize" || op === "live" || op === "focus") return new Promise(r => setTimeout(r, 0)).then(() => core[op](new ImageData(new Uint8ClampedArray(payload.buf), payload.size, payload.size), payload.deep));
    if (op === "pro") return core.loadPro();
    if (op === "reset") return Promise.resolve(core.resetLive());
  }
  return new Promise((res, rej) => { const id = ++seq; wait.set(id, [res, rej]); worker.postMessage({ id, op, ...payload }, transfer); });
}
export const aiConfig = (opts = {}) => ({ base: new URL("../", import.meta.url).href, labelsEn: LABELS_EN, rowKeys, coco: cocoSpec, selfTest: SELF_TEST, pro: opts.pro !== false, gpu: opts.gpu !== false });
export function initAI(opts = {}) {
  if (readyP) return readyP;
  const net = navigator.connection, light = !opts.force && (net?.saveData || /2g/.test(net?.effectiveType || "")), small = !opts.force && navigator.deviceMemory && navigator.deviceMemory < 2;
  useGpu = opts.gpu !== false && guard.g < 2; const pro = opts.pro !== false && !light && !small && guard.c < 2; note = light ? "save" : small ? "memory" : guard.c >= 2 ? "crash" : "";
  const cfg = aiConfig({ pro, gpu: useGpu });
  setStatus({ ...status, base: "loading" });
  const viaWorker = () => new Promise((res, rej) => {
    worker = new Worker(new URL("./ai-worker.js" + V, import.meta.url));
    worker.onerror = e => rej(new Error(e.message || "worker"));
    worker.onmessage = ({ data }) => {
      if (data.ev === "state") { setStatus(data.s); return; }
      const w = wait.get(data.id); if (!w) return; wait.delete(data.id);
      data.err ? w[1](new Error(data.err)) : w[0](data.out);
    };
    call("init", { cfg }).then(res, rej);
  });
  const viaMain = async () => {   // 不支援背景執行緒的瀏覽器：在主執行緒跑
    if (!self.SsAI) await new Promise((res, rej) => { const s = document.createElement("script"); s.src = new URL("./ai-core.js" + V, import.meta.url).href; s.onload = res; s.onerror = rej; document.head.appendChild(s); });
    core = self.SsAI; await core.init(cfg, setStatus);
  };
  readyP = viaWorker().catch(async e => { console.warn("背景辨識無法啟動，改用主執行緒", e); try { worker?.terminate(); } catch {} worker = null; wait.clear(); await viaMain(); }).catch(e => { console.warn(e); setStatus({ ...status, base: "failed" }); });
  return readyP;
}
const canRun = () => (worker || core) && (status.base === "ready" || status.pro === "ready");
async function waitReady(ms) {
  if (canRun()) return true;
  if (!readyP) initAI();
  const t = Date.now();
  while (Date.now() - t < ms) { if (canRun()) return true; if (aiState() === "failed") return false; await new Promise(r => setTimeout(r, 120)); }
  return canRun();
}

// 從畫面來源取出正方形像素（RGBA）
let grabCv = null;
export function grab(source, sx, sy, s, size, mirror) {
  grabCv = grabCv || document.createElement("canvas");
  grabCv.width = grabCv.height = size;
  const c = grabCv.getContext("2d", { willReadFrequently: true });
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = "high";
  c.setTransform(mirror ? -1 : 1, 0, 0, 1, mirror ? size : 0, 0);
  c.drawImage(source, sx, sy, s, s, 0, 0, size, size);
  return { buf: c.getImageData(0, 0, size, size).data.buffer, size };
}

const item = ([k, s]) => ({ index: k, score: s, zh: zhName(k), en: enNameOf(k), cat: categoryOf(k) });
// 判斷是不是人物卡
function personOf(r, top) {
  const f = r.faces.filter(x => x.score > 0.6).sort((a, b) => b.area - a.area)[0];
  const body = r.main?.name === "person" && r.main.score > 0.55 ? r.main : null;
  const best = top[0]?.score || 0;
  // 小狗、玩具、圓圓的東西偶爾會被當成臉：圖文模型很確定是別的東西時，以它為準
  const doubt = r.clip && ((best > 0.55 && r.person < 0.1) || (f && f.score < 0.75 && r.person < 0.02));
  if (f && f.area > 0.07 && !doubt) return { score: f.score, area: f.area, by: "face" };
  const other = r.main && r.main.name !== "person" && f && r.main.area > f.area * 3;
  if (r.clip) {
    if (r.person > 0.3 && r.person >= best * 0.9) return { score: Math.max(r.person, body?.score || 0), area: f?.area || body?.area || 0.1, by: "scene" };
    if (f && f.area > 0.025 && !other && !doubt && best < 0.45 && r.person > 0.02) return { score: f.score, area: f.area, by: "face" };
    if (body && body.area > 0.12 && best < 0.22 && r.person > 0.1) return { score: body.score, area: body.area, by: "body" };
    return null;
  }
  if (f && f.area > 0.02 && !other) return { score: f.score, area: f.area, by: "face" };
  if (body && body.area > 0.06) return { score: body.score, area: body.area, by: "body" };
  return null;
}

// 辨識一張正方形影像：回傳 { ok, top:[{index, score, zh, en, cat}], face, main, vec }
export async function recognize(px, waitMs = 20000) {
  if (!(await waitReady(waitMs))) return { ok: false, top: [], face: null };
  try {
    const r = await Promise.race([call("recognize", px, worker ? [px.buf] : []), new Promise((_, rej) => setTimeout(() => rej(new Error("timeout")), 40000))]);
    const top = r.top.map(item);
    return { ok: true, top: r.unknown > 0.6 ? [] : top, face: personOf(r, top), main: r.main, vec: r.vec, ms: r.ms, clip: r.clip };
  } catch (e) { console.warn(e); return { ok: false, top: [], face: null }; }
}
// 即時取景：忙碌時直接跳過，不排隊
let liveBusy = false;
export async function liveLook(px, deep = false) {
  if (liveBusy || !canRun()) return null;
  liveBusy = true;
  try { const r = await call("live", { ...px, deep }, worker ? [px.buf] : []); return { ...r, person: r.top.find(t => t[0] === "p")?.[1] || 0, top: r.top.filter(t => t[0] !== "p").map(item) }; }
  catch (e) { console.warn(e); return null; } finally { liveBusy = false; }
}
// 找主角位置：px 是縮進正方形的整張照片
export async function findMain(px) { if (!canRun()) return null; try { return await call("focus", px, worker ? [px.buf] : []); } catch (e) { console.warn(e); return null; } }
export const resetLive = () => { if (worker || core) call("reset").catch(() => {}); };
