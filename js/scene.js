// 冒險場景背景：每一章一種像素風景（程式即時繪製，160×146）
import { CHAPTERS } from "./adventure.js?v=13";
import { mulberry32 } from "./cardgen.js?v=13";
export const SW = 160, SH = 146;
const rgb = h => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a, b, t) => { const p = rgb(a), q = rgb(b); return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * t)).join(",")})`; };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function drawScene(cv, chapter, seed = 1) {
  const ch = CHAPTERS[chapter % CHAPTERS.length]; cv.width = SW; cv.height = SH;
  const x = cv.getContext("2d"), r = mulberry32(4242 + chapter * 99 + seed), H = 82;   // H：地平線
  const box = (a, b, w, h, c) => { x.fillStyle = c; x.fillRect(Math.round(a), Math.round(b), Math.round(w), Math.round(h)); };
  // 天空：兩色用網點漸層
  for (let j = 0; j < H; j++) for (let i = 0; i < SW; i++) { const t = Math.floor((j / H) * 6 + BAYER[(j & 3) * 4 + (i & 3)] / 16) / 6; x.fillStyle = mix(ch.sky[0], ch.sky[1], Math.min(1, t)); x.fillRect(i, j, 1, 1); }
  const [G, D] = ch.ground, dark = mix(D, "#000000", 0.25), light = mix(G, "#ffffff", 0.18);
  const disc = (cx, cy, R, c) => { x.fillStyle = c; for (let j = -R; j <= R; j++) { const w = Math.floor(Math.sqrt(R * R - j * j + R * 0.8)); x.fillRect(cx - w, cy + j, w * 2 + 1, 1); } };
  const cloud = (cx, cy, s, c) => { box(cx, cy, 14 * s, 3 * s, c); box(cx + 3 * s, cy - 2 * s, 8 * s, 2 * s, c); box(cx - 3 * s, cy + s, 20 * s, 2 * s, c); };
  const hill = (base, amp, len, c, off = 0) => { x.fillStyle = c; for (let i = 0; i < SW; i++) { const h = Math.round(amp * (0.6 + 0.4 * Math.sin((i + off) / len) + 0.25 * Math.sin((i + off) / (len * 0.37)))); x.fillRect(i, base - h, 1, h); } };
  const peak = (cx, w, h, c, cap) => { for (let j = 0; j < h; j++) { const q = Math.round((j / h) * w / 2); box(cx - q, H - h + j, q * 2 + 1, 1, cap && j < h * 0.3 + (r() * 2) ? cap : c); } };
  const D_ = {
    tree() { disc(130, 16, 8, "#fff3b0"); cloud(20, 14, 1, "#ffffff"); cloud(78, 24, 1, "#eaf8ff"); hill(H, 16, 19, "#7cc47a"); hill(H, 9, 13, "#5fae62", 40); for (let i = 0; i < 9; i++) { const a = 6 + i * 18 + r() * 8, h = 12 + r() * 8; box(a, H - 5, 2, 6, "#6b4a2b"); box(a - 5, H - 5 - h * 0.7, 12, h * 0.55, "#2f7d3e"); box(a - 3, H - 5 - h, 8, h * 0.5, "#3f9a4c"); } },
    wave() { disc(34, 18, 9, "#fff0a8"); cloud(92, 12, 1, "#ffffff"); cloud(120, 26, 1, "#eaf8ff"); box(0, 50, SW, H - 50, "#2f86c9"); for (let j = 53; j < H; j += 4) for (let i = (j * 7) % 11; i < SW; i += 13 + (j % 5)) box(i, j, 5 + (j % 3), 1, "#8fd6f5"); box(112, 44, 26, 7, "#4f9a5a"); box(118, 40, 12, 5, "#5fb06a"); box(0, H - 2, SW, 2, "#eaf8ff"); },
    lava() { peak(112, 86, 52, "#3a1a1e", null); box(104, H - 52, 17, 3, "#ff8a3d"); for (let j = 0; j < 46; j++) box(110 + Math.sin(j / 5) * 3, H - 50 + j, 3 + (j > 30 ? 2 : 0), 1, j % 3 ? "#ff6a2a" : "#ffc83d"); peak(30, 70, 34, "#2c1418", null); for (let i = 0; i < 26; i++) box(r() * SW, r() * H, 1, 1, r() < 0.5 ? "#ffc83d" : "#ff6a3d"); cloud(98, 7, 1, "#6b3036"); },
    rock() { cloud(16, 12, 1, "#ffffff"); cloud(96, 20, 1, "#f4fffb"); for (const [a, w, h, c] of [[6, 26, 44, "#b98e68"], [48, 16, 30, "#c79c74"], [104, 34, 50, "#b28661"], [146, 20, 34, "#c49a72"]]) { box(a, H - h, w, h, c); box(a - 2, H - h, w + 4, 4, "#d8b48c"); for (let j = H - h + 8; j < H; j += 7) box(a, j, w, 1, "#94704f"); } for (let i = 0; i < 7; i++) box(20 + i * 20, 20 + ((i * 13) % 26), 12, 1, "#ffffff"); },
    pillar() { disc(80, 20, 11, "#fff0b8"); hill(H, 12, 24, "#b98f55"); for (const [a, h] of [[14, 36], [40, 24], [112, 40], [138, 30]]) { box(a, H - h, 9, h, "#e0c48a"); box(a - 2, H - h, 13, 3, "#f0dca8"); box(a - 2, H - 3, 13, 3, "#c9a86a"); box(a + 2, H - h + 4, 1, h - 7, "#b8975a"); box(a + 6, H - h + 4, 1, h - 7, "#b8975a"); } box(10, H - 40, 17, 4, "#d0b174"); },
    city() { disc(128, 16, 7, "#ffd9f0"); for (let i = 0; i < 30; i++) box(r() * SW, r() * 30, 1, 1, "#d8c8ff"); for (let a = 0, i = 0; a < SW; i++) { const w = 10 + r() * 12, h = 18 + r() * 38, c = ["#2b2360", "#3a2b78", "#241c52"][i % 3]; box(a, H - h, w, h, c); for (let j = H - h + 3; j < H - 3; j += 4) for (let k = a + 2; k < a + w - 2; k += 3) if (r() < 0.45) box(k, j, 1, 2, ["#ffe27a", "#5ce1e6", "#ff6fd8"][Math.floor(r() * 3)]); if (r() < 0.3) box(a + 2, H - h - 5, w - 4, 4, r() < 0.5 ? "#ff5fa2" : "#5ce1e6"); a += w; } },
    dead() { disc(36, 20, 10, "#e8e0ff"); disc(40, 17, 9, mix(ch.sky[0], ch.sky[1], 0.3)); for (let i = 0; i < 7; i++) { const a = 8 + i * 23 + r() * 8, h = 28 + r() * 18; box(a, H - h, 3, h, "#171024"); for (let b = 0; b < 4; b++) { const y = H - h + 3 + b * 7, dir = b % 2 ? 1 : -1; for (let q = 0; q < 7; q++) box(a + 1 + dir * q, y - q * 0.6, 2, 1, "#171024"); } } for (let j = 62; j < H; j += 5) box(0, j, SW, 2, "rgba(180,170,220,.12)"); box(18, 58, 2, 2, "#ffe27a"); box(22, 58, 2, 2, "#ffe27a"); },
    gear() { for (let i = 0; i < 6; i++) box(i * 28, 0, 14, H, i % 2 ? "#3a4450" : "#343e4a"); const gear = (cx, cy, R, c) => { disc(cx, cy, R, c); for (let k = 0; k < 8; k++) box(cx + Math.cos(k * Math.PI / 4) * (R + 2) - 1, cy + Math.sin(k * Math.PI / 4) * (R + 2) - 1, 4, 4, c); disc(cx, cy, Math.round(R * 0.4), "#2c3440"); }; gear(34, 26, 13, "#7d8896"); gear(60, 42, 8, "#a08a5a"); gear(126, 28, 15, "#6b7683"); box(0, 66, SW, 6, "#8a94a0"); box(0, 68, SW, 1, "#5a6470"); for (let i = 8; i < SW; i += 22) box(i, 64, 5, 10, "#9aa4b0"); for (let i = 0; i < SW; i += 12) { box(i, H - 4, 6, 4, "#ffc83d"); box(i + 6, H - 4, 6, 4, "#22262c"); } },
    star() { for (let i = 0; i < 90; i++) box(r() * SW, r() * H, 1, 1, ["#ffffff", "#b9c4ff", "#ffe27a"][Math.floor(r() * 3)]); for (let i = 0; i < 60; i++) { const a = i / 60 * SW; box(a, 34 - Math.sin(a / 50) * 14 + (r() - 0.5) * 10, 2, 1, "#6a70c0"); } for (const [a, h] of [[16, 34], [132, 34]]) { box(a, H - h, 10, h, "#8a90d0"); box(a - 3, H - h, 16, 4, "#b9c0f0"); box(a - 3, H - 4, 16, 4, "#6a70b0"); box(a + 3, H - h + 5, 1, h - 10, "#6a70b0"); } box(60, 66, 40, 4, "#7a80c0"); box(66, 70, 28, 3, "#5a60a0"); disc(80, 20, 8, "#ffe9a8"); disc(80, 20, 5, "#ffffff"); },
    glitch() { for (let i = 0; i < 70; i++) { const s = 2 + Math.floor(r() * 7); box(r() * SW, r() * H, s * (1 + Math.floor(r() * 3)), s, ["#ff2e88", "#5ce1e6", "#2b1140", "#ffc83d", "#12061e", "#8f2fff"][Math.floor(r() * 6)]); } for (let j = 0; j < H; j += 3) box(0, j, SW, 1, "rgba(0,0,0,.25)"); disc(80, 30, 17, "#12061e"); disc(80, 30, 13, "#ff2e88"); disc(80, 30, 8, "#ffffff"); box(60, 28, 40, 3, "#12061e"); },
  };
  D_[ch.deco]();
  // 地面：近處顏色較深、有顆粒
  for (let j = H; j < SH; j++) for (let i = 0; i < SW; i++) { const t = Math.floor(((j - H) / (SH - H)) * 4 + BAYER[(j & 3) * 4 + (i & 3)] / 16) / 4; x.fillStyle = mix(G, D, Math.min(1, t)); x.fillRect(i, j, 1, 1); }
  box(0, H, SW, 1, light);
  for (let i = 0; i < 64; i++) { const j = H + 3 + r() * (SH - H - 5); box(r() * SW, j, 2 + (j - H) / 12, 1, r() < 0.5 ? dark : light); }
  // 兩個站台
  const pad = (cx, cy, w) => { for (let j = -4; j <= 4; j++) { const q = Math.round(w * Math.sqrt(1 - (j / 4.6) ** 2)); box(cx - q, cy + j, q * 2, 1, j < -1 ? light : j > 2 ? dark : mix(G, "#ffffff", 0.08)); } };
  pad(116, H + 13, 30); pad(42, SH - 14, 34);
  return cv;
}
// 章節橫幅（只取上半部）
const urls = new Map();
export function sceneURL(chapter) { if (!urls.has(chapter)) urls.set(chapter, drawScene(document.createElement("canvas"), chapter).toDataURL("image/png")); return urls.get(chapter); }
