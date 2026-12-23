// 背景執行緒：把辨識工作移出畫面執行緒，取景才不會卡
importScripts("ai-core.js" + self.location.search);
const post = (m, t) => self.postMessage(m, t || []);
self.onmessage = async ({ data }) => {
  const { id, op } = data;
  try {
    let out;
    if (op === "init") out = await self.SsAI.init(data.cfg, s => post({ ev: "state", s }));
    else if (op === "pro") { await self.SsAI.loadPro(); out = self.SsAI.state(); }
    else if (op === "recognize") out = self.SsAI.recognize(new ImageData(new Uint8ClampedArray(data.buf), data.size, data.size));
    else if (op === "live") out = self.SsAI.live(new ImageData(new Uint8ClampedArray(data.buf), data.size, data.size), data.deep);
    else if (op === "focus") out = self.SsAI.focus(new ImageData(new Uint8ClampedArray(data.buf), data.size, data.size));
    else if (op === "reset") { self.SsAI.resetLive(); out = true; }
    post({ id, out });
  } catch (e) { post({ id, err: String(e && e.message || e) }); }
};
