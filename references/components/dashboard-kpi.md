# Dashboard and KPI cards

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: CarCare's home, numbers first with the tone on the card's top edge and an explicit all-clear state (`CC:web/src/pages/HomePage.tsx:33-81`, `CC:web/src/pages/home.css:35-73`), and Ocean Links' KPI cards that link into a pre-filtered list (`OL:src/features/dashboard-home/components/dashboard-kpi.tsx:57-101,141`). Changed: figure 28px instead of CC's 50px, a 3px attention edge instead of 6px, no card shadow (OL), no tinted icon tile (`WP:src/components/attendance/my-attendance.tsx:618-645`), and one KPI recipe where WP has ten.

- **Anatomy.** `jw-kpi-grid` of three or four `jw-kpi` → attention list (`jw-card`: header, rows that each link to the item) → main `jw-card` with a table. A KPI is `__label` → `__value` (+ `__unit`) → `__meta` (a second number, for example `うち引き渡し待ち 2件`). Add a `最終更新 14:05` line with a refresh `jw-icon-btn` when data polls (`CC:web/src/pages/HomePage.tsx:93-98`).
- **Spacing and size.** Grid gap `--jw-space-4` (16px); equal columns through `data-cols="4"` or `data-cols="3"` on `jw-kpi-grid`, and `repeat(auto-fit, minmax(min(100%, 200px), 1fr))` for any other count; KPI padding `--jw-space-4`, inner gap `--jw-space-1`; radius `--jw-radius-md`; card header 12 × 16px, body 16px.
- **Typography.** Label 13px medium `--jw-color-text-secondary`; value `--jw-font-size-figure` (28px) bold, tabular, line-height tight; unit 14px muted; meta 12px muted tabular; card title 16px semibold.
- **States.** Attention: `jw-kpi--attention` (3px `--jw-color-danger` top edge and figure) only when something is overdue or conflicting. Loading: `aria-busy="true"` with `-` or a skeleton at the final height (`OL:src/features/dashboard-home/components/dashboard-kpi.tsx:74,80`). Stale: keep the old numbers and turn the update line to danger with `最新の情報を取得できませんでした` (`CC:web/src/pages/HomePage.tsx:152`). All clear: say so, `対応が必要な項目はありません` (`CC:web/src/pages/HomePage.tsx:59`). Each block fails on its own with a retry button. A KPI that opens the filtered list is an `<a class="jw-kpi">`: text keeps its colours and the border turns accent on hover, as in OL.
- **Responsive.** `data-cols="4"`: four across, then 2 × 2 under 1024px and on phones. `data-cols="3"`: three across, one per row under 768px. Without the attribute the grid auto-fits 200px columns, which would drop four cards to 3 + 1 on a tablet. The attention edge keeps its label level with the neighbouring cards. CC shows why full-width cards fail on a tablet: three stacked cards of 195px each (`CC:19-home-tablet.png`).
- **Accessibility.** Wrap the row in `<section aria-label="本日の主要指標">` (`HK:src/components/admin/admin-dashboard.tsx:1534`); label before value in the DOM; an attention KPI also says why in words (`期限超過 3件`); the update line is a polite live region.
- **Implementation.** Classes `jw-kpi-grid` (`data-cols`), `jw-kpi`, `jw-kpi--attention`, `jw-card`.
  ```html
  <section class="jw-kpi-grid" data-cols="4" aria-label="本日の主要指標">
    <a class="jw-kpi" href="/jobs?status=progress">
      <span class="jw-kpi__label">作業中</span>
      <span class="jw-kpi__value">12<span class="jw-kpi__unit">件</span></span>
      <span class="jw-kpi__meta">うち前日からの継続 3件</span>
    </a>
    <div class="jw-kpi jw-kpi--attention">…</div>
  </section>
  ```
  - shadcn/ui + Tailwind: `Card` as `rounded-md border border-line shadow-none p-4`; value `text-figure font-bold tabular-nums`; grid `grid gap-4 grid-cols-2 lg:grid-cols-4` for four cards.
  - Ant Design: `Card size="small"` + `Statistic` with `valueStyle={{ fontSize: 'var(--jw-font-size-figure)', fontWeight: 700 }}`; `antdTheme` sets the card radius.
- **Common mistakes.**
  - Tall equal-height panels with blank lower halves (`WP:02-dashboard-desktop.png`, `WP:04-attendance-clock-desktop.png`): hero-scale whitespace on an operational screen. The KPI row, the attention list and the first table rows fit in 1440×900.
  - An orphan tile: five tiles in two columns (`WP:28-attendance-team-tablet.png`), or four auto-fitted cards falling 3 + 1. Show three or four KPIs and set `data-cols`.
  - Decorative emphasis: one inverted dark card among four (`HK:26-admin-dashboard-desktop.png`), coloured icon squares. Emphasis is reserved for `jw-kpi--attention`.
  - A label that truncates (`システム全体…`, `WP:11-users-table-desktop.png`). Shorten the label; do not shrink the type.
