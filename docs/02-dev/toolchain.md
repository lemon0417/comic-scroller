# 工具鏈現況

以下為「目前專案實際狀態」，用於快速對齊開發環境。

## Node / Yarn
- Node：`24.13.0`（`.nvmrc`）
- Yarn：`4.13.0`（`package.json#packageManager` / Corepack）

## 前端主依賴
- React：`19.3.1`
- Redux：`5.0.1`
- Redux Observable：`3.0.0-rc.3`
- RxJS：`7.8.2`

## 建置與工具
- Vite：`8.4.3`（Rolldown；設定檔 `vite.config.mts`，預設 build target 為 Chrome 111）
- TypeScript：`6.0.3`（7.x 尚待 ts-jest 與 `@astrojs/check` 支援）
- Oxlint：`1.98.0`（設定檔 `oxlint.config.mts`）
- Oxfmt：`0.83.0`（設定檔 `.oxfmtrc.json`；Prettier 相容，`printWidth: 80`、`trailingComma: "all"`、`sortImports` 開啟，`src/sites/*/fixtures/` 由 `ignorePatterns` 排除）
- Jest：`30.5.2`
- Tailwind CSS：`^3.4.0`
- PostCSS：`^8.5.35`（`postcss.config.mjs`：`tailwindcss` / `postcss-nested` / `autoprefixer`）

### Lint 原則（Oxlint）
- 使用 Oxlint，設定檔為 `oxlint.config.mts`（TS 設定檔需由 Node 執行，`yarn lint` 已透過 npm 套件的 Node 入口執行）。
- 規則集由原 ESLint 設定以 `@oxlint/migrate` 轉換而來：`eslint` recommended，加上 `typescript`、`react`（含 hooks 的 `react/rules-of-hooks`、`react/exhaustive-deps`）、`jsx-a11y`、`import` 的 recommended。`categories.correctness` 關閉，只啟用明列的規則。
- 不啟用 type-aware lint（`oxlint-tsgolint`）；型別正確性以 `yarn typecheck` 負責。
- import 宣告順序由 oxfmt `sortImports` 負責；`{ … }` 內名稱順序由 `sort-imports`（`ignoreDeclarationSort`）檢查，可用 `yarn lint:fix` 修正。
- `src` 非測試檔的 `typescript/no-explicit-any` 設為 `error`；測試檔由 override 放寬並啟用 Jest env。
- `--report-unused-disable-directives-severity=warn`，避免累積失效的 `oxlint-disable` / `eslint-disable` 註解。
- `no-restricted-imports` 限制 repository 與 layer 邊界：
  - app code 不得從 `@infra/services/library` 主 barrel 匯入，也不得匯入 facade 與 `schema` / `models` 以外的 `library/*` internal module
  - reader / popup / background 必須使用各自的 scene facade
  - `src/domain/**` 不得匯入 `@infra/**`；`src/sites/**` 不得匯入 `@epics/**`；background 不得匯入 `@sites/<site>/*`
  - 多個 override 命中同一檔案時規則選項會被取代而非合併，因此每個 scope 都透過 `restrictImports()` 重述 base 限制
- CSP guard：`no-eval`、`no-new-func`、`no-implied-eval` 設為 `error`，禁止動態執行字串程式碼。
- Service worker guard：background 入口（`src/background.ts`、`src/infra/services/background.ts`）以 `no-restricted-globals` 禁用 `window` / `document` / `localStorage` / `sessionStorage`。
- 不另外導入 ast-grep：結構化檢查優先以 oxlint 內建規則表達；語意層規則（如 `chrome.storage.local` 不承載 library 資料）靠 review 與測試把關。

## Extension
- Manifest：MV3
- Header 規則：`public/rules.json`（DNR）

## TypeScript 型別來源
- Chrome Extension API 使用官方 `chrome-types`，不要長期維護自製整包 `chrome` global 宣告。
- Vite / SVGR / CSS / HMR 優先使用工具鏈內建型別：`vite/client`、`vite-plugin-svgr/client`。
- `src/types/` 只保留真的無法由依賴套件提供、且範圍足夠小的 local declarations。

## UI 命名規則
- 共用 primitive class 使用 `ds-*`。
- 頁面殼層使用 `popup-*`、`manage-*`、`reader-*`。
- 元件自身結構使用 component-owned class，例如 `series-row__summary`。
- 需要頁面差異時，優先使用顯式 variant class，例如 `series-row--popup`，不要用祖先 selector 偷改共用元件內部結構。
