// 相機：串流控制、像素預覽、即時辨識、挑最清楚的一張
import { PALETTES, SIZES, sampleSquare, enhance, quantize, medianCut } from "./pixel.js?v=13";
import { grab, liveLook, resetLive, aiState } from "./ai.js?v=13";
import { $, el, btn, dialog, sfx } from "./ui.js?v=13";
import { icon } from "./art.js?v=13";

// ---------- 設定 ----------
const SKEY = "sscard.settings.v2";
export const settings = Object.assign({ size: 64, palette: "auto16", dither: false, hints: false, look: true }, (() => { try { return JSON.parse(localStorage.getItem(SKEY)) || {}; } catch { return {}; } })());
if (!SIZES.includes(settings.size)) settings.size = 64;
export const saveSettings = () => { try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch {} };
export const currentPal = () => PALETTES.find(p => p.id === settings.palette) || PALETTES[0];

export function updateStyleText() { $("styleText").textContent = `${settings.size} 像素・${currentPal().name}${settings.dither ? "・抖動" : ""}`; }
export function openStyle() {
  const seg = el("div.seg"), chips = el("div.chips.wrap"), dz = el("button.toggle", { type: "button", ariaLabel: "抖動" }, el("i"));
  const draw = () => {
    seg.replaceChildren(...SIZES.map(n => el("button", { type: "button", className: n === settings.size ? "on" : "", onclick: () => { settings.size = n; change(); } }, n)));
    chips.replaceChildren(...PALETTES.map(p => el("button.chip", { type: "button", className: "chip" + (p.id === settings.palette ? " on" : ""), onclick: () => { settings.palette = p.id; change(); } }, p.name)));
    dz.setAttribute("aria-pressed", String(settings.dither));
  };
  const change = () => { livePal = null; sfx("tap"); saveSettings(); updateStyleText(); draw(); };
  dz.onclick = () => { settings.dither = !settings.dither; change(); };
  draw();
  return dialog({ title: "調整畫風", body: el("div", { style: { display: "flex", flexDirection: "column", gap: "16px" } }, el("div.field", el("span", "像素數（越少越粗獷）"), seg), el("div.field", el("span", "色盤"), chips), el("div.field", el("span", "抖動（用網點混出更多顏色）"), dz)), buttons: [["完成", true, "primary"]] });
}

// ---------- 串流 ----------
const video = $("video"), work = document.createElement("canvas");
let stream = null, facing = "environment", mirror = false, livePal = null, frame = 0, lastDraw = 0, running = false, view = null, stopTimer = 0, starting = null;
export const camOn = () => !!stream && video.videoWidth > 0;
export const camSource = () => ({ video, w: video.videoWidth, h: video.videoHeight, mirror });
export const flipCamera = () => { facing = facing === "user" ? "environment" : "user"; stop(); return startCamera(); };

function stop() { running = false; if (stream) stream.getTracks().forEach(t => t.stop()); stream = null; }
// 啟動相機並把像素預覽畫到 target（取景頁或尋寶頁的 canvas）
export function startCamera(target = view?.target, onMsg = view?.onMsg) {
  view = { target, onMsg }; clearTimeout(stopTimer); resetLive(); shown = null;
  if (starting) return starting;
  if (stream && stream.getVideoTracks()[0]?.readyState === "live") { stream.getVideoTracks()[0].enabled = true; view.onMsg?.(null); run(); return Promise.resolve(true); }
  starting = (async () => {
    if (!navigator.mediaDevices?.getUserMedia) { view.onMsg?.("這個瀏覽器無法使用相機，可以改用上傳照片。", false); return false; }
    stop();
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 1280 } }, audio: false });
      video.srcObject = stream; await video.play().catch(() => {});
      const fm = stream.getVideoTracks()[0].getSettings?.().facingMode; mirror = fm ? fm === "user" : facing === "user";
      view.onMsg?.(null); run(); return true;
    } catch (e) {
      console.warn(e); const denied = e && (e.name === "NotAllowedError" || e.name === "SecurityError");
      view.onMsg?.(denied ? "相機權限沒有開啟。可以在瀏覽器設定允許相機，或改用上傳照片。" : "找不到可用的相機，可以改用上傳照片。", true); return false;
    }
  })().finally(() => { starting = null; });
  return starting;
}
// 離開取景畫面：先暫停，過一會兒才真的關掉相機（避免一直重新要求權限）
export function pauseCamera() { running = false; const t = stream?.getVideoTracks()[0]; if (t) t.enabled = false; clearTimeout(stopTimer); stopTimer = setTimeout(stop, 40000); }
function run() { if (running) return; running = true; requestAnimationFrame(loop); }
function loop(t) {
  if (!running) return; requestAnimationFrame(loop);
  if (t - lastDraw < 45 || !video.videoWidth || !view?.target) return; lastDraw = t; drawLive(view.target); lookTick(t);
}
function drawLive(cv) {
  const vw = video.videoWidth, vh = video.videoHeight, s = Math.min(vw, vh), n = settings.size;
  const img = sampleSquare(video, (vw - s) / 2, (vh - s) / 2, s, n, mirror, work, 4, 512); enhance(img);
  const pal = currentPal();
  if (!pal.none) { if (pal.auto) { if (!livePal || frame % 20 === 0) livePal = medianCut(img, pal.auto); quantize(img, livePal, settings.dither); } else quantize(img, pal.rgb, settings.dither); }
  frame++; if (cv.width !== n) { cv.width = n; cv.height = n; }
  cv.getContext("2d").putImageData(img, 0, 0);
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) running = false;
  else if (view?.active !== false && stream && stream.getVideoTracks()[0]?.readyState === "live" && stream.getVideoTracks()[0].enabled) run();
  else if (view?.target && view.target.isConnected && view.target.offsetParent && stream) startCamera();
});

// ---------- 即時辨識 ----------
let lookAt = 0, looking = false, onLook = null, gap = 700, shown = null, hold = false;
let deep = false;
export const setLook = (fn, fastest = 700, useDeep = false) => { onLook = fn; gap = fastest; deep = useDeep; lookAt = 0; };
export const holdLook = v => { hold = v; };
async function lookTick(t) {
  if (!onLook || looking || hold || t < lookAt || aiState() !== "ready") return;
  looking = true;
  try {
    const { w, h } = camSource(), s = Math.min(w, h), r = await liveLook(grab(video, (w - s) / 2, (h - s) / 2, s, 320, false), deep);
    if (r && onLook && running) onLook(r); lookAt = performance.now() + Math.max(gap, (r?.ms || 200) * (deep ? 0.6 : 1.6));
  } finally { looking = false; }
}
// 穩定的主要標籤：分數要夠高，而且連續兩次都是它才換掉
let cand = null;
export function stableLabel(r) {
  const p = r.person > Math.max(0.35, r.top[0]?.score || 0), t = p ? { index: "p", zh: "人物", score: r.person } : r.top[0];
  const k = t && t.score > 0.2 ? t.index : null;
  if (k !== null && cand === k) shown = t; else if (k === null && cand === null) shown = null;
  cand = k; return shown;
}

// ---------- 拍照：短時間連拍幾張，挑最清楚的 ----------
function sharpness(cv) {
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d", { willReadFrequently: true }); x.drawImage(cv, 0, 0, 128, 128);
  const d = x.getImageData(0, 0, 128, 128).data, g = new Float32Array(128 * 128); for (let i = 0; i < g.length; i++) g[i] = d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11;
  let s = 0; for (let j = 1; j < 127; j++) for (let i = 1; i < 127; i++) { const k = j * 128 + i, l = 4 * g[k] - g[k - 1] - g[k + 1] - g[k - 128] - g[k + 128]; s += l * l; } return s;
}
export async function snapBest(n = 3, wait = 70) {
  const { w, h } = camSource(), s = Math.min(w, h), size = Math.min(900, s), shots = [];
  for (let i = 0; i < n; i++) {
    const c = document.createElement("canvas"); c.width = c.height = size; const x = c.getContext("2d"); x.imageSmoothingQuality = "high";
    if (mirror) { x.translate(size, 0); x.scale(-1, 1); } x.drawImage(video, (w - s) / 2, (h - s) / 2, s, s, 0, 0, size, size); shots.push(c);
    if (i < n - 1) await new Promise(r => setTimeout(r, wait));
  }
  return shots.map(c => [sharpness(c), c]).sort((a, b) => b[0] - a[0])[0][1];
}
export { icon };
