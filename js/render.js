// 把卡片資料畫成 600×900（實際 2 倍解析度）的像素風卡片
import { rarityById, ELEMENTS, CATS } from "./cardgen.js?v=13";
import { FAMILIES } from "./monsters.js?v=13";

export const FONT = 'Cubic11, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
export const W = 600, H = 900, SCALE = 2;

const ICONS = {
  fire: ["...1....", "...11...", "..111.1.", ".11111..", ".11.111.", "11..1111", "11...111", ".111111."],
  water: ["...11...", "...11...", "..1111..", ".111111.", ".111111.", "11111111", ".111111.", "..1111.."],
  wood: ["......11", "....1111", "..111111", ".111111.", ".11111..", "1.111...", ".1......", "1......."],
  light: ["...11...", "...11...", "11111111", ".111111.", "..1111..", ".111111.", ".11..11.", "1......1"],
  dark: ["..1111..", ".111....", "111.....", "111.....", "111.....", "111.....", ".111....", "..1111.."],
  earth: ["........", "...1....", "..111...", "..1111..", ".111111.", ".1111111", "11111111", "11111111"],
  wind: ["..1111..", ".1....1.", "......1.", "..111.1.", ".1...1..", ".1......", ".1....1.", "..1111.."],
};
const STAR = ["...1...", "...1...", "1111111", ".11111.", "..111..", ".11.11.", ".1...1."];
const SPARK = ["...1...", "...1...", "..111..", "1111111", "..111..", "...1...", "...1..."];

export function drawBitmap(ctx, rows, x, y, px, color) {
  ctx.fillStyle = color;
  rows.forEach((row, j) => {
    for (let i = 0; i < row.length; i++) if (row[i] === "1") ctx.fillRect(x + i * px, y + j * px, px, px);
  });
}
export const elementIcon = (ctx, el, x, y, px) => drawBitmap(ctx, ICONS[el], x, y, px, ELEMENTS[el].color);

// 階梯狀圓角的像素方框
function pixelBox(ctx, x, y, w, h, fill, step = 4) {
  ctx.fillStyle = fill;
  ctx.fillRect(x + step * 2, y, w - step * 4, h);
  ctx.fillRect(x + step, y + step, w - step * 2, h - step * 2);
  ctx.fillRect(x, y + step * 2, w, h - step * 4);
}

function frameFill(ctx, rarity, card) {
  let stops = null;
  if (rarity.id === "UR") stops = ["#ff5f6d", "#ffc371", "#fff275", "#6dd5a1", "#5ab9ff", "#a77bff", "#ff6fd8"];
  else if (card.special) stops = ["#5ce1e6", "#8f7bff", "#ff6fd8", "#5ce1e6"];
  else if (card.shiny) stops = ["#e8ecff", rarity.color, "#fff6c2", rarity.color, "#e8ecff"];
  if (!stops) return rarity.color;
  const g = ctx.createLinearGradient(0, 0, W, H);
  stops.forEach((c, i, a) => g.addColorStop(i / (a.length - 1), c));
  return g;
}

function wrapText(ctx, text, maxW) {
  const lines = [];
  let line = "";
  for (const ch of text) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxW && line) {
      if ("，。！？、；：」』）".includes(ch)) { lines.push(test); line = ""; continue; }
      lines.push(line); line = ch;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function fitFont(ctx, text, sizes, maxW) {
  for (const s of sizes) {
    ctx.font = `${s}px ${FONT}`;
    if (ctx.measureText(text).width <= maxW) return s;
  }
  return sizes[sizes.length - 1];
}

export function loadImage(src) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
}

export async function renderCard(card, canvas) {
  canvas.width = W * SCALE; canvas.height = H * SCALE;
  const ctx = canvas.getContext("2d");
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.imageSmoothingEnabled = false;
  const rar = rarityById(card.rarity);
  const accent = frameFill(ctx, rar, card);

  // 外框與底色
  ctx.clearRect(0, 0, W, H);
  pixelBox(ctx, 0, 0, W, H, accent, 6);
  pixelBox(ctx, 12, 12, W - 24, H - 24, "#0e0f1f", 4);
  // 背景點陣
  ctx.fillStyle = "rgba(255,255,255,0.035)";
  for (let y = 20; y < H - 20; y += 12) for (let x = 20 + ((y / 12) % 2) * 6; x < W - 20; x += 12) ctx.fillRect(x, y, 2, 2);

  // 稀有度徽章
  pixelBox(ctx, 30, 28, 96, 46, accent, 4);
  ctx.fillStyle = "#0e0f1f";
  ctx.textAlign = "center"; ctx.textBaseline = "middle";
  ctx.font = `33px ${FONT}`;
  ctx.fillText(rar.id, 78, 52);

  // 名字
  ctx.textAlign = "left";
  const nameSize = fitFont(ctx, card.name, [33, 22], 384);
  ctx.font = `${nameSize}px ${FONT}`;
  ctx.fillStyle = "#ffffff";
  ctx.fillText(card.name, 140, nameSize === 33 ? 46 : 44);
  // 星星
  for (let i = 0; i < rar.stars; i++) drawBitmap(ctx, STAR, 142 + i * 26, 70, 3, rar.id === "UR" ? "#ffe27a" : rar.color);
  ctx.font = `22px ${FONT}`;
  ctx.fillStyle = "#8e93b5";
  ctx.fillText(rar.zh, 142 + rar.stars * 26 + 6, 81);
  if (card.shiny) {
    const tx = 142 + rar.stars * 26 + 12 + ctx.measureText(rar.zh).width;
    drawBitmap(ctx, SPARK, tx, 70, 3, "#fff27a");
    ctx.fillStyle = "#fff27a";
    ctx.fillText("異色", tx + 26, 81);
  }

  // 屬性徽章（右上）
  const el = ELEMENTS[card.element];
  pixelBox(ctx, 528, 28, 46, 46, "#1d1f3a", 4);
  elementIcon(ctx, card.element, 535, 35, 4);

  // 像素圖
  const img = await loadImage(card.px);
  const n = img.width;
  const side = 456;
  const ix = Math.round((W - side) / 2), iy = 100;
  ctx.fillStyle = typeof accent === "string" ? accent : "#ffffff";
  if (typeof accent !== "string") ctx.fillStyle = accent;
  ctx.fillRect(ix - 6, iy - 6, side + 12, side + 12);
  ctx.fillStyle = "#0e0f1f";
  ctx.fillRect(ix - 2, iy - 2, side + 4, side + 4);
  // 先用最近鄰放大到整數倍，再平滑縮到框內：任何像素數都能畫得均勻清楚
  const k = Math.ceil((side * SCALE) / n);
  const up = document.createElement("canvas");
  up.width = up.height = n * k;
  const uctx = up.getContext("2d");
  uctx.imageSmoothingEnabled = false;
  uctx.drawImage(img, 0, 0, n * k, n * k);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(up, ix, iy, side, side);
  ctx.imageSmoothingEnabled = false;
  if (card.shiny) {
    // 異色卡：圖片四周的閃光
    [[ix + 14, iy + 14, 4], [ix + side - 46, iy + 22, 3], [ix + 26, iy + side - 50, 3], [ix + side - 40, iy + side - 44, 4], [ix + side / 2 + 60, iy + 10, 2]]
      .forEach(([x, y, p]) => { drawBitmap(ctx, SPARK, x + p, y + p, p, "rgba(0,0,0,.5)"); drawBitmap(ctx, SPARK, x, y, p, "#fffbe0"); });
  }

  // 類別 / 屬性 / 辨識信心
  ctx.font = `22px ${FONT}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  ctx.fillStyle = "#d9dcf2";
  const catText = card.special ? `特殊・${card.kind}` : card.monster ? (card.monster.startsWith("boss_") ? "怪獸・頭目" : `怪獸・${FAMILIES[card.monster.split("_")[0]]?.zh || ""}`) : (CATS[card.cat] || "器物");
  ctx.fillText(`【${catText}】`, 36, 584);
  const cw = ctx.measureText(`【${catText}】`).width;
  elementIcon(ctx, card.element, 44 + cw, 574, 2.5);
  ctx.fillStyle = el.color;
  ctx.fillText(`${el.zh}屬性`, 70 + cw, 584);
  ctx.textAlign = "right";
  ctx.fillStyle = "#8e93b5";
  const conf = card.special ? "SPECIAL" : card.monster ? "MONSTER" : card.label?.by === "user" ? "由你認定" : card.label?.score ? `AI ${Math.round(card.label.score * 100)}%` : (card.cat === "mystery" ? "AI ??%" : "");
  if (card.special || card.monster) ctx.fillStyle = card.special ? "#5ce1e6" : "#ff8ad0";
  ctx.fillText(conf, 564, 584);

  // 數值條
  const stats = [["攻擊", card.stats.atk, "#ff6a5c"], ["防禦", card.stats.def, "#5cb8ff"], ["速度", card.stats.spd, "#7ee07a"]];
  stats.forEach(([label, v, color], i) => {
    const y = 614 + i * 28;
    ctx.textAlign = "left"; ctx.fillStyle = "#d9dcf2";
    ctx.fillText(label, 36, y);
    const bx = 100, bw = 400, seg = 20;
    const filled = Math.round(Math.min(v, 300) / 300 * seg);
    for (let s = 0; s < seg; s++) {
      ctx.fillStyle = s < filled ? color : "#262947";
      ctx.fillRect(bx + s * (bw / seg), y - 7, bw / seg - 3, 14);
    }
    ctx.textAlign = "right"; ctx.fillStyle = "#ffffff";
    ctx.fillText(String(v), 564, y);
  });

  // 說明框
  pixelBox(ctx, 30, 698, W - 60, 142, "#1a1c36", 4);
  ctx.textAlign = "left"; ctx.fillStyle = "#eef0ff";
  ctx.font = `22px ${FONT}`;
  const lines = wrapText(ctx, card.desc, W - 60 - 32).slice(0, 4);
  lines.forEach((ln, i) => ctx.fillText(ln, 46, 724 + i * 30));

  // 頁尾
  ctx.fillStyle = "#6f7496";
  ctx.textAlign = "left";
  ctx.fillText(`No.${String(card.no).padStart(4, "0")}`, 36, 866);
  ctx.textAlign = "center"; ctx.fillStyle = "#ffc83d";
  if ((card.lv || 1) > 1) ctx.fillText(`Lv.${card.lv}`, W / 2 - 24, 866);
  ctx.textAlign = "right"; ctx.fillStyle = "#6f7496";
  const d = new Date(card.createdAt);
  ctx.fillText(`SsCard · ${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`, 564, 866);
  return canvas;
}
