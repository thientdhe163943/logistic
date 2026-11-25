# Search and filtering

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: the Ocean Links toolbar (`OL:src/shared/components/table/data-table-toolbar.tsx:30-107`), CarCare's list toolbar that re-flows by container width (`CC:web/src/components/ui.tsx:12-20`, `CC:web/src/workshop.css:214-223`), Ocean Links' phone filter sheet with an active-count chip (`OL:src/features/shipments/components/shipment-mobile-filter-sheet.tsx:45-141`) and CarCare's status chips with counts (`CC:web/src/pages/SchedulePage.tsx:278-296`). Changed: one toolbar recipe; the search field is capped at 360px so filters stay on the first row.

- **Anatomy.** In order: `jw-search` (icon + `jw-input type="search"`) → filters (`jw-select` or `jw-chip`) → `条件をクリア` ghost button, shown only while a filter is active → `jw-toolbar__spacer` → result count → view controls (`jw-segmented`, column picker) → the primary action when the page has no page header.
- **Spacing and size.** Toolbar padding 12 × 16px, gap `--jw-space-2` between rows and `--jw-space-3` between items; search `flex: 1 1 240px`, max 360px, icon inset `--jw-space-3`, text inset `--jw-space-8` (32px); chip min-height `--jw-size-control-sm` (32px), padding 0 × 12px, radius `--jw-radius-full`.
- **Typography.** Input 14px (16px on touch); chip 13px, medium when pressed; count 13px muted tabular.
- **States.** Chip pressed: `aria-pressed="true"` → `--jw-color-accent-soft` fill with accent border and text. Loading: keep the previous rows while refetching (WP keeps previous data in 21 places) and set `aria-busy`. No match: its own empty text with a clear-filters action, different from an empty database (`OL:src/pages/ShipmentsPage.tsx:555-557`). Error: the toolbar stays usable above the alert (`OL:src/pages/ShipmentsPage.tsx:577-590`).
- **Behaviour.** Toolbar filters apply on change; an advanced search with many fields is a form with `検索` and `クリア` buttons (`OL:03-dashboard-full-desktop.png`). Keep filter state in the URL so a list can be bookmarked and a KPI can link to it (`OL:src/features/dashboard-home/components/dashboard-kpi.tsx:141`, `CC:web/src/pages/SchedulePage.tsx:66-72`). Show what is active: the filter button's label becomes the active filter names on desktop and carries a count on phones (`OL:src/pages/ShipmentsPage.tsx:711-725`).
- **Responsive.** The row wraps; keep the reading order search → filters → actions when it does. Under 768px the search takes a full row, the filters collapse into one `絞り込み` button that opens a sheet (a `jw-dialog`, which becomes a bottom sheet) with the apply and clear buttons pinned, and the primary action is full width.
- **Accessibility.** `<input type="search" aria-label="顧客を検索" autocomplete="off" spellcheck="false">` (`OL:src/shared/components/table/data-table-toolbar.tsx:51-62`); the placeholder lists the searchable fields but is not the label; chips are `<button aria-pressed>` inside `role="group"` with a label (`HK:src/components/salon/booking-view.tsx:349-351`); the result count is `role="status"`.
- **Implementation.** Classes `jw-toolbar`, `jw-toolbar__spacer`, `jw-search`, `jw-chip`.
  ```html
  <div class="jw-toolbar">
    <div class="jw-search">
      <svg class="jw-icon-sm" aria-hidden="true">…</svg>
      <input class="jw-input" type="search" aria-label="顧客を検索" placeholder="名前・電話番号で検索">
    </div>
    <div role="group" aria-label="状態">
      <button class="jw-chip" aria-pressed="true">進行中 <span class="jw-num">8</span></button>
      <button class="jw-chip" aria-pressed="false">完了 <span class="jw-num">24</span></button>
    </div>
    <span class="jw-toolbar__spacer"></span>
    <span class="jw-muted jw-num" role="status">32件</span>
  </div>
  ```
  - shadcn/ui + Tailwind: `Input` with a leading icon (`h-control pl-8`), `Select`, `Toggle` chips (`h-control-sm rounded-full text-small`), `Sheet side="bottom"` for the phone filters.
  - Ant Design: `Input` with `prefix` and `allowClear`, `Select`, `Tag.CheckableTag`, `Space wrap`; phone filters in `Drawer placement="bottom"`.
- **Common mistakes.**
  - Filter triggers and placeholders cut mid-word: `すべて — 権限ロ` at all three widths (`WP:11-users-table-desktop.png`), `名前・電話番号・メー…` (`CC:28-new-reservation-modal-mobile.png`). Size the control to its longest option and keep the placeholder short.
  - Active filters that cannot be seen once the popover or sheet closes.
  - One sentence for both "no data yet" and "nothing matches": the user cannot tell whether to create or to clear.
