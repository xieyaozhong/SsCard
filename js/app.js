import { PALETTES, SIZES, sampleSquare, enhance, quantize, medianCut, analyze, imageDataToDataURL, hashImage } from "./pixel.js?v=2";
import { initAI, recognize, aiState } from "./ai.js?v=2";
import { generateCard, relabel, rarityById, RARITIES } from "./cardgen.js?v=2";
import { renderCard } from "./render.js?v=2";
import { loadCards, addCard, updateCard, removeCard, nextNo } from "./store.js?v=2";

const $ = id => document.getElementById(id);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ---------- 設定 ----------
const SKEY = "sscard.settings.v2";
const settings = Object.assign({ size: 64, palette: "auto16", dither: false }, (() => {
  try { return JSON.parse(localStorage.getItem(SKEY)) || {}; } catch { return {}; }
})());
const saveSettings = () => { try { localStorage.setItem(SKEY, JSON.stringify(settings)); } catch {} };
if (!SIZES.includes(settings.size)) settings.size = 64;
const currentPal = () => PALETTES.find(p => p.id === settings.palette) || PALETTES[0];

function buildControls() {
  const seg = $("segSize");
  seg.innerHTML = "";
  for (const n of SIZES) {
    const b = document.createElement("button");
    b.textContent = n;
    b.className = n === settings.size ? "on" : "";
    b.onclick = () => { settings.size = n; livePal = null; saveSettings(); buildControls(); };
    seg.appendChild(b);
  }
  const chips = $("palChips");
  const scroll = chips.scrollLeft;
  chips.innerHTML = "";
  for (const p of PALETTES) {
    const b = document.createElement("button");
    b.className = "chip" + (p.id === settings.palette ? " on" : "");
    b.textContent = p.name;
    b.onclick = () => { settings.palette = p.id; livePal = null; saveSettings(); buildControls(); };
    chips.appendChild(b);
  }
  chips.scrollLeft = scroll;
  $("btnDither").setAttribute("aria-pressed", String(settings.dither));
}
$("btnDither").onclick = () => { settings.dither = !settings.dither; saveSettings(); buildControls(); };

// ---------- 相機 ----------
const video = $("video");
const live = $("live");
const liveCtx = live.getContext("2d");
const work = document.createElement("canvas");
let stream = null, facing = "environment", mirror = false, livePal = null, frame = 0, lastDraw = 0, running = false;

function showCamMsg(text, canRetry) {
  $("camMsgText").textContent = text;
  $("btnRetryCam").classList.toggle("hidden", !canRetry);
  $("camMsg").classList.remove("hidden");
}

async function startCamera() {
  if (!navigator.mediaDevices?.getUserMedia) {
    showCamMsg("這個瀏覽器無法使用相機，可以改用上傳照片。", false);
    return;
  }
  stopCamera();
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 1280 } },
      audio: false,
    });
    video.srcObject = stream;
    await video.play().catch(() => {});
    const track = stream.getVideoTracks()[0];
    const fm = track.getSettings?.().facingMode;
    mirror = fm ? fm === "user" : facing === "user";
    $("camMsg").classList.add("hidden");
    running = true;
    requestAnimationFrame(loop);
  } catch (e) {
    console.warn(e);
    const denied = e && (e.name === "NotAllowedError" || e.name === "SecurityError");
    showCamMsg(denied ? "相機權限沒有開啟。可以在瀏覽器設定允許相機，或改用上傳照片。" : "找不到可用的相機，可以改用上傳照片。", true);
  }
}
function stopCamera() {
  running = false;
  if (stream) stream.getTracks().forEach(t => t.stop());
  stream = null;
}

function loop(t) {
  if (!running) return;
  requestAnimationFrame(loop);
  if (t - lastDraw < 45 || !video.videoWidth) return;
  lastDraw = t;
  drawLive();
}

function drawLive() {
  const vw = video.videoWidth, vh = video.videoHeight, s = Math.min(vw, vh);
  const n = settings.size;
  const img = sampleSquare(video, (vw - s) / 2, (vh - s) / 2, s, n, mirror, work, 4, 512);
  enhance(img);
  const pal = currentPal();
  if (!pal.none) {
    if (pal.auto) {
      if (!livePal || frame % 20 === 0) livePal = medianCut(img, pal.auto);
      quantize(img, livePal, settings.dither);
    } else quantize(img, pal.rgb, settings.dither);
  }
  frame++;
  if (live.width !== n) { live.width = n; live.height = n; }
  liveCtx.putImageData(img, 0, 0);
}

$("btnRetryCam").onclick = startCamera;
$("btnFlip").onclick = () => { facing = facing === "user" ? "environment" : "user"; startCamera(); };
document.addEventListener("visibilitychange", () => {
  if (document.hidden) { running = false; }
  else if (stream && stream.getVideoTracks()[0]?.readyState === "live") { running = true; requestAnimationFrame(loop); }
  else if (stream) startCamera();
});

// ---------- AI 狀態 ----------
function setAiPill(state) {
  const pill = $("aiPill");
  pill.className = "pill";
  if (state === "loading") pill.textContent = "AI 模型下載中…";
  else if (state === "ready") { pill.textContent = "AI 就緒"; pill.classList.add("ok"); }
  else if (state === "failed") { pill.textContent = "AI 無法載入・改用色彩判斷"; pill.classList.add("warn"); }
}

// ---------- 拍照 → 卡片 ----------
let busy = false;

async function capture(source, sw, sh, mirrored) {
  if (busy) return;
  busy = true;
  $("btnShutter").disabled = true;
  try {
    const s = Math.min(sw, sh), sx = (sw - s) / 2, sy = (sh - s) / 2;
    // 給 AI 的原始影像（不像素化，辨識比較準）
    const aiCanvas = document.createElement("canvas");
    aiCanvas.width = aiCanvas.height = 320;
    const actx = aiCanvas.getContext("2d");
    actx.save();
    if (mirrored) { actx.translate(320, 0); actx.scale(-1, 1); }
    actx.drawImage(source, sx, sy, s, s, 0, 0, 320, 320);
    actx.restore();

    const n = settings.size;
    const img = sampleSquare(source, sx, sy, s, n, mirrored, work, 8, 768);
    enhance(img);
    const analysis = analyze(img);
    const pal = currentPal();
    if (!pal.none) quantize(img, pal.auto ? medianCut(img, pal.auto) : pal.rgb, settings.dither);
    const px = imageDataToDataURL(img);
    const seed = hashImage(img);

    openScanning(img);
    const [ai] = await Promise.all([recognize(aiCanvas), sleep(1300)]);
    const date = new Date();
    const gen = generateCard({ analysis, ai, date, seed, size: n, paletteId: pal.id });
    const card = {
      id: (crypto.randomUUID ? crypto.randomUUID() : String(date.getTime()) + Math.random().toString(16).slice(2)),
      no: nextNo(), createdAt: date.getTime(), px, ...gen,
    };
    card.orig = { name: card.name, desc: card.desc, cat: card.cat, label: card.label, face: card.face };
    if (!addCard(card)) toast("儲存空間已滿，這張卡片沒有存進圖鑑");
    updateDexCount();
    await showCard(card, { reveal: true });
  } catch (e) {
    console.error(e);
    toast("出了點問題，再試一次吧");
    closeCardView();
  } finally {
    busy = false;
    $("btnShutter").disabled = false;
  }
}

$("btnShutter").onclick = () => {
  if (!video.videoWidth || !stream) {
    $("fileInput").click();
    return;
  }
  const f = $("flash");
  f.classList.remove("go"); void f.offsetWidth; f.classList.add("go");
  capture(video, video.videoWidth, video.videoHeight, mirror);
};
document.querySelectorAll('[data-action="upload"]').forEach(b => b.onclick = () => $("fileInput").click());
$("fileInput").onchange = async e => {
  const file = e.target.files?.[0];
  e.target.value = "";
  if (!file) return;
  const url = URL.createObjectURL(file);
  try {
    const im = new Image();
    im.src = url;
    await im.decode();
    await capture(im, im.naturalWidth, im.naturalHeight, false);
  } catch (err) {
    console.warn(err);
    toast("這張圖片讀不出來，換一張試試");
  } finally { URL.revokeObjectURL(url); }
};
document.addEventListener("keydown", e => {
  if (e.code === "Space" && $("cardView").classList.contains("hidden") && $("dexView").classList.contains("hidden")) {
    e.preventDefault(); $("btnShutter").click();
  }
});

// ---------- 卡片畫面 ----------
let current = null, fromDex = false, flipTimer = null;
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

function openScanning(img) {
  const c = $("scanImg");
  c.width = img.width; c.height = img.height;
  c.getContext("2d").putImageData(img, 0, 0);
  $("cardView").className = "overlay";
  $("scanning").classList.remove("hidden");
  $("cardStage").classList.add("hidden");
  $("cardInfo").classList.add("hidden");
  $("scanning").querySelector("p").textContent = aiState() === "ready" ? "辨識中…" : "AI 模型下載中…";
  fromDex = false;
}

async function showCard(card, { reveal = false, dex = false } = {}) {
  current = card;
  if (dex) fromDex = true;
  const view = $("cardView");
  view.className = "overlay r-" + card.rarity;
  $("scanning").classList.add("hidden");
  $("renameRow").classList.add("hidden");
  try { await document.fonts.load("22px Cubic11"); } catch {}
  await renderCard(card, $("cardCanvas"));
  $("cardStage").classList.remove("hidden");
  const c3 = $("card3d");
  c3.style.transform = "";
  c3.classList.remove("flip-in");
  clearTimeout(flipTimer);
  if (reveal) {
    if (!reduceMotion) {
      void c3.offsetWidth;
      c3.classList.add("flip-in");
      // 動畫結束（或瀏覽器沒播動畫）時一定翻回正面
      flipTimer = setTimeout(() => c3.classList.remove("flip-in"), 1050);
    }
    const r = rarityById(card.rarity);
    if (["SR", "SSR", "UR"].includes(card.rarity)) {
      setTimeout(() => {
        const b = $("rarityBurst");
        b.innerHTML = `<span>${r.id}!</span>`;
        b.style.setProperty("--bcol", r.color);
        b.classList.remove("hidden");
        setTimeout(() => b.classList.add("hidden"), 1250);
      }, 600);
    }
    if (navigator.vibrate && ["SSR", "UR"].includes(card.rarity)) navigator.vibrate([40, 60, 80]);
  }
  fillInfo(card);
  $("cardInfo").classList.remove("hidden");
  $("btnClose").textContent = fromDex ? "返回圖鑑" : "繼續拍";
  view.scrollTop = 0;
}

function fillInfo(card) {
  const reasons = $("reasons");
  reasons.innerHTML = "";
  const r = rarityById(card.rarity);
  const head = document.createElement("span");
  head.textContent = `${r.id}・${r.zh}`;
  head.style.color = r.color;
  reasons.appendChild(head);
  for (const t of card.reasons || []) {
    const s = document.createElement("span");
    s.textContent = "+" + t;
    reasons.appendChild(s);
  }
  const box = $("guesses");
  box.innerHTML = "";
  const orig = card.orig || { label: card.label, face: card.face, cat: card.cat };
  const opts = [];
  opts.push({ key: "orig", text: orig.face ? "人物" : orig.label?.zh || "謎之物體", score: orig.face ? null : orig.label?.score });
  for (const g of card.guesses || []) {
    if (!orig.face && g.index === orig.label?.index) continue;
    if (g.score < 0.01) continue;
    opts.push({ key: g.index, text: g.zh, score: g.score, g });
  }
  const isOrig = card.label?.index === orig.label?.index && !!card.face === !!orig.face;
  for (const o of opts.slice(0, 5)) {
    const b = document.createElement("button");
    const on = o.key === "orig" ? isOrig : (!isOrig && card.label?.index === o.key);
    b.className = "chip" + (on ? " on" : "");
    b.innerHTML = `${o.text}${o.score != null ? `<small>${Math.round(o.score * 100)}%</small>` : ""}`;
    b.onclick = async () => {
      if (on) return;
      let next;
      if (o.key === "orig") next = { ...card, ...card.orig };
      else next = relabel(card, o.g, new Date(card.createdAt));
      updateCard(next);
      await showCard(next);
    };
    box.appendChild(b);
  }
  $("guesses").parentElement.classList.toggle("hidden", opts.length < 2);
}

function closeCardView() {
  $("cardView").classList.add("hidden");
  $("rarityBurst").classList.add("hidden");
  if (fromDex) renderDex();
  fromDex = false;
}
$("btnClose").onclick = closeCardView;

$("btnRename").onclick = () => {
  const row = $("renameRow");
  row.classList.toggle("hidden");
  if (!row.classList.contains("hidden")) {
    $("renameInput").value = current.name;
    $("renameInput").focus();
    $("renameInput").select();
  }
};
async function doRename() {
  const v = $("renameInput").value.trim();
  if (v && current) {
    current = { ...current, name: v.slice(0, 12) };
    updateCard(current);
    await showCard(current);
    toast("已改名");
  }
  $("renameRow").classList.add("hidden");
}
$("btnRenameOk").onclick = doRename;
$("renameInput").addEventListener("keydown", e => { if (e.key === "Enter") doRename(); });

$("btnShare").onclick = () => {
  if (!current) return;
  $("cardCanvas").toBlob(async blob => {
    if (!blob) return;
    const fname = `SsCard-No${String(current.no).padStart(4, "0")}.png`;
    const file = new File([blob], fname, { type: "image/png" });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: current.name }); return; }
      catch (e) { if (e.name === "AbortError") return; }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = fname;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    toast("卡片圖片已下載");
  }, "image/png");
};

$("btnDelete").onclick = () => {
  if (!current) return;
  if (!confirm(`確定丟棄「${current.name}」嗎？`)) return;
  removeCard(current.id);
  updateDexCount();
  toast("卡片已丟棄");
  closeCardView();
};

// 滑鼠移動時讓卡片微微傾斜、閃卡反光跟著動
$("cardStage").addEventListener("pointermove", e => {
  if (e.pointerType !== "mouse") return;
  const c3 = $("card3d");
  if (c3.classList.contains("flip-in")) c3.classList.remove("flip-in");
  const r = c3.getBoundingClientRect();
  const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
  c3.style.transform = `rotateY(${x * 16}deg) rotateX(${-y * 16}deg)`;
  const foil = c3.querySelector(".foil");
  foil.style.setProperty("--fx", `${50 + x * 100}%`);
  foil.style.setProperty("--fy", `${50 + y * 100}%`);
});
$("cardStage").addEventListener("pointerleave", () => { $("card3d").style.transform = ""; });

// ---------- 圖鑑 ----------
let dexSort = "new";
const RANK = Object.fromEntries(RARITIES.map((r, i) => [r.id, i]));

function updateDexCount() { $("dexCount").textContent = loadCards().length; }

function renderDex() {
  const cards = loadCards();
  if (dexSort === "rare") cards.sort((a, b) => RANK[b.rarity] - RANK[a.rarity] || b.createdAt - a.createdAt);
  const stats = $("dexStats");
  stats.innerHTML = `<span>共 ${cards.length} 張</span>` + [...RARITIES].reverse().map(r => {
    const c = cards.filter(x => x.rarity === r.id).length;
    return `<span style="color:${r.color}">${r.id} ${c}</span>`;
  }).join("");
  const grid = $("dexGrid");
  grid.innerHTML = "";
  $("dexEmpty").classList.toggle("hidden", cards.length > 0);
  for (const card of cards) {
    const r = rarityById(card.rarity);
    const b = document.createElement("button");
    b.className = "item";
    b.style.setProperty("--bc", r.color);
    const img = document.createElement("img");
    img.src = card.px; img.alt = card.name; img.loading = "lazy";
    const nm = document.createElement("div");
    nm.className = "nm"; nm.textContent = card.name;
    const rt = document.createElement("div");
    rt.className = "rt"; rt.style.color = r.color;
    rt.textContent = `${r.id}・No.${String(card.no).padStart(4, "0")}`;
    b.append(img, nm, rt);
    b.onclick = () => showCard(card, { dex: true });
    grid.appendChild(b);
  }
}
$("btnDex").onclick = () => { renderDex(); $("dexView").classList.remove("hidden"); };
$("btnDexClose").onclick = () => $("dexView").classList.add("hidden");
document.querySelectorAll(".dex-sort .chip").forEach(b => b.onclick = () => {
  dexSort = b.dataset.sort;
  document.querySelectorAll(".dex-sort .chip").forEach(x => x.classList.toggle("on", x === b));
  renderDex();
});

// ---------- 提示 ----------
let toastTimer;
function toast(msg) {
  const t = $("toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 2200);
}

// ---------- 啟動 ----------
buildControls();
updateDexCount();
initAI(setAiPill);
startCamera();
