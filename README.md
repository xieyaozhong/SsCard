# SsCard 像素相機

拍下身邊的東西，AI 在手機上直接辨識照片內容，轉成像素卡片，並自動取名、抽出稀有度、寫一段卡片說明。

網址：https://xieyaozhong.github.io/SsCard/

## 功能
- 即時像素化取景（32–128 像素、多種復古色盤、抖動效果）
- 拍照或上傳照片 → 瀏覽器端 AI 辨識：EfficientDet 物件偵測先找出主角，再用 EfficientNet-Lite2 從多個角度細分類並綜合結果（ImageNet 1000 類 + COCO 常見物品，全部繁中名稱；人或人臉是主角時變成人物卡）
- 自動產生：名字、稀有度（N / R / SR / SSR / UR）、屬性（火水木光暗土風）、攻擊／防禦／速度、說明文字
- AI 認錯時可改選其他猜測、可自行改名
- 卡片圖鑑（存在本機瀏覽器）、下載／分享卡片圖片
- 收集要素：新物種 NEW 標示、1080 種物種圖鑑與各類別收集進度、重複卡 3 張同稀有度可合成高一階的卡

照片只在你的手機上處理，不會上傳到任何伺服器。

## 檔案
- `index.html`、`css/style.css`：介面
- `js/app.js`：相機、拍照流程、圖鑑
- `js/pixel.js`：像素化、色盤減色、影像分析
- `js/ai.js`：載入辨識模型與臉部偵測
- `js/cardgen.js`：取名、稀有度、屬性、數值、說明
- `js/render.js`：繪製卡片
- `js/labels.js`：ImageNet 1000 類繁體中文名稱

字型：[俐方體11號 Cubic 11](https://github.com/ACh-K/Cubic-11)（授權見 `fonts/Cubic_11-LICENSE.txt`）
