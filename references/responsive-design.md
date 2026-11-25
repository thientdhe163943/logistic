# Responsive design

Read this when a screen has to work on a tablet or a phone, when you add a breakpoint, or before you call a layout finished: it lists the breakpoints, what each pattern turns into, the touch and safe-area rules, and how to check for overflow.

Citations are `repo:path:line` (OL = Ocean Links, CC = CarCare, WP = WorkPulse, HK = Hikari Nail); screenshots are cited as `CC:24-home-mobile.png`; "measured" values come from each product's `metrics.json`.

**Contents:** [Breakpoints](#breakpoints) · [Redesign, do not shrink](#redesign-do-not-shrink) · [What each pattern becomes](#what-each-pattern-becomes) · [Container or media query](#container-or-media-query) · [Touch](#touch) · [Safe areas, viewport height and the keyboard](#safe-areas-viewport-height-and-the-keyboard) · [Overflow prevention](#overflow-prevention) · [Verify](#verify) · [Known defects](#known-defects-in-the-source-products)

## Breakpoints

| Token | Value | What changes there |
| --- | --- | --- |
| `--jw-breakpoint-sm` | 640px | Container width at which a form takes two columns |
| `--jw-breakpoint-md` | 768px | **The phone boundary.** Below it: bottom navigation, tables as card lists, dialogs and drawers as bottom sheets, stacked toolbars |
| `--jw-breakpoint-lg` | 1024px | Below it the settings list becomes a scroller, four KPI cards become 2 × 2, the week calendar becomes three days |
| `--jw-breakpoint-xl` | 1280px | Wide-content switch: a second column on detail pages; CarCare opens its schedule in week view from here (`CC:web/src/pages/SchedulePage.tsx:63`) |
| `--jw-breakpoint-2xl` | 1440px | The sidebar is expanded by default from here; below it the CSS shows the rail unless the user pinned it open (`CC:web/src/Layout.tsx:67`) |

- 768px is one boundary shared by CSS and script. CarCare's `useIsMobile(bp = 768)` listens to `(max-width: 767px)` (`CC:web/src/lib.ts:8-11`) and its stylesheets use the same number (`CC:DESIGN.md:171`). The other products each chose differently, 1024px in OL and 760, 820 and 980px in HK, which is why a standard value exists.
- Custom properties cannot be used in media queries, so components.css writes the literals: `max-width: 767.98px`, `1023.98px`. In Tailwind the `sm`–`2xl` screens of `tailwindTheme` carry the same values.
- Three thresholds live inside components and are not global breakpoints: 560px (`jw-dl` and `jw-setting-row` stack; CC does the same for its drawer, `CC:DESIGN.md:175`), 480px (the login card goes full-bleed) and the 640px container width of `jw-form-grid`.
- When a script must branch, use one hook around `matchMedia` and mount one variant, as OL does for its heavy pages (`OL:src/shared/hooks/use-media-query.ts:24-48`). Do not render both and hide one.

## Redesign, do not shrink

A phone layout is a different arrangement of the same task, not the desktop page at a smaller scale. CarCare states it as principle 5, every page has its own layout under 768px (`CC:DESIGN.md:19`), and renders phone screens from separate branches (`CC:web/src/Layout.tsx:169`, `CC:web/src/pages/SchedulePage.tsx:42-46`). The captures show the result:

- the customer table becomes cards with the name as the title (`CC:29-customers-mobile.png`);
- the three metric cards become compact rows with the number on the right (`CC:24-home-mobile.png`);
- the week board becomes a list of day summaries (`CC:27-schedule-week-mobile.png`), and the manager's dispatch board becomes a personal time grid that opens at the current time (`CC:25-schedule-day-mobile.png`);
- contact actions become a two-column button grid (`CC:30-customer-detail-mobile.png`);
- the shipment table becomes two columns of cards on a tablet and one on a phone (`OL:04-shipments-table-tablet.png`, `OL:04-shipments-table-mobile.png`).

Write the phone layout together with the desktop one. A layout added afterwards is always a squeezed copy.

## What each pattern becomes

| Pattern | 1024px and wider | 768–1023px | Under 768px | Source |
| --- | --- | --- | --- | --- |
| Navigation | Sidebar: expanded from 1440px, rail by default below | Rail by default | Bottom navigation (up to five) + full menu behind `その他` | `CC:web/src/Layout.tsx:169-207`, `CC:19-home-tablet.png` |
| Header | Title; branch, language, bell, account | Account name and language label hidden | Back chevron, title, two utilities; branch and language in the account menu | `CC:web/src/components/WorkshopHeader.tsx:78-80,110-117` |
| Table | All columns; sort buttons, selection column, bulk bar | Compact set: merged cells, icon actions | Card list (`data-cards="true"`): no header row, no selection column or bulk bar; sorting moves to a select | `CC:web/src/pages/TasksPage.tsx:133-201` |
| Dialog | Centred, 400 / 560 / 800px | Same | Full-width bottom sheet; actions pinned, only fields scroll | `CC:web/src/modalPhone.css:26-81`, `CC:28-new-reservation-modal-mobile.png` |
| Drawer | Right panel, 480px | Same | Bottom sheet, at most `90dvh` | `CC:web/src/pages/PhoneCalendar.tsx:319-322` |
| Form | Two columns from a 640px container | Decided by the container | One column; submit full width and first | `CC:web/src/workshop.css:315,330-334` |
| Toolbar | One row | Wraps to two rows | Stacked; search full width; filters in a sheet behind one button with a count | `CC:web/src/workshop.css:214-223`, `OL:src/pages/ShipmentsPage.tsx:711-725` |
| KPI grid | Four or three across (`data-cols`) | Four become 2 × 2; three stay | 2 × 2; three become one per row | `CC:web/src/pages/home.css:76-83` |
| Tabs | One row | Horizontal scroll | Horizontal scroll, selected tab scrolled into view | `WP:src/components/organization/org-page-tabs.tsx:20-84` |
| Segmented control | Segments | Segments | A native select when the options do not fit | `OL:src/features/dashboard/components/admin-dashboard-overview.tsx:335-352` |
| Settings | Section list beside the content | Horizontal scroller above the content | Same; rows stack under 560px | `WP:src/components/attendance/attendance-settings.tsx:237-240` |
| Calendar | Week | Three days | One day; the week as a list of day rows | `CC:web/src/pages/PhoneCalendar.tsx:589-614` |
| Definition list | Label column 7–10em | Same | Label over value under 560px | `CC:web/src/workshop.css:606-639` |
| Toast | Bottom right, 360px | Same | Full width above the bottom navigation | `OL:src/shared/components/feedback/notification-center.tsx:17` |
| Date picker | Popover | Popover | Native input, or a popup clamped to the viewport, or a bottom sheet | `CC:web/src/pickerPhone.css:7-10` |

## Container or media query

- **Media queries decide what the device changes**: navigation mode, dialog or sheet, table or cards, safe-area padding. These depend on the screen and the hand, not on where a component sits.
- **Container queries decide how a component fills its box**: the form grid, a toolbar, the inside of a card. A sidebar that collapses or a form opened in a dialog changes a component's width without changing the viewport, and a media query cannot see that.
- CarCare uses nine container queries for exactly this: the task, loaner, schedule and reports toolbars, the reservation form in two files, the home board twice and the alert card (`CC:web/src/workshop.css:219,315,372,425`, `CC:web/src/pages/home.css:76-85`, `CC:web/src/pages/reports.css:36`, `CC:web/src/components/newReservationModal.css:28`). HK has seven.
- In components.css `jw-form` is the query container (`container-type: inline-size`) and `jw-form-grid` switches at 640px. For your own containers, name them (`container: toolbar / inline-size`) so a nested container does not answer the query by accident.

## Touch

Touch rules follow the pointer, not the width: a tablet at 1180px and a touch laptop get them too.

- Under `@media (pointer: coarse)` the tokens change for compact and standard density: `--jw-size-control` and `--jw-size-control-sm` 44px, `--jw-size-control-lg` 48px, `--jw-size-row` 52px, body 16px, labels and cells 15px. `large` density already exceeds them.
- Every target is at least `--jw-size-tap-min` (44px): icon buttons, check rows, segmented items, slots, table and breadcrumb links. The label or row is the target, not the 18px glyph. In the mini app capture the smallest target is a 39px avatar button (HK, measured).
- Inputs, selects and textareas are 16px on touch, because iOS zooms the page when a focused field is smaller. Three products reached the same rule separately (`OL:src/shared/components/ui/fieldStyles.ts:10`, `WP:src/components/ui/input.tsx:11`, `HK:src/app/globals.css:2676-2687`).
- `touch-action: manipulation` on buttons, links, inputs and labels removes the double-tap delay (`CC:web/src/workshop.css:39`); it is in the base rules of components.css.
- Hover is never required. Anything shown on hover (row actions, tooltips, truncated text) is also reachable by tap or focus; put hover-only styling inside `@media (hover: hover)` on touch-first components (`CC:web/src/workshop.css:808-811`).
- Dragging on touch starts with a long press and ends with a confirmation; CarCare always confirms a move made by finger (`CC:web/src/pages/PhoneCalendar.tsx:238-242`).
- Do not disable zoom. WP sets `maximumScale: 1, userScalable: false` (`WP:src/app/layout.tsx:59-60`), which the audit reports as `a11y/zoom-disabled`.

## Safe areas, viewport height and the keyboard

- Set `viewport-fit=cover` in the viewport meta tag (`CC:web/index.html:5`); without it `env(safe-area-inset-*)` is zero.
- Add the insets where chrome meets an edge: the top inset on the phone header and the mini app header, the bottom inset on the bottom navigation, the sticky CTA and the dialog footer. components.css does this for each of those classes.
- Floor the top inset for sheets: `max(env(safe-area-inset-top), 24px)`. Some phones report zero while the status bar still overlays the page, so CarCare floors it (`CC:web/src/modalPhone.css:7-8`); `jw-dialog` uses the same expression for its phone height.
- Use `100dvh`, never `100vh`: `vh` is the tallest possible viewport, so the last row hides behind the browser bar. CC keeps `100vh` only as a fallback line (`CC:web/src/pages/login.css:14-15`).
- A sticky CTA is `position: sticky; bottom: 0` inside the scrolling column, as in Hikari's booking flow (`HK:src/components/salon/booking-view.tsx:543-564`), not a fixed bar with a hard-coded offset. Give the scroll container a `scroll-padding-bottom` equal to the bar so a focused field is not hidden behind it.
- Keep the keyboard closed where typing is not needed: pickers get a read-only input (21 call sites in CC, `CC:web/src/components/NewReservationModal.tsx:458-461`). In sheets only the body scrolls, with `overscroll-behavior: contain`, so the page behind does not move.
- Check short landscape. CarCare applies its sheet layout at `max-height: 500px` in landscape as well (`CC:web/src/modalPhone.css:15`), and HK folds its bottom navigation at `max-height: 560px` (`HK:src/components/staff/staff-portal-responsive.css:194-212`).
- A later rule can silently undo an inset: HK declares the top inset for its header, then a more specific rule replaces the padding (`HK:src/app/globals.css:985`, `HK:src/app/salon-ui.css:80-86`). Check the computed padding on a notched device profile.

## Overflow prevention

Every source product passes the page-level test (document `scrollWidth` equals the window width at all three viewports, measured) and still clips content inside its containers. Check both levels.

- Grid and flex children that hold text or tables get `min-width: 0`; grid tracks are `minmax(0, 1fr)`, never a bare `1fr`. HK's staff portal sets `min-width: 0` on every grid child for this reason (`HK:src/components/staff/staff-portal-responsive.css:5-28`).
- Fixed widths carry a guard: `width: min(100%, 360px)`, `minmax(min(100%, 200px), 1fr)`. Nothing has a fixed width above 360px without one (audit rule `overflow/fixed-width`).
- Never size with `100vw`: it includes the scrollbar. Use `100%`.
- Long unbroken strings (URLs, mail addresses, codes) wrap through `overflow-wrap: anywhere` on `body`; values that must stay whole use `jw-nowrap` and sit in a column wide enough for them; single-line cells use `jw-truncate`, which includes `min-width: 0`.
- A table lives in `jw-table-wrap`. If it can scroll sideways, the wrap is a labelled, focusable region and something shows that it scrolls: a sticky first column, or a column cut clearly in half rather than at a cell edge.
- Labels are sized for Japanese at the largest density and for the longest option; tab, stepper and table-header labels never wrap.
- Media scales with its container: `max-width: 100%; height: auto`. Charts read their container's size, not the window's (`OL:03-dashboard-full-mobile.png` shows a chart filling a third of its card).
- Do not hide the problem with `overflow-x: hidden` on `html` or `body` (`WP:src/app/globals.css:151-155`): the content is still cut off, and sticky positioning stops working inside.

## Verify

| Viewport | Stands for | Look for |
| --- | --- | --- |
| 1440×900 | Office laptop or monitor | Working set above the fold; sidebar expanded; no clipped last column |
| 820×1180 | Tablet, portrait, touch | Rail; compact tables; 44px targets; three-day calendar |
| 390×844 | Current phone | Bottom navigation, cards, sheets; nothing under the sticky bars |
| 360×740 | Smallest phones in use | Labels still on one line; grids still fit; the CTA does not cover the content |

- Run `node scripts/audit-design.mjs --url http://localhost:3000/customers --screenshots ./shots`. It renders all four viewports (1440, 820, 390 and 360px), saves the screenshots and reports `render/h-overflow`, `render/clipped-text`, `render/tap-target` and `render/small-text`.
- Hikari's captures at 360×740 show why the small width matters: no page overflow, but no time-slot row is visible before scrolling (`HK:07-miniapp-booking-datetime-small.png`, `HK:03-miniapp-home-small.png`). OL's own visual tests cover 320, 360 and 375px, including a named test for a narrow Japanese login (`OL:tests/visual/all-pages-accessibility.spec.ts:998-1069,1203`).
- Test with real Japanese content at its longest: a company name with `株式会社`, a full address, a seven-digit amount, a holiday name. Then repeat one pass in `large` density, which is a second responsive axis: CarCare scales control heights, column widths and calendar geometry with its text-size setting (`CC:web/src/components/WorkshopTable.tsx:16-25`).
- Open the screenshots and look at them. The audit finds what can be measured; clipped names, orphaned characters and uneven rows are found by reading the picture.

## Known defects in the source products

Cautionary examples; each is avoidable with the rules above.

| Screenshot | Defect | What the standard does |
| --- | --- | --- |
| `OL:04-shipments-table-desktop.png` | The table is 1617px wide in a 1086px container (measured); the last column is clipped at the edge with nothing to show that it scrolls | Column presets cut the default set to what fits; sticky first column; labelled scroll region |
| `OL:10-users-table-desktop.png` | At 1440px the user column truncates to `試験 …` and the login time to `10:2` while the ID and status columns have spare width | The identity column takes the flexible width; dates sit on `jw-nowrap` in a column sized for them |
| `CC:04-schedule-week-desktop.png` | The week board is 220 + 7 × 160 = 1340px in a 1088px container (measured): five of seven days show and the sixth is cut mid-card | 112px day columns: 56 + 7 × 112 = 840px fits from 1024px; three days below that |
| `CC:22-customers-tablet.png` | The fourth column is cut at the edge, leaving coloured dots with no header | The compact column set at 1024px, cards under 768px |
| `WP:18-tasks-list-desktop.png` | A 1259px table in a 1110px box (measured); the last column shows only `26,` | The same as the first row of this table |
| `WP:28-attendance-team-tablet.png` | Narrow columns break headers one character per line: `出勤日` / `数`, `休` / `暇` | Table headers never wrap; drop or merge columns instead |
| `OL:05-shipment-detail-mobile.png` | One tab label wraps (`基本情` / `報`), so the tab row is uneven | Tabs scroll sideways; labels never wrap |
| `HK:32-admin-appointments-calendar-mobile.png` | Two day columns fit at 390px and the status filter is cut off | One day under 768px; filters in a sheet |
| `HK:29-admin-dashboard-mobile.png` | A dark strip down the left edge: the shadow of a closed off-canvas drawer | A closed drawer is not rendered |
