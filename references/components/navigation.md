# Sidebar and top navigation

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: CarCare's sidebar, a flat list of nine destinations with a filled active row and a collapse button that carries `aria-expanded` (`CC:web/src/Layout.tsx:36-47,217`, `CC:web/src/workshop.css:59-66`); WorkPulse's group labels (`WP:src/components/app/sidebar.tsx:66-106`); CarCare's header order (`CC:web/src/components/WorkshopHeader.tsx:75-130`); WorkPulse's page header (`WP:src/components/shared/page-header.tsx:11-18`). Changed: 36px rows with a 14px label (CC's 52px and 20px are the `large` density), and a 12px group label in place of WP's 10px tracked capitals (`WP:src/components/app/sidebar.tsx:345`).

- **Anatomy.** Sidebar: `jw-sidebar__brand` (logo + `jw-sidebar__brand-name`) → `jw-sidebar__nav` with optional `jw-sidebar__group` labels and `jw-nav-item` (icon, `jw-nav-item__label`, optional `jw-nav-item__count`) → `jw-sidebar__footer` (collapse toggle, logout). Header: `jw-header__title` left; `jw-header__actions` right in the order branch switcher (only with more than one branch, `CC:web/src/components/WorkshopHeader.tsx:46-53`), language, notifications, account menu. Page: `jw-breadcrumb` (only when the page is three or more levels deep) → `jw-page-header` with `__title`, optional `__desc`, and `__actions` holding one primary button.
- **Spacing and size.** Nav row min-height `--jw-size-control` (36px), padding `--jw-space-2` × `--jw-space-3` (8 × 12px), icon-to-label gap `--jw-space-3` (12px), radius `--jw-radius-sm` (4px), `--jw-space-0-5` (2px) between rows; brand row as tall as the header; header side padding `--jw-size-page-gutter`, gap `--jw-space-4`, actions gap `--jw-space-2`; breadcrumb gap `--jw-space-1-5`, 8px below; page header gap 12 × 16px.
- **Typography.** Nav label `--jw-font-size-label` (14px) medium, semibold when current; group label `--jw-font-size-caption` (12px); brand 16px bold; header title `--jw-font-size-heading` (18px) bold, one line with ellipsis; page title `--jw-font-size-title` (20px) bold; description and breadcrumb `--jw-font-size-small` (13px).
- **States.** Hover `--jw-color-sidebar-hover` with `--jw-color-sidebar-active-fg` text; current page `aria-current="page"` → `--jw-color-sidebar-active-bg`, `--jw-color-sidebar-active-fg`, semibold, no left accent bar (as CC and WP). On the blue rails the active fill is white at 0.18: CC's 0.22 left the white label at 4.2:1. Header icon buttons inherit the header colour and hover with a 12% tint of it. Count shows as plain tabular text capped at `99+` (`CC:web/src/components/WorkshopHeader.tsx:91`). Leave out destinations the role cannot use, as CC and OL do (`CC:web/src/Layout.tsx:51-55`); a disabled item style is not in components.css.
- **Responsive.** Rail: group labels, counts and the brand name hidden, icons and brand mark centred, labels visually hidden but still the link's name; add `title` to each item as CC does (`CC:web/src/Layout.tsx:154`). Breadcrumb links are 24px tall and 44px on touch. Near 1024px show avatar and icons only in the header (CC hides the account name and language text from 1200px down, `CC:web/src/components/workshopHeader.css:75-90`). Under 768px the header is back chevron (not on the home screen) + title + utilities, branch and language move into the account menu (`CC:web/src/components/WorkshopHeader.tsx:78-80,110-117`), and page-header actions go full width.
- **Accessibility.** `<nav aria-label>` around the list; collapse button with `aria-expanded` and `aria-controls`; exactly one `<h1>`: the page-header title when a page header exists, otherwise the header title; breadcrumb as `<nav aria-label="パンくずリスト"><ol class="jw-breadcrumb">` with `aria-current="page"` on the last item; the account menu closes on Escape and returns focus to its trigger (`CC:web/src/components/WorkshopHeader.tsx:55-73`); the bell's `aria-label` includes the count. Inside the sidebar and the header the focus ring takes the current text colour with a −2px offset, because the accent ring disappears on accent or ink chrome (`logistics`, `automotive`); CC does the same with a white inset ring (`CC:web/src/workshop.css:57`).
- **Implementation.** Classes `jw-sidebar__*`, `jw-nav-item`, `jw-header__title`, `jw-header__actions`, `jw-breadcrumb`, `jw-page-header`.
  ```html
  <nav class="jw-sidebar__nav" aria-label="メインメニュー">
    <p class="jw-sidebar__group">業務</p>
    <a class="jw-nav-item" href="/customers" aria-current="page">
      <svg class="jw-icon" aria-hidden="true">…</svg>
      <span class="jw-nav-item__label">顧客</span><span class="jw-nav-item__count">12</span>
    </a>
  </nav>
  <div class="jw-page-header">
    <div><h1 class="jw-page-header__title">顧客詳細</h1></div>
    <div class="jw-page-header__actions"><button class="jw-btn jw-btn--primary">編集する</button></div>
  </div>
  ```
  - shadcn/ui + Tailwind: `SidebarMenuButton isActive` coloured by the `--sidebar-*` variables of `shadcnVariables()`, with `h-control rounded-sm text-label`; `Breadcrumb` with `text-small`.
  - Ant Design: `Menu mode="inline"` in the `Sider`; set `components.Menu` (`itemHeight`, `itemBorderRadius`, `itemSelectedBg`, `itemSelectedColor`) from the sidebar tokens, since `antdTheme` does not preset them; `Breadcrumb`; the page header is plain markup.
- **Common mistakes.**
  - A breadcrumb with one item and a second hidden `<h1>` (`OL:src/app/layouts/components/AppShell.tsx:692-704`, `OL:src/pages/ShipmentsPage.tsx:563`). Use a back link for two levels and one heading per page.
  - Navigation text under 12px: WP's 10px group labels and 9px `開発中` tag (`WP:02-dashboard-desktop.png`), OL's 10px count pill (`OL:src/app/layouts/components/AppShell.tsx:568-570`).
  - A brand name that wraps: CC's breaks onto two lines on every desktop screen (`CC:02-home-desktop.png`). Put `jw-truncate` on `jw-sidebar__brand-name`.
  - Saturated count pills (orange in WP, `WP:src/components/app/sidebar.tsx:236-243`): a second accent colour that competes with status (anti-AI: random accent colours).
