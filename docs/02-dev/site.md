# Site 與 Pages

## 目標
- `site/` 是 GitHub Pages 的原始碼。
- extension 與網站共用同一個 repo，但分開建置與部署。
- 不再維護舊的 `gh-pages` branch 內容。

## Workspace 結構
- repo root：Chrome Extension 專案
- `site/`：Astro + Starlight 網站

## 常用指令
- `yarn site:dev`：啟動網站開發伺服器
- `yarn site:build`：建置網站
- `yarn site:preview`：預覽網站 build
- `yarn site:check`：執行 Astro 型別與內容檢查

## 部署
- GitHub Pages 來源應設為 `GitHub Actions`
- `.github/workflows/pages.yml` 會從 `master` push 自動部署 `site/`
- extension 的 `yarn build` 與網站的 `yarn site:build` 分開處理

## 維護原則
- 不要把 extension 的 `dist/` 當成 Pages 輸出
- 不要在 `gh-pages` branch 直接手改內容
- 文件內容放在 `site/src/content/docs/`，首頁文案放在 `site/src/i18n/home.ts`
- 外觀規範見 `DESIGN.md` 第 8 節

## 頁面與語言
- 繁體中文為預設語言，使用根網址；英文在 `/en/`。兩種語言的頁面要一起更新
- `/install/` 不可改名或移除：擴充功能的新版提示會連到這裡
- 首頁是獨立頁面（`site/src/components/Home.astro`），其餘頁面由 Starlight 產生；兩者共用 `tokens.css` 與 `starlight-theme` 深淺色設定

## 首頁擷圖
- 檔案在 `site/public/showcase/`，介面改版後要重拍：
  - `reader-bar.webp`：閱讀器工具列（1280px 寬，2x）
  - `reader-bar-narrow.webp`：窄版工具列（390px 寬，2x）
  - `reader-strip.webp`：工具列以下的長畫面，須包含一個章節交界
  - `popup.webp`：彈窗（520×640，2x）
  - `library.webp`：書庫追蹤頁的封面檢視（1280×800，2x）
- 用全新設定檔的 Chromium 載入 production build，搭配示範書庫資料；不使用個人書庫
- 漫畫頁、封面與作品名稱一律打馬賽克，並寫進圖片像素，不用 CSS 模糊：
  - 圖片在頁面載入前先縮成粗格（漫畫頁橫向約 26 格，封面約 9 格）再放大
  - 作品名稱先換成隨機文字再打馬賽克；章節名稱只留「第 N 話」，副標會透露作品
- 同一章節只能開一個閱讀器分頁，重拍時不要同時開啟
- 未打馬賽克的原圖不可提交
