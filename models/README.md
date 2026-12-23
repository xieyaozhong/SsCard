# 辨識模型

`clip-*.bin` 是 [TinyCLIP](https://github.com/microsoft/Cream/tree/main/TinyCLIP) ViT-45M/32（LAION+YFCC-400M）的影像編碼器，
授權為 MIT License（Copyright (c) Microsoft Corporation），授權全文見 `LICENSE-TinyCLIP.txt`。

- `clip-w0.bin`～`clip-w4.bin`：共用權重（GPTQ 校準、31 級整數，gzip 後切成 5 段）
- `clip-cpu.bin`、`clip-gpu.bin`：兩種執行方式的模型骨架，載入時由 `js/ai-core.js` 和權重組合
- `labels.bin`：約 2500 個物種名稱的文字特徵（int8，每列 512 維），順序見 `js/vocab.js`
