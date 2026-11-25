# Dialogs and confirmation modals

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: Ocean Links' modal for behaviour: `role="dialog"`, `aria-modal`, labelled and described, focus trap, Escape, scroll lock and focus restore (`OL:src/shared/components/ui/Modal.tsx:61-171`); CarCare for layout: fixed header, scrolling body, fixed footer (`CC:web/src/workshop.css:225-231`) and the phone sheet with pinned actions (`CC:web/src/modalPhone.css:26-81`); Hikari and CarCare for wording (`HK:src/components/salon/mypage-view.tsx:375-399`, `CC:web/src/components/NewReservationModal.tsx:301-306`). Changed: no backdrop blur (OL, HK), a 10px radius instead of 16–18px (WP, HK), and one dialog where OL has four and HK five.

- **Anatomy.** `jw-scrim` > `jw-dialog` (`--sm` 400px for confirmations, default 560px for forms, `--lg` 800px) > `jw-dialog__header` (`jw-dialog__title` + close `jw-icon-btn`) → `jw-dialog__body` (the only part that scrolls) → `jw-dialog__footer` (secondary action, then the primary action at the right end).
- **Spacing and size.** Widths `--jw-size-dialog-sm`, `--jw-size-dialog`, `--jw-size-dialog-lg`; header padding 16 × 20px, body `--jw-space-5` (20px), footer 12 × 20px; radius `--jw-radius-lg` (10px); `--jw-shadow-lg`; scrim `--jw-color-scrim` with `--jw-space-6` margin; max height `100dvh` minus 48px; `--jw-z-modal`.
- **Typography.** Title `--jw-font-size-heading` (18px) bold; body 14–15px; buttons as usual.
- **States.** Open and closed; submitting (primary button `aria-busy`, Escape and close disabled while the request runs); error (a `jw-alert--danger` at the top of the body, input kept). An enter transition is not in components.css: if you add one, fade opacity over `--jw-duration-base`.
- **Behaviour.** On open move focus into the dialog: the first field of a form, the least destructive button of a confirmation. Tab cycles inside; Escape and the close button dismiss; focus returns to the element that opened it; the page behind is inert and does not scroll. A dialog holding unsaved input does not close on a scrim click without asking. Confirmation wording: the title is the question and names the object (`この顧客を削除しますか？`), the body states the consequence, and both buttons are verbs: `削除する` / `キャンセル`, `キャンセルを確定` / `予約を残す`, `確認して登録` / `入力に戻る`. The destructive button is `jw-btn--danger-solid` and names the action. Confirm only when something is at risk: CC's board asks only when a move lands on a holiday or collides (`CC:web/src/holidays.ts:113-137`).
- **Responsive.** Unchanged at 1024px. Under 768px the dialog is a full-width sheet at the bottom: top corners `--jw-radius-2xl` (16px), top gap `max(env(safe-area-inset-top), 24px)`, footer pinned with equal-width 44px buttons and safe-area padding; only the fields scroll. CC also applies the sheet in short landscape (`max-height: 500px`, `CC:web/src/modalPhone.css:15`); that variant is not in components.css.
- **Accessibility.** `role="dialog"` (`role="alertdialog"` for confirmations), `aria-modal="true"`, `aria-labelledby` the title, `aria-describedby` the body; a 44px close button labelled `閉じる` (a confirmation needs none: キャンセル dismisses it); the native `<dialog>` with `showModal()` supplies the trap and Escape for free (`HK:src/components/salon/customer-auth.tsx:82,178`).
- **Implementation.** Classes `jw-scrim`, `jw-dialog`, `jw-dialog--sm`, `jw-dialog--lg`, `jw-dialog__header`, `__title`, `__body`, `__footer`.
  ```html
  <div class="jw-scrim">
    <div class="jw-dialog jw-dialog--sm" role="alertdialog" aria-modal="true" aria-labelledby="dt" aria-describedby="dd">
      <div class="jw-dialog__header"><h2 class="jw-dialog__title" id="dt">予約をキャンセルしますか？</h2></div>
      <div class="jw-dialog__body" id="dd">11月24日(火) 10:00 のご予約を取り消します。この操作は元に戻せません。</div>
      <div class="jw-dialog__footer">
        <button class="jw-btn">予約を残す</button>
        <button class="jw-btn jw-btn--danger-solid">キャンセルを確定</button>
      </div>
    </div>
  </div>
  ```
  - shadcn/ui + Tailwind: `Dialog` and `AlertDialog` (Radix supplies the focus handling) with content `max-w-dialog rounded-lg shadow-lg p-0`, overlay `bg-[var(--jw-color-scrim)]` without `backdrop-blur`, and a `max-md:` bottom-sheet variant.
  - Ant Design: `Modal` (radius from `antdTheme`); `modal.confirm({ title, content, okText: '削除する', cancelText: 'キャンセル', okButtonProps: { danger: true } })`; give every `Popconfirm` an `okText` and `cancelText`.
- **Common mistakes.**
  - `window.confirm` and `alert`: 11 uses in OL, 24 in HK, 5 in WP. They cannot name the action, be styled or be translated.
  - Default `OK` / `Cancel` labels: 17 of CC's 18 `Popconfirm`s, the worst a `キャンセルにしますか？` prompt on a button itself labelled `キャンセル` (`CC:web/src/components/ReservationDrawer.tsx:275-276`).
  - Body heights from per-dialog magic numbers (`100dvh − 220px` and `− 190px` in one file, `CC:web/src/pages/customers.css:101,144`). The flex column with a scrolling body needs none.
  - Repeating the title three times and filling 778px of a 900px window (`HK:37-admin-sales-dialog-desktop.png`).
