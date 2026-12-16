# Tabi 旅伴手帳

三人一起規劃東京與富士山旅行，從每日行程查交通、找餐廳，也能共同提案、分帳和整理行前待辦。

[開啟線上手帳（公開唯讀）](https://fuji-tabi-27.joe1560-6950.chatgpt.site/?share=c424f1513f69418ba92d4babcc33094e)　·　[下載最新原始碼 ZIP](https://github.com/jokk1560/Tabi/archive/refs/heads/main.zip)　·　[查看待審修改](https://github.com/jokk1560/Tabi/pulls)

線上手帳顯示公開行程。請在本機用範例資料測試修改。GitHub 的 main 分支與正式網站分開管理，提交或合併程式碼都不會自動上線。

## 給協作者與 AI

1. **取得程式碼**　下載上方 ZIP 並解壓縮，或從 [Fork 專案](https://github.com/jokk1560/Tabi/fork) 建立自己的副本。開始前先看待審修改，避免重複開發。
2. **修改並測試**　從最新 main 建立功能分支，一次處理一個問題。沿用繁體中文介面，檢查手機版排版。只使用示範資料，請勿提交真實行程、憑證、個資或資料庫備份。
3. **交回原專案**　有 GitHub 授權的協作者可將分支推到自己的 Fork，再[建立 Pull Request](https://github.com/jokk1560/Tabi/compare)（選擇 compare across forks，目標為 `jokk1560/Tabi` 的 `main`）。沒有 GitHub 寫入工具的 AI 可交付 `.patch` 或修改檔 ZIP，保留相對路徑並附上基準版本。
4. **提供驗收證據**　列出解決的問題、改動檔案、重現步驟、測試結果、未驗證項目及風險。介面改動請附使用模擬資料的前後截圖。請保留修改供審查，勿自行部署。

## 原始碼與正式版的差異

V25 初始快照包含 React 介面、API、Worker、D1 遷移檔、交通資料及測試。初始資料採用虛構旅伴與示範行程，沒有正式資料庫、帳號或 Git 歷史。日期仍沿用 2027 東京富士山行程。

## 本機開發

使用 Node.js 22.13 以上，執行 npm ci、npm run dev。型別檢查使用 npx tsc --noEmit。scripts/test-* 為各功能的 Node 測試，部分測試使用原始預設行程，換成示範資料後須另行核對。

## 部署

原站依賴 Sites 登入身分標頭與 D1 的 DB 綁定。異地部署前必須建立自己的資料庫、套用 drizzle 遷移、配置可信任的身分驗證並阻擋外部偽造身分標頭。不要直接公開後端。GitHub Pages 只能承載靜態內容，無法直接運行完整多人版。此快照不會同步更新原網站。
