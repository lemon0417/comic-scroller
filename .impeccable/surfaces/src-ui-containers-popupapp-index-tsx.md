---
version: 1
slug: "src-ui-containers-popupapp-index-tsx"
primary_target: "src/ui/containers/PopupApp/index.tsx"
related_targets: ["popup.html"]
---

# Popup — resume and updates

Mode: Operate. A reader opens the popup to resume the last work or start an updated one; the library is the secondary exit.

Colours, sizes and component rules live in `DESIGN.md`. This brief records the decisions behind them.

## Decisions

- Continue reading comes first and is the only primary button.
- Updates are grouped by series, and the whole row is the click target.
- Rows show no per-series count and offer no dismiss action. The popup loads only the latest 50 updates, so a count could be wrong; the heading shows the full total instead.

## Constraints

- Keep the popup dimensions and the 50-update limit.
- Keep the loading, empty, load-failure and truncated states, and the new-version notice.
