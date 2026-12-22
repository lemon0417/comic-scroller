# 書庫管理頁行為

這份文件定義 `popup/manage` 內「更新 / 追蹤 / 紀錄 / 選項」四個正式版分頁的資料語意，以及 app 共用的取消追蹤與清理流程。

## 管理頁定位
- `ManageApp` 是書庫管理入口，不是站點解析邏輯的一部分
- 資料來源統一來自 `getPopupFeedSnapshot()`
- UI 只表達目前 repository 狀態，不直接拼接舊 snapshot schema
- 任何 destructive action 都要先經過 custom dialog 確認，不使用原生 `confirm()`

## 單一分頁
- `manage.html` 全瀏覽器只保留一個分頁；`app.html` 同一個 `site + chapter` 只保留一個分頁
- 開啟入口（`openManagePage` / `openReaderPage`）先找既有分頁並切換過去（不重新載入、不改管理頁目前分頁），找不到才新開
- 頁面啟動時（`claimManageTab` / `claimReaderTab`）若已有較舊（tab id 較小）的相同分頁，就切到舊分頁，本分頁有上一頁就 `history.back()`（站點章節連結被導向的情況），否則關閉；只讓給較舊分頁，避免同時還原的重複分頁互相關閉
- 閱讀器以網址上目前的章節判斷；捲動換章後網址會更新，所以比對的是「正在看的章節」
- 比對 reader 分頁只看原始 `site` / `chapter` 參數，不 import `@sites/readerRoute`，避免把所有站點 adapter 打包進 popup / manage

## 作品快取語意
- 作品的 `chapterList / chapters` 屬於章節快取，不是每部作品都必須永久保存的核心資料
- 章節快取主要用於：
  - reader 章節列表
  - popup/manage 的章節標題摘要
  - background 更新比對
- `紀錄 -> 移除紀錄`、未勾選清除資料的 `取消追蹤`、以及 `更新 -> 略過 / 全部略過` 都不會直接做作品級 cascade delete
- 「清除資料」、「清理未追蹤作品」或全量 `重置資料` 會保證刪掉指定範圍的作品快取
- 取消追蹤、移除紀錄或略過更新時，若作品已不再被 `追蹤 / 紀錄 / 更新` 任一列表引用，repository 會回收殘留的 `series / chapters / reads`
- 沒有時間到期或全庫定期 GC；仍有閱讀紀錄或更新提醒的未追蹤漫畫可能長期保留資料
- 閱讀紀錄超出 50 筆後被擠出的作品，也可能留下孤兒快取，可用「清理未追蹤作品」手動回收

## 分頁語意

### 更新
- 同一作品的更新合併成一列（`groupUpdatesBySeries()`）；作品依最新一筆更新排序，列內章節由舊到新
- 分組在畫面端由已載入的 feed 計算，不另外查詢，也不改變 feed 與資料庫格式；分頁數字仍是更新章節總數
- 章節按鈕：打開該章；超過 5 章先收合，按 `還有 N 章` 展開、`收合` 收回
- `閱讀`（只有一章）／`從最早的讀起`（多章）：打開最早一筆更新章節
- `略過`（只有一章）：只移除該筆更新提醒；repository 對應 `dismissSeriesUpdate(site, comicsID, chapterID)`
- `全部略過`（多章）：移除該作品全部更新提醒；repository 對應 `dismissSeriesUpdate(site, comicsID)`（不帶 `chapterID`）
- `略過所有更新`（頁首）：先經過確認 dialog，在執行當下移除所有作品的更新提醒；repository 對應 `dismissAllUpdates()`，單一 transaction 完成，失敗則回滾
  - 不受搜尋結果影響，所以搜尋中不顯示；完成後顯示實際略過的章節數
- 單部作品的兩種略過都不動追蹤、閱讀紀錄與已讀狀態，因此不經過確認 dialog
- popup 只載入最新 50 筆更新再分組，所以不逐列顯示章節數，也不提供略過

### 追蹤
- 可切換封面與清單；選擇存在 `chrome.storage.local.uiFollowingView`（本機顯示設定，不同步、不匯出）
- 篩選：全部、有新章節、檢查失敗（有失敗作品時才出現）、以及目前有追蹤作品的各站點；篩選只留在本次頁面
- 每部作品顯示背景檢查結果：
  - `上次檢查`／`上次成功`：最近一次**成功**檢查的時間；失敗的嘗試不會更新這個時間，也不是新章節的發布時間
  - 失敗原因：可能已下架、網址已變更、網站拒絕存取、連線失敗、無法讀取；下次檢查成功後自動消失
  - `連線失敗` 連續 2 次以上才顯示，避免電腦剛喚醒或短暫斷線時誤報
  - 還沒有結果時顯示 `等待檢查`（新追蹤、匯入或升級後）
- 封面／`繼續閱讀`：打開最近可續讀章節
- `⋯` 選單：`從…讀起`（有更新時，打開最早一筆更新）、`開啟作品頁`、`取消追蹤`
- `取消追蹤`：與 app 的「取消追蹤」共用確認 dialog
- 預設行為：
  - 取消追蹤
  - 清除該作品的更新提醒
  - 預設勾選「一併清除閱讀紀錄與作品資料」，完整刪除 `series / chapters / reads / subscriptions / history / updates`
  - 關閉此作品已開啟的閱讀分頁；app 發起時先更新 badge 並完成同步嘗試，再關閉自身分頁
- 取消勾選時只取消追蹤與清除全部更新提醒，保留閱讀紀錄、已讀狀態與仍被引用的快取；失去所有列表引用的快取仍會回收

### 紀錄
- `繼續閱讀`：從最後閱讀章節繼續
- `移除紀錄`：只移除該作品的閱讀紀錄
- 不會取消追蹤
- 不會刪除更新提醒
- 不會直接做作品級刪除
- 若移除後該作品已沒有任何追蹤、更新或紀錄引用，殘留快取會被 repository 自動 GC
- repository 對應：`removeSeriesFromHistory(site, comicsID)`

### 選項
- `匯入設定`：支援 legacy JSON、dump v1、dump v2、plain JSON bytes、`.json.gz`
  - 匯入會整份取代書庫；無法辨識的檔案、未知 dump 版本或缺少清單的 dump 一律拒絕，不寫入任何資料
- `匯出設定`：匯出 compact dump v2，預設下載為 `.json.gz`
- `清理未追蹤作品`：先經過確認 dialog，在執行當下清除所有未追蹤作品的資料、閱讀紀錄、已讀狀態、更新提醒與章節快取；包含從未追蹤的漫畫和孤兒附屬資料，保留所有已追蹤作品
  - 成功後顯示實際清理數量；零筆時顯示沒有需要清理的作品
  - 關閉已刪除作品的閱讀分頁；既有未追蹤資料不會在升級時自動刪除
- `重置資料`：清空整個 library，需經過確認 dialog
- `同步精簡書庫`：
  - 使用 `chrome.storage.sync` 同步全部追蹤、最近 50 筆閱讀紀錄、最後閱讀位置、全部待讀更新與必要章節摘要
  - 完整已讀明細與章節快取保留本機；新裝置只還原最後閱讀位置，IndexedDB 仍是本機 source of truth
  - 啟用時會先 pull / merge 遠端，再 push 合併結果
  - 匯入、重置、移除、取消追蹤、批次清理、略過更新後，若同步已啟用，會嘗試 push 最新精簡資料；遠端若在上次同步後被其他裝置寫入，push 前會先 merge 並套用到本機
  - 同步使用 v2 索引 JSON + gzip + base64；可讀取 v1 舊資料，所有使用同步的裝置需升級
  - 選項頁分別顯示成功 / 失敗的原始資料大小與同步儲存大小，90 KiB 上限按壓縮後的 manifest + 分片儲存占用檢查；同時顯示上次同步、遠端更新時間及原始錯誤
  - 壓縮後仍超過 Chrome Sync 配額時顯示具體大小與原因，不自動刪減追蹤或更新提醒；完整資料仍可匯出備份
  - 同步失敗不回滾本機清理；本機刪除不會被合併加回，但同步沒有刪除標記，其他裝置刪除的項目不會從本機移除，且可能被尚未同步的裝置寫回

### 開發者（僅 development build）
- 獨立於一般「選項」，提供除錯記錄開關與手動背景檢查
- 背景檢查會實際更新已追蹤作品的章節快取、更新提醒與 badge，結果直接顯示於頁籤內
- 檢查狀態獨立於 feed 更新；執行中停用同一管理頁的書庫寫入操作
- 正式版不包含開發者工具程式碼；`?tab=developer` 會回到預設「追蹤」頁籤

## 確認 dialog 規則
- `紀錄 -> 移除紀錄`
  - 文案必須明確說明只會移除閱讀紀錄
  - 不得暗示會清除追蹤、更新或快取
- `追蹤 -> 取消追蹤`
  - 共用標題「取消追蹤作品」與按鈕「確認取消追蹤」
  - 每次開啟皆預設勾選「清除資料」，不記住上次取消勾選的選擇
  - 文案明示清理無法復原，並會關閉相關閱讀分頁；取消勾選可保留閱讀紀錄
- `略過所有更新`
  - 文案必須顯示作品數與章節數，並明示只清除更新提醒、保留追蹤與閱讀紀錄
- `清理未追蹤作品`
  - 文案必須明示會清除從未追蹤、只有閱讀紀錄的作品，並保留已追蹤作品
- `重置資料`
  - 文案必須明確說明會刪除更新、追蹤、紀錄與作品快取

## Repository 對應
- history-only remove：`removeSeriesFromHistory(site, comicsID)`
- shared unsubscribe：`unsubscribeSeriesByKey(seriesKey, { clearSeriesData })`；清理選擇必須明確傳入，取消追蹤與移除提醒在同一 transaction 完成
- series-level cleanup：`removeSeriesCascade(site, comicsID)`
- batch cleanup：`cleanupUnsubscribedSeries()`；在同一 transaction 篩選與刪除，回傳清理數量與剩餘更新數，失敗則回滾
- dismiss all updates：`dismissAllUpdates()`；回傳略過的更新數
- full reset：`resetLibrary()`
- lightweight sync：`setLibrarySyncEnabled(enabled)`、`syncLibraryNow()`、`pushLibrarySyncIfEnabled()`

## 實作約束
- 維持既有資料流：UI → reducers → epics → store
- `ManageApp` 只 dispatch action，不直接操作 IndexedDB
- popup reducer 只保存 feed 與 view state
- 真正的資料清理由 epics 呼叫 repository mutation 完成
- UI 文案必須反映實際資料語意，避免把 history remove 誤導成作品刪除
