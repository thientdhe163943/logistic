Read this when starting a new product, or when a rule elsewhere in the standard needs its reason.

## What "modern Japanese SaaS" means here

A Japanese business tool earns trust through usability, precision, balance, typography and detail: aligned numbers, labels that never clip, one clear action, dates nobody can misread. It does not come from cultural decoration. Cherry blossoms, Mount Fuji, traditional patterns and the red sun are not part of this standard; Hikari's watermark kanji and noise texture were dropped for the same reason (HK:src/app/salon-ui.css:14-29).

The people using these products work with dense lists and forms all day, often on shared or older office hardware, and increasingly on a phone or tablet on the shop floor. They expect the system to be exact and to say plainly what will happen. Each principle below is one consequence of that.

## The ten principles

### 1. Paper, ink and one accent
**Rule.** Build every screen from a paper canvas, white surfaces, navy ink text and one chromatic accent; red is reserved for what is wrong.
**Why.** Restraint reads as trustworthy to a Japanese B2B audience, and it gives color a meaning: if only one thing is blue it is the thing to act on, and if red appears something is late or broken.
**How.** `--jw-color-canvas` (`#f4f7f9`), `--jw-color-surface`, `--jw-color-text` (`#17345a`), `--jw-color-accent` (`#0c5ba8`), `--jw-color-danger` (`#b42318`). A profile changes the accent; it never adds a second one.
**Evidence.** Ocean Links' guide: "Two typefaces, one accent, paper canvas" and "Red is reserved for warnings and destructive actions" (OL:design-systems/ocean-links/DESIGN.md:21,60), asked for by its reviewing stakeholders (OL:docs/hop-ui-ux-2026-09-18.md:8). CarCare: one accent, few status colors (CC:DESIGN.md:16). Details: `references/colors.md`.

### 2. Borders instead of shadows
**Rule.** Separate surfaces with a 1px border; only things that float above the page cast a shadow.
**Why.** A dense screen has many adjacent regions. Shadows pile up into grey haze and wash out on low-quality office monitors, while a hairline stays crisp and also prints.
**How.** `jw-card`, `jw-table-wrap` and `jw-btn` use `--jw-color-border` or `--jw-color-border-strong` and no shadow. `--jw-shadow-md` is for dropdowns, popovers and toasts, `--jw-shadow-lg` for dialogs and drawers, both tinted with the ink.
**Evidence.** CarCare principle 3, "flat and bordered" (CC:DESIGN.md:17), with shadowless buttons in its theme (CC:web/src/workshopTheme.ts:48). WorkPulse: bordered cards, no heavy shadows (WP:CONVENTIONS.md:50). Where the rule was not held, Hikari has 259 distinct shadow values, 126 of them in one file (HK:src/app/globals.css).

### 3. Status by label and shape
**Rule.** Every status is a text label plus a shape; color only reinforces it, and there are at most five semantic states.
**Why.** Some staff are color-blind, shop monitors are washed out, and lists are still printed in monochrome. A status that depends on hue fails in all three cases.
**How.** `jw-status` (dot, check for done, ring for pending, diamond for warning, square for danger), `jw-event--provisional` (dashed outline), `jw-event--active` (solid fill), `jw-event--done` (left stripe), and `tr.is-overdue`: a `--jw-border-width-stripe` (`3px`) red stripe, never a red row.
**Evidence.** CarCare principle 4 and its status table (CC:DESIGN.md:18,84-90,217; CC:web/src/workshop.css:518-533). WorkPulse's shared badge always pairs a dot with a label (WP:src/components/shared/badges.tsx:17-38). Hikari's calendar pairs a border color with a label and a counted legend (HK:src/app/globals.css:6672-6721).

### 4. Density without clutter
**Rule.** Fit the working set on one screen by tightening spacing and removing decoration, never by shrinking type.
**Why.** Japanese business users compare rows and expect document-like density. Hero-scale whitespace turns a glance into scrolling; tiny type turns it into squinting.
**How.** Three densities through `data-jw-density` (`compact`, `standard`, `large`), the 4px grid `--jw-space-*`, `--jw-size-row` for tables, label and value on one line in `jw-dl`, tabular numerals with `jw-num`.
**Evidence.** Ocean Links put label and value on one line to remove vertical dead space, at its reviewers' request (OL:src/shared/components/ui/DetailMeta.tsx:36-40; OL:docs/hop-ui-ux-2026-09-18.md:86), and lets users choose density by content with 簡易 / 標準 / 詳細 (simple / standard / detailed) column presets (OL:src/pages/ShipmentsPage.tsx:625-654). WorkPulse: 36 and 32px controls with 14px body (WP:src/components/ui/button.tsx:24-28).

### 5. Legible Japanese type with a 12px floor
**Rule.** Set Japanese at 12px or larger, body text at line-height 1.6, in a font stack that names Japanese families.
**Why.** Kanji lose stroke detail below 12px, the audience includes older office staff, and a Latin-first stack leaves Japanese to whatever the device substitutes.
**How.** `--jw-font-size-caption` (`0.75rem`) is the floor and `--jw-font-size-body` (`0.9375rem`) the default; `--jw-line-height-body` (`1.6`); `--jw-font-sans` pairs Noto Sans with Noto Sans JP; weights 400, 500, 600, 700 only; letter-spacing stays at `--jw-letter-spacing-normal`. Details: `references/typography.md`.
**Evidence.** CarCare drives type, control height and layout from one base-font variable (CC:web/src/workshop.css:17-19; CC:web/src/workshopTheme.ts:5-45) and self-hosts same-family Latin and Japanese fonts (CC:web/src/typography.css:3-8). The other three repositories set text too small and patched it later (lesson 1 below).

### 6. One primary action per view
**Rule.** Give each view one filled button; every other action is outlined, ghost or a link.
**Why.** In forms-heavy work the operator must know which button commits. Two filled buttons, or a filled destructive button beside the save, invite the wrong tap.
**How.** `jw-btn--primary` (`--jw-color-action`) once per view; `jw-btn`, `jw-btn--ghost` and `jw-btn--danger` for the rest; `jw-form-actions` and the dialog footer pin it in the same place; on phones `jw-sticky-cta` carries it, labelled with the next action.
**Evidence.** Hikari's sticky button names the next required step, メニューを選択 → 日時を選択 → 次へ進む → 予約リクエストを送信 (select menu → select date and time → next → send booking request), disabled until valid (HK:src/components/salon/booking-view.tsx:543-564). WorkPulse's time clock has one button whose label follows state (WP:src/components/attendance/my-attendance.tsx:179-183). Ocean Links shows the failure: the primary is ink, blue, red or a gradient depending on the caller (OL:src/pages/ShipmentsPage.tsx:1944,2821; OL:src/pages/RegisterPage.tsx:613).

### 7. Phones are a first-class surface
**Rule.** Design the phone layout of every screen: bottom navigation, tables as cards, dialogs as sheets, 44px targets. A shrunken desktop is not a phone layout.
**Why.** Mechanics, salon staff and warehouse workers use these products standing, one-handed, sometimes gloved. The counter has a PC; the floor has a phone.
**How.** Below `--jw-breakpoint-md` (`768px`): `jw-bottom-nav`, `jw-table[data-cards="true"]`, `jw-dialog` as a full-width sheet with pinned actions. Under `pointer: coarse` the touch layer raises controls to `--jw-size-tap-min` (`44px`) and inputs to 16px. Details: `references/responsive-design.md`.
**Evidence.** CarCare principle 5 (CC:DESIGN.md:19), its phone sheet with a pinned action bar (CC:web/src/modalPhone.css:6-81) and tables that degrade in three steps (CC:web/src/pages/TasksPage.tsx:133-201). Ocean Links uses 44px controls throughout (OL:src/shared/components/ui/buttonVariants.ts:4,20-22). Hikari's back office becomes a bottom tab bar of role-specific tasks (HK:src/components/admin/admin-dashboard.tsx:1883-1892).

### 8. Japanese is the first locale
**Rule.** Write the Japanese interface first: `lang="ja"`, a Japanese font stack, `YYYY/MM/DD`, 24-hour time in `Asia/Tokyo`, Japanese line-breaking.
**Why.** A date in the wrong order or a cut-off time in the viewer's own time zone is an operational error, not a cosmetic one. Japanese labels also differ in length from the English they are often translated from.
**How.** `<html lang="ja">`; `line-break: strict` on `body` in `components.css`; `jw-keep` for short labels, `jw-nowrap` for dates, amounts and codes. The audit's `l10n/*`, `render/lang` and `render/font-jp` rules check it. Details: `references/japanese-localization.md`.
**Evidence.** Positive: fixed business time zone and slash dates (OL:src/shared/utils/business-timezone.ts:1; CC:web/src/time.ts:7-27). Negative: lesson 3 below.

### 9. Consistency through tokens
**Rule.** Take every color, size, radius and shadow from a token that is wired into the framework theme.
**Why.** Users read small inconsistencies, such as two blues or three corner radii, as carelessness, and extend that judgment to the data. Products here are also maintained by many hands over years.
**How.** `assets/tokens.json` generates `tokens.css` and `theme.ts`; `tailwindTheme`, `shadcnVariables` and `antdTheme` put the token one utility away; `scripts/audit-design.mjs` reports literals. Details: `references/design-tokens.md`.
**Evidence.** Hikari's POS is the proof inside one codebase: the modules that consume its token set hold 1 to 31 distinct hex colors each, the untokenised ones 60 to 190 (HK:src/components/admin/pos/pos-workspace.module.css:4-43). Lesson 2 below is the counter-evidence.

### 10. Quiet motion
**Rule.** Animate state changes only, briefly; loop only while something is loading.
**Why.** These are tools used all day, often on older shared hardware. Motion that decorates makes every operation wait.
**How.** `--jw-duration-fast` (`150ms`) for hover and press, `--jw-duration-base` (`220ms`) for dropdowns and dialogs, `--jw-duration-slow` (`300ms`) for drawers and sheets; `jw-skeleton` and `jw-spinner` are the only loops; `components.css` ends with a `prefers-reduced-motion` rule.
**Evidence.** Ocean Links' motion tokens and global reduced-motion rule (OL:design-systems/ocean-links/tokens.css:79-81; OL:src/shared/styles/tailwind.css:187-193). CarCare switches tab and drop animations off (CC:web/src/components/ui.tsx:9; CC:web/src/pages/SchedulePage.tsx:354). WorkPulse's 2.6-second animated splash is what the rule excludes (WP:src/components/app/app-splash.tsx:6-7).

## Three lessons from the four repositories

These are the reasons the standard exists. Each one was found independently in at least three of the four products.

1. **Text was set too small and patched afterwards.** Ocean Links remaps arbitrary pixel classes upward in global CSS, so `text-[11px]` renders at 13px (OL:src/shared/styles/tailwind.css:119-173). Hikari has 42% of its font-size declarations under 12px and an override file to raise them (HK:src/app/readability.css:25-136). WorkPulse has 261 uses of 10 and 11px text (for example WP:src/components/app/sidebar.tsx:345). Only CarCare solved it structurally, with one base-font variable. Decision: legible sizes live in tokens, densities scale them, and nothing is fixed later with an override layer.
2. **Tokens exist but are bypassed.** Ocean Links: 246 distinct hex colors in 2,120 places against 858 token uses, and four rival primary blues that its own guide forbids mixing (OL:design-systems/ocean-links/DESIGN.md:23). Hikari: 1,948 hex colors, 91 radii, 259 shadows, 101 gradients, most of them in one 9,846-line stylesheet (HK:src/app/globals.css). CarCare: 155 hex colors across five coexisting palettes (CC:web/src/styles.css:1-16; CC:web/src/workshop.css:3-16). WorkPulse: raw Tailwind palette utilities in eleven hue families (WP:src/lib/constants.ts:27-134). Decision: wire tokens into the framework theme so the token is the shortest thing to type, and run the audit.
3. **Japanese was not treated as the first locale.** WorkPulse loads no Japanese font, formats every date as `dd/MM/yyyy` and leaves 124 strings untranslated (WP:src/app/layout.tsx:14-18; WP:src/lib/format.ts:17-27). Hikari has no Japanese family in its effective font stack and serves `<html lang="vi">` (HK:src/app/readability.css:4-22; HK:src/app/layout.tsx:64). Ocean Links defines a Japanese line-height of 1.7 that no rule consumes (OL:src/shared/styles/tailwind.css:104). Decision: the Japanese-first checklist in `references/japanese-localization.md`.
