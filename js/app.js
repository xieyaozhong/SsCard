import { PALETTES, SIZES, sampleSquare, enhance, quantize, medianCut, analyze, imageDataToDataURL, hashImage, hueShift } from "./pixel.js?v=10";
import { initAI, recognize, aiState, SPECIES_KEYS, categoryOf, zhName } from "./ai.js?v=10";
import { generateCard, relabel, rarityById, RARITIES, CATS, speciesKey, fuseCards, mulberry32, nextRarity, makeStats } from "./cardgen.js?v=10";
import { SPECIALS, SPECIAL_KINDS, SETS, checkSpecials, makeSpecialCard, collectionStats, setProgress, luckyOf } from "./specials.js?v=10";
import { DEX_ORDER, DEX_CAT_ORDER, dexNo, dexNoText, entryName, enName, entryText, catOfKey } from "./dex.js?v=10";
import { FACTS, WHERE, TIPS, difficulty, starText } from "./dexinfo.js?v=10";
import { renderCard, loadImage } from "./render.js?v=10";
import { loadCards, addCard, updateCard, removeCard, nextNo } from "./store.js?v=10";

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
    aiCanvas.width = aiCanvas.height = 384;
    const actx = aiCanvas.getContext("2d");
    actx.save();
    if (mirrored) { actx.translate(384, 0); actx.scale(-1, 1); }
    actx.drawImage(source, sx, sy, s, s, 0, 0, 384, 384);
    actx.restore();

    const n = settings.size;
    const img = sampleSquare(source, sx, sy, s, n, mirrored, work, 8, 768);
    enhance(img);
    const analysis = analyze(img);
    const pal = currentPal();
    if (!pal.none) quantize(img, pal.auto ? medianCut(img, pal.auto) : pal.rgb, settings.dither);
    const seed = hashImage(img);
    // 5% 機率出現異色卡
    const shiny = mulberry32((seed ^ 0x9e3779b9 ^ Date.now()) >>> 0)() < SHINY_RATE;
    if (shiny) hueShift(img, 150);
    const px = imageDataToDataURL(img);

    openScanning(img);
    const [ai] = await Promise.all([recognize(aiCanvas), sleep(1300)]);
    const date = new Date();
    const gen = generateCard({ analysis, ai, date, seed, size: n, paletteId: pal.id });
    const lucky = luckyOf(date);
    if (!gen.face && gen.label?.index === lucky.index && localStorage.getItem(LUCKY_KEY) !== todayKey() && gen.rarity !== "UR") {
      gen.rarity = nextRarity(gen.rarity);
      gen.stats = makeStats({ a: analysis, rarity: gen.rarity, rng: mulberry32(seed) });
      gen.reasons = ["今日幸運物", ...gen.reasons];
      try { localStorage.setItem(LUCKY_KEY, todayKey()); } catch {}
      setTimeout(updateLucky, 0);
    }
    const card = { id: newId(), no: nextNo(), createdAt: date.getTime(), px, ...gen, shiny };
    if (shiny) card.reasons = ["異色出現", ...card.reasons];
    card.orig = { name: card.name, desc: card.desc, cat: card.cat, label: card.label, face: card.face };
    const key = speciesKey(card);
    const isNew = key !== "m" && !loadCards().some(c => speciesKey(c) === key);
    if (!addCard(card)) toast("儲存空間已滿，這張卡片沒有存進圖鑑");
    await queueSpecials(card, analysis, date, "capture");
    updateDexCount();
    await showCard(card, { reveal: true });
    if (isNew) setTimeout(() => toast(`發現新物種！收集進度 ${discoveredCount()} / ${SPECIES_KEYS.length}`), 1300);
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
    let src, w, h;
    try {
      src = await createImageBitmap(file);
      w = src.width; h = src.height;
    } catch {
      src = await new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url; });
      w = src.naturalWidth; h = src.naturalHeight;
    }
    await capture(src, w, h, false);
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
  fillInfo(card, reveal);
  $("cardInfo").classList.remove("hidden");
  $("btnTakeAll").classList.toggle("hidden", pendingSpecials.length < 2);
  $("btnClose").textContent = pendingSpecials.length ? `翻開特殊卡 ×${pendingSpecials.length}` : fromDex ? "返回圖鑑" : "繼續拍";
  view.scrollTop = 0;
}

function fillInfo(card, reveal = false) {
  const reasons = $("reasons");
  reasons.innerHTML = "";
  const r = rarityById(card.rarity);
  const head = document.createElement("span");
  head.textContent = `${r.id}・${r.zh}`;
  head.style.color = r.color;
  reasons.appendChild(head);
  // 新物種／重複卡標示
  const key = speciesKey(card);
  if (card.special) {
    const tag = document.createElement("span");
    tag.textContent = `特殊卡・${card.kind}`;
    tag.className = reveal ? "new" : "dup";
    reasons.appendChild(tag);
  } else if (key !== "m") {
    if (SPECIES_CAT.has(key) && !pendingSpecials.length) {
      const link = document.createElement("span");
      link.className = "link";
      link.textContent = `圖鑑 ${dexNoText(key)}`;
      link.onclick = () => {
        $("cardView").classList.add("hidden");
        $("rarityBurst").classList.add("hidden");
        fromDex = false;
        dexTab = "species";
        renderDex();
        $("dexView").classList.remove("hidden");
        openEntry(key);
      };
      reasons.appendChild(link);
    }
    const same = loadCards().filter(c => c.id !== card.id && speciesKey(c) === key);
    const tag = document.createElement("span");
    if (!same.length) { tag.textContent = reveal ? "NEW！新物種" : "此物種唯一一張"; tag.className = reveal ? "new" : "dup"; }
    else { tag.textContent = `重複卡・同種共 ${same.length + 1} 張`; tag.className = "dup"; }
    reasons.appendChild(tag);
    if (card.rarity !== "UR" && same.filter(c => c.rarity === card.rarity).length >= 2) {
      const f = document.createElement("span");
      f.textContent = "可合成！";
      f.className = "canfuse";
      reasons.appendChild(f);
    }
  }
  for (const t of card.reasons || []) {
    const s = document.createElement("span");
    s.textContent = card.special ? t : "+" + t;
    reasons.appendChild(s);
  }
  if (pendingSpecials.length && reveal) {
    const s = document.createElement("span");
    s.className = "canfuse";
    s.textContent = card.special ? `還有特殊卡 ×${pendingSpecials.length}` : `解鎖特殊卡 ×${pendingSpecials.length}`;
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
      await queueSpecials(next, null, new Date(), "relabel");
      await showCard(next);
    };
    box.appendChild(b);
  }
  $("guesses").parentElement.classList.toggle("hidden", opts.length < 2);
}

const SHINY_RATE = 0.05;
const LUCKY_KEY = "sscard.lucky.v1";
const todayKey = () => { const d = new Date(); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
function updateLucky() {
  const L = luckyOf(new Date());
  const done = localStorage.getItem(LUCKY_KEY) === todayKey();
  $("luckyItem").textContent = L.zh;
  $("luckyColor").textContent = L.color;
  $("luckyNote").textContent = done ? "今天已經找到了！明天再來" : "拍到它，稀有度提升一階";
  $("luckyBar").classList.toggle("done", done);
}
let pendingSpecials = [];

async function queueSpecials(base, analysis, date, event) {
  const cards = loadCards();
  const earned = checkSpecials({ card: base, a: analysis, date, cards, speciesKey, event });
  for (const def of earned) {
    let px = null;
    if (def.set) {
      // 組合卡：把組合裡每一種的最佳卡拼成一張圖
      try {
        const stats = collectionStats(cards, speciesKey);
        const groups = groupBySpecies(cards);
        const keys = setProgress(def.set, stats).flatMap(p => p.key ? [p.key] : (p.keys || []));
        const pxList = keys.map(k => (groups.get(k) || []).sort(byRank)[0]?.px).filter(Boolean).slice(0, 9);
        if (pxList.length) px = await collage(pxList);
      } catch (e) { console.warn(e); }
    }
    const sp = { id: newId(), no: nextNo(), createdAt: date.getTime() + 1, ...makeSpecialCard(def, base, date, px) };
    if (!px && base.id) sp.pxFrom = base.id; // 共用觸發卡的圖片，不重複儲存
    if (addCard(sp)) pendingSpecials.push(sp);
  }
}

async function collage(pxList) {
  const n = Math.ceil(Math.sqrt(pxList.length)), T = 64;
  const c = document.createElement("canvas");
  c.width = c.height = n * T;
  const ctx = c.getContext("2d");
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#0e0f1f";
  ctx.fillRect(0, 0, n * T, n * T);
  const imgs = await Promise.all(pxList.map(loadImage));
  const rows = Math.ceil(imgs.length / n), oy = Math.floor((n - rows) * T / 2);
  imgs.forEach((im, i) => {
    const row = Math.floor(i / n), inRow = Math.min(n, imgs.length - row * n);
    const ox = Math.floor((n - inRow) * T / 2);
    ctx.drawImage(im, ox + (i % n) * T, oy + row * T, T, T);
  });
  return c.toDataURL("image/png");
}

function closeCardView() {
  if (pendingSpecials.length) {
    const next = pendingSpecials.shift();
    updateDexCount();
    showCard(next, { reveal: true });
    return;
  }
  $("cardView").classList.add("hidden");
  $("rarityBurst").classList.add("hidden");
  if (fromDex) refreshDex();
  fromDex = false;
}
$("btnClose").onclick = closeCardView;
$("btnTakeAll").onclick = () => {
  const n = pendingSpecials.length;
  pendingSpecials = [];
  toast(`已收下 ${n} 張特殊卡，可以到圖鑑的「特殊卡」查看`);
  closeCardView();
};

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
let spKind = "全部";
let dexSort = "new", dexTab = "cards", dexCat = "all", dexFilter = "all", dexQuery = "", openSpeciesKey = null;
const RANK = Object.fromEntries(RARITIES.map((r, i) => [r.id, i]));
const SPECIES_CAT = new Map(SPECIES_KEYS.map(k => [k, k === "p" ? "person" : categoryOf(+k)]));
const CAT_ORDER = Object.keys(CATS).filter(c => c !== "mystery" && c !== "special");
const CAT_TOTAL = {};
for (const c of SPECIES_CAT.values()) CAT_TOTAL[c] = (CAT_TOTAL[c] || 0) + 1;
const speciesName = k => (k === "m" ? "謎之物體" : entryName(k));
const newId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
const byRank = (a, b) => RANK[b.rarity] - RANK[a.rarity] || b.createdAt - a.createdAt;
const pad = n => String(n).padStart(4, "0");

function groupBySpecies(cards) {
  const map = new Map();
  for (const c of cards) {
    const k = speciesKey(c);
    if (!SPECIES_CAT.has(k)) continue;
    if (!map.has(k)) map.set(k, []);
    map.get(k).push(c);
  }
  return map;
}
const discoveredCount = () => groupBySpecies(loadCards()).size;

function updateDexCount() { $("dexCount").textContent = loadCards().length; }

function cardItem(card, extra = "") {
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
  rt.innerHTML = `${r.id}${card.shiny ? " ✦" : ""}・No.${pad(card.no)}${extra}`;
  b.append(img, nm, rt);
  b.onclick = () => showCard(card, { dex: true });
  return b;
}

function renderDex() {
  const cards = loadCards();
  const groups = groupBySpecies(cards);
  const total = SPECIES_KEYS.length;
  $("progText").textContent = `${groups.size} / ${total} 種（${(groups.size / total * 100).toFixed(1)}%）`;
  $("progBar").style.width = `${Math.max(groups.size ? 1 : 0, groups.size / total * 100)}%`;
  const ownedSpecials = new Set(cards.filter(c => c.special).map(c => c.special));
  const shinySpecies = new Set(cards.filter(c => c.shiny && !c.special).map(speciesKey));
  $("progSub").innerHTML = `<span>特殊卡 ${ownedSpecials.size} / ${SPECIALS.length}</span><span>✦ 異色 ${shinySpecies.size} 種</span>`;
  document.querySelectorAll(".tabs .tab").forEach(t => t.classList.toggle("on", t.dataset.tab === dexTab));
  $("tabCards").classList.toggle("hidden", dexTab !== "cards");
  $("tabSpecies").classList.toggle("hidden", dexTab !== "species");
  $("tabSpecial").classList.toggle("hidden", dexTab !== "special");

  if (dexTab === "special") {
    const kc = $("spKindChips");
    kc.innerHTML = "";
    for (const k of ["全部", ...SPECIAL_KINDS]) {
      const defs = k === "全部" ? SPECIALS : SPECIALS.filter(d => d.kind === k);
      const b = document.createElement("button");
      b.className = "chip" + (spKind === k ? " on" : "");
      b.innerHTML = `${k}<span class="cnt">${defs.filter(d => ownedSpecials.has(d.id)).length}/${defs.length}</span>`;
      b.onclick = () => { spKind = k; renderDex(); };
      kc.appendChild(b);
    }
    const box = $("specialList");
    box.innerHTML = "";
    const stats = collectionStats(cards, speciesKey);
    for (const kind of SPECIAL_KINDS) {
      if (spKind !== "全部" && spKind !== kind) continue;
      const defs = SPECIALS.filter(d => d.kind === kind);
      const h = document.createElement("h3");
      h.className = "sp-kind";
      h.textContent = `${kind}（${defs.filter(d => ownedSpecials.has(d.id)).length}/${defs.length}）`;
      box.appendChild(h);
      if (kind === "組合") { box.appendChild(setList(defs, cards, stats)); continue; }
      if (kind === "日曆") { box.appendChild(calendarView(defs, cards)); continue; }
      const grid = document.createElement("div");
      grid.className = "dex-grid";
      for (const d of defs) {
        const owned = cards.filter(c => c.special === d.id).sort((a, b) => b.createdAt - a.createdAt)[0];
        if (owned) { grid.appendChild(cardItem(owned)); continue; }
        const slot = document.createElement("div");
        slot.className = "slot";
        slot.innerHTML = `<div class="q">？</div><div class="nm">？？？</div><div class="tip">${d.hint}</div>`;
        grid.appendChild(slot);
      }
      box.appendChild(grid);
    }
    return;
  }

  if (dexTab === "cards") {
    const list = [...cards];
    if (dexSort === "rare") list.sort(byRank);
    $("dexStats").innerHTML = `<span>共 ${list.length} 張</span>` + [...RARITIES].reverse().map(r =>
      `<span style="color:${r.color}">${r.id} ${list.filter(x => x.rarity === r.id).length}</span>`).join("");
    const grid = $("dexGrid");
    grid.innerHTML = "";
    $("dexEmpty").classList.toggle("hidden", list.length > 0);
    for (const card of list) grid.appendChild(cardItem(card));
    return;
  }

  // 編號圖鑑
  const sel = $("dexCatSel");
  sel.innerHTML = `<option value="all">全部類別</option>` + DEX_CAT_ORDER.map(c => {
    const found = [...groups.keys()].filter(k => SPECIES_CAT.get(k) === c).length;
    return `<option value="${c}"${dexCat === c ? " selected" : ""}>${CATS[c]} ${found}/${CAT_TOTAL[c]}</option>`;
  }).join("");
  const fbox = $("dexFilter");
  fbox.innerHTML = "";
  [["all", "全部"], ["found", "已發現"], ["missing", "未發現"], ["shiny", "✦異色"]].forEach(([id, text]) => {
    const b = document.createElement("button");
    b.className = "chip" + (dexFilter === id ? " on" : "");
    b.textContent = text;
    b.onclick = () => { dexFilter = id; renderDex(); };
    fbox.appendChild(b);
  });
  $("btnHints").setAttribute("aria-pressed", String(!!settings.hints));
  const q = dexQuery.trim().toLowerCase();
  const qNum = /^\d+$/.test(q) ? +q : null;
  const keys = DEX_ORDER.filter(k => {
    const list = groups.get(k);
    if (dexCat !== "all" && SPECIES_CAT.get(k) !== dexCat) return false;
    if (dexFilter === "found" && !list) return false;
    if (dexFilter === "missing" && list) return false;
    if (dexFilter === "shiny" && !(list && list.some(c => c.shiny))) return false;
    if (q) {
      if (qNum !== null) return String(dexNo(k)).includes(q);
      if (!list && !settings.hints) return false;
      return entryName(k).toLowerCase().includes(q) || enName(k).toLowerCase().includes(q);
    }
    return true;
  });
  $("dexCount2").textContent = `顯示 ${keys.length} 筆・點一下查看圖鑑頁`;
  const grid = $("speciesGrid");
  grid.innerHTML = "";
  $("speciesEmpty").classList.toggle("hidden", keys.length > 0);
  const frag = document.createDocumentFragment();
  for (const k of keys) frag.appendChild(entryTile(k, groups.get(k)));
  grid.appendChild(frag);
}

function calendarView(defs, cards) {
  const wrap = document.createElement("div");
  wrap.className = "cal-wrap";
  const owned = new Map(cards.filter(c => c.special && c.special.startsWith("day_")).map(c => [c.special, c]));
  const now = new Date(), tm = now.getMonth() + 1, td = now.getDate();
  for (let m = 1; m <= 12; m++) {
    const days = defs.filter(d => d.month === m);
    const block = document.createElement("div");
    block.className = "cal-month";
    block.innerHTML = `<h4>${m} 月<span>${days.filter(d => owned.has(d.id)).length}/${days.length}</span></h4>`;
    const grid = document.createElement("div");
    grid.className = "cal-grid";
    for (const d of days) {
      const card = owned.get(d.id);
      const cell = document.createElement(card ? "button" : "div");
      cell.className = "cal-cell" + (card ? " got" : "") + (m === tm && d.day === td ? " today" : "") + (d.rarity !== "N" ? " r-" + d.rarity : "");
      if (card) { cell.style.backgroundImage = `url(${card.px})`; cell.onclick = () => showCard(card, { dex: true }); }
      cell.innerHTML = `<span>${d.day}</span>`;
      grid.appendChild(cell);
    }
    block.appendChild(grid);
    wrap.appendChild(block);
  }
  return wrap;
}

function setList(defs, cards, stats) {
  const wrap = document.createElement("div");
  wrap.className = "set-list";
  const sorted = [...defs].map(d => ({ d, prog: setProgress(d.set, stats), owned: cards.find(c => c.special === d.id) }))
    .sort((a, b) => (!!b.owned - !!a.owned) || (b.prog.filter(p => p.done).length / b.prog.length - a.prog.filter(p => p.done).length / a.prog.length));
  for (const { d, prog, owned } of sorted) {
    const done = prog.filter(p => p.done).length;
    const row = document.createElement(owned ? "button" : "div");
    row.className = "set-row" + (owned ? " done" : "");
    const r = rarityById(d.rarity);
    const art = owned ? `<img src="${owned.px}" alt="">` : "？";
    row.innerHTML = `<div class="set-art" style="--bc:${owned ? r.color : "#25274a"}">${art}</div>
      <div class="set-body"><div class="set-top"><b></b><span style="color:${r.color}">${r.id}</span><span class="cnt">${owned ? "完成！" : `${done}/${prog.length}`}</span></div>
      <div class="bar"><i style="width:${done / prog.length * 100}%"></i></div><div class="set-items"></div></div>`;
    row.querySelector("b").textContent = d.name;
    const items = row.querySelector(".set-items");
    for (const p of prog) {
      const sp = document.createElement("span");
      sp.className = p.done ? "ok" : "";
      sp.textContent = (p.done ? "✓" : "・") + p.n;
      items.appendChild(sp);
    }
    if (owned) row.onclick = () => showCard(owned, { dex: true });
    wrap.appendChild(row);
  }
  return wrap;
}

function entryTile(k, list) {
  const b = document.createElement("button");
  b.className = "entry-tile" + (list ? "" : " missing");
  const no = `<span class="no">${String(dexNo(k)).padStart(4, "0")}</span>`;
  if (list) {
    const best = [...list].sort(byRank)[0];
    b.style.setProperty("--bc", rarityById(best.rarity).color);
    b.innerHTML = `${no}<img src="${best.px}" alt="" loading="lazy"><span class="nm"></span>${list.some(c => c.shiny) ? '<span class="sh">✦</span>' : ""}`;
    b.querySelector(".nm").textContent = entryName(k);
  } else {
    b.innerHTML = `${no}<div class="q">？</div><span class="nm"></span>`;
    b.querySelector(".nm").textContent = settings.hints ? entryName(k) : "？？？";
  }
  b.onclick = () => openEntry(k);
  return b;
}

// 圖鑑頁
const TOD_ZH = { dawn: "清晨", morning: "上午", noon: "正午", afternoon: "午後", dusk: "黃昏", night: "夜晚", midnight: "深夜" };
function openEntry(key) {
  openSpeciesKey = key;
  const list = (groupBySpecies(loadCards()).get(key) || []).sort(byRank);
  const found = list.length > 0;
  $("entryNo").textContent = dexNoText(key);
  const title = $("spTitle");
  title.textContent = found || settings.hints ? entryName(key) : "？？？";
  const sm = document.createElement("small");
  sm.textContent = found || settings.hints ? enName(key) : "尚未發現";
  title.appendChild(sm);
  const art = $("entryArt");
  if (found) {
    const best = list[0];
    art.style.setProperty("--bc", rarityById(best.rarity).color);
    art.innerHTML = `<img src="${best.px}" alt="">`;
  } else {
    art.style.setProperty("--bc", "#25274a");
    art.textContent = "？";
  }
  const meta = $("entryMeta");
  const rows = [["編號", dexNoText(key)], ["類別", CATS[SPECIES_CAT.get(key)] || "—"]];
  if (found) {
    const first = [...list].sort((a, b) => a.createdAt - b.createdAt)[0];
    const d = new Date(first.createdAt);
    rows.push(["首次發現", `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${TOD_ZH[first.tod] || ""}`]);
    rows.push(["收藏", `${list.length} 張`]);
    rows.push(["最高稀有度", list[0].rarity]);
    rows.push(["異色", list.some(c => c.shiny) ? "✦ 已收集" : "未收集"]);
  } else {
    rows.push(["狀態", "尚未發現"]);
  }
  meta.innerHTML = "";
  for (const [k, v] of rows) {
    const dt = document.createElement("dt"); dt.textContent = k;
    const dd = document.createElement("dd"); dd.textContent = v;
    meta.append(dt, dd);
  }
  $("entryText").textContent = found ? entryText(key)
    : settings.hints ? `還沒拍到「${entryName(key)}」。找找看身邊有沒有吧！` : "還沒拍到這個物種。開啟「提示」可以看到它的名字。";
  // 小知識：拍到後解鎖
  const cat = SPECIES_CAT.get(key);
  const fact = $("entryFact");
  fact.innerHTML = "";
  const fl = document.createElement("b");
  fl.textContent = found ? "小知識" : "小知識（未解鎖）";
  const ft = document.createElement("span");
  ft.textContent = found ? (FACTS[key] || entryText(key, 1)) : "拍到這個物種後，就能解鎖它的小知識。";
  fact.append(fl, ft);
  fact.classList.toggle("locked", !found);
  const info = $("entryInfo");
  info.innerHTML = "";
  const diff = difficulty(key, cat);
  for (const [k, v] of [["常見地點", WHERE[cat] || "—"], ["發現難度", starText(diff)], ["拍攝技巧", TIPS[cat] || "—"]]) {
    const dt = document.createElement("dt"); dt.textContent = k;
    const dd = document.createElement("dd"); dd.textContent = v;
    if (k === "發現難度") dd.className = "stars d" + diff;
    info.append(dt, dd);
  }
  // 同類別的鄰居（前後各兩個）
  const groupsNow = groupBySpecies(loadCards());
  const idx = DEX_ORDER.indexOf(key);
  const near = $("entryNear");
  near.innerHTML = "";
  for (const d of [-2, -1, 1, 2]) {
    const k2 = DEX_ORDER[idx + d];
    if (k2 && SPECIES_CAT.get(k2) === cat) near.appendChild(entryTile(k2, groupsNow.get(k2)));
  }
  near.previousElementSibling.classList.toggle("hidden", !near.children.length);
  const rar = $("entryRar");
  rar.innerHTML = found ? RARITIES.map(r => {
    const n = list.filter(c => c.rarity === r.id).length;
    return `<span class="${n ? "" : "zero"}" style="color:${r.color}">${r.id} ×${n}</span>`;
  }).join("") : "";
  const box = $("fuseBox");
  box.innerHTML = "";
  if (found) {
    let any = false;
    for (const r of RARITIES.slice(0, -1)) {
      const same = list.filter(c => c.rarity === r.id);
      if (same.length < 3) continue;
      any = true;
      const next = RARITIES[RARITIES.indexOf(r) + 1];
      const b = document.createElement("button");
      b.className = "btn";
      b.textContent = `合成：3 張 ${r.id} → 1 張 ${next.id}（持有 ${same.length} 張）`;
      b.onclick = () => doFuse(key, r.id);
      box.appendChild(b);
    }
    if (!any) box.innerHTML = `<p>同物種集滿 3 張相同稀有度，就能合成更高一階的卡。</p>`;
  }
  $("spSub").textContent = found ? `收藏的卡片（${list.length}）` : "";
  const grid = $("spGrid");
  grid.innerHTML = "";
  for (const c of list) grid.appendChild(cardItem(c));
  $("speciesView").classList.remove("hidden");
  $("speciesView").scrollTop = 0;
}
const openSpecies = openEntry;
function stepEntry(dir) {
  if (!openSpeciesKey) return;
  const i = DEX_ORDER.indexOf(openSpeciesKey);
  openEntry(DEX_ORDER[(i + dir + DEX_ORDER.length) % DEX_ORDER.length]);
}
function closeSpecies() { openSpeciesKey = null; $("speciesView").classList.add("hidden"); }

async function doFuse(key, rarity) {
  const list = (groupBySpecies(loadCards()).get(key) || []).filter(c => c.rarity === rarity)
    .sort((a, b) => a.createdAt - b.createdAt).slice(0, 3);
  if (list.length < 3) return;
  const next = RARITIES[RARITIES.findIndex(r => r.id === rarity) + 1];
  if (!confirm(`要把 3 張 ${rarity}「${speciesName(key)}」合成為 1 張 ${next.id} 嗎？原本的 3 張會消失。`)) return;
  const date = new Date();
  const fused = { ...fuseCards(list, date), id: newId(), no: nextNo(), createdAt: date.getTime(), shiny: list.some(c => c.shiny) };
  list.forEach(c => removeCard(c.id));
  if (!addCard(fused)) { toast("儲存空間已滿，合成失敗"); list.forEach(c => addCard(c)); return; }
  await queueSpecials(fused, null, date, "fuse");
  updateDexCount();
  refreshDex();
  await showCard(fused, { reveal: true, dex: true });
}

function refreshDex() {
  if (!$("dexView").classList.contains("hidden")) renderDex();
  if (openSpeciesKey) openSpecies(openSpeciesKey);
}

$("btnDex").onclick = () => { renderDex(); $("dexView").classList.remove("hidden"); };
$("btnDexClose").onclick = () => { closeSpecies(); $("dexView").classList.add("hidden"); };
$("btnSpClose").onclick = closeSpecies;
$("btnEntryPrev").onclick = () => stepEntry(-1);
$("btnEntryNext").onclick = () => stepEntry(1);
$("btnHints").onclick = () => { settings.hints = !settings.hints; saveSettings(); renderDex(); };
$("dexCatSel").onchange = e => { dexCat = e.target.value; renderDex(); };
let searchTimer;
$("dexSearch").oninput = e => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { dexQuery = e.target.value; renderDex(); }, 200); };
// 圖鑑頁左右滑動切換
(() => {
  let x0 = null, y0 = null;
  const v = $("speciesView");
  v.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
  v.addEventListener("touchend", e => {
    if (x0 === null) return;
    const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.5) stepEntry(dx < 0 ? 1 : -1);
    x0 = null;
  }, { passive: true });
})();
document.querySelectorAll(".tabs .tab").forEach(t => t.onclick = () => { dexTab = t.dataset.tab; renderDex(); });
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
updateLucky();
$("luckyBar").onclick = () => toast("每天都有不同的幸運物。拍到它，那張卡的稀有度會提升一階（每天一次），還能解鎖特殊卡「幸運降臨」！");
initAI(setAiPill);
startCamera();
