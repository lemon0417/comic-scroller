# 站點變更 Checklist

Codex 處理站點 / parser / manifest / DNR / redirect 類任務時，優先使用 `$comic-scroller-site-adapter`。本文件是人類與 skill 共同引用的 canonical checklist。

新增或調整站點時，先確認變更屬於 metadata、背景章節快照、reader 圖片解析、redirect、manifest 權限或 DNR header 規則。

## 必查位置
- Metadata adapter：`src/sites/<site>/adapter.ts`、`src/sites/<site>/meta.ts`
- 背景章節來源：registry 呼叫 `fetchMeta(url, { includeCover: false })`，再投影成 `chapterList + chapters` 快照，保留可選 `chapterGroups`；各站仍可在 metadata fetcher 內選擇 RSS、API 或作品 HTML
- 獨立封面來源：metadata 不含封面的站點，在 reader epic 設定 `fetchCover$`；metadata 寫入後才執行，只更新封面，失敗不影響其他資料
- Metadata registry：`src/sites/registry.ts`
- Reader epic：`src/epics/sites/<site>.ts`
- 原站章節連結：adapter 的 `getChapterURL` 與 registry 的 `getNativeChapterURL`；共用失敗畫面使用帶 `cs_open_native=1` 的原站連結
- Reader epic registry：`src/epics/sites/registry.ts`
- Pure parser / resolver：`src/sites/<site>/`
- Manifest host permissions：`src/manifest/manifest.json`、`src/manifest/manifest.dev.json`
- 原站章節頁 → reader 重導：adapter 的 `matchReaderURL(url)`（回傳 chapter ID 或 `null`）；`src/sites/readerRoute.ts` 依 registry 逐一比對，`src/infra/services/background.ts` 只負責組出 `app.html` URL；`src/background.ts` 的導覽 URL filter 也要一併更新。剛安裝或瀏覽器剛啟動時，早於 listener 開啟的章節分頁由 `redirectOpenChapterTabs` 補轉
- 舊版無 `site=` 的 reader URL：adapter 可選的 `matchLegacyChapterParam`，新站點不需實作
- DNR header 規則：`public/rules.json`

## 規則
- `src/sites/**` 不得 import `src/epics/**`
- 兩個 registry（`src/sites/registry.ts`、`src/epics/sites/registry.ts`）都以 `Record<SiteKey, …>` 宣告；新增 `SITE_KEYS` 後未補齊任一邊會直接 typecheck 失敗
- `background.ts` 不得 import 任何 `src/sites/<site>/*` 站點專屬模組，站點判斷一律透過 adapter
- 會在 MV3 background 執行的站點 parser 不得依賴 DOM；若同一 parser 也提供 DOM 路徑，兩種 runtime 行為都必須有測試
- HTTP 失敗由 `fetchText$` 丟出 `SiteRequestError`；網站以 HTTP 200 表示作品不存在時，parser 要辨識並丟出 `SeriesUnavailableError`；確認作品換了 ID 時丟出 `SeriesMovedError`（`src/sites/errors.ts`），追蹤列表才能顯示正確原因
- metadata fetcher 在 Observable unsubscribe 時必須中止尚未完成的 HTTP request，讓 background timeout 能釋放實際網路資源
- background 消費 `chapterList + chapters` 與可選分組資訊；站點可使用 RSS、API 或作品 HTML，但不得藉此覆寫既有 title、cover、作品 URL 或閱讀狀態
- 分組必須唯一、非空且完整對應平面章節順序；分組 key 不可依賴畫面位置。背景分組 checkpoint 是本機可重建資訊，應在同一 transaction 更新並在 progress / sync mutation 保留。
- 新增跨站來源時，同步評估 production/dev manifest 的 `host_permissions`
- 需要 Referer / Cookie / header 修改時，優先用 DNR，不新增 content script 或 webRequest
- 付費、失敗、timeout 與 retry 狀態要明確回到 reader 流程，不讓 UI 永久卡在 loading

## Fallback 保留政策
- 只保留有明確來源差異的相容分支，例如站點提供的替代資料源、已持久化的 legacy URL、MV3 no-DOM runtime、已觀察到的 response schema，以及付費／timeout／retry 狀態
- primary 與 fallback 路徑都要有 focused test；外站 response 以不連網的 fixture 固定格式，並在測試名稱或站點文件說明對應 schema
- 同一份 HTML 不維護功能重疊的 DOM 與字串 parser；除非兩者服務不同 runtime 或可證明的格式差異
- 不以任意陣列、任意 URL 或空值補齊未知 response；無法辨識時應進入既有 error／retry 流程
- 網路 retry 必須有 timeout、backoff 或明確的重新觸發時機；已有相同 URL request 失敗時，不立即無退避重送

## 測試
- Metadata：`src/sites/__tests__/<site>.meta.test.ts`
- Reader parser / resolver：`src/epics/sites/<site>*.test.ts`
- 共用 reader orchestration：`src/epics/sites/readerFlow.test.ts`
- Reader 重導與 registry 一致性：`src/sites/__tests__/readerRoute.test.ts`
- Background redirect 或通知：`src/infra/services/background.test.ts`

## Fixture 共用規範
- 真實外站回應放在 `src/sites/<provider>/fixtures/`，以作品／章節 ID 與回應類型命名，使用 `.html`、`.xml`、`.js`；測試一律透過 `src/testUtils/siteFixtures.ts` 的 `readSiteFixture(site, filename)` 讀取 UTF-8 字串。
- 每站 fixtures/README.md 記錄來源 URL、擷取日期、精簡方式與涵蓋情境。歷史樣本缺少來源或日期時明確註記，不補造來源資訊。
- 採精簡真實片段：保留 parser 所需的標題、封面、章節／分頁結構、付費標記與完整壓縮 payload；移除廣告、推薦內容與無關腳本，不保存登入 cookie 或帳號資料。
- 預期輸出須明確列出，不能由受測 parser 自行產生。短小的錯誤／邊界模擬資料可留在測試中；人工加工或合成的案例要註記。
- 測試不得下載圖片、執行 fixture 腳本或依賴簽章有效期限；HTTP 一律 mock。fixture 腳本排除 lint，testUtils 排除 TypeScript emit；正式 runtime 不得 import fixtures 或讀取 helper。
- DM5、8comic、漫畫櫃、包子漫畫與 MYCOMIC 皆採用本規範。
