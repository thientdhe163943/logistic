# Profile pages

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: the Ocean Links profile: an identity card, then personal, company and account cards, each edited in place, with the password changed in a dialog (`OL:src/pages/ProfilePage.tsx:37-88`); WorkPulse adds a two-factor card and work history (`WP:src/components/organization/profile-client.tsx:274,455`). The avatar fallback is CarCare's: the family-name character for Japanese names (`CC:web/src/components/StaffAvatar.tsx:2-9`). Changed: read-only facts use `jw-dl` instead of OL's profile-only field style with square corners, grey fill and uppercase labels (`OL:src/features/profile/components/profile-fields.tsx:10-56`).

- **Anatomy.** Identity block: `jw-avatar jw-avatar--lg`, name with reading (`山田 太郎（ヤマダ タロウ）`), role or department, mail address → `jw-card` sections: 基本情報 (a `jw-dl`), 連絡先, パスワード, 二段階認証, 表示設定 → ログアウト. Each card has its own `編集` button; editing swaps the `jw-dl` for `jw-field`s inside the same card.
- **Spacing and size.** Avatar 64px (32px elsewhere), round, 1px border; `jw-dl` label column 7–10em, rows 12px; cards `--jw-size-section-gap` apart; page width `--jw-size-content-max`, edit forms `--jw-size-form-max`. A two-column card layout is not in components.css: stack the cards.
- **Typography.** Name `--jw-font-size-title` (20px) bold as the page `<h1>`; `dt` 14px muted, `dd` 14px; avatar letter 20px semibold in the accent on `--jw-color-accent-soft`.
- **States.** View and edit per card, one card in edit mode at a time; saving (`aria-busy`); saved (toast); field errors inline; avatar image failed → fall back to the letter (`OL:src/shared/components/common/UserAvatar.tsx:16-53`). Values the user cannot change (company, role) stay in the `jw-dl` and never look like inputs.
- **Responsive.** Unchanged at 1024px. Under 560px `jw-dl` stacks label over value. Under 768px edit actions are full width with save first.
- **Accessibility.** The avatar is `role="img"` with the person's name, or an `<img alt>`; facts are a real `<dl>`; `編集` buttons are labelled with their section (`aria-label="連絡先を編集"`); the password dialog follows the dialog rules.
- **Implementation.** Classes `jw-avatar`, `jw-avatar--lg`, `jw-dl`, `jw-card`.
  ```html
  <section class="jw-card">
    <div class="jw-card__header"><h2 class="jw-card__title">基本情報</h2><button class="jw-btn jw-btn--sm" aria-label="基本情報を編集">編集</button></div>
    <div class="jw-card__body">
      <span class="jw-avatar jw-avatar--lg" role="img" aria-label="山田 太郎">山</span>
      <dl class="jw-dl"><dt>氏名</dt><dd>山田 太郎（ヤマダ タロウ）</dd><dt>メールアドレス</dt><dd>taro.yamada@example.com</dd><dt>所属</dt><dd>営業部</dd></dl>
    </div>
  </section>
  ```
  - shadcn/ui + Tailwind: `Avatar className="size-16"` with `AvatarFallback className="bg-accent-soft text-title"`; facts as `grid grid-cols-[minmax(7em,10em)_minmax(0,1fr)] text-label`.
  - Ant Design: `Avatar size={64}`, `Descriptions column={1}`, a `Card` per section with `extra={<Button size="small">編集</Button>}`.
- **Common mistakes.**
  - Latin initials on one of eight hashed colours (`WP:src/lib/format.ts:114-118`): two letters carry nothing for a Japanese name and the colours read as status (anti-AI: random accent colours).
  - Read-only values drawn as filled input boxes (`OL:09-profile-desktop.png`): the page looks editable where it is not.
  - A profile that looks unlike every other form in the product.
