// 拍照 → 辨識 → 產生卡片
import { sampleSquare, enhance, quantize, medianCut, analyze, imageDataToDataURL, hashImage, hueShift } from "./pixel.js?v=14";
import { grab, recognize, findMain, SPECIES_KEYS } from "./ai.js?v=14";
import { generateCard, speciesKey, mulberry32, nextRarity, makeStats } from "./cardgen.js?v=14";
import { isLucky, luckyOf } from "./specials.js?v=14";
import { loadCards, addCard, nextNo, keepStorage } from "./store.js?v=14";
import { settings, currentPal, snapBest, camOn, holdLook } from "./camera.js?v=14";
import { grantSpecials, recall, packVec, discoveredCount } from "./collect.js?v=14";
import { openScanning, showCard, hideCardView } from "./cardview.js?v=14";
import { P, save, addCoins } from "./player.js?v=14";
import { track } from "./tasks.js?v=14";
import { $, sleep, newId, toast, sfx, dayKey, emit } from "./ui.js?v=14";

export const SHINY_RATE = 0.05, LUCKY_KEY = "sscard.lucky.v1";
const COINS = { N: 4, R: 6, SR: 14, SSR: 35, UR: 90 };
const work = document.createElement("canvas");
let busy = false;

// 把正方形影像做成像素圖與分析結果
export function pixelate(src, sx, sy, s) {
  const n = settings.size, img = sampleSquare(src, sx, sy, s, n, false, work, 8, 768); enhance(img);
  const a = analyze(img), pal = currentPal(); if (!pal.none) quantize(img, pal.auto ? medianCut(img, pal.auto) : pal.rgb, settings.dither);
  return { img, a, n, pal };
}
// 由辨識結果做出卡片並存起來；回傳 { card, isNew, specials, coins }
export async function mint(px, ai, date = new Date()) {
  const seed = hashImage(px.img), shiny = mulberry32((seed ^ 0x9e3779b9 ^ Date.now()) >>> 0)() < SHINY_RATE; if (shiny) hueShift(px.img, 150);
  const known = recall(ai), gen = generateCard({ analysis: px.a, ai: known, date, seed, size: px.n, paletteId: px.pal.id }); if (known.taught) gen.reasons = ["AI 記得它", ...gen.reasons];
  const boost = why => { gen.rarity = nextRarity(gen.rarity); gen.stats = makeStats({ a: px.a, rarity: gen.rarity, rng: mulberry32(seed) }); gen.reasons = [why, ...gen.reasons]; };
  if (isLucky(gen, date) && localStorage.getItem(LUCKY_KEY) !== dayKey(date)) { if (gen.rarity !== "UR") boost("今日幸運物"); try { localStorage.setItem(LUCKY_KEY, dayKey(date)); } catch {} setTimeout(updateLucky, 0); }
  if (P.cookie && gen.rarity !== "UR") { boost("幸運餅乾"); P.cookie = 0; save(); }
  const card = { id: newId(), no: nextNo(), createdAt: date.getTime(), px: imageDataToDataURL(px.img), ...gen, shiny, dither: settings.dither || undefined };
  if (ai.vec) card.vec = packVec(ai.vec); if (shiny) card.reasons = ["異色出現", ...card.reasons];
  card.orig = { name: card.name, desc: card.desc, cat: card.cat, label: card.label, face: card.face };
  const key = speciesKey(card), isNew = key !== "m" && !loadCards().some(c => speciesKey(c) === key); addCard(card);
  const coins = COINS[card.rarity] + (isNew ? 10 : 0); addCoins(coins); track("shot", { card }); if (isNew) track("new", { card });
  const specials = await grantSpecials(card, px.a, date, "capture"); if (specials.length) addCoins(specials.length * 5);
  if (loadCards().length === 3) keepStorage(); emit("cards");
  return { card, isNew, specials, coins: coins + specials.length * 5 };
}

export async function capture(src, w, h) {
  if (busy) return; busy = true; $("btnShutter").disabled = true; holdLook(true);
  try {
    const s = Math.min(w, h); let sx = (w - s) / 2, sy = (h - s) / 2;
    // 長方形照片：先找出主角在哪裡，再決定裁切位置
    if (Math.max(w, h) / s > 1.12) { const m = await locate(src, w, h).catch(() => null); if (m) { sx = Math.max(0, Math.min(w - s, m.x - s / 2)); sy = Math.max(0, Math.min(h - s, m.y - s / 2)); } }
    const px = pixelate(src, sx, sy, s), show = px.img; openScanning(show);
    const [ai] = await Promise.all([recognize(grab(src, sx, sy, s, 640, false), 45000), sleep(900)]);
    const r = await mint(px, ai);
    const left = SPECIES_KEYS.length;
    await showCard(r.card, { reveal: true, next: r.specials, text: "繼續拍", onClose: null });
    setTimeout(() => toast(r.isNew ? `發現新物種！收集進度 ${discoveredCount()} / ${left}　+${r.coins} 金幣` : `+${r.coins} 金幣`), 1300);
  } catch (e) { console.error(e); toast("出了點問題，再試一次吧"); hideCardView(); }
  finally { busy = false; $("btnShutter").disabled = false; holdLook(false); }
}
async function locate(src, w, h) {
  const L = Math.max(w, h), c = document.createElement("canvas"); c.width = c.height = 384; const x = c.getContext("2d", { willReadFrequently: true }), k = 384 / L;
  x.fillStyle = "#777"; x.fillRect(0, 0, 384, 384); x.imageSmoothingQuality = "high"; const ox = (384 - w * k) / 2, oy = (384 - h * k) / 2; x.drawImage(src, ox, oy, w * k, h * k);
  const r = await Promise.race([findMain({ buf: x.getImageData(0, 0, 384, 384).data.buffer, size: 384 }), sleep(2500)]); if (!r) return null;
  const f = r.faces?.filter(q => q.score > 0.75).sort((a, b) => b.w * b.h - a.w * a.h)[0], m = f && f.w * f.h > 0.02 ? f : r.main && r.main.score > 0.4 ? r.main : null; if (!m) return null;
  return { x: ((m.x + m.w / 2) * 384 - ox) / k, y: ((m.y + m.h / 2) * 384 - oy) / k };
}
export async function shutter() {
  if (busy) return; if (!camOn()) { $("fileInput").click(); return; }
  const f = $("flash"); f.classList.remove("go"); void f.offsetWidth; f.classList.add("go"); sfx("shutter");
  const c = await snapBest(); await capture(c, c.width, c.height);
}
export async function fromFile(file) {
  if (!file) return; const url = URL.createObjectURL(file);
  try {
    let src, w, h;
    try { src = await createImageBitmap(file, { imageOrientation: "from-image" }); w = src.width; h = src.height; }
    catch { src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; }); w = src.naturalWidth; h = src.naturalHeight; }
    await capture(src, w, h);
  } catch (e) { console.warn(e); toast("這張圖片讀不出來，換一張試試"); } finally { URL.revokeObjectURL(url); }
}
export function updateLucky() {
  const L = luckyOf(new Date()), done = localStorage.getItem(LUCKY_KEY) === dayKey();
  $("luckyItem").textContent = L.zh; $("luckyColor").textContent = L.color; $("luckyNote").textContent = done ? "今天已經找到了！明天再來" : "拍到它，稀有度提升一階"; $("luckyBar").classList.toggle("done", done);
}
