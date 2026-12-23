// 舊版首頁（快取）會載入這個檔案：重新抓取新版首頁
if (!sessionStorage.getItem("sscard.refresh")) { sessionStorage.setItem("sscard.refresh", "1"); fetch("./", { cache: "reload" }).finally(() => location.reload()); }
