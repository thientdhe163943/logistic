# Select, checkbox, radio and toggle

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: Ocean Links' native select with a drawn chevron and an empty first option (`OL:src/shared/components/ui/SelectField.tsx:36-93`), CarCare's 44px checkbox and radio rows (`CC:web/src/workshop.css:284`), Ocean Links' switch with `role="switch"` and a stated disabled reason (`OL:src/features/shipments/components/shipment-tracking-toggle.tsx:30-84`), and CarCare's phone rule that a switch sits right of its label on one row (`CC:web/src/modalPhone.css:95-106`). Changed: the checked colour is the accent in every profile, and the box is 18px rather than the 16px of WP and HK.

- **Anatomy.** Select: native `<select class="jw-select">` with a first option `選択してください`. Checkbox and radio: `<label class="jw-check">` wrapping the native input and its text, so the label is the hit area. Switch: `<input type="checkbox" role="switch" class="jw-switch">` on the right of its label, usually inside a `jw-setting-row`. A radio or checkbox group is `<fieldset class="jw-field">` with `<legend class="jw-label">` and a `jw-check-group` (options in a wrapping row) or `jw-check-group--grid` (columns of at least 16em).
- **Spacing and size.** Select: `--jw-size-control` (36px) high with `--jw-space-8` (32px) reserved for the chevron. Check row: min-height `--jw-size-control-sm` (32px), box 18px, gap `--jw-space-2` (8px), radius `--jw-radius-sm` (radio `--jw-radius-full`); options in a group are `--jw-space-5` (20px) apart. Switch: 40 × 22px with an 18px thumb.
- **Typography.** Option and label text `--jw-font-size-label` (14px), regular weight; 16px in the select on touch.
- **States.** Checked: `--jw-color-accent` fill with an `--jw-color-on-accent` mark. Hover and focus on the select as inputs; the global focus outline on boxes and switch. Disabled: muted fill, `--jw-color-border`. Invalid select: `aria-invalid="true"`. Indeterminate checkbox (some rows selected): accent fill with a dash. Not in components.css: a disabled switch and a searchable select popup.
- **Behaviour.** Use the native select by default (HK uses it everywhere, `HK:src/app/globals.css:1242-1246`); move to a searchable combobox from the UI library only when the list has to be searched (customers, ports), with the popup on `--jw-radius-lg`, `--jw-shadow-md` and `--jw-z-dropdown`. Use radios when seeing every option helps the choice (CC shows its work types as a radio grid, `CC:web/src/components/NewReservationModal.tsx:485-491`), a select otherwise. A switch takes effect at once; inside a form that has a save button use a checkbox.
- **Responsive.** Nothing changes at 1024 or 768px. Touch: check rows are 44px with a 22px box, the select is 44px. On phones keep label left and switch right in one row; `jw-setting-row` keeps that layout under 560px.
- **Accessibility.** Native inputs, so keyboard and screen reader behaviour is free; `role="switch"` on the switch; the label names the setting, not the state (`メール通知`, not `オン`); a disabled control says why in text or `aria-describedby`, as OL's tracking toggle does; a combobox needs `role="combobox"`, `aria-activedescendant` and arrow keys (`OL:src/shared/components/ui/AutocompleteField.tsx:68-116`).
- **Implementation.** Classes `jw-select`, `jw-check`, `jw-check-group`, `jw-check-group--grid`, `jw-switch`. A switch may sit inside a `jw-check` label, which then is its hit area.
  ```html
  <select class="jw-select" id="branch"><option value="">選択してください</option><option>本店</option></select>
  <label class="jw-check"><input type="checkbox" checked> 完了した案件を表示</label>
  <fieldset class="jw-field"><legend class="jw-label">連絡方法</legend>
    <div class="jw-check-group"><label class="jw-check"><input type="radio" name="ch" checked> 電話</label>
      <label class="jw-check"><input type="radio" name="ch"> メール</label></div>
  </fieldset>
  <label class="jw-check">メール通知 <input class="jw-switch" type="checkbox" role="switch" checked></label>
  ```
  - shadcn/ui + Tailwind: `Select` trigger `h-control rounded-md`, content `rounded-lg shadow-md z-dropdown`; `Checkbox`, `RadioGroup` and `Switch` take their colours from `--primary` and `--input`; give each row `min-h-tap` on touch.
  - Ant Design: `Select` (selected option colours are set in `antdTheme`), `Checkbox`, `Radio.Group`, `Switch`; add `showSearch` only for long lists.
- **Common mistakes.**
  - Mixed select styling in one product: a native arrow in one dialog, a custom chevron in the next (`OL:11-user-edit-dialog-desktop.png`, `OL:07-shipment-create-form-desktop.png`).
  - A 16px box as the whole target (`HK:08-miniapp-booking-confirm-mobile.png`: 16 × 16 glyph). The label row is the target.
  - A switch for a choice that only applies after saving, or a custom two-button toggle where a checkbox would do.
