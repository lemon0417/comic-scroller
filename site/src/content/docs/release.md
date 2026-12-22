---
title: 發布
description: 擴充功能和網站的建置與部署流程。
---

## 擴充功能

每次發布會在 GitHub Releases 附上這些檔案：

- `comic-scroller-<版本>.zip`
- `comic-scroller-<版本>.crx`
- `latest-release.json`

擴充功能的新版提示會直接讀取 GitHub Releases 上的 `latest-release.json`。

## 網站

- 推送到 `master` 會觸發 Pages 部署流程。
- 網站用 Astro 建置，由 GitHub Actions 部署。
- GitHub Pages 的發布來源要設為 **GitHub Actions**。

## 指令

- 在根目錄執行 `yarn build` 會建置擴充功能。
- `yarn site:build` 會建置網站。
- 擴充功能的 `dist/` 不會拿來當網站輸出。
