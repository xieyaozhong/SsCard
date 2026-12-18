// 在瀏覽器裡跑的影像辨識（MediaPipe Tasks：EfficientNet-Lite0 + BlazeFace）
import { LABELS_ZH, LABELS_EN } from "./labels.js?v=2";

const MP_VER = "0.10.21";
const MP_BASE = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${MP_VER}`;
const CLS_MODELS = [
  "https://storage.googleapis.com/mediapipe-models/image_classifier/efficientnet_lite0/int8/1/efficientnet_lite0.tflite",
  "https://storage.googleapis.com/mediapipe-models/image_classifier/efficientnet_lite0/float32/1/efficientnet_lite0.tflite",
];
const FACE_MODEL = "https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite";

let classifier = null, faceDetector = null;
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
            maxResults: 5,
          });
          break;
        } catch (e) { lastErr = e; }
      }
      if (!classifier) throw lastErr;
      try {
        faceDetector = await vision.FaceDetector.createFromOptions(fileset, {
          baseOptions: { modelAssetPath: FACE_MODEL, delegate: "CPU" },
          runningMode: "IMAGE",
          minDetectionConfidence: 0.6,
        });
      } catch (e) { console.warn("臉部偵測載入失敗", e); }
      state = "ready";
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
  const j = LABELS_EN.indexOf(name);
  return j;
}

export function categoryOf(index) {
  const i = index;
  if (i < 0) return "mystery";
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

export const zhName = i => (LABELS_ZH[i] || "").split("@")[0];

// 回傳 { ok, top:[{index, score, zh, en, cat}], face:{score, area}|null }
export async function recognize(canvas, waitMs = 12000) {
  if (state !== "ready") {
    if (state === "idle") initAI();
    await Promise.race([readyPromise, new Promise(r => setTimeout(r, waitMs))]);
  }
  if (state !== "ready" || !classifier) return { ok: false, top: [], face: null };
  const top = [];
  try {
    const res = classifier.classify(canvas);
    const cats = res?.classifications?.[0]?.categories || [];
    for (const c of cats) {
      const idx = resolveIndex(c);
      if (idx < 0) continue;
      top.push({ index: idx, score: c.score, zh: zhName(idx), en: LABELS_EN[idx], cat: categoryOf(idx) });
    }
  } catch (e) { console.warn(e); }
  let face = null;
  if (faceDetector) {
    try {
      const det = faceDetector.detect(canvas).detections || [];
      const W = canvas.width * canvas.height;
      for (const f of det) {
        const s = f.categories?.[0]?.score ?? 0;
        const area = (f.boundingBox.width * f.boundingBox.height) / W;
        if (!face || area > face.area) face = { score: s, area, count: det.length };
      }
    } catch (e) { console.warn(e); }
  }
  return { ok: true, top, face };
}
