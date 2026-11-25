# Empty, loading and error states

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: WorkPulse's skeletons that mirror the real layout and its single empty-state component (`WP:src/app/(app)/dashboard/loading.tsx:4-13`, `WP:src/components/shared/empty-state.tsx:22-34`); Ocean Links' separate wording for "no match" and "nothing yet" and its error block with retry (`OL:src/pages/ShipmentsPage.tsx:555-557`, `OL:src/features/dashboard/components/dashboard-query-error.tsx:22-45`); CarCare's background refresh that never unmounts a form, and its positive all-clear state (`CC:web/src/lib.ts:53-65`, `CC:web/src/pages/HomePage.tsx:59`). Changed: no illustration and no icon circle are required, and the skeleton pulses without a shimmer gradient (`HK:src/app/globals.css:619-632`).

- **Anatomy.** Empty: `jw-empty` > `jw-empty__title` (what is empty) → `jw-empty__desc` (why, and what to do) → at most one button. Loading: `jw-skeleton` blocks in the shape of the content, or `jw-spinner` with a sentence. Error: `jw-alert jw-alert--danger` > icon, `jw-alert__title`, cause and remedy, a `再読み込み` button. Notices use `jw-alert` (information), `--warning`, `--success`.
- **Spacing and size.** Empty: padding `--jw-space-10` × `--jw-space-4` (40 × 16px), gap `--jw-space-2`, description at most 32em. Skeleton: 1em high by default, radius `--jw-radius-sm`; set its width to the expected text length. Spinner `--jw-size-icon` (20px). Alert: padding 12 × 16px, a soft tone fill with a 1px tone border and a tone-coloured icon, no stripe, radius `--jw-radius-md`.
- **Typography.** Empty title 16px semibold in `--jw-color-text`, description 14px muted; alert 14px with a semibold title. Whole sentences in です・ます form that name the object: `条件に一致する顧客がいません`.
- **States.** Three kinds of empty: first use (action: create), no match (action: clear the filters), all clear (`対応が必要な項目はありません`, no action). Loading: a skeleton for the first load of a page, table or card; a spinner only for an action in place, shown after a short delay (CC delays its in-shell loader by 250ms, `CC:web/index.html:29`); while refetching keep the previous data. Error: inside the block that failed, with the rest of the page usable; a failed background refresh keeps the old data and marks it stale (`CC:web/src/pages/HomePage.tsx:152`). Missing values print `—`, missing times `--:--` (`WP:src/components/attendance/my-attendance.tsx:254`).
- **Responsive.** The same at every width; the empty block is centred in its container and its button goes full width under 768px. A skeleton follows the phone layout (cards, not table rows).
- **Accessibility.** Loading regions carry `aria-busy="true"` and a `role="status"` sentence (`jw-sr-only` when a skeleton shows); skeletons are `aria-hidden`; errors are `role="alert"`; the loop animations stop under `prefers-reduced-motion`. Provide route-level error and not-found pages: WP and HK have none, so a crash shows the framework's default page.
- **Implementation.** Classes `jw-empty`, `jw-empty__title`, `jw-empty__desc`, `jw-skeleton`, `jw-spinner`, `jw-alert` with `--danger --warning --success`, `jw-alert__title`.
  ```html
  <div class="jw-empty">
    <p class="jw-empty__title">条件に一致する顧客がいません</p>
    <p class="jw-empty__desc">検索条件を変えるか、絞り込みを解除してください。</p>
    <button class="jw-btn">条件をクリア</button>
  </div>
  <div role="status"><span class="jw-skeleton" style="width: 12em" aria-hidden="true"></span><span class="jw-sr-only">読み込み中</span></div>
  <div class="jw-alert jw-alert--danger" role="alert"><svg class="jw-icon" aria-hidden="true">…</svg>
    <div><p class="jw-alert__title">一覧を読み込めませんでした</p>通信状況を確認して、もう一度お試しください。</div>
    <button class="jw-btn jw-btn--sm">再読み込み</button>
  </div>
  ```
  - shadcn/ui + Tailwind: `Skeleton className="h-[1em] rounded-sm bg-surface-muted"`; `Alert variant="destructive"` as `rounded-md border border-danger bg-danger-soft`; an `EmptyState` component with `py-10 text-center`.
  - Ant Design: `Empty image={null} description={…}` with one `Button`; `Skeleton active={false}` or `Table loading`; `Alert type="error" showIcon action={<Button size="small">再読み込み</Button>}`; `Result` for route-level errors.
- **Common mistakes.**
  - The stock grey illustration with `データがありません` at 3.35:1 and no next step (`CC:10-customers-empty-desktop.png`), or one bare line far from the create button (`OL:14-shipments-empty-desktop.png`).
  - Error and empty text at once: the banner says the list failed while the table says nothing is registered (`OL:15-shipments-error-desktop.png`).
  - A full-page spinner on every refresh, which unmounts open dialogs and half-typed forms; CC's hook exists to prevent exactly that.
  - Decorative loading: a 2.6-second splash and a fade-up on every navigation (`WP:src/components/app/app-splash.tsx:6-7`, `WP:src/components/app/app-main.tsx:23`). Loops are for loading only (anti-AI: unnecessary animation).
