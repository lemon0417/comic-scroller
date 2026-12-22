---
title: 安裝
description: 從 GitHub Releases 安裝和更新 Comic Scroller。
---

## 安裝步驟

1. 到 [Releases](https://github.com/lemon0417/comic-scroller/releases/latest) 下載 `comic-scroller-<版本>.zip`。
2. 解壓縮到一個不會刪掉的資料夾。Chrome 每次都會從這個資料夾載入擴充功能。
3. 在 Chrome 網址列輸入 `chrome://extensions`。
4. 打開右上角的「**開發人員模式**」。
5. 按「**載入未封裝項目**」，選剛才解壓縮的資料夾，也就是裡面有 `manifest.json` 的那一層。

裝好之後，到支援的網站點開任一章節，就會自動用 Comic Scroller 的閱讀器開啟。

## 更新

目前要手動更新。有新版時，彈窗和書庫會顯示提示。

1. 下載新版的 zip。
2. 解壓縮後，用新檔案取代原本資料夾裡的內容。
3. 回到 `chrome://extensions`，按 Comic Scroller 的重新載入按鈕。

資料夾位置不變，追蹤清單和閱讀紀錄就會保留。更新前可以先到書庫的「選項」匯出備份。

## 關於 `.crx`

Releases 也有附 `.crx` 檔，但一般使用建議用 zip 安裝。
