# SsCard 像素相機

拍下身邊的東西，AI 在手機上直接辨識照片內容，轉成像素卡片，自動取名、抽出稀有度與技能，還能組隊冒險、尋寶、收服怪獸。

網址：https://xieyaozhong.github.io/SsCard/

照片只在你的裝置上處理，不會上傳到任何伺服器。

## 功能
- **像素相機**：即時像素化取景（32–128 像素、8 種色盤、抖動效果），取景時就顯示 AI 看到什麼；快門會連拍三張挑最清楚的一張
- **AI 辨識 2482 種物種**：動物、植物、花卉、蔬果、料理小吃、甜點、飲料、地標、文具、玩具、家電……全部繁體中文
- **教 AI**：認錯時可以改選其他猜測，或搜尋正確答案；教過之後，下次拍到很像的東西就會認得
- **卡片**：名字、稀有度（N / R / SR / SSR / UR）、屬性（火水木光暗土風）、能力值、技能、等級、說明；5% 機率出現 ✦異色卡；三張同稀有度可合成高一階
- **編號圖鑑**：No.0001–2482，每種都有圖鑑頁；第一版的編號不變
- **特殊卡 932 張**：日曆 366、組合 126、大師 120、紀念日 54、成就 41、冒險 36、曆法 27（時辰、星期、月相）、節氣 24、挑戰 24、現象 21、怪獸 18、節日 17、工匠 15、星座 12、生肖 12、時光 11、色彩 8
- **怪獸 220 種**：10 個家族 × 7 種屬性 × 3 個型態，加上 10 隻頭目，全部由程式繪製
- **遊玩**：冒險地圖（10 章 60 關＋困難模式）、無盡塔、限時尋寶（用鏡頭找東西）、像素猜謎、翻牌記憶、好友對戰（把隊伍做成連結傳給朋友）
- **養成**：對戰經驗值、金幣訓練、每日任務、連續登入、怪獸卡包、異色藥水、幸運餅乾
- **離線可用**：安裝成 App 後，沒有網路也能拍照與遊玩；資料可備份與還原

## 對戰規則
三張卡一隊，一次上場一張。水剋火、火剋木、木剋土、土剋風、風剋水，光暗互剋（有利 ×1.5、不利 ×0.7）。攻擊和防禦會累積能量，技能消耗能量。每次行動都有時機條，停在黃色區塊傷害最高。技能由卡片的類別決定（例如狗的「忠犬守護」、甜點的「甜蜜誘惑」）。

## 辨識方式
辨識全部在瀏覽器的背景執行緒進行：
1. EfficientNet-Lite2：ImageNet 1000 類細分類（狗種、鳥種）
2. EfficientDet-Lite0：找出畫面主角的位置
3. TinyCLIP ViT-45M/32：圖文模型，涵蓋全部物種（`models/`，第一次使用會下載約 26 MB，之後從快取載入）
4. BlazeFace：判斷是不是人物

用 628 張維基百科條目照片測試（每個物種一張）：第二版新增的物種第一名命中 57%、前五名 81%；第一版原有的物種第一名命中 73%、前五名 90%。

## 檔案
- `index.html`、`css/`：介面
- `js/main.js`：進入點與分頁；`camera.js`、`capture.js`：相機與拍照流程；`cardview.js`：卡片畫面；`dexview.js`：圖鑑；`play.js`：冒險與編隊；`battleview.js`：對戰畫面；`games.js`：尋寶、猜謎、翻牌、好友對戰；`tasks.js`：任務與商店；`me.js`：設定與備份
- `js/ai.js`、`ai-core.js`、`ai-worker.js`、`vocab.js`、`labels.js`：辨識
- `js/cardgen.js`、`battle.js`、`adventure.js`、`monsters.js`、`specials.js`、`specials2.js`、`targets.js`：卡片、對戰、關卡、怪獸、特殊卡、尋寶目標
- `js/pixel.js`、`render.js`、`art.js`、`scene.js`：像素化與繪圖
- `js/store.js`、`player.js`：資料儲存（IndexedDB 與 localStorage）；`sw.js`：離線支援

更新程式時，把所有 `?v=14` 和 `sw.js` 的 `sscard-app-v14` 一起加一號。

## 授權
- 字型：[俐方體11號 Cubic 11](https://github.com/ACh-K/Cubic-11)（SIL OFL 1.1，見 `fonts/Cubic_11-LICENSE.txt`）
- [TinyCLIP](https://github.com/microsoft/Cream/tree/main/TinyCLIP)（MIT，見 `models/LICENSE-TinyCLIP.txt`）、[MediaPipe](https://github.com/google-ai-edge/mediapipe)（Apache 2.0）
