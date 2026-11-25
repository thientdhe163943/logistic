# Buttons and icon buttons

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: the Ocean Links button, ink fill for the primary action, 6px radius, colour-only feedback (`OL:src/shared/components/ui/buttonVariants.ts:3-30`); the WorkPulse size ladder of 36 and 32px (`WP:src/components/ui/button.tsx:7-40`); CarCare's icon-only buttons that keep their name (`CC:web/src/workshop.css:173-175`, `CC:web/src/pages/TasksPage.tsx:117-121`). Changed: `--sm` is really smaller (OL's `sm` keeps the full height) and the outline button is the default so the primary stands alone. Kept: WP's 1px press offset (`WP:src/components/ui/button.tsx:8`).

- **Anatomy.** Optional leading icon (`jw-icon-sm`) → label. Variants: default (outline, secondary actions), `--primary` (one per view), `--ghost` (text action in the accent colour), `--danger` (outline, opens a destructive flow), `--danger-solid` (the confirming button inside the dialog), `--line` (LINE-owned actions only). Sizes `--sm`, default, `--lg`; `--block` for full width. `jw-icon-btn` is a square icon-only button, `--bordered` when it stands next to outlined controls.
- **Spacing and size.** Height `--jw-size-control` (36px), `--sm` `--jw-size-control-sm` (32px), `--lg` `--jw-size-control-lg` (44px); side padding `--jw-space-4` (16px), 12px small, 24px large; icon gap `--jw-space-1-5` (6px); radius `--jw-radius-md` (6px); 1px border; no shadow; `--jw-space-2` (8px) between buttons.
- **Typography.** `--jw-font-size-label` (14px) medium, no wrap; `--sm` 13px; `--lg` 16px semibold. Labels are verbs that name the result: `保存する`, `予約を登録`, `削除する`.
- **States.** Hover: `--jw-color-surface-muted` (primary `--jw-color-action-hover`, danger `--jw-color-danger-soft`, ghost `--jw-color-accent-soft`; `--danger-solid` and `--line` keep their fill and darken slightly). Focus: the global 2px `--jw-color-focus` outline, offset 2px. Disabled: `disabled` or `aria-disabled="true"` → muted fill, `--jw-color-text-disabled`, and a visible reason nearby (`CC:web/src/components/ReservationDrawer.tsx:241-246`). Busy: `aria-busy="true"` keeps the colour, dims to 72% and blocks the pointer; change the label to `保存中…` and ignore keyboard activation in the handler. Pressed (`:active`): the button moves down 1px.
- **Responsive.** Under 768px the primary action of a page header, form or dialog goes full width at 44px. Touch: every button is at least 44px high through the control tokens, and `jw-icon-btn` gets a 44 × 44px minimum.
- **Accessibility.** `<button type="button">` for actions and `<a class="jw-btn">` for navigation; an icon-only button needs `aria-label`, and `title` for the hover hint; never encode meaning by colour alone, a destructive button says what it destroys.
- **Implementation.** Classes `jw-btn` with `--primary --danger --danger-solid --ghost --sm --lg --block --line`; `jw-icon-btn`, `jw-icon-btn--bordered`.
  ```html
  <button class="jw-btn jw-btn--primary">保存する</button>
  <button class="jw-btn">キャンセル</button>
  <button class="jw-btn jw-btn--danger">削除する</button>
  <button class="jw-btn jw-btn--primary" aria-busy="true">保存中…</button>
  <button class="jw-icon-btn" aria-label="再読み込み" title="再読み込み"><svg class="jw-icon" aria-hidden="true">…</svg></button>
  ```
  - shadcn/ui + Tailwind: `Button` variants `default` (from `--primary`), `outline`, `ghost`, `destructive`; set sizes to `h-control`, `h-control-sm`, `h-control-lg`, `rounded-md shadow-none` in `buttonVariants` and keep the 1px press offset.
  - Ant Design: `Button type="primary" | "default" | "text"` and `danger`; `antdTheme` removes button shadows and sets weight 500; add `<ConfigProvider button={{ autoInsertSpace: false }}>` so antd does not put a space between two kanji (`CC:web/src/main.tsx:39`).
- **Common mistakes.**
  - Several primary recipes: five in HK (41, 38, 52, 41 and 48px), two primary colours in OL, bright blue beside navy (`OL:03-dashboard-full-desktop.png`, `OL:04-shipments-table-desktop.png`).
  - Raw `<button>` elements beside the shared component (190 raw against 388 shared in WP). Every button goes through one component.
  - Icon buttons without a name: month arrows in WP (`WP:src/components/attendance/my-attendance.tsx:437-445`) and bare `←` / `→` in OL's picker (`OL:src/pages/ShipmentsPage.tsx:1245-1266`).
  - Pill buttons (22px radius, `HK:src/app/globals.css:614`) and more than one primary button in a view (anti-AI: over-rounded controls, pill overuse).
