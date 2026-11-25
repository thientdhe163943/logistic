# Settings pages

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: WorkPulse's attendance settings: a sticky section list beside one section card, a chip row on phones, and an unsaved marker with revert and save in the card footer (`WP:src/components/attendance/attendance-settings.tsx:237-240,272,294-306`); CarCare's display settings, a text-size choice with a live preview and a reset (`CC:web/src/pages/DisplaySettingsTab.tsx:8-36`). Changed: a 200px section list instead of 240px, and a side list instead of CarCare's eight pill tabs, which clip at 1440px (`CC:15-settings-desktop.png`).

- **Anatomy.** `jw-page-header` → `jw-settings` grid: `jw-settings__nav` (in-page links as `jw-nav-item`) + a column of `jw-card` sections. A section is header (title) → `jw-setting-row`s (`__label`, `__desc`, `__control`) → footer with `保存する` when the section has fields to submit. Destructive settings come last in their own section.
- **Spacing and size.** Grid `200px minmax(0, 1fr)`, gap `--jw-space-6` (24px); nav sticky below the header; row padding `--jw-space-4` (16px), 1px `--jw-color-border-subtle` between rows, label and control `--jw-space-6` apart; form-like sections keep `--jw-size-form-max`.
- **Typography.** Row label 14px medium; description 13px muted; section title 16px semibold. Describe the effect of a setting, not its name again.
- **States.** Current section: `aria-current="true"` → accent-soft fill and accent text. A switch row applies at once and confirms with a toast; a section with fields shows `未保存の変更があります` beside its buttons until saved or reverted, and leaving with unsaved changes asks first (`HK:src/components/admin/admin-payroll-panel.tsx:159`). Saving: button `aria-busy`. A setting the user may not change is shown disabled with the reason.
- **Responsive.** Under 1024px the nav becomes a horizontal scroller above the content. Under 560px a row stacks, control under the text, except a switch, which stays on the right.
- **Accessibility.** `<nav aria-label="設定メニュー">`; each section is a `<section>` labelled by its heading; a row is a `<label>` when it holds one control, so the text is the hit area; the density choice (`標準` / `大きい`) is a radio group with a live preview, as in CC.
- **Implementation.** Classes `jw-settings`, `jw-settings__nav`, `jw-setting-row`, `__label`, `__desc`, `__control`.
  ```html
  <div class="jw-settings">
    <nav class="jw-settings__nav" aria-label="設定メニュー">
      <a class="jw-nav-item" href="#notify" aria-current="true">通知</a><a class="jw-nav-item" href="#display">表示</a>
    </nav>
    <section class="jw-card" id="notify" aria-labelledby="notify-t">
      <div class="jw-card__header"><h2 class="jw-card__title" id="notify-t">通知</h2></div>
      <label class="jw-setting-row"><span class="jw-setting-row__label">メール通知</span>
        <span class="jw-setting-row__desc">予約の変更をメールで受け取ります</span>
        <span class="jw-setting-row__control"><input class="jw-switch" type="checkbox" role="switch" checked></span></label>
    </section>
  </div>
  ```
  - shadcn/ui + Tailwind: `grid gap-6 lg:grid-cols-[200px_minmax(0,1fr)]`, nav `lg:sticky lg:top-[calc(var(--jw-size-header)+1.5rem)]`, rows `flex items-center justify-between gap-6 p-4 border-b border-line-subtle`.
  - Ant Design: `Anchor` for the section list, a `Card` per section, `Form` rows with `Switch`; `Tabs tabPosition="left"` only when sections are separate routes.
- **Common mistakes.**
  - Every setting on one long page with a single save button at the bottom: the user cannot tell what was saved.
  - Settings reached only through sidebar child items, with no in-page list of sections (`OL:08-settings-storage-desktop.png`).
  - Native `window.confirm` on guarded actions (`OL:src/pages/AdminSettingsPage.tsx:286,503,518`).
