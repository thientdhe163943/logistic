# japan-web-design: retained, improved, rejected

For the company's engineering leads. This report states what the Japanese-market design standard takes from four production repositories, what it changes, what it refuses, and which defects the product teams may want to fix. Paths such as `references/…`, `assets/…`, `scripts/…` and `examples/…` are inside the skill folder `japan-web-design/`. Evidence is cited as `REPO:path:line`: **OL** = oceanlinks-frontend (Ocean Links), **CC** = CarCare (整備Pro), **WP** = workpulseAsia (WorkPulse / OneKanri), **HK** = hikari-nail-line-miniapp (Hikari Nail).

## 1. Scope and method

- **Scope.** The presentation layer of four products: tokens, layout, components, responsive behavior, Japanese localization. Business logic, APIs and data models were not reviewed.
- **Static read.** Stylesheets, theme objects, shells, main screens and design documents were read in each repository and values were counted with regular expressions (±1–2).
- **Rendered check.** Each app was run locally from an unmodified work copy and captured with Playwright at 1440×900, 820×1180 and 390×844: 141 screenshots, plus computed styles and bounding boxes for the shell, tables and controls. Local databases held fictional sample data.
- **Audit.** `scripts/audit-design.mjs` was run on each frontend source directory.
- **Where the detail is.** `references/repository-analysis.md` holds the comparison tables and the consistency inventory; `references/repos/` holds one digest per repository; `assets/tokens.json` records the origin of every token value.

## 2. What each repository contributed

| Repository | Contributed | Main caution it supplied |
| --- | --- | --- |
| OL, logistics portal | The foundation palette (paper, navy ink, one blue, red only for late or wrong), the 44px control floor, slash dates in a fixed time zone, the type-size and radius scales, column presets on dense tables. Basis of the `logistics` profile | Tokens bypassed at scale; text sizes patched by a global remap |
| CC, automotive workshop | The density model (one base font drives type, controls and layout), flat bordered surfaces, status by shape, phone sheets, skip link and focus ring, self-hosted fonts of one family. Basis of the `automotive` profile and, with its customer screens and console, of `crm` | Five palettes in one product; semantic colors collapsed into blue |
| WP, HR and workforce | The sidebar token group, the compact radius scale, the 36px control of the standard density, the time-clock and approval patterns, layout-mirroring skeletons. Basis of the `hr` profile | Built for another locale first: no Japanese font, day-first dates, another time zone |
| HK, salon booking LINE Mini App | The booking flow (browse first, slots with reasons, sticky CTA, honest wording) and the phone back office. Basis of the `beauty` profile and the `data-jw-platform="line"` layer | A global stylesheet kept alive by override files; text under 12px; decoration |

## 3. Retained

| Pattern | Source | Where it lives in the skill |
| --- | --- | --- |
| Paper canvas, navy ink text, one accent, red only for problems | `OL:design-systems/ocean-links/DESIGN.md:8,14-21`; `OL:design-systems/ocean-links/tokens.css:15-37`; `CC:DESIGN.md:16` | `--jw-color-canvas`, `--jw-color-text`, `--jw-color-accent`, `--jw-color-danger`; `references/colors.md` |
| Flat surfaces with a 1px border, no shadow on cards, tables and buttons | `CC:DESIGN.md:17`; `CC:web/src/workshopTheme.ts:48` | `jw-card`, `jw-table-wrap`, `jw-btn`; `--jw-color-border`; `--jw-shadow-md` and `--jw-shadow-lg` for overlays only |
| Status by label and shape; an urgent row gets a 3px stripe | `CC:web/src/workshop.css:252-253,529-533`; `CC:DESIGN.md:18,217` | `jw-status` and its modifiers, `jw-event`, row class `is-overdue`, `--jw-border-width-stripe` |
| One base-font variable; text size selectable by the user | `CC:web/src/workshop.css:17-26`; `CC:web/src/workshopTheme.ts:5-6`; `CC:web/src/pages/DisplaySettingsTab.tsx:8-20` | `data-jw-density` (`compact`, `standard`, `large`) in `assets/tokens.css`; `references/design-tokens.md` |
| 44px touch floor | `OL:src/shared/components/ui/buttonVariants.ts:4`; `OL:design-systems/ocean-links/DESIGN.md:35,41`; `CC:DESIGN.md:279-282` | `--jw-size-tap-min`; the `pointer: coarse` block in `assets/tokens.css` |
| Table becomes a card list on phones | `CC:web/src/pages/TasksPage.tsx:173-176`; `WP:src/components/organization/people-tab.tsx:181,186`; `OL:src/shared/components/table/data-table-mobile-card.tsx:89,142`; `HK:src/app/globals.css:9067-9076` | `jw-table` with `data-cards="true"`, switching at `--jw-breakpoint-md`; `references/responsive-design.md` |
| Phone dialogs as full-width sheets with pinned actions | `CC:web/src/modalPhone.css:26-39,64-80` | `jw-dialog`; `--jw-radius-xl`, `--jw-radius-2xl` |
| Skip link and a visible focus ring | `CC:web/src/Layout.tsx:213`; `CC:web/src/workshop.css:40-44`; `OL:src/app/layouts/MainLayout.tsx:99-104` | `jw-skip`; `--jw-color-focus`, `--jw-shadow-focus`; `references/accessibility.md` |
| Fixed `Asia/Tokyo` and `YYYY/MM/DD` | `OL:src/shared/utils/business-timezone.ts:1`; `OL:src/features/shipments/utils/shipment-table-columns.ts:393-400`; `CC:web/src/time.ts:7-27`; `CC:web/src/pages/TasksPage.tsx:128,236` | `references/japanese-localization.md`; audit rule `l10n/implicit-locale` |
| Blue Saturdays, red Sundays and public holidays in calendars | `CC:web/src/pages/phoneCalendar.css:102-103`; `CC:web/src/publicBooking.css:127-128` | `--jw-color-saturday`, `--jw-color-holiday`; `jw-cal__head`, `jw-day` |
| Latin and Japanese fonts of one family, self-hosted | `CC:web/src/typography.css:3-8`; `CC:web/index.html:15` | `--jw-font-sans`; `references/typography.md` |
| Semantic sidebar token group | `WP:src/app/globals.css:87-94` | `--jw-color-sidebar-*`; `jw-sidebar`, `jw-nav-item` |
| Compact radius scale assigned by role | `WP:src/app/globals.css:46-53`; `WP:CONVENTIONS.md:53`; `OL:design-systems/ocean-links/tokens.css:51-55` | `--jw-radius-sm` to `--jw-radius-2xl`, `--jw-radius-full` |
| One state-driven CTA on the time clock, preconditions beside it | `WP:src/components/attendance/my-attendance.tsx:179-183,288-297,339-341` | `hr` profile in `references/design-profiles.md` |
| Skeletons that mirror the final layout | `WP:src/app/(app)/dashboard/loading.tsx:4-13`; `WP:src/components/organization/people-tab.tsx:213-236` | `jw-skeleton` |
| Browse first, log in at the confirm step, keep the draft | `HK:src/components/salon/salon-app.tsx:24`; `HK:src/components/salon/booking-view.tsx:39-43,470` | `beauty` profile and LINE layer; `jw-miniapp`, `jw-stepper`; `examples/mobile/` |
| 3-column slot grid; unavailable slots stay visible with a reason | `HK:src/app/globals.css:367`; `HK:src/components/salon/booking-view.tsx:83-93` | `jw-slot-grid`, `jw-slot` |
| Sticky CTA named after the next action | `HK:src/components/salon/booking-view.tsx:554-562` | `jw-sticky-cta` |
| Honest request and estimate wording | `HK:src/components/salon/booking-view.tsx:303-305,529-532` | `references/japanese-localization.md` |
| LINE green on the LINE-owned button only | `HK:src/components/salon/customer-auth.module.css:94` | `jw-btn--line`, `--jw-color-line` |
| Column presets instead of a row-height toggle | `OL:src/pages/ShipmentsPage.tsx:625-654` | `logistics` profile; `jw-segmented` above `jw-table` |
| Required and optional fields both marked | `OL:src/pages/RegisterPage.tsx:471-477`; `CC:web/src/pages/PublicBookingPage.tsx:272` | `jw-required`, `jw-optional` |
| Contact-channel buttons with the preferred channel as primary | `CC:web/src/components/ContactButtons.tsx:6-31` | `crm` profile |

## 4. Improved

| What the source did | What the standard does | Why |
| --- | --- | --- |
| Input borders too faint to see: OL uses its 12%-alpha default border (`OL:src/shared/components/ui/fieldStyles.ts:10`), CC `#c7d5e4` (`CC:web/src/workshopTheme.ts:15`), HK `#ddd1ca` (`HK:src/components/salon/booking-view.module.css:27`), WP no border at all (`WP:src/components/ui/input.tsx:11`) | `--jw-color-border-control` (`#7e8d9f`) on every input, select and textarea | 3.4:1 against white and at least 3:1 against the canvas (WCAG 1.4.11); office monitors wash out anything lighter |
| Muted text close to the contrast limit: HK `#7f7771` (`HK:src/app/globals.css:7`), OL `#5f6f82` (`OL:design-systems/ocean-links/tokens.css:22`) | `--jw-color-text-muted` (`#496382`; `#6a645f` in `beauty`); the OL value survives only as `--jw-color-text-subtle` for placeholders | Muted text is usually 12–13px Japanese, where low contrast costs the most |
| Brand colors too light to carry text: WP green ≈ `#00875a` under white button labels is 4.55:1 (`WP:src/app/globals.css:64`); HK rose `#b66b61` is 3.7:1 on its canvas (`HK:src/app/globals.css:9`). Both ratios are computed from the hex values | Both stay as `--jw-color-brand`; `--jw-color-accent` and `--jw-color-action` are `#007a51` in `hr` and HK's own darker `#8f4d46` (`HK:src/app/globals.css:10`) in `beauty` | Text and button labels must pass 4.5:1 on the canvas and on tinted fills |
| The current page was the least readable sidebar item: white on a 22% white fill over the blue rail is 4.2:1 (`CC:web/src/workshop.css:66`) | `--jw-color-sidebar-active-bg` is white at 18% on dark rails (4.6:1); a hovered item takes the active label color | The active item is the one users look for |
| Success and warning removed: CC maps every antd status hue to blue and then re-colors its warning banner by hand (`CC:web/src/workshopTheme.ts:17-35`; `CC:web/src/workshop.css:667-668`); OL draws success as accent and warning as danger (`OL:design-systems/ocean-links/tokens.css:30-33`) | `--jw-color-success` (`#2f7d4f`) and `--jw-color-warning` (`#b45309`) are real colors; at most five semantic states | Shape still comes first, but an alert that cannot differ from an info box is useless |
| Token names that state another color: `--navy` is blue, `--green` and `--yellow` resolve to blue (`CC:web/src/workshop.css:3,14-15`) | Role names only (`--jw-color-accent`, `--jw-color-success`) | A name that lies makes the next edit wrong |
| Values kept in two places (`CC:DESIGN.md:328`) or kept out of the framework theme (`OL:tailwind.config.ts:31-66`) | `assets/tokens.json` generates `tokens.css` and `theme.ts` (`scripts/build-tokens.mjs`) | One edit, and the token is the shortest thing to type |
| Text below 12px in all four: 11px badge (`CC:web/src/components/workshopHeader.css:44`), `text-[9px]` (`OL:src/shared/styles/tailwind.css:119-121`), 9–10px labels (`WP:src/components/app/sidebar.tsx:201,345`), 7px (`HK:src/app/globals.css:357`) | `--jw-font-size-caption` (12px) is the smallest size token; audit rule `a11y/small-text` | Kanji lose stroke detail below 12px |
| Radius drift: 91 values with leaf-shaped corners (`HK:src/app/salon-ui.css:221-222`); 20px on a tab bar (`CC:web/src/workshop.css:773`) | Scale `--jw-radius-sm` 4 / `-md` 6 / `-lg` 10 / `-xl` 12 / `-2xl` 16 / `-full`; audit rule `radius/over-rounded` | Above 16px a business screen reads as a consumer template |
| Four focus rings in one product (`CC:web/src/workshop.css:41`; `CC:web/src/publicBooking.css:26`; `CC:web/src/platform/console.css:41`; `CC:web/src/pages/phoneCalendar.css:129`) | One ring: `--jw-color-focus`; inside the sidebar and header it follows the text color | Keyboard users learn one signal, and it stays visible on blue chrome |
| Near-duplicate values: `#0c5ba8` beside `#0b5cab` (`CC:web/src/workshop.css:3-4`); text `#17345a` in OL and `#16385e` in CC | One token per role, merged values noted in `assets/tokens.json`; audit rule `color/near-duplicate` | Two values that look the same are two places to forget |
| One control height for every context: 44px (`OL:src/shared/components/ui/buttonVariants.ts:4`), 50px (`CC:web/src/workshopTheme.ts:6`), 36px (`WP:src/components/ui/button.tsx:24-28`) | `--jw-size-control` 32 / 36 / 48 by density, and 44px automatically on touch devices | A desk, a counter and a phone need different heights from the same components |

## 5. Rejected

| Pattern | Source evidence | Replacement rule |
| --- | --- | --- |
| Global font-size remap layer | `OL:src/shared/styles/tailwind.css:119-173,471-475,493-499` | Sizes come from `--jw-font-size-*`; change the density, never override |
| A 9,846-line global stylesheet patched by override files and 532 `!important` | `HK:src/app/layout.tsx:3-5`; `HK:src/app/readability.css:4-22`; `HK:src/components/staff/staff-portal-dashboard.tsx:33` | Fix the base rule or the token; audit rule `css/important-overuse` |
| Text under 12px | `HK:src/app/salon-ui.css:65,209,231,233`; `WP:src/components/app/sidebar.tsx:201,345`; `OL:src/shared/styles/tailwind.css:119-121` | 12px floor; shorten the label or give it room |
| Gradients, glass headers, decorative blobs, phone-frame chrome | `HK:src/app/salon-ui.css:14-16,53-61,71-79,80-86,96-102`; `WP:src/components/attendance/my-attendance.tsx:227`; `WP:src/components/app/header.tsx:17`; `WP:src/components/chat/chat-shell.tsx:131-134` | Flat surfaces on `--jw-color-canvas`; a responsive layout instead of a drawn phone; audit rules `decor/gradients`, `decor/glass` |
| Login page outside the system: hex colors, gradients, hero photo | `WP:src/app/(auth)/login/page.tsx:58-61,104-106,151`; `WP:src/app/(auth)/login/login-form.tsx:25,176` | `jw-login`, built from the same tokens; `examples/login/` |
| Rainbow status utilities | `WP:src/lib/constants.ts:27-134,172-175` | Five semantic states through `jw-status`; audit rule `color/random-accents` |
| Several confirm dialogs plus `window.confirm` | OL: four dialogs and 11 calls (`OL:src/shared/components/common/ConfirmDialog.tsx:45`; `OL:src/features/users/components/confirm-dialog.tsx:24`; `OL:src/pages/ShipmentsPage.tsx:1466,2781`). HK: five dialogs, `window.confirm` and `alert` (`HK:src/components/salon/mypage-view.tsx:320`; `HK:src/components/admin/admin-dashboard.tsx:812`). WP: 5 calls (`WP:src/components/attendance/record-edit-dialog.tsx:94`) | One `jw-dialog` confirmation whose button states the action |
| Raw `<button>` instead of the shared component | OL: 376 raw against 34 shared (`OL:src/shared/components/ui/buttonVariants.ts:7-22`) | `jw-btn` and its modifiers, or the project's own Button, everywhere |
| Negative letter-spacing on Japanese headings | `CC:web/src/components/workshopHeader.css:14`; `CC:web/src/pages/login.css:46`; `WP:src/components/shared/page-header.tsx:13`; `HK:src/app/salon-ui.css:67,131`. OL declares −0.03em for its display serif and resets it in Japanese mode (`OL:design-systems/ocean-links/tokens.css:47`; `OL:src/shared/styles/tailwind.css:233-245`) | `--jw-letter-spacing-normal`; audit rule `type/letter-spacing` |
| Non-Japanese date formats and time zones | `WP:src/lib/format.ts:17-27`; `WP:src/i18n/request.ts:16`; `HK:src/components/admin/admin-calendar.tsx:85-89` | `YYYY/MM/DD`, 24-hour time, `Asia/Tokyo` passed explicitly |
| Restaurant vocabulary in a salon POS | `HK:src/components/admin/pos/admin-pos-workspace.tsx:212,986,1158`; `HK:src/components/admin/pos/pos-order-panel.tsx:105` | Domain vocabulary per profile (`references/design-profiles.md`) |
| Display serif for Japanese headings | OL loads a Latin-only display serif and must override it in Japanese mode (`OL:design-systems/ocean-links/tokens.css:39`; `OL:src/main.tsx:6`); HK sets a serif on customer headings (`HK:src/app/layout.tsx:20-24`; `HK:src/app/salon-ui.css:43`) | One sans family, `--jw-font-sans`, for every text role |
| A shadow on every card; inputs without a border | `WP:CONVENTIONS.md:50`; `WP:src/components/ui/input.tsx:11` | 1px border, no shadow; visible control border |
| Uppercase and wide tracking on Japanese labels | `OL:src/shared/components/table/data-table-mobile-card.tsx:89`; `WP:src/components/app/sidebar.tsx:345` | Weight and color carry hierarchy; audit rule `type/uppercase` |

## 6. Open issues in the source repositories

Most severe first. Each is described in the matching digest under `references/repos/`.

1. **WP has no Japanese typeface and no fallback.** Kana and kanji come from whatever the device supplies (`WP:src/app/layout.tsx:14-18`; `WP:src/app/globals.css:11`).
2. **WP shows day-first dates and Vietnam time under a Japanese UI** (`WP:src/lib/format.ts:17-27`; `WP:src/i18n/request.ts:16`). For attendance records this is a correctness problem, not a styling one.
3. **HK serves Japanese users a Vietnamese-first shell**: no Japanese font in the effective stack, `<html lang="vi">`, back office defaulting to Vietnamese, a login page with no Japanese (`HK:src/app/readability.css:4-22`; `HK:src/app/layout.tsx:64`; `HK:src/lib/use-admin-locale.ts:10,14`; `HK:src/app/sso-login/login-form.tsx:203,306`).
4. **HK modals have no focus trap**, the global focus rule omits `select`, and several targets are 34–39px (`HK:src/app/globals.css:1058,879,731-734`; `HK:src/app/salon-ui.css:87-93`).
5. **OL field errors are not announced**: the message has an id but the input never references it (`OL:src/shared/components/ui/FormField.tsx:39,70`; `OL:src/shared/components/ui/TextField.tsx:77-81`).
6. **WP disables browser zoom while using 10–11px text in 261 places** (`WP:src/app/layout.tsx:58-59`; `WP:src/components/app/sidebar.tsx:345`).
7. **HK renders 7px and 8px text** in the booking flow (`HK:src/app/globals.css:357`; `HK:src/app/readability.css:51-60`).
8. **WP's Japanese locale is incomplete**: 124 values identical to English and hard-coded English labels (`WP:src/messages/ja/common.json:258-262`; `WP:src/components/ui/dialog.tsx:79`; `WP:src/components/app/header.tsx:21,26`).
9. **CC's schedule does not fit its default width**: at 1440px the week board shows five of seven days with no scroll cue (screenshot `CarCare/04-schedule-week-desktop.png`), and the month grid has a 1400px minimum width (`CC:web/src/pages/SchedulePage.tsx:393`).
10. **OL's primary action color changes per screen** (`OL:src/pages/ShipmentsPage.tsx:1944,2821`; `OL:src/features/shipments/components/shipment-status-update-dialog.tsx:72`; `OL:src/pages/RegisterPage.tsx:613`).
11. **CC warning and success alerts render blue**, and one cancel confirmation asks "cancel it?" above a button labelled キャンセル (`CC:web/src/workshopTheme.ts:17-23`; `CC:web/src/components/ReservationDrawer.tsx:275-276`).
12. **HK phone back office**: the closed drawer's shadow shows on every screen and a later shorthand cancels the top safe-area inset (`HK:src/app/globals.css:985,991`).
13. **Wide tables and calendars are clipped with no scroll cue** in OL, WP and HK (seen in the full capture set: the OL shipment table, the WP task list, the HK appointment calendar on a tablet; `oceanlinks-frontend/04-shipments-table-desktop.png` and `workpulseAsia/29-users-table-tablet.png` are in `assets/screenshots/`).

## 7. Limitations

- **Counts.** Regex counts, not parser output, and each analysis counted its own file set. The audit script counts differently; `references/repository-analysis.md` section 4 shows both.
- **Runs were local.** OL ran as a dev build with every API call mocked. WP ran with `next dev`. No production backend or production data was used.
- **OL.** Chat, the landing page and hover and focus states were not captured; contrast was judged by eye; measurements exist for two pages at 1440px.
- **CC.** Only the default 20px text size was rendered, not 22px or 24px. No job was overdue at capture time, so the urgent stripe and overdue ring were not seen rendered. The booking form was not submitted. The 3-day schedule view, alerts, loaners, QR, invite, most console pages and the English UI were not captured.
- **WP.** Japanese glyphs in the captures come from a stand-in font, because the app names none. The time clock was captured only before face enrollment; clock-in, clock-out and lunch states were not rendered. Chat threads, single sign-on and the face-scan dialog were not captured.
- **HK.** The LIFF SDK was never loaded, so nothing was verified inside the LINE client (in-client chrome, safe areas, login redirect). Payroll, expenses, inventory, settings, legal pages and the Chinese and Korean locales were not captured.
- **All four.** Headless Chromium at device scale factor 1 only: no real phone, no second browser, no keyboard, screen-reader or print pass, and no full contrast audit.
- **Where the standard follows a document rather than a shipped screen.** The `logistics` profile's ink top bar comes from OL's design document (`OL:design-systems/ocean-links/DESIGN.md:45`); the shipped OL header is white (`OL:src/app/layouts/components/AppShell.tsx:678`). The 768px table-to-cards switch matches CC and WP; OL switches at 1024px (`OL:src/shared/hooks/use-media-query.ts:51`), and several WP tables only scroll sideways.

## 8. Validation of the skill

### 8.1 Reference screens

Six screens were built from the skill's tokens and components only (`examples/`), then checked with `scripts/audit-design.mjs` and by looking at the renders.

| Screen | Profile, density | Static audit | Rendered audit at 1440 / 820 / 390 / 360px |
| --- | --- | --- | --- |
| Enterprise dashboard (`examples/dashboard/`) | `logistics`, standard | 0 errors, 0 warnings | 0 errors, 0 warnings |
| Dense data table (`examples/data-table/`) | `crm`, compact | 0, 0 | 0, 0 |
| Settings (`examples/settings/`) | `hr`, standard | 0, 0 | 0, 0 |
| Business form (`examples/forms/`) | `enterprise`, standard | 0, 0 | 0, 0 |
| Login (`examples/login/`) | `enterprise`, standard | 0, 0 | 0, 0 |
| Mobile booking, two steps (`examples/mobile/`) | `beauty` + LINE layer | 0, 0 | 0 errors; 1 warning per viewport: white on LINE green, the documented brand exception |

Three variants were also rendered clean: the data table as `enterprise` at standard density, the dashboard at `large`, the login as `automotive` at `large`.

| Criterion | Result | Evidence and limit |
| --- | --- | --- |
| Visual consistency | Met | All seven pages use the same 179 component classes and 149 tokens; no page declares a color, font size, radius or shadow of its own (static audit: 0 literal colors) |
| Japanese business suitability | Met, by review | Natural です・ます copy, 必須 / 任意 marks, 様, `YYYY/MM/DD`, 24-hour time, yen without decimals, postal-code-first address order. Reviewed by the authoring session, not by a native-speaking designer |
| Information density | Met | The compact table shows ten two-line customer rows with toolbar and bulk bar at 1440×900; the dashboard shows four figures, five action items, five notices and the start of the day's table without scrolling |
| Typography | Met | Noto Sans with Noto Sans JP, 12px floor (0 `a11y/small-text`, 0 `render/small-text`), 20px page titles, tabular figures in every numeric column |
| Alignment | Met, by review | Numeric columns right-aligned, action lists on a shared subgrid, equal-height cards per row. Judged on the screenshots in `assets/screenshots/examples/` |
| Responsive behavior | Met | No sideways scroll and no clipped text at four widths; tables become card lists, dialogs become sheets, the rail collapses below 1440px and gives way to bottom navigation below 768px |
| Accessibility | Partly verified | Measured: contrast, target size (44px on phones), labelled controls, alt text. Not done: screen reader, keyboard-only pass of every example, Safari and Firefox |
| Component reusability | Met | 144 of the 179 classes are used by the examples; page-specific CSS is 6 to 34 rules per page, all layout |
| Production readiness | Partly | The CSS and tokens are ready to copy. The examples are static HTML: no data loading, sorting and filtering are not wired, and no example is built in React, Tailwind, shadcn/ui or Ant Design. `assets/theme.ts` type-checks under `tsc --strict` but its adapters were not rendered in such a project |
| Similarity to the strongest source patterns | Met, by review | Dashboard: Ocean Links chrome with CarCare's figures-then-actions order. Table: Ocean Links' kit with CarCare's row stripe. Settings: WorkPulse shell. Mobile: Hikari's three-step booking with a sticky action bar |

The 35 classes that no example uses (week calendar and event blocks, tabs, drawer, option list, tag and toast variants, slot and day notes) were rendered once in an internal test page at 1280px and 390px; two defects found there were fixed. They have had less scrutiny than the rest.

### 8.2 With and without the skill

Two prompts were given to a fresh agent twice, once with the skill and once without: a monthly attendance approval screen for an HR product, and a LINE Mini App booking screen for a car workshop. Each output was graded on the same 13 checks: nine measured by the audit script, four judged by reading the page.

| Prompt | With the skill | Without the skill | Checks the run without the skill failed |
| --- | --- | --- | --- |
| HR attendance approval | 13 / 13 | 6 / 13 | 11px text; phone targets under 44px; six radius values; 20% of spacing off the grid; red used for the approved state; a hanko seal in vertical mincho lettering on approved rows; no company tokens |
| Workshop booking on LINE | 13 / 13 | 11 / 13 | 30% of spacing off the grid; no company tokens |

How to read this:

- **The runs without the skill were competent.** Both produced credible Japanese business UI with correct date formats, labelled statuses and no sideways scroll. The skill's contribution is conformance to this standard (profile palette, tokens, scales) and the removal of specific habits: decoration borrowed from Japanese stationery, red for a positive state, sub-12px badges.
- **One check cannot be passed without the skill.** "Colors come from the company standard" needs the tokens. Without it the scores are 12 / 12 against 6 / 12 and 11 / 12.
- **One run per cell.** No repetition, so no variance estimate.
- **Not an independent grading.** The session that wrote the skill also wrote the checks and graded the pages.
- **The HR run with the skill overlapped with edits** to five skill files; the agent re-read them and reported that what it inlined still matched.
- **Cost.** The runs with the skill used about 2.4 times the tokens and twice the time of the one baseline for which both were recorded (248,503 tokens and 17 minutes against 103,911 and 9), because they render and audit before delivering.

The outputs, screenshots and gradings are in `japan-web-design-workspace/iteration-1/`, with a side-by-side page at `japan-web-design-workspace/review.html`.

Both runs with the skill also reported defects in the skill itself, and all of those were fixed afterwards: a disabled slot struck through its own reason; the day strip gave no scroll cue at 360px; component display rules overrode the `hidden` attribute; card mode chose the checkbox cell as the card title when the row used a row header; the audit exited 0 when its rendered checks could not run; and nine points where the documents were unclear or contradicted each other.

### 8.3 Not validated

- Whether the skill's description makes agents load it at the right moments. No trigger evaluation was run.
- Use on an existing codebase: the redesign path in `SKILL.md` (keep logic, migrate in slices) has not been exercised.
- Real devices, the LINE client, Safari, Firefox, screen readers and print.
