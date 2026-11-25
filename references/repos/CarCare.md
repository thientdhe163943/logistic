# 整備Pro (`CarCare`) — evidence digest

Read this when a rule in the standard cites CC and you need to see what the repository really does, or before reusing one of its patterns (base-font scaling, shape-coded status, dispatch board, phone sheets).

- Short name **CC**. Paths are relative to the repo root (`sources/CarCare/CarCare-main/`); elsewhere in the skill the same reference is written `CC:path:line`.
- Evidence: a static read of every CSS file under `web/src`, `DESIGN.md`, the theme objects and the main screens, plus a local run of the production build captured with Playwright at 1440×900 / 820×1180 / 390×844. **Measured** means a computed style or bounding box read from the running app (`metrics.json`, at the default 20px text size), not a value read from source.
- Counts are regex counts over the 22 CSS files in `web/src` plus the inline `<style>` of `web/index.html`; treat them as ±1–2.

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

- React 18, Ant Design `^5.24.0`, `lucide-react`, `dayjs` (utc + timezone plugins), `react-router-dom` 6, `@dnd-kit/core`, Fontsource variable Noto Sans and Noto Sans JP (`web/package.json:12-27`); built with Vite 5 and TypeScript (`web/package.json:32-33`). No Tailwind, CSS modules or Storybook.
- Monorepo: `web/` (SPA), `server/`, `shared/` (domain enums stored in Japanese, `shared/src/domain.ts:6-26`).
- Three surfaces in one build, chosen at runtime by host (`web/src/main.tsx:22-34`): the staff workshop app (`web/src/Layout.tsx:209-217`, scope `.workshop-app`), public booking (`web/src/pages/PublicBookingPage.tsx:143`, `web/src/publicBooking.css:2-15`) and a platform console (`web/src/platform/console.css:1-14`), plus a standalone login with its own antd theme (`web/src/pages/LoginPage.tsx:12-29`).
- Styling has four layers: antd theme objects in TS (root `web/src/main.tsx:38-44`, workshop `web/src/workshopTheme.ts:5-56`); CSS custom properties (legacy `:root` `web/src/styles.css:1-16`, overridden inside the workshop scope `web/src/workshop.css:2-34`); plain global CSS with scope prefixes and antd class overrides, using `:is(.workshop-app, .workshop-overlay)` for anything that renders in a portal (`web/src/workshop.css:111-116`); and 125 inline `style={{…}}` in 28 TSX files for geometry.
- Portal scoping: `ConfigProvider` injects the overlay class into Select popups, Drawers, Modals and Popovers so tokens and the font-size class follow them out of the app root (`web/src/Layout.tsx:171,210`).
- Component layers: antd primitives → thin wrappers (`web/src/components/ui.tsx:9-13`, `web/src/components/WorkshopTable.tsx:14-26`) → pages. The console keeps a parallel layer and states that nothing is shared (`web/src/platform/console.css:1-3`).
- `DESIGN.md` (written in Vietnamese) covers only the workshop app and says the code, not the document, is the source of truth (`DESIGN.md:3-5`).

## 2. Tokens actually in use

Workshop scope only; the other surfaces follow the table.

| Role | Value | Source | In the standard |
| --- | --- | --- | --- |
| Page background | `--bg` `#f4f7f9` | `web/src/workshop.css:7`; `web/src/workshopTheme.ts:14` | `--jw-color-canvas` |
| Well, table header, segmented track | `--strip` `#edf4f8` | `web/src/workshop.css:8`; `web/src/workshopTheme.ts:51` | `--jw-color-table-header-bg`; merged into `--jw-color-surface-muted` (`#eef3f7`) |
| Hover and selected wash | `--navy-light` = `--strip-2` `#e7f1fa` | `web/src/workshop.css:5,9` | `--jw-color-accent-soft` |
| Row hover | `#f3f8fc` | `web/src/workshopTheme.ts:51` | `--jw-color-row-hover` |
| Card, table, divider border | `--border` `#d6e1ec` | `web/src/workshop.css:10` | `--jw-color-border` |
| Input border | antd `colorBorder` `#c7d5e4` (measured on inputs, selects, default buttons) | `web/src/workshopTheme.ts:15` | `--jw-color-border-strong`; changed for controls: `--jw-color-border-control` (`#8494a6`) |
| Inner divider | `colorBorderSecondary` `#e1e9f1` | `web/src/workshopTheme.ts:16` | `--jw-color-border-subtle` |
| Text | `--text` `#16385e` | `web/src/workshop.css:11`; `web/src/workshopTheme.ts:12` | merged into `--jw-color-text` (`#17345a`) |
| Muted text | `--muted` `#496382` (measured 6.19:1 on white) | `web/src/workshop.css:12`; `web/src/workshopTheme.ts:13` | `--jw-color-text-muted` |
| Table header text | `#405e80` | `web/src/workshopTheme.ts:51` | `--jw-color-table-header-fg` |
| Primary, sidebar, page titles | `--navy` = `--sidebar` = `colorPrimary` `#0c5ba8` | `web/src/workshop.css:3,6`; `web/src/workshopTheme.ts:9` | `--jw-color-accent`; automotive profile `--jw-color-brand`, `--jw-color-action`, `--jw-color-sidebar-bg` |
| Links, focus ring, info | `--navy-2` = `--blue` `#0b5cab` | `web/src/workshop.css:4,13`; `web/src/workshopTheme.ts:10-11` | not adopted (near-duplicate of the accent) |
| Danger | `--red` = `colorError` `#b42320` | `web/src/workshop.css:16`; `web/src/workshopTheme.ts:24` | merged into `--jw-color-danger` (`#b42318`) |
| Success, warning | `--green`, `--yellow`, `colorSuccess`, `colorWarning` all aliased to `#0b5cab` | `web/src/workshop.css:14-15`; `web/src/workshopTheme.ts:17,20` | changed: `--jw-color-success` (`#2f7d4f`), `--jw-color-warning` (`#b45309`) stay real colors |
| Every antd preset hue | `blue` … `geekblue` = `#0b5cab` | `web/src/workshopTheme.ts:25-35` | not adopted |
| Done green (hard-coded) | `#2f7d4f` | `web/src/workshop.css:506,530` | `--jw-color-success` |
| Reminder amber (hard-coded) | `#b45309`, hover `#92400e`; banner `#fff4e0`, border `#d97706` | `web/src/workshop.css:668-673` | `--jw-color-warning`, `--jw-color-warning-strong`, `--jw-color-warning-soft`, `--jw-color-warning-border` |
| Urgent banner fill | `#fdecea` | `web/src/workshop.css:670` | `--jw-color-danger-soft` |
| Delivered / cancelled grey | fill `#eef1f4`, edge `#8a97a6` | `web/src/workshop.css:531` | `--jw-color-neutral-soft`, `--jw-color-neutral` |
| Load meter bar | `#5b9bd5` | `web/src/workshop.css:501` | `--jw-color-chart-5` |
| Sidebar text, hover, active, divider | `#e6eef7`; `rgba(255,255,255,.12)`; `rgba(255,255,255,.22)` + `#fff`; `rgba(255,255,255,.18)` | `web/src/workshop.css:47,60,65-66` | automotive profile `--jw-color-sidebar-fg`, `-hover`, `-active-bg`, `-active-fg`, `-border` |
| Font stack | `'Noto Sans Variable', 'Noto Sans JP Variable', 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Yu Gothic', Meiryo, sans-serif` | `web/src/typography.css:8` | `--jw-font-sans` (extended) |
| Base font size | `--workshop-font-base` 20 / 22 / 24px, user-selectable; small = base − 2 | `web/src/workshop.css:17-19,36-37`; `web/src/workshopDisplay.ts:3-5` | `[data-jw-density="large"]` (`--jw-font-size-body` 1.25rem) |
| Body line-height | 1.6 | `web/src/workshop.css:33` | `--jw-line-height-body` |
| Weights | 400 / 500 / 600 / 650–700 in the workshop layer | `DESIGN.md:123` | `--jw-font-weight-regular`, `-medium`, `-semibold`, `-bold` |
| Radius | `--workshop-radius` 4px; antd `borderRadius` 4 | `web/src/workshop.css:21`; `web/src/workshopTheme.ts:43-44` | `--jw-radius-sm` |
| Phone sheet radius | 12px modal sheet; 16px bottom sheet | `web/src/modalPhone.css:39`; `web/src/pages/phoneCalendar.css:117` | `--jw-radius-xl`, `--jw-radius-2xl` |
| Spacing rhythm | 4 · 8 · 12 · 16 · 20 · 24 · 32 | `DESIGN.md:136` | `--jw-space-1` … `--jw-space-8` |
| Control height | `50 + (fontSize − 20) × 2` → 50 / 54 / 58; small ≥ 42 (44 on phone) | `web/src/workshopTheme.ts:6,40-42` | changed: `--jw-size-control` 48px in the large density |
| Tap floor | 44×44px | `DESIGN.md:279` | `--jw-size-tap-min` |
| Shadow | buttons none; popover `0 4px 16px rgba(11,36,71,.06)`; job-card hover `0 2px 8px rgba(11,36,71,.14)` | `web/src/workshopTheme.ts:45,48`; `web/src/workshop.css:514` | `--jw-shadow-none`; `--jw-shadow-sm` (alpha lowered to .08) |
| Urgent stripe | `inset 3px 0 var(--red)` | `web/src/workshop.css:253` | `--jw-border-width-stripe` |
| Motion | 150–160ms ease-out; `cubic-bezier(.23, 1, .32, 1)` for the tab-bar press | `DESIGN.md:270`; `web/src/workshop.css:799` | `--jw-duration-fast`, `--jw-ease-out` |

Other surfaces carry their own palettes, none adopted: legacy `:root` navy `#1e3a5f` with a root antd theme of radius 6 and 44px controls (`web/src/styles.css:1-16`; `web/src/main.tsx:41`); login `#0b2447` / `#0b5cab` (`web/src/pages/login.css:2-3`); public booking `#1e3a5f` / `#1565c0` (`web/src/publicBooking.css:2-10`); console slate ink `#0f172a` with radius 12 (`web/src/platform/console.css:5-14`); phone calendar service-type hues amber, teal and purple (`web/src/pages/phoneCalendar.css:4-10`).

Consistency inventory (regex count): 155 distinct hex colors in CSS over 455 uses, plus 33 distinct `rgb()/rgba()` and 37 hex literals in TS/TSX; 52 distinct `font-size` declarations (22 raw px values, about 55% literal px against 43% token or `calc`); 29 radius declarations over 214 uses; 30 distinct shadows over 46 uses (8 are `none`); 25 media conditions; 44 `!important`; 133 touch-target rules (`min-height: 44px` ×63).

## 3. Layout dimensions

Measured keys are under `desktop_1440x900` in `metrics.json` unless a screenshot is named.

| Element | Source value | Measured | Source |
| --- | --- | --- | --- |
| Sidebar | 288px, collapsed 80px, `height: 100dvh`, sticky | 288 wide, `rgb(12, 91, 168)` (`home.sidebar`) | `web/src/Layout.tsx:214`; `web/src/workshop.css:22,35` |
| Sidebar auto-collapse | below 1440px; the pinned choice is kept in `localStorage` | icon rail at 820px (`19-home-tablet.png`) | `web/src/Layout.tsx:66-67,126-136` |
| Sidebar nav item | `min-height: 52px`, padding `12px 14px`, gap 14px, radius 4 on the row, 4px between rows | 255×52, 20px, weight 500 (600 when active) (`home.sidebar_nav_item`) | `web/src/workshop.css:60-66` |
| Header | `min-height: base + 68px`, floored at 91px with the sidebar top; padding `16px 32px`; sticky, `z-index: 50` | 91 high, padding 16px 32px, 1px bottom border (`home.header`) | `web/src/workshop.css:23-25`; `web/src/components/workshopHeader.css:6-10`; `web/src/styles.css:35` |
| Page title | the header `h1`: base + 10px, 700, `letter-spacing: -.02em`, one-line ellipsis; base + 4px on phones and at 768–980px | 30px / 700 / 37.5px line (`home.page_title`) | `web/src/components/workshopHeader.css:14,89,94` |
| Page gutter and max width | 32px; 24px at 768–1100px; `24px 16px` plus tab-bar clearance on phones; `max-width: 1840px` | padding 32px, max-width 1840px (`home.page_content`) | `web/src/workshop.css:88,719-724` |
| Section card | 1px border, radius 4, head `20px 24px`, body 24px, 24px apart | radius 4, 1px `rgb(214, 225, 236)`, `box-shadow: none` (`schedule_week.board_container`) | `web/src/workshop.css:99-103` |
| Button, input, select | antd `controlHeight` 50 / 54 / 58 | 50 high, radius 4, 20px text, border `rgb(199, 213, 228)` (`schedule_week.primary_button`, `customers.input`) | `web/src/workshopTheme.ts:6,40` |
| Pill tabs | tab `min-height: 48px`, padding `8px 20px`, 4px track padding | 98×48, active `rgb(12, 91, 168)` (`customers.tab_active`) | `web/src/workshop.css:125-129` |
| Table | header `#edf4f8` / `#405e80` / 600; cells 16px; fixed layout; column widths × `fontSize / 20`, floor 160px | header 63.6 high; rows 94 median, up to 178 when text wraps; 20px text, 18px secondary (`customers.table_row_heights`) | `web/src/workshop.css:183-186`; `web/src/components/WorkshopTable.tsx:14-26` |
| KPI card | padding `20px 24px`; figure = body + 30px (body + 22px on phones) | 349×195, no shadow; figure 50px / 700 (`home.metric_card_value`) | `web/src/pages/home.css:8,35,39,95` |
| Alert card | 6px top edge colored by tone | 534 wide, `border-top: 6px solid rgb(180, 35, 32)` (`home.alert_card`) | `web/src/pages/home.css:46` |
| Dispatch board | staff column 11 × font, hour 5.5 × font, lane 2.8 × font | 220 staff column, 160 per day, 110 per hour, rows 67.8; job card radius 4, 4px left edge, 18px text / 16px meta, 79.6–103 high (`schedule_week.*`, `schedule_day.*`) | `web/src/pages/DispatchBoard.tsx:233-235` |
| Phone tab bar | `min-height: 80px`, top radius 20px, safe-area padding, label small − 2px | seen in `24-home-mobile.png` | `web/src/workshop.css:765-775,786` |
| Phone calendar | 30-minute slot `64 + (font − 20) × 4`, time axis 52px | slot 64, chip radius 6, 14px text, 44px view tabs and add button (`mobile_390x844.schedule_day.*`) | `web/src/pages/PhoneCalendar.tsx:32-34` |
| Phone modal | full-width sheet, radius 12, height capped by `100dvh` minus safe areas, footer buttons `flex: 1 1 120px`, ≥ 44px | `28-new-reservation-modal-mobile.png` | `web/src/modalPhone.css:26-39,72-80` |
| Public booking | column `max-width: 560px`, header 60px, buttons and inputs `min-height: 52px` | `32-booking-step1-datetime-mobile.png` | `web/src/publicBooking.css:29,53,100` |
| Console | rail 240px, content `max-width: 1360px`, padding `24px 24px 48px`; rail becomes a top bar below 1100px | `17-platform-dashboard-desktop.png` | `web/src/platform/console.css:24,80`; `web/src/platform/PlatformApp.tsx:84` |
| Breakpoints | 768 (CSS and JS), 1440 (sidebar), 1280 (schedule default view), 1200 and 768–980 (header), 768–1100 (gutter); nine container queries | no horizontal page overflow at 1440 / 820 / 390 on home, schedule, customers (`horizontal_overflow.*`) | `web/src/lib.ts:8-18`; `web/src/pages/SchedulePage.tsx:63`; `web/src/components/workshopHeader.css:75,84`; `web/src/pages/home.css:76-85` |
| Body outside the workshop scope | 16px / 1.6 on legacy `--bg` `#eef3f9` | body 16px / 25.6px, `rgb(238, 243, 249)`; `.workshop-app` 20px / 32px (`home.body`, `home.app_shell`) | `web/src/styles.css:5,20` |

## 4. Components worth knowing

- **Button**: antd `Button`, weight 500, no shadow (`web/src/workshopTheme.ts:48`). Row-action buttons use `height: auto; min-height: 44px; white-space: normal`, so long labels wrap instead of overflowing (`web/src/workshop.css:347`). `autoInsertSpace: false` stops antd from spacing two-character CJK labels (`web/src/main.tsx:39`).
- **Icon-only button**: forced to 44×44 in compact layouts; the text label is hidden but the name stays in `aria-label` and `title` (`web/src/workshop.css:173-175,349`; `DESIGN.md:282`).
- **Table**: two-line cells (`.table-primary` over `.table-secondary`, `web/src/workshop.css:266-267`); urgent rows stay white with a 3px red stripe on the first cell (`web/src/workshop.css:252-253`); pills inside tables are flattened to plain text (`web/src/workshop.css:187`); pagination 20 / 50 with the total as `全N件` ("N in total") (`web/src/components/WorkshopTable.tsx:6-8`). Lists degrade in three steps: full columns, compact merged columns with icon actions, then cards (`web/src/pages/TasksPage.tsx:133,148,173-176`).
- **List toolbar**: one row of search (max 560px), switch filter, pill tabs, and the primary action pushed right (`web/src/components/ui.tsx:12-13`; `web/src/workshop.css:273-278`).
- **Pill tabs**: antd `Tabs` restyled as a segmented group; active is solid primary with white 600 text; the ink bar is hidden and animation is off (`web/src/workshop.css:125-130`; `web/src/components/ui.tsx:9`).
- **Status pill**: padding `3px 10px`, radius 3; every non-grey status shares one blue wash, red only for overdue (`web/src/workshop.css:111-114`). antd `Tag` is stripped to borderless text (`web/src/workshop.css:115-116`).
- **Job card (status by shape)**: 仮予約 (provisional) is white with a 2px dashed border; 入庫予定 (scheduled) is pale blue with a blue left edge; 作業中 (in progress) is solid primary with white text; 完了 (done) is white with a green left edge and muted text; 納車済 (delivered) is grey (`web/src/workshop.css:513,529-532`; `DESIGN.md:84-90`). Overlap is a 2px red ring, overdue a 2px amber ring, so the two warnings read differently (`web/src/workshop.css:517-518,533`). The legend reuses the card classes (`web/src/pages/DispatchBoard.tsx:146-148`).
- **Dispatch board**: staff rows against time, with a load meter per person (booked hours against 8h; amber from 75%, red above 100% with the word 超過, "over") and a sticky tray for unassigned jobs (`web/src/pages/DispatchBoard.tsx:21,61-65`; `web/src/workshop.css:457-463,500-505`). Drag starts after 6px with a mouse or a 180ms hold on touch and snaps to 15 minutes (`web/src/pages/SchedulePage.tsx:125`; `web/src/pages/DispatchBoard.tsx:19`).
- **Phone calendar**: a separate component below 768px, not a squeezed board (`web/src/pages/SchedulePage.tsx:42-46`). Drag needs a 500ms long-press and always asks for confirmation (`web/src/pages/PhoneCalendar.tsx:222-226,240`).
- **KPI and alert cards**: title, line icon, large figure, footer line; alert cards have an explicit all-clear state, 対応が必要な項目はありません ("nothing needs attention") (`web/src/pages/HomePage.tsx:33-34,59`; `web/src/pages/home.css:35-46`).
- **Modal**: on desktop a ruled header, scrolling body and ruled footer, close button 44×44, footer buttons `min-width: 104px` (`web/src/workshop.css:226-231`). On phones every modal except confirms becomes a sheet with a pinned footer (`web/src/modalPhone.css:26-39,64-80`); a form row holding a switch becomes label-left, switch-right at 48px (`web/src/modalPhone.css:95-101`); date-picker popups are clamped to `min(498px, 100vw − 32px)` (`web/src/pickerPhone.css:8`).
- **Reservation drawer**: offers only the status transitions valid for the current state; a start that is not yet allowed shows the reason above the disabled button (`web/src/components/ReservationDrawer.tsx:241-246`).
- **Contact buttons**: LINE / 電話 (phone) / SMS / メール (mail); the customer's preferred channel is the primary button and missing data disables a channel (`web/src/components/ContactButtons.tsx:6-31`).
- **Account menu**: native `<details>` with `aria-expanded`, closed on blur (`web/src/components/WorkshopHeader.tsx:96-100`).
- **Focus and skip link**: `outline: 3px solid var(--blue); outline-offset: 3px`, white with a −3px offset on blue surfaces; the skip link メインコンテンツへ ("to main content") is first in the DOM (`web/src/workshop.css:40-41,43-44,57`; `web/src/Layout.tsx:213,228`).
- **Text-size setting**: a radio group 標準 / 大きい / 特大 (standard / large / extra large) applied at once and stored per browser (`web/src/pages/DisplaySettingsTab.tsx:8-20`; `web/src/workshopDisplay.ts:3-6`).
- **Icons**: lucide at `1em`; antd's internal icons are redrawn with lucide shapes through CSS masks (`web/src/antdIcons.css:8-12`).

## 5. Japanese localization facts

- **Locales**: `ja` (default), `en`, `vi`; Vietnamese is a build-time switch, on in development (`web/src/languageConfig.ts:1-16`). The choice is stored in `localStorage`, `<html lang>` follows it, and the antd locale switches with it (`web/src/i18n.tsx:16-23,81-87`). The document ships as `lang="ja"` (`web/index.html:2`).
- **Mechanism**: no key catalogue. Strings are inline `t('日本語', 'English', 'Tiếng Việt?')` with Japanese as the source text (`web/src/i18n.tsx:40-46`): 1,737 call sites and 1,163 distinct Japanese strings by the analysis count. Vietnamese falls back to a JSON file keyed by the English sentence. API errors are Japanese and are translated on the client by exact match (`web/src/api/errors.ts:5-8`). `tCustomer` keeps customer-facing text in Japanese even under the Vietnamese UI (`web/src/i18n.tsx:48-54`).
- **Time zone**: every date goes through a dayjs wrapper pinned to `Asia/Tokyo`; picker values are shop wall-clock time whatever the device zone (`web/src/time.ts:7-27`).
- **Dates and times**: lists `M/D(dd)`, date-times `M/D HH:mm`, 24-hour `HH:mm` (`web/src/lib.ts:80-83`); pickers and titles `YYYY年M月D日(dd)` (`web/src/components/NewReservationModal.tsx:458`); tables and plain date pickers `YYYY/MM/DD` (`web/src/pages/TasksPage.tsx:128,236`); customer-facing `YYYY年M月D日（ddd）` with full-width parentheses (`web/src/pages/PublicBookingPage.tsx:27`). Era years (令和 / 平成 / 昭和) are accepted on input (`shared/src/customerVehicleValidation.ts:36-44`).
- **Calendar conventions**: Sunday and public holidays red, Saturday blue, holiday name in the day header (`web/src/pages/DispatchBoard.tsx:333-338`; `web/src/holidays.ts:103-111`).
- **Numbers and money**: `Intl.NumberFormat(getLanguage())`; yen as `¥` + `toLocaleString('ja-JP')`, rounded (`web/src/lib.ts:85,147`). Counters are suffixes: 件 (items), 台 (vehicles), 枠 (slots).
- **Phone numbers**: NFKC-normalized, every hyphen and long-vowel look-alike stripped, valid at 8–11 digits (`shared/src/customerVehicleValidation.ts:2-9`). Display is as stored, with no re-hyphenation.
- **Names**: hiragana is converted to katakana for フリガナ (reading) fields (`web/src/pages/PublicBookingPage.tsx:46-47`); 様 is appended to customer names in Japanese only (`web/src/pages/DispatchBoard.tsx:113`); avatars use the first character of a kana or kanji family name (`web/src/components/StaffAvatar.tsx:2-9`).
- **Fonts**: self-hosted Fontsource variable Noto Sans then Noto Sans JP, then system Japanese fallbacks, linked before the app script (`web/src/typography.css:3-8`; `web/index.html:15`).
- **CSS for Japanese text**: `text-wrap: balance` on `h1`–`h3` (`web/src/workshop.css:42`); `tabular-nums` on tables (`web/src/workshop.css:181`); `overflow-wrap: anywhere` on every table cell (`web/src/workshop.css:182`); `word-break: keep-all; line-break: strict` only on holiday names (`web/src/styles.css:146,288`). No `font-feature-settings`.
- **Vocabulary**: 保存 (save an edit) against 登録 (create); 戻る / 次へ / 閉じる (back / next / close); 必須 / 任意 (required / optional) badges on public fields (`web/src/components/ReservationDrawer.tsx:325`; `web/src/pages/PublicBookingPage.tsx:272`). Status flow 仮予約 → 入庫予定 → 作業中 → 完了 → 納車済, exit キャンセル (`shared/src/domain.ts:15`).
- **Tone**: staff UI in plain polite form; customer-facing text in full keigo, and it repeats that a web booking is provisional until the shop confirms (`web/src/pages/PublicBookingPage.tsx:143`).

## 6. Strongest decisions

1. **One user-selectable base font drives everything.** A single CSS variable and one theme function set type, control height, header, column widths and schedule geometry (`web/src/workshop.css:17-26`; `web/src/workshopTheme.ts:5-6,37-42`; `web/src/components/WorkshopTable.tsx:16`; `web/src/pages/DispatchBoard.tsx:233-235`).
2. **One hue plus red; status by shape and words.** Stated as principles 2 and 4 and implemented on the job card (`DESIGN.md:16,18`; `web/src/workshop.css:529-533`).
3. **Flat and bordered.** White card, 1px border, radius 4, almost no shadow (`DESIGN.md:17`); measured `box-shadow: none` on cards and sections.
4. **Urgent rows get a 3px stripe, never a filled row** (`DESIGN.md:217`; `web/src/workshop.css:252-253`).
5. **Phone layouts are separate render branches** at one 768px boundary shared by CSS and JS (`web/src/lib.ts:8-18`; `web/src/Layout.tsx:169`; `DESIGN.md:19`).
6. **Phone modal as a sheet with pinned actions and a floored safe-area inset**, applied globally so new forms inherit it (`web/src/modalPhone.css:6-15,26-39`).
7. **44px targets enforced in CSS** (133 rules), with icon-only buttons that keep their accessible name (`DESIGN.md:279-282`; `web/src/workshop.css:347-349`).
8. **Fixed `Asia/Tokyo` wall-clock time** independent of the device (`web/src/time.ts:7-27`).
9. **Same-family Latin and Japanese fonts, self-hosted** (`web/src/typography.css:3-8`).
10. **Skip link, a 3px focus ring and reduced-motion handling** (`web/src/workshop.css:40-44,815-817`).
11. **Forgiving Japanese input**: NFKC digits, hyphen variants, kana conversion, era years (`shared/src/customerVehicleValidation.ts:2-9,36-44`; `web/src/pages/PublicBookingPage.tsx:46-47`).
12. **State handling that protects typed input**: background refresh never flips `loading`, and the new-version prompt will not reload over unsaved changes (`web/src/lib.ts:53-56`; `web/src/components/VersionWatch.tsx:55-56`).
13. **Hover gated behind `@media (hover: hover)`; no decorative motion** (`web/src/workshop.css:808-811`; `web/src/components/ui.tsx:9`).

## 7. Weaknesses and defects

1. **Five unrelated palettes and four antd themes in one product**: workshop `#0c5ba8`, legacy `#1e3a5f`, login `#0b2447`, public booking `#1565c0` links, console slate (`web/src/workshop.css:3`; `web/src/styles.css:2`; `web/src/pages/login.css:2-3`; `web/src/publicBooking.css:2-4`; `web/src/platform/console.css:5-10`). The PWA `theme-color` is still the old navy (`web/index.html:6`).
2. **Collapsing antd's semantic colors makes its alerts useless for status.** `Alert type="warning"` renders blue, so the real warning banner has to be re-colored by hand (`web/src/workshopTheme.ts:17-23`; `web/src/workshop.css:667-668`); code still passes colors to `Tag`, which CSS strips (`web/src/components/ReservationDrawer.tsx:178`; `web/src/workshop.css:115-116`).
3. **Token names lie.** `--navy` is blue; `--green` and `--yellow` resolve to blue; the status class `yellow` renders solid blue (`web/src/workshop.css:3,14-15`; `web/src/components/ui.tsx:99-106`).
4. **Tokens duplicated in TS and CSS**, so a color change needs both files (`DESIGN.md:328`); fallbacks inside `var()` have drifted, for example `var(--navy, #0b2447)` (`web/src/workshop.css:478`).
5. **Two near-identical blues**, `#0c5ba8` and `#0b5cab`, both used as primary (`web/src/workshop.css:3-4`; `DESIGN.md:325`).
6. **The phone calendar breaks the status rule**: chips are colored by service type in amber, teal and purple, against the document's own ban (`DESIGN.md:310`; `web/src/pages/phoneCalendar.css:4-9`; `web/src/pages/PhoneCalendar.tsx:38-46`).
7. **Ambiguous confirmations.** Most `Popconfirm` uses rely on the library's default buttons; the worst case asks キャンセルにしますか？ ("cancel it?") from a button itself labelled キャンセル (`web/src/components/ReservationDrawer.tsx:275-276`).
8. **Three status pills look identical** (入庫予定, 作業中, 完了 share one wash) (`web/src/workshop.css:113`; `DESIGN.md:329`), and four of the five legend dots in the schedule filter resolve to the same blue (`web/src/pages/SchedulePage.tsx:28-34`).
9. **Week start differs by view**: Monday in the desktop week, Sunday in the desktop month and the phone week (`web/src/pages/SchedulePage.tsx:86,89`; `web/src/pages/PhoneCalendar.tsx:169`). Snap is 15 minutes on desktop and 30 on phone (`web/src/pages/DispatchBoard.tsx:19`; `web/src/pages/PhoneCalendar.tsx:32`).
10. **Legacy globals are fought with `!important`** (44 uses): one file forces switches to 44px, a later file undoes it (`web/src/styles.css:224-227`; `web/src/workshop.css:280-283`). Dead legacy classes and the antd default blue survive (`DESIGN.md:326`; `web/src/styles.css:270`).
11. **Truncation of Japanese**: job cards are single-line with ellipsis (`web/src/workshop.css:534-537`); `overflow-wrap: anywhere` on table cells can split words and numbers (`web/src/workshop.css:182`), while `DESIGN.md:128` reserves `keep-all` for labels that never receive it.
12. **Fixed geometry that ignores the font setting**: 36px hour header, 144px fact-label column, 260px tray card, `minWidth: 1400` month grid (`web/src/workshop.css:444,462,615`; `web/src/pages/SchedulePage.tsx:393`).
13. **Negative letter-spacing on Japanese headings** (`web/src/components/workshopHeader.css:14`; `web/src/pages/login.css:46`), an 11px notification count (`web/src/components/workshopHeader.css:44`), and four different focus rings across surfaces (`web/src/workshop.css:41`; `web/src/publicBooking.css:26`; `web/src/platform/console.css:41`; `web/src/pages/phoneCalendar.css:129`).
14. **Decoration on the non-workshop surfaces**: gradient hero and 16px radii on public booking, a 48px-blur shadow on the login card (`web/src/publicBooking.css:44`; `web/src/pages/login.css:29-31`).
15. **No keyboard path for drag and drop** (pointer and touch sensors only, `web/src/pages/SchedulePage.tsx:125`); a bare `<Empty />` with no text on the phone task list (`web/src/pages/TasksPage.tsx:175`); inline Japanese literals with no catalogue cause vocabulary drift (`web/src/i18n.tsx:40-46`).

## 8. What the rendered screens showed

35 PNGs from the locally built app with seed data: desktop 01–18, tablet 19–22, mobile 23–35 (`INDEX.md`). File names are those of the capture set made for this analysis; the images shipped with the skill, if any, are in `assets/screenshots/CarCare/` under the same names.

Confirmed strengths:
- One flat component language: every staff-app control is 50px high with a 4px radius, cards have a 1px border and no shadow, one blue carries actions and the sidebar (`02-home-desktop.png`, `09-customers-desktop.png`, `13-tasks-desktop.png`, `15-settings-desktop.png`).
- Large type keeps a clear hierarchy through weight and color: 20px body, 30px titles, 50px figures (`02-home-desktop.png`, `03-home-fullpage-desktop.png`, `14-reports-desktop.png`).
- The week board is dense but readable: load meters, today underlined, holiday named in red, status as fill plus left edge with a legend (`04-schedule-week-desktop.png`, `21-schedule-week-tablet.png`).
- Phone screens are redesigned, not shrunk: cards (`29-customers-mobile.png`), metric rows (`24-home-mobile.png`), day summaries (`27-schedule-week-mobile.png`), a bottom-sheet date picker with red Sundays and blue Saturdays (`26-schedule-date-picker-mobile.png`).
- Public booking shows a 4-step stepper, availability symbols with a legend, 必須 / 任意 badges, a sticky back/next bar and a review screen with 変更 ("change") per card (`32-booking-step1-datetime-mobile.png` to `35-booking-step4-review-mobile.png`).

Defects visible only when rendered:
- **The schedule does not fit its default width.** At 1440px the week board shows 5 of 7 days with the sixth column cut mid-card and no scroll cue (`04-schedule-week-desktop.png`); the day timeline stops at 15:00 with the lower third of the page empty (`05-schedule-day-desktop.png`); tablet shows 3 day columns (`21-schedule-week-tablet.png`).
- **Job text is truncated or dropped**: plates cut in week cards, a one-hour job without a customer name (`04-schedule-week-desktop.png`, `05-schedule-day-desktop.png`).
- **Japanese breaks in bad places**: the tenant name wraps mid-word in the 288px sidebar, personal names split across lines in the customer table, 様 alone on a line, a stepper label and a holiday name split mid-word (`02-home-desktop.png`, `09-customers-desktop.png`, `06-schedule-month-desktop.png`, `32-booking-step1-datetime-mobile.png`).
- **Uneven rows and clipped columns**: customer rows jump between 94px and 148px or more; the tablet table cuts its fourth column; the settings tab bar clips its last tab at 1440px (`09-customers-desktop.png`, `22-customers-tablet.png`, `15-settings-desktop.png`).
- **Low contrast**: the search placeholder is `rgba(0,0,0,0.25)`, measured 1.83:1; the stock antd empty state is unthemed at 3.35:1 with no next action (`09-customers-desktop.png`, `10-customers-empty-desktop.png`; `contrast_spot_checks_customers_desktop`).
- **Phone chrome crowds the content**: header, date row, view tabs, scope toggle and legend take the top 340px and the dock plus tab bar the bottom 135px, leaving about 370 of 844px for the time grid (`25-schedule-day-mobile.png`); the phone reservation modal truncates placeholders and a selected value (`28-new-reservation-modal-mobile.png`).
- **Inconsistent alignment between similar screens**: first-column inset 8px on tasks against 16px on customers; row actions shift when one link is absent (`13-tasks-desktop.png`, `09-customers-desktop.png`).
- **Three visual systems**: the console uses 14px text, a navy primary and rounder borderless cards (`17-platform-dashboard-desktop.png`, `18-platform-tenants-desktop.png`); public booking is a third variant with 12–16px radii (`31-booking-top-mobile.png`).

## 9. What was not verified

- The static analysis built and ran nothing; its counts are regex counts. antd's own `ja_JP` strings are not in the repo, so statements about default confirm-button labels rest on library knowledge.
- Not captured: the 3-day schedule view, `/alerts`, `/loaners`, `/qr`, `/invite`, the other console pages (payments, plans, operations, admins, audit log) and the English UI (`INDEX.md`).
- Only the default 20px text size was rendered. Behavior at 22px and 24px, including the clipping predicted in section 7 item 12, comes from source.
- The capture ran before the seeded working day started and on the seeded closed day for web booking, so no job was in the overdue state and the amber ring and urgent stripe were not seen rendered (`INDEX.md`).
- The booking form was filled but not submitted; the completion page and the customer cancel flow were not rendered.
- Measurements cover home, schedule (week, day) and customers on desktop and the phone day schedule; overflow was checked on home, schedule and customers at the three viewports only (`metrics.json`).
- Contrast was spot-checked on three elements of the customers page; no full contrast audit was run.
- Everything was captured in headless Chromium at device scale factor 1. No other browser, no real phone, and no machine falling back to Yu Gothic or Meiryo was tested.
- No screenshot covers drag and drop, keyboard navigation, the skip link, reduced motion or the 60-second polling; those are read from source.
