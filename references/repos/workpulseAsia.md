# WorkPulse / OneKanri (`workpulseAsia`) — evidence digest

Read this when a rule in the standard cites WP and you need to see what the repository really does, or before reusing one of its HR patterns (time clock, attendance tables, approval items, settings pages).

- Short name in citations: **WP**. Paths below are relative to the repo root (`sources/workpulseAsia/workpulseAsia-main/`); elsewhere in the skill the same reference is written `WP:path:line`.
- Evidence: a static read of the source, plus a local run captured with Playwright at 1440 / 820 / 390. Values marked **measured** are computed styles and bounding boxes from the running app (`work/screenshots/workpulseAsia/metrics.json`, key given in backticks), not values read from source.
- Counts are regex counts over `src/**/*.{ts,tsx}` (259 `.tsx`, 319 `.ts`; `src/app/globals.css` is the only stylesheet and is counted separately). Treat them as ±1–2.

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

- Next.js `^16.3.8` App Router, React `19.2.4`, TypeScript (`package.json:40,47`). Data through SWR and REST route handlers, no server actions (`CONVENTIONS.md:8,64`).
- Tailwind CSS v4 with `tw-animate-css` (`package.json:62,75,77`). Tokens are CSS variables in one file, mapped to utilities through `@theme inline` (`src/app/globals.css:1-3,8-54`).
- shadcn/ui, style `radix-luma`, base color `neutral`, lucide icons (`components.json:3-13`). The 30 files in `src/components/ui/` are close to stock registry output, retuned only through tokens.
- i18n with `next-intl`, cookie-based, no locale segment in the URL (`package.json:41`; `src/i18n/request.ts:7-17`).
- Layers: tokens (`src/app/globals.css`) → primitives (`src/components/ui`) → shared (`src/components/shared`: page header, empty state, badges, date field) → shell (`src/components/app`) → feature folders. Status colors are typed maps in TypeScript (`src/lib/constants.ts:27-134`).
- Written design rules exist and are short: card recipe, radius by role, page header, skeleton and empty state, table header style (`CONVENTIONS.md:49-58`).
- Unused weight: `framer-motion` is a dependency with zero imports (`package.json:37`) and is still listed as part of the UI stack (`README.md:12`).

## 2. Tokens actually in use

Hex values in the Value column are sRGB approximations of the oklch source; contrast ratios were computed from them.

| Role | Value | Source | In the standard |
| --- | --- | --- | --- |
| Page background | `--background: oklch(0.984 0.004 165)` (≈ `#f7fbf9`, faint green paper) | `src/app/globals.css:58` | hr profile `--jw-color-canvas` (`#f7fbf9`) |
| Card, popover surface | `oklch(1 0 0)` | `src/app/globals.css:60,62` | equal to base `--jw-color-surface` (`#ffffff`) |
| Body text | `--foreground: oklch(0.2 0.02 170)` (≈ `#0d1915`) | `src/app/globals.css:59` | hr `--jw-color-text`, `--jw-color-header-fg` (`#0d1915`) |
| Secondary text | `--secondary-foreground: oklch(0.35 0.06 165)` | `src/app/globals.css:67` | hr `--jw-color-text-secondary`, `--jw-color-table-header-fg` (`#154433`) |
| Muted text | `--muted-foreground: oklch(0.5 0.02 170)` (≈ `#586761`, 5.9:1 on white) | `src/app/globals.css:69` | hr `--jw-color-text-muted`, `--jw-color-text-subtle`, `--jw-color-sidebar-fg-muted` (`#586761`) |
| Muted fill | `--muted: oklch(0.962 0.008 165)` | `src/app/globals.css:68` | hr `--jw-color-surface-muted`, `--jw-color-border-subtle`, `--jw-color-table-header-bg` (`#eef4f1`) |
| Border | `--border: oklch(0.918 0.008 165)` (≈ `#dfe6e2`) | `src/app/globals.css:73` | hr `--jw-color-border`, `--jw-color-header-border` (`#dfe6e2`) |
| Input | `--input: oklch(0.9 0.01 165)`, used as a 50% fill with a transparent border | `src/app/globals.css:74`; `src/components/ui/input.tsx:11` | changed: the value survives as hr `--jw-color-border-strong` (`#d8e0dc`); inputs get a visible `--jw-color-border-control` (`#84948d`) |
| Primary (brand green) | `--primary: oklch(0.55 0.125 162)` (≈ `#00875a`; 4.55:1 with white, 4.36:1 on the page background) | `src/app/globals.css:64` | hr `--jw-color-brand` (`#00875a`); changed for text and fills: `--jw-color-accent`, `--jw-color-action`, `--jw-color-success` (`#007a51`) |
| Dark green | `--accent-foreground: oklch(0.4 0.09 163)` | `src/app/globals.css:71` | hr `--jw-color-accent-hover`, `--jw-color-action-hover`, `--jw-color-sidebar-active-fg`, `--jw-color-success-strong` (`#005639`) |
| Soft green | `--accent: oklch(0.955 0.02 163)` | `src/app/globals.css:70` | hr `--jw-color-accent-soft`, `--jw-color-sidebar-active-bg`, `--jw-color-row-selected`, `--jw-color-success-soft` (`#e5f5ec`) |
| Focus ring | `--ring: oklch(0.55 0.125 162 / 55%)`, drawn as `ring-3 ring-ring/30` | `src/app/globals.css:75`; `src/components/ui/button.tsx:8` | changed: hr `--jw-color-focus` (`#007a51`, solid) |
| Danger | `--destructive: oklch(0.577 0.245 27.325)` | `src/app/globals.css:72` | not adopted (base `--jw-color-danger`) |
| Success, warning | no token; raw `emerald-*` and `amber-*` utilities | `src/lib/constants.ts:42-43,47-48` | not adopted |
| Sidebar group | `--sidebar: oklch(0.972 0.003 250)` (≈ `#f4f6f8`, cool grey) with its own `-foreground`, `-primary`, `-accent` (hover), `-border`, `-ring` | `src/app/globals.css:87-94` | the `--jw-color-sidebar-*` group; hr `--jw-color-sidebar-bg` (`#f4f6f8`), `-fg` (`#1f2a26`), `-hover` (`#e7e9ec`), `-border` (`#dee2e5`) |
| Chart 1–5 | green, orange, teal, amber, slate blue | `src/app/globals.css:76-80` | hr `--jw-color-chart-1` … `-5` (`#00875a`, `#f97312`, `#009392`, `#f2a029`, `#64748b`); base `--jw-color-chart-2` (`#009392`), `--jw-color-chart-4` (`#64748b`) |
| Status colors | 11 task statuses, 4 priorities, 5 roles, 4 grades as `bg-X-50 text-X-700 border-X-200` in slate, blue, orange, emerald, amber, gray, red, violet, sky and teal | `src/lib/constants.ts:27-134,172-175` | not adopted (five semantic states) |
| Font | Be Vietnam Pro through `next/font/google`, subsets `latin` and `vietnamese`, weights 400–800; `--font-sans` has no CJK and no generic fallback | `src/app/layout.tsx:14-18`; `src/app/globals.css:11` | not adopted |
| Mono font | `--font-mono: var(--font-geist-mono)`; the variable is never defined, `font-mono` is used 41 times | `src/app/globals.css:12` | not adopted |
| Type sizes | `text-xs` 12px ×679, `text-sm` 14px ×478, `text-[11px]` ×188, `text-[10px]` ×73, `text-base` ×32, `text-lg` ×28, `text-[13px]` ×26; 41 distinct arbitrary sizes in 375 uses; no size tokens | e.g. `src/components/app/sidebar.tsx:217,345` | not adopted (12px floor) |
| Radius | `--radius: 0.5rem`; sm 4, md 6, lg 8, xl 10, 2xl 12, 3xl 14, 4xl 16; rule: controls md or lg, cards xl, dialogs 2xl, full only for avatar, switch, short badge | `src/app/globals.css:46-53,81`; `CONVENTIONS.md:53` | `--jw-radius-md` (6px), `--jw-radius-lg` (10px), `--jw-radius-xl` (12px); roles changed: cards use `--jw-radius-md`, 10px moves to dialogs and popovers |
| Elevation | every card `shadow-sm` (×213); overlays `shadow-lg` or `shadow-xl` with `ring-1` | `CONVENTIONS.md:50`; `src/components/ui/dialog.tsx:64` | card shadow not adopted; overlay-only elevation kept |
| Spacing | Tailwind 4px grid with 6px and 10px half-steps; 0 arbitrary `gap-[…]`, `p-[…]`, `px-[…]`, `py-[…]` values | `CONVENTIONS.md:50` | — |
| Motion | overlays `duration-100`; sidebar and sheets `duration-200`; every page fades up 6px over 0.35s | `src/components/ui/dialog.tsx:42`; `src/components/app/sidebar.tsx:456`; `src/app/globals.css:388-400` | page fade not adopted |
| Dark theme | full `.dark` variable set, plus global overrides of light pastel utilities | `src/app/globals.css:97-134,199-202` | — |

## 3. Layout dimensions

| Element | Source value | Measured | Source |
| --- | --- | --- | --- |
| Sidebar, expanded | 260px | 260 (`desktop_1440x900.dashboard.sidebar.width`) | `src/components/app/sidebar.tsx:33` |
| Sidebar, rail | 72px between `lg` and `xl`; hover or focus opens it as an overlay, the layout spacer stays 72px so content does not reflow | — | `src/components/app/sidebar.tsx:34,434-443,455-457` |
| Sidebar pin | cookie `wp-sidebar-pinned`, read on the server to avoid a hydration shift | — | `src/components/app/sidebar.tsx:32`; `src/app/(app)/layout.tsx:22-24` |
| Phone navigation | 260px left sheet below `lg`; no bottom navigation | `36-nav-menu-mobile.png` | `src/components/app/header.tsx:19-29` |
| Nav item | `text-[13.5px] font-medium`, `px-2.5 py-2`, `rounded-lg`; active `bg-primary/10 text-primary font-semibold`, no left bar | 13.5px / 500, 36.25px high (`users_table.typeSamples.sidebarNavItem`) | `src/components/app/sidebar.tsx:217-221` |
| Nav group label | `text-[10px] font-bold tracking-[0.12em] uppercase` | 10px / 700 (`typeSamples.sidebarSectionLabel`) | `src/components/app/sidebar.tsx:345` |
| Locked-module tag 開発中 (in development) | `text-[9px]` pill | 9px, 13px high | `src/components/app/sidebar.tsx:201` |
| Header | `calc(3.5rem + safe-area-inset-top)`, sticky, `bg-card/80 backdrop-blur-md`, `px-4`; no page title, no breadcrumb | 56px high, 16px inline padding (`dashboard.header`) | `src/components/app/header.tsx:17` |
| Header search trigger | `h-9 w-64 rounded-lg`, icon only below `md` | 256 × 36, radius 8px | `src/components/app/global-search.tsx:53,65` |
| Scroll container | root is `flex h-dvh`; `<main>` is the only scroller, with `scrollbar-gutter: stable` on both `html` and `<main>` | document is 1430px wide in a 1440px window (`dashboard.documentScrollWidth`) | `src/app/(app)/layout.tsx:47-60`; `src/components/app/app-main.tsx:22`; `src/app/globals.css:151-155` |
| Content area | `max-w-[1600px] p-4 lg:p-6` | padding 24px, max-width 1600px, 1160px wide at 1440 (`dashboard.pageContent`) | `src/components/app/app-main.tsx:23` |
| Page header | `h1 text-xl font-bold tracking-tight`, subtitle `text-sm text-muted-foreground`, `mb-5` | 20px / 700, line-height 28px, letter-spacing −0.5px; subtitle 14px (`dashboard.pageTitle`) | `src/components/shared/page-header.tsx:11-18` |
| Button | default `h-9`, `sm` `h-8`, `xs` `h-6`, `lg` `h-10`; `rounded-lg text-sm font-medium` | primary 36px, radius 8px, 14px / 500, padding 0 12px (`users_table.primaryButton`) | `src/components/ui/button.tsx:8,24-28` |
| Input | `h-9 rounded-lg border-transparent bg-input/50`, `text-base md:text-sm` (16px on phones) | 36px, radius 8px, 14px, border color transparent (`users_table.input`) | `src/components/ui/input.tsx:11` |
| Table | head `h-12 px-3`, cell `p-3 whitespace-nowrap`, wrapper `overflow-x-auto` | header row 48px at 12px / 500, body row 61px, cell 14px with 12px padding (`users_table.table`) | `src/components/ui/table.tsx:11,73,86` |
| Card | `rounded-xl border bg-card shadow-sm` with `p-4` or `p-5` | radius 10px, 1px border, padding 20px, shadow `0 1px 3px` + `0 1px 2px -1px` at 10% black (`dashboard.card`) | `CONVENTIONS.md:50` |
| Stat tile value | `text-base` to `text-3xl`, depending on which of the local implementations is used | 24px / 700 with a 12px label on `/users` (`typeSamples.statCardValue`) | `src/components/attendance/team-month.tsx:206-216`; `src/components/attendance/team-attendance.tsx:286-293` |
| Dialog | `rounded-2xl p-6`, `max-w-[calc(100%-2rem)] sm:max-w-md`, scrim `bg-black/40`, footer stacks reversed on phones | `22-dialog-add-user-desktop.png` | `src/components/ui/dialog.tsx:42,64,110` |
| Breakpoints | Tailwind defaults: `sm` 640 (×363), `md` 768 (×85), `lg` 1024 (×65), `xl` 1280 (×66); sidebar appears at `lg`, expands at `xl` | — | `src/components/app/sidebar.tsx:36,455-457` |
| Touch targets | `max-sm:h-11` and `max-sm:size-11` helpers (44px on phones); checkbox hit area extended | — | `src/components/training/shared.ts:136-137`; `src/components/ui/checkbox.tsx:17` |
| Horizontal overflow | tables scroll inside their own wrapper | no document-level overflow at 1440 / 820 / 390. Inner scrollers: task list 1168px and ranking table 1209px in 1110 / 786 / 356; users 992px in 786 / 356; team attendance 900px in 786 / 356. On the phone, `<main>` has scrollWidth 455 (task list) and 410 (evaluation) in a 390px box (`horizontal_overflow.*`) | `src/components/ui/table.tsx:11`; `src/components/attendance/team-month.tsx:132-133` |

## 4. Components worth knowing

- **Time clock card.** One primary button, 48px high and full width, whose label and disabled state follow the record: register face → 出勤打刻 (clock in) → 退勤打刻 (clock out) (`src/components/attendance/my-attendance.tsx:179-183,288-297`). A second outline button appears only while a lunch action applies (`src/components/attendance/my-attendance.tsx:298-309`). State pill 未打刻 (not clocked in) / 勤務中 (working) / 昼休み中 (on lunch) / 勤務終了 (shift ended) (`src/components/attendance/my-attendance.tsx:244`; `src/messages/ja/attendance.json:9-15`). Unknown times render as `--:--` (`src/components/attendance/my-attendance.tsx:254`).
- **Precondition cards and privacy note.** Face, network and today conditions sit beside the button as three cards, followed by a note that images stay on the device (`src/components/attendance/my-attendance.tsx:339-341,395-397`; `src/messages/ja/attendance.json:45`).
- **Attendance record badges.** Pills stack per record: on time or late, then 追加 (manually added) or 修正済 (edited) with the reason in `title` (`src/components/attendance/my-attendance.tsx:541-542,554-561`; `src/messages/ja/attendance.json:276-277`). These pills have no border and no dot, unlike the shared badge.
- **Team tables.** Raw `<table>` with a minimum width inside `overflow-x-auto` (`src/components/attendance/team-attendance.tsx:112-113`; `src/components/attendance/team-month.tsx:132-133`); numeric columns right-aligned (`src/components/attendance/team-month.tsx:138-140`); one status per day chosen by precedence exempt → leave → day off → missing → late → on time (`src/components/attendance/team-attendance.tsx:206-212`).
- **Status badge.** One base string, `rounded-full border px-2.5 py-0.5 text-xs font-medium` plus a 6px dot and always a text label (`src/components/shared/badges.tsx:17-18`); colors come from the typed maps (`src/lib/constants.ts:27-30`). The base string is copied into two other files (`src/components/organization/people-status-badge.tsx:32`; `src/components/training/training-ui.tsx:27`).
- **Page header.** Title, optional subtitle, right-aligned actions (`src/components/shared/page-header.tsx:11-18`).
- **Empty state.** 48px muted circle with a 24px icon, 14px title, 12px hint, optional action; 46 uses (`src/components/shared/empty-state.tsx:22-34`). Filtered lists pass their own title and hint (`src/components/users/users-table.tsx:257`).
- **Skeletons that mirror the layout.** 13 route-level `loading.tsx` files reuse the real grid (`src/app/(app)/dashboard/loading.tsx:4-13`; `src/components/dashboard/dashboard-skeleton.tsx:16-27`); table skeleton rows repeat the real columns including the ones hidden per breakpoint (`src/components/organization/people-tab.tsx:213-236`); list skeleton sets `aria-busy` (`src/components/organization/people-mobile-list.tsx:34`).
- **Table to list.** The employee table is hidden below `md` and replaced by a list (`src/components/organization/people-tab.tsx:181,186`; also `src/components/training/programs-view.tsx:174`); secondary columns hide at `lg` and `xl` (`src/components/organization/people-tab.tsx:196,205`).
- **Settings page.** `lg:grid-cols-[15rem_minmax(0,1fr)]` with a sticky section nav that becomes a scrolling chip row on phones (`src/components/attendance/attendance-settings.tsx:237-240`); an orange dot marks a section with unsaved changes and the footer offers revert and save (`src/components/attendance/attendance-settings.tsx:272,294-300`).
- **Approval item.** Old due date struck through, arrow, new date (`src/components/task-detail/extensions-card.tsx:198-204`); approve and reject buttons become 44px on phones (`src/components/task-detail/extensions-card.tsx:232,240`); the notification menu has a 承認待ち (awaiting approval) tab with a count (`src/components/app/notification-bell.tsx:125-131`).
- **Phone filter sheet and scrolling tabs.** Advanced filters open in a bottom sheet with `rounded-t-2xl` and bottom safe-area padding (`src/components/organization/people-filter-controls.tsx:220`); the tab bar scrolls horizontally with an edge fade (`src/components/organization/org-page-tabs.tsx:75-79`).
- **Sortable header and pager.** Header button with `aria-sort` (`src/components/tasks-views/task-table.tsx:277-283`); the pager is an inline footer, not a shared component (`src/components/tasks-views/task-table.tsx:209-212`).
- **Weekday chips.** Toggle buttons with `aria-pressed`, ordered Monday to Sunday (`src/components/attendance/days-off-picker.tsx:7,24-34`).
- **Data error card.** Icon, message and retry button on the dashboard (`src/components/dashboard/dashboard-client.tsx:128-139`); attendance shows plain destructive text instead (`src/components/attendance/attendance-view.tsx:39-41`).
- **Toast.** Sonner at `top-center` with `richColors` (`src/app/layout.tsx:87`); 203 `toast.error` and 121 `toast.success` calls.
- **Segmented control, three versions.** Tabs override with a solid primary active tab (`src/components/tasks-views/tasks-toolbar.tsx:118-121`), a second override (`src/components/dashboard/dashboard-filters.tsx:240`) and a hand-built `role="tablist"` (`src/components/training/programs-view.tsx:87`).
- **Dead primitives.** shadcn `Card` and `Badge` exist and have 0 uses (`src/components/ui/card.tsx:15`; `src/components/ui/badge.tsx:8`); real cards are the class string `rounded-xl border bg-card`, 134 occurrences.

## 5. Japanese localization facts

- Locales are `vi` (default and source of truth), `en`, `ko`, `zh`, `ja` (`src/i18n/config.ts:1-3,14`). The locale comes from the cookie `wp_locale` and falls back to `vi` (`src/i18n/config.ts:4`; `src/i18n/request.ts:7-17`). Switching posts to `/api/locale` and reloads the page (`src/components/app/language-switcher.tsx:21-31`).
- `<html lang={locale}>` is set from next-intl, so the Japanese locale does get `lang="ja"` (`src/app/layout.tsx:74`).
- Messages live in `src/messages/<locale>/<module>.json`, 15 modules, 3,124 leaf keys per locale with no key missing in `ja`; the rule is to update all five files together (`CONVENTIONS.md:31`).
- 124 `ja` values are identical to `en` and contain no Japanese (chat 81, organization 31, common 9), including the whole time picker (`src/messages/ja/common.json:258-262`); 6 `ja` strings contain Vietnamese.
- Hard-coded, untranslated UI text: "Menu" (`src/components/app/header.tsx:21,26`), "Close" (`src/components/ui/dialog.tsx:79`; `src/components/ui/sheet.tsx:80`), `Ctrl K` (`src/components/app/global-search.tsx:60`), `HH` (`src/components/ui/time-picker.tsx:227`), `Q{quarter}` (`src/components/shared/period-picker.tsx:169`), and a Vietnamese PWA description (`src/app/manifest.ts:7`).
- No Japanese font family is named anywhere in `src/` (0 hits for Noto Sans JP, Hiragino, Yu Gothic, Meiryo). **Measured** `body` font-family is `"Be Vietnam Pro", "Be Vietnam Pro Fallback"` (`desktop_1440x900.dashboard.body.fontFamily`), so kana and kanji come from whatever the device supplies.
- Dates are `dd/MM/yyyy` and `dd/MM/yyyy HH:mm` for every locale (`src/lib/format.ts:17-27`), stated as a rule (`CONVENTIONS.md:65`). Attendance builds `${d}/${m}/${y}` and `${m}/${y}` by hand (`src/components/attendance/attendance-format.ts:61-64,77-80`); the date field prints `dd/MM/yyyy` (`src/components/shared/date-field.tsx:62`). There is no `yyyy/MM/dd` or `yyyy年M月d日` pattern, and no Japanese era support.
- Time zone is fixed to `Asia/Ho_Chi_Minh` in the next-intl config (`src/i18n/request.ts:16`) and hard-coded in 10 files (`src/components/attendance/attendance-format.ts:1`); `Asia/Tokyo` has 0 hits. One server string is formatted with a literal `vi-VN` locale (`src/lib/training-reminders.ts:29`).
- Time is 24-hour (`src/components/attendance/attendance-format.ts:5-17`). Weekday names come from `Intl.DateTimeFormat(locale, { weekday: "long" })` (`src/components/attendance/attendance-format.ts:35-37`). Weeks start on Monday for every locale (`src/components/calendar/calendar-view.tsx:248,250`). Calendars have no Saturday, Sunday or holiday coloring, and the holiday hint lists Vietnamese public holidays in Japanese (`src/messages/ja/attendance.json:322,326-331`).
- Durations use unit words, not decimals: `{h}時間{m}分`, `{n}日`, `{n}回` (`src/messages/ja/attendance.json:53-55`); overdue offsets have a hand-written `ja` branch (`src/lib/format.ts:61-72`).
- No CSS for Japanese text: `word-break`, `line-break`, `font-feature-settings` have 0 hits. Latin-only devices are applied to translated labels: `uppercase` with letter-spacing (`src/components/app/sidebar.tsx:345`; `src/components/attendance/my-attendance.tsx:252`), `capitalize` (`src/components/attendance/my-attendance.tsx:71`), `italic` (`src/components/task-detail/task-detail-view.tsx:112`), negative tracking on headings (`src/components/shared/page-header.tsx:13`; `src/app/(auth)/login/page.tsx:104`).
- Register is plain polite です・ます throughout (ください ×160, しますか？ ×27, no いたします or ございます), with さん after names (`src/messages/ja/attendance.json:159`). Core labels: 保存 (save), キャンセル (cancel) (`src/messages/ja/common.json:61-62`); 必須 (required), 任意 (optional) (`src/messages/ja/common.json:135-136`); delete confirmation 本当に削除しますか？この操作は取り消せません。 (`src/messages/ja/common.json:152`); completion toast 変更を保存しました (`src/messages/ja/common.json:147`); deadline statuses 期限間近 (due soon), 期限超過 (overdue), 延長済み (extended), 遅延完了 (completed late), 確認待ち (awaiting review) (`src/messages/ja/common.json:13-17`).
- `必須` exists as a label, yet required fields are marked with a red `*` only (`src/components/task-detail/create-task-form.tsx:397`).
- Avatar initials assume space-separated Latin names (`src/lib/format.ts:114-118`). Browser zoom is disabled (`src/app/layout.tsx:58-59`).

## 6. Strongest decisions

1. **Semantic tokens in one file, with a separate sidebar group** and light/dark parity (`src/app/globals.css:56-95,97-134`). The rail can differ from the page without ad hoc colors.
2. **Compact radius scale that is written down and followed**: 6–8px controls, 10px cards, 12px dialogs (`src/app/globals.css:46-53`; `CONVENTIONS.md:53`); `rounded-3xl` and `rounded-4xl` have 0 uses and only 14 radii are arbitrary.
3. **Disciplined geometry**: 0 arbitrary spacing values; cards share one recipe (`CONVENTIONS.md:50`).
4. **Stable shell**: 260 / 72px sidebar with a server-read pin, hover expansion that does not reflow, 56px header, one scroll container, 1600px content cap (`src/components/app/sidebar.tsx:33-34,434-443`; `src/app/(app)/layout.tsx:22-24`; `src/components/app/app-main.tsx:22-23`).
5. **State-driven single CTA on the time clock**, with the reasons an action is unavailable shown beside it (`src/components/attendance/my-attendance.tsx:179-183,288-297,339-341`).
6. **Audit transparency in attendance**: manual and edited records carry visible badges with the reason (`src/components/attendance/my-attendance.tsx:554-561`).
7. **Skeletons mirror the final layout** at route and component level, and 21 SWR calls keep previous data so filters do not blank the view (`src/app/(app)/dashboard/loading.tsx:4-13`; `src/components/organization/people-tab.tsx:213-236`).
8. **Status always pairs a dot and a label**, from one typed map with badge, dot and chart renderings (`src/components/shared/badges.tsx:17-18`; `src/lib/constants.ts:27-30`). Derived deadline statuses are named separately from stored ones (`src/lib/constants.ts:61-62`).
9. **Phone handling without a separate app**: table → list, 44px helper, bottom-sheet filters, 16px input text (`src/components/organization/people-tab.tsx:181,186`; `src/components/training/shared.ts:136-137`; `src/components/ui/input.tsx:11`).
10. **Settings pattern** with section navigation and an explicit unsaved state (`src/components/attendance/attendance-settings.tsx:237-240,294-300`).
11. **Message discipline**: module-split files and full key parity across five locales (`CONVENTIONS.md:31`). The Japanese copy itself keeps one register.
12. **Print stylesheet**: only `.print-area` prints, app chrome is removed (`src/app/globals.css:500-505`).

## 7. Weaknesses and defects

Most severe first.

1. **No Japanese typeface.** Only Be Vietnam Pro (`latin`, `vietnamese`) is loaded and `--font-sans` has no CJK or generic fallback (`src/app/layout.tsx:14-18`; `src/app/globals.css:11`). Weight, metrics and glyph style of Japanese text are uncontrolled.
2. **Locale-blind dates and a non-Japan time zone.** `dd/MM/yyyy` for every locale and `Asia/Ho_Chi_Minh` in 10 files (`src/lib/format.ts:17-27`; `src/i18n/request.ts:16`; `src/components/attendance/attendance-format.ts:1`). A Japanese user sees day-first dates and clock times in another zone.
3. **Japanese locale incomplete**: 124 English strings, 6 with Vietnamese, hard-coded English for screen readers (`src/messages/ja/common.json:258-262`; `src/components/ui/dialog.tsx:79`), against the project's own rules (`CONVENTIONS.md:31,33`).
4. **Micro type**: `text-[11px]` ×188 and `text-[10px]` ×73 (261 uses of 10–11px), plus `text-[9px]` ×7 and `text-[8px]` ×4; 41 distinct ad hoc sizes (`src/components/app/sidebar.tsx:201,345`; `src/components/attendance/my-attendance.tsx:642`).
5. **Login page outside the system**: hard-coded hex backgrounds (`src/app/(auth)/login/page.tsx:58-59`), a full-bleed hero photo (`src/app/(auth)/login/page.tsx:61`), radial and conic gradients (`src/app/(auth)/login/page.tsx:151`; `src/app/(auth)/login/login-form.tsx:25`), a gold accent `#f1c873` used nowhere else and 36–40px headline with negative tracking (`src/app/(auth)/login/page.tsx:104-106`), `rounded-[7px]` controls (`src/app/(auth)/login/login-form.tsx:176`). The sibling forgot-password page uses the tokens.
6. **Rainbow status utilities**: ten Tailwind hue names in the status, priority, role and grade maps (`src/lib/constants.ts:27-134,172-175`); about 1,500 raw palette utilities in `src/`; orange alone marks unread counts, unsaved changes, a status, a priority and a role (`src/components/app/sidebar.tsx:237`; `src/components/attendance/attendance-settings.tsx:272`; `src/lib/constants.ts:37-38,108-109,131`).
7. **Decoration that reads as template work**: three-stop green gradient on the clock card (`src/components/attendance/my-attendance.tsx:227`), sky gradient KPI card with a `text-5xl` / `text-6xl` figure (`src/components/dashboard/kpi-cards.tsx:271,282`), blurred blobs behind the chat empty state (`src/components/chat/chat-shell.tsx:131-134`), frosted header (`src/components/app/header.tsx:17`), a 2.1s splash plus 0.52s fade (`src/components/app/app-splash.tsx:6-7`), page fade-up on every navigation (`src/app/globals.css:388-400`).
8. **Inputs have no visible border**: `border-transparent bg-input/50` (`src/components/ui/input.tsx:11`; measured border color transparent).
9. **Validation by toast**: 203 `toast.error` calls against 10 `role="alert"` regions; field-level error text is the exception.
10. **`window.confirm` for destructive actions** in 5 places, including deleting an attendance record and resetting face data (`src/components/attendance/record-edit-dialog.tsx:94`; `src/components/attendance/team-attendance.tsx:45`; `src/components/attendance/attendance-leaves.tsx:77`; `src/components/task-detail/reports-card.tsx:583`; `src/components/chat/chat-thread.tsx:1107`).
11. **Accessibility gaps**: zoom disabled (`src/app/layout.tsx:58-59`); icon-only month buttons with no label (`src/components/attendance/my-attendance.tsx:437-445`); tooltip delay 0 (`src/components/ui/tooltip.tsx:9`); 190 raw `<button>` against 388 `<Button>`; reduced motion is honored for the splash but not for the page fade or overlays (`src/app/globals.css:476-482`).
12. **Duplicates**: 10 stat-card implementations, about 15 badge or pill implementations, 3 segmented controls, 2 table systems (shadcn `Table` and raw `<table>`, although `CONVENTIONS.md:56` mandates the first), 5 date and time entry patterns. The date field allows past dates only (`src/components/shared/date-field.tsx:94-96`).
13. **Broken mono token** (`src/app/globals.css:12`).
14. **No route-level error or not-found page** in the authenticated app; the only `error.tsx` belongs to the document preview.
15. **Docs disagree with code**: attendance is described as not implemented (`AGENTS.md:87`) while the module exists; `framer-motion` is listed as in use (`README.md:12`).
16. **Unrelated artifacts in the repo root**: a 1,657-line static salon menu page and its images. Its font stack is the only Japanese one in the repository (`hikari-nail-menu.html:48`) and is not part of this product.

## 8. What the rendered screens showed

35 screenshots. File names are those of the capture set made for this analysis; the images shipped with the skill, if any, are in `assets/screenshots/workpulseAsia/` under the same names. Japanese glyphs in these captures are a stand-in font (see section 9).

Strong:

- Same shell and page rhythm on every page: 260px sidebar, 56px header, 24px padding, 20px title, then controls, then cards (`02-dashboard-desktop.png`, `06-attendance-team-desktop.png`, `11-users-table-desktop.png`, `17-tasks-board-desktop.png`).
- One card recipe carries tiles, tables and forms (`02-dashboard-desktop.png`, `13-profile-desktop.png`).
- Tables scan well: 12px muted header, 61px rows with a two-line identity cell; numeric columns right-aligned, exceptions colored while normal values stay neutral (`06-attendance-team-desktop.png`).
- Badges are consistent across table and kanban (`11-users-table-desktop.png`, `17-tasks-board-desktop.png`, `18-tasks-list-desktop.png`).
- Empty states share one pattern (`16-training-empty-desktop.png`, `15-chat-desktop.png`).
- The shell adapts: sidebar becomes a left sheet (`36-nav-menu-mobile.png`), tiles reflow 6 → 3 → 2 columns (`11-users-table-desktop.png`, `29-users-table-tablet.png`, `34-users-table-mobile.png`), login drops its photo (`31-login-mobile.png`). Dark theme mostly carries through (`26-attendance-team-dark-desktop.png`).

Defects:

1. Wide tables are cut at the right edge with no cue that they scroll: last column of the task list (`18-tasks-list-desktop.png`), ranking bars (`20-evaluation-desktop.png`), three users columns on tablet (`29-users-table-tablet.png`), a cut-off e-mail address on the phone (`34-users-table-mobile.png`).
2. Japanese column headers break one character per line when columns narrow, for example 休 / 暇 and 遅 / 刻 (`28-attendance-team-tablet.png`).
3. Labels truncated mid-word in filter triggers, a stat tile, a search placeholder and a chip (`11-users-table-desktop.png`, `29-users-table-tablet.png`, `34-users-table-mobile.png`, `30-tasks-board-tablet.png`, `35-newsfeed-mobile.png`).
4. Dates are day-first under a Japanese UI and inconsistent between screens: `dd/MM/yyyy` in tables and profile (`11-users-table-desktop.png`, `13-profile-desktop.png`, `05-attendance-history-full-desktop.png`), `yyyy/MM/dd` plus weekday on the clock card (`04-attendance-clock-desktop.png`), `yyyy年M月` in the calendar (`19-calendar-month-desktop.png`), `MM/yyyy` in period pickers (`02-dashboard-desktop.png`).
5. Dark mode misses the dashboard KPI card: it stays light blue and its label nearly disappears (`25-dashboard-dark-desktop.png`).
6. Two adjacent ranking columns share the header 期限超過 (`20-evaluation-desktop.png`).
7. A blank 10px strip at the right edge on desktop that the header border, dialog scrim and sheet do not cover (`22-dialog-add-user-desktop.png`, `23-command-palette-desktop.png`, `12-employee-profile-sheet-desktop.png`).
8. Login hero text sits on a busy photo and one feature chip is hard to read; the page is far more decorative than the app behind it (`01-login-desktop.png`, `24-login-error-desktop.png`).
9. Sidebar group labels at 10px and 開発中 tags at 9px (`02-dashboard-desktop.png`, `36-nav-menu-mobile.png`).
10. Equal-height cards leave large blanks (`02-dashboard-desktop.png`, `27-dashboard-tablet.png`, `04-attendance-clock-desktop.png`).
11. Latin runs in Be Vietnam Pro look wider and heavier than the adjacent Japanese glyphs, as in "Excelをインポート" (`11-users-table-desktop.png`, `01-login-desktop.png`).
12. Completed calendar events are pale, struck through and truncated (`19-calendar-month-desktop.png`); five stat tiles in a two-column grid leave an orphan (`28-attendance-team-tablet.png`); the activity log shows seconds while the rest of the page shows minutes (`10-task-detail-approval-full-desktop.png`).
13. Avatar initials take one character from each name part, so Japanese names give two kanji that are hard to read at list sizes (`02-dashboard-desktop.png`, `17-tasks-board-desktop.png`, `18-tasks-list-desktop.png`); the cause is in section 5 (`src/lib/format.ts:114-118`).
14. One dashboard card prefixes every unit with a Vietnamese unit-type word that all other screens translate (`02-dashboard-desktop.png`, `27-dashboard-tablet.png`).
15. An e-mail address is truncated in the two-column field grid of the profile sheet although the sheet is about 510px wide (`12-employee-profile-sheet-desktop.png`).

## 9. What was not verified

- The static analysis installed and ran nothing. `node_modules` was absent, so `shadcn/tailwind.css` and `tw-animate-css` were not inspected. Counts taken from single-line JSX tags are lower bounds.
- The repository's own screenshots show the Vietnamese locale at 1366×768; it contains no Japanese-locale capture.
- The local run used `next dev`, not a production build; the dev indicator was hidden and the launch splash skipped.
- **Japanese glyphs in the captures are a stand-in.** The app names no Japanese family, so Noto Sans JP was supplied to the capture browser only. Glyph shapes and the balance of mixed-script lines will differ per device.
- Attendance rows are sample records entered through the admin manual-entry API, so every row carries 追加 and face-match values are not real. Faces cannot be enrolled headlessly: the clock card was captured only in its not-enrolled state, and the clock-in, clock-out and lunch states were not rendered.
- The chat server was not started, so message threads are not captured. Single sign-on and the face-scan dialog (camera) were not exercised. Menu items marked 開発中 have no page.
- People, company, org units and free text in the captures are fictional Japanese sample data substituted in the local database before capture; structure, counts, dates, statuses and scores are the repository seed. The default org catalog stays Vietnamese in the database and is translated by the UI, which is how defect 14 in section 8 shows.
- `metrics.json` holds element measurements for two desktop pages only (dashboard and users) and overflow checks for five routes at three viewports. Tablet and phone were emulated with overlay scrollbars; dark shots use `prefers-color-scheme: dark`.
- Neither the analysis nor the capture reports keyboard traversal, screen-reader output, real-device or print testing.
