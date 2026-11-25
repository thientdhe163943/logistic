# Drawers

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: the Ocean Links shipment drawer, a right panel over the list that becomes a full screen on phones and has its own URL (`OL:src/features/shipments/utils/shipment-detail-shell.ts:1-7`, `OL:05-shipment-detail-desktop.png`), and CarCare's reservation drawer: facts as a definition list, then only the status changes that are valid, then a separated management row (`CC:web/src/components/ReservationDrawer.tsx:142-300`, `CC:web/src/workshop.css:606-639`). Changed: one width, `--jw-size-drawer` (480px), where OL goes up to 1020px and CC uses 680px; a record that needs more room gets a detail page.

- **Anatomy.** `jw-drawer` as a flex column: header (title, for example `山田 太郎 様`, and a close button) → scrolling body (`jw-dl` facts, `jw-tabs`, lists) → pinned footer with the actions. The drawer has no part classes of its own: reuse `jw-dialog__header`, `jw-dialog__body` and `jw-dialog__footer` inside it.
- **Spacing and size.** Width `min(100%, 480px)`, full height, 1px left border, `--jw-shadow-lg`, `--jw-z-drawer`. `jw-dl`: label column 7–10em, rows padded `--jw-space-3` (12px) with a `--jw-color-border-subtle` rule between them and none after the last.
- **Typography.** Title 18px bold; `dt` 14px muted; `dd` 14px; the key identifier (plate, B/L number) semibold on its own line.
- **States.** Loading: spinner and sentence in the body with the close button still usable (`OL:src/pages/ShipmentsPage.tsx:790-812`). Access denied and not found are explained inside the drawer (`OL:src/pages/ShipmentsPage.tsx:813-836`). The row that opened it stays marked `aria-selected="true"`. A disabled action shows its reason above the button (`CC:web/src/components/ReservationDrawer.tsx:241-246`).
- **Behaviour.** The drawer is non-modal on desktop: the list stays usable, clicking another row swaps the content, Escape closes and returns focus to the row. Give the open record a URL so links and the back button work. A long edit form belongs in a dialog or a page, not in the drawer. A slide-in transition, if added, takes `--jw-duration-slow` (300ms).
- **Responsive.** Unchanged at 1024px. Under 768px it becomes a bottom sheet, full width, at most `90dvh`, top corners 16px; it then covers the list, so make it modal: put it inside `jw-scrim jw-scrim--drawer` and trap focus. `jw-dl` stacks label over value under 560px.
- **Accessibility.** `role="dialog"` with `aria-labelledby`, plus `aria-modal="true"` only when it is modal (inside `jw-scrim--drawer`, as on phones); move focus to the heading on open; a 44px close button labelled `閉じる`. OL's user drawer shows the gap to avoid: `aria-modal` without a focus trap (`OL:src/pages/AdminUsersPage.tsx:979-989`).
- **Implementation.** Classes `jw-drawer`, `jw-scrim--drawer` (the backdrop of a modal drawer, with the drawer inside it), `jw-dl`, the `jw-dialog__*` parts.
  ```html
  <aside class="jw-drawer" role="dialog" aria-labelledby="dr">
    <div class="jw-dialog__header"><h2 class="jw-dialog__title" id="dr">山田 太郎 様</h2>
      <button class="jw-icon-btn" aria-label="閉じる">…</button></div>
    <div class="jw-dialog__body">
      <dl class="jw-dl"><dt>電話番号</dt><dd class="jw-num">03-0000-0000</dd>
        <dt>状態</dt><dd><span class="jw-status jw-status--progress">作業中</span></dd></dl>
    </div>
    <div class="jw-dialog__footer"><button class="jw-btn">編集</button><button class="jw-btn jw-btn--primary">作業完了にする</button></div>
  </aside>
  ```
  - shadcn/ui + Tailwind: `Sheet side="right"` with `w-drawer max-w-full rounded-none shadow-lg` and `modal={false}` on desktop; `side="bottom"` with `rounded-t-2xl max-h-[90dvh]` under `md`.
  - Ant Design: `Drawer width={480} mask={false}` on desktop, `placement="bottom"` on phones; facts in `Descriptions column={1}`.
- **Common mistakes.**
  - Actions that fall off the bottom: `編集` is cut by the window edge and a disabled `メール` button wraps alone (`CC:08-reservation-drawer-desktop.png`). Pin the footer and let the body scroll.
  - The most important field shown as plain muted text: CC prints the status that way in its drawer (`CC:output/ui/reservation-drawer-updated.png`). Put a `jw-status` beside the title.
  - A tablet layout that spends a full line per fact and leaves most of the width empty (`OL:05-shipment-detail-tablet.png`). Keep the label and value in two columns down to 560px.
