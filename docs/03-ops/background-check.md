# Background Check（僅 dev）

## 用途
驗證背景更新流程：實際掃描已追蹤作品，刷新章節快取、更新提醒與 badge。

## 使用方式
1. `yarn start` 建置 dev 版本
2. 重新載入 extension（dist/）
3. 開啟 `manage.html` → `開發者` → `執行背景檢查`
4. 也可直接開啟 `manage.html?tab=developer`

## 輸出
結果直接顯示在頁籤內，不額外建立 Chrome notification：
- 完成時間、檢查作品數、有更新作品數、新增提醒數、錯誤數
  - 「有更新作品」以作品計，本輪至少新增一筆提醒才算；「新增提醒」以章節計（badge 前後差）
- 沒有追蹤作品時正常顯示零筆；部分作品失敗仍顯示本輪結果
- 執行中禁止重複送出，並停用同一 manage 頁面的書庫寫入操作
- 等待回應超過 120 秒會顯示可重試錯誤；背景工作可能仍在執行

## 更新語意
- 每 10 分鐘一輪，只檢查到期的作品（`isSeriesCheckDue()`，容許提早 5 分鐘以對齊輪次）；手動檢查略過到期限制
  - 成功、`unreadable`、`moved`：間隔 30 分鐘
  - `blocked`、`unavailable`：30 分鐘起，每次連續失敗加倍，最長 24 小時
  - `network`：下一輪就重試
  - reader 從網站成功載入該作品時清除 `failure`，恢復 30 分鐘間隔
- 每輪最多處理 20 本，站點 HTTP concurrency 固定為 4、同一站點最多 2，單筆 request 有 timeout
- DM5 只使用 RSS 章節來源；8comic／漫畫櫃／包子漫畫／MYCOMIC 由作品 HTML 投影章節快照
- 背景只刷新完整章節快照與 updates，不更動 title、cover、作品 URL 或閱讀進度
- 新章節在寫入的同一個 transaction 內，以當下的 checkpoint（`latestChapterID`／`latestChapterIDsByGroup`）比對，並排除已讀章節；抓取期間 reader 推進 checkpoint 不會重複產生提醒
- checkpoint 不存在或已從章節列表消失時只重建 baseline，不回報更新（匯入 dump 後的第一輪屬此情況）
- 每部作品的結果寫入 `subscriptions` row，供追蹤列表顯示：成功更新 `succeededAt` 並清除 `failure`；失敗累計 `failure: { kind, count }`；本機寫入失敗不算網站問題，只更新 `checkedAt`
- `failure.kind`：`unavailable`（404／410／`SeriesUnavailableError`）、`blocked`（401／403／429）、`network`（逾時、無回應、其他 HTTP 錯誤）、`unreadable`（無法解析）、`moved`（換了 ID 但無法確認是同一部）
- 站點丟出 `SeriesMovedError` 時，以新網址重新抓取章節，再由 `moveSeries()` 在單一 transaction 把 series／chapters／reads／subscriptions／history／updates 搬到新 ID，之後照常比對更新
  - 新章節列表必須與原有章節至少有一章相同，否則不搬移
  - 新 ID 已有資料時合併：已讀取聯集、閱讀位置取較新者；新 ID 尚未追蹤時沿用較舊的更新 checkpoint
  - 搬移的 signal 帶 `movedSeries`（新舊 ID），不併入批次、立即送出；開著的 reader 會改用新 ID 繼續閱讀，不關閉分頁
- 離線（`navigator.onLine` 為 false）時略過整輪，不更新任何檢查結果
- 同一輪 repository invalidation 會合併成一個 library signal（作品搬移除外）
- 每部作品新增提醒後立即更新 badge，不等整輪結束
- 執行期間每 20 秒呼叫一次 extension API，避免 service worker 閒置 30 秒被 Chrome 終止

## 注意
- 僅 `development` 模式提供入口；正式版與其他 mode 都不提供
- 多次請求或定時掃描撞期時共用既有執行中工作
- alarm 週期與程式常數不同時會重建，保留原本下次執行時間（不晚於新週期）
- 新版本通知：`latest-release.json` 的 `releaseUrl` 必須在本 repo 的 GitHub releases 底下，否則整份 metadata 視為無效
- 新版本通知在寫入 `notifiedVersion` 後才建立；系統封鎖通知時該版本不會再跳通知，但頁內提示仍會顯示
- 需要在 `chrome://extensions` 查看 service worker log；dev 版的 worker 一律輸出（沒有 `localStorage`，不受除錯記錄開關控制），檢查失敗記為 `background:check-failed`
