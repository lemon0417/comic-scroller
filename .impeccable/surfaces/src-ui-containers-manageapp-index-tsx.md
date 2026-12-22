---
version: 1
slug: "src-ui-containers-manageapp-index-tsx"
primary_target: "src/ui/containers/ManageApp/index.tsx"
related_targets: ["manage.html", "src/ui/containers/ManageApp/ManageUpdateList.tsx", "src/ui/containers/ManageApp/ManageFollowingCovers.tsx", "src/ui/containers/ManageApp/ManageSeriesList.tsx", "src/ui/containers/ManageApp/ManageDataPanel.tsx"]
---

# Library — triage updates and find a series

Mode: Operate. Readers return here to go through updates, resume followed works, inspect history or manage their local library.

Colours, sizes and component rules live in `DESIGN.md`; data semantics live in `docs/03-features/manage.md`. This brief records the decisions behind them.

## Decisions

- Updates are grouped by series, because one series can have many new chapters. Grouping is computed from the loaded feed, without extra queries or schema changes.
- The main action of a group starts at its earliest update, since readers go through chapters in order.
- Dismissing one or all updates of a series has no confirm dialog: it only clears reminders, not follows, history or read state.
- Dismissing the updates of the whole library does ask first: one click can clear thousands of reminders. It is hidden during a search, because it ignores the search.
- Followed series default to a cover wall, because covers are recognized faster than titles. The list view stays available.
- Unfollowing sits in the ⋯ menu of the cover wall, away from the reading action.

## Constraints

- Long lists stay virtualized and scroll to the final row.
- Keep keyboard tabs, confirm dialogs for destructive actions, and UI → reducers → epics → store.
- Keep every sync detail and error field in the options tab.
