// 像素怪獸：用程式畫出 7 屬性 × 10 種族 × 3 階段 = 210 種，加上 10 隻頭目
import { mulberry32, STAT_RANGES } from "./cardgen.js?v=12";

const N = 32;
// 調色盤索引：0 透明 1 外框 2 身體暗 3 身體 4 身體亮 5 副色暗 6 副色亮 7 點綴 8 點綴亮 9 白 10 黑 11 嘴
const PAL = {
  fire: ["#3b0d12", "#b52a1c", "#ef5a2a", "#ff9a4a", "#7a1f1a", "#ffd27a", "#ffc22e", "#fff2a8"],
  water: ["#0d1b3d", "#1f5fb8", "#3ca0ff", "#8fd6ff", "#2b7fa0", "#d8f3ff", "#5ce1e6", "#d6fbff"],
  wood: ["#10301a", "#2c7a3a", "#4cc35a", "#a6ec7c", "#7a5230", "#e2c08a", "#ff7fa8", "#ffd0de"],
  light: ["#4a3510", "#c9922e", "#ffd23f", "#fff0a0", "#d9b56a", "#fffbe8", "#ff9f43", "#ffe3b8"],
  dark: ["#150a26", "#3d2a6b", "#6b4bb8", "#a98bff", "#2a1a45", "#d8c8ff", "#ff5fa2", "#ffc0dc"],
  earth: ["#2b1a0e", "#7a5230", "#b98246", "#e2b878", "#5c5c66", "#b4b4c0", "#7ecb5a", "#c4f0a0"],
  wind: ["#12343a", "#3a9c98", "#7fdccc", "#d0fff2", "#8fb3c9", "#f2ffff", "#9fb4ff", "#e6ebff"],
};
const FIX = ["#ffffff", "#0b0b14", "#c2334d"];

class Px {
  constructor() { this.a = new Uint8Array(N * N); }
  set(x, y, c) { x = Math.round(x); y = Math.round(y); if (x >= 0 && y >= 0 && x < N && y < N) this.a[y * N + x] = c; }
  get(x, y) { return x >= 0 && y >= 0 && x < N && y < N ? this.a[y * N + x] : 0; }
  ell(cx, cy, rx, ry, c) { for (let y = Math.floor(cy - ry); y <= cy + ry; y++) for (let x = Math.floor(cx - rx); x <= cx + rx; x++) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) this.set(x, y, c); }
  rect(x, y, w, h, c) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.set(x + i, y + j, c); }
  line(x0, y0, x1, y1, c, w = 1) { const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1); for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; for (let a = 0; a < w; a++) for (let b = 0; b < w; b++) this.set(x + a, y + b, c); } }
  poly(p, c) {
    const ys = p.map(q => q[1]);
    for (let y = Math.floor(Math.min(...ys)); y <= Math.max(...ys); y++) {
      const xs = []; for (let i = 0; i < p.length; i++) { const [x1, y1] = p[i], [x2, y2] = p[(i + 1) % p.length]; if ((y1 <= y + 0.5 && y2 > y + 0.5) || (y2 <= y + 0.5 && y1 > y + 0.5)) xs.push(x1 + (y + 0.5 - y1) / (y2 - y1) * (x2 - x1)); }
      xs.sort((a, b) => a - b); for (let i = 0; i + 1 < xs.length; i += 2) for (let x = Math.ceil(xs[i] - 0.5); x <= xs[i + 1] - 0.5; x++) this.set(x, y, c);
    }
  }
  mirror() { for (let y = 0; y < N; y++) for (let x = 0; x < N / 2; x++) this.a[y * N + N - 1 - x] = this.a[y * N + x]; }
  // 依光源（左上）替身體上明暗
  shade(cx, cy, rx, ry) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (this.get(x, y) === 3) {
      const d = (x - cx) / rx * 0.55 + (y - cy) / ry * 0.85;
      if (d > 0.52) this.set(x, y, 2); else if (d < -0.5) this.set(x, y, 4);
    }
  }
  outline() {
    const s = this.a.slice(), g = (x, y) => (x >= 0 && y >= 0 && x < N && y < N ? s[y * N + x] : 0);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!g(x, y) && [g(x - 1, y), g(x + 1, y), g(x, y - 1), g(x, y + 1)].some(v => v > 1)) this.set(x, y, 1);
  }
}
const M = 15.5;
function eyes(p, y, dx, t, mood, big) {
  for (const s of [-1, 1]) {
    const x = Math.round(M + s * dx - 0.5);
    if (big) { p.rect(x - 1, y - 1, 3, 3, 9); p.rect(s < 0 ? x : x - 0, y, 2, 2, 10); p.set(x - 1, y - 1, 9); }
    else { p.rect(x, y - 1, 2, 3, 10); p.set(x, y - 1, 9); }
    if (mood && t > 0) { p.set(x + (s < 0 ? -1 : 2), y - 3, 1); p.set(x + (s < 0 ? 0 : 1), y - 2, 1); }   // 眉毛：越後期越兇
  }
}
function crown(p, x, y, w) { p.rect(x, y + 2, w, 2, 7); for (let i = 0; i < w; i += 2) { p.set(x + i, y + 1, 7); if (i % 4 === 0) p.set(x + i, y, 8); } p.set(x + (w >> 1), y + 3, 11); }

// 每個屬性的小裝飾（畫在頭頂附近）
function trim(p, el, x, y, t) {
  const s = t + 1;
  if (el === "fire") { for (const [dx, h] of [[-2, 2 + t], [0, 4 + t], [2, 2 + t]]) { p.line(x + dx, y, x + dx, y - h, 7); p.set(x + dx, y - 1, 8); } p.rect(x - 2, y, 5, 1, 7); }
  if (el === "water") { p.poly([[x - 1 - s, y + 1], [x + 0.5, y - 3 - s], [x + 2 + s, y + 1]], 7); p.line(x, y, x, y - 1 - t, 8); }
  if (el === "wood") { p.line(x, y, x, y - 2 - t, 5); p.ell(x - 2, y - 3 - t, 2, 1.2, 4); p.ell(x + 2, y - 3 - t, 2, 1.2, 3); if (t === 2) { p.ell(x, y - 6, 1.6, 1.6, 7); p.set(x, y - 6, 8); } }
  if (el === "light") { p.line(x - 3 - t, y - 4 - t, x + 3 + t, y - 4 - t, 8); p.set(x - 4 - t, y - 3 - t, 7); p.set(x + 4 + t, y - 3 - t, 7); p.line(x - 3 - t, y - 2 - t, x + 3 + t, y - 2 - t, 7); }
  if (el === "dark") for (const d of [-1, 1]) { p.line(x + d * (2 + t), y + 1, x + d * (3 + t), y - 2 - t, 7); p.set(x + d * (2 + t), y - 3 - t, 8); }
  if (el === "earth") { p.poly([[x - 3, y + 1], [x - 1, y - 2 - t], [x + 1, y + 1]], 6); p.poly([[x, y + 1], [x + 2, y - 1 - t], [x + 4, y + 1]], 5); }
  if (el === "wind") { p.line(x - 1, y, x + 1 + t, y - 2 - t, 8, 2); p.line(x + 2, y - 1, x + 4 + t, y - 1 - t, 7); p.set(x - 2, y - 2, 9); }
}

const DRAW = {
  slime(p, t, el, r) {
    const rx = [7.5, 10, 12.5][t], ry = [6.5, 8.5, 10][t], by = 27;
    p.ell(M, by - ry * 0.72, rx, ry, 3); p.rect(M - rx + 1, by - 3, rx * 2 - 1, 3, 3); for (let i = 0; i < rx; i += 3) p.set(M - rx + i, by, 3);
    p.shade(M, by - ry * 0.7, rx, ry); p.ell(M - rx * 0.45, by - ry * 1.25, rx * 0.22, ry * 0.16, 9);
    if (t > 0) { p.ell(M + rx * 0.55, by - 3, 1.5, 1, 4); p.ell(M - rx * 0.6, by - 2, 1.5, 1, 2); }
    trim(p, el, 16, by - ry * 1.68, t); eyes(p, Math.round(by - ry * 0.75), rx * 0.36, t, true, t === 2);
    p.rect(15, Math.round(by - ry * 0.4), t > 0 ? 3 : 2, 1 + (t > 0), 11); if (t === 2) crown(p, 11, by - ry * 1.72 - 3, 10);
  },
  beast(p, t, el, r) {
    const hr = [6, 7, 7.5][t], hy = [15, 13, 12][t], by = [23, 22, 21][t];
    for (const s of [-1, 1]) { const e = s * hr * 0.75; p.poly([[M + e - 2, hy - hr + 2], [M + e + s * 1.5, hy - hr - 3 - t], [M + e + 2, hy - hr + 3]], 3); p.set(M + e, hy - hr, 7); }
    p.ell(M, by, [5, 7, 8.5][t], [5, 6, 7][t], 3); for (const s of [-1, 1]) { p.rect(M + s * [3, 5, 6][t] - 1.5, by + 3, 3 + (t > 1), 28 - by - 3, 3); p.rect(M + s * [3, 5, 6][t] - 1.5, 27, 3 + (t > 1), 1, 6); }
    if (t > 0) { p.line(M + 8, by, 28, by - 6, 2, 2); p.ell(28, by - 7, 2, 2, 7); }
    if (t === 2) for (let a = 0; a < 14; a++) { const q = a / 14 * Math.PI * 2; p.ell(M + Math.cos(q) * (hr + 1.5), hy + Math.sin(q) * (hr + 1), 2.2, 2.2, a % 2 ? 7 : 5); }
    p.ell(M, hy, hr, hr * 0.92, 3); p.shade(M, hy + 4, hr + 3, hr + 7); p.ell(M, hy + hr * 0.42, hr * 0.5, hr * 0.36, 6); p.rect(15, hy + hr * 0.22, 2, 1, 10); p.set(15, hy + hr * 0.55, 11); p.set(16, hy + hr * 0.55, 11);
    trim(p, el, 16, hy - hr + 1, t); eyes(p, Math.round(hy - 1), hr * 0.45, t, true); if (t > 0) for (const s of [-1, 1]) p.set(M + s * 2, hy + hr * 0.75, 9);
  },
  bird(p, t, el, r) {
    const b = [6, 7.5, 8][t], cy = [20, 18, 18][t];
    for (const s of [-1, 1]) {
      if (t === 0) p.ell(M + s * (b + 0.5), cy + 1, 2.5, 4, 2);
      else { const L = t === 1 ? 6 : 8; p.poly([[M + s * (b - 2), cy - 2], [M + s * (b + L), cy - 7 - t * 3], [M + s * (b + L - 1), cy + 1], [M + s * (b - 2), cy + 5]], 3); for (let i = 0; i < 3; i++) p.line(M + s * (b + 1 + i * 2), cy - 3 - i * 1.5, M + s * (b + 1 + i * 2), cy + 2, i % 2 ? 7 : 2); }
      p.rect(M + s * 3 - 1, cy + b - 1, 2, 29 - cy - b, 7); p.rect(M + s * 3 - 2, 28, 4, 1, 7);
    }
    if (t > 0) for (const d of [-2, 0, 2]) p.line(M + d, cy + b - 1, M + d * 1.6, 29, d ? 2 : 7);
    p.ell(M, cy, b, b + 0.5, 3); p.ell(M, cy - b * 0.75, b * 0.72, b * 0.66, 3); p.shade(M, cy - 2, b + 2, b + 5); p.ell(M, cy + b * 0.35, b * 0.55, b * 0.55, 6);
    p.poly([[14, cy - b * 0.7], [18, cy - b * 0.7], [16, cy - b * 0.7 + 3 + t]], 7); trim(p, el, 16, cy - b * 1.35, t); eyes(p, Math.round(cy - b * 0.85), b * 0.42, t, true);
  },
  fish(p, t, el, r) {
    const rx = [7, 9, 10.5][t], ry = [5, 6.5, 7][t], cx = 14, cy = 17;
    p.poly([[cx + rx - 2, cy], [cx + rx + 5 + t, cy - 5 - t], [cx + rx + 4, cy], [cx + rx + 5 + t, cy + 5 + t]], 7);
    p.poly([[cx - 2, cy - ry + 1], [cx + 3 + t, cy - ry - 4 - t], [cx + 6, cy - ry + 3]], t ? 7 : 2); p.poly([[cx - 1, cy + ry - 1], [cx + 3, cy + ry + 3 + t], [cx + 5, cy + ry - 2]], 2);
    p.ell(cx, cy, rx, ry, 3); p.shade(cx, cy, rx, ry); for (let i = 0; i <= t + 1; i++) p.line(cx + 1 + i * 3, cy - ry * 0.6, cx + 1 + i * 3, cy + ry * 0.6, i % 2 ? 7 : 2);
    p.ell(cx - rx * 0.3, cy + ry * 0.55, rx * 0.5, ry * 0.3, 6); p.poly([[cx, cy + 1], [cx + 4 + t, cy + 4 + t], [cx + 1, cy + 5]], 7);
    p.ell(cx - rx * 0.5, cy - 1.5, 2.2, 2.2, 9); p.rect(cx - rx * 0.5 - 1, cy - 2, 2, 2, 10); p.rect(cx - rx + 1, cy + 2, 3, 1, 11);
    if (t === 2) { p.line(cx - rx * 0.4, cy - ry + 1, cx - rx * 0.4 - 3, cy - ry - 5, 8, 2); p.line(cx - rx, cy + 2, cx - rx - 3, cy + 6, 7); p.line(cx - rx, cy + 1, cx - rx - 3, cy - 1, 7); }
    else trim(p, el, cx - 2, cy - ry, 0); if (t === 0) { p.ell(4, 8, 1.2, 1.2, 8); p.ell(8, 5, 0.8, 0.8, 8); }
  },
  golem(p, t, el, r) {
    const w = [9, 12, 14][t], h = [8, 10, 11][t], top = 27 - h - [3, 4, 4][t], hw = [7, 8, 8][t], hh = [6, 6, 7][t];
    p.rect(16 - w / 2, top, w, h, 3); for (const s of [-1, 1]) { const ax = s < 0 ? 16 - w / 2 - [3, 4, 5][t] : 16 + w / 2; p.rect(ax, top + 1, [3, 4, 5][t], h - 1 + t, 3); p.rect(ax, top + h - 1 + t, [3, 4, 5][t], 2, 5); if (t > 0) p.rect(ax, top - 1, [3, 4, 5][t], 3, 5); p.rect(16 + (s < 0 ? -w / 2 + 1 : w / 2 - 4), 27 - 3, 3, 4, 5); }
    p.rect(16 - hw / 2, top - hh, hw, hh, 3); p.shade(16, 17, 12, 15);
    for (let i = 0; i < 5 + t * 3; i++) { const x = Math.floor(16 - w / 2 + r() * w), y = Math.floor(top + r() * h); if (p.get(x, y)) { p.set(x, y, 2); p.set(x + 1, y, 2); if (r() < 0.5) p.set(x + 1, y + 1, 2); } }
    p.rect(16 - 2, top + 3, 4, 3, 7); p.rect(16 - 1, top + 3, 2, 1, 8); if (t === 2) for (const s of [-1, 1]) { const x = s < 0 ? 16 - w / 2 - 3 : 16 + w / 2 + 2; p.poly([[x - 1, top], [x + 0.5, top - 5], [x + 2, top]], 7); p.set(x, top - 2, 8); }
    for (const s of [-1, 1]) { p.rect(16 + (s < 0 ? -3 : 1), top - hh + 2, 2, 2, 8); p.set(16 + (s < 0 ? -2 : 1), top - hh + 3, 7); } p.rect(14, top - 2, 4, 1, 10); trim(p, el, 16, top - hh, Math.min(t, 1));
  },
  ghost(p, t, el, r) {
    const rx = [6.5, 8.5, 10][t], cy = [14, 13, 13][t], ry = rx, bot = [25, 27, 29][t];
    p.ell(M, cy, rx, ry, 3); p.rect(Math.ceil(M - rx + 0.5), cy, Math.floor(rx * 2), bot - cy - 2, 3);
    for (let x = Math.ceil(M - rx + 0.5), i = 0; x < M + rx; x++, i++) { const h = [2, 3, 2, 0][i % 4]; for (let k = 0; k < h; k++) p.set(x, bot - 2 + k, 3); }
    p.shade(M, cy + 5, rx, ry + 8); for (const s of [-1, 1]) p.ell(M + s * (rx + 1), cy + 5 - t, 2 + t * 0.4, 1.6, 3);
    trim(p, el, 16, cy - ry + 1, t); const ey = Math.round(cy);
    for (const s of [-1, 1]) { p.ell(M + s * rx * 0.4, ey, 1.6 + t * 0.35, 2 + t * 0.3, 10); p.set(M + s * rx * 0.4 - 0.5, ey - 1, 8); } p.ell(M, ey + 5, 1.5 + t * 0.6, 1.2 + t * 0.5, 10); p.set(M, ey + 6, 11);
    if (t === 2) { p.line(27, cy + 2, 27, cy + 6, 5); p.rect(25, cy + 6, 5, 6, 7); p.rect(26, cy + 7, 3, 4, 8); p.rect(25, cy + 6, 5, 1, 5); } if (t > 0) { p.ell(4, 9, 1.4, 1.8, 7); p.set(4, 8, 8); }
  },
  plant(p, t, el, r) {
    const R = [5.5, 7, 7.5][t], cy = [22, 20, 19][t];
    for (const s of [-1, 1]) for (let i = 0; i <= t; i++) { const y = cy + 2 - i * 5; p.line(M + s * (R - 1), y, M + s * (R + 5), y - 3 - i, 2); p.ell(M + s * (R + 5), y - 4 - i, 3, 1.9, i % 2 ? 4 : 3); p.line(M + s * (R + 3), y - 4 - i, M + s * (R + 7), y - 4 - i, 2); }
    for (const d of [-4, 0, 4]) p.line(M + d * 0.6, cy + R - 1, M + d, 29, 5, 2);
    p.ell(M, cy, R, R, t === 2 ? 5 : 3); if (t === 2) { for (let i = 0; i < 6; i++) p.line(11 + i * 2, cy - 4 + (i % 2) * 2, 11 + i * 2, cy + 4, 2); p.ell(M, cy - R - 3, 11, 5.5, 3); p.ell(M - 5, cy - R - 6, 5, 3.6, 4); p.ell(M + 6, cy - R - 5, 4.5, 3.4, 2); for (let i = 0; i < 6; i++) p.ell(7 + r() * 18, cy - R - 7 + r() * 7, 1, 1, i % 2 ? 7 : 8); }
    else { p.shade(M, cy, R, R); const n = 5 + t * 2, fy = cy - R - 1 - t; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; p.ell(M + Math.cos(a) * (2.6 + t), fy + Math.sin(a) * (2 + t * 0.7), 1.7, 1.5, 7); } p.ell(M, fy, 1.6, 1.4, 8); }
    if (el !== "wood" && t < 2) trim(p, el, 16, cy - R - 4 - t * 2, 0); eyes(p, Math.round(cy), R * 0.42, t, true, t === 2); p.rect(15, cy + 3, 2 + (t > 0), 1 + (t > 1), 11);
  },
  bug(p, t, el, r) {
    const rx = [6.5, 8.5, 10][t], ry = [5.5, 7, 8][t], cy = 20;
    for (const s of [-1, 1]) { for (let i = 0; i < 3; i++) { const y = cy - 1 + i * 3; p.line(M + s * (rx - 1), y, M + s * (rx + 3 + t), y + 1 + i, 2); p.line(M + s * (rx + 3 + t), y + 1 + i, M + s * (rx + 4 + t), y + 4 + i, 2); } p.line(M + s * 2, cy - ry - 2, M + s * (5 + t), cy - ry - 6 - t, 2); p.ell(M + s * (5 + t), cy - ry - 7 - t, 1, 1, 7); }
    p.ell(M, cy - ry * 0.8, rx * 0.62, ry * 0.55, 2); p.ell(M, cy + 1, rx, ry, 3); p.shade(M, cy, rx, ry); p.line(16, cy - ry + 3, 16, cy + ry, 1);
    for (const s of [-1, 1]) for (let i = 0; i <= t; i++) p.ell(M + s * rx * (0.42 + (i % 2) * 0.12), cy - 1 + i * 3.4, 1.5, 1.4, i % 2 ? 8 : 7);
    if (t === 2) { p.poly([[14, cy - ry - 1], [16, cy - ry - 12], [18, cy - ry - 1]], 7); p.line(16, cy - ry - 9, 16, cy - ry - 2, 8); p.line(13, cy - ry - 8, 19, cy - ry - 8, 7); } else trim(p, el, 16, cy - ry - 2, 0); eyes(p, Math.round(cy - ry * 0.85), rx * 0.32, t, true);
  },
  dragon(p, t, el, r) {
    const b = [6, 7, 7.5][t], cy = [21, 21, 21][t], hy = [13, 11, 10][t], hr = [5.5, 6, 6][t];
    for (const s of [-1, 1]) { const L = [4, 7, 8][t], u = [3, 8, 13][t]; p.poly([[M + s * (b - 2), cy - 2], [M + s * (b + 1), cy - u], [M + s * (b + L), cy - u + 2], [M + s * (b + L), cy - 1], [M + s * (b + L * 0.6), cy - 3], [M + s * (b + 1), cy + 2]], 7); if (t > 0) { p.line(M + s * (b - 1), cy - 2, M + s * (b + 1), cy - u, 2); p.line(M + s * (b + 1), cy - u, M + s * (b + L), cy - u + 2, 2); } p.rect(M + s * 4 - 1.5, 26, 4, 3, 3); p.rect(M + s * 4 - 1.5, 28, 4, 1, 9); }
    p.line(M + b - 1, cy + 4, 27, 28, 3, 2); p.poly([[26, 28], [30, 24], [30, 29]], 7);
    p.ell(M, cy, b, b + 0.5, 3); p.ell(M, hy, hr, hr * 0.9, 3); p.shade(M, 16, 10, 14); p.ell(M, cy + 1.5, b * 0.55, b * 0.75, 6); for (let i = 0; i < 3; i++) p.line(M - 2, cy - 1 + i * 3, M + 3, cy - 1 + i * 3, 5);
    p.ell(M, hy + 2.5, hr * 0.62, hr * 0.42, 4); p.set(14, hy + 2, 10); p.set(17, hy + 2, 10); for (const s of [-1, 1]) { p.line(M + s * 3, hy - hr + 2, M + s * (4 + t * 1.5), hy - hr - 2 - t * 2, 8, t > 1 ? 2 : 1); }
    eyes(p, Math.round(hy - 1), hr * 0.5, t, true); if (t > 0) { p.set(13, hy + 5, 9); p.set(18, hy + 5, 9); } if (t === 2) for (const d of [-1, 0, 1]) p.ell(M + d * 3, hy - hr - (d ? 0 : 2), 1, 1.6, 7); else if (t === 0) trim(p, el, 16, hy - hr + 1, 0);
  },
  robot(p, t, el, r) {
    const w = [10, 12, 14][t], h = [8, 9, 10][t], hw = [10, 12, 12][t], hh = [7, 8, 8][t], top = 26 - h, hy = top - hh - 1;
    for (const s of [-1, 1]) { const ax = s < 0 ? 16 - w / 2 - 3 : 16 + w / 2; p.rect(ax, top + 1, 3, h - 3, 5); p.rect(ax - (t > 1 ? 1 : 0), top + h - 3, 3 + (t > 1 ? 2 : 0), 3, 3); if (t > 0) p.ell(ax + 1, top + 1, 2.4, 2.2, 3); p.rect(16 + (s < 0 ? -w / 2 + 1 : w / 2 - 4), 26, 3, 3, 5); }
    p.rect(16 - w / 2, top, w, h, 3); p.rect(15, top - 1, 2, 1, 5); p.rect(16 - hw / 2, hy, hw, hh, 3); p.shade(16, 16, 10, 13); p.rect(16 - hw / 2 + 1, hy + 2, hw - 2, hh - 4, 10);
    for (const s of [-1, 1]) { p.rect(16 + (s < 0 ? -4 : 2), hy + 3, 2, 2, 8); } p.rect(14, hy + hh - 3, 4, 1, 7);
    p.rect(16 - 3, top + 2, 6, 3, 5); for (let i = 0; i < 3; i++) p.set(14 + i * 2, top + 3, i % 2 ? 7 : 8); if (t > 0) p.rect(16 - w / 2 + 1, top + h - 2, w - 2, 1, 7);
    p.line(16, hy - 1, 16, hy - 3 - t, 5); p.ell(16, hy - 4 - t, 1.3, 1.3, 7); if (t === 2) for (const s of [-1, 1]) { const x = s < 0 ? 16 - w / 2 - 3 : 16 + w / 2 + 1; p.rect(x, top - 5, 2, 5, 5); p.rect(x, top - 6, 2, 1, 7); }
  },
};

export const FAMILIES = {
  slime: { zh: "史萊姆", names: ["咕嚕凍", "史萊姆", "史萊姆王"], lore: ["軟綿綿的身體能擠進任何縫隙，最喜歡滾來滾去。", "吃下什麼就會變成什麼顏色，心情好時會彈得很高。", "無數史萊姆合體而成的王者，皇冠其實也是牠的一部分。"] },
  beast: { zh: "野獸", names: ["絨毛仔", "利爪獸", "鬃毛獅王"], lore: ["毛茸茸的幼獸，對什麼都很好奇，常常追著自己的尾巴跑。", "嗅覺敏銳的獵手，一旦鎖定目標就不會放棄。", "百獸臣服的霸主，鬃毛會隨著情緒發光。"] },
  bird: { zh: "飛鳥", names: ["啾啾", "疾羽鳥", "天翼凰"], lore: ["還不太會飛的雛鳥，叫聲能讓人心情變好。", "飛行速度快到只看得見殘影，羽毛像刀刃一樣銳利。", "傳說只在黎明時分現身，看見牠的人會獲得一整年的好運。"] },
  fish: { zh: "水棲", names: ["泡泡魚", "刃鰭魚", "淵海龍魚"], lore: ["吐出的泡泡裡藏著小小的祕密。", "背鰭鋒利得能劃開水流，喜歡逆流而上。", "棲息在最深的水域，鬍鬚能感應到千里外的動靜。"] },
  golem: { zh: "魔像", names: ["小石偶", "魔像兵", "巨岩魔像"], lore: ["由散落的石塊拼成，走路時會掉幾顆小石頭。", "忠心守護遺跡的士兵，胸口的核心永不熄滅。", "沉睡千年的巨人，每走一步大地都會震動。"] },
  ghost: { zh: "幽靈", names: ["飄飄", "幽影", "冥燈王"], lore: ["很怕寂寞的小幽靈，會默默跟在人後面。", "能穿過任何牆壁，最喜歡在半夜惡作劇。", "提著永不熄滅的燈籠，為迷路的靈魂指引方向。"] },
  plant: { zh: "植怪", names: ["芽芽", "藤蔓怪", "古樹長老"], lore: ["頭上的花會跟著太陽轉，每天都要喝很多水。", "藤蔓比鋼索還堅韌，生氣時花瓣會變色。", "活了上千年的大樹，記得森林裡發生過的每一件事。"] },
  bug: { zh: "蟲甲", names: ["滾滾蟲", "鎧甲蟲", "帝王甲蟲"], lore: ["遇到危險就縮成一顆球滾走。", "外殼硬得像盔甲，能推動比自己重百倍的東西。", "頭上的巨角是王者的證明，振翅聲像打雷一樣。"] },
  dragon: { zh: "龍", names: ["龍寶寶", "飛龍", "太古龍"], lore: ["剛破殼的小龍，打噴嚏時會噴出小火花。", "雙翼展開能遮住半片天空，性格高傲。", "見證過世界誕生的古老存在，據說牠的鱗片能實現願望。"] },
  robot: { zh: "機械", names: ["齒輪仔", "機兵", "鋼鐵巨神"], lore: ["用廢棄零件組成的小機器人，電池只能撐半天。", "精準執行每一道指令，偶爾會偷偷學人類跳舞。", "失落文明的最終兵器，啟動時整座城市的燈都會閃爍。"] },
};
const PREFIX = {
  fire: ["火苗", "烈焰", "熔岩"], water: ["水珠", "怒濤", "深海"], wood: ["嫩葉", "翠林", "萬木"], light: ["微光", "閃耀", "聖輝"],
  dark: ["暗影", "幽冥", "深淵"], earth: ["沙土", "岩石", "大地"], wind: ["微風", "疾風", "颶風"],
};
const FAM_KEYS = Object.keys(FAMILIES), EL_KEYS = Object.keys(PREFIX);
const STAGE_RARITY = [["N", "N", "R"], ["R", "SR", "SR"], ["SSR", "SSR", "UR"]];

export const MONSTERS = [];
FAM_KEYS.forEach((f, fi) => EL_KEYS.forEach((el, ei) => [0, 1, 2].forEach(t => {
  const top = f === "dragon" || f === "golem", rarity = STAGE_RARITY[t][top ? 2 : (fi + ei) % 2];
  MONSTERS.push({ id: `${f}_${el}_${t}`, no: MONSTERS.length + 1, family: f, element: el, stage: t, rarity, name: PREFIX[el][t] + FAMILIES[f].names[t], lore: FAMILIES[f].lore[t] });
})));
// 十個章節的頭目
export const BOSSES = [
  ["森之守護者", "plant", "wood", "light", "守護新手草原的古老神木，只認同真正愛護自然的冒險者。"],
  ["潮汐女王", "fish", "water", "light", "掌管海灣潮起潮落的女王，珍珠是她最喜歡的禮物。"],
  ["熔心巨獸", "beast", "fire", "earth", "心臟是一顆永不冷卻的熔岩，怒吼會讓火山噴發。"],
  ["裂空鵬王", "bird", "wind", "light", "展翅便能颳起颶風，峽谷就是牠一爪劃開的。"],
  ["遺跡守望者", "golem", "earth", "light", "沉默地守著失落的寶藏，已經等待了一萬年。"],
  ["霓虹霸主", "robot", "light", "dark", "由整座城市的招牌組成，靠著人們的目光充電。"],
  ["夢魘燈籠", "ghost", "dark", "fire", "收集迷路旅人的夢境，燈光越亮代表夢越甜。"],
  ["終焉機神", "robot", "earth", "fire", "機械工廠的最高傑作，也是唯一一台會作夢的機器。"],
  ["星辰古龍", "dragon", "light", "dark", "鱗片上刻著所有星座，每眨一次眼就有一顆流星墜落。"],
  ["混沌像素王", "slime", "dark", "wind", "由無數壞掉的像素聚集而成，想把整個世界變成馬賽克。"],
].map(([name, family, element, alt, lore], i) => ({ id: "boss_" + i, no: 211 + i, family, element, alt, stage: 2, boss: true, rarity: "UR", name, lore }));
export const ALL_MONSTERS = [...MONSTERS, ...BOSSES];
const BY_ID = new Map(ALL_MONSTERS.map(m => [m.id, m]));
export const monsterById = id => BY_ID.get(id);

function hash(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
// 產生像素索引圖（32×32）
export function monsterGrid(m) {
  const p = new Px(), r = mulberry32(hash(m.id));
  DRAW[m.family](p, m.stage, m.boss ? "none" : m.element, r);
  if (m.boss) {
    const at = { plant: [11, 1], fish: [5, 5], beast: [11, 0], bird: [11, 1], golem: [11, 1], robot: [11, 0], ghost: [11, 0], dragon: [11, 0] }[m.family];
    if (at) crown(p, at[0], at[1], 10);
    if (m.id === "boss_9") {   // 混沌像素王：錯位的橫條與散落的方塊
      for (const [y, d] of [[17, 3], [18, 3], [22, -3], [25, 2]]) { const row = p.a.slice(y * N, y * N + N); for (let x = 0; x < N; x++) p.a[y * N + x] = row[(x - d + N) % N]; }
      for (let k = 0; k < 16; k++) { const x = 1 + Math.floor(r() * 28), y = 2 + Math.floor(r() * 26), c = [7, 8, 5, 9][k % 4]; p.rect(x, y, 1 + (k % 3 > 0), 1 + (k % 4 === 0), c); }
    }
    p.outline();
    // 頭目專屬的發光外框
    const s = p.a.slice(), g = (x, y) => (x >= 0 && y >= 0 && x < N && y < N ? s[y * N + x] : 0);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!g(x, y) && (g(x - 1, y) === 1 || g(x + 1, y) === 1 || g(x, y - 1) === 1 || g(x, y + 1) === 1)) p.set(x, y, (x + y) % 3 ? 7 : 8);
    return p.a;
  }
  p.outline(); return p.a;
}
const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
export function monsterPalette(m) { const a = [...PAL[m.element]], b = m.alt && PAL[m.alt]; if (b) { a[4] = b[1]; a[5] = b[3]; a[6] = b[2]; a[7] = b[7]; } return [...a, ...FIX].map(rgb); }

const cache = new Map();
// 怪獸圖（PNG dataURL）；shiny 為異色版，bg 為 true 時附上底色（卡片用）
export function monsterPx(id, { shiny = false, bg = false } = {}) {
  const key = id + (shiny ? "*" : "") + (bg ? "b" : ""); if (cache.has(key)) return cache.get(key);
  const m = BY_ID.get(id); if (!m) return "";
  const g = monsterGrid(m), pal = monsterPalette(m), c = document.createElement("canvas"); c.width = c.height = N;
  const x = c.getContext("2d"), im = x.createImageData(N, N), base = rgb(PAL[m.element][0]), lit = rgb(PAL[m.element][1]);
  for (let i = 0; i < N * N; i++) {
    let q; if (g[i]) { q = pal[g[i] - 1]; if (shiny && g[i] < 9) q = [q[2], q[0], q[1]]; }
    else if (bg) { const y = i / N | 0, X = i % N, d = Math.hypot(X - 15.5, y - 15.5) / 22, k = Math.max(0, 0.55 - d * 0.55) + (((X + y) & 3) === 0 ? 0.04 : 0); q = base.map((v, j) => Math.round(v * 0.75 + (lit[j] - v * 0.75) * k)); }
    else continue;
    im.data[i * 4] = q[0]; im.data[i * 4 + 1] = q[1]; im.data[i * 4 + 2] = q[2]; im.data[i * 4 + 3] = 255;
  }
  x.putImageData(im, 0, 0); const u = c.toDataURL("image/png"); cache.set(key, u); return u;
}

// 固定能力值（同一種怪獸的卡片基礎值相近，仍有個體差異）
export function monsterStats(m, rng = mulberry32(hash(m.id) ^ 77)) {
  const [lo, hi] = STAT_RANGES[m.rarity], bias = { slime: [0, 0.2, 0], beast: [0.25, 0, 0.1], bird: [0.1, -0.1, 0.35], fish: [0.1, 0.05, 0.15], golem: [0.1, 0.4, -0.35], ghost: [0.15, -0.05, 0.2], plant: [-0.05, 0.25, -0.05], bug: [0.1, 0.2, 0], dragon: [0.3, 0.2, 0.1], robot: [0.2, 0.2, -0.1] }[m.family];
  const s = i => Math.round(lo + (hi - lo) * Math.min(1, Math.max(0, 0.32 + bias[i] + rng() * 0.36))) * (m.boss ? 1.1 : 1);
  return { atk: Math.round(s(0)), def: Math.round(s(1)), spd: Math.round(s(2)) };
}
export function makeMonsterCard(id, date, { shiny = false, from = "" } = {}) {
  const m = BY_ID.get(id), rng = mulberry32((hash(id) ^ date.getTime()) >>> 0);
  return {
    name: m.name, rarity: m.rarity, cat: "monster", monster: id, element: m.element, size: N, palette: "monster", shiny, face: null, color: "",
    label: { zh: m.name, en: "", index: -1, score: 0 }, guesses: [], seed: (rng() * 4294967296) >>> 0, stats: monsterStats(m, rng), desc: m.lore, reasons: from ? [from] : [], tod: "",
  };
}
