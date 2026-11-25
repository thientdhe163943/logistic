# Status indicators

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: CarCare's rule that status is carried by shape and words as well as colour (`CC:DESIGN.md:18`, `CC:web/src/workshop.css:518-533`) and its flattening of pills to text inside tables (`CC:web/src/workshop.css:187`); WorkPulse's dot plus label (`WP:src/components/shared/badges.tsx:17-18`). Changed: success and warning keep their own colours (CC renders every non-grey status pill in one blue, so three states look identical: `CC:web/src/workshop.css:113`), the dot and label stand without a pill, and there are at most five semantic colours.

- **Anatomy.** `jw-status` = 8px shape + label. Six shapes, so no two states differ by colour alone: grey dot (neutral), accent dot (`--progress`), hollow accent ring (`--pending`, awaiting confirmation), green check mark (`--done`), amber diamond (`--warning`), red square with red text (`--danger`). `jw-tag` is a quiet rectangle for attributes (customer type, role, plan), not for workflow state. Related marks: `tr.is-overdue` stripe, `jw-kpi--attention`, `jw-event--*`, `jw-required` and `jw-optional`.
- **Spacing and size.** Shape 8px, gap `--jw-space-1-5` (6px); tag padding 2 × 8px, radius `--jw-radius-sm` (4px); stripes `--jw-border-width-stripe` (3px).
- **Typography.** Status 13px medium, no wrap; tag 12px medium. Write the state as the operator says it: `作業中`, `完了`, `期限超過`.
- **States.** The indicator is itself a state display and has no hover. A status the user can change is a `jw-select` or a menu button showing the same label, with only the valid transitions offered (`CC:web/src/components/ReservationDrawer.tsx:167-300`).
- **Responsive.** Unchanged at every width. In a card list the status sits on the first line beside the title; it never wraps (HK's chip breaks into `予約確` / `定` on a tablet, `HK:31-admin-appointments-calendar-tablet.png`).
- **Accessibility.** The label is always present, so nothing depends on colour or on the `::before` shape; counts on navigation and bells are announced through `aria-label`; a legend, when a screen needs one, is built from the same classes so it cannot drift (`CC:web/src/pages/DispatchBoard.tsx:146-170`).
- **Implementation.** Classes `jw-status` (`--progress --pending --done --warning --danger`), `jw-tag` (`--accent --success --warning --danger`).
  ```html
  <span class="jw-status">未着手</span>
  <span class="jw-status jw-status--pending">仮予約</span>
  <span class="jw-status jw-status--progress">作業中</span>
  <span class="jw-status jw-status--done">完了</span>
  <span class="jw-status jw-status--warning">確認待ち</span>
  <span class="jw-status jw-status--danger">期限超過</span>
  <span class="jw-tag">法人</span>
  ```
  - shadcn/ui + Tailwind: a `StatusLabel` component, `inline-flex items-center gap-1.5 text-small font-medium whitespace-nowrap` with a `size-2` shape; leave shadcn's `Badge` for attribute tags (`rounded-sm bg-surface-muted text-caption`).
  - Ant Design: `Badge status="processing" text="作業中"` gives the dot and label; `Tag` (neutralised in `antdTheme`) for attributes. Do not pass `Tag color="orange"`.
- **Common mistakes.**
  - One colour per status value, eleven hue families deep (WP), or a filled pill in every row (anti-AI: badge and coloured-background overuse).
  - The same status defined in four places (`CC:web/src/components/ui.tsx:99-106`, `CC:web/src/lib.ts:102-116`). Map status to label and class once.
  - Count badges under 12px: 11px in CC (`CC:web/src/components/workshopHeader.css:44`), 10px in OL, 9px in WP.
