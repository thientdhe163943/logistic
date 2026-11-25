Read this before delivering a screen: what the audit script checks, what only eyes can judge, the definition of done, and what the script's numbers mean. Contents: [Part 1 Automatic](#part-1-automatically-verifiable) · [Part 2 Visual](#part-2-needs-visual-inspection) · [Part 3 Definition of done](#part-3-definition-of-done-for-a-screen) · [Part 4 Calibration](#part-4-calibration)

## Part 1: Automatically verifiable
```bash
node scripts/audit-design.mjs --self-test                          # fixtures: 23 rules must fire, none on the good file
node scripts/audit-design.mjs src                                   # static scan of directories or files
node scripts/audit-design.mjs src --tokens src/styles/tokens.css    # the project's own token file (default: this skill's assets/tokens.css)
node scripts/audit-design.mjs src --json > audit.json               # counts, stats, findings, manualReview
node scripts/audit-design.mjs src --strict                          # exit 1 on warnings as well (CI)
node scripts/audit-design.mjs --url http://localhost:3000/customers --url http://localhost:3000/customers/new --screenshots out/shots
node scripts/audit-design.mjs --url http://localhost:3000/ --browser /usr/bin/chromium --storage-state auth.json --wait 500
```
Static and rendered modes combine in one run. Exit code 0 is clean, 1 means errors (or warnings with `--strict`), 2 a usage error. `--max <n>` sets how many findings are listed per rule (default 8); `--include-tests` scans test, story and fixture files too. Rendered mode needs Playwright in the project or beside the script (`npm i -D playwright && npx playwright install chromium`); without it the run reports `render/skipped`. Each URL is loaded at 1440×900, 820×1180 and 390×844 with locale `ja-JP` and time zone `Asia/Tokyo`; the 390px pass emulates a touch device. `--screenshots <dir>` saves a full-page PNG per URL and viewport, `--browser <path>` uses an installed Chrome, `--storage-state <file>` supplies a Playwright sign-in state, `--wait <ms>` pauses after load.

### Static rules
Severity: E error, W warning, I note. Thresholds are the `T` object at the top of the script.

| Rule | Sev. | Detects | Threshold | Category |
| --- | --- | --- | --- | --- |
| `color/hardcoded` | W | A literal hex, `rgb()`, `hsl()` or `oklch()` in a declaration, a `bg-[#…]` utility or an inline style; names the token when the value equals one | any, outside token files | Hard-coded colors |
| `color/sprawl` | W | Distinct literal colors in the scan | more than 12 | Inconsistent colors |
| `color/near-duplicate` | W | Two opaque colors that look the same | redmean distance 12 or less (5 beside pure white or black) | Inconsistent colors |
| `color/random-accents` | W | Saturated hue families with 3 or more uses, literals and Tailwind palette utilities together | more than 4 | Inconsistent colors |
| `spacing/off-grid` | I | A `padding`, `margin`, `gap` or `inset` value, or a Tailwind spacing utility, off the 4px grid | not a multiple of 4 (2 and 6 allowed) | Inconsistent spacing |
| `spacing/inconsistent` | W | Share of off-grid values | over 20% of at least 20 values | Inconsistent spacing |
| `tokens/undefined-var` | W | `var(--x)` with no fallback, never defined in the scanned files or the token file | any | Missing design tokens |
| `css/important-overuse` | W | `!important` used as an override layer | over 30, and over 150 or over 3% of declarations | Missing design tokens |
| `radius/over-rounded` | W, I | `border-radius` on a surface or control; `rounded-3xl`, `rounded-4xl` (note) | 20px or more | Inconsistent radii |
| `radius/sprawl` | W | Distinct radii, pills and 0 excluded | more than 5 | Inconsistent radii |
| `radius/pill-overuse` | W | Fully rounded shapes: `999px`, `50%`, `rounded-full` | more than 12 and over 15% of radius declarations | Inconsistent radii |
| `overflow/fixed-width`, `overflow/min-width` | W | `width` or `min-width` with no `max-width` or matching `min-width` query (table, calendar, board and grid selectors exempt); `w-[Npx]` with no `max-w-` or responsive variant | 360px or more | Horizontal overflow |
| `overflow/100vw` | W | `width: 100vw`, `w-screen` | any | Horizontal overflow |
| `overflow/nowrap` | I | `white-space: nowrap` or `whitespace-nowrap` with no ellipsis or overflow handling | any | Horizontal overflow |
| `overflow/table-no-wrapper` | I | A file with a table and no horizontal scroll container | per file | Horizontal overflow |
| `responsive/fixed-grid` | W | `grid-template-columns` with 3 or more fixed columns never changed in a query; `grid-cols-3` to `-12` with no responsive variant (calendar, nav, tab, stepper names exempt) | 3 columns | Missing responsive layouts |
| `responsive/no-breakpoints` | W | A stylesheet with layout rules and no `@media` or `@container` | 80 declarations, 12 of them layout | Missing responsive layouts |
| `responsive/viewport-meta` | E | An HTML `<head>` with no viewport meta | any | Missing responsive layouts |
| `a11y/small-text` | E, W | `font-size` or the `font` shorthand in CSS (px or rem), `text-[…]`, inline `fontSize` | under 10px error, under 12px warning | Accessibility |
| `a11y/outline-none` | W | Outline removed with no `:focus-visible` style in the file; `outline-none` with no focus utility | any | Accessibility |
| `a11y/img-alt` | E | `<img>` or `<Image>` without `alt` | any | Accessibility |
| `a11y/icon-button-name` | W | A button with no text and no `aria-label` or `title` | any | Accessibility |
| `a11y/clickable-div` | W | `onClick` on `div`, `span`, `li`, `td`, `tr` with no role or tabindex | any | Accessibility |
| `a11y/input-label` | W | `input`, `textarea` or `select` with no `id`, `aria-label`, `title` or wrapping `<label>` | any | Accessibility |
| `a11y/tabindex-positive` | W | `tabindex` of 1 or more | any | Accessibility |
| `a11y/zoom-disabled` | E | Viewport meta with `user-scalable=no` or `maximum-scale=1`, or a Next.js `viewport` export with `userScalable: false` or `maximumScale: 1` | any | Accessibility |
| `a11y/html-lang` | W | `<html>` with no `lang` in an HTML file | any | Accessibility, localization |
| `type/size-sprawl` | W | Distinct font sizes | more than 9 | Inconsistent typography |
| `type/giant-heading` | W | Landing-page scale text; `text-5xl` and up | 40px or more | Inconsistent typography |
| `type/weight-sprawl` | I | Numeric weights outside 400, 500, 600, 700 | any | Inconsistent typography |
| `type/font-family-sprawl` | W | Distinct `font-family` stacks | more than 3 | Inconsistent typography |
| `type/no-japanese-font` | W | A stack in `font-family`, the `font` shorthand or a font custom property with neither a Japanese family nor a generic fallback; `next/font` loading no Japanese face | any | Typography, localization |
| `type/tight-leading` | W | Unitless `line-height` on `html`, `body`, `p`, `.prose` | under 1.5 | Inconsistent typography |
| `type/letter-spacing` | I | Tracking that distorts Japanese | 0.12em or more, −0.02em or less | Inconsistent typography |
| `type/uppercase`, `type/italic` | I | `text-transform: uppercase`, `font-style: italic` and their utilities | any | Typography, localization |
| `decor/gradients` | W | Gradient declarations and utilities | more than 3 | Excessive gradients |
| `decor/glass` | W | `backdrop-filter` and `backdrop-blur` | more than 2 | Excessive gradients |
| `decor/heavy-shadow` | W | Blur 40px or more, or offset 20px or more, at alpha 0.2 or more; near-black at alpha 0.25 with blur 8px; `shadow-xl`, `shadow-2xl` | per shadow | Excessive shadows |
| `decor/shadow-sprawl` | W | Distinct `box-shadow` values, rings and edge stripes excluded | more than 5 | Excessive shadows |
| `decor/infinite-animation` | W | `animation: … infinite` not named spin, pulse, skeleton, shimmer, loading or progress | any | Excessive decoration |
| `decor/animation-count` | I | `@keyframes` blocks | more than 6 | Excessive decoration |
| `decor/slow-transition` | I | Transition duration | over 400ms | Excessive decoration |
| `dup/component-name` | W | The same component file name in more than one directory | 2 directories | Component duplication |
| `dup/css-block` | I | An identical block of 5 or more declarations | 3 copies | Component duplication |
| `dup/class-redefinition` | I | One class selector defined in several files | 3 files | Component duplication |
| `l10n/implicit-locale` | W | `toLocaleString()`, `toLocaleDateString()`, `new Intl.DateTimeFormat()` with no locale | any | Localization |
| `l10n/us-date-format` | W | `MM/DD/YYYY`, `MMM D, YYYY`, `h:mm a` format strings | any | Localization |
| `l10n/break-all` | I | `word-break: break-all`, `break-all` | any | Localization |
| `l10n/halfwidth-kana`, `l10n/fullwidth-alnum` | I | Half-width katakana; full-width digits or Latin letters in a UI string | 2 characters in a row | Localization |

### Rendered rules (`--url`)
| Rule | Sev. | Detects | Threshold | Category |
| --- | --- | --- | --- | --- |
| `render/h-overflow` | E | The document is wider than the viewport; lists the widest offenders | over 1px at 1440, 820, 390 or 360 | Horizontal overflow |
| `render/clipped-text` | W | An element that hides overflowing text with no ellipsis | scroll width over client width | Horizontal overflow |
| `render/small-text` | W | Text nodes by computed size | under 12px | Accessibility, typography |
| `render/contrast` | W | Text against its resolved background; disabled controls and text over images skipped | under 4.5:1, or 3:1 for 24px, or 18.66px bold | Accessibility |
| `render/tap-target` | W, I | Interactive elements by rendered size; inline links exempt, checkboxes measured by their label | 44px at 390 and 360 (warning), 24px at 820 and 1440 (note) | Accessibility |
| `render/unlabeled-control` | W | A field with no label, `aria-label` or `title`; a button or link with no text or named icon | any | Accessibility |
| `render/img-alt` | E | A visible image without `alt` | any | Accessibility |
| `render/lang` | W | Japanese text on a page whose `<html lang>` is not `ja` | desktop pass | Localization |
| `render/font-jp` | I | Computed body font names no Japanese family | desktop pass | Localization |
| `render/load-failed` | E | The page could not be loaded or evaluated | any | Run health |
| `render/skipped` | W | Playwright is not installed, so no rendered rule ran | any | Run health |

### Known limits
- **It reads text, not the cascade.** Static rules are regular expressions and a small CSS reader. A class is judged by its name: Ocean Links' `text-[11px]` is reported although global CSS renders it at 13px (OL:src/shared/styles/tailwind.css:127-129). The rendered rules are the truth for size, contrast and overflow.
- **Heuristics misfire.** `a11y/input-label` looks 300 characters back for a `<label>` and cannot follow a label supplied by a shared field component; `overflow/table-no-wrapper` and `responsive/fixed-grid` judge one file or one line. Read the finding before changing code.
- **Tailwind names depend on the theme.** `rounded-xl` is 12px in stock Tailwind and 10px in WorkPulse's theme (WP:src/app/globals.css:46-53), so named radii, shadows and `text-sm` sizes are not measured. Arbitrary `shadow-[…]` utilities are counted; named ones (`shadow-sm`, `shadow-lg`) are not.
- **A sub-folder scan reports tokens defined elsewhere as undefined.** Ocean Links gets 37 `tokens/undefined-var` because its token file lives outside `src`. Pass it with `--tokens`, or scan the folder that holds it.
- **Exemptions.** Files named like token files (`tokens`, `theme`, `variables`, `palette`, `colors`) and custom-property definitions are not reported by `color/hardcoded`.
- **Rendered mode sees one state per URL** (no dialog, hover, error state or later step of a flow unless the URL shows it, so make states addressable, for example `?step=2`), checks the tablet at the 24px target, and judges fonts only by the family names in the computed style (`render/font-jp`).

## Part 2: Needs visual inspection
The script prints these eight items after every run (`MANUAL` in the source). Judge them on real renders: use `--screenshots`, fill the screen with realistic Japanese data (株式会社サンプル商事 東京第二営業所, 山田 太郎, eight-digit amounts), and look at the pictures, not the code. Work in this order at 1440×900, then repeat steps 2 to 7 at 820 and 390.

| Step | Look at | A failure looks like |
| --- | --- | --- |
| 1. Viewports | Three renders exist for every screen and state | A width "inferred" from the code; the tablet never opened |
| 2. Hierarchy | Squint: one page title, one filled button | Two filled buttons; a KPI louder than the title; section headings at title weight |
| 3. Density | Count table rows or form fields above the fold at 1440×900 | Fewer than about eight rows at `standard`; cards taller than their content; hero-sized top padding |
| 4. Alignment | Run the eye down label edges and number edges; check icons against text | Numbers centered or ragged; an icon above the center line; toolbar controls of different heights |
| 5. Cards | Compare sibling cards | A card stretched half empty; one tile alone on the last row; a card inside a card |
| 6. Color | Find every red and every tinted area | Red on something that is not wrong; a second accent hue; a tinted row; two statuses that differ only in hue |
| 7. Japanese copy | Read each label; look at every line break | One character alone on a line; a word split across lines; a label ending in …; two words for one action; an English leftover; a date not in `YYYY/MM/DD` |
| 8. States | Open empty, loading, error and success for every data region; try zero, one and many rows | A blank region while loading; error and empty messages together; an empty state with no next action |

- **At 820 (tablet).** The sidebar is the icon rail. Tables either fit or show that they scroll; headers do not wrap one character per line. Two-column forms collapse cleanly. WorkPulse loses its last three columns with no cue (`assets/screenshots/workpulseAsia/29-users-table-tablet.png`).
- **At 390 (phone).** No sideways scroll. Tables are cards with labels, dialogs are sheets with pinned actions, the primary action is at the bottom, and the fixed bars leave most of the height for content: Hikari's leave two rows of slots (`assets/screenshots/hikari-nail-line-miniapp/06-miniapp-booking-datetime-mobile.png`). Tap an input: the page must not zoom.
- **At 1440.** Wide regions must not be cut silently: CarCare's week board ends mid-card at the sixth day (`assets/screenshots/CarCare/04-schedule-week-desktop.png`), and Ocean Links truncates names while other columns have spare width (`assets/screenshots/oceanlinks-frontend/10-users-table-desktop.png`).
- Finish with the ten questions in `references/anti-patterns.md`.

## Part 3: Definition of done for a screen
- [ ] `node scripts/audit-design.mjs <src> --strict` exits 0, or each remaining warning is listed with its reason.
- [ ] Rendered audit of the screen at all three widths: no `render/h-overflow`, `render/img-alt` or `render/load-failed`; no `render/contrast`, `render/small-text`, `render/clipped-text` or `render/unlabeled-control`; no `render/tap-target` at 390.
- [ ] `node scripts/build-tokens.mjs --check` passes, and the screen adds no literal color, size, radius or shadow.
- [ ] `<html lang="ja">` with the product's profile and density; the Japanese font stack is loaded.
- [ ] One page title and one `jw-btn--primary` in the view.
- [ ] Every status is a label plus a shape; red marks only errors, overdue items, conflicts, destructive actions, 必須 and Sundays or holidays.
- [ ] All text is 12px or larger; nothing clips, orphans or breaks mid-word with long realistic data.
- [ ] Numbers are right-aligned in tabular figures; dates are `YYYY/MM/DD`, times 24-hour, the time zone explicit.
- [ ] Every field has a visible label above it, a 必須 or 任意 mark, and its error text directly below, linked with `aria-describedby`.
- [ ] Keyboard: every control reachable in order with a visible focus ring; dialogs trap and restore focus and close on Escape.
- [ ] Phone: tables are cards or scroll with a cue, dialogs are sheets with pinned actions, targets are 44px, inputs 16px, bottom bars respect the safe area.
- [ ] Empty (with a next action), loading (a skeleton in the final layout), error (what happened, what was kept, how to retry) and success states were each rendered and looked at.
- [ ] A destructive action asks in a dialog that restates the object and names the action on both buttons.
- [ ] Motion stays within 300ms, loops only while loading, and stops under `prefers-reduced-motion`.
- [ ] The eight visual steps in Part 2 passed at 1440, 820 and 390, and the ten self-check questions are all "yes".
- [ ] Screenshots at the three widths are attached to the change.

## Part 4: Calibration
What the static scan reports on the four source products' front-end folders and on this skill's own CSS (`node scripts/audit-design.mjs <dir> --json > out.json`).

| Measure | CarCare | Ocean Links | WorkPulse | Hikari | this skill's `assets/*.css` |
| --- | --- | --- | --- | --- | --- |
| Files scanned | 116 | 327 | 575 | 372 | 3 |
| Errors / warnings / notes | 0 / 525 / 214 | 11 / 2,409 / 223 | 13 / 561 / 253 | 344 / 6,133 / 2,598 | 0 / 0 / 14 |
| Literal colors: distinct (uses) | 165 (485) | 245 (2,119) | 100 (178) | 2,294 (5,327) | 0 (0) |
| Saturated hue families (limit 4) | 6 | 5 | 11 | 8 | 0 |
| Distinct font sizes (limit 9); smallest | 22; 10px | 23; 9px | 24; 8px | 67; 0px | 0 |
| `a11y/small-text`: under 10px (error) / 10–11px (warn) | 0 / 9 | 10 / 150 | 11 / 270 | 344 / 578 | 0 / 0 |
| Distinct radii (limit 5) / fully rounded shapes | 16 / 23 | 13 / 185 | 7 / 353 | 46 / 175 | 1 / 0 |
| Distinct CSS box-shadows (limit 5) | 17 | 45 | 8 | 187 | 4 |
| Gradients (limit 3) / backdrop blurs (limit 2) | 7 / 0 | 11 / 20 | 11 / 4 | 90 / 16 | 2 / 0 |
| `@keyframes` (limit 6) | 3 | 1 | 4 | 20 | 2 |
| Spacing off the 4px grid (limit 20%) | 11% | 2% | 5% | 41% | 0% |
| `overflow/nowrap` / `responsive/fixed-grid` | 28 / 4 | 68 / 10 | 32 / 19 | 119 / 31 | 13 / 0 |
| `a11y/input-label` / `a11y/clickable-div` / `a11y/icon-button-name` | 3 / 1 / 0 | 16 / 5 / 7 | 21 / 7 / 13 | 36 / 19 / 7 | 0 / 0 / 0 |
| `tokens/undefined-var` | 0 | 37 | 0 | 1 | 0 |
| `type/uppercase` / `type/letter-spacing` | 2 / 4 | 81 / 0 | 29 / 0 | 25 / 69 | 0 / 0 |

Scanned folders: `CarCare-main/web/src`, `oceanlinks-frontend-main/src`, `workpulseAsia-main/src`, `hikari-nail-line-miniapp-main/src`.

- **Clean** is the right-hand column: no errors, no warnings. Its 14 notes are 13 single-line controls that use `nowrap` on purpose and one repeated block.
- **Typical** for an existing product is 0 to 13 errors and 500 to 2,400 warnings, with 100 or more literal colors and more than 20 font sizes. In three of the four, `color/hardcoded` is 87 to 92% of the warnings; in WorkPulse, which uses palette utilities instead of hex, it is 32% and the hue-family count carries the message.
- **Bad** is Hikari: 344 errors and 6,133 warnings, 2,294 literal colors, 67 font sizes, 46 radii, 187 shadows, 90 gradients, 41% of spacing off the grid, and the only `css/important-overuse` of the four (534 uses).
- **Read the aggregate rules first.** One `color/sprawl`, `type/size-sprawl`, `radius/sprawl` or `color/random-accents` warning stands for hundreds of per-line findings and tells you whether the codebase has a system at all. Errors must reach zero before anything else is discussed.
- **These counts are lower than the hand counts in `references/repository-analysis.md`.** The script counts declarations, merges `#fff` with `#ffffff`, and skips token files and custom-property definitions.
- **Static checks miss the worst Japanese-first defects.** Hikari's effective body font names no Japanese family and its HTML is served with `lang="vi"` (HK:src/app/readability.css:4-22; HK:src/app/layout.tsx:64); neither produces a static finding. Run the rendered mode for `render/lang` and `render/font-jp`.
