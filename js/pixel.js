// 像素化、調色盤減色、抖動與影像分析

export const PALETTES = [
  { id: "auto16", name: "自動16色", auto: 16 },
  { id: "auto8", name: "自動8色", auto: 8 },
  { id: "sweetie", name: "Sweetie", colors: ["#1a1c2c","#5d275d","#b13e53","#ef7d57","#ffcd75","#a7f070","#38b764","#257179","#29366f","#3b5dc9","#41a6f6","#73eff7","#f4f4f4","#94b0c2","#566c86","#333c57"] },
  { id: "pico8", name: "PICO-8", colors: ["#000000","#1d2b53","#7e2553","#008751","#ab5236","#5f574f","#c2c3c7","#fff1e8","#ff004d","#ffa300","#ffec27","#00e436","#29adff","#83769c","#ff77a8","#ffccaa"] },
  { id: "gameboy", name: "Game Boy", colors: ["#0f380f","#306230","#8bac0f","#9bbc0f"] },
  { id: "sepia", name: "復古棕", colors: ["#2b1d14","#6b4a2b","#c08a52","#f3dcb0"] },
  { id: "mono", name: "黑白", colors: ["#000000","#ffffff"] },
  { id: "none", name: "原色", none: true },
];

export const SIZES = [32, 48, 64, 96, 128];

export function hexToRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export function rgbToHex([r, g, b]) {
  return "#" + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}
for (const p of PALETTES) if (p.colors) p.rgb = p.colors.map(hexToRgb);

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(v => v / 16 - 0.5);

// 把 source 的正方形裁切區縮成 n×n（盒狀平均，比瀏覽器內建縮圖更乾淨）
export function sampleSquare(source, sx, sy, size, n, mirror, work, oversample = 8, maxM = 768) {
  const f = Math.max(1, Math.min(oversample, Math.floor(maxM / n)));
  const m = n * f;
  work.width = m; work.height = m;
  const wctx = work.getContext("2d", { willReadFrequently: true });
  wctx.imageSmoothingEnabled = true;
  wctx.imageSmoothingQuality = "high";
  wctx.save();
  if (mirror) { wctx.translate(m, 0); wctx.scale(-1, 1); }
  wctx.drawImage(source, sx, sy, size, size, 0, 0, m, m);
  wctx.restore();
  const src = wctx.getImageData(0, 0, m, m).data;
  const out = new ImageData(n, n);
  const d = out.data;
  const area = f * f;
  for (let by = 0; by < n; by++) {
    for (let bx = 0; bx < n; bx++) {
      let r = 0, g = 0, b = 0;
      for (let y = by * f; y < (by + 1) * f; y++) {
        let i = (y * m + bx * f) * 4;
        for (let x = 0; x < f; x++, i += 4) { r += src[i]; g += src[i + 1]; b += src[i + 2]; }
      }
      const o = (by * n + bx) * 4;
      d[o] = r / area; d[o + 1] = g / area; d[o + 2] = b / area; d[o + 3] = 255;
    }
  }
  return out;
}

// 輕微提高飽和度與對比，讓像素畫更有精神
export function enhance(img, sat = 1.18, con = 1.08) {
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    d[i] = (l + (r - l) * sat - 128) * con + 128;
    d[i + 1] = (l + (g - l) * sat - 128) * con + 128;
    d[i + 2] = (l + (b - l) * sat - 128) * con + 128;
  }
  return img;
}

// Median cut：從影像萃取 k 色調色盤
export function medianCut(img, k) {
  const d = img.data;
  const px = [];
  // 高解析度時抽樣取色，避免即時預覽卡頓
  const step = Math.max(1, Math.ceil(d.length / 4 / 4096)) * 4;
  for (let i = 0; i < d.length; i += step) px.push([d[i], d[i + 1], d[i + 2]]);
  let boxes = [px];
  while (boxes.length < k) {
    let bi = -1, best = -1, ch = 0;
    boxes.forEach((box, idx) => {
      if (box.length < 2) return;
      for (let c = 0; c < 3; c++) {
        let lo = 255, hi = 0;
        for (const p of box) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; }
        const score = (hi - lo) * Math.sqrt(box.length);
        if (score > best) { best = score; bi = idx; ch = c; }
      }
    });
    if (bi < 0 || best <= 0) break;
    const box = boxes[bi].sort((a, b) => a[ch] - b[ch]);
    const mid = box.length >> 1;
    boxes.splice(bi, 1, box.slice(0, mid), box.slice(mid));
  }
  return boxes.filter(b => b.length).map(box => {
    let r = 0, g = 0, b = 0;
    for (const p of box) { r += p[0]; g += p[1]; b += p[2]; }
    return [Math.round(r / box.length), Math.round(g / box.length), Math.round(b / box.length)];
  });
}

function nearest(pal, r, g, b) {
  let bi = 0, bd = Infinity;
  for (let j = 0; j < pal.length; j++) {
    const p = pal[j];
    const dr = r - p[0], dg = g - p[1], db = b - p[2];
    const dist = 2 * dr * dr + 4 * dg * dg + 3 * db * db;
    if (dist < bd) { bd = dist; bi = j; }
  }
  return bi;
}

// 依調色盤減色（可選 Bayer 有序抖動）
export function quantize(img, pal, dither) {
  const d = img.data, n = img.width;
  const spread = dither ? 150 / Math.sqrt(pal.length) : 0;
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    let r = d[i], g = d[i + 1], b = d[i + 2];
    if (spread) {
      const t = BAYER4[((p / n | 0) & 3) * 4 + ((p % n) & 3)] * spread;
      r += t; g += t; b += t;
    }
    const c = pal[nearest(pal, r, g, b)];
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2];
  }
  return img;
}

export function paletteFor(palDef, img) {
  if (palDef.none) return null;
  if (palDef.auto) return medianCut(img, palDef.auto);
  return palDef.rgb;
}

// ---- 影像分析：給屬性、稀有度、數值使用 ----
export function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const l = (max + min) / 2;
  let h = 0, s = 0;
  if (max !== min) {
    const dd = max - min;
    s = l > 0.5 ? dd / (2 - max - min) : dd / (max + min);
    if (max === r) h = (g - b) / dd + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / dd + 2;
    else h = (r - g) / dd + 4;
    h *= 60;
  }
  return [h, s, l];
}

export function analyze(img) {
  const d = img.data, n = img.width;
  let sumL = 0, sumL2 = 0, sumS = 0, warm = 0, edges = 0;
  let rg = [], yb = [];
  const hueBins = new Float32Array(12);
  const colorSet = new Set();
  const lum = new Float32Array(n * n);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    const r = d[i], g = d[i + 1], b = d[i + 2];
    const [h, s, l] = rgbToHsl(r, g, b);
    lum[p] = l;
    sumL += l; sumL2 += l * l; sumS += s;
    const w = s * (1 - Math.abs(l - 0.5) * 2);
    hueBins[Math.floor(h / 30) % 12] += w;
    if ((h < 60 || h > 330) && s > 0.25) warm++;
    rg.push(r - g); yb.push(0.5 * (r + g) - b);
    colorSet.add((r >> 4) << 8 | (g >> 4) << 4 | (b >> 4));
  }
  const N = n * n;
  for (let y = 0; y < n; y++) for (let x = 0; x < n - 1; x++) {
    if (Math.abs(lum[y * n + x] - lum[y * n + x + 1]) > 0.12) edges++;
  }
  const mean = a => a.reduce((s, v) => s + v, 0) / a.length;
  const std = a => { const m = mean(a); return Math.sqrt(mean(a.map(v => (v - m) ** 2))); };
  const colorfulness = Math.hypot(std(rg), std(yb)) + 0.3 * Math.hypot(mean(rg), mean(yb));
  const bright = sumL / N;
  const contrast = Math.sqrt(Math.max(0, sumL2 / N - bright * bright));
  let domHue = 0, domW = 0, totalW = 0;
  hueBins.forEach((w, i) => { totalW += w; if (w > domW) { domW = w; domHue = i * 30 + 15; } });
  // 主色：取出現最多的色（以 4-bit 量化分桶）
  const counts = new Map();
  for (let i = 0; i < d.length; i += 4) {
    const key = (d[i] >> 5) << 6 | (d[i + 1] >> 5) << 3 | (d[i + 2] >> 5);
    const e = counts.get(key) || { c: 0, r: 0, g: 0, b: 0 };
    e.c++; e.r += d[i]; e.g += d[i + 1]; e.b += d[i + 2];
    counts.set(key, e);
  }
  const top = [...counts.values()].sort((a, b) => b.c - a.c).slice(0, 3).map(e => [e.r / e.c | 0, e.g / e.c | 0, e.b / e.c | 0]);
  return {
    bright, contrast, sat: sumS / N, warm: warm / N,
    colorfulness, edges: edges / (n * (n - 1)),
    hue: domHue, hueStrength: totalW / N,
    colors: colorSet.size, dominant: top,
  };
}

export function colorName([r, g, b]) {
  const [h, s, l] = rgbToHsl(r, g, b);
  if (l < 0.13) return "黑";
  if (l > 0.9 && s < 0.5) return "白";
  if (s < 0.15) return l > 0.6 ? "銀灰" : "灰";
  if (h < 15 || h >= 345) return l < 0.35 ? "暗紅" : "紅";
  if (h < 40) return l < 0.42 ? "棕" : "橘";
  if (h < 65) return l < 0.35 ? "褐" : "金黃";
  if (h < 90) return "黃綠";
  if (h < 160) return "綠";
  if (h < 195) return "青";
  if (h < 250) return "藍";
  if (h < 290) return "紫";
  return "粉紅";
}

export function imageDataToDataURL(img) {
  const c = document.createElement("canvas");
  c.width = img.width; c.height = img.height;
  c.getContext("2d").putImageData(img, 0, 0);
  return c.toDataURL("image/png");
}

// FNV-1a 雜湊，當亂數種子用
export function hashImage(img) {
  let h = 2166136261;
  const d = img.data;
  for (let i = 0; i < d.length; i += 7) { h ^= d[i]; h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// 異色卡：整張圖色相旋轉（調色盤一起變色，仍維持減色效果）
export function hueShift(img, deg) {
  const d = img.data;
  const cache = new Map();
  for (let i = 0; i < d.length; i += 4) {
    const key = (d[i] << 16) | (d[i + 1] << 8) | d[i + 2];
    let c = cache.get(key);
    if (!c) {
      const [h, s, l] = rgbToHsl(d[i], d[i + 1], d[i + 2]);
      c = hslToRgb((h + deg) % 360, Math.min(1, s * 1.1), l);
      cache.set(key, c);
    }
    d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2];
  }
  return img;
}
export function hslToRgb(h, s, l) {
  const k = n => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}
