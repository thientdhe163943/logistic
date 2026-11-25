Read this when a screen looks generic or AI-generated, when reviewing someone else's design, or before copying a pattern from one of the four source products.

Contents: [Part A: generic AI interface tells](#part-a-generic-ai-interface-tells) (17) · [Part B: patterns rejected from the source repositories](#part-b-patterns-rejected-from-the-source-repositories) (12) · [Self-check](#self-check-does-this-look-designed-by-an-experienced-japanese-product-team)

A generic interface is recognisable because its choices have no reason: a gradient because a gradient is available, a pill because the template had one. Each tell below fails a Japanese business user in a specific way, and each has a replacement. "Caught by" names the rule in `scripts/audit-design.mjs`; "visual review" means only a rendered screen shows it (`references/quality-checklist.md`, Part 2). Screenshots are under `assets/screenshots/`.

## Part A: generic AI interface tells

### 1. Excessive gradients
- **Why it fails.** A gradient lowers text contrast unevenly, bands on low-quality panels and marks the screen as a consumer template. It carries no information.
- **Instead.** Flat `--jw-color-surface`, `--jw-color-action` and `--jw-color-accent-soft`; hierarchy from borders, weight and position.
- **Caught by.** `decor/gradients` (more than 3 gradient declarations).
- **In the repositories.** 101 gradients in Hikari, including every membership card (HK:src/app/globals.css:506-510); the three-stop green clock card and the sky KPI card in WorkPulse (WP:src/components/attendance/my-attendance.tsx:227; WP:src/components/dashboard/kpi-cards.tsx:271,282); the gradient submit button Ocean Links' own guide forbids (OL:src/pages/RegisterPage.tsx:613).

### 2. Glassmorphism
- **Why it fails.** Text scrolling under a translucent bar loses contrast, and `backdrop-filter` costs frames on older office PCs and low-end Android webviews.
- **Instead.** Opaque `--jw-color-header-bg` with a 1px `--jw-color-header-border`; an opaque `jw-sticky-cta` and `jw-bottom-nav`.
- **Caught by.** `decor/glass` (more than 2 backdrop blurs).
- **In the repositories.** Glass header and glass tab bar in Hikari, 17 `backdrop-filter` declarations (HK:src/app/salon-ui.css:80-86); the frosted header in WorkPulse (WP:src/components/app/header.tsx:17).

### 3. Over-rounded cards and buttons
- **Why it fails.** Large radii waste the corners of dense cells, and a 20px card beside a 6px input shows that nobody chose either.
- **Instead.** `--jw-radius-md` (`6px`) for every control and card, `--jw-radius-sm` (`4px`) for tags and table containers, `--jw-radius-lg` (`10px`) for dialogs, `--jw-radius-2xl` (`16px`) as the ceiling for sheet corners.
- **Caught by.** `radius/over-rounded` (20px and above, `rounded-3xl`, `rounded-4xl`), `radius/sprawl` (more than 5 distinct radii).
- **In the repositories.** 91 distinct radii in Hikari, every integer from 5 to 22px plus asymmetric "leaf" corners (HK:src/app/salon-ui.css:222,238,250) and 22 to 26px admin cards (HK:src/components/admin/admin-login.module.css:1-27). WorkPulse is the counter-example: a written radius scale and no `rounded-3xl` anywhere (WP:CONVENTIONS.md:53).

### 4. Hero-scale whitespace in operational dashboards
- **Why it fails.** The operator opens the screen to see the working set. Padding sized for a marketing page pushes it below the fold on a 1440×900 office monitor.
- **Instead.** `jw-page` with `--jw-size-page-gutter` (`24px`) and `--jw-size-section-gap` (`24px`); KPI row, then the attention list, then the table. Use `compact` for consoles.
- **Caught by.** Visual review (density).
- **In the repositories.** WorkPulse stretches cards to equal height, leaving the lower part of a dashboard card empty and about 230px blank beside the clock (`workpulseAsia/02-dashboard-desktop.png`, `04-attendance-clock-desktop.png`). Ocean Links' users page has about 70px of empty space above its filter row, the shipments page 16px (`oceanlinks-frontend/10-users-table-desktop.png`, `04-shipments-table-desktop.png`).

### 5. Giant headings
- **Why it fails.** A page title is orientation. At 40px a Japanese title costs more than a table row and still says only 顧客一覧 (customer list).
- **Instead.** `--jw-font-size-title` (`1.25rem`) for the page title, `--jw-font-size-display` (`1.5rem`) only on login and completion screens, `--jw-font-size-figure` (`1.75rem`) for KPI numbers. Hierarchy comes from weight and position.
- **Caught by.** `type/giant-heading` (40px and above, `text-5xl` and up), `type/size-sprawl` (more than 9 sizes).
- **In the repositories.** A 60px KPI number in WorkPulse (WP:src/components/dashboard/kpi-cards.tsx:271,282); `text-5xl` to `text-9xl` defined up to 130px in Ocean Links (OL:tailwind.config.ts:16-30). CarCare's 50px home figure (CC:web/src/pages/home.css:8) is deliberate for a workshop wall, and the `large` density still caps it at 40px.

### 6. Decoration without purpose
- **Why it fails.** Every element that is not data, a label or a control competes with the data. Japanese business users read ornament in a tool as a lack of seriousness.
- **Instead.** Remove it. What remains as decoration is the brand mark, a 1px rule and an icon that names an action.
- **Caught by.** Visual review; `decor/gradients`, `decor/glass` and `decor/animation-count` catch part of it.
- **In the repositories.** Hikari stacks a radial-gradient canvas, SVG noise and a giant watermark kanji (HK:src/app/salon-ui.css:14-29,53-61). WorkPulse puts blurred blobs, a sparkle eyebrow and a carousel in its chat, and a different pastel icon square on each stat card (WP:src/components/chat/chat-shell.tsx:131-143; WP:src/components/attendance/my-attendance.tsx:408-429).

### 7. Badge and colored-background overuse
- **Why it fails.** When every row carries a tinted badge, none of them flags anything. The normal case should be quiet so the exception is visible.
- **Instead.** Plain text for the normal state; `jw-status` (shape and label, no container) for a state; `jw-tag` only for exceptions; `tr.is-overdue` for urgency.
- **Caught by.** `color/random-accents` when the tints use many hues; otherwise visual review.
- **In the repositories.** Good: Ocean Links prints 通常 (normal) priority as plain text and gives only exceptions a chip (OL:src/features/shipments/components/shipment-table.tsx:596-609); CarCare flattens pills to text inside tables (CC:web/src/workshop.css:187). Bad: WorkPulse stacks several pastel pills on one attendance record (WP:src/components/attendance/my-attendance.tsx:538-577).

### 8. Random accent colors
- **Why it fails.** Color stops meaning anything, and red loses its job of saying "wrong".
- **Instead.** One `--jw-color-accent`, plus danger, warning and success used small; other distinctions by shape and label (`references/colors.md`).
- **Caught by.** `color/random-accents` (more than 4 saturated hue families), `color/sprawl` (more than 12 literal colors), `color/near-duplicate`.
- **In the repositories.** The audit counts 11 hue families in WorkPulse, 6 in CarCare and Hikari, 5 in Ocean Links. CarCare colors phone-calendar chips by service type in amber, teal and purple against its own rule (CC:web/src/pages/phoneCalendar.css:4-10; CC:DESIGN.md:310).

### 9. Uneven card heights
- **Why it fails.** Ragged rows break scanning, and the usual fix, stretching every card to the tallest, leaves blank panels.
- **Instead.** `jw-kpi-grid` with the same three lines in every `jw-kpi` (label, value, meta); cards in one row share height only when their content is comparable; a short panel goes in a column, not beside a tall one.
- **Caught by.** Visual review (cards).
- **In the repositories.** WorkPulse's stretched cards (tell 4); customer rows in CarCare jump between 94 and 148px as names wrap (`CarCare/09-customers-desktop.png`); rows in Hikari's customer table are 39 or 58px depending on whether the code wraps (`hikari-nail-line-miniapp/33-admin-customers-desktop.png`).

### 10. Nested cards
- **Why it fails.** A border inside a border doubles the padding, narrows the content and hides which level a heading belongs to.
- **Instead.** One `jw-card` per region. Inside it, group with a `jw-fieldset` legend, a `--jw-color-border-subtle` divider or a `--jw-color-surface-muted` well.
- **Caught by.** Visual review (cards).
- **In the repositories.** Not recorded as a measured defect in the four analyses; the rule comes from the audit's manual list.

### 11. Pill overuse
- **Why it fails.** A full radius means "person" (avatar) or "toggle" (switch, filter chip). On buttons and status labels it reads as a chat app and wastes width around Japanese text.
- **Instead.** `--jw-radius-full` only on `jw-avatar`, `jw-switch` and `jw-chip`; status is `jw-status` or a `jw-tag` at `--jw-radius-sm`.
- **Caught by.** `radius/pill-overuse` (more than 12 pills and more than 15% of radius declarations).
- **In the repositories.** The audit counts 353 fully rounded shapes in WorkPulse (96% of its radius declarations) and 185 in Ocean Links (59%). CarCare uses 3px for its pills (CC:DESIGN.md:149).

### 12. Icons misaligned with text
- **Why it fails.** An icon two pixels off the text's center line makes every row of a list look slightly wrong, which is the kind of imprecision this audience notices.
- **Instead.** `jw-icon` (`--jw-size-icon`, `20px`) and `jw-icon-sm` (`16px`) inside an `inline-flex` parent with `align-items: center` and a `--jw-space-1-5` (`6px`) gap; one icon set, one stroke weight.
- **Caught by.** Visual review (alignment).
- **In the repositories.** CarCare mixes three icon sets, hand-drawn header SVGs with their own stroke and an emoji used as an icon (CC:web/src/components/WorkshopHeader.tsx:10-25; CC:web/src/components/ui.tsx:74). Hikari uses ten icon sizes between 12 and 24px with no scale (lucide `size` props across `HK:src/components`).

### 13. Unbalanced spacing
- **Why it fails.** Uneven gaps suggest groupings that do not exist, and the eye spends effort on them.
- **Instead.** The 4px grid `--jw-space-*`; one page gutter, one section gap, `--jw-space-4` (`16px`) inside cards; less space inside a group than between groups.
- **Caught by.** `spacing/off-grid`, `spacing/inconsistent` (more than 20% of values off the grid).
- **In the repositories.** Hikari uses every integer from 2 to 20px: a 13px KPI gap, a 17px column gap, 19px panel padding (HK:src/app/globals.css:902,915,916). Ocean Links pages undo the shell padding with negative margins (OL:src/pages/ShipmentsPage.tsx:560; OL:src/pages/AdminUsersPage.tsx:513).

### 14. Unnecessary animation
- **Why it fails.** On a tool used all day, entrance animations make every navigation wait, and they stutter on shared hardware.
- **Instead.** `--jw-duration-fast` for hover and press, `--jw-duration-base` for dropdowns and dialogs, `--jw-duration-slow` for drawers and sheets; loops only on `jw-skeleton` and `jw-spinner`; honor `prefers-reduced-motion`.
- **Caught by.** `decor/infinite-animation`, `decor/animation-count` (more than 6 keyframes), `decor/slow-transition` (over 400ms).
- **In the repositories.** A fade-and-rise on every customer page and 27 keyframe blocks in Hikari, `spin` declared four times (HK:src/app/globals.css:68-69); a 2.6-second splash and a page animation that ignores reduced motion in WorkPulse (WP:src/components/app/app-splash.tsx:6-7; WP:src/app/globals.css:388-400).

### 15. Landing-page layouts inside business apps
- **Why it fails.** Hero, feature cards and a call to action sell a product. A signed-in user came to do a task and needs the list or the form.
- **Instead.** `jw-app` shell, `jw-page-header` (title and the one primary action), toolbar, then table or form. Login is a single `jw-login` card on the canvas.
- **Caught by.** `type/giant-heading` for the symptoms; otherwise visual review.
- **In the repositories.** WorkPulse's login: a stock-style tower photo, three gradient types, a gold accent used nowhere else (WP:src/app/(auth)/login/page.tsx:58-190). Hikari renders its mini app on desktop as a fake phone beside a marketing column (HK:src/app/salon-ui.css:71-79). CarCare's login card combines a photo, a gradient and a 48px-blur shadow (CC:web/src/pages/login.css:31,40).

### 16. Horizontal overflow
- **Why it fails.** Sideways scrolling on a phone hides the action column; a wide table cut at the edge with no cue hides data the user does not know exists.
- **Instead.** `min-width: 0` on grid and flex children, `jw-table-wrap` or `data-cards="true"` for tables, `jw-truncate` with a tooltip, `max-width: min(100%, …)` instead of fixed widths, never `100vw`.
- **Caught by.** `render/h-overflow` (error), `render/clipped-text`; statically `overflow/fixed-width`, `overflow/min-width`, `overflow/100vw`, `overflow/nowrap`, `overflow/table-no-wrapper`, `responsive/fixed-grid`.
- **In the repositories.** None of the four overflows the document, but inner regions are cut without a cue: a 1617px table in a 1086px container (`oceanlinks-frontend/04-shipments-table-desktop.png`), a week board showing five of seven days (`CarCare/04-schedule-week-desktop.png`), a month grid with `minWidth: 1400` (CC:web/src/pages/SchedulePage.tsx:393).

### 17. Arbitrary component dimensions
- **Why it fails.** A 38px button beside a 44px one, or a 317px panel, shows that sizes were typed until the screenshot looked right. The next screen will differ.
- **Instead.** Heights from `--jw-size-control-sm`, `--jw-size-control`, `--jw-size-control-lg`; widths from the grid or from `--jw-size-dialog*`, `--jw-size-drawer`, `--jw-size-form-max`.
- **Caught by.** `overflow/fixed-width` (360px and above without a guard), `type/size-sprawl`, `radius/sprawl`; otherwise visual review.
- **In the repositories.** 4,278 arbitrary Tailwind values in Ocean Links, 741 of them distinct (counted across `OL:src`); 53 and 54px controls with a 7px radius on WorkPulse's login only (WP:src/app/(auth)/login/login-form.tsx:145-327); per-modal magic heights in CarCare (CC:web/src/pages/customers.css:101,144).

## Part B: patterns rejected from the source repositories

These exist in production code that works. Do not carry them into a new product.

| Rejected pattern | Where | Replacement |
| --- | --- | --- |
| Global CSS that remaps font-size classes upward, so `text-[11px]` renders at 13px and again larger on wide monitors | OL:src/shared/styles/tailwind.css:119-173,471-515 | Legible sizes in tokens; `data-jw-density` scales them |
| A 9,846-line global stylesheet patched by override files, 532 `!important`, 724 selectors declared more than once | HK:src/app/globals.css:9388-9477; HK:src/app/readability.css:4-22 | Tokens and one class per component; `css/important-overuse` |
| Text under 12px | HK:src/app/salon-ui.css:65,231,233; WP:src/components/app/sidebar.tsx:201,345; CC:web/src/components/workshopHeader.css:44 | `--jw-font-size-caption` is the floor; `a11y/small-text` |
| Gradients, glass headers, decorative blobs, a phone bezel on desktop | HK:src/app/salon-ui.css:14-29,71-86 | Flat surfaces; `jw-miniapp` centered at `--jw-size-miniapp-max` |
| A login page outside the system: hex colors, gradients, a stock photo | WP:src/app/(auth)/login/page.tsx:58-190 | `jw-login` built from the same tokens as the app |
| Rainbow status utilities: a hue per status, priority, role and grade | WP:src/lib/constants.ts:27-134 | Five semantic states through `jw-status`; shape and label first |
| Four confirm-dialog implementations plus `window.confirm` | OL:src/shared/components/common/ConfirmDialog.tsx:45-49; OL:src/features/users/components/confirm-dialog.tsx:37-71; WP:src/components/attendance/record-edit-dialog.tsx:94 | One `jw-dialog--sm` whose buttons name the action, as in キャンセルを確定 / 予約をそのままにする (confirm cancellation / keep the booking; HK:src/components/salon/mypage-view.tsx:375-399) |
| Raw `<button>` in place of the shared component: 376 against 34, because the shared `sm` size is not smaller | OL:src/shared/components/ui/buttonVariants.ts:14-17,20-22 | `jw-btn` with `--sm`, `--lg`, `--ghost`; add a variant before writing a one-off |
| Negative letter-spacing on Japanese headings | CC:web/src/components/workshopHeader.css:14; HK:src/app/salon-ui.css:67,214; OL:design-systems/ocean-links/tokens.css:47 | `--jw-letter-spacing-normal`; `type/letter-spacing` |
| Non-Japanese date formats and time zones | WP:src/lib/format.ts:17-27; HK:src/components/admin/admin-calendar.tsx:85-89 | `YYYY/MM/DD`, 24-hour, `Asia/Tokyo`; `l10n/us-date-format`, `l10n/implicit-locale` |
| Restaurant vocabulary in a salon POS: テーブル, 伝票, 持ち帰り (table, slip, take-away) | HK:src/components/admin/pos/admin-pos-workspace.tsx:212,986,1063; HK:src/components/admin/pos/pos-order-panel.tsx:105 | One glossary per domain (`references/design-profiles.md`) |
| A display serif for headings: Latin-only in one product, Mincho or Georgia in another | OL:design-systems/ocean-links/tokens.css:39; HK:src/app/salon-ui.css:43 | `--jw-font-sans` for every heading; weight sets the hierarchy |

## Self-check: does this look designed by an experienced Japanese product team?

Answer from a real render at 1440, 820 and 390px. Ten times "yes" passes; any "no" names what to fix.

1. Can you name the one primary action within a second, and is it the only filled button in the view?
2. Is everything red actually an error, overdue, a conflict, a destructive action, a 必須 mark or a Sunday or holiday?
3. With the colors removed, can every status still be told apart by its label and shape?
4. Does the working set, the first eight table rows or the whole form section, fit in 1440×900 without scrolling?
5. Is all Japanese text 12px or larger, with no label clipped, broken mid-word or left with one character on its own line?
6. Do numbers, dates and codes line up down their columns, with dates as `YYYY/MM/DD` and times in 24-hour form?
7. Are the controls in each row the same height and radius, with icons on the center line of their text?
8. Does every gradient, shadow, tint, badge and animation on the screen carry information, so that none could be deleted without loss?
9. At 390px, is there no sideways scroll, is every target at least 44px, and is the primary action within reach of the thumb?
10. Does the Japanese read as written by a colleague: consistent terms (保存 / キャンセル / 削除, save / cancel / delete), です・ます throughout, buttons that name the action, messages that say what happens next?
