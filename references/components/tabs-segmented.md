# Tabs and segmented controls

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: Ocean Links' underline tabs with a 2px accent line (`OL:src/features/shipments/components/shipment-detail-section-nav.tsx:18-48`) and its segmented control with `role="group"` and `aria-pressed` (`OL:src/pages/ShipmentsPage.tsx:625-694`); WorkPulse's scrollable tab bar that brings the active tab into view (`WP:src/components/organization/org-page-tabs.tsx:20-84`). Changed: CarCare's solid pill tabs (48px, navy fill) are replaced by the underline for page sections, and the pill look survives only as the segmented control for view modes.

- **Anatomy.** Tabs: `jw-tabs` (the tablist, 1px bottom rule) > `jw-tab` buttons with an optional `jw-tab__count`, followed by the panels. Segmented: `jw-segmented` track > two to four `jw-segmented__item` buttons with short labels (`日` / `週` / `月`, `簡易` / `標準` / `詳細`).
- **Spacing and size.** Tab min-height `--jw-size-control` (36px), side padding `--jw-space-4` (16px), `--jw-space-1` between tabs, underline `--jw-border-width-strong` (2px). Segmented track: padding 2px, radius `--jw-radius-md`; item 6px shorter than a control, side padding `--jw-space-3`, radius `--jw-radius-sm`, so the track lines up with neighbouring inputs.
- **Typography.** `--jw-font-size-label` (14px) medium, semibold when selected, no wrap; count 12px tabular muted.
- **States.** Tab: muted text, hover `--jw-color-text`, selected `aria-selected="true"` → accent text and underline. Segmented item: selected (`aria-pressed="true"` or `aria-selected="true"`) → `--jw-color-surface` fill, accent text and a 1px ring. No sliding ink bar or animated thumb (`CC:web/src/components/ui.tsx:9` turns tab animation off).
- **Behaviour.** Tabs switch panels of the same record and the selected tab is in the URL; a segmented control changes how the same data is shown and applies at once. With more options than fit, tabs scroll and a segmented control becomes a `jw-select` (OL turns its chart period control into a native select on phones, `OL:src/features/dashboard/components/admin-dashboard-overview.tsx:335-352`).
- **Responsive.** `jw-tabs` scrolls sideways with the scrollbar hidden: scroll the selected tab into view and never let a label wrap. Touch: tabs and segmented items are 44px high.
- **Accessibility.** `role="tablist"` with `role="tab"`, `aria-selected`, `aria-controls`, a roving `tabindex` and Left/Right keys (OL's tabs set the roles but have no arrow keys); panels `role="tabpanel"` with `aria-labelledby`. A segmented control is `role="group"` with `aria-label` and `aria-pressed` buttons.
- **Implementation.** Classes `jw-tabs`, `jw-tab`, `jw-tab__count`, `jw-segmented`, `jw-segmented__item`.
  ```html
  <div class="jw-tabs" role="tablist" aria-label="顧客情報">
    <button class="jw-tab" role="tab" id="t1" aria-selected="true" aria-controls="p1">車両<span class="jw-tab__count">3</span></button>
    <button class="jw-tab" role="tab" id="t2" aria-selected="false" aria-controls="p2" tabindex="-1">予約履歴</button>
  </div>
  <div role="tabpanel" id="p1" aria-labelledby="t1">…</div>
  <div class="jw-segmented" role="group" aria-label="表示">
    <button class="jw-segmented__item" aria-pressed="true">日</button>
    <button class="jw-segmented__item" aria-pressed="false">週</button>
  </div>
  ```
  - shadcn/ui + Tailwind: `Tabs` with the list restyled to `h-control gap-1 rounded-none border-b border-line bg-transparent p-0` and an underline trigger; `ToggleGroup type="single"` in a `rounded-md border border-line bg-surface-muted p-0.5` track for the segmented control.
  - Ant Design: `Tabs animated={false}` (ink and selected colours are set in `antdTheme`); `Segmented` for view modes.
- **Common mistakes.**
  - A tab label that wraps or is clipped: `基本情` / `報` (`OL:05-shipment-detail-mobile.png`), `設定の変` cut at 1440px with eight tabs (`CC:15-settings-desktop.png`). Scroll the bar, or move a long list of sections to the settings side nav.
  - Several implementations of one look: three in CC and WP, six with three different ARIA patterns in HK.
  - Pill tabs everywhere, with a filled count bubble on each (anti-AI: pill overuse).
