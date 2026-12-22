# Design System: Comic Scroller

## 1. Visual Theme & Atmosphere

Comic Scroller is a reader-first product interface with a **clear sky** palette (晴藍): white surfaces, blue-black ink, and one confident blue. The colour in the interface should come from the comic covers. Controls stay easy to find and become visually quiet as soon as comic pages appear.

- **Density:** Daily App Balanced, 5/10. Rows are compact, but each series gets a real portrait cover.
- **Variance:** Predictable, 3/10. Repeated reader and library actions stay in familiar positions.
- **Motion:** Static Restrained, 2/10. Motion confirms state changes and loading only.
- **Personality:** Clean, bright, direct, local, and dependable.
- **Scope:** Sections 1–7 describe the extension (reader, popup, manage). The website under `site/` uses the same palette and type; its own rules are in section 8.
- **Source of truth:** `--cs-color-*` variables and component classes in `src/styles/tailwind.css`.

## 2. Color Palette & Roles

- **White Surface** (`#FFFFFF`) — Page background, toolbars, dialogs, menus and popovers.
- **Side Surface** (`#F5F8FB`) — Manage navigation, loading surfaces and quiet row hover.
- **Field** (`#EFF3F8`) — Search inputs and the view toggle.
- **Hover** (`#E8EEF5`) — Hover state of quiet controls.
- **Hero Blue** (`#EDF4FC`) — The popup's continue-reading area only.
- **Selected Blue** (`#DFECFB`) — Current tab, current chapter, open reader tool, selected zoom target.
- **Ink** (`#182230`) — Primary text and icons. Shadows use the same hue.
- **Soft Ink** (`#303E50`) — Secondary button text and body copy.
- **Muted Ink** (`#526072`) — Metadata and supporting text.
- **Line** (`#DCE3EB`) — One-pixel borders and dividers.
- **Primary Blue** (`#1769D2`), pressed (`#0F54AD`) — Primary actions, new-chapter markers, follow state and focus rings.
- **Danger** (`#B3261E`) with wash (`#FDF0EF`) — Destructive text, outlines and error feedback.
- **Success Wash** (`#E8F5EC`) — Completion feedback only.
- **Cover Fallback** (`#D6E0EC`) — Missing covers.
- **Reader Desk** — Gray (`#E8EDF3`, default), White (`#FFFFFF`) or Black (`#111111`), chosen by the reader. Text placed directly on the desk must use `--cs-reader-desk-ink` or `--cs-reader-desk-muted`, never the page ink.

Blue is the only accent. Do not add a second accent for "new"; new chapters use Primary Blue.

## 3. Typography Rules

One system sans stack with Traditional Chinese faces: `system-ui`, PingFang TC, Segoe UI, Microsoft JhengHei, Noto Sans TC. No remote fonts.

- **Page title:** 28px / 36px, weight 700. One per manage tab.
- **Popup hero title:** 20px / 28px, weight 700, at most two lines.
- **Section title:** 15–17px, weight 600.
- **Series title:** 15–16px / 24px, weight 600.
- **Body:** 14px / 24px, at most 65 characters per line.
- **Label and metadata:** 13px. Nothing is smaller than 13px.
- **Numbers** in counts, percentages and sizes use tabular figures.

Hierarchy comes from weight, ink strength and spacing. Do not use negative letter-spacing on Chinese text.

## 4. Component Stylings

- **Primary button:** Primary Blue fill, white text, 8px radius, 13px semibold. One per row or area.
- **Secondary button:** White fill, Line border.
- **Quiet button:** Text only, for low-emphasis row actions such as 略過 and 移除紀錄.
- **Danger button:** White fill with Danger outline and text. The confirm dialog states exactly what is removed and what stays.
- **App icon:** `public/imgs/comics.svg`. A Primary Blue tile with white manga panels; the last panel is light blue (`#8DBBF1`, used only here) and runs off the bottom edge, meaning the page keeps scrolling. Edges sit on a 16-unit grid so the 16px toolbar size stays sharp. The 128px PNG keeps a 16px transparent margin; smaller sizes fill the canvas. `site/public/favicon.svg` and `site/src/assets/comics.svg` are copies of the same mark.
- **Icons:** `src/ui/components/Icon`, 24px grid, 1.8px round strokes. Icons are decorative; the control carries the label. Icon-only controls need an accessible name.
- **Covers:** Portrait 5:7 with a 4–6px radius: 100×140 in the popup hero, 40×56 in popup rows, 60×84 in manage rows, fluid in the cover wall. The first character of the title on Cover Fallback sits behind every cover, so it shows when the cover is missing, loading, or dead.
- **Series row:** Cover, title, one status line, optional extra content, actions at the right; divider below.
- **Update row:** A series row with chapter chips, oldest first. Five chips, then 「還有 N 章」 expands the rest and 「收合」 folds them again. Long chip labels truncate. Chapter titles are free text, so never compute number ranges from them.
- **Cover wall:** Tiles at least 140px wide with 24px gaps. 「新 N 章」 sits on the cover's lower-left edge; a failed update check sits on the upper-left edge in Danger. The cover continues reading; everything else is in the ⋯ menu.
- **Menu:** White, 8px radius, 40px items, placed under its trigger and closed by scrolling, resizing, Escape, Tab or an outside press.
- **Navigation tabs:** 44px items on Side Surface; the current one is filled with Selected Blue. Counts are plain figures at the right.
- **Filter chips:** Full-radius outline, filled Primary Blue when selected.
- **Search field:** 40px, Field fill, leading search icon, no border.
- **Dialogs and popovers:** White, 12px radius (menus 8px), shadow `0 12px 36px rgb(24 34 48 / 0.14)`. Ordinary surfaces have no shadow.
- **Loading:** Skeletons match cover and row dimensions.
- **Empty states:** Say what belongs here and the most useful next step.
- **Errors:** Inline when recovery is local, with a retry action; keep loaded content.
- **Toasts:** Action results and the new-version notice appear in one bottom-centered region outside the content flow, at most 420px wide. Success and info toasts close after 4 seconds, paused while hovered or focused. Error toasts and the new-version notice stay until dismissed.

## 5. Layout Principles

### Popup
- 500–680px wide and 440–700px high.
- Hero with the last-read series and one large 「繼續閱讀」; 「書庫」 is secondary. Without a last-read series, a plain title bar replaces the hero.
- Below it, one row per series with new chapters. The whole row opens the earliest loaded update. Rows show no per-series count, because the popup only loads the latest 50 updates.
- 「查看全部更新」 stays fixed at the bottom.

### Reader
- The toolbar is always visible: 48px in one row, or 96px in two rows below 640px. Geometry is shared through `getReaderHeaderHeight` in `src/domain/utils/readerLayout.ts`.
- Chapter controls carry text (「章節」「上一章」「下一章」). Below 840px, 上一章／下一章／追蹤 show icons only.
- Reading is continuous scroll. Do not add page numbers, page switching or a progress bar.
- Comic pages form one centered rail, at most 1120px wide at 100%, with no gaps, frames or shadows.
- **Chapter junction:** a 72px row on the desk with small muted text, 「第 115 話 結束 — 第 116 話」. It has no card, fill or button.
- **Display popover:** image size (全部／本頁, minus, percentage, plus) and reading background.
- **Chapter panel:** a 288px modal panel at the left, below the toolbar, over a light backdrop. It covers the page instead of pushing it: image heights depend on the viewport width, so resizing the canvas would move the reading position. One 44px row per chapter with search; read chapters are muted, unread ones semibold.

### Manage
- 208px navigation at the left with sync status at the bottom, content at the right. Below 800px the navigation becomes a row at the top.
- Each tab has a title, a one-line summary and its tools (search, view toggle) in one header. Lists scroll independently and are virtualized.
- Options use two columns, explanation left and controls right, ordered from routine to destructive; reset is last.
- Below 640px, row actions move under the text and targets are at least 44px high.

## 6. Motion & Interaction

- State transitions last 150–220ms with an ease-out curve. Animate only `transform`, `opacity` or colour.
- Never move the comic away from the reader's current place.
- Lists render immediately, without staggered reveals.
- `prefers-reduced-motion: reduce` turns animation off.
- Every interactive element has a visible 2px Primary Blue focus ring. Inside clipping containers the ring is inset.

## 7. Anti-Patterns (Banned)

- No beige or parchment surfaces, second accent colour, gradients, glow or glassmorphism in the extension.
- No framed, filled or oversized chapter junction.
- No cards around rows, nested cards or decorative counters.
- No unexplained destructive action, unlabeled icon control, invisible focus state or text below WCAG AA contrast.
- No emojis as interface icons and no decorative perpetual motion.

## 8. Website (`site/`)

- **Tokens:** `site/src/styles/tokens.css` holds the palette for the home page and the docs. Light values match section 2. Dark mode exists only on the website: page `#0F1620`, ink `#EEF3F9`, links `#8DBBF1`; filled buttons stay Primary Blue.
- **Type:** the same system stack, no remote fonts. The home page title is 40–80px and section titles 28–44px, weight 750. English titles use -0.022em tracking; Chinese titles use none.
- **Home page order:** title and download, reader, popup, library, supported sites, install. One idea per section, with a real screenshot instead of icon cards.
- **Slanted edges** come from the app icon and appear twice: the popup panel and the top of the install band. The install band is Primary Blue and runs off the bottom of the page. Do not add more slants.
- **Motion:** the pages inside the reader screenshot move with the page scroll, crossing from one chapter to the next. It is the only animation, and reduced motion turns it off.
- **Copy:** say what a thing does in plain words. Headings are labels, not slogans. Chinese and English are written separately and kept in step in `site/src/i18n/home.ts`.
- **Screenshots:** always the current interface, with comic pages, covers and series titles pixelated. Steps are in `docs/02-dev/site.md`.
