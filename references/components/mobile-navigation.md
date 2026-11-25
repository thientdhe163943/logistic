# Mobile navigation

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: CarCare's phone shell: a bottom bar of up to three destinations plus `その他` (more), which opens the full menu and shows as current when the page is not one of the tabs (`CC:web/src/Layout.tsx:58-62,145,186`); Hikari's four-tab bar with `aria-current="page"` (`HK:src/components/salon/app-shell.tsx:81-100`). Changed: a flat bar with a 1px top border, without CC's 20px corners and shadow or HK's blur, and 12px labels instead of HK's 10–11px. Ocean Links and WorkPulse offer only a hamburger drawer on phones (`WP:src/components/app/header.tsx:19-29`); the bar keeps the main destinations one tap away.

- **Anatomy.** `jw-bottom-nav` (fixed, under 768px only) > two to five `jw-bottom-nav__item`: icon above a short label. The last item may be `その他`, leading to every destination as a list of `jw-nav-item`s: a menu route or a `jw-drawer` sheet. The phone header pairs with it: back chevron (not on the home tab), title, at most two utilities.
- **Spacing and size.** Bar height `--jw-size-bottom-nav` (64px; large 80px) plus `env(safe-area-inset-bottom)`; equal columns; icon `--jw-size-icon-lg` (24px); icon-to-label gap `--jw-space-0-5` (2px); `--jw-z-bottom-nav`. `jw-page` already reserves bar + safe area + 32px at the bottom.
- **Typography.** Label `--jw-font-size-caption` (12px) medium, bold when current, two to four characters (CC ships short tab names: `ホーム`, `予定`, `顧客`, `CC:web/src/Layout.tsx:59-61`).
- **States.** Default muted; current `aria-current="page"` → accent and bold; pressed feedback under 150ms and no hover dependence. A count on a tab is not in components.css: state it in the `aria-label` and on the destination.
- **Responsive.** Hidden from 768px, where the rail takes over. In a booking or checkout flow the `jw-sticky-cta` replaces the bar; do not stack both. Toasts and floating bars sit above the bar. In short landscape let the bar scroll with the page (HK collapses it under 560px of height, `HK:src/components/staff/staff-portal-responsive.css:194-212`).
- **Accessibility.** `<nav aria-label="メインメニュー">`; real links with `aria-current="page"`; each item at least 44px, here 64px; icons `aria-hidden`; the same order as the sidebar; tabs depend on the role, as in CC and HK.
- **Implementation.** Classes `jw-bottom-nav`, `jw-bottom-nav__item`. An item is a link, or a `<button>` when it opens the menu sheet.
  ```html
  <nav class="jw-bottom-nav" aria-label="メインメニュー">
    <a class="jw-bottom-nav__item" href="/" aria-current="page"><svg class="jw-icon" aria-hidden="true">…</svg>ホーム</a>
    <a class="jw-bottom-nav__item" href="/schedule"><svg class="jw-icon" aria-hidden="true">…</svg>予定</a>
    <a class="jw-bottom-nav__item" href="/customers"><svg class="jw-icon" aria-hidden="true">…</svg>顧客</a>
    <button class="jw-bottom-nav__item" aria-haspopup="dialog" aria-expanded="false"><svg class="jw-icon" aria-hidden="true">…</svg>その他</button>
  </nav>
  ```
  - shadcn/ui + Tailwind: `fixed inset-x-0 bottom-0 z-bottom-nav grid auto-cols-fr grid-flow-col min-h-bottom-nav border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden`; items `text-caption`.
  - Ant Design: no bottom bar component exists; use this markup and switch the `Layout.Sider` off under 768px.
- **Common mistakes.**
  - A closed off-canvas drawer that still paints: its shadow shows as a dark strip on every admin phone screen (`HK:29-admin-dashboard-mobile.png`). A closed drawer is `hidden`.
  - Chrome that eats the screen: 340px of header, tabs and legend above and 135px below leave 370 of 844px for the calendar (`CC:25-schedule-day-mobile.png`).
  - Labels under 12px, or more than five items.
