// 辨識核心：可在背景執行緒（ai-worker.js）或主執行緒執行，對外只暴露 self.SsAI
// 1. EfficientNet-Lite2：1000 類細分類（狗種、鳥種…）
// 2. EfficientDet-Lite0：找出畫面主角的位置
// 3. TinyCLIP ViT-45M/32：圖文模型，涵蓋全部約 2500 個物種（models/，MIT 授權，Microsoft）
// 4. BlazeFace：判斷人物卡
(function (root) {
  "use strict";
  const MP = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.21";
  const GCS = "https://storage.googleapis.com/mediapipe-models";
  const CLS = [`${GCS}/image_classifier/efficientnet_lite2/int8/1/efficientnet_lite2.tflite`, `${GCS}/image_classifier/efficientnet_lite0/int8/1/efficientnet_lite0.tflite`];
  const DET = `${GCS}/object_detector/efficientdet_lite0/int8/1/efficientdet_lite0.tflite`;
  const FACE = `${GCS}/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite`;
  const MODEL_CACHE = "sscard-models-v1";
  const WEIGHT_PARTS = 5, DIM = 512, SCALE = 70;   // SCALE：讓顯示的信心接近實際準確度

  let vision = null, fileset = null, cls = null, det = null, face = null, emb = null;
  let labels = null, rowKeys = null, rowOf = null;   // 詞彙特徵矩陣與代碼對照
  let nameToIdx = null;                              // Lite2 類別名稱 → 0–999
  const st = { base: "idle", pro: "idle", gpu: false, clipMs: 0, progress: 0, note: "" };
  let notify = () => {}, cfg = null;
  const now = () => performance.now();
  const emit = () => notify({ ...st });

  // ---------- 影像：{ data: RGBA, width, height } ----------
  function axis(s0, len, n, max) {
    // 每個目標像素對應的來源範圍與權重（縮小用面積平均，放大用線性內插）
    const out = [], f = len / n;
    for (let i = 0; i < n; i++) {
      const w = [], idx = [];
      if (f >= 1) {
        const a = s0 + i * f, b = a + f;
        for (let p = Math.floor(a); p < b; p++) { idx.push(Math.min(max - 1, Math.max(0, p))); w.push(Math.min(b, p + 1) - Math.max(a, p)); }
      } else {
        const c = s0 + (i + 0.5) * f - 0.5, p = Math.floor(c), t = c - p;
        idx.push(Math.min(max - 1, Math.max(0, p)), Math.min(max - 1, Math.max(0, p + 1))); w.push(1 - t, t);
      }
      const s = w.reduce((x, y) => x + y, 0) || 1;
      out.push([idx, w.map(x => x / s)]);
    }
    return out;
  }
  function crop(img, x, y, w, h, size, flip) {
    const { data, width, height } = img, ax = axis(x, w, size, width), ay = axis(y, h, size, height);
    const y0 = Math.min(...ay.map(a => a[0][0])), y1 = Math.max(...ay.map(a => a[0][a[0].length - 1]));
    const tmp = new Float32Array((y1 - y0 + 1) * size * 3);
    for (let r = y0; r <= y1; r++) {
      const base = r * width * 4, o = (r - y0) * size * 3;
      for (let i = 0; i < size; i++) {
        const [idx, ws] = ax[i]; let a = 0, b = 0, c = 0;
        for (let k = 0; k < idx.length; k++) { const q = base + idx[k] * 4, ww = ws[k]; a += data[q] * ww; b += data[q + 1] * ww; c += data[q + 2] * ww; }
        const d = o + (flip ? size - 1 - i : i) * 3; tmp[d] = a; tmp[d + 1] = b; tmp[d + 2] = c;
      }
    }
    const out = new Uint8ClampedArray(size * size * 4);
    for (let j = 0; j < size; j++) {
      const [idx, ws] = ay[j];
      for (let i = 0; i < size; i++) {
        let a = 0, b = 0, c = 0;
        for (let k = 0; k < idx.length; k++) { const q = ((idx[k] - y0) * size + i) * 3, ww = ws[k]; a += tmp[q] * ww; b += tmp[q + 1] * ww; c += tmp[q + 2] * ww; }
        const d = (j * size + i) * 4; out[d] = a + 0.5; out[d + 1] = b + 0.5; out[d + 2] = c + 0.5; out[d + 3] = 255;
      }
    }
    return new ImageData(out, size, size);
  }

  // ---------- 下載（存進快取，之後離線也能用） ----------
  async function cached(url) {
    let cache = null;
    try { cache = await caches.open(MODEL_CACHE); const hit = await cache.match(url); if (hit) return hit; } catch {}
    const r = await fetch(url);
    if (!r.ok) throw new Error(`${r.status} ${url}`);
    if (cache) { try { await cache.put(url, r.clone()); } catch {} }
    return r;
  }
  const bytes = async url => new Uint8Array(await (await cached(url)).arrayBuffer());
  const gunzip = stream => stream.pipeThrough(new DecompressionStream("gzip"));
  const inflate = async u8 => new Uint8Array(await new Response(gunzip(new Blob([u8]).stream())).arrayBuffer());

  // ---------- 載入 ----------
  async function loadRuntime() {
    if (vision) return;
    // CDN 給 .cjs 的檔案類型不是 JavaScript，有些瀏覽器會拒絕執行，所以自己下載後標成正確的類型
    const local = async (url, type) => URL.createObjectURL(new Blob([await (await cached(url)).arrayBuffer()], { type }));
    if (typeof importScripts === "function") {
      const u = await local(`${MP}/vision_bundle.cjs`, "text/javascript"); root.exports = {}; importScripts(u); URL.revokeObjectURL(u); vision = root.exports;
    } else vision = await import(`${MP}/vision_bundle.mjs`);
    fileset = await vision.FilesetResolver.forVisionTasks(`${MP}/wasm`);
    // 執行檔也存進快取，第二次開啟不必重新下載，離線也能用
    try { fileset = { ...fileset, wasmLoaderPath: await local(fileset.wasmLoaderPath, "text/javascript"), wasmBinaryPath: await local(fileset.wasmBinaryPath, "application/wasm") }; } catch (e) { console.warn("改用網路上的執行檔", e); }
  }
  async function loadBase() {
    st.base = "loading"; emit();
    try {
      await loadRuntime();
      let err;
      for (const u of CLS) {
        try { cls = await vision.ImageClassifier.createFromOptions(fileset, { baseOptions: { modelAssetBuffer: await bytes(u), delegate: "CPU" }, runningMode: "IMAGE", maxResults: 30 }); break; } catch (e) { err = e; }
      }
      if (!cls) throw err;
      st.base = "ready"; emit();
      try { det = await vision.ObjectDetector.createFromOptions(fileset, { baseOptions: { modelAssetBuffer: await bytes(DET), delegate: "CPU" }, runningMode: "IMAGE", maxResults: 8, scoreThreshold: 0.25 }); } catch (e) { console.warn("物件偵測載入失敗", e); }
      try { face = await vision.FaceDetector.createFromOptions(fileset, { baseOptions: { modelAssetBuffer: await bytes(FACE), delegate: "CPU" }, runningMode: "IMAGE", minDetectionConfidence: 0.6 }); } catch (e) { console.warn("臉部偵測載入失敗", e); }
    } catch (e) { console.warn("基礎模型載入失敗", e); st.base = "failed"; st.note = String(e && e.message || e); emit(); }
  }

  function parseSkeleton(u8) {
    const n = new DataView(u8.buffer, u8.byteOffset).getUint32(0, true);
    const head = JSON.parse(new TextDecoder().decode(u8.subarray(4, 4 + n)));
    return { size: head.size, segs: head.segs, body: u8.subarray(4 + n) };
  }
  // 先鋪好骨架，回傳「權重位置 → 檔案位置」的對照
  function layout(sk) {
    const out = new Uint8Array(sk.size), map = []; let o = 0, b = 0;
    for (const [len, from, wl] of sk.segs) {
      out.set(sk.body.subarray(b, b + len), o); o += len; b += len;
      if (wl) { map.push([from, wl, o]); o += wl; }
    }
    return { out, map: map.sort((x, y) => x[0] - y[0]) };
  }
  async function downloadWeights(base, map, out) {
    // 分段平行下載、依序解壓，直接寫進最後的位置，節省記憶體
    const urls = Array.from({ length: WEIGHT_PARTS }, (_, i) => `${base}models/clip-w${i}.bin`);
    let got = 0; const total = cfg.weightBytes || 24730870;
    const parts = urls.map(async u => {
      const r = await cached(u);
      if (!r.body || !r.body.getReader) { const a = new Uint8Array(await r.arrayBuffer()); got += a.length; st.progress = got / total; emit(); return a; }
      const rd = r.body.getReader(), chunks = []; let n = 0;
      for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); n += value.length; got += value.length; if (got / total - st.progress > 0.02) { st.progress = got / total; emit(); } }
      const a = new Uint8Array(n); let p = 0; for (const c of chunks) { a.set(c, p); p += c.length; } return a;
    });
    const src = new ReadableStream({ i: 0, async pull(c) { if (this.i >= parts.length) { c.close(); return; } c.enqueue(await parts[this.i++]); } });
    const rd = gunzip(src).getReader(); let pos = 0, m = 0;
    for (;;) {
      const { done, value } = await rd.read(); if (done) break;
      let v = 0;
      while (v < value.length && m < map.length) {
        const [from, len, to] = map[m], at = pos + v;
        if (at < from) { v += Math.min(from - at, value.length - v); continue; }
        const n = Math.min(from + len - at, value.length - v);
        out.set(value.subarray(v, v + n), to + at - from); v += n;
        if (at + n >= from + len) m++;
      }
      pos += value.length;
    }
    if (m < map.length) throw new Error("模型檔不完整");
  }
  const makeEmb = (buf, delegate) => vision.ImageEmbedder.createFromOptions(fileset, { baseOptions: { modelAssetBuffer: buf, delegate }, runningMode: "IMAGE", l2Normalize: false, quantize: false });

  // 自我檢查用的圖：用公式畫的，和預先算好的答案比對，確認這台裝置的 GPU 沒有算錯
  function testImage() {
    const d = new Uint8ClampedArray(224 * 224 * 4);
    for (let y = 0; y < 224; y++) for (let x = 0; x < 224; x++) {
      const o = (y * 224 + x) * 4, c = (x - 112) ** 2 + (y - 90) ** 2 < 2500, g = y > 160;
      d[o] = c ? 240 : g ? 60 : 90 + (x >> 2); d[o + 1] = c ? 190 : g ? 150 : 160; d[o + 2] = c ? 40 : g ? 50 : 230 - (y >> 1); d[o + 3] = 255;
    }
    return new ImageData(d, 224, 224);
  }
  const unit = v => { let s = 0; for (let i = 0; i < v.length; i++) s += v[i] * v[i]; s = 1 / (Math.sqrt(s) || 1); const o = new Float32Array(v.length); for (let i = 0; i < v.length; i++) o[i] = v[i] * s; return o; };
  const dot = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; };
  const embedImg = im => unit(emb.embed(im).embeddings[0].floatEmbedding);

  async function loadPro() {
    if (typeof DecompressionStream === "undefined") { st.pro = "failed"; st.note = "瀏覽器版本較舊"; emit(); return; }
    st.pro = "loading"; st.progress = 0; emit();
    try {
      await loadRuntime();
      const base = cfg.base;
      const [lb, skCpu, skGpu] = await Promise.all(["labels-b", "clip-cpu", "clip-gpu"].map(async n => inflate(await bytes(`${base}models/${n}.bin`))));
      const rows = cfg.rowKeys.length, raw = new Int8Array(lb.buffer, lb.byteOffset, lb.length);
      if (raw.length !== rows * DIM) throw new Error("詞彙檔不符");
      labels = new Float32Array(raw.length);
      for (let r = 0; r < rows; r++) { const u = unit(raw.subarray(r * DIM, r * DIM + DIM)); labels.set(u, r * DIM); }
      rowKeys = cfg.rowKeys; rowOf = new Map(rowKeys.map((k, i) => [k, i]));
      const ref = Float32Array.from(atob(cfg.selfTest), c => (c.charCodeAt(0) << 24) >> 24), refU = unit(ref);
      const G = parseSkeleton(skGpu), C = parseSkeleton(skCpu), tryGpu = cfg.gpu !== false;
      const first = layout(tryGpu ? G : C);
      await downloadWeights(base, first.map, first.out);
      st.progress = 1; emit();
      const run = async (buf, dl) => {
        emb = await makeEmb(buf, dl);
        const t = testImage(); let v = embedImg(t); const c = dot(v, refU); let ms = 1e9;
        if (c > 0.96) for (let i = 0; i < 2; i++) { const a = now(); v = embedImg(t); ms = Math.min(ms, now() - a); }
        return { cos: c, ms };
      };
      let ok = null;
      if (tryGpu) {
        try { ok = await run(first.out, "GPU"); st.note = `gpu cos ${ok.cos.toFixed(3)} ${Math.round(ok.ms)}ms`; if (ok.cos < 0.96 || ok.ms > 900) ok = null; else st.gpu = true; } catch (e) { st.note = "gpu " + String(e && e.message || e).slice(0, 120); }
        if (!ok) { try { emb && emb.close(); } catch {} emb = null; }
      }
      if (!ok) {
        let buf = first.out;
        if (tryGpu) {   // 從 GPU 版的檔案取回權重，改組成 CPU 版
          const c2 = layout(C), m1 = new Map(first.map.map(m => [m[0], m]));
          for (const [from, len, to] of c2.map) { const s = m1.get(from); c2.out.set(first.out.subarray(s[2], s[2] + len), to); }
          buf = c2.out;
        }
        ok = await run(buf, "CPU"); if (ok.cos < 0.96) throw new Error("自我檢查未通過");
      }
      st.clipMs = ok.ms; st.pro = "ready"; emit();
    } catch (e) { console.warn("進階模型載入失敗", e); try { emb && emb.close(); } catch {} emb = null; st.pro = "failed"; st.note += " " + String(e && e.message || e); emit(); }
  }

  // ---------- 推論 ----------
  function clipProbs(v) {
    const n = rowKeys.length, p = new Float32Array(n); let mx = -1e9;
    for (let r = 0, o = 0; r < n; r++) { let s = 0; for (let i = 0; i < DIM; i++) s += labels[o++] * v[i]; p[r] = s * SCALE; if (p[r] > mx) mx = p[r]; }
    let z = 0; for (let r = 0; r < n; r++) { p[r] = Math.exp(p[r] - mx); z += p[r]; }
    for (let r = 0; r < n; r++) p[r] /= z;
    return p;
  }
  const norm = s => String(s || "").toLowerCase().replace(/_/g, " ").trim();
  function lite2(im) {
    const out = [];
    for (const c of cls.classify(im)?.classifications?.[0]?.categories || []) {
      const n = norm(c.categoryName || c.displayName), i = c.index, L = cfg.labelsEn;
      const k = L[i] === n ? i : L[i - 1] === n ? i - 1 : (nameToIdx.get(n) ?? -1);
      if (k >= 0) out.push([k, c.score]);
    }
    return out;
  }
  const ALIAS = { tvmonitor: "tv", motorbike: "motorcycle", aeroplane: "airplane", sofa: "couch", pottedplant: "potted plant", diningtable: "dining table", "hair dryer": "hair drier", cellphone: "cell phone" };
  function detect(img) {
    const S = img.width, full = S === 384 ? img : crop(img, 0, 0, S, S, 384), out = [];
    for (const d of det.detect(full).detections || []) {
      const c = d.categories?.[0]; if (!c) continue;
      let n = norm(c.categoryName || c.displayName); n = ALIAS[n] || n;
      const b = d.boundingBox; out.push({ name: n, score: c.score, x: b.originX / 384, y: b.originY / 384, w: b.width / 384, h: b.height / 384 });
    }
    return out;
  }
  const WEAK = new Set(["dining table", "bed", "couch", "bench", "chair"]);
  function pickMain(dets) {
    let best = null, bw = 0;
    for (const d of dets) {
      const area = d.w * d.h, dist = Math.hypot(d.x + d.w / 2 - 0.5, d.y + d.h / 2 - 0.5);
      let w = d.score * (0.35 + Math.sqrt(area)) * (1 - 0.8 * dist); if (WEAK.has(d.name)) w *= 0.5;
      if (w > bw) { bw = w; best = { ...d, area }; }
    }
    return best;
  }
  function box(m, S, pad) {
    let side = Math.min(S, Math.max(Math.max(m.w, m.h) * S * pad, S * 0.22));
    const cx = (m.x + m.w / 2) * S, cy = (m.y + m.h / 2) * S;
    return [Math.min(S - side, Math.max(0, cx - side / 2)), Math.min(S - side, Math.max(0, cy - side / 2)), side];
  }

  // 收集原始證據（正方形影像）
  function sense(img, { fast = false } = {}) {
    const S = img.width, t0 = now(), r = { dets: [], main: null, l2: [], clip: null, vec: null, faces: [] };
    if (det && !fast) { try { r.dets = detect(img); r.main = pickMain(r.dets); } catch (e) { console.warn(e); } }
    const m = r.main, focus = m && m.area > 0.02 && m.area < 0.7 ? box(m, S, 1.2) : [S * 0.12, S * 0.12, S * 0.76];
    if (cls) {
      const views = fast ? [[0, 0, S, 1]] : [[0, 0, S, 1], [...focus, m && m.area < 0.7 ? 1.4 : 0.9]];
      const agg = new Map(); let z = 0;
      for (const [x, y, s, w] of views) { try { for (const [k, p] of lite2(crop(img, x, y, s, s, 260))) agg.set(k, (agg.get(k) || 0) + p * w); z += w; } catch (e) { console.warn(e); } }
      r.l2 = [...agg].map(([k, p]) => [k, p / (z || 1)]).sort((a, b) => b[1] - a[1]);
    }
    if (emb) {
      try {
        const a = embedImg(crop(img, 0, 0, S, S, 224)); r.clipFull = clipProbs(a); r.vec = a;
        if (!fast) { const b = embedImg(crop(img, focus[0], focus[1], focus[2], focus[2], 224)); r.clipCrop = clipProbs(b); r.vec = unit(a.map((x, i) => x + b[i])); }
      } catch (e) { console.warn(e); }
    }
    if (face && !fast) { try { const im = S === 384 ? img : crop(img, 0, 0, S, S, 384); for (const f of face.detect(im).detections || []) r.faces.push({ score: f.categories?.[0]?.score ?? 0, area: f.boundingBox.width * f.boundingBox.height / (384 * 384) }); } catch (e) { console.warn(e); } }
    r.ms = now() - t0; return r;
  }

  const P = { crop: 0.4, l2: 0.9, l2conf: 0.6, gate: 0.9, det: 1.2 };   // 融合參數（用 628 張維基百科照片調校）
  // 把各模型的證據合成一份排名：[[代碼, 機率], …]
  function fuse(r, q = P) {
    const out = new Map(); let person = 0, unknown = 0;
    if (r.clipFull) {
      const n = rowKeys.length, p = new Float32Array(n);
      for (let i = 0; i < n; i++) p[i] = r.clipCrop ? r.clipFull[i] * (1 - q.crop) + r.clipCrop[i] * q.crop : r.clipFull[i];
      // ImageNet 範圍內：用 Lite2 的細分類重新分配機率
      let mass = 0, top = 0; for (let i = 0; i < 1000; i++) mass += p[i];
      const l2 = new Float32Array(1000); for (const [k, s] of r.l2) { l2[k] = s; if (s > top) top = s; }
      const w = q.l2 * Math.min(1, top / q.l2conf);
      let z = 0; const mix = new Float32Array(1000);
      for (let i = 0; i < 1000; i++) { mix[i] = Math.pow(p[i] / (mass || 1) + 1e-6, 1 - w) * Math.pow(l2[i] + 2e-4, w); z += mix[i]; }
      const boost = mass + (1 - mass) * Math.max(0, top - 0.5) * q.gate;   // Lite2 很有把握時，提高「屬於這 1000 類」的可信度
      const rest = mass < 1 ? (1 - boost) / (1 - mass) : 0;
      for (let i = 0; i < n; i++) {
        const k = rowKeys[i], s = i < 1000 ? mix[i] / z * boost : p[i] * rest;
        if (k <= -6) person += s; else if (k < 0) unknown += s; else out.set(k, s);
      }
    } else for (const [k, s] of r.l2) out.set(k, s);
    // 物件偵測的旁證
    if (r.main && r.main.name !== "person") {
      const spec = cfg.coco[r.main.name];
      if (spec) {
        const f = 1 + q.det * r.main.score * (WEAK.has(r.main.name) ? 0.3 : 1);
        for (const k of spec) if (out.has(k)) out.set(k, out.get(k) * f);
        if (!r.clipFull) { const id = spec[0], cur = Math.max(0, ...spec.map(k => out.get(k) || 0)); if (r.main.score >= 0.45 && cur < 0.2) out.set(id, Math.max(out.get(id) || 0, r.main.score * 0.8)); }
      }
    }
    let z = person + unknown; for (const s of out.values()) z += s; z = z || 1;
    const top = [...out].map(([k, s]) => [k, s / z]).sort((a, b) => b[1] - a[1]).slice(0, 40);
    return { top, person: person / z, unknown: unknown / z };
  }

  // 即時取景：平滑最近幾次結果，避免文字一直跳
  let prev = null, prevAt = 0;
  function live(img, deep) {   // deep：尋寶時寧可慢一點也要用完整模型
    const useClip = emb && (st.gpu || st.clipMs < (deep ? 1500 : 420) || !cls), t = now();
    const keep = emb; if (!useClip) emb = null;
    let r; try { r = sense(img, { fast: true }); } finally { emb = keep; }
    const f = fuse(r), cur = new Map(f.top); cur.set("p", f.person);
    if (prev && t - prevAt < 3000) { const m = new Map(); for (const [k, s] of cur) m.set(k, s * 0.6); for (const [k, s] of prev) m.set(k, (m.get(k) || 0) + s * 0.4); prev = m; } else prev = cur;
    prevAt = t;
    return { top: [...prev].sort((a, b) => b[1] - a[1]).slice(0, 12), ms: r.ms, clip: !!useClip };
  }

  // 只找主角的位置（上傳的長方形照片用來決定裁切範圍）
  function focus(img) {
    const out = { main: null, faces: [] };
    try { if (det) out.main = pickMain(detect(img)); } catch (e) { console.warn(e); }
    try { if (face) for (const f of face.detect(img).detections || []) { const b = f.boundingBox, S = img.width; out.faces.push({ score: f.categories?.[0]?.score ?? 0, x: b.originX / S, y: b.originY / S, w: b.width / S, h: b.height / S }); } } catch (e) { console.warn(e); }
    return out;
  }

  root.SsAI = {
    async init(c, cb) {
      cfg = c; notify = cb || notify;
      nameToIdx = new Map(c.labelsEn.map((n, i) => [n, i]));
      await loadRuntime();   // 這一步失敗會往外丟，由呼叫端改用主執行緒
      await loadBase();
      if (c.pro !== false) await loadPro();
      return { ...st };
    },
    loadPro, state: () => ({ ...st }), sense, fuse, live, focus, resetLive() { prev = null; }, crop, params: P, clipProbs,
    recognize(img) { const r = sense(img), f = fuse(r); return { ...f, main: r.main, faces: r.faces, vec: r.vec, ms: r.ms, clip: !!r.clipFull }; },
  };
})(typeof self !== "undefined" ? self : window);
