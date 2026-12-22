---
version: 1
slug: "src-ui-containers-app-index-tsx"
primary_target: "src/ui/containers/App/index.tsx"
related_targets: ["app.html", "src/ui/containers/ImageContainer/index.tsx", "src/ui/containers/ChapterList/index.tsx", "src/ui/components/ComicImage/index.tsx", "src/domain/utils/readerLayout.ts"]
---

# Reader — continuous scroll

Mode: Experience. Comic artwork leads; controls help readers change chapter, adjust the display, follow the work and enter fullscreen without losing their place.

Colours, sizes and component rules live in `DESIGN.md`. This brief records the decisions behind them.

## Decisions

- Reading is continuous scroll, so there are no page numbers, page switching or progress bar.
- The toolbar stays visible. Auto-hide was considered and left out of this version.
- The chapter junction is a small text row. A larger block was rejected as too intrusive.
- The chapter panel covers the page instead of pushing it aside. Image heights depend on the viewport width, so resizing the canvas would move the reading position.
- The chapter list marks read and current chapters, not "new" ones. The reader has no update data, and a reader starting at chapter one would see every row marked new.
- The reading background is a per-device setting. It is not synced or exported.

## Constraints

- Toolbar height, canvas offset and image sizing share the geometry helpers in `readerLayout.ts`.
- Keep image scaling, bounded memory, chapter preloading, visible-range tracking and eviction anchor restoration.
- Text placed on the desk must stay readable on all three backgrounds.
