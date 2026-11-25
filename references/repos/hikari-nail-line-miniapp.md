# Hikari Nail (`hikari-nail-line-miniapp`) — evidence digest

Read this when a rule in the standard cites HK (the `beauty` profile, the `data-jw-platform="line"` layer, the booking and slot patterns) and you need to see what the repository really does before reusing or rejecting a pattern from it.

- Short name **HK**. Paths below are relative to the repository root; elsewhere in the skill the same reference is written `HK:path:line`.
- Evidence: a static read of the source, plus a local production build captured with Playwright at 1440 / 820 / 390 (and 360 for two booking shots). **measured** = computed style or bounding box read from the running app (`metrics.json`, key given), not from source.
- Counts are regex counts over the 42 CSS files under `src/` (26,386 lines, comments stripped), accurate to ±1–2. "Authored" is what a rule declares; "effective" is what wins after the global sheets cascade.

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

- Next.js 16.2.12 App Router built with `next build --webpack`, React 19.2.4 (`package.json:7,29,34-35`); `@line/liff` loaded lazily with `await import` (`package.json:23`, `src/lib/line-liff-login.ts:197`, `src/lib/line-add-friend.ts:10`); icons from `lucide-react` (`package.json:28`). Declared intent: "Japanese-first nail salon app" (`AGENTS.md:9`).
- Tailwind 4 is installed and imported (`package.json:43`, `src/app/globals.css:1`) but contributes only its reset: there is no `@theme` or `@apply`, and no utility class in any `className`. Every visual rule is hand-written CSS.
- Three surfaces in one build: the customer mini app at `/` (one route, four tabs held in React state and mirrored to `?tab=`, `src/components/salon/salon-provider.tsx:187-192`); a staff portal at `/staff`; an admin back office at `/admin` with 17 sections on one page (`src/components/admin/admin-dashboard.tsx:102`). Customer and back-office surfaces are served on separate hosts, enforced in `src/proxy.ts:84-90`.
- Styling is four global sheets plus modules. Cascade order is `globals.css` → `readability.css` → `salon-ui.css` (`src/app/layout.tsx:3-5`): `src/app/globals.css` is 9,846 lines (tokens at `src/app/globals.css:3-28`); `src/app/readability.css` (1,029 lines) is an override layer that re-declares the font family and raises sizes (`src/app/readability.css:4-22,25-28`); `src/app/salon-ui.css` (457 lines) is a second override layer for the customer app with its own tokens (`src/app/salon-ui.css:1,3-13`); `src/components/staff/staff-portal-responsive.css` (241 lines) is a fourth patch file (`src/components/staff/staff-portal-dashboard.tsx:33`). 38 CSS modules add 14,813 lines, and TSX inline styles hold 234 hex literals.
- There is no shared UI kit. The customer primitives are `SectionTitle` and `StatusPill` (`src/components/salon/ui.tsx:3-5,30-32`); the only shared dialog shell is `PosDialog` (`src/components/admin/pos/pos-dialog.tsx:21-31`). Buttons, inputs, tabs and modals are re-implemented per screen as class names.

## 2. Tokens actually in use

| Role | Value | Source | In the standard |
| --- | --- | --- | --- |
| Customer canvas (`--paper`) | `#f8f5f1` | `src/app/globals.css:4` | `--jw-color-canvas` (beauty) |
| Deep paper (`--paper-deep`) | `#eee9e2`, defined, 0 uses | `src/app/globals.css:5` | `--jw-color-surface-muted`, `--jw-color-border-subtle` (beauty) |
| Text (`--ink`) | `#292524` | `src/app/globals.css:6` | `--jw-color-text` (beauty) |
| Muted text (`--muted`) | `#7f7771`, 58 uses; 4.2:1 on the customer paper (computed for this digest) | `src/app/globals.css:7` | changed: `--jw-color-text-muted` (`#756e69`) |
| Hairline (`--line`) | `#e8e1db` | `src/app/globals.css:8` | `--jw-color-border` (beauty) |
| Brand rose (`--brand`) | `#b66b61`; 3.7:1 on the canvas (computed), so not usable for body text | `src/app/globals.css:9` | `--jw-color-brand` (beauty) |
| Brand dark (`--brand-dark`) | `#8f4d46`; 5.8:1 on the canvas (computed) | `src/app/globals.css:10` | `--jw-color-action`, `--jw-color-accent`, `--jw-color-focus` (beauty) |
| Brand soft (`--brand-soft`) | `#f2dfd8` | `src/app/globals.css:11` | `--jw-color-accent-soft` (beauty) |
| Success (`--green`) | `#526f5e`; pill `#3e6850` on `#e3eee6` | `src/app/globals.css:15,101` | `--jw-color-success`, `--jw-color-success-strong`, `--jw-color-success-soft` (beauty) |
| Membership gold (`--gold`) | `#9b7a4e`; pill `#816437` on `#f0e6d4` | `src/app/globals.css:17,102` | `--jw-color-warning-border`, `--jw-color-warning-soft` (beauty) |
| Neutral pill | `#79716d` on `#eae7e4` | `src/app/globals.css:103` | `--jw-color-neutral`, `--jw-color-neutral-soft` (beauty) |
| Primary button fill | `#332f2d` authored, `--salon-ink` `#27211e` effective | `src/app/globals.css:423`, `src/app/salon-ui.css:264-266` | not adopted: the beauty profile sets `--jw-color-action` to `#8f4d46` |
| Danger | customer button `#a7534c`; POS `--pos-danger` `#bd3a2c` | `src/app/globals.css:614`, `src/components/admin/pos/pos-workspace.module.css:34` | — |
| Input border | customer `#ddd1ca` (1.5:1 on white, computed); admin `#ddd5cf` | `src/components/salon/booking-view.module.css:27`, `src/app/globals.css:1578` | changed: `--jw-color-border-control` (`#978c84` in the beauty profile) |
| Disabled / inactive text | `#9c948e` (tab label), `#bdb5af` (disabled slot) | `src/app/globals.css:62,371` | `--jw-color-text-disabled` (`#9c948e`, beauty) |
| LINE green | `#06c755`, one use in the repo: the LINE login button | `src/components/salon/customer-auth.module.css:94` | `--jw-color-line` |
| Card and hero shadow | `0 6px 22px rgba(58, 42, 33, .07)`; `0 18px 50px rgba(52, 35, 28, .14)` | `src/app/globals.css:21-22` | `--jw-shadow-md`, `--jw-shadow-lg` (beauty); `--jw-shadow-sm` keeps the tint with less blur |
| Second customer token set (`--salon-*`) | paper `#fbf8f4`, ink `#27211e`, muted `#7e746e`, line `#e5ddd6`: near-duplicates of the `:root` set | `src/app/salon-ui.css:3-13` | not adopted |
| POS token set (`--pos-*`) | accent `#8f5d54`, canvas `#f3efea`, line `#e5dbd3`, radius 16 / 11 / 8px, 130 / 240ms | `src/components/admin/pos/pos-workspace.module.css:15-23,36-43` | not adopted (kept as evidence, see 6.11) |
| Runtime brand theming | `--brand*` rewritten per branch on `<html style>`; dark = each RGB channel × 0.72, soft = 18% color + 82% white; six presets | `src/app/layout.tsx:64`, `src/lib/branding.ts:28-35,55-62` | not adopted |
| Font stack, effective | `--font-vi`: Be Vietnam Pro, Segoe UI, system UI, Roboto, Helvetica Neue, Arial. No Japanese family | `src/app/readability.css:4-17` | not adopted: `--jw-font-sans` |
| Font stack, overridden | `--font-jp` names Hiragino Sans, Yu Gothic, Noto Sans JP; set on `body`, then replaced | `src/app/globals.css:23,32` | — |
| Display face | Noto Serif JP (400 / 500 / 600) on customer headings | `src/app/layout.tsx:20-24`, `src/app/salon-ui.css:43` | not adopted |
| Font sizes | 81 distinct in 2,026 declarations; most used 13px ×332, 12px ×320, 11px ×267, 10px ×219, 9px ×140 | regex count | not adopted: the scale starts at `--jw-font-size-caption` (12px) |
| Section title | 19px, tracking `.04em` | `src/app/globals.css:92` | `--jw-font-size-title` (LINE layer, 1.25rem); `--jw-letter-spacing-wide` |
| Radius | 91 distinct in 1,153 declarations; 10px ×162, 12px ×114, 9px ×113, 999px ×92, 8px ×79; "leaf" corners `1rem .35rem 1rem .35rem` | regex count; `src/app/salon-ui.css:221-222` | normalized: `--jw-radius-md` 10px, `--jw-radius-lg` 12px, `--jw-radius-xl` 16px (beauty) |
| Bottom tab bar | `min-height: 72px`, `z-index: 40` | `src/app/globals.css:61` | `--jw-size-bottom-nav` (64px), `--jw-z-bottom-nav` |
| Mini app width | `max-width: 475px` | `src/app/globals.css:54` | `--jw-size-miniapp-max` (480px) |
| Page stack | gap 24px, padding `19px 18px 38px` | `src/app/globals.css:67` | `--jw-size-section-gap` (24px), `--jw-size-page-gutter` (16px, LINE layer) |
| Main CTA height | 44px authored on the home CTA, 48px effective on the booking CTA | `src/app/globals.css:136`, `src/app/salon-ui.css:264-266` | `--jw-size-control` (48px, LINE layer) |
| Page-enter motion | `.3s ease` | `src/app/globals.css:68` | `--jw-duration-slow` (300ms) |

## 3. Layout dimensions

| Element | Source value | Measured | Source |
| --- | --- | --- | --- |
| Mini app frame | flex column of header / single scroller / tab bar; `100dvh` and no frame at ≤ 820px | body 390×844, background `rgb(251, 248, 244)` (`miniapp_390.body`) | `src/app/globals.css:54,59,984`; `src/app/salon-ui.css:311` |
| Mini app header | `min-height: 4.35rem`, translucent with `backdrop-filter: blur(22px)` | 69.6px (`summary.miniapp_booking_390.appHeaderHeightPx`) | `src/app/salon-ui.css:80-86` |
| Bottom tab bar | 4 columns, `min-height: 4.75rem`, bottom padding `max(.55rem, env(safe-area-inset-bottom))` | 76px; item 92×60, label 10px (`miniapp_390.bottomNav`, `.bottomNavItem`) | `src/app/globals.css:61`; `src/app/salon-ui.css:96-102` |
| Sticky CTA bar | `position: sticky; bottom: 0; z-index: 35`, grid `minmax(0, 1fr) 53%`, `min-height: 5.15rem` | 82.4px; button 190×48, radius 12.8px, 13px / 700 (`summary.miniapp_booking_390.primaryButton`) | `src/app/globals.css:418`; `src/app/salon-ui.css:262-266` |
| Fixed chrome on a booking step | — | header + CTA + tab bar = 228px of 844 (`summary.miniapp_booking_390.fixedChromeTotalPx_ofViewport844`); the view header (70.4px) and stepper (71.2px) scroll with the page | — |
| Page gutter | `1.15rem 1.25rem 3rem`; inline `1rem` at ≤ 430px | 16px (`summary.miniapp_booking_390.pageSidePaddingPx`) | `src/app/salon-ui.css:95,316-317` |
| Time-slot grid | `repeat(3, 1fr)`, gap 8px; `min-height` 52px, then 56px, then 52px across three layers | cell 113.5×52, gap 8.8px, radius 12px; 103.5×52 at 360 wide (`summary.miniapp_booking_390.timeSlotCell`, `.timeSlotCell_360`) | `src/app/globals.css:367`; `src/app/readability.css:38-42`; `src/app/salon-ui.css:243` |
| Slot rows above the CTA | — | 2 rows at 390×844, 0 rows at 360×740 before scrolling (same keys) | — |
| Date chip | `min-height: 5.4rem`, leaf radius | 67.2×86.4 (`summary.miniapp_booking_390.dateCell`) | `src/app/salon-ui.css:238` |
| Phone input | `min-height: 3.25rem`, `font: 1rem` | 358×52, but **14px** text: the override layer wins (`miniapp_390.phoneInput`) | `src/components/salon/booking-view.module.css:23-32`; `src/app/readability.css:68-70` |
| Smallest tap target | header avatar `2.45rem` | 39×39 (`summary.miniapp_booking_390.smallestTapTarget`) | `src/app/salon-ui.css:87-93` |
| Smallest text | date-chip month 7px; slot capacity 8px | 7px and 8px (`miniapp_390.smallestText`, `summary.miniapp_booking_390.timeSlotCell.capacityLabelFontSize`) | `src/app/globals.css:357`; `src/app/readability.css:51-60` |
| Mini app on desktop | two-column canvas `minmax(350px, 1fr) minmax(390px, 475px)`; phone frame `max-width: 29rem` with a `.42rem` dark border and `2.55rem` radius | `17-miniapp-home-desktop.png` | `src/app/globals.css:38`; `src/app/salon-ui.css:71-79` |
| Admin navigation ≥ 761px | sidebar `display: none`; top bar `height: 66px` | sidebar width 0, header 66px (`summary.admin_1440`) | `src/app/globals.css:708,718-720` |
| Admin top-nav item | `min-height: 34px` | 34px, radius 999px, 12px (`summary.admin_1440.topNavItem`) | `src/app/globals.css:731-734` |
| Admin content | `max-width: 1460px; padding: 28px`, then uncapped with 24px side gutters | `18px 24px 14px` on the dashboard, `28px 24px` on customers (`summary.admin_1440`) | `src/app/globals.css:893`; `src/app/readability.css:894-901` |
| Admin page title | — | 22px; weight 500 on the dashboard, 700 on customers (`summary.admin_1440.pageTitle_*`) | — |
| Admin KPI grid | `repeat(4, 1fr)`, gap 13px | card radius 14px, padding `13px 15px`; value 26px / 750 (`summary.admin_1440.statCard`, `admin_1440.statValue`) | `src/app/globals.css:902` |
| Admin tables | appointments: `min-width: 1050px`, header 44px | customers: header 37px / 12px, cells 13px, rows 39–58px; attendance: header 11px, rows 60px (`summary.admin_1440.table_*`) | `src/app/globals.css:8903-8910` |
| Admin buttons | primary `min-height: 41px` | 38px primary beside a 44px secondary (`summary.admin_1440.primaryButton`, `.secondaryButton`) | `src/app/globals.css:1589` |
| Admin dialog | `width: min(100%, 620px)`, radius 18px, `max-height: calc(100svh - 40px)` | 740 wide, radius 18px, inputs 48px / 16px (`summary.admin_1440.dialog`, `admin_1440.dialogInput`) | `src/app/globals.css:1805-1806` |
| Admin ≤ 760px | top nav hidden, fixed bottom nav, sidebar becomes a 268px drawer | header 66px, bottom nav 69px, content padding `20px 14px`; closed drawer sits at left −273px with a `20px 0 50px` shadow (`admin_390`) | `src/app/globals.css:641,797-799,991-994` |
| Staff shell ≥ 981px | grid `230px minmax(0, 1fr)`, gap 24px; sticky header `height: 68px` | sidebar 230px, header 68px, nav item 43px (`summary.staff_1440`, `staff_1440.sidebarNavItem`) | `src/app/globals.css:2322,9526-9537` |
| Breakpoints | 58 distinct media queries in 194 blocks; structural ones are 820 (customer frame), 760 / 761 (admin nav), 980 / 981 (staff nav) | — | `src/app/globals.css:718,797,980,9526` |
| Horizontal overflow | — | none on any of 41 captures (`summary.horizontalOverflowByViewport`) | — |

## 4. Components worth knowing

- **Booking stepper.** Three steps: メニュー (menu) / 日時 (date and time) / 確認 (confirm) (`src/components/salon/booking-view.tsx:135`). The CSS grid still has four columns (`src/app/globals.css:252`).
- **Sticky CTA.** Left cell shows the chosen menu and running price, right cell one button (`src/components/salon/booking-view.tsx:543-546`). The label names the next required action (`src/components/salon/booking-view.tsx:554-562`) and the button is disabled until the step is valid (`src/components/salon/booking-view.tsx:266-269`).
- **Time-slot button.** Three per row (`src/app/globals.css:367`). An unavailable slot stays in the grid, disabled, with a reason label: 定休日 (regular holiday), 営業時間外 (outside hours), スタッフ休 (staff off), 受付終了 (closed), 1時間前まで (up to one hour before), 満席 (full) (`src/components/salon/booking-view.tsx:83-93`; `src/app/globals.css:371`). While loading, every slot is disabled and labelled 確認中 (checking) so the grid keeps its shape (`src/components/salon/booking-view.tsx:451-452`). `aria-label` reads time and capacity (`src/components/salon/booking-view.tsx:442-444`).
- **Date strip.** One horizontally scrolling row of chips for the next 60 bookable days (`src/lib/scheduling.ts:12`).
- **Phone field.** `inputMode="tel"`, `autoComplete="tel"`, a 必須 (required) chip, a Japanese-format example placeholder and an inline error (`src/components/salon/booking-view.tsx:493,500-501,507,515`). The optional note carries 任意 (optional) (`src/components/salon/booking-view.tsx:518`).
- **Completion view.** Replaces the flow with status heading, a ticket of the booking and three follow-up actions (`src/components/salon/booking-view.tsx:299-321`).
- **Cancel dialog.** Restates the booking; the two buttons are キャンセルを確定 (confirm cancellation) and 予約をそのままにする (keep the booking) (`src/components/salon/mypage-view.tsx:375-380,395-396`). `role="dialog" aria-modal="true"`, but no focus trap and no Escape handler.
- **Auth dialog.** Native `<dialog>` with `aria-labelledby`; Escape is blocked only while busy (`src/components/salon/customer-auth.tsx:178-182`).
- **Customer tab bar.** ホーム (home) / 予約 (booking) / 会員証 (membership card) / マイページ (my page), each a `<button>` with `aria-current="page"` (`src/components/salon/app-shell.tsx:28-31,81-92`); scroll resets on tab change (`src/components/salon/app-shell.tsx:34-36`).
- **Admin phone navigation.** A bottom tab bar of four role-specific tasks plus その他 (more), which opens the drawer (`src/components/admin/admin-dashboard.tsx:1883-1892`; `src/app/globals.css:808`).
- **Table to cards.** Under 760px the appointment table hides `thead` and each row becomes a card (`src/app/globals.css:9067-9076`; `src/app/readability.css:919-921`).
- **Pagination.** One shared component, page size 50 (`src/components/admin/admin-pagination.tsx:7,55-58`).
- **Week calendar.** 56px per hour (`src/components/admin/admin-calendar.tsx:52`); events carry a status border color and a text label (`src/components/admin/admin-calendar.tsx:128-137`).
- **POS dialog.** Shared shell that closes on Escape (`src/components/admin/pos/pos-dialog.tsx:21-31`), `z-index: 120` (`src/components/admin/pos/pos-dialog.module.css:17`); no focus trap.
- **Route skeleton.** Admin only, `aria-busy="true"`, shimmer gradient (`src/app/admin/loading.tsx:1-6`; `src/app/globals.css:619-620,631-632`). The customer app has no skeleton and no toast.
- **Global focus and motion rules.** `outline: 2px solid var(--rose); outline-offset: 2px` on button, link, input and textarea, not on select (`src/app/globals.css:1058`); a global `prefers-reduced-motion` rule (`src/app/globals.css:1054-1056`).
- **Duplication.** Five primary-button recipes (38 to 52px), six segmented-control variants, five dialog implementations, seven spinner keyframes. Destructive confirmations call `window.confirm` about 24 times and `alert` 13 times (`src/components/salon/mypage-view.tsx:320`; `src/components/admin/admin-dashboard.tsx:812`).

## 5. Japanese localization facts

- **Mechanism.** `tr(locale, japanese, vietnamese)` with both strings inline at the call site, no keys and no catalogue (`src/lib/i18n.ts:7-9`); 2,186 distinct Japanese strings live in TSX. Admin Chinese and Korean are looked up with the Japanese sentence as the key (`src/lib/admin-i18n.ts:14-20`), so editing a Japanese label silently drops its translations.
- **Locales and defaults.** Customer app: `ja`, `vi`, default `ja` (`src/components/salon/salon-provider.tsx:147`). Admin and staff: `ja`, `vi`, `zh`, `ko`, default **`vi`** (`src/lib/use-admin-locale.ts:10,14`).
- **Document language.** `<html lang="vi">` is server-rendered (`src/app/layout.tsx:64`) and corrected only after hydration (`src/components/salon/salon-provider.tsx:162-164`). Page titles and the web manifest are Vietnamese (`src/app/layout.tsx:32`; `src/app/admin/page.tsx:17`; `src/app/manifest.webmanifest/route.ts:20`).
- **Login.** The unified back-office login has no Japanese at all and is styled inline (`src/app/sso-login/login-form.tsx:203,206-208,306`).
- **Fonts.** The override layer sets a Latin and Vietnamese stack on every element, with `!important` in the admin (`src/app/readability.css:4-22`); the stated reason is Vietnamese diacritics (`src/app/globals.css:24`). Measured: the computed `font-family` names no Japanese family and Japanese glyphs were drawn by a system font, not a webfont (`summary.miniapp_booking_390.bodyFontFamily`, `miniapp_390.renderedFonts`).
- **Time zone.** Every formatter pins `timeZone: "Asia/Tokyo"` (`src/lib/i18n.ts:15-38`), ISO strings are built with `+09:00` (`src/lib/format.ts:59-61`), the rule is written down (`AGENTS.md:40`) and the booking screen says 日本時間（JST）で表示しています (shown in Japan time) (`src/components/salon/booking-view.tsx:403`).
- **Date and time shape.** Customer side: `M月D日(曜)` plus 24-hour `HH:MM`, from `Intl.DateTimeFormat` (`src/lib/i18n.ts:15-38`). Admin week range is hand-built day-first, `DD/MM – DD/MM/YYYY`, in every locale (`src/components/admin/admin-calendar.tsx:85-89`).
- **Money.** `Intl.NumberFormat("ja-JP", { style: "currency" })` with no decimals (`src/lib/format.ts:19-25`); "from" prices take a trailing `〜`. No price in the UI carries 税込 (tax included); only the legal page states it (`src/app/legal/commercial-transactions/page.tsx:22`).
- **Tone.** Polite です / ます with honorific prefixes; customers are `さま`, staff `さん`. Errors say what happened and what to do next (`src/components/salon/salon-app.tsx:17`).
- **Status vocabulary.** The same eight appointment statuses have three label sets: `completed` is 会計済み, 施術完了 or 完了 (`src/components/admin/admin-calendar.tsx:128-137`; `src/components/admin/admin-dashboard.tsx:163-172,455-464`).
- **Wrong-domain vocabulary.** The POS uses restaurant terms for nail stations and bills: 持ち帰り (take-away) for a walk-in, N席空き (seats free), テーブルへ案内 (seat at a table), 仮伝票 (provisional slip) (`src/components/admin/pos/admin-pos-workspace.tsx:212,986,1158`; `src/components/admin/pos/pos-order-panel.tsx:105`). The walk-in is also 当日客 and ゲスト elsewhere (`src/components/admin/admin-sales-panel.tsx:1366`; `src/components/admin/admin-pos-manager.tsx:325`).
- **Untranslated or misplaced strings.** The quarter tab is `t("Quý", "Quý")` (`src/components/admin/admin-dashboard.tsx:1355`); the greeting おはようございます (good morning) shows at any hour (`src/components/admin/admin-dashboard.tsx:2088`); a LIFF endpoint diagnostic is shown to customers (`src/lib/line-liff-login.ts:101`); a Vietnam-market login provider button sits in the Japanese sheet (`src/components/salon/customer-auth.tsx:205-206`).
- **CSS for Japanese text.** `overflow-wrap: anywhere` ×66 and `white-space: nowrap` ×266 (147 with ellipsis); menu names use `word-break: break-all; line-break: anywhere` (`src/app/salon-ui.css:450`); `line-break: strict`, `word-break: keep-all` and `font-feature-settings` appear 0 times. `text-wrap: balance` on customer headings (`src/app/salon-ui.css:37-39`). Negative tracking on serif headings and wide-tracked eyebrows (`src/app/salon-ui.css:45,67,131`).

## 6. Strongest decisions

1. **Browse first, log in at confirm, keep the draft.** The startup card says menus and slots are visible without login (`src/components/salon/salon-app.tsx:24`); the confirm step shows a "log in last" panel (`src/components/salon/booking-view.tsx:470`); the draft and step are kept in `sessionStorage` and the tab is remembered across the LINE redirect (`src/components/salon/booking-view.tsx:39-43,173-174`; `src/lib/line-liff-login.ts:117-120`).
2. **A fixed slot grid where unavailable slots stay visible with a reason** (`src/components/salon/booking-view.tsx:83-93`; `src/lib/salon-data.ts:270-272`). The customer sees that a time is full instead of wondering whether the salon is open.
3. **The sticky CTA names the next required action**: メニューを選択 → 日時を選択 → 次へ進む → 予約リクエストを送信 (choose a menu → choose a date and time → continue → send booking request) (`src/components/salon/booking-view.tsx:554-562`).
4. **Honest request-and-estimate wording.** Completion says 予約リクエスト送信済み (request sent) and サロンの確認をお待ちください (please wait for the salon's confirmation); the total is お支払い予定額（目安） (estimated amount) with one sentence on why it may change (`src/components/salon/booking-view.tsx:303-305,529-532`).
5. **Every time is explicit Japan time, 24-hour, with the weekday** (`src/lib/i18n.ts:15-38`; `src/components/salon/booking-view.tsx:403`).
6. **Stale-slot recovery.** When the chosen time disappears the draft is corrected, the user returns to the time step and is told why (`src/components/salon/booking-view.tsx:236-247`); submit carries an idempotency key (`src/components/salon/salon-provider.tsx:344-351`).
7. **Consent is re-requested when its subject changes**: editing the phone un-ticks the policy checkbox (`src/components/salon/booking-view.tsx:503-506`).
8. **A cancel dialog whose two buttons cannot be confused** (`src/components/salon/mypage-view.tsx:380,395-396`).
9. **LINE green only on the LINE-owned button** (`src/components/salon/customer-auth.module.css:94`), and the app works outside LINE: `liff.isInClient()` only changes how the add-friend page opens (`src/lib/line-add-friend.ts:8-20`).
10. **Status is never color alone.** Table rows pair a left border color with a text label (`src/app/globals.css:8932-8937`; `src/components/admin/admin-calendar.tsx:128-137`).
11. **The POS token set.** The only place where color, radius, shadow and timing come from variables (`src/components/admin/pos/pos-workspace.module.css:15-43`). POS modules hold 1–31 distinct hex colors each, against 80–189 in the largest untokenized modules.
12. **Mobile back office as a bottom tab bar of role-specific tasks**, with the appointment table turned into cards (`src/components/admin/admin-dashboard.tsx:1883-1892`; `src/app/readability.css:919-921`).

## 7. Weaknesses and defects

1. **Japanese is not the first locale.** No Japanese font in the effective stack (`src/app/readability.css:4-22`), `<html lang="vi">` at SSR (`src/app/layout.tsx:64`), admin default `vi` (`src/lib/use-admin-locale.ts:10,14`), Vietnamese-only login and titles (`src/app/sso-login/login-form.tsx:203,306`; `src/app/staff/page.tsx:14`).
2. **Text is too small for kanji.** 42% of font-size declarations are under 12px and 16% under 10px (890 and 338 of 2,116, px and rem normalized). The second override layer shrinks text below the first layer's floor: description `.61rem`, duration `.58rem`, step label `.58rem`, brand sub-line `.46rem` (`src/app/salon-ui.css:65,209,231,233`). Authored 7px survives because the override selector is weaker (`src/app/globals.css:357` against `src/app/readability.css:112-114`). Measured smallest text is 7px.
3. **Styles are patched, not designed.** A 9,846-line global sheet plus three override files (`src/app/layout.tsx:3-5`); 724 of 3,080 selectors in `globals.css` are declared in more than one block; 532 `!important` (400 in `globals.css`). The slot height is set to 52px, then 56px, then 52px again by specificity (`src/app/readability.css:38-42`; `src/app/salon-ui.css:243`). A 32-line block is pasted three times (from `src/app/globals.css:9144`); the calendar event needs `!important` on nearly every property (`src/app/globals.css:9484-9486`).
4. **Value drift.** 1,948 distinct hex colors in 4,679 uses against 971 `var()` references; 91 radii; 259 shadows; 81 font sizes; 58 media queries; 28 z-index values; 20 font weights, six of which the loaded font cannot render (`src/app/layout.tsx:12`). The hairline color is spelled about 180 ways.
5. **Accessibility gaps.** Targets under 44px: avatar 39px, bell 35px, top-nav item 34px (all measured), pagination 36px, modal close 31–32px (`src/app/globals.css:488,609,879,8696-8698`). `aria-modal` is set 23 times with no focus trap or `inert` anywhere. `outline: none` or `0` in 64 declarations. `select` is missing from the global focus rule (`src/app/globals.css:1058`). `window.confirm` for destructive actions (`src/components/admin/admin-dashboard.tsx:812`).
6. **Over-decoration.** 101 gradients (82 linear, 18 radial, 1 conic), 17 `backdrop-filter` declarations, 92 pill radii. The customer layer stacks a radial-gradient canvas, a giant watermark character, a glass header and glass tab bar, leaf radii and a serif display face (`src/app/salon-ui.css:14-16,53-61,80-86,96-102,221-222`). One CSS section is titled "ENHANCED LUXURY CALENDAR SCHEDULE SYSTEM" (`src/app/globals.css:9299`).
7. **The desktop view of the mini app is a fake phone** with a dark bezel beside a marketing column, not a responsive layout (`src/app/salon-ui.css:71-79`; `src/app/globals.css:38`).
8. **Layout defects.** Four grid columns for three steps (`src/app/globals.css:252`). The top safe-area inset is cancelled by a later shorthand (`src/app/globals.css:985` against `src/app/salon-ui.css:80-82`). The completion ticket label column is 55px (`src/app/globals.css:434`). 60 date chips in one strip with no month jump (`src/lib/scheduling.ts:12`). The note textarea is `.72rem` (`src/app/salon-ui.css:259`) and the phone input renders at 14px, so iOS zooms on focus.
9. **Inconsistent content.** Day-first week range in Japanese (`src/components/admin/admin-calendar.tsx:85-89`), three status label sets, restaurant vocabulary and no 税込 marker (section 5).
10. **Brand theming is partial.** Runtime `--brand*` reaches 76 `var()` uses while the default rose family is hard-coded hundreds of times (`#8f5d54` ×91). POS dialog fallbacks still carry an older navy theme (`src/components/admin/pos/pos-dialog.module.css:21,49`) and the customer table header is cool blue `#f7fbff` (`src/components/admin/admin-customers-panel.module.css:178`).
11. **Tokens defined and ignored, or used and undefined.** `--white`, `--paper-deep` and `--purple-soft` have 0 uses; `--rose-deep` is used but never defined (`src/app/globals.css:400`).
12. **Missing pieces.** No `error.tsx`, `not-found.tsx` or `global-error.tsx` under `src/app`; no shared toast, switch, date picker or component library. The repo's own flow audit lists cancel and reschedule buttons shown for bookings the API rejects (`docs/ui-flow-audit-2026-07-31.md:69`).

## 8. What the rendered screens showed

41 screenshots. File names are those of the capture set made for this analysis; the images shipped with the skill, if any, are in `assets/screenshots/hikari-nail-line-miniapp/` under the same names.

Strong, as rendered:

- The booking flow reads clearly: the stepper fills and ticks, and the sticky bar always shows the chosen menu, the price and a button named after the next action (`04-miniapp-booking-menu-mobile.png`, `05-miniapp-booking-datetime-empty-mobile.png`, `06-miniapp-booking-datetime-mobile.png`, `08-miniapp-booking-confirm-mobile.png`).
- Selections stay visible: step 2 keeps the menu in a context card with a 変更 (change) button, and the completion screen repeats the booking as a ticket and says the salon still has to approve (`06-miniapp-booking-datetime-mobile.png`, `10-miniapp-booking-complete-mobile.png`).
- Touch targets in the flow are generous: CTA 48px, slot cells 113×52 in three columns, date cells 67×86, back button and chips 44px, tab bar 76px; slots are still 103×52 at 360 wide (`06-miniapp-booking-datetime-mobile.png`, `07-miniapp-booking-datetime-small.png`).
- One restrained palette on all three surfaces: cream background, near-black brown primary actions, terracotta for selection, soft green or amber only on status chips (`12-miniapp-mypage-full-mobile.png`, `18-staff-overview-desktop.png`, `26-admin-dashboard-desktop.png`).
- Designed empty, guest and error states (`05-miniapp-booking-datetime-empty-mobile.png`, `14-miniapp-guest-mypage-mobile.png`, `16-miniapp-error-state-mobile.png`).
- Responsive behavior is deliberate: admin top nav becomes a bottom tab bar and the customer table becomes cards (`33-admin-customers-desktop.png` → `34-admin-customers-mobile.png`); the staff sidebar becomes bottom tabs (`18-staff-overview-desktop.png` → `19-staff-overview-tablet.png`). No screen overflowed the document horizontally.
- The week calendar colors events by status with a legend that carries counts (`30-admin-appointments-calendar-desktop.png`); the POS is a clear two-pane layout with one large pay button (`35-admin-pos-desktop.png`).

Defects, as rendered:

- Text at 7px (popular badge, month under each date) and 8px (slot capacity); tab labels and category chips at about 10px (`04-miniapp-booking-menu-mobile.png`, `06-miniapp-booking-datetime-mobile.png`, `01-miniapp-home-mobile.png`).
- Fixed chrome squeezes the slot grid: two slot rows fit at 390×844 and the third fades under the CTA; at 360×740 no row is visible before scrolling (`06-miniapp-booking-datetime-mobile.png`, `07-miniapp-booking-datetime-small.png`).
- Three corner-radius systems in one flow: leaf-shaped cards, 12–13px buttons and slots, a 21px completion ticket (`04-miniapp-booking-menu-mobile.png`, `09-miniapp-booking-confirm-full-mobile.png`, `10-miniapp-booking-complete-mobile.png`).
- A value in the confirmation total row wraps into a vertical stack, 23px wide and 58px tall (`08-miniapp-booking-confirm-mobile.png`, `09-miniapp-booking-confirm-full-mobile.png`).
- The hero headline breaks mid-word over lettering baked into the photo; on desktop the left-panel headline leaves a two-character orphan line (`01-miniapp-home-mobile.png`, `17-miniapp-home-desktop.png`).
- Two competing dark buttons on the guest page, and a saturated blue third-party login button that is off-palette (`14-miniapp-guest-mypage-mobile.png`, `15-miniapp-login-sheet-mobile.png`).
- Every admin phone screen shows a dark strip on the left edge: the closed drawer's box-shadow leaking into view (`29-admin-dashboard-mobile.png`, `32-admin-appointments-calendar-mobile.png`, `34-admin-customers-mobile.png`, `41-admin-line-inbox-mobile.png`).
- Vietnamese leaks into the Japanese UI: the whole login page, a period label and a staff sub-label on the dashboard, a unit on POS tiles, and hour and minute abbreviations in attendance (`24-admin-login-desktop.png`, `26-admin-dashboard-desktop.png`, `27-admin-dashboard-full-desktop.png`, `35-admin-pos-desktop.png`, `38-admin-attendance-desktop.png`).
- Three date formats across toolbars, including day-first ranges beside a year-first input (`30-admin-appointments-calendar-desktop.png`, `21-staff-appointments-desktop.png`, `39-admin-shift-calendar-desktop.png`).
- Uneven table rows (39px and 58px) because the code column is too narrow, and a cool blue-white header unlike the warm header of the attendance table (`33-admin-customers-desktop.png` against `38-admin-attendance-desktop.png`).
- The calendar does not fit small widths: two day columns and a clipped filter at 390, weekend columns off-screen with no scroll hint at 820 (`32-admin-appointments-calendar-mobile.png`, `31-admin-appointments-calendar-tablet.png`).
- A 38px primary button beside a 44px secondary button in one toolbar; page titles at weight 500 on one screen and 700 on another (`36-admin-sales-desktop.png`, `26-admin-dashboard-desktop.png`, `33-admin-customers-desktop.png`).
- A dialog that states its title three times and is 778px tall in a 900px viewport (`37-admin-sales-dialog-desktop.png`).
- Low POS density: three menu tiles fit in the first view when no photos are present (`35-admin-pos-desktop.png`).

## 9. What was not verified

- **LINE behavior.** The LIFF SDK was never loaded (no LIFF ID in the local environment), so nothing was checked inside the LINE client: in-client chrome, safe areas under LINE's header, the login redirect and the add-friend flow. The LINE login button is absent from `15-miniapp-login-sheet-mobile.png` for the same reason, and the warning banners in `40-admin-line-inbox-desktop.png` are environment artifacts.
- **Japanese font on real devices.** The app ships no Japanese webfont for body text; the capture machine supplied Noto Sans JP through a private font configuration. iOS would use Hiragino Sans, and line breaks can differ by a character.
- **Contrast.** The analysis did not measure contrast. The ratios in section 2 were computed for this digest from the hex values with the WCAG formula; no rendered contrast audit was run.
- **Seed and configuration differences.** People are fictional seed rows; contact details hard-coded in the source were replaced in the work copy; the four category labels were set locally because the code defaults belong to another product domain; no service photos were seeded, so cards show the gradient placeholder.
- **Coverage.** 14 screens at 1440, 3 at 820, 22 at 390 and 2 at 360. No capture exists for payroll, expenses, inventory, settings, booking requests, the legal pages, the desk QR check, owner provisioning or receipt printing. The `zh` and `ko` admin locales and the Vietnamese customer locale were not rendered.
- **Repository screenshots.** The repo's own captures are all Vietnamese-locale and several predate the current code; they were not used for any claim here.
- **Counting method.** All counts are regex counts over CSS text, not a CSS parser; cascade results marked "effective" were resolved by hand, except where a measured value is given.
