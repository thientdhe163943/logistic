# Accessibility

Read this when you choose a color pair, build a form, dialog or table, or check a screen before delivery.

Contents: [1 Target](#1-target) · [2 Text contrast](#2-text-contrast) · [3 Non-text contrast](#3-non-text-contrast) · [4 Focus](#4-focus) · [5 Keyboard](#5-keyboard) · [6 Target size](#6-target-size) · [7 Forms](#7-forms) · [8 Status, icons and announcements](#8-status-icons-and-announcements) · [9 Tables](#9-tables) · [10 Motion, zoom and language](#10-motion-zoom-and-language) · [11 What the audit checks](#11-what-the-audit-checks)

Citations name the source repository and file (`CC:web/src/workshop.css:40`); `shots/CC:N` is line N of that repository's rendered-screenshot index (`screenshots/<repo>/INDEX.md`). Token names are written without the `--jw-color-` prefix inside tables.

## 1. Target

- **WCAG 2.2 level AA and JIS X 8341-3:2016 level AA.** The JIS standard is the Japanese adoption of ISO/IEC 40500:2012, which is WCAG 2.0, so a screen that meets WCAG 2.2 AA meets JIS AA with one addition: JIS still lists 4.1.1 構文解析 (parsing), which WCAG 2.2 removed. Keep the markup well formed and every `id` unique.
- **Public bodies and large companies in Japan ask for the result in JIS terms**: a test record per screen and a statement such as 「JIS X 8341-3:2016 適合レベルAAに準拠」. Keep the audit output and the manual checks of section 11 as that record.
- **Criteria new in WCAG 2.2 that this standard touches**: 2.4.11 focus not obscured (sticky header, sticky CTA, bottom navigation), 2.5.7 dragging (boards and calendars), 2.5.8 target size, 3.3.7 redundant entry and 3.3.8 accessible authentication (forms and login).

## 2. Text contrast

Text needs 4.5:1. The 3:1 allowance for large text applies only from 24px regular or 18.66px bold, which in this scale means the bold page title, `--jw-font-size-display` and `--jw-font-size-figure`; treat everything else as normal text. The ratios below were computed from the hex values in `assets/tokens.json` with the WCAG relative-luminance formula. **Bold means below 4.5:1: do not set text in that pair.**

| Text token (base palette) | on `surface` #ffffff | on `canvas` #f4f7f9 | on `surface-muted` #eef3f7 | on `accent-soft` #e7f1fa | on its own soft tint | Rule |
| --- | --- | --- | --- | --- | --- | --- |
| `text` #17345a | 12.54 | 11.65 | 11.22 | 10.96 | — | Anywhere |
| `text-secondary` #3d5674 | 7.55 | 7.02 | 6.76 | 6.60 | — | Anywhere |
| `text-muted` #496382 | 6.19 | 5.76 | 5.54 | 5.42 | — | Anywhere; the color for 12–13px captions |
| `text-subtle` #5f6f82 | 5.14 | 4.78 | 4.60 | **4.50** | — | Restricted: placeholders on white only (4.497 on `accent-soft`) |
| `text-disabled` #8494a6 | 3.10 | 2.88 | 2.78 | 2.71 | — | Disabled controls only, which the criterion exempts; never for information |
| `accent` #0c5ba8 | 6.82 | 6.34 | 6.11 | 5.97 | 5.97 | Links, selected and in-progress states |
| `danger` #b42318 | 6.57 | 6.11 | 5.89 | 5.75 | 5.75 | Error and overdue text |
| `warning` #b45309 | 5.02 | 4.67 | **4.50** | **4.39** | 4.61 | Icons and stripes; as text only on white, canvas or `warning-soft` |
| `warning-strong` #92400e | 7.09 | 6.59 | 6.35 | 6.20 | 6.51 | Warning text on any tint |
| `success` #2f7d4f | 5.04 | 4.68 | 4.51 | **4.41** | **4.43** | Icons and stripes; as text only on white or canvas |
| `success-strong` #256a41 | 6.53 | 6.07 | 5.84 | 5.71 | 5.74 | Success text on any tint |

| Fill or chrome pair | Ratio | Note |
| --- | --- | --- |
| White on `action` #0b2447 / on `accent` #0c5ba8 / on `danger` #b42318 | 15.47 / 6.82 / 6.57 | Primary button; selected and automotive primary; `jw-btn--danger-solid` and the 必須 badge |
| `table-header-fg` #405e80 on `table-header-bg` #eef3f7 | 6.00 | Table headers |
| `sidebar-fg` #e6eef7 and `sidebar-fg-muted` #d3e1ef on the blue sidebar #0c5ba8 (`logistics`, `automotive`) | 5.83 and 5.13 | At rest |
| White over the hover fill (white at 12%) | 5.25 | A hovered item takes `sidebar-active-fg` (white), as CarCare does; `sidebar-fg` would drop to 4.48 there |
| White on the active item fill (white at 18% over #0c5ba8) | 4.60 | CarCare's 22% leaves the label at 4.21 (`CC:web/src/workshop.css:66`), so the token is lowered; the item also carries `aria-current` and weight 600 |
| White on LINE green #06c755 | **2.26** | Restricted, see below |

| Profile | Pairs that differ from the base |
| --- | --- |
| `hr` | `accent` #007a51: 5.38 on white, 5.16 on canvas, 4.77 on `accent-soft`. `text-muted` #586761: 5.95 on white, 5.70 on canvas, at least 5.21 on tints. White on `action` 5.38; white on `brand` #00875a 4.55 |
| `beauty` | `accent` #8f4d46: 6.33 on white, 5.82 on canvas, 4.92 on `accent-soft`. `text-muted` #6a645f: 5.83 on white, 5.37 on canvas, 4.53 to 4.83 on the tints. `warning` #876a44: 4.63 on canvas, **4.07** on `warning-soft`; use `warning-strong` (5.55). White on `brand` #b66b61 is **3.99**: decoration only |

Restricted pairs:

- **`text-subtle` only on white.** It has no headroom on a tint, and placeholders are small Japanese text.
- **White on LINE green only on LINE-owned buttons** (`jw-btn--line`: LINE login, add friend, share). LINE's brand rule fixes the pair at 2.26:1, so keep the label bold and at `--jw-font-size-body-lg` or larger, and never use the green for the product's own actions or for success.
- **Status text on a soft tint uses the `-strong` token**; the plain `success` and `warning` are for icons, dots and stripes.

What the source products shipped: HK's muted grey is 4.04:1 on its paper and is used at 9–11px (`HK:src/app/globals.css:7`, HK analysis §11); WP's green is 4.03:1 on its own soft tint (`WP:src/app/globals.css:64,70`); CC's search placeholder measures 1.83:1 and its empty-state text 3.35:1 (`shots/CC:94`), and its console sets grey text at 2.6:1 (`CC:web/src/platform/dashboard.css:6`). OL keeps a contrast helper in its tests (`OL:src/features/dashboard/components/dashboard-contrast.ts:7-55`); the audit rule `render/contrast` plays that part here.

## 3. Non-text contrast

A control's boundary, a focus indicator and a graphic that carries meaning need 3:1 against what surrounds them (WCAG 1.4.11).

| Element | Token | Ratio | Rule |
| --- | --- | --- | --- |
| Input, select, checkbox and radio outline; switch track | `border-control` #7e8d9f | 3.39 on white, 3.15 on canvas, 3.03 on `surface-muted` (`hr` #808f88: 3.39, 3.24, 3.04; `beauty` #8e847c: 3.66, 3.37, 3.03) | Holds on white, on the canvas and on muted surfaces |
| Focus ring | `focus` #0c5ba8 | 6.82 on white, 6.34 on canvas (`hr` 5.38; `beauty` 6.33). Inside the sidebar and header the ring is `currentColor`: 5.83 on the blue sidebar | Section 4 |
| Card, table and divider lines | `border` #d6e1ec, `border-strong` #c7d5e4 | 1.33 and 1.49 | Decoration: they separate regions and identify no control |
| Status marks | `accent`, `success`, `danger`; `warning-border` #d97706; `neutral` #8494a6 | 6.82, 5.04, 6.57; 3.19; 3.10 | Every mark passes 3:1 on white; each status also has a text label, so the mark never carries the meaning alone |

**Why inputs use `--jw-color-border-control`.** A button is identified by its label, so its outline may be the quiet `border-strong`. An empty input has nothing but its outline. The source products draw inputs with #c7d5e4 at 1.49:1 (`CC:web/src/workshopTheme.ts:15`, measured in `shots/CC:66`) or with no outline at all (`border-transparent bg-input/50`, `WP:src/components/ui/input.tsx:11`); on a low-quality office monitor such a field disappears into the page.

## 4. Focus

One ring for every control in every product: 2px, the accent color, 2px away from the element.

```css
/* in components.css */
:where(button, a, input, select, textarea, summary, [tabindex]):focus-visible { outline: 2px solid var(--jw-color-focus); outline-offset: 2px; }
:is(.jw-input, .jw-select, .jw-textarea):focus-visible { outline: 2px solid var(--jw-color-focus); outline-offset: 0; border-color: var(--jw-color-focus); }
/* chrome: an accent ring on an accent fill would be 1.00:1, so the ring follows the text color */
:is(.jw-sidebar, .jw-header) :is(a, button, summary, [tabindex]):focus-visible { outline-color: currentColor; outline-offset: -2px; }
```

- **The text color on chrome.** Inside the sidebar and header the ring takes `currentColor` with an inward offset, which is white on the blue rail and the ink top bar. CC does this on its blue sidebar (`CC:web/src/workshop.css:57`). The base ring comes from OL's global rule (`OL:src/shared/styles/tailwind.css:175-178`).
- **One ring, not several.** CC has four: 3px blue with a 3px offset in the workshop, orange in public booking, 2px navy in the console, 2px inset on the phone calendar (`CC:web/src/workshop.css:40-41`, `CC:web/src/publicBooking.css:26`, `CC:web/src/platform/console.css:41`, `CC:web/src/pages/phoneCalendar.css:129`). OL has 23 distinct ring values, the commonest a hex that is not a token (OL analysis §2.7).
- **Never remove an outline without an equally visible replacement.** HK sets `outline: none` in 64 places and replaces it with a ring at about 10% alpha, and its global rule omits `select` (`HK:src/app/globals.css:1058`, HK analysis §11); WP's ring is at 30% alpha (`WP:src/components/ui/button.tsx:8`). Audit: `a11y/outline-none`.
- **Use `:focus-visible`**, so a mouse click shows no ring and the keyboard always does. For a control inside a clipping container use `--jw-shadow-focus` (a 2px white gap, then the ring).
- **Keep the focused element in view** under sticky chrome: set `scroll-padding-top: var(--jw-size-header)` on the scroll container, and the height of the sticky CTA or bottom navigation as `scroll-padding-bottom`. HK's fixed chrome is about 228px on a booking screen (HK analysis §11).

## 5. Keyboard

| Rule | How | Evidence |
| --- | --- | --- |
| Skip link first in the DOM | `<a class="jw-skip" href="#main">メインコンテンツへスキップ</a>`, and `<main id="main" tabindex="-1">` | `CC:web/src/Layout.tsx:213,228`, `OL:src/app/layouts/MainLayout.tsx:99-104` |
| Focus order is DOM order | No positive `tabindex`. Where CSS reorders a layout under 768px, check that the tab order still follows the screen | Audit: `a11y/tabindex-positive` |
| Real elements | `<button>` for an action, `<a href>` for navigation. A clickable table row is the link in its primary cell (`a.jw-table__primary`), not a handler on the row | `<tr onClick>` in `HK:src/components/admin/admin-customers-panel.tsx:331` and `WP:src/components/training/today-sessions.tsx:107`; rows opened by double-click in `CC:web/src/pages/StaffTab.tsx:131`; OL makes the row focusable and handles Enter and Space by hand (`OL:src/shared/components/table/data-table.tsx:108-118`). Audit: `a11y/clickable-div` |
| Dialogs, drawers and sheets | Focus moves in on opening, Tab stays inside, Escape closes, focus returns to the opener, the page behind is inert and does not scroll; `role="dialog" aria-modal="true" aria-labelledby`. Use `<dialog>.showModal()` or the library's primitive | OL's modal does all of it (`OL:src/shared/components/ui/Modal.tsx:61-173`), its hand-rolled drawers do not (`OL:src/pages/AdminUsersPage.tsx:960-989`). HK has `aria-modal` 23 times and no focus trap, except where it uses the native element (`HK:src/components/salon/customer-auth.tsx:178-208`, HK analysis §11) |
| A role brings its keyboard model | Menus and tabs move with arrow keys. If you will not build that, render plain buttons. Use one pattern per control | OL menus have `role="menu"` and no arrow keys (OL analysis §11); HK marks tabs three different ways (HK analysis §11) |
| Dragging has another path | Every drag has a menu or form that does the same thing (担当者を変更, 日時を変更) | CC's board registers pointer and touch sensors only; the other path is the edit form (`CC:web/src/pages/SchedulePage.tsx:125`, CC analysis §8) |
| Scrolling regions are reachable | A wide table or board that scrolls is `role="region" tabindex="0"` with an `aria-label` | `OL:src/shared/components/table/data-table.tsx:46-54`, `CC:web/src/pages/DispatchBoard.tsx:213` |

## 6. Target size

| Context | Minimum | Token |
| --- | --- | --- |
| Touch (`pointer: coarse`): every interactive element, icon buttons included | 44 × 44px | `--jw-size-tap-min`; applied automatically by `tokens.css` and `components.css` |
| Pointer | 24 × 24px (WCAG 2.5.8); the smallest control in this standard is 32px | `--jw-size-control-sm` |

- **The label is the hit area** of a checkbox, radio or switch: `<label class="jw-check">` wraps the input and its text. The box is 18px (22px on touch) and the row 32px (44px on touch). CC sets the wrapper to 44px (`CC:web/src/workshop.css:284`), WP extends the hit area with a pseudo-element (`WP:src/components/ui/checkbox.tsx:17`), and HK's 16px checkbox sits in a 44px label row (`shots/HK:125`).
- **The icon may be 16–24px; the button around it is the target** (`jw-icon-btn`).
- CC enforces 44px in 133 CSS rules (`CC:web/src/workshop.css:173-175,284`, CC analysis §10) and OL uses its 44px classes 251 times (OL analysis §10). HK ships a 39px avatar button, 31–32px dialog close buttons, a 30px POS close button and 22–28px search-clear buttons (`HK:src/app/salon-ui.css:87-93`, `HK:src/app/globals.css:488,609`, HK analysis §11). Audit: `render/tap-target`.

## 7. Forms

```html
<div class="jw-field">
  <label class="jw-label" for="tel">電話番号<span class="jw-required">必須</span></label>
  <input class="jw-input jw-input--tel" id="tel" name="tel" type="tel" inputmode="tel" autocomplete="tel"
         required aria-invalid="true" aria-describedby="tel-help tel-error">
  <p class="jw-help" id="tel-help">例：090-0000-0000（ハイフンなしでも入力できます）</p>
  <p class="jw-error" id="tel-error">電話番号を正しく入力してください。</p>
</div>
```

| Rule | Why | Evidence |
| --- | --- | --- |
| A visible label above the field | It stays while the user types and survives 200% zoom | CC lays forms out vertically (CC analysis §4). Audit: `a11y/input-label` |
| 必須 as a text badge (`jw-required`), 任意 as text (`jw-optional`) | A lone red asterisk is color plus a symbol with no words | OL hides its `*` from assistive technology and WP shows only a red `*`, though both have 必須 in their catalogues (`OL:src/shared/components/ui/FormField.tsx:51-55`, `WP:src/components/task-detail/create-task-form.tsx:397`); CC and HK use the badges (`CC:web/src/pages/PublicBookingPage.tsx:272`, `HK:src/components/salon/booking-view.tsx:493`) |
| Error text under the field, joined with `aria-describedby`, and `aria-invalid="true"` on the control | Otherwise a screen reader announces the field and not its error | OL gives the error an id that the input never references (`OL:src/shared/components/ui/FormField.tsx:39,70`). WP reports validation in 203 toasts and sets `aria-invalid` 10 times (WP analysis §11) |
| An error summary on submit | A long form can fail out of sight | An alert box above the submit button (`OL:src/pages/LoginPage.tsx:185-199`); a sticky one in `HK:src/components/salon/booking-view.tsx:537-540`. Use `role="alert"`, list the fields, and move focus to the first invalid one |
| The placeholder is an example, not the label | It vanishes on input and is the lowest-contrast text allowed | Start it with 例： and set it in `text-subtle` on white |
| Keep what was typed, and say so | A user should not enter the same thing twice (WCAG 3.3.7) | 入力内容は保持されています (`OL:src/shared/i18n/resources.ts:3577`); HK keeps the booking draft across the LINE login (`HK:src/components/salon/booking-view.tsx:39-53`) |
| Say why an action is unavailable | A disabled button explains nothing | CC shows the reason above the disabled button (`CC:web/src/components/ReservationDrawer.tsx:241-246`) |
| Login accepts paste and password managers | WCAG 3.3.8 | `autocomplete` values in `japanese-localization.md`, section 7 |
| Related controls share a `<fieldset class="jw-fieldset">` and `<legend>` | The group name is read with each control | `OL:src/pages/RegisterPage.tsx:508-512` |

## 8. Status, icons and announcements

- **Status is never color alone.** A label and a shape come first (`jw-status` variants, the `jw-event` outlines and stripes, the 3px stripe of `is-overdue`). CC codes status by shape (`CC:web/src/workshop.css:518-533`), WP pairs a dot with a label in one shared badge (`WP:src/components/shared/badges.tsx:17-38`), and HK pairs a border color with a label (`HK:src/app/globals.css:6672-6721`). Where CC relies on hue alone, on its phone calendar, the desktop and phone legends explain different things (`CC:web/src/pages/phoneCalendar.css:4-9`, CC analysis §11). View the screen in grayscale: every state must still be identifiable.
- **An icon-only button has a Japanese `aria-label` and a tooltip**: `<button class="jw-icon-btn" aria-label="編集" title="編集">`. The `title` alone is not enough, because it never appears on touch or keyboard; WP relies on 211 of them (WP analysis §11). CC keeps the label when it collapses a button to an icon (`CC:web/src/workshop.css:173-175`). Counter-examples: unnamed ← and → buttons in a date picker (`OL:src/pages/ShipmentsPage.tsx:1245-1266`), unnamed month buttons (`WP:src/components/attendance/my-attendance.tsx:437-445`), and "Close" read aloud in English (`WP:src/components/ui/dialog.tsx:79`). Decorative icons take `aria-hidden="true"`. Audit: `a11y/icon-button-name`, `render/unlabeled-control`, `a11y/img-alt`.
- **Announce what changes without a page load.** Keep the toast container in the DOM from the start: `<div class="jw-toast-region" role="status" aria-live="polite">`. Errors use `role="alert"`, and a loading region uses `role="status"` with `aria-busy`. OL does exactly this (`OL:src/shared/components/feedback/notification-center.tsx:23-30`), as does CC for loading and load errors (`CC:web/src/pages/SchedulePage.tsx:340-344`); HK has four live regions in the whole product (HK analysis §11).
- **A toast carries nothing the user must act on.** It disappears (after 4 seconds in OL, OL analysis §4); an error that needs a decision stays on screen as an inline message or `jw-alert`.
- **Tooltips open on focus as well as hover** and close with Escape; WP opens them with no delay (`WP:src/components/ui/tooltip.tsx:9`).

## 9. Tables

```html
<div class="jw-table-wrap" role="region" aria-label="出荷一覧" tabindex="0">
  <table class="jw-table">
    <caption class="jw-sr-only">出荷一覧（全128件）</caption>
    <thead><tr>
      <th scope="col" aria-sort="descending"><button type="button">出荷日</button></th>
      <th scope="col" class="is-num">数量</th>
    </tr></thead>
    <tbody><tr><td><a class="jw-table__primary" href="/shipments/1">SAMPLE-2026-001</a></td><td class="is-num" data-label="数量">128</td></tr></tbody>
  </table>
</div>
```

- Column headers are `<th scope="col">`. The table has a `<caption>` (it may be `jw-sr-only`) or an `aria-label`. No source analysis records either in use; this is the rule, not a retained practice.
- A sortable header is a `<button>` inside the `<th>`, and only the sorted column carries `aria-sort`, as in `WP:src/components/tasks-views/task-table.tsx:277-300`.
- The link in the primary cell names the row. Row actions that are icons follow section 8, and a selection checkbox is labelled with the row's name.
- Under 768px a `data-cards="true"` table becomes a list of cards. Give each `td` its `data-label`, and add `role="table"`, `role="row"` and `role="cell"`, because changing `display` can drop the table semantics.
- An urgent row is a stripe plus a text label such as 3日超過, never a red row.

## 10. Motion, zoom and language

- **Reduced motion.** `components.css` ends with a global `prefers-reduced-motion: reduce` rule that cuts every animation and transition to 0.01ms. OL, HK and CC have the same rule (`OL:src/shared/styles/tailwind.css:187-193`, `HK:src/app/globals.css:1054-1056`, `CC:web/src/workshop.css:815-817`); WP's page fade and overlay animations ignore the setting (`WP:src/app/globals.css:388-400`, WP analysis §8). Motion never carries information by itself, and only loading indicators loop.
- **Never disable pinch zoom.** WP sets `maximumScale: 1, userScalable: false` (`WP:src/app/layout.tsx:58-59`; audit `a11y/zoom-disabled`). Teams do this to stop iOS zooming into a focused input; the fix is a 16px input, which the touch tokens apply (`OL:src/shared/components/ui/fieldStyles.ts:10`, `WP:src/components/ui/input.tsx:11`). HK's 11.5px note field still zooms (`HK:src/app/salon-ui.css:259`).
- **Text resizes to 200% without loss.** Sizes are `rem` tokens; give text containers `min-height`, never `height`. CC's fixed pixel geometry is where its largest text setting is likeliest to clip (CC analysis §11). Where readers are older, offer `data-jw-density="large"` as a 文字サイズ setting (`CC:web/src/pages/DisplaySettingsTab.tsx:8`).
- **Reflow at 320px.** The page never scrolls sideways; a wide table scrolls inside `jw-table-wrap`. Audit: `render/h-overflow`.
- **Language.** `lang="ja"` on `<html>` in the server-rendered markup (HK serves `vi` first, `HK:src/app/layout.tsx:64`), `lang` on a passage in another language, and Japanese for every string a screen reader speaks. Audit: `a11y/html-lang`, `render/lang`.

## 11. What the audit checks

`node scripts/audit-design.mjs <src>` runs the static rules; `--url <page>` adds the rendered rules at desktop, tablet and phone width when Playwright is installed.

| Rule | Severity | Finds |
| --- | --- | --- |
| `a11y/small-text` | error under 10px, warning under 12px | A font size below the floor for Japanese |
| `a11y/outline-none` | warning | An outline removed with no `:focus-visible` replacement |
| `a11y/tabindex-positive` | warning | A positive `tabindex` |
| `a11y/zoom-disabled` | error | `user-scalable=no` or `maximum-scale=1` |
| `a11y/img-alt`, `render/img-alt` | error | An image without `alt` |
| `a11y/icon-button-name`, `render/unlabeled-control` | warning | A button or control with no accessible name |
| `a11y/clickable-div` | warning | `onClick` on a `div`, `span`, `li`, `td` or `tr` with no role or `tabindex` |
| `a11y/input-label` | warning | An input, select or textarea with no label |
| `a11y/html-lang`, `render/lang` | warning | No `lang`, or Japanese text on a page whose `lang` is not `ja` |
| `render/contrast` | warning | Rendered text below 4.5:1 (3:1 for large text) |
| `render/tap-target` | warning on phone under 44px, info on desktop under 24px | Small interactive elements |
| `render/small-text`, `render/clipped-text` | warning | Rendered text under 12px; text clipped with no ellipsis |
| `render/h-overflow` | error | A page wider than its viewport |
| `render/font-jp` | info | A body font stack that names no Japanese family |
| `render/load-failed`, `render/skipped` | error, warning | The page could not be audited, or the rendered checks did not run |

What needs a person:

- **Keyboard pass** of each flow: order, visible focus on every surface including dark chrome, nothing hidden under sticky bars, dialogs that trap and restore focus, Escape, and a non-drag path for every drag.
- **Screen-reader pass in Japanese** with NVDA or PC-Talker on Windows and VoiceOver on iOS: icon buttons have Japanese names, an error is read with its field, a toast is read once, a dialog announces its title, and cards under 768px read in a sensible order.
- **Contrast the script cannot compute**: text over images, gradients and translucent fills, such as the dark-chrome hover and active rows in section 2.
- **Grayscale, 200% zoom, 320px width, `large` density and reduced motion**, each with real Japanese data.
- **Wording**: every error says how to fix it, and every link and button makes sense when read alone.
