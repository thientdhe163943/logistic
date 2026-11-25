# App shell

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: the WorkPulse shell proportions, a 260px rail and a 56px header (`WP:src/components/app/sidebar.tsx:33-34`, `WP:src/components/app/header.tsx:17`), with CarCare's skip link and focusable main region (`CC:web/src/Layout.tsx:213,228`). Changed: the document scrolls instead of an inner `<main>` (WP's inner scroller reserves a second scrollbar gutter and leaves a blank strip, a 1430px document in a 1440px window: `WP:22-dialog-add-user-desktop.png`), and the rail is 240px because the 288px rails of CC and OL were sized for 18–20px text.

- **Anatomy.** `jw-skip` link (first in the DOM) → `jw-app` grid → `jw-sidebar` → `jw-header` → `jw-main` (skip target, `tabindex="-1"`) → `jw-page` (add `jw-page--wide` for boards and tables) → `jw-bottom-nav` (phones only).
- **Spacing and size.** Columns `--jw-size-sidebar` (240px) and `minmax(0, 1fr)`; collapsed `--jw-size-sidebar-collapsed` (64px); header row `--jw-size-header` (56px); page padding `--jw-space-6` (24px) top, `--jw-size-page-gutter` (24px) sides, `--jw-space-12` (48px) bottom; `--jw-size-section-gap` (24px) between page sections; shell `min-height: 100dvh`.
- **Typography.** Set once on `body`: `--jw-font-sans`, `--jw-font-size-body` (15px), `--jw-line-height-body` (1.6), `line-break: strict`, `overflow-wrap: anywhere`. Components change size and weight, never the family.
- **States.** Expanded; collapsed (`data-collapsed="true"` on `jw-app`). Loading: a route change keeps the shell and shows a skeleton or spinner inside `jw-main` (`CC:web/src/lazyPage.tsx:13-25`, `WP:src/app/(app)/dashboard/loading.tsx:4-13`). Error: an error boundary inside `jw-main`, so navigation keeps working.
- **Responsive.** From 1440px expanded, unless `data-collapsed="true"`. Below 1440px the CSS collapses the sidebar to the rail unless `data-collapsed="false"` pins it open; a script only remembers the user's choice. Under 768px one column, no sidebar, bottom navigation, 16px page padding and a bottom padding that clears the nav and the safe area; the header row grows by the top safe-area inset, as WP's does (`WP:src/components/app/header.tsx:17`). Touch changes control sizes, not the grid.
- **Accessibility.** `<html lang="ja">`; landmarks `<aside>` or `<nav aria-label>`, `<header>`, `<main>`; skip link text `メインコンテンツへ` (skip to main content, `CC:web/src/Layout.tsx:213`); move focus to `jw-main` after a route change; set `scroll-padding-top` to the header height so the sticky header never covers the focused element.
- **Implementation.** Classes `jw-skip`, `jw-app`, `jw-sidebar`, `jw-header`, `jw-main`, `jw-page`, `jw-page--wide`.
  ```html
  <a class="jw-skip" href="#main">メインコンテンツへ</a>
  <div class="jw-app">
    <aside class="jw-sidebar">…</aside>
    <header class="jw-header">…</header>
    <main class="jw-main" id="main" tabindex="-1"><div class="jw-page">…</div></main>
    <nav class="jw-bottom-nav" aria-label="メインメニュー">…</nav>
  </div>
  ```
  - shadcn/ui + Tailwind: `SidebarProvider` with `--sidebar-width: var(--jw-size-sidebar)` and `--sidebar-width-icon: var(--jw-size-sidebar-collapsed)`; header `sticky top-0 z-header h-header border-b border-line bg-surface`; content column `min-w-0`; page `max-w-content`.
  - Ant Design: `Layout` + `Layout.Sider` (`width` and `collapsedWidth` from `resolveTheme()`), `Layout.Header`; `antdTheme` already sets `headerHeight`, `headerBg`, `siderBg`, `bodyBg`.
- **Common mistakes.**
  - Glass header. WP uses `bg-card/80 backdrop-blur-md` (`WP:src/components/app/header.tsx:17`) and HK `blur(22px)` (`HK:src/app/salon-ui.css:80-86`); the header is opaque `--jw-color-header-bg` with a 1px border (anti-AI: glassmorphism).
  - A content column without `minmax(0, 1fr)` or `min-width: 0`: one wide table then widens the whole page.
  - `100vh` for the shell height. It hides the last row behind mobile browser bars; CC keeps it only as a fallback (`CC:web/src/pages/login.css:14-15`).
