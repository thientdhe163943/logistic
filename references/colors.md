Read this before any color decision: choosing a token, coloring a status, mapping an existing palette, theming shadcn/ui or Ant Design. Contents: [1 Rules](#1-rules) · [2 Roles](#2-color-roles) · [3 Brand, action, accent](#3-brand-action-and-accent) · [4 Profile palettes](#4-profile-palettes) · [5 Source palettes](#5-from-the-source-palettes-to-the-tokens) · [6 LINE green](#6-line-green) · [7 Dark mode](#7-dark-mode) · [8 shadcn/ui and Ant Design](#8-shadcnui-and-ant-design)

## 1. Rules
1. **Paper, ink, one accent.** A screen is `--jw-color-canvas`, white `--jw-color-surface`, ink text and one chromatic hue, `--jw-color-accent`. A second hue for emphasis is a defect: Ocean Links ships four rival "primary" blues (`#0758b5`, `#0066ff`, `#0050cb`, `#1764e8`) although its own guide forbids mixing them (OL:design-systems/ocean-links/DESIGN.md:23,60), and WorkPulse uses orange for seven unrelated meanings (WP:src/components/app/sidebar.tsx:237, WP:src/lib/constants.ts:38,109,131).
2. **Red is reserved.** `--jw-color-danger` means an error, something overdue, a conflict or a destructive action, so that red always asks for attention (OL:design-systems/ocean-links/DESIGN.md:21, CC:DESIGN.md:16). It also fills the 必須 (required) mark. Calendars have their own two tokens, `--jw-color-holiday` for 日曜・祝日 (Sunday and public holidays) and `--jw-color-saturday` for 土曜 (Saturday): the Japanese calendar convention, kept the same in every profile (CC:web/src/pages/DispatchBoard.tsx:333-338).
3. **Success and warning are real colors, used small.** Use them as a stripe, dot, icon, or as `-strong` text on the `-soft` background of an alert or tag; never as a large fill or a colored row. CarCare collapsed antd's success and warning into blue, and then had to hand-color every real warning (CC:web/src/workshopTheme.ts:17-23, CC:web/src/workshop.css:667-671); WorkPulse went the other way, with pastel pills in eleven hues (WP:src/lib/constants.ts:27-134).
4. **Shape first, color second.** A status is a label plus a shape (`jw-status`: dot, check, ring, diamond, square; `jw-event`: dashed outline, solid fill, left stripe), and at most five semantic states exist: neutral, progress, done, warning, danger. It must survive a washed-out monitor and a monochrome printout (CC:DESIGN.md:18,84-90).
5. **Ink, never black.** Text is `--jw-color-text`; `#000` and near-black greys are not in the palette (OL:design-systems/ocean-links/DESIGN.md:17). Ocean Links' shared form field still hard-codes `#1c1b1b` (OL:src/shared/components/ui/FormField.tsx:46).
6. **Shadows and the scrim are tinted with the ink.** `--jw-shadow-sm/md/lg` and `--jw-color-scrim` use navy at low alpha (warm brown in `beauty`); a black shadow looks dirty on the paper canvas (OL:design-systems/ocean-links/tokens.css:75-76). Hikari mixes brown, black, slate and navy shadow tints (HK:src/app/globals.css:9405, HK:src/components/admin/pos/pos-workspace.module.css:39).
7. **No gradients as fills.** Surfaces, buttons and headers are flat. Rejected examples: the green three-stop clock card (WP:src/components/attendance/my-attendance.tsx:227), the gradient submit button that Ocean Links' own guide forbids (OL:src/pages/RegisterPage.tsx:613, OL:design-systems/ocean-links/DESIGN.md:61), 101 gradients in Hikari's CSS (for example HK:src/app/globals.css:506-510). `components.css` uses gradient syntax only to draw the select chevron and calendar hour lines.
8. **Five chart colors.** `--jw-color-chart-1` to `-5`, series 1 being the accent; group anything beyond five as その他 (other), and keep `--jw-color-danger` out of series colors. WorkPulse defines chart tokens and then draws its charts with literals (WP:src/app/globals.css:76-80, WP:src/components/calendar/workload-view.tsx:50-53).
9. **Text on a tint uses the strong variant.** `--jw-color-success` and `--jw-color-warning` on their own `-soft` backgrounds are 4.4:1 and 4.6:1; `-strong` gives 5.7:1 and 6.5:1. `--jw-color-text-subtle` is for placeholders on white only.
10. **Field outlines are visible.** Inputs, checkboxes and slots use `--jw-color-border-control`: 3.4:1 on white and 3:1 or more on the canvas and muted surfaces. The repositories draw them at 1.5:1 (CC:web/src/workshopTheme.ts:15), which fails WCAG 1.4.11 and disappears on low-quality office monitors.

## 2. Color roles
Base values (`enterprise`). Ratios are WCAG contrast, computed from the hex values by script; text needs 4.5:1, large text and control outlines 3:1.
<!-- gen:roles -->
| Token | Value | Role | Used by | Contrast |
| --- | --- | --- | --- | --- |
| `--jw-color-canvas` | `#f4f7f9` | Page background | `body`, `jw-miniapp` | — |
| `--jw-color-surface` | `#ffffff` | Cards, tables, forms, dialogs, toasts | `jw-card`, `jw-input`, `jw-dialog`, `jw-toast` | — |
| `--jw-color-surface-muted` | `#eef3f7` | Wells, read-only and disabled fields, default tag | `jw-segmented`, `jw-tag`, `jw-skeleton` | — |
| `--jw-color-text` | `#17345a` | Body text, values, headings | everywhere | 12.5:1 on surface; 11.7:1 on canvas |
| `--jw-color-text-secondary` | `#3d5674` | Form labels, secondary values, sidebar items | `jw-label`, `jw-status`, `jw-tag` | 7.5:1 on surface; 6.8:1 on surface-muted |
| `--jw-color-text-muted` | `#496382` | Captions, helper text, timestamps, column meta | `jw-help`, `jw-muted`, `jw-table__secondary` | 6.2:1 on surface; 5.8:1 on canvas |
| `--jw-color-text-subtle` | `#5f6f82` | Placeholders only | `::placeholder` | 5.1:1 on surface; 4.8:1 on canvas: do not use |
| `--jw-color-text-disabled` | `#8494a6` | Disabled labels, unavailable slots | `jw-btn`, `jw-slot` | 3.1:1 on surface, exempt |
| `--jw-color-text-inverse` | `#ffffff` | Text on ink, accent and danger fills | `jw-btn--danger-solid`, `jw-required` | 6.6:1 on danger |
| `--jw-color-border` | `#d6e1ec` | Card, table and divider lines | `jw-card`, `jw-dialog__header`, `jw-bottom-nav` | 1.3:1 on surface, decorative |
| `--jw-color-border-subtle` | `#e1e9f1` | Row separators inside a bordered container | `jw-table`, `jw-dl` | — |
| `--jw-color-border-strong` | `#c7d5e4` | Secondary button, chip and toast outline | `jw-btn`, `jw-chip`, `jw-toast` | 1.5:1 on surface, decorative: the label carries the button |
| `--jw-color-border-control` | `#7e8d9f` | Input, select, checkbox, radio, slot outline | `jw-input`, `jw-check`, `jw-slot`, `jw-switch` | 3.4:1 on surface; 3.1:1 on canvas; 3.0:1 on surface-muted |
| `--jw-color-brand` | `#0b2447` | Identity: logo lockup, login brand | `jw-login__brand` | 15.5:1 on surface |
| `--jw-color-action` | `#0b2447` | Primary button fill, selected slot and day | `jw-btn--primary`, `jw-slot`, `jw-day` | 15.5:1 for its white label |
| `--jw-color-action-hover` | `#081a34` | Primary button hover | `jw-btn--primary` | 17.4:1 for its white label |
| `--jw-color-on-action` | `#ffffff` | Label on the action fill | `jw-btn--primary` | — |
| `--jw-color-accent` | `#0c5ba8` | Links, selected and active states, in-progress | `a`, `jw-tab`, `jw-chip`, `jw-status--progress`, `jw-event` | 6.8:1 on surface; 6.3:1 on canvas; 6.0:1 on accent-soft |
| `--jw-color-accent-hover` | `#0a4c8c` | Link and ghost-button hover | `a:hover`, `jw-btn--ghost` | 8.7:1 on surface |
| `--jw-color-accent-soft` | `#e7f1fa` | Selected row, active nav, info alert wash | `jw-alert`, `jw-option`, `jw-avatar` | — |
| `--jw-color-on-accent` | `#ffffff` | Text on accent fills | `jw-event--active`, `jw-check` | 6.8:1 on accent |
| `--jw-color-focus` | `#0c5ba8` | Focus ring, 2px with 2px offset | `:focus-visible` | 6.8:1 on surface; 6.3:1 on canvas |
| `--jw-color-danger` | `#b42318` | Errors, overdue, conflicts, destructive actions | `jw-error`, `jw-btn--danger`, `is-overdue`, `is-conflict` | 6.6:1 on surface; 6.1:1 on canvas; 5.7:1 on danger-soft |
| `--jw-color-danger-soft` | `#fdecea` | Invalid field and danger alert background | `aria-invalid`, `jw-alert--danger` | — |
| `--jw-color-warning` | `#b45309` | Warning icons | `jw-alert--warning`, `jw-toast--warning` | 5.0:1 on surface; 4.6:1 on warning-soft |
| `--jw-color-warning-strong` | `#92400e` | Warning text on the soft background | `jw-alert--warning`, `jw-tag--warning` | 6.5:1 on warning-soft |
| `--jw-color-warning-soft` | `#fff4e0` | Warning alert and tag background | `jw-alert--warning` | — |
| `--jw-color-warning-border` | `#d97706` | Warning alert border, status diamond | `jw-alert--warning`, `jw-status--warning` | 3.2:1 on surface, non-text |
| `--jw-color-success` | `#2f7d4f` | Completed: stripe, check mark, icon | `jw-status--done`, `jw-event--done`, `jw-toast` | 5.0:1 on surface; 4.4:1 on success-soft: use `success-strong` |
| `--jw-color-success-strong` | `#256a41` | Success text on the soft background | `jw-tag--success` | 5.7:1 on success-soft |
| `--jw-color-success-soft` | `#e8f3ec` | Success alert and tag background | `jw-alert--success` | — |
| `--jw-color-neutral` | `#8494a6` | Inactive, delivered, cancelled: dot and stripe | `jw-status`, `jw-event--cancelled` | 3.1:1 on surface: shape only, never text |
| `--jw-color-neutral-soft` | `#eef1f4` | Cancelled block background | `jw-event--cancelled` | 5.5:1 for `text-muted` on it |
| `--jw-color-scrim` | `rgba(11, 36, 71, 0.45)` | Modal backdrop | `jw-scrim` | — |
| `--jw-color-saturday` | `#0c5ba8` | Saturday in calendars and day strips; the same blue in every profile | `jw-cal__head`, `jw-day` | 6.8:1 on surface |
| `--jw-color-holiday` | `#b42318` | Sunday and public holidays in calendars and day strips | `jw-cal__head`, `jw-day` | 6.6:1 on surface |
## 3. Brand, action and accent
Three roles that many systems merge into one "primary", which is how a product ends up with a blue button on a blue-accented screen and nothing left to mark the main action.

- `--jw-color-brand`: identity only. Logo lockup, login brand, the top bar in `logistics`.
- `--jw-color-action`: the fill of the one primary button in a view, and of a selected slot or day.
- `--jw-color-accent`: links, selected and active states, focus, in-progress status.

| Profile | `action` | Why |
| --- | --- | --- |
| `enterprise`, `logistics`, `crm` | Ink `#0b2447` | The blue accent already marks links, tabs, selected rows and active navigation. An ink button is the heaviest element on the page and cannot be mistaken for a link (OL:design-systems/ocean-links/DESIGN.md:35,61). 15.5:1 under its label. |
| `automotive` | Accent `#0c5ba8` | CarCare has one blue for sidebar, primary button and selection (CC:web/src/workshopTheme.ts:9, CC:web/src/workshop.css:3,6). It is read from a distance and tapped with gloved hands (CC:DESIGN.md:15), so everything tappable shares one color. |
| `hr` | Green `#007a51` | WorkPulse's primary button is its brand green (WP:src/app/globals.css:64), darkened one step so the same value also passes as text. |
| `beauty` | Dark rose `#8f4d46` | Hikari's `--brand-dark` (HK:src/app/globals.css:10). Its screens mix rose and ink primary buttons (HK:src/app/globals.css:136, HK:src/components/salon/booking-view.tsx:321); the standard keeps one. The mid rose `--jw-color-brand` is 4.0:1 with white and stays decorative. |

In the profiles where `action` equals `accent`, the single-primary-button rule matters more, not less: nothing else separates the main action from a link.

## 4. Profile palettes
Values after the profile layer; `crm` uses the `enterprise` palette. Full override lists: `references/design-profiles.md`.
The active item on the blue rail (`logistics`, `automotive`) is white on an 18% white wash, 4.6:1. CarCare's own 22% leaves it at 4.2:1 (CC:web/src/workshop.css:66), so do not raise the alpha.
<!-- gen:palettes -->
| Token (`--jw-color-…`) | `enterprise`, `crm` | `logistics` | `hr` | `automotive` | `beauty` |
| --- | --- | --- | --- | --- | --- |
| `canvas` | `#f4f7f9` | `#f4f7f9` | `#f7fbf9` | `#f4f7f9` | `#f8f5f1` |
| `surface-muted` | `#eef3f7` | `#eef3f7` | `#eef4f1` | `#eef3f7` | `#eee9e2` |
| `text` (on surface) | `#17345a` 12.5:1 | `#17345a` 12.5:1 | `#0d1915` 18.0:1 | `#17345a` 12.5:1 | `#292524` 15.2:1 |
| `text-muted` (on canvas) | `#496382` 5.8:1 | `#496382` 5.8:1 | `#586761` 5.7:1 | `#496382` 5.8:1 | `#6a645f` 5.4:1 |
| `border` / `border-control` | `#d6e1ec` / `#7e8d9f` | `#d6e1ec` / `#7e8d9f` | `#dfe6e2` / `#808f88` | `#d6e1ec` / `#7e8d9f` | `#e8e1db` / `#8e847c` |
| `brand` | `#0b2447` | `#0b2447` | `#00875a` | `#0c5ba8` | `#b66b61` |
| `action` (white label) | `#0b2447` 15.5:1 | `#0b2447` 15.5:1 | `#007a51` 5.4:1 | `#0c5ba8` 6.8:1 | `#8f4d46` 6.3:1 |
| `accent` (on surface) | `#0c5ba8` 6.8:1 | `#0c5ba8` 6.8:1 | `#007a51` 5.4:1 | `#0c5ba8` 6.8:1 | `#8f4d46` 6.3:1 |
| `accent-soft` | `#e7f1fa` | `#e7f1fa` | `#e5f5ec` | `#e7f1fa` | `#f2dfd8` |
| `success` / `success-strong` | `#2f7d4f` / `#256a41` | `#2f7d4f` / `#256a41` | `#007a51` / `#005639` | `#2f7d4f` / `#256a41` | `#526f5e` / `#3e6850` |
| `warning` / `warning-strong` | `#b45309` / `#92400e` | `#b45309` / `#92400e` | `#b45309` / `#92400e` | `#b45309` / `#92400e` | `#876a44` / `#6f5636` |
| `danger` | `#b42318` | `#b42318` | `#b42318` | `#b42318` | `#b42318` |
| `header-bg` / `header-fg` | `#ffffff` / `#17345a` | `#0b2447` / `#ffffff` | `#ffffff` / `#0d1915` | `#ffffff` / `#17345a` | `#ffffff` / `#292524` |
| `sidebar-bg` / `sidebar-fg` | `#ffffff` / `#3d5674` 7.5:1 | `#0c5ba8` / `#e6eef7` 5.8:1 | `#f4f6f8` / `#1f2a26` 13.7:1 | `#0c5ba8` / `#e6eef7` 5.8:1 | `#ffffff` / `#4a403b` 10.1:1 |
| `sidebar-active-bg` / `-fg` | `#e7f1fa` / `#0c5ba8` 6.0:1 | `rgba(255, 255, 255, 0.18)` / `#ffffff` 4.6:1 | `#e5f5ec` / `#005639` 7.8:1 | `rgba(255, 255, 255, 0.18)` / `#ffffff` 4.6:1 | `#f2dfd8` / `#8f4d46` 4.9:1 |
| `table-header-bg` / `-fg` | `#eef3f7` / `#405e80` | `#eef3f7` / `#405e80` | `#eef4f1` / `#154433` | `#eef3f7` / `#405e80` | `#f8f5f1` / `#4a403b` |
| `chart-1` … `chart-5` | `#0c5ba8` `#009392` `#d97706` `#64748b` `#5b9bd5` | `#0c5ba8` `#009392` `#d97706` `#64748b` `#5b9bd5` | `#00875a` `#f97312` `#009392` `#f2a029` `#64748b` | `#0c5ba8` `#009392` `#d97706` `#64748b` `#5b9bd5` | `#8f4d46` `#526f5e` `#9b7a4e` `#79716d` `#b66b61` |
## 5. From the source palettes to the tokens
| Token | OL `--od-*` | CC workshop variables and antd | WP shadcn variables (`hr`) | HK (`beauty`) |
| --- | --- | --- | --- | --- |
| `canvas` | `--od-bg` (tokens.css:15) | `--bg`, `colorBgLayout` (workshop.css:7, workshopTheme.ts:14) | `--background` (globals.css:58) | `--paper` (globals.css:4) |
| `surface-muted` | `--od-surface-muted` (:17) | `--strip` `#edf4f8` (:8), merged | `--muted` (:68) | `--paper-deep` (:5) |
| `text` | `--od-fg` (:20) | `--text` `#16385e` (:11), merged | `--foreground` (:59) | `--ink` (:6) |
| `text-muted` | `--od-muted` `#5f6f82` (:22), demoted to `text-subtle` | `--muted` (:12), taken | `--muted-foreground` (:69) | `--muted` `#7f7771` (:7), darkened |
| `border` | `--od-border` `rgba(11,36,71,.12)` (:27), flattened | `--border` (:10), taken | `--border` (:73) | `--line` (:8) |
| `border-strong` / `border-control` | `--od-border-strong` (:28) | `colorBorder` `#c7d5e4` (workshopTheme.ts:15) kept as `border-strong`; `border-control` derived | `--input` (:74); control derived | derived |
| `brand`, `action` | `--od-ink` (:18) | `--navy`, `colorPrimary` (workshop.css:3, workshopTheme.ts:9): `automotive` | `--primary` (:64); `action` darkened | `--brand` (:9); `action` = `--brand-dark` (:10) |
| `accent` | `--od-accent` (:24) | `--navy` and `--navy-2` / `--blue` `#0b5cab` (:3-4,13), merged | same as `action` | `--brand-dark` (:10) |
| `accent-soft` | `--od-accent-soft` (:26) | `--navy-light` (:5) | `--accent` (:70) | `--brand-soft` (:11) |
| `danger` | `--od-danger` (:34) | `--red` `#b42320` (:16), merged | not adopted (base red) | not adopted (base red) |
| `success` | `--od-success` is the accent (:30), not adopted | done green (DESIGN.md:73); `colorSuccess` is blue, not adopted | same as `action` | `--green` (:15) |
| `warning` | `--od-warn` is the danger red (:32), not adopted | reminder amber and banner (DESIGN.md:75,256) | not adopted (base amber) | `--gold` `#9b7a4e` (:17), darkened |
| `sidebar-*` | `--sidebar-*` (:67-71): `logistics` | `--sidebar` (workshop.css:6,47,60-66): `automotive` | `--sidebar*` (:87-93) | none: white rail from base |
| `chart-*` | none | load meter `#5b9bd5` (DESIGN.md:77) | `--chart-1` to `-5` (:76-80) | brand, green, gold, grey, rose |
| `shadow-*` | `--od-elev-raised`, `-overlay` (:75-76) | job-card hover (DESIGN.md:156) | none | `--shadow-sm`, `-md` (:21-22) |

File prefixes: OL `OL:design-systems/ocean-links/`, CC `CC:web/src/` (DESIGN.md at the repo root), WP `WP:src/app/`, HK `HK:src/app/`; a bare `(:n)` continues the file named at the top of its column. Normalizations and their reasons:

- **Near-duplicates merged.** CarCare's `#0c5ba8` and `#0b5cab` are both "primary" and differ by one step (CC:DESIGN.md:325); CarCare's text, red and strip differ from Ocean Links' by a few units per channel. One value each survives; CarCare's strip remains only as `--jw-color-table-header-bg`.
- **Alpha borders flattened.** Ocean Links' `rgba(11,36,71,.12)` border changes color over white, canvas and tinted rows; the solid `--jw-color-border` looks the same everywhere.
- **Muted text darkened.** Muted text is usually 12 to 13px Japanese. Ocean Links' `#5f6f82` is 4.8:1 on the canvas and became `--jw-color-text-subtle`; CarCare's value, 5.8:1, is `--jw-color-text-muted`. Hikari's `#7f7771` is 4.0:1 on its paper and became `#6a645f`, 5.4:1 there and 4.5:1 on the rose tint.
- **Brand colors darkened for text use.** WorkPulse's `#00875a` is 4.0:1 on its own soft tint and became `#007a51` for `action`, `accent` and `success` (5.4:1 on white); the original stays as `brand` and `chart-1`. Hikari's mid rose `#b66b61` is 4.0:1 with white and stays `brand` only; its gold is 3.7:1 on paper and became `#876a44` for warning text, the original staying as `warning-border`.
- **Collapsed semantics restored.** Ocean Links and CarCare both map success onto the accent and Ocean Links maps warning onto red. The standard keeps CarCare's deliberate done green and reminder amber as tokens, and derives their `-strong` and `-soft` partners.
- **oklch converted to hex.** WorkPulse's variables are converted to sRGB hex so every profile uses one notation and the audit can compare values.
- **Shadows unified.** Hover alpha lowered from .14 to .08; every tint follows the ink of the profile.

## 6. LINE green
`--jw-color-line` (`#06c755`) and `--jw-color-on-line` (`#ffffff`) are base tokens, available on any page (a web login as well as a Mini App), and are used only for LINE-owned actions through `jw-btn--line`: LINEでログイン (log in with LINE), 友だち追加 (add friend), LINEで送る (share on LINE). It is never the product's primary, accent or success color. White on LINE green is 2.3:1, which LINE's button requires; keep the label bold and at least 16px. Hikari uses the green once, on the login button (HK:src/components/salon/customer-auth.module.css:94), and an ink button for add-friend (HK:src/components/salon/booking-view.tsx:321); here both are `jw-btn--line`.

## 7. Dark mode
The standard ships light only. Only WorkPulse has a dark scheme, built the right way: every semantic variable has a light and a dark value (WP:src/app/globals.css:58-94,100-133). CarCare states that it has no dark mode because it has no dark tokens (CC:DESIGN.md:285); Ocean Links configures `darkMode` and defines no dark values (OL:tailwind.config.ts:5).

To add one, keep every token name and add one more override layer, for example `[data-jw-scheme="dark"]`, that reassigns all `--jw-color-*` tokens and the three shadows, then check each pair in section 2 again. The build script emits density, touch and profile layers today, so a scheme layer needs a small addition there. Do not write per-component `dark:` overrides: WorkPulse ended up with three strategies for one pastel badge (WP:src/lib/constants.ts:28, WP:src/components/training/training-ui.tsx:11-25, WP:src/app/globals.css:199-382).

## 8. shadcn/ui and Ant Design
`shadcnVariables(profile)` and `antdTheme(profile, density)` in `assets/theme.ts` are the mapping; wiring is in `references/design-tokens.md` section 5.

| Token | shadcn/ui variable | Ant Design token |
| --- | --- | --- |
| `canvas` / `surface` | `--background` / `--card`, `--popover` | `colorBgLayout` / `colorBgContainer`, `colorBgElevated` |
| `text` / `text-muted` | `--foreground` / `--muted-foreground` | `colorText` / `colorTextSecondary` |
| `action` / `on-action` | `--primary` / `--primary-foreground` | `colorPrimary` |
| `accent` / `accent-soft` | `--accent-foreground` / `--accent` | `colorInfo`, `colorLink`; Select and Tabs selection |
| `danger`, `success`, `warning` | `--destructive` (no success or warning variable) | `colorError`, `colorSuccess`, `colorWarning` |
| `border` / `border-control` | `--border` / `--input` | `colorBorderSecondary` / `colorBorder` |
| `focus` / `scrim` | `--ring` / none | none / `colorBgMask` |
| `sidebar-*`, `chart-*` | `--sidebar*`, `--chart-1` to `-5` | `Layout.siderBg` |

Both libraries derive checked and selected states from the primary color. In `enterprise`, `logistics` and `crm` that is the ink, while `components.css` draws a checked box and an on switch in the accent; set those component colors to `--jw-color-accent` so the two implementations match.
