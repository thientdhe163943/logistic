# Ocean Links (`oceanlinks-frontend`) — evidence digest

Read this when a rule in the standard cites OL and you need to see what the repository really does, or before reusing a logistics pattern (shipment table, status timeline, detail drawer) from it.

- Short name in citations: **OL**. Paths below are relative to the repo root; elsewhere in the skill the same reference is written `OL:path:line`.
- Evidence: a static read of the source, plus a local run (Vite dev server, mocked API, Japanese locale) captured with Playwright at 1440 / 820 / 390. Values marked **measured** are computed styles or bounding boxes from the running app, quoted by their `metrics.json` key.
- Counts are grep counts over `src/**/*.{ts,tsx}` without tests and without the i18n resource file (326 files); treat them as ±1–2.

Snapshot: the repository as received on 2026-11-24. Line numbers refer to that snapshot.

## Contents

1. Stack
2. Tokens actually in use
3. Layout dimensions
4. Components worth knowing
5. Japanese localization facts
6. Strongest decisions
7. Weaknesses and defects
8. What the rendered screens showed
9. What was not verified

## 1. Stack

- Vite 6, React 19, TypeScript, react-router-dom 6; Tailwind 3.4 with `tailwindcss-animate` (`package.json:68-69`); shadcn "new-york" idiom with `cva` + `tailwind-merge` (`components.json:3`); `lucide-react` icons (`package.json:35`); i18next with one resource file (`package.json:34`, `src/shared/i18n/resources.ts:2`).
- Fonts are self-hosted Fontsource variable packages imported in the entry file: Fraunces, Inter, Noto Sans JP (`package.json:22-24`, `src/main.tsx:6-8`). No font CDN.
- Structure: `src/app` (router, layouts, shell), `src/features/<domain>`, `src/pages` (one lazy component per route), `src/shared` (`components/{ui,table,common,feedback}`, styles, i18n). List and detail share one route so the detail drawer opens without remounting the list (`src/app/router/routes.tsx:80-83`).
- Styling pipeline: `design-systems/ocean-links/tokens.css` defines `--od-*` custom properties (`design-systems/ocean-links/tokens.css:14-82`); `src/shared/styles/tailwind.css:1` imports it and adds a chat alias layer and a shadcn HSL layer (`src/shared/styles/tailwind.css:28-34,46-64`). The Tailwind theme maps only the HSL layer (`tailwind.config.ts:31-66`), so components reach tokens through arbitrary values such as `bg-[var(--od-surface)]`.
- Light theme only: `color-scheme: light` (`src/shared/styles/tailwind.css:9`); `darkMode: ['class']` is configured but unused (`tailwind.config.ts:5`).
- A design document exists and is specific: paper, navy ink, one blue accent, Fraunces for display only (`design-systems/ocean-links/DESIGN.md:8-18`).

## 2. Tokens actually in use

| Role | Value | Source | In the standard |
| --- | --- | --- | --- |
| Page canvas | `--od-bg` `#f4f7f9` | `design-systems/ocean-links/tokens.css:15` | `--jw-color-canvas` |
| Surface | `--od-surface` `#ffffff` | `design-systems/ocean-links/tokens.css:16` | `--jw-color-surface` |
| Muted surface (table header, hover row, skeleton) | `--od-surface-muted` `#eef3f7` | `design-systems/ocean-links/tokens.css:17` | `--jw-color-surface-muted` |
| Ink (primary button, headings) | `--od-ink` `#0b2447`, hover `#081a34` | `design-systems/ocean-links/tokens.css:18-19` | `--jw-color-brand`, `--jw-color-action`, `--jw-color-action-hover` |
| Body text | `--od-fg` `#17345a` | `design-systems/ocean-links/tokens.css:20` | `--jw-color-text` |
| Secondary text | `--od-fg-2` `#3d5674` | `design-systems/ocean-links/tokens.css:21` | `--jw-color-text-secondary` |
| Muted text, placeholders | `--od-muted` `#5f6f82` | `design-systems/ocean-links/tokens.css:22` | changed: kept only as `--jw-color-text-subtle`; captions use `--jw-color-text-muted` (`#496382`) |
| Accent (links, focus, sidebar, active tab) | `--od-accent` `#0c5ba8`, hover `#0a4c8c`, soft `#e7f1fa` | `design-systems/ocean-links/tokens.css:24-26` | `--jw-color-accent`, `--jw-color-accent-hover`, `--jw-color-accent-soft`, `--jw-color-focus` |
| Default border | `rgba(11,36,71,0.12)` | `design-systems/ocean-links/tokens.css:27` | changed: `--jw-color-border` (`#d6e1ec`, solid) |
| Control frame, secondary button | `rgba(11,36,71,0.22)` | `design-systems/ocean-links/tokens.css:28` | changed: `--jw-color-border-control` (`#8494a6`) |
| Table row line | `rgba(11,36,71,0.1)` | `design-systems/ocean-links/tokens.css:29` | — |
| Success and info | same as accent (`#0c5ba8` / `#e7f1fa`) | `design-systems/ocean-links/tokens.css:30-31,36-37` | changed: `--jw-color-success` (`#2f7d4f`) |
| Warning | same as danger (`#b42318` / `#fdecea`) | `design-systems/ocean-links/tokens.css:32-33` | changed: `--jw-color-warning` (`#b45309`) |
| Danger | `#b42318`, soft `#fdecea` | `design-systems/ocean-links/tokens.css:34-35` | `--jw-color-danger`, `--jw-color-danger-soft` |
| Sidebar | fill = accent; text white, idle 82% white; hover 12% white; divider 20% white | `design-systems/ocean-links/tokens.css:67-71` | logistics profile: `--jw-color-sidebar-bg`, `--jw-color-sidebar-fg-muted` (`#d3e1ef`, flattened), `--jw-color-sidebar-hover`, `--jw-color-sidebar-border` |
| Chat top-bar alias | `--topbar-bg: var(--od-ink)` | `src/shared/styles/tailwind.css:32` | logistics profile: `--jw-color-header-bg` (`#0b2447`) |
| shadcn HSL layer (`--border`, `--input` = `214 24% 82%`) | used by 8 classes, but `* { @apply border-border }` makes every unnamed border this color | `src/shared/styles/tailwind.css:46-64,93-95` | not adopted |
| Japanese font stack | Noto Sans JP Variable → Noto Sans JP → Hiragino Sans → Hiragino Kaku Gothic ProN → Yu Gothic UI | `design-systems/ocean-links/tokens.css:41-43` | `--jw-font-sans` (Noto Sans put first for Latin; Yu Gothic and Meiryo appended) |
| Latin UI font | Inter Variable | `design-systems/ocean-links/tokens.css:40` | not adopted |
| Display font | Fraunces Variable (serif) | `design-systems/ocean-links/tokens.css:39` | not adopted |
| Mono | IBM Plex Mono, Noto Sans Mono (declared; neither font is loaded) | `design-systems/ocean-links/tokens.css:44` | `--jw-font-mono` |
| Body size | `1.125rem` (18px) | `src/shared/styles/tailwind.css:112` | not adopted |
| Tailwind type scale | `xs` 14/16, `sm` 16/20, `base` 18/24, `lg` 20/28, `xl` 22/28, `2xl` 26/32, `3xl` 32/36 | `tailwind.config.ts:17-23` | not adopted |
| Declared type tokens with zero references | 0.75 / 0.8125 / 0.9375 / 0.875 / 1 / 1.25rem | `design-systems/ocean-links/tokens.css:57-62` | `--jw-font-size-caption`, `-small`, `-body`, `-label`, `-body-lg`, `-title` |
| Japanese line-height | `--od-leading-body: 1.7` under `html.lang-ja`; no rule consumes it | `src/shared/styles/tailwind.css:104` | `--jw-line-height-relaxed` |
| Radius | 4 / 6 / 10 / 9999px ("4px inputs, 6px buttons/cards, 10px dialogs") | `design-systems/ocean-links/tokens.css:51-55` | `--jw-radius-sm`, `--jw-radius-md`, `--jw-radius-lg`, `--jw-radius-full` |
| Elevation | raised `0 8px 24px rgba(11,36,71,0.08)`; overlay `0 24px 56px rgba(11,36,71,0.16)` | `design-systems/ocean-links/tokens.css:75-76` | `--jw-shadow-md`, `--jw-shadow-lg` |
| Focus | global `outline: 2px solid var(--od-accent)`, offset 2px; token ring `0 0 0 2px #ffffff, 0 0 0 4px` accent | `src/shared/styles/tailwind.css:175-178`, `design-systems/ocean-links/tokens.css:78` | `--jw-shadow-focus` |
| Motion | 150ms, 220ms, `cubic-bezier(0.2, 0, 0, 1)` (zero references in `src`) | `design-systems/ocean-links/tokens.css:79-81` | `--jw-duration-fast`, `--jw-duration-base`, `--jw-ease-standard` |
| Icon sizes | 1 / 1.25 / 1.5rem (zero references) | `design-systems/ocean-links/tokens.css:63-65` | `--jw-size-icon-sm`, `--jw-size-icon`, `--jw-size-icon-lg` |
| Control height | 44px minimum | `design-systems/ocean-links/DESIGN.md:35,41`, `src/shared/components/ui/buttonVariants.ts:4` | `--jw-size-control-lg`, `--jw-size-tap-min` |
| Content cap | `--od-container: 1440px` (unused; the shell uses 1680px) | `design-systems/ocean-links/tokens.css:82`, `src/app/layouts/MainLayout.tsx:155` | `--jw-size-content-max` |

Consistency inventory (grep, scope stated above):

| Measure | Count |
| --- | --- |
| Distinct hard-coded hex colors outside token files | 246, in 2,120 places, in 96 of 326 files |
| `var(--od-*)` references | 858 (24 distinct tokens) |
| Tailwind palette classes (`red-*`, `slate-*`, `blue-*`, `emerald-*`, `amber-*`) | 303 |
| Arbitrary Tailwind values | 4,278 uses, 741 distinct |
| Arbitrary font sizes | 353 uses, 16 distinct (`text-[11px]` 97, `text-[13px]` 75, `text-[12px]` 73, `text-[10px]` 52, `text-[9px]` 10) |
| Radius | 13 arbitrary values plus 9 named classes; `rounded-full` 180 uses |
| Shadows | 47 distinct arbitrary recipes in 72 uses, plus 6 named classes |
| Rival primary blues outside the tokens | `#0758b5` 250, `#0066ff` 107, `#0050cb` 33, `#1764e8` 18 |

The four most used hex values are not tokens. `design-systems/ocean-links/DESIGN.md:23` forbids mixing such blues in one view.

## 3. Layout dimensions

| Element | Source value | Measured | Source |
| --- | --- | --- | --- |
| Sidebar, expanded | `w-72`, shown from `lg` | 288 × 900px, fill `rgb(12, 91, 168)` (`pages.dashboard.sidebar`) | `src/app/layouts/components/AppShell.tsx:499` |
| Sidebar, collapsed | `w-[72px]`, icon rail with tooltips | not measured | `src/app/layouts/components/AppShell.tsx:403` |
| Phone and tablet nav | portal drawer `w-[min(18rem,calc(100vw-3rem))]` over a dimmed backdrop | seen in `13-sidebar-drawer-mobile.png` | `src/app/layouts/components/AppShell.tsx:259,266` |
| Sidebar brand strip | `h-20` (80px), aligned with the header | not measured | `src/app/layouts/components/AppShell.tsx:506` |
| Nav item | `min-h-11 px-3 py-2.5 rounded-md text-base font-semibold` | 248 × 44px, padding 10px 12px, radius 4px, 18px / 600 (`pages.dashboard.sidebarNavItem`) | `src/app/layouts/components/AppShell.tsx:544` |
| Nav item, active | accent-soft chip with ink text on the blue rail | text `rgb(11, 36, 71)` (`pages.dashboard.sidebarNavItem.color`) | `src/app/layouts/components/AppShell.tsx:550` |
| Header | sticky, `min-h-14` then `sm:min-h-20`, white surface, bottom border, `px-3 sm:px-6 md:px-8` | 1152 × 80px, padding 12px 32px, `rgb(255, 255, 255)` (`pages.dashboard.header`) | `src/app/layouts/components/AppShell.tsx:678` |
| Page title | the header `h1`: `text-lg sm:text-2xl font-bold`, truncated with a tooltip | 26px / 700 / 32px, letter-spacing normal (`pages.dashboard.pageTitle`) | `src/app/layouts/components/AppShell.tsx:695-697` |
| Main padding | `px-5 py-6 md:px-8 md:py-8 lg:px-10 lg:py-10` | 40px (`pages.dashboard.pageContent.mainPadding`) | `src/app/layouts/MainLayout.tsx:144` |
| Page gutter on list pages | pages cancel the shell padding with negative margins and re-pad `lg:px-8` | 32px inset, content 1088px wide at 1440 (`pages.shipmentsTable.pageContent`) | `src/pages/ShipmentsPage.tsx:560` |
| Content max width | `max-w-[1680px]` | not reached at 1440 | `src/app/layouts/MainLayout.tsx:155` |
| Body text | 18px, no explicit line-height | 18px / 27px, Japanese stack, only Noto Sans JP Variable loaded (`pages.dashboard.body`, `.loadedFonts`) | `src/shared/styles/tailwind.css:112` |
| Button | `min-h-11 rounded-[6px] px-4 text-sm font-semibold` | 44px tall, radius 6px, 16px / 600 (`pages.shipmentsTable.primaryButton`) | `src/shared/components/ui/buttonVariants.ts:4` |
| Input | `min-h-11 rounded-[4px] border px-3`, `text-base sm:text-sm` | 44px tall, radius 4px, 16px, border `1px solid rgba(11, 36, 71, 0.12)` (`pages.shipmentsTable.input`) | `src/shared/components/ui/fieldStyles.ts:10` |
| Shipment table | sticky first column 280px, cells `px-3 py-2`, mono 13px identifiers | header and 8 body rows 61px each; cells 16px (mono 15px); table 1617px inside a 1086px scroll container (`pages.shipmentsTable.table`) | `src/features/shipments/components/shipment-table.tsx:512,550` |
| Table container | `rounded-[6px] border shadow-none` | radius 6px, no shadow (`pages.shipmentsTable.cards`) | `src/features/shipments/components/shipment-table.tsx:862` |
| Admin stat card | square, hex border `#dce6f2`, soft shadow | 263 × 131px, radius 0, `0 2px 10px rgba(15, 38, 71, 0.04)` (`pages.dashboard.cards`) | `src/features/dashboard/components/admin-dashboard-overview.tsx:204` |
| Breakpoints | Tailwind defaults 640 / 768 / 1024 / 1280 / 1536; the shell switches at `lg` (1024px) | no horizontal overflow at 1440 / 820 / 390 (`pages.dashboard.horizontalOverflowByViewport`) | `tailwind.config.ts:8-14`, `src/shared/hooks/use-media-query.ts:51` |
| Large monitors | text classes enlarged again at 1536px and 1920px inside `.app-surface` | not measured | `src/shared/styles/tailwind.css:471-475,493-499` |

## 4. Components worth knowing

- **Button**: five variant names, three looks. `default` is an ink fill; `outline` and `secondary` are the same string; `sm` keeps the 44px height and only reduces padding; no loading prop (`src/shared/components/ui/buttonVariants.ts:7-22`).
- **Field**: label above, red `*` for required, hint or error below (`src/shared/components/ui/FormField.tsx:51-55,70,74`). Text is 18px on phones and 16px from `sm`, so iOS does not zoom on focus (`src/shared/components/ui/fieldStyles.ts:10`). A placeholder is generated from the label when none is given (`src/shared/components/ui/TextField.tsx:85-91`).
- **Date field**: in Japanese, `type="date"` becomes a numeric text input with the placeholder `YYYY/MM/DD` that still emits ISO values (`src/shared/components/ui/TextField.tsx:43-45,82-87`); `/`, `.` and `-` are accepted as separators (`src/shared/utils/date-input.ts:2`).
- **Data table**: fixed layout, sticky muted header, a labelled and focusable scroll region capped at `100dvh - 19rem` so the pagination stays visible, rows that respond to Enter and Space, 8 skeleton rows while loading (`src/shared/components/table/data-table.tsx:46-56,76-80,108-112`). Its phone counterpart is a card list with a `dl` grid and 44px actions (`src/shared/components/table/data-table-mobile-card.tsx:89,142`).
- **Shipment table**: a separate 1,165-line implementation with a sticky 280px reference column and identifiers in mono 13px that never wrap (`src/features/shipments/components/shipment-table.tsx:512,550-551`).
- **Column presets**: a segmented control switches 簡易 / 標準 / 詳細 (simple / standard / detail) column sets; density changes by content, not by row height (`src/pages/ShipmentsPage.tsx:625-654`, `src/features/shipments/utils/shipment-table-columns.ts:3,133-140`).
- **Status badge**: 4px radius, bordered, text only. Five variant names collapse to three looks: info = success, warning = danger, neutral (`src/shared/components/table/data-table-badge.tsx:14-20`).
- **Progress timeline**: a vertical `ol` of milestone steps; the current step carries a `YYYY/MM/DD HH:mm` timestamp (`src/features/shipments/components/shipment-progress-timeline.tsx:25-38,64-70`).
- **Detail drawer**: right panel over the list on desktop, full screen with safe-area padding on phones (`src/features/shipments/utils/shipment-detail-shell.ts:1-7`); underline tabs with `role="tablist"` (`src/features/shipments/components/shipment-detail-section-nav.tsx:18-22`).
- **Modal**: `z-[200]` overlay with backdrop blur, content capped at `100dvh - 2rem`; scroll lock, Escape, a Tab focus trap and focus restore on close (`src/shared/components/ui/Modal.tsx:66-69,98,104,148,162,176`). The phone filter sheet is this modal docked to the bottom with a 10px top radius (`src/features/shipments/components/shipment-mobile-filter-sheet.tsx:45-50`).
- **Confirm dialog**: buttons stack in reverse order on phones; the confirm button shows a spinner with `aria-busy` (`src/shared/components/common/ConfirmDialog.tsx:52,57-63`).
- **Toast**: top-right stack clamped to the viewport at `z-[100]`; the success icon is blue, not green (`src/shared/components/feedback/notification-center.tsx:17,36-38`).
- **Overflow text**: adds a tooltip only when the text is actually clipped (`src/shared/components/ui/OverflowText.tsx:24-30`); tooltips wrap long codes with `overflow-wrap: anywhere` (`src/shared/components/ui/Tooltip.tsx:149`).
- **Disabled with reason**: a disabled switch explains itself in a tooltip (`src/features/shipments/components/shipment-tracking-toggle.tsx:61-66`).
- **Read-only detail**: label and value sit on one line, the value at 1.6 line-height (`src/shared/components/ui/DetailMeta.tsx:36-40`).

## 5. Japanese localization facts

- Locales `ja` and `en`, default `ja` (`src/shared/i18n/config.ts:1,5`); `<html lang="ja">` in the static shell (`index.html:2`). Japanese has no fallback language; every other code falls back to Japanese (`src/shared/i18n/i18n.ts:8`).
- Switching locale sets `<html lang>` and toggles the class `lang-ja` (`src/shared/i18n/config.ts:35-44`), which swaps every text role, including headings and form controls, to the Japanese stack and resets `letter-spacing` to normal (`src/shared/styles/tailwind.css:101-105,233-245`).
- A unit test fails when an English key has no Japanese counterpart (`src/shared/i18n/resources.test.ts:16-22`).
- Time zone is fixed to `Asia/Tokyo` for all formatting (`src/shared/utils/business-timezone.ts:1,112-116`). Lists print `YYYY/MM/DD` in both locales (`src/features/shipments/utils/shipment-table-columns.ts:393-400`); status timestamps print `YYYY/MM/DD HH:mm`, 24-hour (`src/features/shipments/components/shipment-progress-timeline.tsx:37`).
- Other date formats coexist: `M月D日 HH時mm分` on the admin dashboard (`src/pages/DashboardPage.tsx:97-108`); `M月D日(曜)` in chat, with the year added when it differs (`src/features/chat/utils/format-time.ts:141-149`); `Intl` with `month: 'short'` in admin tables (`src/pages/AdminUsersPage.tsx:1211-1216`); raw carrier strings printed unformatted (`src/features/shipments/components/shipment-tracking-timeline.tsx:24`); bare `toLocaleString()` without a locale (`src/features/shipments/components/shipment-tracking-panel.tsx:275`, `src/pages/AdminSettingsPage.tsx:124`).
- Name order follows the locale: Japanese name first in Japanese UI (`src/shared/types/user.ts:75-79`). The required name field also follows the locale (`src/pages/RegisterPage.tsx:457-462`).
- Field vocabulary: 必須 / 任意 (required / optional) (`src/shared/i18n/resources.ts:3558-3559`); placeholders `{{field}}を入力` / `{{field}}を選択` (enter / select the field) (`src/shared/i18n/resources.ts:4169-4170`); skip link メインコンテンツへスキップ (skip to main content) (`src/shared/i18n/resources.ts:4129`).
- Empty states separate "no match" from "nothing registered yet": 該当する出荷はありません against まだ出荷は登録されていません (`src/shared/i18n/resources.ts:5382-5384`, `src/pages/ShipmentsPage.tsx:555-557`). Network errors state that typed input is kept (`src/shared/i18n/resources.ts:3576-3577`).
- No `palt`, `line-break` or global `overflow-wrap` rule exists; the only feature settings are `'rlig'` and `'calt'` on `body` (`src/shared/styles/tailwind.css:113-115`). Line breaks in marketing copy are hand-placed and rendered with `whitespace-pre-line break-keep` (`src/pages/LoginPage.tsx:212`).
- Two pagination summaries coexist, `{{total}} 件中 {{from}}–{{to}} 件を表示` and `{{from}}〜{{to}} / {{total}} 件を表示中` (`src/shared/i18n/resources.ts:4155,3946`), and the shared pagination component prints its range without i18n (`src/shared/components/table/data-table-pagination.tsx:33`).
- Untranslated labels ship in the Japanese resources: `Auto` and `Chat` (`src/shared/i18n/resources.ts:5237,6272`). The language switcher is labelled `EN` / `JP` (`src/shared/i18n/resources.ts:5802-5804`).

## 6. Strongest decisions

1. **Three-hue palette: ink, one blue, one red.** Success and info reuse the accent and warning shares the danger red, so red means only "late or wrong" (`design-systems/ocean-links/tokens.css:30-37`, `design-systems/ocean-links/DESIGN.md:21`). The stakeholder review asked for exactly this (`docs/hop-ui-ux-2026-09-18.md:8`).
2. **44px on every control.** Buttons, inputs, nav items and pagination share one height (`src/shared/components/ui/buttonVariants.ts:4,20-22`, `src/shared/components/ui/fieldStyles.ts:10`, `src/app/layouts/components/AppShell.tsx:544`, `src/shared/components/table/data-table-pagination.tsx:58`).
3. **Locale-scoped font swap with self-hosted fonts.** One class on `<html>` changes every text role (`src/shared/i18n/config.ts:39-40`, `src/shared/styles/tailwind.css:233-245`); fonts ship in the bundle (`src/main.tsx:6-8`), which suits networks that block font CDNs.
4. **Fixed business time zone and slash dates** (`src/shared/utils/business-timezone.ts:1`, `src/features/shipments/utils/shipment-table-columns.ts:393-400`). Staff in different offices read the same cut-off times.
5. **Typed date entry in Japanese** instead of the browser's native picker (`src/shared/components/ui/TextField.tsx:43-45,82-87`).
6. **Required and optional are both marked**: red `*` and a grey 任意 chip (`src/pages/RegisterPage.tsx:471-477`).
7. **A table kit with a real phone counterpart**: sticky header, keyboard-reachable scroll region, skeleton rows, card list (`src/shared/components/table/data-table.tsx:46-56`, `src/shared/components/table/data-table-mobile-list.tsx:26-30`).
8. **Column presets instead of a row-height toggle** (`src/pages/ShipmentsPage.tsx:625-654`).
9. **Empty and error copy that states consequences** (`src/pages/ShipmentsPage.tsx:555-557`, `src/shared/i18n/resources.ts:3576-3577`).
10. **Reduced motion honored globally**, on top of color-only hover feedback (`src/shared/styles/tailwind.css:187-193`).
11. **Guard rails in tests**: key parity (`src/shared/i18n/resources.test.ts:16-22`) and viewport checks that include a narrow Japanese login (`tests/visual/all-pages-accessibility.spec.ts:998-1002,1203`).
12. **Skip link first in the shell** (`src/app/layouts/MainLayout.tsx:99-104`).

## 7. Weaknesses and defects

1. **Tokens are bypassed at scale.** 246 hex colors in 2,120 places against 858 token references (section 2). Shared components do it too (`src/shared/components/ui/FormField.tsx:46,74`, `src/shared/components/common/ConfirmDialog.tsx:45-49`).
2. **The primary action color is not stable.** `Button` defaults to ink (`src/shared/components/ui/buttonVariants.ts:8`), but callers override it with `bg-blue-600` (`src/pages/ShipmentsPage.tsx:1944`), `bg-red-600` in place of the destructive variant (`src/pages/ShipmentsPage.tsx:2821`) and `bg-[#0066ff]` (`src/features/shipments/components/shipment-status-update-dialog.tsx:72`, `src/features/dashboard/components/advanced-search.tsx:245`); the register submit is a blue gradient (`src/pages/RegisterPage.tsx:613`), which `design-systems/ocean-links/DESIGN.md:61` rules out.
3. **Font sizes are patched in global CSS.** `text-[9px]` to `text-[34px]` are remapped 2px upward, so `text-[11px]` renders 13px (`src/shared/styles/tailwind.css:119-173`), then 14px from 1536px and 15px from 1920px (`src/shared/styles/tailwind.css:471-475,493-499`). The class name no longer states the rendered size.
4. **Line-height is tight for Japanese and the fix is not wired.** The enlarged scale kept Tailwind's line-heights: `sm` 16/20, `xs` 14/16 (`tailwind.config.ts:17-18`). The 1.7 override is defined and never consumed (`src/shared/styles/tailwind.css:104`); single components patch it locally (`src/shared/components/ui/DetailMeta.tsx:38`).
5. **Tokens are not in the Tailwind theme** (`tailwind.config.ts:31-66`), which is why 4,278 arbitrary values exist, and `border-border` resolves to a different color from `--od-border` (`src/shared/styles/tailwind.css:60,93-95`).
6. **Design document, token file and code disagree.** The document keeps the top bar ink (`design-systems/ocean-links/DESIGN.md:45`); the shipped header is white (`src/app/layouts/components/AppShell.tsx:678`). Inputs are 6px in the document (`design-systems/ocean-links/DESIGN.md:41`) and 4px in code (`src/shared/components/ui/fieldStyles.ts:10`). Cards are 10px with a raised shadow in the document (`design-systems/ocean-links/DESIGN.md:39`) and square in the dashboard (`src/features/dashboard-home/components/dashboard-kpi.tsx:64`).
7. **Duplicated building blocks.** Four confirm dialogs (`src/shared/components/common/ConfirmDialog.tsx:45`, `src/features/users/components/confirm-dialog.tsx:24`, `src/pages/ShipmentsPage.tsx:2781`, `src/features/shipments/components/shipment-status-update-dialog.tsx:72`) plus 11 `window.confirm` calls (for example `src/pages/ShipmentsPage.tsx:1466,2232`). 376 raw `<button>` elements against 34 uses of `<Button>`.
8. **Field errors are not announced.** The message has an id (`src/shared/components/ui/FormField.tsx:39,70`) but the input sets only `aria-invalid`, with no `aria-describedby` (`src/shared/components/ui/TextField.tsx:77-81`).
9. **Date-time picker.** Month navigation is a bare "←" glyph button with no accessible name, and the Japanese heading prints the month before the year (`src/pages/ShipmentsPage.tsx:1245-1257`). It is local to one page.
10. **Stacking order.** Toasts (`z-[100]`) and tooltips (`z-[80]`) sit under the modal (`z-[200]`), so tooltips inside modals need a per-use `z-[230]` (`src/shared/components/feedback/notification-center.tsx:17`, `src/shared/components/ui/Tooltip.tsx:129`, `src/shared/components/ui/Modal.tsx:162`, `src/shared/components/ui/FormField.tsx:59`).
11. **Uppercase and wide tracking on labels.** `uppercase` does nothing for Japanese and `tracking-wide` spaces out kana at 11px (`src/shared/components/table/data-table-mobile-card.tsx:89`, `src/features/dashboard/components/dashboard-panel.tsx:31`).
12. **Layout patches.** Pages undo the shell padding with negative margins (`src/pages/ShipmentsPage.tsx:560`, `src/pages/DashboardPage.tsx:53`); an empty `h-10` spacer stands in for a header (`src/pages/AdminUsersPage.tsx:515`); the shipment list has a second, `sr-only` `h1` (`src/pages/ShipmentsPage.tsx:563`); the breadcrumb landmark holds only the current page (`src/app/layouts/components/AppShell.tsx:692-696`).
13. **Date formatting is fragmented** across at least seven output formats (section 5), and two typed-date parsers exist (`src/shared/utils/date-input.ts:2`, `src/shared/utils/locale-date-input.ts:17`).
14. **Leftovers.** The brand mark still prints an older product name (`src/shared/components/common/BrandMark.tsx:62`); the chat widget is commented out in the shell (`src/app/layouts/MainLayout.tsx:163-164`); the committed visual baselines run in `en-US` (`playwright.config.ts:23`).

## 8. What the rendered screens showed

Thirty screenshots, Japanese locale, sample data only. File names are those of the capture set made for this analysis; the images shipped with the skill, if any, are in `assets/screenshots/oceanlinks-frontend/` under the same names.

Confirmed by rendering:

- One stable shell on admin and customer pages: 288px blue sidebar, 80px white header with the 26px page title, 32px content gutter (`02-dashboard-desktop.png`, `04-shipments-table-desktop.png`, `08-settings-storage-desktop.png`, `16-customer-home-desktop.png`).
- One control height: inputs, buttons, the segmented control and nav items are 44px, so the table toolbar sits on one line (`04-shipments-table-desktop.png`).
- Table density: uniform 61px rows with 16px text, sticky first column, mono identifiers; 8 full rows fit in 900px (`04-shipments-table-desktop.png`).
- Responsive strategy: table → 2-column cards → 1-column cards (`04-shipments-table-tablet.png`, `04-shipments-table-mobile.png`); sidebar → drawer (`13-sidebar-drawer-mobile.png`); segmented period control → native select (`02-dashboard-mobile.png`); drawer → full-screen detail (`05-shipment-detail-tablet.png`, `05-shipment-detail-mobile.png`). No horizontal page overflow at any of the three widths.
- KPI cards keep one order (label, large blue number, ruled secondary line); red appears only on schedule risk and alerts (`02-dashboard-desktop.png`, `16-customer-home-desktop.png`).
- Form structure: muted group labels, red required marks, 2–4 column grid, sticky footer with secondary and primary buttons (`07-shipment-create-form-desktop.png`); helper text under each field and checkbox cards (`17-register-form-full-desktop.png`).
- Error banner with retry, empty row and blurred modal backdrop all exist (`15-shipments-error-desktop.png`, `14-shipments-empty-desktop.png`, `11-user-edit-dialog-desktop.png`).

Defects visible in the screenshots:

1. Japanese text truncated in the user table at 1440px while other columns have spare width (`10-users-table-desktop.png`).
2. One tab label wraps onto two lines on the phone, so the tab row is uneven (`05-shipment-detail-mobile.png`).
3. The table is 1617px wide in a 1086px container and the last column is clipped with no scroll hint (`04-shipments-table-desktop.png`).
4. The chart does not adapt to its container: blank space on the phone, oversized bold axis labels on the tablet (`03-dashboard-full-mobile.png`, `02-dashboard-tablet.png`).
5. Two primary colors: bright blue on the dashboard search button, measured `rgb(0, 102, 255)`; navy on 出荷を登録 (register shipment), measured `rgb(11, 36, 71)` (`03-dashboard-full-desktop.png`, `04-shipments-table-desktop.png`).
6. Card style differs between pages: square with a soft shadow on the dashboard, 6px corners on table, settings and profile cards (`02-dashboard-desktop.png`, `08-settings-storage-desktop.png`, `09-profile-desktop.png`).
7. The error banner and the "nothing registered yet" message show together (`15-shipments-error-desktop.png`).
8. The wordmark on the blue register panel is dark on dark and nearly unreadable (`17-register-form-full-desktop.png`).
9. The tablet detail header puts each fact on its own line and leaves most of the 820px width empty (`05-shipment-detail-tablet.png`).
10. About 70px of empty space above the users filter row against 16px on the shipment list (`10-users-table-desktop.png`, `04-shipments-table-desktop.png`).
11. A `Chat` button label in an otherwise Japanese screen (`04-shipments-table-desktop.png`); three date formats in one tracking panel (`06-shipment-tracking-desktop.png`).
12. The empty state is one line of text with no icon and no next action (`14-shipments-empty-desktop.png`); native and custom select arrows are mixed (`11-user-edit-dialog-desktop.png`, `07-shipment-create-form-desktop.png`).

## 9. What was not verified

- The static analysis installed, built and ran nothing; its counts are grep counts, not a CSS or AST parse.
- The local run used the Vite dev build with every API call mocked, not a production bundle against a real backend.
- Not captured: dark mode (none exists in source), the chat and messaging screens, the landing page, hover and focus states.
- Contrast was judged by eye from the screenshots, not measured.
- Measurements cover the admin dashboard and the shipment list at 1440 × 900; at 820 and 390 only horizontal overflow was measured. The collapsed sidebar, the modal and the drawer have no measured values.
- The repository's own committed baselines are English, and several predate the current sidebar and dialogs; they were not used as evidence.
- Screenshot capture artifacts, not defects: in the two desktop full-page shots the sticky sidebar or hero panel ends at 900px (`03-dashboard-full-desktop.png`, `17-register-form-full-desktop.png`).
