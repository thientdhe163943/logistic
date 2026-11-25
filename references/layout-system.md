# Layout system

Read this when you lay out a screen: the app shell, where navigation goes, what a page contains and in which order, how wide content runs, which spacing token goes between which two things, and how dense an operational screen has to be.

Citations are `repo:path:line` (OL = Ocean Links, CC = CarCare, WP = WorkPulse, HK = Hikari Nail). "Measured" values come from the `metrics.json` captured with each product's rendered screenshots at 1440×900; screenshots are cited as `CC:04-schedule-week-desktop.png`. Component details are in `components.md`, phone behaviour in `responsive-design.md`.

**Contents:** [Shell grid](#shell-grid) · [Navigation model](#navigation-model) · [Sidebar behaviour](#sidebar-behaviour) · [Header](#header) · [Page anatomy](#page-anatomy) · [Content widths](#content-widths) · [Spacing rhythm](#spacing-rhythm) · [Grids](#grids) · [Density](#density) · [Alignment](#alignment) · [Z-index ladder](#z-index-ladder) · [Page templates](#page-templates)

## Shell grid

```text
┌──────────────┬──────────────────────────────────────────────┐
│ sidebar      │ header                    --jw-size-header   │
│ --jw-size-   ├──────────────────────────────────────────────┤
│ sidebar      │ main   minmax(0, 1fr)                        │
│ (sticky,     │   page = gutter │ content ≤ content-max │ gutter
│  100dvh)     │                                              │
└──────────────┴──────────────────────────────────────────────┘
```

`jw-app` is a grid of two columns and two rows. The document scrolls; the sidebar and header are sticky. Do not make `<main>` the scroll container: WorkPulse does (`WP:src/components/app/app-main.tsx:22`) and reserves a scrollbar gutter twice, so its document measures 1430px in a 1440px window and a blank strip shows beside dialogs (`WP:22-dialog-add-user-desktop.png`).

| Token | compact | standard | large | Touch (`pointer: coarse`) |
| --- | --- | --- | --- | --- |
| `--jw-size-sidebar` | 224px | 240px | 288px | same |
| `--jw-size-sidebar-collapsed` | 64px | 64px | 80px | same |
| `--jw-size-header` | 48px | 56px | 88px | same |
| `--jw-size-page-gutter` | 16px | 24px | 32px | 16px under 768px |
| `--jw-size-section-gap` | 16px | 24px | 24px | 16px under 768px |
| `--jw-size-control` | 32px | 36px | 48px | 44px |
| `--jw-size-row` | 36px | 44px | 64px | 52px |
| `--jw-size-bottom-nav` | 64px | 64px | 80px | same |
| Body text | 14px | 15px | 20px | 16px |

Why these values: the measured shells are 260px / 56px in WP, 288px / 80px in OL and 288px / 91px in CC, and the two 288px rails carry 18px and 20px navigation text. Standard density uses 14px navigation text, so 240px and 56px give the same proportions; `large` restores CarCare's numbers and wins over the LINE layer. `[data-jw-density="standard"]` is a selector of its own, so a nested region can return to standard inside a compact or large page. At 1440px the standard content area is 1440 − 240 − 2 × 24 = 1152px (measured: 1088px in OL and CC, 1160px in WP).

## Navigation model

| Pattern | Use it for | Evidence |
| --- | --- | --- |
| Sidebar, expanded or rail | Every signed-in staff product at 768px and wider | CC: nine flat destinations (`CC:web/src/Layout.tsx:36-47`); WP: four labelled groups (`WP:src/components/app/sidebar.tsx:66-106`) |
| Header only, no sidebar | Flows without persistent navigation: login, public booking, LINE Mini App, error pages | CC public booking: single 560px column under a 60px header (`CC:web/src/publicBooking.css:28-38`) |
| Top navigation bar as the main menu | Not used | HK's admin top bar wraps onto two rows at 820px (`HK:28-admin-dashboard-tablet.png`) and needs dropdown groups to fit its sections (`HK:src/app/globals.css:718-795`) |
| Bottom navigation | Phones under 768px: up to five destinations, the last may be `その他` | CC (`CC:web/src/Layout.tsx:179-190`), HK (`HK:src/components/salon/app-shell.tsx:81-100`) |
| Hamburger drawer alone | Not used as the only phone navigation | OL and WP hide every destination behind one tap (`WP:src/components/app/header.tsx:19-29`) |

A rail is not a different navigation: it is the same sidebar showing icons, so order, grouping and the current-page mark stay identical when it expands.

## Sidebar behaviour

| Viewport | State | How |
| --- | --- | --- |
| 1440px and wider | Expanded by default | `jw-app`; `data-collapsed="true"` collapses it |
| 768–1439px | Rail by default; the user may pin it open | A media query in components.css collapses it unless `data-collapsed="false"` |
| Under 768px | Hidden; bottom navigation instead | Media query, whatever the attribute says |

A script is needed only to remember the user's choice and write the attribute.

- The threshold is CarCare's: `SIDEBAR_AUTO_COLLAPSE_BELOW = 1440`, and an expansion made below it lasts until the viewport crosses the threshold again (`CC:web/src/Layout.tsx:67,126`, `CC:DESIGN.md:172`).
- Remember the pinned choice per user. CarCare stores it in `localStorage` (`CC:web/src/Layout.tsx:128-133`); WorkPulse stores a cookie and reads it on the server, so the first paint already has the right width (`WP:src/components/app/sidebar.tsx:32`). Prefer the cookie in server-rendered apps.
- In the rail, labels are visually hidden and remain the link names; add `title` to each item (`CC:web/src/Layout.tsx:154`). The collapse button carries `aria-expanded` and `aria-controls` (`CC:web/src/Layout.tsx:217`).
- A width transition is optional: at most `--jw-duration-base`, none under reduced motion (WP uses 200ms with `motion-reduce:transition-none`).

## Header

Order, left to right: page or section title; then, pushed right, branch or store switcher → language → notifications → account menu. A global search, when the product has one, sits before the branch switcher (WP places it first on the right, `WP:src/components/app/header.tsx:31-35`).

- The title is on the left and is the only large text in the header: `--jw-font-size-heading` (18px), one line with ellipsis (CC and OL both put the page title in the header: `CC:web/src/components/ui.tsx:47`, `OL:src/app/layouts/components/AppShell.tsx:692-705`).
- Show the branch switcher only to users with more than one branch (`CC:web/src/components/WorkshopHeader.tsx:46-53`).
- Notifications show a count capped at `99+`; the account menu holds profile, password, display settings and logout, with logout last (`CC:web/src/components/WorkshopHeader.tsx:89-125`).
- The header is opaque `--jw-color-header-bg` with a 1px bottom border, sticky at `--jw-z-header`; its icon buttons inherit the header colour, so they stay legible on the ink bar of the `logistics` profile. No blur (WP's `backdrop-blur-md` is rejected).
- When width runs out, drop text before controls: account name and language label first (CC does so at 1200px, `CC:web/src/components/workshopHeader.css:75-90`); under 768px the branch and language controls move into the account menu.

## Page anatomy

In this order, each part only when it has content:

1. **Breadcrumb**, only when the page is three or more levels deep. None of the three shell products has a real trail: OL renders a single-item one (`OL:src/app/layouts/components/AppShell.tsx:692-704`), WP uses a back link (`WP:src/components/task-detail/task-detail-view.tsx:59-64`), CC has one in its console only. For two levels use a back link.
2. **Page header**: title, optional one-line description, and one primary action on the right (`WP:src/components/shared/page-header.tsx:11-18`). A list or dashboard that is itself a navigation destination may leave it out and let the header title be the `<h1>`; either way a page has exactly one `<h1>`.
3. **Toolbar**: search, filters, view options (inside the table card on list pages).
4. **Content**: cards, table, form or board.
5. **Pagination**, attached to the table it controls.

The top of the content always starts `--jw-space-6` (24px) below the header. OL's pages differ, about 70px on the users list against 16px on shipments (`OL:10-users-table-desktop.png`, `OL:04-shipments-table-desktop.png`), because each page overrides the shell padding with its own negative margins (`OL:src/pages/ShipmentsPage.tsx:560`). Use `jw-page` and `jw-page--wide` and never re-pad per page.

## Content widths

| Width | Token | Use |
| --- | --- | --- |
| 1440px | `--jw-size-content-max` | Default page (`jw-page`): dashboards, detail and settings pages |
| 720px | `--jw-size-form-max` | Forms and form-like settings sections (`jw-form`) |
| No cap | `jw-page--wide` | Tables, boards and calendars, which gain from every pixel |
| 480px | `--jw-size-miniapp-max`, `--jw-size-drawer` | Mini app column; detail drawer |
| 400 / 560 / 800px | `--jw-size-dialog-sm`, `--jw-size-dialog`, `--jw-size-dialog-lg` | Confirmation; form dialog; wide dialog |

The repos cap content at 1840px (CC, `CC:web/src/workshop.css:99-103`), 1680px (OL, `OL:src/app/layouts/MainLayout.tsx:155`) and 1600px (WP, `WP:src/components/app/app-main.tsx:23`), all sized for larger type; CC already limits form panels to 720px (`CC:web/src/workshop.css:573-601`). Prose blocks such as empty-state text stay under 32em so a Japanese line does not run across a wide card.

## Spacing rhythm

Everything sits on the 4px grid (`CC:DESIGN.md:136`). Spacing grows with distance in the hierarchy, so related things are visibly closer than unrelated ones: 6 < 8 < 12 < 16 < 20 < 24.

| Between | Token | Standard |
| --- | --- | --- |
| Label and its field; field and its help or error | `--jw-space-1-5` | 6px |
| Icon and label in a button, chip or status | `--jw-space-1-5` | 6px |
| Checkbox and its label; adjacent buttons; toolbar rows | `--jw-space-2` | 8px |
| Icon and label in a navigation item; toolbar items | `--jw-space-3` | 12px |
| Fields in a form; KPI cards; card padding | `--jw-space-4` | 16px |
| Field groups (`jw-fieldset`); options in a `jw-check-group`; dialog body padding | `--jw-space-5` | 20px |
| Page sections; page top padding | `--jw-size-section-gap`, `--jw-space-6` | 24px |
| Page side padding | `--jw-size-page-gutter` | 24px |
| Page bottom padding | `--jw-space-12` | 48px |
| Table cell padding | `--jw-size-cell-y` × `--jw-size-cell-x` | 12 × 16px |
| Card header and footer; toolbar; pagination | `--jw-space-3` × `--jw-space-4` | 12 × 16px |

`--jw-space-0-5` (2px) is for optical nudges and item-to-item gaps inside one control group only. Similar screens share the same inset: CC's tasks table starts 8px from the card edge and its customers table 16px (`CC:13-tasks-desktop.png`, `CC:09-customers-desktop.png`), which reads as a mistake.

## Grids

- **Auto-fit for a variable number of cards.** `repeat(auto-fit, minmax(min(100%, Npx), 1fr))`, CarCare's pattern (`CC:web/src/workshop.css:162,260,311`); it needs no breakpoints. `jw-kpi-grid` uses N = 200px by default.
- **Fixed columns when the count is known**, so the last row is never an orphan: `jw-kpi-grid[data-cols="4"]` runs four across, then 2 × 2 under 1024px (auto-fit would leave 3 + 1 on a tablet); `data-cols="3"` runs three across, then one per row under 768px. WP shows the orphan: five tiles in a two-column grid (`WP:28-attendance-team-tablet.png`).
- **Every track is `minmax(0, 1fr)`**, never a bare `1fr`, so long content shrinks instead of widening the grid.
- **Forms: two columns from a 640px container.** `jw-form` is a query container and `jw-form-grid` switches at 640px of its own width; `is-full` spans both columns. CarCare does the same so a form adapts inside a dialog or beside a collapsed sidebar (`CC:web/src/components/newReservationModal.css:28`, `CC:web/src/workshop.css:315`).
- **Main plus side column** on detail pages: two thirds and one third from 1280px, stacked below (`WP:src/components/task-detail/task-detail-view.tsx:102-103`). No class exists; write `grid-template-columns: minmax(0, 2fr) minmax(0, 1fr)` with a `--jw-size-section-gap` gap.
- **Settings**: `200px minmax(0, 1fr)` (`jw-settings`).

## Density

Operational screens are tools, so the working set is visible at 1440×900 without scrolling.

| Screen at 1440×900 | Visible without scrolling |
| --- | --- |
| Dashboard | KPI row (about 115px), an attention list of five rows, and the first rows of the main table |
| List | Toolbar, table header, a full page of rows and the pagination |
| Calendar | Toolbar, legend and the whole working day or week in the board's own scroll region |
| Form | Title, the first field group and the start of the next; actions follow the last field |

Rows per screen for a list page (header, 24px top padding, toolbar, table header, rows, pagination), derived from the tokens:

| Density | Row | Rows visible | With a page header above |
| --- | --- | --- | --- |
| compact | 36px | 18 | 17 |
| standard | 44px | 15 | 13 |
| large | 64px | 9 | 8 |

For comparison, the source products show eight rows of 61px at the same size (`OL:04-shipments-table-desktop.png`, `WP:11-users-table-desktop.png`), and CarCare's rows measure 94px at its 20px base.

- No hero whitespace: no banner, greeting block or illustration above the working set. Blank bands found in the repos: 70px above a filter row (`OL:10-users-table-desktop.png`), an empty lower third while the timeline is clipped (`CC:05-schedule-day-desktop.png`), a 230px blank beside the clock card (`WP:04-attendance-clock-desktop.png`).
- Density comes from the density attribute, not from smaller text: 12px stays the floor. HK's table combines 70px rows with 12px text, low density and low legibility at once (`HK:src/app/globals.css:8908-8927`).
- On phones, fixed chrome is the 56px header plus the 64px bottom navigation. A sticky action bar replaces the navigation; it is never added to it. HK's booking screen spends 228 of 844px on fixed chrome (measured), CC's phone calendar about 475px (`CC:25-schedule-day-mobile.png`).

## Alignment

- **Numbers right-aligned and tabular** (`is-num`, `jw-num`), with their header right-aligned too; units and currency marks do not break the column (`WP:src/components/attendance/team-month.tsx:138-180`).
- **Text and labels left-aligned.** Centre only single short items: slot times, stepper labels, empty states.
- **One left edge per column.** Values in stacked cards start at the same x. Counter-examples: vehicle cards that shift every later field one column when one is missing (`CC:12-customer-detail-fullpage-desktop.png`), a review screen whose value column starts at a different x in each card (`CC:35-booking-step4-review-mobile.png`), action links at different x positions from row to row (`CC:13-tasks-desktop.png`).
- **Icons centred on the first text line.** Single-line controls use `align-items: center`; multi-line blocks (`jw-alert`, `jw-toast`) use `flex-start` with an icon as tall as the line. Icon sizes are 16, 20 and 24px only.
- **Equal card heights in a row.** The grid stretches them; if one card then stands mostly empty (`WP:02-dashboard-desktop.png`, `HK:18-staff-overview-desktop.png`), the cards do not belong in one row.
- **No nested cards.** A table sits flush in its card (`jw-card__body--flush`); sections inside a card are separated by 1px rules (`jw-setting-row`, `jw-dl`), not by inner boxes.
- **Dates, amounts and codes do not wrap** (`jw-nowrap`, `is-code`); action columns are right-aligned and as narrow as their content (`is-action`).
- **One control height per row.** Buttons, inputs and selects on one line share `--jw-size-control`; HK puts a 38px button beside a 44px one (`HK:36-admin-sales-desktop.png`).

## Z-index ladder

| Token | Value | Layer |
| --- | --- | --- |
| `--jw-z-base` | 0 | Page content |
| `--jw-z-sticky` | 10 | Sticky table headers and first columns, calendar headers |
| `--jw-z-bottom-nav` | 40 | Bottom navigation, sticky CTA |
| `--jw-z-header` | 50 | App header, mini app header |
| `--jw-z-sidebar` | 60 | Sidebar |
| `--jw-z-dropdown` | 100 | Menus, select popups, date pickers |
| `--jw-z-drawer` | 200 | Drawers |
| `--jw-z-modal` | 300 | Scrim and dialogs |
| `--jw-z-toast` | 400 | Toasts |
| `--jw-z-tooltip` | 500 | Tooltips, skip link |

Use only these tokens. The repos show why: `z-index: 999` for a full-screen board (`CC:web/src/workshop.css:466`), `z-[200]` and `z-30` side by side in OL, 1000 for a modal in HK. Every sticky layer needs an opaque background, or scrolled content shows through it.

## Page templates

| Page | Structure |
| --- | --- |
| Dashboard | `jw-page` → `jw-kpi-grid` → attention `jw-card` (items that need action, each a link) → main `jw-card` with a table |
| List | `jw-page jw-page--wide` → one `jw-card`: `jw-toolbar` → `jw-bulkbar` (while rows are selected) → `jw-table-wrap` → `jw-pagination`; a row opens a drawer or a detail page |
| Detail | `jw-page` → back link or breadcrumb → `jw-page-header` (name, status, one primary action) → summary `jw-card` with `jw-dl` → `jw-tabs` → panels |
| Form | `jw-page` → `jw-page-header` → `jw-form` of `jw-fieldset`s → `jw-form-actions` |
| Settings | `jw-page` → `jw-page-header` → `jw-settings`: section list + `jw-card` sections of `jw-setting-row`s |
| Calendar | `jw-page jw-page--wide` → toolbar (period, view, filter, primary action) → legend → `jw-cal` in a scroll region filling the rest of the height |
| Login | `jw-login` → `jw-login__card`: brand, title, error, fields, primary button, help |
| Mini app step | `jw-miniapp` → `jw-miniapp__header` → `jw-stepper` → one question → `jw-sticky-cta` with the selection and one button named after the next action |
