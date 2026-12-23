// 介面小工具：建立元素、提示、對話框、音效
export const $ = id => document.getElementById(id);
export const sleep = ms => new Promise(r => setTimeout(r, ms));
export const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const pad = (n, l = 4) => String(n).padStart(l, "0");
export const newId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(16).slice(2));
export const dayKey = (d = new Date()) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
// el("div.cls#id", { onclick, style, ... }, 子元素…)：文字一律當純文字處理
export function el(spec, props, ...kids) {
  const [, tag, id, cls] = spec.match(/^([a-z0-9]+)?(?:#([\w-]+))?((?:\.[\w-]+)*)$/i) || [], n = document.createElement(tag || "div");
  if (id) n.id = id; if (cls) n.className = cls.split(".").filter(Boolean).join(" ");
  if (props && (typeof props !== "object" || props instanceof Node || Array.isArray(props))) { kids.unshift(props); props = null; }
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null) continue;
    if (k === "style") for (const [a, b] of Object.entries(v)) a.startsWith("--") ? n.style.setProperty(a, b) : (n.style[a] = b);
    else if (k === "data") Object.assign(n.dataset, v); else if (k in n && k !== "list") n[k] = v; else n.setAttribute(k, v);
  }
  n.append(...kids.flat(3).filter(x => x != null && x !== false).map(x => (x instanceof Node ? x : document.createTextNode(String(x)))));
  return n;
}
// 清空後放進新內容（會略過 false、null）
export const fill = (n, ...kids) => { n.replaceChildren(...kids.flat(3).filter(x => x != null && x !== false && x !== "")); return n; };
export const btn = (text, onclick, cls = "") => el("button.btn", { onclick, type: "button", className: "btn " + cls }, text);

// 模組之間的通知：emit("cards")、emit("page", id)…
const subs = new Map();
export const on = (ev, fn) => { if (!subs.has(ev)) subs.set(ev, new Set()); subs.get(ev).add(fn); return () => subs.get(ev).delete(fn); };
export const emit = (ev, data) => { for (const f of subs.get(ev) || []) { try { f(data); } catch (e) { console.error(ev, e); } } };

let toastTimer;
export function toast(msg, ms = 2400) {
  const t = $("toast"); t.textContent = msg; t.classList.add("show");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("show"), ms);
}

// 對話框：回傳按下的值；點背景等於取消（null）
export function dialog({ title, body, buttons = [["好", true]], cls = "" }) {
  return new Promise(res => {
    const last = document.activeElement;
    const close = v => { back.remove(); document.removeEventListener("keydown", esc, true); try { last?.focus?.({ preventScroll: true }); } catch {} res(v); };
    const esc = e => { if (e.key === "Escape") { e.stopPropagation(); close(null); } };
    const box = el("div.dlg", { role: "dialog", ariaModal: "true", className: "dlg " + cls }, title && el("h3", title), typeof body === "string" ? el("p", body) : body,
      el("div.dlg-btns", buttons.map(([t, v, c]) => btn(t, () => { sfx("tap"); close(v); }, c || ""))));
    const back = el("div.dlg-back", { onclick: e => { if (e.target === back) close(null); } }, box);
    box.close = close; document.body.append(back); document.addEventListener("keydown", esc, true);
    (box.querySelector("input, textarea") || box.querySelector(".dlg-btns .btn:last-child"))?.focus({ preventScroll: true });
  });
}
export const ask = (title, body, yes = "確定", no = "取消", danger = false) => dialog({ title, body, buttons: [[no, false, "ghost"], [yes, true, danger ? "danger" : ""]] }).then(v => v === true);

// ---------- 音效（即時合成的 8 位元音色，沒有音檔） ----------
let ac = null, sound = true;
export const setSound = v => { sound = v; };
function tone(f, t0, d, { type = "square", vol = 0.05, to = null } = {}) {
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + t0;
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d + 0.02);
}
function noise(t0, d, vol = 0.06, hp = 800) {
  const n = Math.floor(ac.sampleRate * d), b = ac.createBuffer(1, n, ac.sampleRate), a = b.getChannelData(0); for (let i = 0; i < n; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ac.createBufferSource(), g = ac.createGain(), f = ac.createBiquadFilter(); f.type = "highpass"; f.frequency.value = hp; g.gain.value = vol; s.buffer = b; s.connect(f).connect(g).connect(ac.destination); s.start(ac.currentTime + t0);
}
const FX = {
  tap: () => tone(620, 0, 0.05, { vol: 0.025 }), shutter: () => { noise(0, 0.06, 0.09, 2000); noise(0.09, 0.05, 0.07, 1400); },
  flip: () => tone(300, 0, 0.16, { to: 900, type: "triangle", vol: 0.06 }),
  N: () => tone(520, 0, 0.12), R: () => [520, 660].forEach((f, i) => tone(f, i * 0.09, 0.14)), SR: () => [520, 660, 880].forEach((f, i) => tone(f, i * 0.09, 0.16)),
  SSR: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.09, 0.2)), UR: () => [523, 659, 784, 1047, 1319, 1568, 2093].forEach((f, i) => { tone(f, i * 0.08, 0.24); tone(f / 2, i * 0.08, 0.24, { type: "triangle" }); }),
  coin: () => { tone(988, 0, 0.07); tone(1319, 0.07, 0.18); }, hit: () => { noise(0, 0.1, 0.09, 500); tone(180, 0, 0.12, { to: 70 }); }, crit: () => { noise(0, 0.18, 0.13, 400); tone(320, 0, 0.2, { to: 60, type: "sawtooth" }); },
  skill: () => { tone(400, 0, 0.25, { to: 1600, type: "sawtooth", vol: 0.04 }); }, heal: () => [660, 880, 1100].forEach((f, i) => tone(f, i * 0.07, 0.16, { type: "triangle", vol: 0.07 })), guard: () => tone(240, 0, 0.12, { type: "triangle", vol: 0.09 }),
  perfect: () => { tone(1320, 0, 0.08); tone(1760, 0.07, 0.2); }, ko: () => tone(400, 0, 0.5, { to: 50, type: "sawtooth" }), win: () => [523, 523, 523, 698, 880, 1047].forEach((f, i) => tone(f, [0, 0.12, 0.24, 0.36, 0.52, 0.66][i], 0.22)),
  lose: () => [440, 392, 349, 262].forEach((f, i) => tone(f, i * 0.18, 0.28, { type: "triangle", vol: 0.08 })), found: () => [784, 988, 1175, 1568].forEach((f, i) => tone(f, i * 0.06, 0.16)), tick: () => tone(1000, 0, 0.03, { vol: 0.02 }),
  wrong: () => tone(160, 0, 0.22, { type: "sawtooth" }), level: () => [392, 523, 659, 784].forEach((f, i) => tone(f, i * 0.07, 0.2)),
};
export function sfx(name) {
  if (!sound || !FX[name] || navigator.userActivation?.hasBeenActive === false) return;   // 還沒點過畫面前瀏覽器不允許播放聲音
  try { ac = ac || new (window.AudioContext || window.webkitAudioContext)(); if (ac.state === "suspended") ac.resume(); FX[name](); } catch {}
}
export const buzz = p => { try { navigator.vibrate?.(p); } catch {} };
