# Toast notifications

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: the Ocean Links notification centre, which uses `role="alert"` with `aria-live="assertive"` for errors and warnings and `status` / `polite` otherwise, dismisses after 4 seconds and stacks at most four (`OL:src/shared/components/feedback/notification-center.tsx:24-30`, `OL:src/shared/stores/notificationStore.ts:20`); CarCare's helper with a default `保存しました`, six seconds for warnings and a specific sentence after a drag (`CC:web/src/lib.ts:69-77`, `CC:web/src/pages/SchedulePage.tsx:223-225`). Changed: bottom right instead of top right (OL) or top centre (WP), so a toast never covers header or toolbar actions; success carries a green icon (OL shows success in blue).

- **Anatomy.** `jw-toast-region` (fixed, one per app) > `jw-toast`: a tone-coloured icon (success by default, `--warning`, `--danger`), message, optional action (`元に戻す`), close `jw-icon-btn`. The surface is white with a 1px border: no stripe and no tinted fill; stripes are kept for table rows, cards and calendar events that carry a status.
- **Spacing and size.** Region 360px wide, `--jw-space-6` (24px) from the right and bottom, `--jw-space-2` between toasts; toast padding 12 × 16px, gap `--jw-space-3`, radius `--jw-radius-md`, 1px `--jw-color-border-strong`, `--jw-shadow-md`; `--jw-z-toast`.
- **Typography.** `--jw-font-size-label` (14px). One sentence that says what happened to which object: `予約を 11/24 10:00 に変更しました`; WP stamps the time the same way (`WP:src/messages/ja/attendance.json:91`).
- **States.** Success, warning, danger. Timing: success 4 seconds, warning 6 seconds, and an error stays until dismissed because an unread error cannot be recovered; timers pause while the pointer or focus is on the toast; show at most four and drop the oldest.
- **Behaviour.** A toast reports the result of an action that left the user on the same screen. It is not for field validation (inline `jw-error`), for errors that block the page (`jw-alert`), or for anything that needs a decision (dialog). After a move by drag, name the customer, the person and the new time, as CC does.
- **Responsive.** Under 768px the region spans the width with 16px side margins and sits above the bottom navigation and the safe area. Nothing changes at 1024px.
- **Accessibility.** Render the live regions with the page and insert toasts into them: success into `role="status" aria-live="polite"`, warnings and errors into `role="alert"`; never move focus to a toast; the close button is 44px on touch and labelled `閉じる`; the icon's colour is not the only signal, its shape and the sentence say whether it failed.
- **Implementation.** Classes `jw-toast-region`, `jw-toast`, `jw-toast--warning`, `jw-toast--danger`.
  ```html
  <div class="jw-toast-region">
    <div role="status" aria-live="polite">
      <div class="jw-toast"><svg class="jw-icon" aria-hidden="true">…</svg>予約を 11/24 10:00 に変更しました</div>
    </div>
    <div role="alert">
      <div class="jw-toast jw-toast--danger"><svg class="jw-icon" aria-hidden="true">…</svg>保存できませんでした。通信状況を確認して、もう一度お試しください。</div>
    </div>
  </div>
  ```
  - shadcn/ui + Tailwind: `<Toaster position="bottom-right" />` (sonner) without `richColors`, toast class `rounded-md border border-line-strong bg-surface shadow-md text-label` with the icon in the tone colour, `duration: 4000`, and `Infinity` for errors.
  - Ant Design: `App.useApp()` then `notification.success({ message, placement: 'bottomRight', duration: 4 })` and `duration: 0` for errors; wrap it in one `useToast` helper as CC does.
- **Common mistakes.**
  - Toasts as the form error channel: 203 `toast.error` calls against 10 inline alerts in WP. The message disappears while the field stays wrong.
  - Saturated full-colour toasts (`richColors`, `WP:src/components/ui/sonner.tsx:11-43`) or a solid green block (`HK:src/components/admin/admin-payroll-panel.module.css:474-513`): on a flat interface a white surface with a tone-coloured icon is enough.
  - A generic `成功しました` that does not say what succeeded.
