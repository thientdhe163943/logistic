# Repository analysis — why the standard looks the way it does

Read this when you need the evidence behind a rule, want to know which source product a pattern came from, or have to judge an edge case the rules do not cover.

Citations are `REPO:path:line` relative to each repository root: **OL** = oceanlinks-frontend (Ocean Links), **CC** = CarCare (整備Pro), **WP** = workpulseAsia (WorkPulse / OneKanri), **HK** = hikari-nail-line-miniapp (Hikari Nail). "Measured" means read from the running app with `getComputedStyle` / `getBoundingClientRect`, not from source.

## Contents

1. How the analysis was done, and its limits
2. The four repositories: take and leave
3. Side-by-side comparison
4. Consistency inventory
5. Three lessons shared by all four
6. Where to read more

## 1. How the analysis was done, and its limits

- **Static read.** In each repository the stylesheets, theme objects, app shell, main screens and design documents were read, and values were counted with regular expressions. The result is one analysis per repository with `path:line` citations; `references/repos/` holds the condensed digests.
- **Local runs.** Each app was started locally from a work copy of the unmodified source and captured with Playwright (headless Chromium, locale `ja-JP`, time zone `Asia/Tokyo`, device scale factor 1) at 1440×900, 820×1180 and 390×844. Computed styles and bounding boxes of the shell, tables and controls were saved beside the screenshots.
- **Snapshot.** The four repositories as received on 2026-11-24; every `path:line` citation in this skill refers to that snapshot and will drift as the products change.
- **Audit script.** `scripts/audit-design.mjs <src dir> --json` was run on each frontend source directory (section 4).

| Repo | How it ran | Screenshots |
| --- | --- | --- |
| CC | production build against a seeded local database | 35 |
| OL | Vite dev server, every API call answered by fixtures | 30 |
| WP | `next dev` against a seeded local database, attendance rows entered as sample data | 35 |
| HK | production build (`next build` + `next start`), no LIFF ID | 41 (two at 360px wide) |

Limits to keep in mind when citing this file:

- Counts are regex counts, accurate to ±1–2, and each analysis counted its own file set (section 4 names it).
- No run used production data or a production backend. People and companies in the CC and WP captures are fictional sample data put into the local database before capture.
- WP names no Japanese font, so the capture browser was given one; Japanese glyph shapes in WP screenshots are a stand-in. HK never loaded the LIFF SDK, so nothing was verified inside the LINE client.
- Headless Chromium only: no real phone, no second browser, no keyboard or screen-reader pass. Contrast was spot-checked on a few elements, not audited.
- Measurements cover a handful of pages per product, and not every route was captured. Section 9 of each digest lists what was left out.

## 2. The four repositories: take and leave

### Ocean Links (OL): logistics portal

Vite, React and Tailwind 3 with shadcn-style components. OL has the clearest written palette of the four (paper, navy ink, one blue, red only for late or wrong) and one 44px control height, and it treats Japan as the home locale. Its weakness is enforcement: the tokens are not in the Tailwind theme, so raw hex outnumbers token references, and text sizes were raised afterwards by a global remap. Document and product disagree in places: the design document keeps the top bar ink (`OL:design-systems/ocean-links/DESIGN.md:45`) while the shipped header is white (`OL:src/app/layouts/components/AppShell.tsx:678`). The `logistics` profile follows the document.

| Take | Leave |
| --- | --- |
| Paper, ink, one accent; red only for late or wrong (`OL:design-systems/ocean-links/DESIGN.md:8,14-21`; `OL:design-systems/ocean-links/tokens.css:15-37`) | Global font-size remap layer (`OL:src/shared/styles/tailwind.css:119-173,471-475,493-499`) |
| 44px floor on every control (`OL:src/shared/components/ui/buttonVariants.ts:4`; `OL:src/shared/components/ui/fieldStyles.ts:10`) | Tokens outside the framework theme, hence 4,278 arbitrary values (`OL:tailwind.config.ts:31-66`) |
| Fixed `Asia/Tokyo` and `YYYY/MM/DD` (`OL:src/shared/utils/business-timezone.ts:1`; `OL:src/features/shipments/utils/shipment-table-columns.ts:393-400`) | Success drawn as accent and warning as danger (`OL:design-systems/ocean-links/tokens.css:30-33`) |
| Column presets 簡易 / 標準 / 詳細 (simple / standard / detail) on the shipment table (`OL:src/pages/ShipmentsPage.tsx:625-654`) | Four confirm dialogs plus 11 `window.confirm` calls; 376 raw `<button>` against 34 `<Button>` (`OL:src/shared/components/common/ConfirmDialog.tsx:45`; `OL:src/features/users/components/confirm-dialog.tsx:24`; `OL:src/pages/ShipmentsPage.tsx:1466,2781`) |
| Table kit with a card-list counterpart and a focusable scroll region (`OL:src/shared/components/table/data-table.tsx:46-56`; `OL:src/shared/components/table/data-table-mobile-card.tsx:89,142`) | Per-caller primary colors and a gradient submit button (`OL:src/pages/ShipmentsPage.tsx:1944`; `OL:src/pages/RegisterPage.tsx:613`) |
| Typed date entry; required `*` with a 任意 (optional) chip; "no match" told apart from "nothing yet" (`OL:src/shared/components/ui/TextField.tsx:43-45,82-87`; `OL:src/pages/RegisterPage.tsx:471-477`; `OL:src/pages/ShipmentsPage.tsx:555-557`) | A Latin display serif that must be overridden for Japanese; uppercase and wide tracking on labels (`OL:design-systems/ocean-links/tokens.css:39`; `OL:src/shared/styles/tailwind.css:233-245`; `OL:src/shared/components/table/data-table-mobile-card.tsx:89`) |

### 整備Pro (CC): automotive workshop

React 18 and Ant Design 5, three surfaces in one build (staff app, public booking, platform console). Inside the staff app CC is the most disciplined of the four: one user-selectable base font drives type, control height and schedule geometry, surfaces are flat and bordered, status is carried by shape, and phone layouts are separate render branches. Outside that scope the discipline stops: five palettes, four antd themes, and semantic colors collapsed into blue.

| Take | Leave |
| --- | --- |
| Base-font variable driving type, controls and layout (`CC:web/src/workshop.css:17-26`; `CC:web/src/workshopTheme.ts:5-6`) | Every antd status hue collapsed into blue (`CC:web/src/workshopTheme.ts:17-35`) |
| Status by shape on job cards; urgent rows as a 3px stripe (`CC:web/src/workshop.css:252-253,529-533`; `CC:DESIGN.md:18,217`) | Token names that state another color (`CC:web/src/workshop.css:3,14-15`) |
| Flat bordered surfaces (`CC:DESIGN.md:17`) | Values duplicated in TS and CSS (`CC:DESIGN.md:328`) |
| Phone modal as a sheet with a pinned footer (`CC:web/src/modalPhone.css:26-39,64-80`) | Five palettes in one product (`CC:web/src/styles.css:2`; `CC:web/src/pages/login.css:2-3`; `CC:web/src/publicBooking.css:2-4`; `CC:web/src/platform/console.css:5-10`) |
| 44px floor, skip link, 3px focus ring, reduced motion (`CC:DESIGN.md:279-282`; `CC:web/src/Layout.tsx:213`; `CC:web/src/workshop.css:40-44,815-817`) | Negative letter-spacing on headings; four focus rings (`CC:web/src/components/workshopHeader.css:14`; `CC:web/src/publicBooking.css:26`; `CC:web/src/platform/console.css:41`; `CC:web/src/pages/phoneCalendar.css:129`) |
| Fixed `Asia/Tokyo`; self-hosted Latin and Japanese fonts of one family (`CC:web/src/time.ts:7-27`; `CC:web/src/typography.css:3-8`) | Service-type hues on the phone calendar (`CC:web/src/pages/phoneCalendar.css:4-9`) |

### WorkPulse / OneKanri (WP): HR and workforce

Next.js, Tailwind 4 and shadcn/ui. Structurally WP has the cleanest token layer: semantic variables in one file with a separate sidebar group, a compact radius scale that is written down, no arbitrary spacing. Its attendance patterns are the basis of the `hr` profile. It was built Vietnamese-first: no Japanese font, day-first dates, a Vietnam time zone, and 124 Japanese values identical to the English ones.

| Take | Leave |
| --- | --- |
| Semantic sidebar token group (`WP:src/app/globals.css:87-94`) | No Japanese font in the stack (`WP:src/app/layout.tsx:14-18`; `WP:src/app/globals.css:11`) |
| Compact radius scale assigned by role (`WP:src/app/globals.css:46-53`; `WP:CONVENTIONS.md:53`) | `dd/MM/yyyy` and `Asia/Ho_Chi_Minh` for every locale (`WP:src/lib/format.ts:17-27`; `WP:src/i18n/request.ts:16`) |
| One state-driven CTA on the time clock, preconditions shown beside it (`WP:src/components/attendance/my-attendance.tsx:179-183,288-297,339-341`) | 8–11px text (`WP:src/components/app/sidebar.tsx:201,345`) |
| Skeletons that mirror the final layout (`WP:src/app/(app)/dashboard/loading.tsx:4-13`; `WP:src/components/organization/people-tab.tsx:213-236`) | Login page outside the system: hex backgrounds, hero photo, gradients (`WP:src/app/(auth)/login/page.tsx:58-61,104-106,151`) |
| Table to list below 768px; badge = dot + label from a typed map (`WP:src/components/organization/people-tab.tsx:181,186`; `WP:src/components/shared/badges.tsx:17-18`) | Rainbow status hues (`WP:src/lib/constants.ts:27-134,172-175`) |
| Unsaved marker on settings; approval shown as old → new; audit badges on edited records (`WP:src/components/attendance/attendance-settings.tsx:272,294-300`; `WP:src/components/task-detail/extensions-card.tsx:198-204`; `WP:src/components/attendance/my-attendance.tsx:554-561`) | Gradient cards, frosted header, page fade, borderless inputs, a shadow on every card (`WP:src/components/attendance/my-attendance.tsx:227`; `WP:src/components/app/header.tsx:17`; `WP:src/app/globals.css:388-400`; `WP:src/components/ui/input.tsx:11`; `WP:CONVENTIONS.md:50`) |

### Hikari Nail (HK): salon booking LINE Mini App and back office

Next.js with hand-written CSS and no UI kit. The booking flow is the strongest interaction design in the four repositories and is the basis of the `beauty` profile and the `data-jw-platform="line"` layer. The styling is the cautionary case: a 9,846-line global stylesheet patched by three override files, 1,948 hex colors, 42% of font-size declarations under 12px, and a Vietnamese-first setup under a stated Japanese-first intent (`HK:AGENTS.md:9`).

| Take | Leave |
| --- | --- |
| Browse first, log in at confirm, keep the draft (`HK:src/components/salon/salon-app.tsx:24`; `HK:src/components/salon/booking-view.tsx:39-43,470`) | Override layers on a global stylesheet (`HK:src/app/layout.tsx:3-5`; `HK:src/app/readability.css:4-22`) |
| 3-column slot grid; unavailable slots stay visible with a reason (`HK:src/app/globals.css:367`; `HK:src/components/salon/booking-view.tsx:83-93`) | Text under 12px (`HK:src/app/globals.css:357`; `HK:src/app/salon-ui.css:65,209,231,233`) |
| Sticky CTA named after the next action (`HK:src/components/salon/booking-view.tsx:554-562`) | Glass header and tab bar, gradient canvas, watermark, phone-frame desktop view (`HK:src/app/salon-ui.css:14-16,53-61,71-79,80-86,96-102`) |
| Honest request and estimate wording (`HK:src/components/salon/booking-view.tsx:303-305,529-532`) | Leaf-shaped corners among 91 radius values (`HK:src/app/salon-ui.css:221-222`) |
| Explicit Japan time; a cancel dialog whose two labels cannot be confused (`HK:src/lib/i18n.ts:15-38`; `HK:src/components/salon/mypage-view.tsx:380,395-396`) | `window.confirm` and `alert`; five dialog implementations (`HK:src/components/salon/mypage-view.tsx:320`; `HK:src/components/admin/admin-dashboard.tsx:812`) |
| LINE green on the LINE button only; phone back office with bottom tabs and table to cards (`HK:src/components/salon/customer-auth.module.css:94`; `HK:src/components/admin/admin-dashboard.tsx:1883-1892`; `HK:src/app/readability.css:919-921`) | Restaurant vocabulary in the POS; day-first date ranges (`HK:src/components/admin/pos/admin-pos-workspace.tsx:212,986,1158`; `HK:src/components/admin/admin-calendar.tsx:85-89`) |

## 3. Side-by-side comparison

Tables hold the values; the source list under each table gives the citations per repository. The last column is what the standard does.

### 3.1 Stack and styling approach

| | OL | CC | WP | HK |
| --- | --- | --- | --- | --- |
| Framework | Vite 6, React 19 | Vite 5, React 18 | Next.js 16 App Router, React 19 | Next.js 16 App Router, React 19 |
| UI kit | shadcn-style components with `cva` | Ant Design 5 | shadcn/ui (`radix-luma`) | none; primitives re-implemented per screen |
| Styling | Tailwind 3.4 utilities, mostly arbitrary values | antd theme objects in TS plus global CSS with scope prefixes | Tailwind 4 utilities | hand-written global CSS and 38 CSS modules; Tailwind 4 imported for its reset only |
| Token mechanism | `--od-*` custom properties, not mapped into the Tailwind theme | CSS variables, with the same values repeated in antd tokens | oklch CSS variables mapped to utilities through `@theme inline` | `:root` variables, 971 `var()` references against 5,149 literal colors |
| Written rules | design document with tokens | design document for the staff app only | short conventions file | none for UI |

Sources: OL `OL:package.json:68-69`, `OL:components.json:3`, `OL:design-systems/ocean-links/tokens.css:14-82`, `OL:tailwind.config.ts:31-66`, `OL:design-systems/ocean-links/DESIGN.md:8-18`. CC `CC:web/package.json:12-27`, `CC:web/src/workshopTheme.ts:5-56`, `CC:web/src/workshop.css:2-34`, `CC:DESIGN.md:3-5`. WP `WP:package.json:40,47,62`, `WP:components.json:3-13`, `WP:src/app/globals.css:1-3,8-54`, `WP:CONVENTIONS.md:49-58`. HK `HK:package.json:29,34-35,43`, `HK:src/app/layout.tsx:3-5`, `HK:src/app/globals.css:1,3-28`, `HK:src/components/salon/ui.tsx:3-5,30-32`.

The standard is framework-independent CSS variables (`assets/tokens.css`) with generated adapters (`assets/theme.ts`), because every stack above appears in the company's products.

### 3.2 Palette roles

| Role | OL | CC (staff app) | WP | HK (customer app) | Standard |
| --- | --- | --- | --- | --- | --- |
| Canvas | `#f4f7f9` | `#f4f7f9` | ≈ `#f7fbf9` | `#f8f5f1` | `--jw-color-canvas` (`#f4f7f9`) |
| Surface | `#ffffff` | `#fff` | white | white, as a literal | `--jw-color-surface` (`#ffffff`) |
| Text | `#17345a` | `#16385e` | ≈ `#0d1915` | `#292524` | `--jw-color-text` (`#17345a`) |
| Muted text | `#5f6f82` | `#496382` | ≈ `#586761` | `#7f7771` | `--jw-color-text-muted` (`#496382`) |
| Border | `rgba(11,36,71,0.12)` | `#d6e1ec` | ≈ `#dfe6e2` | `#e8e1db` | `--jw-color-border` (`#d6e1ec`) |
| Input border | same as border (measured) | `#c7d5e4` (measured) | none: transparent border on a 50% fill (measured) | `#ddd1ca` | `--jw-color-border-control` (`#8494a6`) |
| Primary button | ink `#0b2447` | `#0c5ba8` | green ≈ `#00875a` | dark ink `#27211e` | `--jw-color-action` (`#0b2447`) |
| Accent | `#0c5ba8` | `#0c5ba8` and `#0b5cab` | the same green | rose `#b66b61`, dark `#8f4d46` | `--jw-color-accent` (`#0c5ba8`) |
| Danger | `#b42318` | `#b42320` | one red token | no token; `#a7534c`, POS `#bd3a2c` | `--jw-color-danger` (`#b42318`) |
| Success | same as accent | aliased to blue; `#2f7d4f` hard-coded for "done" | no token; `emerald-*` utilities | `#526f5e` | `--jw-color-success` (`#2f7d4f`) |
| Warning | same as danger | aliased to blue; `#b45309` hard-coded | no token; `amber-*` utilities | gold `#9b7a4e` | `--jw-color-warning` (`#b45309`) |

Sources: OL `OL:design-systems/ocean-links/tokens.css:15-37`, `OL:src/shared/components/ui/fieldStyles.ts:10`, `OL:src/shared/components/ui/buttonVariants.ts:8`. CC `CC:web/src/workshop.css:3-16,530,668-673`, `CC:web/src/workshopTheme.ts:9-24`. WP `WP:src/app/globals.css:58-75`, `WP:src/components/ui/input.tsx:11`, `WP:src/lib/constants.ts:42-43,47-48`. HK `HK:src/app/globals.css:4-17,614`, `HK:src/app/salon-ui.css:264-266`, `HK:src/components/salon/booking-view.module.css:27`, `HK:src/components/admin/pos/pos-workspace.module.css:34`.

OL and CC arrived at the same canvas and accent independently, which is why the foundation uses them. The `hr` and `beauty` profiles keep the WP green and the HK rose-brown through their own token values.

### 3.3 Font stack and sizes

| | OL | CC | WP | HK | Standard |
| --- | --- | --- | --- | --- | --- |
| Effective stack | Noto Sans JP → Hiragino Sans → Hiragino Kaku Gothic ProN → Yu Gothic UI in Japanese mode; Inter and a display serif also loaded | Noto Sans → Noto Sans JP → Hiragino Sans → Hiragino Kaku Gothic ProN → Yu Gothic → Meiryo | Be Vietnam Pro only; no Japanese family, no generic fallback | Be Vietnam Pro → Segoe UI → system UI → Roboto → Helvetica Neue → Arial; Noto Serif JP on customer headings | `--jw-font-sans` |
| Loading | Fontsource, self-hosted | Fontsource, self-hosted | `next/font/google`, Latin and Vietnamese subsets | `next/font` | self-hosted through Fontsource |
| Body | 18px (measured); controls and cells 16px | 20 / 22 / 24px, chosen by the user (measured 20) | 14px cells, 12px meta | 14px customer (measured); 14–15px back office | `--jw-font-size-body` 15px; 14px compact, 20px large |
| Smallest | `text-[9px]`, shown at 11px after the remap | 11px count badge | 8px; 10–11px in 261 places | 7px (measured) | `--jw-font-size-caption` 12px |
| Page title | 26px / 700 (measured) | 30px / 700 at base 20 (measured) | 20px / 700 (measured) | 22–25px (measured) | `--jw-font-size-title` 20px |
| KPI figure | 32px | 50px at base 20 (measured) | 24px tiles; `text-5xl` to `text-6xl` on the dashboard hero | 26px (measured) | `--jw-font-size-figure` 28px |

Sources: OL `OL:design-systems/ocean-links/tokens.css:39-44`, `OL:src/main.tsx:6-8`, `OL:src/shared/styles/tailwind.css:112,119-121`, `OL:src/app/layouts/components/AppShell.tsx:697`, `OL:src/features/dashboard-home/components/dashboard-kpi.tsx:76`. CC `CC:web/src/typography.css:3-8`, `CC:web/src/workshop.css:17-19,36-37`, `CC:web/src/components/workshopHeader.css:14,44`, `CC:web/src/pages/home.css:8,39`. WP `WP:src/app/layout.tsx:14-18`, `WP:src/app/globals.css:11`, `WP:src/components/shared/page-header.tsx:13`, `WP:src/components/app/sidebar.tsx:201,345`, `WP:src/components/dashboard/kpi-cards.tsx:282`. HK `HK:src/app/readability.css:4-22,25-27`, `HK:src/app/layout.tsx:10-13,20-24`, `HK:src/app/globals.css:357`.

### 3.4 Radius, control height, shell dimensions, breakpoints

| | OL | CC | WP | HK | Standard |
| --- | --- | --- | --- | --- | --- |
| Radius | tokens 4 / 6 / 10 / 9999; plus 13 arbitrary values and `rounded-full` ×180 | 4 everywhere in the staff app; 12 and 16 on phone sheets | 6–8 controls, 10 cards, 12 dialogs; `rounded-full` ×351 | no scale, 91 distinct values; cards 14–15, dialog 18 (measured) | `--jw-radius-sm` 4, `-md` 6, `-lg` 10, `-xl` 12, `-2xl` 16, `-full` |
| Control height | 44 everywhere (measured) | 50 / 54 / 58 by text size (measured 50) | 36, small 32, large 40 (measured 36); time-clock CTA 48 | CTA 48, slot 52 (measured); back office 34–44 mixed | `--jw-size-control` 36; 32 compact, 48 large; `--jw-size-tap-min` 44 |
| Sidebar | 288, rail 72, drawer below 1024 (measured 288) | 288, rail 80, auto-collapse below 1440 (measured 288) | 260, rail 72 (measured 260) | none in the mini app; top bar instead in the admin; 230 in the staff portal (measured) | `--jw-size-sidebar` 240 (224 compact, 288 large), `--jw-size-sidebar-collapsed` 64 |
| Header | 80, white (measured) | 91 at base 20 (measured) | 56 (measured) | 69.6 mini app, 66 admin, 68 staff (measured) | `--jw-size-header` 56 (48 compact, 88 large) |
| Page gutter | 40 shell, 32 on list pages (measured) | 32; 24 at 768–1100; 16 on phones | 24; 16 below 1024 (measured 24) | 16 mini app, 24 admin (measured) | `--jw-size-page-gutter` 24 |
| Content max | 1680 | 1840 | 1600 | 475 mini app; admin uncapped | `--jw-size-content-max` 1440; `--jw-size-miniapp-max` 480 |
| Breakpoints | Tailwind defaults; shell and table-to-cards switch at 1024 | 768 in CSS and JS; 25 media conditions and 9 container queries | Tailwind defaults; sidebar from 1024, expanded from 1280; table-to-list at 768 | 58 media queries; structural at 820, 760/761, 980/981 | `--jw-breakpoint-md` 768, `-lg` 1024, `-xl` 1280, `-2xl` 1440 |

Sources: OL `OL:design-systems/ocean-links/tokens.css:51-55`, `OL:src/shared/components/ui/buttonVariants.ts:4`, `OL:src/app/layouts/components/AppShell.tsx:403,499,678`, `OL:src/app/layouts/MainLayout.tsx:144,155`, `OL:src/shared/hooks/use-media-query.ts:51`. CC `CC:web/src/workshop.css:21,23-25,88,719-724`, `CC:web/src/workshopTheme.ts:6,40-44`, `CC:web/src/Layout.tsx:66-67,214`, `CC:web/src/lib.ts:8-18`. WP `WP:src/app/globals.css:46-53`, `WP:src/components/ui/button.tsx:24-28`, `WP:src/components/app/sidebar.tsx:33-34,455-457`, `WP:src/components/app/header.tsx:17`, `WP:src/components/app/app-main.tsx:23`. HK `HK:src/app/salon-ui.css:80-86,262-266`, `HK:src/app/globals.css:54,708,718-720,797,980,2322,9526-9537`, `HK:src/app/readability.css:894-901`.

### 3.5 i18n, dates and time

| | OL | CC | WP | HK |
| --- | --- | --- | --- | --- |
| Mechanism | i18next, one resource file, key-parity test | inline `t('日本語', 'English', …)`; Japanese is the source text, no catalogue | next-intl, JSON modules per locale, cookie | inline `tr(locale, ja, vi)`; Chinese and Korean keyed by the Japanese sentence |
| Locales (default) | ja, en (ja) | ja, en, vi (ja) | vi, en, ko, zh, ja (vi) | customer ja, vi (ja); back office ja, vi, zh, ko (vi) |
| `<html lang>` | `ja`, updated at runtime | `ja`, updated on switch | follows the active locale | `vi` from the server, corrected after hydration in the customer app |
| Dates | `YYYY/MM/DD` and `YYYY/MM/DD HH:mm` in lists; other formats elsewhere | `YYYY/MM/DD` in tables and pickers, `M/D(dd)` in lists, `YYYY年M月D日(dd)` in titles | `dd/MM/yyyy` for every locale | customer `M月D日(曜)` with 24-hour time; admin week range `DD/MM – DD/MM/YYYY` |
| Time zone | fixed `Asia/Tokyo` | fixed `Asia/Tokyo` | fixed `Asia/Ho_Chi_Minh` | fixed `Asia/Tokyo`, stated on screen |

Sources: OL `OL:src/shared/i18n/resources.ts:2`, `OL:src/shared/i18n/config.ts:1,5,39-40`, `OL:index.html:2`, `OL:src/shared/i18n/resources.test.ts:16-22`, `OL:src/features/shipments/utils/shipment-table-columns.ts:393-400`, `OL:src/shared/utils/business-timezone.ts:1`. CC `CC:web/src/i18n.tsx:40-46,81-87`, `CC:web/src/languageConfig.ts:1-16`, `CC:web/index.html:2`, `CC:web/src/lib.ts:80-83`, `CC:web/src/pages/TasksPage.tsx:128,236`, `CC:web/src/time.ts:7-27`. WP `WP:src/i18n/config.ts:1-4,14`, `WP:src/i18n/request.ts:7-17`, `WP:src/app/layout.tsx:74`, `WP:src/lib/format.ts:17-27`. HK `HK:src/lib/i18n.ts:7-9,15-38`, `HK:src/lib/admin-i18n.ts:14-20`, `HK:src/components/salon/salon-provider.tsx:147,162-164`, `HK:src/lib/use-admin-locale.ts:10,14`, `HK:src/app/layout.tsx:64`, `HK:src/components/admin/admin-calendar.tsx:85-89`, `HK:src/components/salon/booking-view.tsx:403`.

The standard: `lang="ja"` in the served HTML, `YYYY/MM/DD` with 24-hour time, and `Asia/Tokyo` passed explicitly to every formatter (`references/japanese-localization.md`).

## 4. Consistency inventory

Two counts are given because they answer different questions and use different methods. Do not compare a cell of the first table with a cell of the second.

**Analysis counts** (regex over the file set named in the last row; hex literals only for colors):

| Measure | OL | CC | WP | HK |
| --- | --- | --- | --- | --- |
| Distinct hex colors / uses | 246 / 2,120 | 155 / 455 | 89 / 164 | 1,948 / 4,679 |
| Token references | 858 `var(--od-*)` | not counted | not counted | 971 `var()` against 5,149 literal colors |
| Distinct font sizes / uses | 16 arbitrary sizes / 353, on a redefined 13-step scale | 52 declarations (22 raw px values) / 450 | 41 arbitrary sizes / 375 | 81 / 2,026 |
| Distinct radii / uses | 13 arbitrary + 9 named classes | 29 / 214 | 7 arbitrary / 14 | 91 / 1,153 |
| Distinct shadows / uses | 47 arbitrary recipes / 72 | 30 / 46 | 8 arbitrary / 11; `shadow-sm` ×213 | 259 / 334 |
| Gradients | 25 (grep for this file) | 7 in CSS (grep for this file) | 11 gradient utilities + 3 arbitrary | 101 |
| `!important` | 4 (grep for this file) | 44 | 11 (grep for this file) | 532 |
| File set | `src/**/*.{ts,tsx}` without tests and the i18n resources (326 files) | 22 CSS files in `web/src` plus the inline style of `web/index.html` | `src/**/*.{ts,tsx}`; `src/app/globals.css` excluded | 42 CSS files under `src/` (26,386 lines) |

**Audit script's own count** (`node scripts/audit-design.mjs <src dir> --json`, `stats` block, run on CC `web/src`, OL `src`, WP `src`, HK `src`). The script reads CSS and markup with its own reader, counts hex, `rgb()`, `hsl()` and `oklch()` colors outside token files, converts rem to px, includes Tailwind arbitrary values, and leaves rings and edge stripes out of the shadow count:

| `stats` field | OL | CC | WP | HK |
| --- | --- | --- | --- | --- |
| `files` | 327 | 116 | 575 | 372 |
| `hardcodedColors` / `colorUses` | 245 / 2,119 | 165 / 485 | 100 / 178 | 2,294 / 5,327 |
| `spacingValues` / `offGridShare` | 31 / 1.9% | 28 / 10.5% | 22 / 5.0% | 83 / 40.7% |
| `radii` (distinct) | 13 | 16 | 7 | 46 |
| `pills` | 185 | 23 | 353 | 175 |
| `fontSizes` (distinct, range) | 23, 9–38px | 22, 10–96px | 24, 8–40px | 67, 0–240px |
| `fontStacks` | 0 | 2 | 0 | 9 |
| `shadows` | 1 | 17 | 1 | 187 |
| `gradients` | 11 | 7 | 11 | 90 |
| `backdropBlurs` | 20 | 0 | 4 | 16 |
| `keyframes` | 1 | 3 | 4 | 20 |
| Findings: error / warn / info | 11 / 2,400 / 223 | 0 / 526 / 214 | 11 / 560 / 253 | 344 / 6,133 / 2,598 |

The script also raises `css/important-overuse` for HK alone (534 !important declarations).

Both counts give the same order for hard-coded color (HK, then OL, CC, WP) and put HK highest for font sizes, radii, shadows and gradients. The audit's `color/random-accents` rule reports 11 saturated hue families in WP against 5 in OL, 6 in CC and 8 in HK, which is the measurable form of "rainbow status utilities".

## 5. Three lessons shared by all four

**1. Text was set too small and patched afterwards.**
- OL remaps `text-[9px]` to `text-[34px]` two pixels upward in global CSS, then again at 1536px and 1920px, so a class name no longer states the rendered size (`OL:src/shared/styles/tailwind.css:119-173,471-475,493-499`).
- HK has 890 of 2,116 font-size declarations (42%) under 12px. `readability.css` raises sizes as an override layer (`HK:src/app/readability.css:4-22,25-27`), a second layer lowers some again (`HK:src/app/salon-ui.css:65,209,231,233`), and 7px text still renders (`HK:src/app/globals.css:357`; measured).
- WP uses `text-[11px]` 188 times and `text-[10px]` 73 times (`WP:src/components/app/sidebar.tsx:201,345`) and disables browser zoom (`WP:src/app/layout.tsx:58-59`).
- Only CC solved it structurally: one base-font variable drives type, control height and layout (`CC:web/src/workshop.css:17-26`; `CC:web/src/workshopTheme.ts:5-6,37-42`; `CC:web/src/components/WorkshopTable.tsx:16`).
- Decision: legible sizes live in tokens (`--jw-font-size-caption` is the 12px floor), `data-jw-density` scales them, and nothing is corrected later by an override layer. Audit rule: `a11y/small-text`.

**2. Tokens exist but are bypassed.**
- OL: 246 hex colors in 2,120 places against 858 token references, with four rival primary blues (`#0758b5` ×250, `#0066ff` ×107, `#0050cb` ×33, `#1764e8` ×18). The cause is structural: the Tailwind theme does not contain the tokens (`OL:tailwind.config.ts:31-66`), so a raw hex is as short to type as a token.
- HK: 1,948 hex colors, 91 radii, 259 shadows and 101 gradients; variables exist (`HK:src/app/globals.css:3-28`) and are outnumbered five to one by literals.
- CC: 155 hex colors across five coexisting palettes (`CC:web/src/workshop.css:3`; `CC:web/src/styles.css:2`; `CC:web/src/pages/login.css:2-3`; `CC:web/src/publicBooking.css:2-4`; `CC:web/src/platform/console.css:5-10`).
- WP: semantic tokens are clean, but status, priority, role and grade colors are raw Tailwind palette classes (`WP:src/lib/constants.ts:27-134,172-175`).
- Decision: wire tokens into the framework theme with `assets/theme.ts` so the token is the shortest thing to type, and run the audit. Audit rules: `color/hardcoded`, `color/sprawl`, `color/random-accents`, `radius/sprawl`, `type/size-sprawl`.

**3. Japanese was not treated as the first locale.**
- WP ships no Japanese font (`WP:src/app/layout.tsx:14-18`), prints `dd/MM/yyyy` in every locale (`WP:src/lib/format.ts:17-27`), fixes the time zone to `Asia/Ho_Chi_Minh` (`WP:src/i18n/request.ts:16`) and has 124 Japanese values identical to English (for example `WP:src/messages/ja/common.json:258-262`).
- HK overrides its Japanese stack with a Latin and Vietnamese one (`HK:src/app/globals.css:23,32`; `HK:src/app/readability.css:4-22`), serves `<html lang="vi">` (`HK:src/app/layout.tsx:64`) and defaults the back office to Vietnamese (`HK:src/lib/use-admin-locale.ts:10,14`).
- OL defines a Japanese line-height of 1.7 that no rule consumes (`OL:src/shared/styles/tailwind.css:104`).
- Positive examples: fixed `Asia/Tokyo` (`CC:web/src/time.ts:7-27`; `OL:src/shared/utils/business-timezone.ts:1`), `YYYY/MM/DD` (`CC:web/src/pages/TasksPage.tsx:128,236`; `OL:src/features/shipments/utils/shipment-table-columns.ts:393-400`), Latin and Japanese fonts of one family, self-hosted (`CC:web/src/typography.css:3-8`), a locale class that swaps every text role and resets letter-spacing (`OL:src/shared/styles/tailwind.css:233-245`), and CJK wrapping rules where a break would split a word (`CC:web/src/styles.css:146,288`; `CC:web/src/workshop.css:42`; `OL:src/pages/LoginPage.tsx:212`).
- Decision: the Japanese-first checklist in `references/japanese-localization.md`. Audit rules: `type/no-japanese-font`, `l10n/implicit-locale`.

## 6. Where to read more

| File | Contents |
| --- | --- |
| `references/repos/oceanlinks-frontend.md` | OL digest: tokens, layout, components, localization, defects, rendered findings |
| `references/repos/CarCare.md` | CC digest |
| `references/repos/workpulseAsia.md` | WP digest |
| `references/repos/hikari-nail-line-miniapp.md` | HK digest |
| `REPORT.md` (beside the skill folder, for people) | What was retained, improved and rejected, and the open issues in the source products |
| `assets/tokens.json` | The origin of every token value (`$extensions.source`) |
| `assets/screenshots/` | Rendered screens of the source products |

Each digest has the same nine sections: stack, tokens in use, layout dimensions (with measured values), components, Japanese localization facts, strongest decisions, weaknesses, what the rendered screens showed, and what was not verified.
