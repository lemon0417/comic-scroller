# Commit 規範

## 格式
- 遵循 Conventional Commits：`<type>(<scope>): <subject>`，由 commitlint（`@commitlint/config-conventional`）在 commit-msg hook 檢查。
- subject 使用英文祈使句，小寫開頭，結尾不加句點。
- `scope` 可省略；有明確範圍時使用，例如 `sites`、`reader`、`popup`、`library`、`deps`、`lint`。

## Body
- 以 `-` 列表簡述「改了什麼」，依內容寫 0–5 點，不硬湊；小改動可以不寫 body。
- 每點一句，描述修改內容本身，不寫流水帳：不寫過程、排查經過、驗證步驟，也不寫測試數量、檔案大小、耗時等數據。
- 每行不超過 100 字元（commitlint `body-max-line-length`）。
- 不加 `Co-Authored-By` 或其他 trailer。

## 範例
```text
chore(deps): update vite to 8

- Update @vitejs/plugin-react to 6 and vite-plugin-svgr to 5.
- Rename the config to `vite.config.mts` and use `rolldownOptions`.
- Gate the developer panel on `IS_DEVELOPMENT_BUILD` so release builds drop it.
```

```text
chore(deps): dedupe lockfile
```
