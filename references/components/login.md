# Login pages

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: the behaviour of the three staff logins: an inline `role="alert"` error above the button and a rate-limit countdown (`OL:src/pages/LoginPage.tsx:185-199`), a show-password button with `aria-pressed`, a Caps Lock warning and a separate link for customers (`CC:web/src/pages/LoginPage.tsx:113,123-145`), `autocomplete` on every field (`WP:src/app/(auth)/login/login-form.tsx:168,230,256`). Changed: the layout. All three split the screen with a stock photo, a gradient and a tagline; the standard is one bordered card on the canvas, which is what each of them already falls back to on narrow screens (`CC:web/src/pages/login.css:94-97`, `OL:01-login-tablet.png`, `WP:31-login-mobile.png`).

- **Anatomy.** `jw-login` (centres the card) > `jw-login__card`: `jw-login__brand` (logo + product or tenant name) → `jw-login__title` `ログイン` → error `jw-alert--danger` (only after a failure) → ID field → password field with a show/hide `jw-icon-btn` → primary button, large and full width → `jw-login__footer` (password reset, help line, language). A second step (one-time code) replaces the fields inside the same card.
- **Spacing and size.** Card 400px wide, padding `--jw-space-8` (32px), gap `--jw-space-6` (24px), radius `--jw-radius-lg`, 1px border, no shadow; page padding 24 × 16px; button `--jw-size-control-lg` (44px); `min-height: 100dvh`.
- **Typography.** Title `--jw-font-size-display` (24px) bold, one of the two places that size is allowed; brand name 16px bold in ink, with only the logo mark in `--jw-color-brand` (as text the brand colour is under 4.5:1 in the `hr` and `beauty` profiles); footer 13px muted, centred. No tagline and no marketing copy.
- **States.** Error: one sentence that does not reveal which field was wrong, with the typed ID kept. Submitting: button `aria-busy` with `ログイン中…`. Rate limited: the button is disabled with a countdown in the alert. Caps Lock on: a `role="status"` line under the password.
- **Responsive.** Unchanged down to 480px; below that the card fills the screen without border or radius, with 20px side padding. Touch: 16px inputs and 44px targets, including the show-password button.
- **Accessibility.** `autocomplete="username"`, `current-password` and `one-time-code`; `inputmode="numeric"` for codes; the error has `role="alert"`; the show-password button has `aria-pressed` and a label; `<html lang="ja">` and Japanese copy on this page too (HK's back-office login renders in another language under another brand, `HK:24-admin-login-desktop.png`).
- **Implementation.** Classes `jw-login`, `jw-login__card`, `__brand`, `__title`, `__footer`; LINE sign-in uses `jw-btn--line`, whose colours are base tokens and need no platform layer. OTP digit cells are not in components.css: use one input.
  ```html
  <main class="jw-login"><form class="jw-login__card">
    <div class="jw-login__brand"><svg class="jw-icon" aria-hidden="true">…</svg>サンプル業務システム</div>
    <h1 class="jw-login__title">ログイン</h1>
    <div class="jw-alert jw-alert--danger" role="alert">メールアドレスまたはパスワードが正しくありません。</div>
    <div class="jw-field"><label class="jw-label" for="id">メールアドレス</label><input class="jw-input" id="id" type="email" autocomplete="username"></div>
    <div class="jw-field"><label class="jw-label" for="pw">パスワード</label><input class="jw-input" id="pw" type="password" autocomplete="current-password"></div>
    <button class="jw-btn jw-btn--primary jw-btn--lg jw-btn--block">ログイン</button>
    <p class="jw-login__footer"><a href="/forgot-password">パスワードをお忘れの方</a></p>
  </form></main>
  ```
  - shadcn/ui + Tailwind: `Card className="w-full max-w-[400px] rounded-lg border-line shadow-none p-8"` centred with `min-h-dvh grid place-items-center bg-canvas`; `Button className="h-control-lg w-full"`.
  - Ant Design: `Form layout="vertical"`, `Input`, `Input.Password`, `Button type="primary" size="large" block`, error in `Alert type="error"`.
- **Common mistakes.**
  - A login built outside the system: hex colours, a gradient over a photo, feature chips that sit on lit windows (`WP:01-login-desktop.png`), a 48px-blur shadow (`CC:web/src/pages/login.css:31,40`). It is the first screen and sets the wrong expectation (anti-AI: landing-page layout inside a business app).
  - A card that touches the bottom edge at 900px height (`OL:01-login-desktop.png`). Centre it with equal padding.
  - Clearing the fields after an error, or reporting it only as a toast.
