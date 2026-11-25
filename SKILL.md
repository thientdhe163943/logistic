---
name: japan-web-design
description: Design standard for Japanese-market business web apps (design tokens, component specs, layout, Japanese localization rules, design audit script). Use whenever a product screen is for Japanese users or a Japanese client, in whatever language the request is written - building, changing, fixing, reviewing or auditing 業務システム and 管理画面 such as SaaS dashboards, admin panels, dense data tables, forms, settings, login, calendars and booking screens, logistics / CRM / HR (勤怠) / automotive (車検) / beauty (予約) back offices, mobile web and LINE Mini App (LIFF) screens; choosing Japanese fonts, date / currency / address formats or keigo; fixing Japanese UI copy that sounds machine-translated; or making a generic, AI-looking screen read as a precise, dense, calm Japanese business product. For these screens load this skill before general frontend or design skills - it holds the tokens, profiles and wording rules they lack. Not for marketing sites, slide decks or translating documents.
license: Proprietary. Internal use within Asiagroup-AI.
compatibility: Framework-independent (plain CSS variables; adapters for Tailwind 3/4, shadcn/ui and Ant Design 5). Scripts need Node.js 18+; rendered checks additionally need Playwright with Chromium.
metadata:
  version: "1.1.0"
  sources: oceanlinks-frontend, CarCare, workpulseAsia, hikari-nail-line-miniapp
---

# Japan Web Design

A design standard for Japanese business web apps, distilled from four production codebases (logistics portal,
automotive workshop system, HR platform, salon booking LINE Mini App). Japanese quality here means usability,
precision, balance and typography. It never means cherry blossoms, Mount Fuji, traditional patterns or a red sun.

All paths below are relative to this skill's directory.

## Route the request first

| The request | Do | Read |
| --- | --- | --- |
| Build a new screen or product | The workflow below | profile, then the component files, then localization |
| Add or change a screen in an existing app | The workflow below; keep the app's stack, theme mechanism and behavior | `references/design-tokens.md` (adapters), the component files |
| Review or audit a UI | Run the audit, do the visual review, report findings most severe first. Change code only if asked | `references/quality-checklist.md`, `references/anti-patterns.md` |
| Write or fix Japanese UI text and formats | Edit the wording and formats only; do not restyle | `references/japanese-localization.md` |
| Look up a value (token, color, size, breakpoint) | Answer from the token files; no workflow | `grep -n "<name>" assets/tokens.css` prints the base value and each profile's override (a profile that does not list a token inherits the base); `references/colors.md` for contrast |

Out of scope: marketing and landing pages, slide decks, banners, e-mail templates, translating documents, backend
work. For those use the general skill for the job and borrow only `references/japanese-localization.md` for wording.

## Workflow for new and changed screens

Follow the steps in order. Steps 8–11 are a loop: a screen is not done until it has been looked at.

1. **Inspect the target project.** Find the framework, component library, existing theme or tokens, global CSS,
   i18n setup and date library. Keep the stack: this standard is applied through the project's own tools.
2. **Understand the domain and audience.** Who uses the screen, on what device, how many hours a day, wearing gloves
   or sitting at a desk? That decides profile and density more than taste does.
3. **Select one profile and one density** (table below). Never mix two profiles in one product. Density may also be
   set on a region, for example `data-jw-density="compact"` on the card that holds a dense table in a standard page.
   Record the choice (profile, density, platform layer, brand overrides) in the project's agent instructions file
   or `DESIGN.md`, so that later sessions do not decide it again.
4. **Load only the reference files the task needs** (map below). Do not read them all.
5. **Reuse what exists.** Prefer the project's components. In an app that already has a theme, keep its theme
   mechanism (Ant Design `ConfigProvider`, Tailwind config, CSS variables) and set its values from the tokens through
   `assets/theme.ts`; do not add a second token layer beside it, and do not restyle screens outside the request.
6. **Apply tokens.** In a new project copy `assets/tokens.css` (or wire `assets/theme.ts` into Tailwind, shadcn/ui or
   Ant Design; see `references/design-tokens.md`). Every color, size, radius and shadow comes from a token. A value
   that is missing is a reason to stop and check the scale, not to invent a number. A customer's brand color is an
   override of the brand tokens, not a new profile (`references/design-profiles.md`, section 9).
7. **Implement** from the component specs in `references/components/`, with `assets/components.css` and `examples/` as
   the reference implementation. Write the phone layout together with the desktop one. For a single-file
   deliverable with no build step, inline `assets/tokens.css` and `assets/components.css` whole: pruning them by
   hand loses rules. A product self-hosts its fonts; a standalone demo may load Noto Sans JP from a CDN and should
   say so.
8. **Render it** in a browser at 1440×900, 820×1180 and 390×844 (plus 360 wide for phone screens) with Japanese
   content, and look at the screenshots.
9. **Run the audit.** Static: `node scripts/audit-design.mjs <src dir>`. Rendered:
   `node scripts/audit-design.mjs --url <page url> --screenshots <dir>`, run from a directory where Playwright is
   installed (usually the project root) or with `--playwright <dir>`. It renders one state per URL, so give each
   step of a flow its own URL, for example `?step=2`.
10. **Detect** overflow, clipped or badly wrapped Japanese, misalignment, uneven spacing, contrast and target-size
    problems: the script finds the measurable ones, `references/quality-checklist.md` lists what only eyes can judge.
11. **Refine and re-run** until the audit has no errors, every warning is fixed or explained, and the visual checklist
    passes at every viewport.
12. **Deliver** production-ready code and say what was verified: which viewports were rendered, the audit result, and
    anything not checked.

**No browser available.** Run the static audit, check the phone layout by reading the CSS against
`references/responsive-design.md`, and say plainly that nothing was rendered. Never describe a screen as visually
verified from the code alone.

**Redesigning an existing app.** Change the presentation layer only. Keep business logic, API calls, routes, form
field names, validation and established user workflows as they are. Do not swap the framework or component library.
List the behaviors before you start and check each one afterwards. Migrate in slices (tokens first, then shell, then
one screen type at a time) so each step can ship.

## Profile and density

| Product | `data-jw-profile` | Density | Reference product |
| --- | --- | --- | --- |
| General business SaaS, internal tools | `enterprise` | `standard` | foundation |
| Logistics, trade, shipment tracking | `logistics` | `standard`; `compact` for tables | Ocean Links |
| CRM, customer master, admin consoles | `crm` | `compact` | CarCare console, Ocean Links admin |
| HR, attendance, workforce | `hr` | `standard`; `compact` for monthly tables | WorkPulse |
| Automotive service, workshop, field staff | `automotive` | `large` on floor and counter devices | CarCare |
| Beauty, salon, reservations | `beauty` | `standard` | Hikari Nail |
| Mobile web or LINE Mini App | add `data-jw-platform="line"` to the product's profile | touch (automatic) | Hikari Nail, CarCare phone |

```html
<html lang="ja" data-jw-profile="logistics" data-jw-density="standard">
```

Details, token differences and signature screens: `references/design-profiles.md`.

## Rules that hold in every profile

Each rule fixes a failure found in the source products; the reason is given so edge cases can be judged.

- **Paper, ink, one accent.** Canvas `--jw-color-canvas`, white surfaces, navy ink text (never pure black), one
  chromatic accent. A second accent color makes status unreadable.
- **Red means a problem.** `--jw-color-danger` only for errors, overdue, conflicts and destructive actions. The one
  exception is the calendar convention: red Sundays and holidays, blue Saturdays.
- **Borders, not shadows.** Cards, tables and buttons are flat with a 1px border. Shadows are for things that float
  (dropdown, dialog). No gradients, no glass.
- **Status = label + shape, then color.** Dot, check, ring, diamond, square, dashed outline, left stripe. An urgent
  row gets a 3px stripe, not a red background. Operators print, use poor monitors, and some are color-blind.
- **12px is the floor for Japanese text.** Kanji lose their strokes below it. At standard density the page title is
  20px and nothing on an operational screen is larger except KPI figures (28px); only login and completion screens
  use a 24px title. The `large` density scales these up.
- **Radius 4 / 6 / 10, at most 16 on phone sheets.** Pills only for avatars, switches and filter chips.
- **4px spacing grid** and control heights from tokens: no arbitrary dimensions.
- **Dense, not cluttered.** An operational screen shows its working set at 1440×900 without scrolling. No hero
  sections, no decorative blocks, no card inside a card, equal heights across a row of cards.
- **One primary button per view.** Everything else is secondary or a text action. When the main action is per row
  (approve, confirm), rows carry secondary buttons and the filled button belongs to the bulk action.
- **Touch targets 44px** on phones and tablets; inputs 16px there so iOS does not zoom.
- **Motion is feedback:** 150–220ms on state changes, loops only for loading, `prefers-reduced-motion` honored.
- **Japanese first:** `lang="ja"`, a Japanese font in the stack, `ja-JP` and `Asia/Tokyo` passed explicitly to every
  formatter, 2026/11/24 and 24-hour time, ¥1,280,000, natural です・ます business wording, labels that can grow.

If a screen breaks one of these on purpose, say so in the delivery note.

## Reference map

| Read | When |
| --- | --- |
| `references/design-principles.md` | Starting a new product or needing the reasoning behind the rules |
| `references/design-profiles.md` | Choosing or applying a profile; domain screens and vocabulary; brand override |
| `references/design-tokens.md` | Wiring tokens into CSS, Tailwind, shadcn/ui or Ant Design; adding a token |
| `references/colors.md` | Any color decision, status colors, contrast, mapping an existing palette |
| `references/typography.md` | Fonts, sizes, weights, loading Japanese fonts |
| `references/layout-system.md` | App shell, page anatomy, spacing rhythm, density, alignment |
| `references/components/<name>.md` | Building one component. Read only its file: `app-shell`, `navigation`, `dashboard-kpi`, `data-table`, `search-filter`, `forms`, `buttons`, `selection-controls`, `date-time-pickers`, `status`, `tabs-segmented`, `dialogs`, `drawers`, `toasts`, `login`, `settings`, `profile`, `calendar-scheduling`, `mobile-navigation`, `line-miniapp`, `states` (empty, loading, error). `references/components.md` is the index |
| `references/responsive-design.md` | Tablet and phone behavior, safe areas, overflow prevention |
| `references/japanese-localization.md` | Writing Japanese UI text, formats, terminology, wrapping |
| `references/accessibility.md` | Contrast, focus, keyboard, forms, target size |
| `references/anti-patterns.md` | Reviewing a design that looks generic or AI-generated; what was rejected and why |
| `references/quality-checklist.md` | Before delivery: audit rules, visual review procedure, definition of done |
| `references/repository-analysis.md` | Why a decision was made: evidence across the four source repositories |
| `references/repos/<repo>.md` | What one repository really does, before reusing its pattern: `oceanlinks-frontend`, `CarCare`, `workpulseAsia`, `hikari-nail-line-miniapp` |

Citations such as `CC:web/src/workshop.css:21` point into the company's private repositories as they were on
2026-11-24. They record where a rule came from; the rule stands without opening them.

## Assets and scripts

| File | Use |
| --- | --- |
| `assets/tokens.json` | Source of truth for every token, with its origin (`repo:path:line`) |
| `assets/tokens.css` | Generated CSS variables: base, densities, touch, profiles. Copy into the project |
| `assets/theme.ts` | Generated TypeScript: `tokens`, `resolveTheme`, `tailwindTheme`, `shadcnVariables`, `antdTheme` |
| `assets/components.css` | Reference implementation of every component (`jw-` classes), in sections marked `/* ── Name ── */` |
| `assets/screenshots/` | Rendered screens of the source products and of the examples (`assets/screenshots/INDEX.md` says what each shows and what not to copy from it) |
| `examples/{dashboard,data-table,settings,forms,login,mobile}/` | Complete static screens built only from tokens and components |
| `scripts/audit-design.mjs` | Static and rendered design audit (`--help`, `--self-test`) |
| `scripts/build-tokens.mjs`, `scripts/gen-refs.mjs` | After editing `tokens.json`: regenerate `tokens.css` / `theme.ts`, and the token tables in `references/` (`--check` for CI) |

Look at an example before building the same kind of screen: open the HTML for structure and class usage, and the
matching file in `assets/screenshots/examples/` for the intended result.

## Common mistakes

| Mistake | Instead |
| --- | --- |
| Starting from a generic template and restyling it | Start from the page template in `references/layout-system.md` |
| Hard-coding a hex or px "just this once" | Use the token; if none fits, the design is off the scale |
| Translating English strings to Japanese literally | Write the Japanese label first (`references/japanese-localization.md`) |
| Shrinking the desktop layout for phones | Redesign it: bottom nav, card lists, full-width sheets |
| Declaring done from the code alone | Render, screenshot, look, run the audit |
| Colored badges for every state | Text with a shape; color only where it changes what the user does |
| Fixing small text with an override layer | Change the density or the token |
| Running the full build workflow for a copy fix or a lookup | Route the request first |
