// 在瀏覽器裡跑的影像辨識（MediaPipe Tasks）
// - EfficientNet-Lite2：ImageNet 1000 類細分類
// - EfficientDet-Lite0：COCO 80 類物件偵測，用來找出主角、校正分類
// - BlazeFace：臉部偵測，用來判斷人物卡
import { LABELS_ZH, LABELS_EN } from "./labels.js?v=11";

const MP_VER = "0.10.21";
const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}`;
const GCS = "https://storage.googleapis.com/mediapipe-models";
const CLS_MODELS = [
  `${GCS}/image_classifier/efficientnet_lite2/int8/1/efficientnet_lite2.tflite`,
  `${GCS}/image_classifier/efficientnet_lite0/int8/1/efficientnet_lite0.tflite`,
];
const DET_MODEL = `${GCS}/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite`;
const FACE_MODEL = `${GCS}/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite`;

let classifier = null, detector = null, faceDetector = null;
let state = "idle"; // idle | loading | ready | failed
let readyPromise = null;

export const aiState = () => state;

export function initAI(onStatus = () => {}) {
  if (readyPromise) return readyPromise;
  state = "loading";
  onStatus(state);
  readyPromise = (async () => {
    try {
      const vision = await import(`${MP_BASE}/vision_bundle.mjs`);
      const fileset = await vision.FilesetResolver.forVisionTasks(`${MP_BASE}/wasm`);
      let lastErr;
      for (const url of CLS_MODELS) {
        try {
          classifier = await vision.ImageClassifier.createFromOptions(fileset, {
            baseOptions: { modelAssetPath: url, delegate: "CPU" },
            runningMode: "IMAGE",
            maxResults: 25,
          });
          break;
        } catch (e) { lastErr = e; }
      }
      if (!classifier) throw lastErr;
      state = "ready";
      // 偵測模型在背景載入，沒載完也能先拍
      vision.ObjectDetector.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: DET_MODEL, delegate: "CPU" },
        runningMode: "IMAGE", maxResults: 8, scoreThreshold: 0.3,
      }).then(d => { detector = d; }).catch(e => console.warn("物件偵測載入失敗", e));
      vision.FaceDetector.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: FACE_MODEL, delegate: "CPU" },
        runningMode: "IMAGE", minDetectionConfidence: 0.6,
      }).then(d => { faceDetector = d; }).catch(e => console.warn("臉部偵測載入失敗", e));
    } catch (e) {
      console.warn("AI 載入失敗", e);
      state = "failed";
    }
    onStatus(state);
    return state === "ready";
  })();
  return readyPromise;
}

const norm = s => String(s || "").toLowerCase().replace(/_/g, " ").trim();

// 把模型回傳的類別對應到 0–999 的 ImageNet 索引（容忍有無 background 偏移）
function resolveIndex(cat) {
  const name = norm(cat.categoryName || cat.displayName);
  const i = cat.index;
  if (LABELS_EN[i] === name) return i;
  if (LABELS_EN[i - 1] === name) return i - 1;
  return LABELS_EN.indexOf(name);
}

// COCO 類別：[英文, 中文, 類別, 相容的 ImageNet 索引（數字或 [起, 迄]）]
export const COCO_LIST = [
  ["person", "人物", "person", []],
  ["bicycle", "腳踏車", "vehicle", [444, 671, 870]],
  ["car", "汽車", "vehicle", [407, 436, 468, 475, 479, 511, 581, 609, 627, 656, 661, 717, 734, 751, 817, 864]],
  ["motorcycle", "機車", "vehicle", [665, 670]],
  ["airplane", "飛機", "vehicle", [404, 895, 908]],
  ["bus", "公車", "vehicle", [654, 779, 874]],
  ["train", "火車", "vehicle", [466, 547, 565, 705, 820, 829]],
  ["truck", "卡車", "vehicle", [555, 569, 675, 717, 734, 864, 867]],
  ["boat", "船", "vehicle", [403, 472, 484, 510, 554, 576, 625, 628, 694, 724, 780, 814, 833, 871, 913, 914]],
  ["traffic light", "紅綠燈", "item", [920]],
  ["fire hydrant", "消防栓", "item", []],
  ["stop sign", "停車標誌", "item", [919]],
  ["parking meter", "停車收費表", "item", [704]],
  ["bench", "長椅", "item", [703]],
  ["bird", "鳥", "bird", [[7, 24], [80, 100], [127, 146]]],
  ["cat", "貓", "cat", [[281, 287]]],
  ["dog", "狗", "dog", [[151, 275]]],
  ["horse", "馬", "mammal", [339, 603]],
  ["sheep", "綿羊", "mammal", [348, 349]],
  ["cow", "牛", "mammal", [345, 346, 347]],
  ["elephant", "大象", "mammal", [101, 385, 386]],
  ["bear", "熊", "mammal", [[294, 297], 388]],
  ["zebra", "斑馬", "mammal", [340]],
  ["giraffe", "長頸鹿", "mammal", []],
  ["backpack", "背包", "wear", [414]],
  ["umbrella", "雨傘", "item", [879]],
  ["handbag", "手提包", "wear", [748]],
  ["tie", "領帶", "wear", [451, 457, 906]],
  ["suitcase", "行李箱", "item", []],
  ["frisbee", "飛盤", "sport", []],
  ["skis", "滑雪板", "sport", [795]],
  ["snowboard", "單板滑雪板", "sport", [795]],
  ["sports ball", "球", "sport", [429, 430, 522, 574, 722, 768, 805, 852, 890]],
  ["kite", "風箏", "item", []],
  ["baseball bat", "球棒", "sport", []],
  ["baseball glove", "棒球手套", "sport", []],
  ["skateboard", "滑板", "sport", []],
  ["surfboard", "衝浪板", "sport", []],
  ["tennis racket", "網球拍", "sport", [752]],
  ["bottle", "瓶子", "item", [440, 720, 737, 898, 901, 907]],
  ["wine glass", "酒杯", "item", [441, 572, 966]],
  ["cup", "杯子", "item", [441, 504, 967, 968]],
  ["fork", "叉子", "item", []],
  ["knife", "刀子", "item", [499, 623]],
  ["spoon", "湯匙", "item", [618, 910]],
  ["bowl", "碗", "item", [659, 809, 925]],
  ["banana", "香蕉", "food", [954]],
  ["apple", "蘋果", "food", [948]],
  ["sandwich", "三明治", "food", [933]],
  ["orange", "柳橙", "food", [950, 951]],
  ["broccoli", "青花菜", "food", [937, 938]],
  ["carrot", "紅蘿蔔", "food", []],
  ["hot dog", "熱狗", "food", [934]],
  ["pizza", "披薩", "food", [963]],
  ["donut", "甜甜圈", "food", []],
  ["cake", "蛋糕", "food", [927]],
  ["chair", "椅子", "item", [423, 559, 765, 857]],
  ["couch", "沙發", "item", [831]],
  ["potted plant", "盆栽", "plant", [738]],
  ["bed", "床", "item", [431, 516, 520, 564, 750]],
  ["dining table", "餐桌", "item", [526, 532]],
  ["toilet", "馬桶", "item", [861]],
  ["tv", "電視", "tech", [598, 664, 782, 851]],
  ["laptop", "筆電", "tech", [527, 590, 620, 681]],
  ["mouse", "滑鼠", "tech", [673]],
  ["remote", "遙控器", "tech", [761]],
  ["keyboard", "鍵盤", "tech", [508, 810, 878]],
  ["cell phone", "手機", "tech", [487, 590, 605]],
  ["microwave", "微波爐", "tech", [651]],
  ["oven", "烤箱", "tech", [827]],
  ["toaster", "烤麵包機", "tech", [859]],
  ["sink", "水槽", "item", [896]],
  ["refrigerator", "冰箱", "tech", [760]],
  ["book", "書", "item", [446, 917, 921]],
  ["clock", "時鐘", "item", [409, 530, 892]],
  ["vase", "花瓶", "item", [883]],
  ["scissors", "剪刀", "item", []],
  ["teddy bear", "泰迪熊", "item", [850]],
  ["hair drier", "吹風機", "tech", [589]],
  ["toothbrush", "牙刷", "item", []],
];
const COCO_ALIAS = { tvmonitor: "tv", motorbike: "motorcycle", aeroplane: "airplane", sofa: "couch", pottedplant: "potted plant", diningtable: "dining table", "hair dryer": "hair drier", cellphone: "cell phone" };
const COCO_INDEX = new Map(COCO_LIST.map((c, i) => [c[0], i]));
// 常出現在背景的東西，選主角時降低權重
const WEAK = new Set(["dining table", "bed", "couch", "bench", "chair"]);

export function categoryOf(index) {
  const i = index;
  if (i < 0) return "mystery";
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
  const tag = (LABELS_ZH[i] || "").split("@")[1];
  return { v: "vehicle", e: "building", m: "music", o: "wear", t: "tech", s: "sport" }[tag] || "item";
}

export const zhName = i => (i >= 1000 ? COCO_LIST[i - 1000]?.[1] : (LABELS_ZH[i] || "").split("@")[0]) || "";

// 所有可收集物種（ImageNet 1000 類 + 不在 ImageNet 裡的 COCO 類別 + 人物）
export const SPECIES_KEYS = (() => {
  const keys = [];
  for (let i = 0; i < 1000; i++) keys.push(String(i));
  COCO_LIST.forEach((c, i) => { if (i > 0) keys.push(String(1000 + i)); });
  keys.push("p");
  return keys;
})();

function compatible(spec, idx) {
  return spec.some(s => Array.isArray(s) ? idx >= s[0] && idx <= s[1] : idx === s);
}

function view(src, sx, sy, sw, sh, flip, size = 288) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingQuality = "high";
  if (flip) { ctx.translate(size, 0); ctx.scale(-1, 1); }
  ctx.drawImage(src, sx, sy, sw, sh, 0, 0, size, size);
  return c;
}

// 從偵測結果挑出畫面主角：信心 × 面積 × 靠近中央
function pickMain(dets, S) {
  let best = null, bw = 0;
  for (const d of dets) {
    const c = d.categories?.[0];
    if (!c) continue;
    let name = norm(c.categoryName || c.displayName);
    name = COCO_ALIAS[name] || name;
    if (!COCO_INDEX.has(name)) continue;
    const b = d.boundingBox;
    const area = (b.width * b.height) / (S * S);
    const dist = Math.hypot((b.originX + b.width / 2) / S - 0.5, (b.originY + b.height / 2) / S - 0.5);
    let w = c.score * (0.35 + Math.sqrt(area)) * (1 - 0.8 * dist);
    if (WEAK.has(name)) w *= 0.5;
    if (w > bw) { bw = w; best = { name, id: COCO_INDEX.get(name), score: c.score, area, box: b }; }
  }
  return best;
}

// 回傳 { ok, top:[{index, score, zh, en, cat}], face:{score, area}|null, main }
export async function recognize(canvas, waitMs = 15000) {
  if (state !== "ready") {
    if (state === "idle") initAI();
    await Promise.race([readyPromise, new Promise(r => setTimeout(r, waitMs))]);
  }
  if (state !== "ready" || !classifier) return { ok: false, top: [], face: null };
  const S = canvas.width;

  // 1. 物件偵測找主角
  let main = null;
  if (detector) {
    try { main = pickMain(detector.detect(canvas).detections || [], S); } catch (e) { console.warn(e); }
  }

  // 2. 多個視角辨識後加權平均（整張、鏡像、中央放大、主角特寫）
  const views = [
    { c: view(canvas, 0, 0, S, S, false), w: 1 },
    { c: view(canvas, 0, 0, S, S, true), w: 0.8 },
    { c: view(canvas, S * 0.125, S * 0.125, S * 0.75, S * 0.75, false), w: 0.8 },
  ];
  if (main && main.area < 0.75 && main.area > 0.03) {
    const b = main.box;
    let side = Math.max(b.width, b.height) * 1.25;
    side = Math.min(S, Math.max(side, S * 0.25));
    const cx = b.originX + b.width / 2, cy = b.originY + b.height / 2;
    const sx = Math.min(S - side, Math.max(0, cx - side / 2)), sy = Math.min(S - side, Math.max(0, cy - side / 2));
    const w = WEAK.has(main.name) ? 0.6 : 1.4;
    views.push({ c: view(canvas, sx, sy, side, side, false), w });
    views.push({ c: view(canvas, sx, sy, side, side, true), w: w * 0.8 });
  }
  const agg = new Map();
  let wsum = 0;
  for (const v of views) {
    try {
      const cats = classifier.classify(v.c)?.classifications?.[0]?.categories || [];
      wsum += v.w;
      for (const c of cats) {
        const idx = resolveIndex(c);
        if (idx >= 0) agg.set(idx, (agg.get(idx) || 0) + c.score * v.w);
      }
    } catch (e) { console.warn(e); }
  }
  let top = [...agg.entries()]
    .map(([index, s]) => ({ index, score: s / (wsum || 1), zh: zhName(index), en: LABELS_EN[index], cat: categoryOf(index) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  // 3. 用偵測到的主角校正分類結果
  if (main && main.name !== "person") {
    const [en, zh, cat, spec] = COCO_LIST[main.id];
    const ok = t => compatible(spec, t.index);
    if (top[0] && ok(top[0])) {
      // 偵測與分類一致：信心度一起考量
      top[0].score = Math.max(top[0].score, (top[0].score + main.score) / 2);
    } else {
      const bi = top.findIndex(t => ok(t) && t.score >= 0.03);
      const strongTop = top[0] && top[0].score >= 0.55;
      if (bi > 0 && main.score >= 0.4) {
        const [b] = top.splice(bi, 1);
        b.score = Math.max(b.score, (b.score + main.score) / 2);
        top.unshift(b);
      } else if (bi < 0 && main.score >= 0.5 && !strongTop && !(WEAK.has(main.name) && main.score < 0.7)) {
        top.unshift({ index: 1000 + main.id, score: main.score, zh, en, cat, coco: true });
      }
    }
  }

  // 4. 人物：主角是人，或有夠大的臉
  let face = null;
  if (main && main.name === "person" && main.score > 0.55 && main.area > 0.06) {
    face = { score: main.score, area: main.area, by: "body" };
  }
  if (faceDetector) {
    try {
      for (const f of faceDetector.detect(canvas).detections || []) {
        const s = f.categories?.[0]?.score ?? 0;
        const area = (f.boundingBox.width * f.boundingBox.height) / (S * S);
        const mainIsOther = main && main.name !== "person" && main.area > area * 3;
        if (s > 0.6 && area > 0.02 && !mainIsOther && (!face || area > face.area)) face = { score: s, area, by: "face" };
      }
    } catch (e) { console.warn(e); }
  }
  return { ok: true, top, face, main: main ? { name: main.name, score: main.score, area: main.area } : null };
}
