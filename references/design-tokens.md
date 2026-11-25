Read this when wiring the tokens into a project, looking up a token's value or origin, or adding a token. Contents: [1 How it works](#1-how-the-system-works) · [2 Layers](#2-layers-and-attributes) · [3 Token tables](#3-token-tables) · [4 Density, touch, platform](#4-density-touch-and-platform-overrides) · [5 Framework wiring](#5-framework-wiring) · [6 Changing a token](#6-adding-or-changing-a-token)
## 1. How the system works
- `assets/tokens.json` is the only place a value is written. Each leaf has `$value`, usually a `$description`, and `$extensions.source`: where the value comes from as `repo:path:line` (OL, CC, WP, HK), or `derived:` plus the reason when it was computed here.
- `node scripts/build-tokens.mjs` generates `assets/tokens.css` (CSS custom properties) and `assets/theme.ts` (the same values for TypeScript, with Tailwind, shadcn/ui and Ant Design adapters). Never edit the two generated files: the next build overwrites them. Run `node scripts/build-tokens.mjs --check` in CI; it exits 1 when they are out of date.
- One source matters because CarCare kept each color twice, in CSS and in the antd theme object: a change needed both files, and `var()` fallbacks had already drifted (CC:DESIGN.md:328, CC:web/src/workshop.css:478).
- Names are `--jw-<group>-<name>` (`--jw-color-accent`, `--jw-size-control`) and state the role, never the appearance: CarCare's `--navy` is blue, and its `--green` and `--yellow` resolve to blue (CC:web/src/workshop.css:3,14-15). The TypeScript keys are the same names without `--jw-`.
## 2. Layers and attributes
| Layer | Selector | What it changes |
| --- | --- | --- |
| Base | `:root` | Every token: profile `enterprise`, density `standard` |
| Density | `[data-jw-density="compact"]`, `[data-jw-density="large"]` | Font sizes, control and row heights, cell padding, chrome sizes (section 4) |
| Touch | `@media (pointer: coarse)` on `:root`, `compact`, `standard` | 44px controls, 52px rows, 16px body. Automatic; `large` is already above it |
| Profile | `[data-jw-profile="logistics"]`, `"hr"`, `"automotive"`, `"beauty"` | Colors, plus radius and shadow in `beauty`. `enterprise` and `crm` add nothing (`references/design-profiles.md`) |
| Platform | `[data-jw-platform="line"]` | LINE colors, 48px controls, 16px gutter, 16px body |
- Later layers override earlier ones and only reassign base token names, so component CSS never changes: `<html lang="ja" data-jw-profile="hr" data-jw-density="compact">`. Put the attributes on `<html>`: dialogs, dropdowns and toasts render in portals outside a nested scope, and CarCare had to inject an overlay class into every antd popup to carry its scoped tokens (CC:web/src/Layout.tsx:171).
- A region may set its own density in either direction: `<section data-jw-density="compact">` around a table on a `standard` page, or `standard` inside a compact console. Every density, `standard` included, has its own selector. `large` is declared last, so it also wins over the phone sizes of the platform layer.
## 3. Token tables
Value and source are copied from `tokens.json` by script. A source marked **derived** was computed for this standard; the Use column or the source text gives the reason. `rem` sizes show their pixel value at a 16px root. <!-- gen:tokens -->
### color
| Token | Value | Use | Source |
| --- | --- | --- | --- |
| `--jw-color-canvas` | `#f4f7f9` | Page background. Cool paper, never pure white, so white cards and tables read as surfaces without shadows. | OL:design-systems/ocean-links/tokens.css:15; CC:web/src/workshop.css:7; CC:web/src/workshopTheme.ts:14 |
| `--jw-color-surface` | `#ffffff` | Cards, tables, forms, header. | OL:design-systems/ocean-links/tokens.css:16 |
| `--jw-color-surface-muted` | `#eef3f7` | Wells, segmented-control tracks, read-only fields, hover on white. | OL:design-systems/ocean-links/tokens.css:17; CC:web/src/workshop.css:8 (#edf4f8, merged: the two differ by one step) |
| `--jw-color-text` | `#17345a` | Body text. Navy ink, 12.5:1 on white. Pure black is not used. | OL:design-systems/ocean-links/tokens.css:20; CC:web/src/workshop.css:11 (#16385e, merged) |
| `--jw-color-text-secondary` | `#3d5674` | Form labels, secondary values. 7.5:1 on white. | OL:design-systems/ocean-links/tokens.css:21 |
| `--jw-color-text-muted` | `#496382` | Captions, timestamps, helper text. 5.8:1 on canvas. Chosen over OL #5f6f82 (4.8:1) because muted text is usually 12–13px Japanese. | CC:web/src/workshop.css:12; CC:web/src/workshopTheme.ts:13 |
| `--jw-color-text-subtle` | `#5f6f82` | Placeholders and disabled-looking hints. 5.1:1 on white only; do not use on canvas or tinted backgrounds. | OL:design-systems/ocean-links/tokens.css:22 |
| `--jw-color-text-disabled` | `#8494a6` | Disabled control labels (exempt from contrast rules, still legible at 3.1:1). | **derived:** navy-grey at 3:1 on white; CC uses #8a97a6 for the cancelled stripe (web/src/workshop.css) |
| `--jw-color-text-inverse` | `#ffffff` | Text on ink, accent and danger fills. | OL:design-systems/ocean-links/tokens.css:23 |
| `--jw-color-border` | `#d6e1ec` | Card, table and divider lines. Solid hex instead of OL's rgba(11,36,71,.12) so the line looks the same on white, canvas and tinted rows. | CC:web/src/workshop.css:10 |
| `--jw-color-border-subtle` | `#e1e9f1` | Row separators inside a bordered container. | CC:web/src/workshopTheme.ts:16 |
| `--jw-color-border-strong` | `#c7d5e4` | Secondary button outline, emphasized dividers. | CC:web/src/workshopTheme.ts:15 |
| `--jw-color-border-control` | `#7e8d9f` | Input, select, checkbox and radio outlines. 3.4:1 on white and at least 3:1 on the canvas and muted surfaces (WCAG 1.4.11). The source repos draw inputs with #c7d5e4 (1.5:1), which disappears on low-quality office monitors. | **derived:** darkened from CC:web/src/workshopTheme.ts:15 to reach 3:1 |
| `--jw-color-brand` | `#0b2447` | Identity color: logo lockup, top bar, display headings. | OL:design-systems/ocean-links/tokens.css:18 |
| `--jw-color-action` | `#0b2447` | Primary button fill. Ink, not the accent: one filled button per view. | OL:design-systems/ocean-links/DESIGN.md:35; OL:design-systems/ocean-links/tokens.css:18 |
| `--jw-color-action-hover` | `#081a34` | Primary button hover and pressed. | OL:design-systems/ocean-links/tokens.css:19 |
| `--jw-color-on-action` | `#ffffff` | Label and icon on the action fill. | OL:design-systems/ocean-links/tokens.css:23 |
| `--jw-color-accent` | `#0c5ba8` | The one chromatic accent: links, selected states, active nav, focus, in-progress. Identical in OL and CC. | OL:design-systems/ocean-links/tokens.css:24; CC:web/src/workshop.css:3; CC:web/src/workshopTheme.ts:9 |
| `--jw-color-accent-hover` | `#0a4c8c` | Link and ghost-button hover. | OL:design-systems/ocean-links/tokens.css:25 |
| `--jw-color-accent-soft` | `#e7f1fa` | Selected row, active nav on light chrome, info wash. Identical in OL and CC. | OL:design-systems/ocean-links/tokens.css:26; CC:web/src/workshop.css:5 |
| `--jw-color-on-accent` | `#ffffff` | Text on accent fills (checked box, active event block). | CC:web/src/workshopTheme.ts:50 |
| `--jw-color-focus` | `#0c5ba8` | Focus ring. White on dark chrome. | OL:design-systems/ocean-links/tokens.css:78; CC:web/src/workshop.css:41 |
| `--jw-color-danger` | `#b42318` | Errors, overdue, conflicts, destructive actions. Nothing else is red. | OL:design-systems/ocean-links/tokens.css:34; CC:web/src/workshop.css:16 (#b42320, merged) |
| `--jw-color-danger-soft` | `#fdecea` | Invalid field and danger alert background. | OL:design-systems/ocean-links/tokens.css:35; CC:DESIGN.md:78 |
| `--jw-color-warning` | `#b45309` | Soft warnings: due soon, reminder, unassigned. Icons, stripes and borders. | CC:DESIGN.md:75 |
| `--jw-color-warning-strong` | `#92400e` | Warning text on warning-soft (6.5:1). | CC:DESIGN.md:75 |
| `--jw-color-warning-soft` | `#fff4e0` | Warning alert and tag background. | CC:DESIGN.md:256 |
| `--jw-color-warning-border` | `#d97706` | Warning alert border, warning status diamond, toast stripe. | CC:DESIGN.md:256 |
| `--jw-color-success` | `#2f7d4f` | Completed. Used as a stripe, check icon or text, never as a large fill. OL and CC both map antd/shadcn 'success' to the accent; this green is CC's deliberate exception for 完了. | CC:DESIGN.md:73 |
| `--jw-color-success-strong` | `#256a41` | Success text on success-soft. | **derived:** #2f7d4f darkened to reach 4.5:1 on success-soft |
| `--jw-color-success-soft` | `#e8f3ec` | Success alert and tag background. | **derived:** 10% tint of success; HK uses #dfe9e1 (src/app/globals.css:16) |
| `--jw-color-neutral` | `#8494a6` | Inactive, delivered, cancelled: stripe and icon color. Same value as text-disabled. | CC:DESIGN.md:90 (#8a97a6, merged) |
| `--jw-color-neutral-soft` | `#eef1f4` | Cancelled or inactive block background. | CC:DESIGN.md:90 |
| `--jw-color-saturday` | `#0c5ba8` | Saturday in calendars and day strips. The Japanese calendar convention is blue Saturdays and red Sundays and public holidays; this stays blue in every profile. | CC:web/src/pages/phoneCalendar.css:103; CC:web/src/publicBooking.css:127 |
| `--jw-color-holiday` | `#b42318` | Sunday and public holidays in calendars and day strips: the one sanctioned use of red that is not a problem state. | CC:web/src/pages/phoneCalendar.css:102; CC:web/src/workshop.css:551 |
| `--jw-color-line` | `#06c755` | LINE login, add-friend and share buttons only. Never the product's primary color. | LINE brand color; HK:src/components/salon/customer-auth.module.css:94 |
| `--jw-color-on-line` | `#ffffff` | White on LINE green is 2.3:1; LINE's own buttons use it. Keep the label bold and at least 16px. | LINE brand color |
| `--jw-color-scrim` | `rgba(11, 36, 71, 0.45)` | Modal backdrop. Navy-tinted like every shadow; antd's default is black at the same alpha. | **derived:** ink at antd's 0.45 mask alpha |
| `--jw-color-header-bg` | `#ffffff` | App header background. | CC:web/src/styles.css:35 |
| `--jw-color-header-fg` | `#17345a` | App header text and icons. | CC:web/src/workshop.css:11 |
| `--jw-color-header-border` | `#d6e1ec` | App header bottom line. | CC:web/src/styles.css:35 |
| `--jw-color-sidebar-bg` | `#ffffff` | Default chrome is light: a white rail on the paper canvas, separated by a border. | WP:src/app/globals.css:87 (light sidebar, #f4f6f8) |
| `--jw-color-sidebar-fg` | `#3d5674` | Sidebar item text. | OL:design-systems/ocean-links/tokens.css:21 |
| `--jw-color-sidebar-fg-muted` | `#496382` | Sidebar group labels. | CC:web/src/workshop.css:12 |
| `--jw-color-sidebar-hover` | `#eef3f7` | Sidebar item hover. | OL:design-systems/ocean-links/tokens.css:17 |
| `--jw-color-sidebar-active-bg` | `#e7f1fa` | Current sidebar item background. | OL:design-systems/ocean-links/tokens.css:26 |
| `--jw-color-sidebar-active-fg` | `#0c5ba8` | Current sidebar item text, sidebar brand name. | OL:design-systems/ocean-links/tokens.css:24 |
| `--jw-color-sidebar-border` | `#d6e1ec` | Sidebar edge and dividers. | CC:web/src/workshop.css:10 |
| `--jw-color-table-header-bg` | `#eef3f7` | Same value as surface-muted: CarCare's #edf4f8 is one step away and was merged. | OL:design-systems/ocean-links/tokens.css:17; CC:web/src/workshopTheme.ts:51 (#edf4f8, merged) |
| `--jw-color-table-header-fg` | `#405e80` | 6:1 on the header background. | CC:web/src/workshopTheme.ts:51 |
| `--jw-color-row-hover` | `#f3f8fc` | Table row hover. | CC:web/src/workshopTheme.ts:51 |
| `--jw-color-row-selected` | `#e7f1fa` | Selected table row. | OL:design-systems/ocean-links/DESIGN.md:19 |
| `--jw-color-chart-1` | `#0c5ba8` | Chart series 1 (the accent). | OL:design-systems/ocean-links/tokens.css:24 |
| `--jw-color-chart-2` | `#009392` | Chart series 2. | WP:src/app/globals.css:78 (oklch(0.6 0.104 194)) |
| `--jw-color-chart-3` | `#d97706` | Chart series 3. | CC:DESIGN.md:256 |
| `--jw-color-chart-4` | `#64748b` | Chart series 4. | WP:src/app/globals.css:80 (oklch(0.554 0.041 257)) |
| `--jw-color-chart-5` | `#5b9bd5` | Chart series 5. | CC:DESIGN.md:77 |
### font
| Token | Value | Use | Source |
| --- | --- | --- | --- |
| `--jw-font-sans` | `'Noto Sans Variable', 'Noto Sans', 'Noto Sans JP Variable', 'Noto Sans JP', 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Yu Gothic UI', 'Yu Gothic', Meiryo, sans-serif` | Latin and digits first from Noto Sans, Japanese from Noto Sans JP of the same family, so stroke weight matches inside mixed strings such as 2026年11月24日. System Japanese fonts follow for the first paint and for offline use. | CC:web/src/typography.css:8; OL:design-systems/ocean-links/tokens.css:41 |
| `--jw-font-mono` | `'IBM Plex Mono', 'Noto Sans Mono', ui-monospace, SFMono-Regular, Menlo, monospace` | Codes that must not be misread: tracking numbers, B/L and container numbers, corporate numbers. | OL:design-systems/ocean-links/tokens.css:44 |
### font-size
| Token | Value | Use | Source |
| --- | --- | --- | --- |
| `--jw-font-size-caption` | `0.75rem` (12px) | 12px. The floor: nothing Japanese is set smaller. | OL:design-systems/ocean-links/tokens.css:57 |
| `--jw-font-size-small` | `0.8125rem` (13px) | 13px. Helper text, dense table meta. | OL:design-systems/ocean-links/tokens.css:58 |
| `--jw-font-size-label` | `0.875rem` (14px) | 14px. Form labels, buttons, navigation, table cells. | OL:design-systems/ocean-links/tokens.css:60 |
| `--jw-font-size-body` | `0.9375rem` (15px) | 15px. Default reading size on desktop. | OL:design-systems/ocean-links/tokens.css:59 |
| `--jw-font-size-body-lg` | `1rem` (16px) | 16px. Mobile body, every input on touch devices (stops iOS zoom), card titles. | OL:design-systems/ocean-links/tokens.css:61; CC:DESIGN.md:284 |
| `--jw-font-size-heading` | `1.125rem` (18px) | 18px. Section headings. | **derived:** the step between OL 16px and 20px; CC section heading is body+4 (DESIGN.md:119) |
| `--jw-font-size-title` | `1.25rem` (20px) | 20px. Page title. The largest text on an operational screen apart from KPI figures. | OL:design-systems/ocean-links/tokens.css:62 |
| `--jw-font-size-display` | `1.5rem` (24px) | 24px. Login headline, completion screens. | CC:DESIGN.md:119 (section heading at the 20px base) |
| `--jw-font-size-figure` | `1.75rem` (28px) | 28px. KPI numbers. | **derived:** CC sets home figures at body+30 (DESIGN.md:121); scaled to the 15px base and capped |
| `--jw-font-size-cell` | `0.875rem` (14px) | Table cell text; changes with density. | OL:design-systems/ocean-links/tokens.css:60 |
### font-weight
| Token | Value | Use | Source |
| --- | --- | --- | --- |
| `--jw-font-weight-regular` | `400` | Body text, table cells, values. | CC:DESIGN.md:123 |
| `--jw-font-weight-medium` | `500` | Labels, navigation, tabs, buttons. | CC:DESIGN.md:123 |
| `--jw-font-weight-semibold` | `600` | Section headings, table primary column, emphasis. | CC:DESIGN.md:123 |
| `--jw-font-weight-bold` | `700` | Page title and KPI figures only. | CC:DESIGN.md:123 |
### line-height
| Token | Value | Use | Source |
| --- | --- | --- | --- |
| `--jw-line-height-tight` | `1.25` | KPI figures and single-line titles. | **derived:** OL display leading is 1.08 for a Latin serif (tokens.css:48); Japanese needs more |
| `--jw-line-height-snug` | `1.4` | Table cells, buttons, navigation, multi-line labels. | CC:web/src/workshop.css:62 |
| `--jw-line-height-body` | `1.6` | Japanese body text. | CC:web/src/workshop.css:33; CC:DESIGN.md:127 |
| `--jw-line-height-relaxed` | `1.7` | Long-form Japanese: notices, terms, help. | OL:src/shared/styles/tailwind.css:104 |
### letter-spacing
| Token | Value | Use | Source |
| --- | --- | --- | --- |
| `--jw-letter-spacing-normal` | `0` | Japanese text is set solid. No negative tracking. | CC:web/src/workshop.css:50 |
| `--jw-letter-spacing-wide` | `0.04em` | Short headings in consumer screens. | HK:src/app/globals.css:73 |
### space
| Token | Value | Use | Source |
| --- | --- | --- | --- |
| `--jw-space-0` | `0` | Reset. | CC:DESIGN.md:136 |
| `--jw-space-1` | `4px` | Tight gaps: breadcrumb, tab row, label stacks. | CC:DESIGN.md:136 |
| `--jw-space-2` | `8px` | Default gap between sibling controls. | CC:DESIGN.md:136; OL:design-systems/ocean-links/DESIGN.md:49 |
| `--jw-space-3` | `12px` | Input padding, card header padding. | CC:DESIGN.md:136 |
| `--jw-space-4` | `16px` | Card padding, form field gap, phone page gutter. | CC:DESIGN.md:136 |
| `--jw-space-5` | `20px` | Form section gap, dialog body padding. | CC:DESIGN.md:136 |
| `--jw-space-6` | `24px` | Page top padding, scrim padding, large-button padding. | CC:DESIGN.md:136 |
| `--jw-space-8` | `32px` | Login card padding, room for an icon inside an input. | CC:DESIGN.md:136 |
| `--jw-space-10` | `40px` | Empty-state padding. | **derived:** 4px grid |
| `--jw-space-12` | `48px` | Page bottom padding. | OL:design-systems/ocean-links/DESIGN.md:49 |
| `--jw-space-16` | `64px` | Largest step; rarely needed in an operational screen. | **derived:** 4px grid |
| `--jw-space-0-5` | `2px` | Half-step for optical nudges only. | **derived:** half of the 4px unit |
| `--jw-space-1-5` | `6px` | Icon-to-label gap. | **derived:** half-step between 4 and 8 |
### radius
| Token | Value | Use | Source |
| --- | --- | --- | --- |
| `--jw-radius-sm` | `4px` | Tags, checkboxes, table containers, calendar event blocks. | OL:design-systems/ocean-links/tokens.css:52; CC:web/src/workshop.css:21 |
| `--jw-radius-md` | `6px` | Every control (button, input, select) and cards. One radius for controls so an input and the button beside it line up. | OL:design-systems/ocean-links/tokens.css:53; WP:src/app/globals.css:48 |
| `--jw-radius-lg` | `10px` | Dialogs, popovers, dropdown panels. | OL:design-systems/ocean-links/tokens.css:54; WP:src/app/globals.css:46 |
| `--jw-radius-xl` | `12px` | Full-width phone sheets and modals. | CC:DESIGN.md:149; WP:src/app/globals.css:46 |
| `--jw-radius-2xl` | `16px` | Top corners of bottom sheets. The ceiling. | CC:DESIGN.md:239 |
| `--jw-radius-full` | `9999px` | Avatars, switches, filter chips. Not for buttons or status labels. | OL:design-systems/ocean-links/tokens.css:55 |
### border-width
| Token | Value | Use | Source |
| --- | --- | --- | --- |
| `--jw-border-width-default` | `1px` | Every border and divider. | CC:DESIGN.md:17 |
| `--jw-border-width-strong` | `2px` | Focus ring, selected card, dashed provisional state. | CC:DESIGN.md:86 |
| `--jw-border-width-stripe` | `3px` | Left status stripe on rows and cards. | CC:DESIGN.md:217 |
### shadow
| Token | Value | Use | Source |
| --- | --- | --- | --- |
| `--jw-shadow-none` | `none` | Cards, tables, buttons. Separation comes from the 1px border. | CC:DESIGN.md:17; CC:web/src/workshopTheme.ts:48 |
| `--jw-shadow-sm` | `0 2px 8px rgba(11, 36, 71, 0.08)` | Hover on a draggable or clickable card, sticky bars over content. | CC:DESIGN.md:156 (alpha lowered from .14) |
| `--jw-shadow-md` | `0 8px 24px rgba(11, 36, 71, 0.08)` | Dropdowns, popovers, date pickers. | OL:design-systems/ocean-links/tokens.css:75 |
| `--jw-shadow-lg` | `0 24px 56px rgba(11, 36, 71, 0.16)` | Dialogs and drawers. | OL:design-systems/ocean-links/tokens.css:76 |
| `--jw-shadow-focus` | `0 0 0 2px #ffffff, 0 0 0 4px var(--jw-color-focus)` | Focus ring for controls that cannot take an outline. | OL:design-systems/ocean-links/tokens.css:78 |
### size
| Token | Value | Use | Source |
| --- | --- | --- | --- |
| `--jw-size-control-sm` | `32px` | Toolbar and in-table controls on desktop. | WP:src/components/ui/button.tsx (shadcn sm) |
| `--jw-size-control` | `36px` | Default button, input and select height. Changes with density. | WP:src/components/ui/button.tsx (shadcn default) |
| `--jw-size-control-lg` | `44px` | Primary form submit, login, anything on touch. | OL:design-systems/ocean-links/DESIGN.md:35; CC:DESIGN.md:147 |
| `--jw-size-tap-min` | `44px` | Minimum hit area on touch devices, including icon buttons. | CC:DESIGN.md:279; OL:design-systems/ocean-links/DESIGN.md:41 |
| `--jw-size-row` | `44px` | Minimum table row height. Changes with density. | **derived:** one 14px line at 1.4 plus 12px cell padding top and bottom |
| `--jw-size-cell-x` | `16px` | Table cell horizontal padding. Changes with density. | CC:DESIGN.md:144 |
| `--jw-size-cell-y` | `12px` | Table cell vertical padding. Changes with density. | CC:DESIGN.md:144 (compact tables) |
| `--jw-size-icon-sm` | `16px` | Icons inside inputs, tags and table cells. | OL:design-systems/ocean-links/tokens.css:63 |
| `--jw-size-icon` | `20px` | Default icon in buttons and navigation. | OL:design-systems/ocean-links/tokens.css:64 |
| `--jw-size-icon-lg` | `24px` | Bottom-navigation icons. | OL:design-systems/ocean-links/tokens.css:65 |
| `--jw-size-sidebar` | `240px` | Changes with density. | CC:web/src/platform/console.css:24; WP:src/components/app (260px rail); **derived:** CC workshop is 288px at a 20px base (web/src/workshop.css:22) |
| `--jw-size-sidebar-collapsed` | `64px` | Icon rail. Changes with density. | **derived:** CC is 80px at a 20px base (web/src/workshop.css:35) |
| `--jw-size-header` | `56px` | App header height. Changes with density. | CC:web/src/styles.css:35 |
| `--jw-size-bottom-nav` | `64px` | Excluding env(safe-area-inset-bottom). | HK:src/app/globals.css:61 (72px including padding) |
| `--jw-size-page-gutter` | `24px` | Horizontal page padding. 16px under 768px. | CC:DESIGN.md:140 |
| `--jw-size-section-gap` | `24px` | Gap between page sections. Changes with density. | CC:DESIGN.md:142 |
| `--jw-size-content-max` | `1440px` | Reading and form pages. Boards and tables may run full width. | OL:design-systems/ocean-links/tokens.css:82 |
| `--jw-size-form-max` | `720px` | Maximum form width. | CC:DESIGN.md:243 (two columns from 680px) |
| `--jw-size-dialog-sm` | `400px` | Confirmation dialog width. | **derived:** confirmation dialogs |
| `--jw-size-dialog` | `560px` | Default dialog width. | **derived:** antd default 520px, widened for Japanese label + field rows |
| `--jw-size-dialog-lg` | `800px` | Wide dialog (table or two-column form). | **derived** |
| `--jw-size-drawer` | `480px` | Detail drawer width. | **derived:** detail drawers; CC collapses its drawer to one column at 560px (DESIGN.md:175) |
| `--jw-size-miniapp-max` | `480px` | LINE Mini App column width on wide screens. | HK:src/app/globals.css:54 (475px) |
### breakpoint
| Token | Value | Use | Source |
| --- | --- | --- | --- |
| `--jw-breakpoint-sm` | `640px` | Large phones. | OL:tailwind.config.ts (Tailwind defaults) |
| `--jw-breakpoint-md` | `768px` | Phone / tablet boundary. Below it: bottom navigation, tables become cards, dialogs become sheets. | CC:DESIGN.md:171 |
| `--jw-breakpoint-lg` | `1024px` | Settings navigation and two-column pages stack below it. | OL:tailwind.config.ts (Tailwind defaults) |
| `--jw-breakpoint-xl` | `1280px` | Wide desktop layouts. | OL:tailwind.config.ts (Tailwind defaults) |
| `--jw-breakpoint-2xl` | `1440px` | Sidebar is expanded by default from here up. | CC:DESIGN.md:172 |
### duration
| Token | Value | Use | Source |
| --- | --- | --- | --- |
| `--jw-duration-fast` | `150ms` | Hover, press, color changes. | OL:design-systems/ocean-links/tokens.css:79; CC:DESIGN.md:270 |
| `--jw-duration-base` | `220ms` | Dropdowns, dialogs, accordion. | OL:design-systems/ocean-links/tokens.css:80 |
| `--jw-duration-slow` | `300ms` | Drawers and bottom sheets only. | HK:src/app/globals.css:68 |
### ease
| Token | Value | Use | Source |
| --- | --- | --- | --- |
| `--jw-ease-standard` | `cubic-bezier(0.2, 0, 0, 1)` | Default easing for state changes. | OL:design-systems/ocean-links/tokens.css:81 |
| `--jw-ease-out` | `cubic-bezier(0.23, 1, 0.32, 1)` | Entering sheets and drawers, press feedback. | CC:DESIGN.md:270 |
### z
| Token | Value | Use | Source |
| --- | --- | --- | --- |
| `--jw-z-base` | `0` | In-flow content. | **derived** |
| `--jw-z-sticky` | `10` | Sticky table headers and first columns. | **derived** |
| `--jw-z-bottom-nav` | `40` | Phone bottom navigation, sticky CTA. | HK:src/app/globals.css:61 |
| `--jw-z-header` | `50` | App header. | CC:web/src/styles.css:35 |
| `--jw-z-sidebar` | `60` | Sidebar. | **derived** |
| `--jw-z-dropdown` | `100` | Menus, popovers, date pickers. | **derived** |
| `--jw-z-drawer` | `200` | Detail drawer. | CC:DESIGN.md:257 |
| `--jw-z-modal` | `300` | Scrim and dialog. | **derived:** above the drawer; CarCare puts its version banner at 200 (DESIGN.md:257) |
| `--jw-z-toast` | `400` | Toasts, above dialogs. | **derived** |
| `--jw-z-tooltip` | `500` | Tooltips and the skip link. | **derived** |
## 4. Density, touch and platform overrides
"—" means the layer leaves the token at its `standard` value. Choose the density per product surface (`references/design-profiles.md`), not per component.
<!-- gen:density -->
| Token | `compact` | `standard` (base) | `large` | touch (`pointer: coarse`) | `data-jw-platform="line"` |
| --- | --- | --- | --- | --- | --- |
| `--jw-font-size-caption` | — | `0.75rem` (12px) | `1rem` (16px) | — | — |
| `--jw-font-size-small` | — | `0.8125rem` (13px) | `1.125rem` (18px) | — | — |
| `--jw-font-size-label` | — | `0.875rem` (14px) | `1.125rem` (18px) | `0.9375rem` (15px) | `0.9375rem` (15px) |
| `--jw-font-size-body` | `0.875rem` (14px) | `0.9375rem` (15px) | `1.25rem` (20px) | `1rem` (16px) | `1rem` (16px) |
| `--jw-font-size-body-lg` | — | `1rem` (16px) | `1.25rem` (20px) | — | — |
| `--jw-font-size-heading` | — | `1.125rem` (18px) | `1.5rem` (24px) | — | — |
| `--jw-font-size-title` | — | `1.25rem` (20px) | `1.75rem` (28px) | — | `1.25rem` (20px) |
| `--jw-font-size-display` | — | `1.5rem` (24px) | `2rem` (32px) | — | — |
| `--jw-font-size-figure` | — | `1.75rem` (28px) | `2.5rem` (40px) | — | — |
| `--jw-font-size-cell` | `0.8125rem` (13px) | `0.875rem` (14px) | `1.125rem` (18px) | `0.9375rem` (15px) | — |
| `--jw-size-control-sm` | — | `32px` | `44px` | `44px` | — |
| `--jw-size-control` | `32px` | `36px` | `48px` | `44px` | `48px` |
| `--jw-size-control-lg` | — | `44px` | `52px` | `48px` | `52px` |
| `--jw-size-row` | `36px` | `44px` | `64px` | `52px` | — |
| `--jw-size-cell-x` | `12px` | `16px` | `20px` | — | — |
| `--jw-size-cell-y` | `6px` | `12px` | `16px` | — | — |
| `--jw-size-icon-sm` | — | `16px` | `20px` | — | — |
| `--jw-size-icon` | — | `20px` | `24px` | — | — |
| `--jw-size-icon-lg` | — | `24px` | `28px` | — | — |
| `--jw-size-sidebar` | `224px` | `240px` | `288px` | — | — |
| `--jw-size-sidebar-collapsed` | — | `64px` | `80px` | — | — |
| `--jw-size-header` | `48px` | `56px` | `88px` | — | — |
| `--jw-size-bottom-nav` | — | `64px` | `80px` | — | — |
| `--jw-size-page-gutter` | `16px` | `24px` | `32px` | — | `16px` |
| `--jw-size-section-gap` | `16px` | `24px` | — | — | `24px` |
## 5. Framework wiring
Wire the tokens into the framework theme before writing the first screen, so the token is the shortest thing to type. Ocean Links left its tokens out of the Tailwind theme (OL:tailwind.config.ts:31-61), so every token use was an arbitrary value and a raw hex was just as short: 4,278 arbitrary values and 246 hex colors (`references/repository-analysis.md`). In plain CSS, load the fonts, `tokens.css`, then `components.css`; write `var(--jw-color-action)` in your own rules or use the classes: `<button class="jw-btn jw-btn--primary">保存</button>`.

**Tailwind 3 and Ant Design 5.** Import the adapters from `theme.ts`. `tailwindTheme` holds `var()` references, so the attributes switch profile and density at runtime; `antdTheme` holds resolved values because antd computes derived colors in JS.
```ts
import { tailwindTheme, antdTheme } from './theme'; import jaJP from 'antd/locale/ja_JP';
export default { content: ['./src/**/*.{ts,tsx}'], theme: { extend: tailwindTheme } };  // tailwind.config.ts → bg-surface text-ink border-line rounded-md h-control
<ConfigProvider locale={jaJP} theme={antdTheme('automotive', 'large')}>                 // buttons without shadow; success and warning stay distinct colors
```
**Tailwind 4.** Map the theme namespaces onto the variables. `inline` makes utilities read `--jw-*` directly, so a nested `data-jw-profile` still works; clearing a namespace first removes the stock values, so `bg-emerald-50`, `rounded-3xl` and `shadow-2xl` no longer compile.
```css
@import "tailwindcss"; @import "./tokens.css";
@theme inline { --color-*: initial; --radius-*: initial; --shadow-*: initial;
  --color-canvas: var(--jw-color-canvas); --color-surface: var(--jw-color-surface); --color-surface-muted: var(--jw-color-surface-muted); --color-ink: var(--jw-color-text); --color-ink-secondary: var(--jw-color-text-secondary); --color-ink-muted: var(--jw-color-text-muted); --color-ink-subtle: var(--jw-color-text-subtle); --color-ink-disabled: var(--jw-color-text-disabled); --color-ink-inverse: var(--jw-color-text-inverse);
  --color-line: var(--jw-color-border); --color-line-subtle: var(--jw-color-border-subtle); --color-line-strong: var(--jw-color-border-strong); --color-line-control: var(--jw-color-border-control); --color-brand: var(--jw-color-brand); --color-action: var(--jw-color-action); --color-action-hover: var(--jw-color-action-hover); --color-action-fg: var(--jw-color-on-action);
  --color-accent: var(--jw-color-accent); --color-accent-hover: var(--jw-color-accent-hover); --color-accent-soft: var(--jw-color-accent-soft); --color-accent-fg: var(--jw-color-on-accent); --color-focus: var(--jw-color-focus); --color-danger: var(--jw-color-danger); --color-danger-soft: var(--jw-color-danger-soft); --color-neutral: var(--jw-color-neutral); --color-neutral-soft: var(--jw-color-neutral-soft);
  --color-warning: var(--jw-color-warning); --color-warning-strong: var(--jw-color-warning-strong); --color-warning-soft: var(--jw-color-warning-soft); --color-warning-line: var(--jw-color-warning-border); --color-success: var(--jw-color-success); --color-success-strong: var(--jw-color-success-strong); --color-success-soft: var(--jw-color-success-soft);
  --color-sidebar: var(--jw-color-sidebar-bg); --color-sidebar-fg: var(--jw-color-sidebar-fg); --color-sidebar-active: var(--jw-color-sidebar-active-bg); --color-sidebar-active-fg: var(--jw-color-sidebar-active-fg); --color-sidebar-line: var(--jw-color-sidebar-border); --color-header: var(--jw-color-header-bg); --color-header-fg: var(--jw-color-header-fg);
  --color-table-head: var(--jw-color-table-header-bg); --color-table-head-fg: var(--jw-color-table-header-fg); --color-row-hover: var(--jw-color-row-hover); --color-row-selected: var(--jw-color-row-selected); --color-chart-1: var(--jw-color-chart-1); --color-chart-2: var(--jw-color-chart-2); --color-chart-3: var(--jw-color-chart-3); --color-chart-4: var(--jw-color-chart-4); --color-chart-5: var(--jw-color-chart-5);
  --radius-sm: var(--jw-radius-sm); --radius-md: var(--jw-radius-md); --radius-lg: var(--jw-radius-lg); --radius-xl: var(--jw-radius-xl); --radius-2xl: var(--jw-radius-2xl); --shadow-sm: var(--jw-shadow-sm); --shadow-md: var(--jw-shadow-md); --shadow-lg: var(--jw-shadow-lg); --font-sans: var(--jw-font-sans); --font-mono: var(--jw-font-mono);
  --text-caption: var(--jw-font-size-caption); --text-small: var(--jw-font-size-small); --text-label: var(--jw-font-size-label); --text-body: var(--jw-font-size-body); --text-body-lg: var(--jw-font-size-body-lg); --text-heading: var(--jw-font-size-heading); --text-title: var(--jw-font-size-title); --text-display: var(--jw-font-size-display); --text-figure: var(--jw-font-size-figure); --text-cell: var(--jw-font-size-cell);
  --text-body--line-height: var(--jw-line-height-body); --text-label--line-height: var(--jw-line-height-snug); --text-cell--line-height: var(--jw-line-height-snug); --text-title--line-height: var(--jw-line-height-tight);
  --spacing-control-sm: var(--jw-size-control-sm); --spacing-control: var(--jw-size-control); --spacing-control-lg: var(--jw-size-control-lg); --spacing-tap: var(--jw-size-tap-min); --spacing-row: var(--jw-size-row); --spacing-header: var(--jw-size-header); --spacing-bottom-nav: var(--jw-size-bottom-nav); --spacing-sidebar: var(--jw-size-sidebar); /* h-control, min-h-tap, w-sidebar … */
  --breakpoint-sm: 640px; --breakpoint-md: 768px; --breakpoint-lg: 1024px; --breakpoint-xl: 1280px; --breakpoint-2xl: 1440px; } /* literal: a media query cannot read a variable */
```
**shadcn/ui, and any existing project.** Point the variables the project already has at `--jw-*` in one place, ship that, then replace call sites file by file; renaming everything in one commit is how a migration stalls and leaves two palettes. `shadcnVariables(profile)` in `theme.ts` returns the same mapping as resolved values for a server-rendered `style` attribute.
```css
:root { --background: var(--jw-color-canvas); --foreground: var(--jw-color-text); --card: var(--jw-color-surface); --popover: var(--jw-color-surface); --primary: var(--jw-color-action); --primary-foreground: var(--jw-color-on-action);
  --secondary: var(--jw-color-surface-muted); --muted: var(--jw-color-surface-muted); --muted-foreground: var(--jw-color-text-muted); --accent: var(--jw-color-accent-soft); --accent-foreground: var(--jw-color-accent);
  --destructive: var(--jw-color-danger); --border: var(--jw-color-border); --input: var(--jw-color-border-control); --ring: var(--jw-color-focus); --radius: var(--jw-radius-md);
  --od-accent: var(--jw-color-accent); --od-ink: var(--jw-color-action); --navy: var(--jw-color-accent); } /* last line: a project's own names, here Ocean Links and CarCare */
```
- Generated shadcn components carry their own radius and shadow classes. WorkPulse writes a card as `rounded-xl border bg-card shadow-sm` (WP:CONVENTIONS.md:50); under this theme a card is `rounded-md border bg-surface` with no shadow, and a dialog stays `rounded-lg`.
- An app that already has an antd theme keeps its `ConfigProvider`: spread the standard first and the product's deliberate overrides after it, `const std = antdTheme(profile, density)`, then `theme={{ ...std, token: { ...std.token, ...productToken }, components: { ...std.components, ...productComponents } }}`. Delete product values that only restate antd defaults. For z-index in Tailwind 4 use the variable form, `z-(--jw-z-modal)`.
- antd cannot see `pointer: coarse`. On touch devices pass `'large'`, or merge the exported `touch` values into `token.controlHeight`, as CarCare's theme function does for phones (CC:web/src/workshopTheme.ts:6,40-42).
- After wiring, run `node scripts/audit-design.mjs src --tokens path/to/tokens.css`: each remaining literal that equals a token is reported with the variable to use.
## 6. Adding or changing a token
- Edit `tokens.json` only, then run the build. A new leaf needs `$value`, `$type`, a `$description` that states the use, and a `source`: a repository line, or `derived:` with the reason (contrast target, grid snap, merge of near-duplicates).
- Do not add a value within one step of an existing one; use the existing token or change it for everyone. The repositories show where the alternative leads: `#0c5ba8` beside `#0b5cab` as two "primary" blues (CC:web/src/workshop.css:3-4), and 180 spellings of one hairline color in Hikari's CSS (`references/repository-analysis.md`).
- Profiles, densities and the platform layer may only override names that exist in `base`; the build rejects an unknown name. Add a new role to `base` first, with its `enterprise` value. Check contrast for each text, action and accent pair you touch (`references/colors.md` lists the pairs), rebuild, and regenerate the tables in this file and in `colors.md`.
