---
title: 開發
description: 專案結構和本機開發指令。
---

## 專案結構

- 根目錄：Chrome 擴充功能
- `site/`：這個網站（GitHub Pages）

## 擴充功能指令

- `yarn start`：開發用建置，檔案有變動會自動重建
- `yarn build`：正式版建置
- `yarn lint`：程式碼檢查
- `yarn test`：測試
- `yarn typecheck`：型別檢查

建置結果在 `dist/`，開發時到 `chrome://extensions` 載入這個資料夾。

## 網站指令

- `yarn site:dev`：啟動開發伺服器
- `yarn site:build`：建置網站
- `yarn site:preview`：預覽建置結果
- `yarn site:check`：檢查型別和內容

## 開發限制

- 不使用後端服務。
- 維持既有的資料流：UI → reducers → epics → store。
- 不要手動修改 `dist/`。
- 所有指令都用 Yarn 執行。
