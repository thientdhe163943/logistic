Read this when choosing the profile for a product, applying one, or building a domain-specific screen (dispatch board, shipment table, time clock, booking flow).

Contents: [1 Choosing](#1-choosing-a-profile) · [2 Enterprise](#2-japanese-enterprise-saas-enterprise) · [3 Logistics](#3-japanese-logistics-management-logistics) · [4 CRM](#4-japanese-crm-and-administration-crm) · [5 HR](#5-japanese-hr-and-workforce-management-hr) · [6 Automotive](#6-japanese-automotive-service-automotive) · [7 Beauty](#7-japanese-beauty-and-booking-beauty) · [8 Mobile and LINE](#8-japanese-mobile-and-line-mini-app-platform-layer) · [9 Adding a profile](#9-adding-a-profile)

## 1. Choosing a profile

| Domain signals in the target project | Profile | Default density | Platform layer |
| --- | --- | --- | --- |
| Internal tool or SaaS admin with mixed modules and no stronger signal below | `enterprise` | `standard` | none |
| Shipments, cargo, customs, carrier tracking, document numbers, milestone flows | `logistics` | `standard`; `compact` around tables | none |
| Customers, tenants, users, permissions; a list and a record; audit history | `crm` | `compact` | none |
| Attendance, shifts, leave, approvals, employee records | `hr` | `standard` | none |
| Vehicle workshop: staff dispatch by time, counter and shop-floor devices | `automotive` | `large` on floor and counter devices | `line` for the customer booking page |
| Salon, clinic or studio: consumer booking plus a back office | `beauty` | `standard` | `line` for the customer app |
| Any customer-facing flow inside LINE or a phone browser | the product's own profile | touch (automatic) | `data-jw-platform="line"` |

```html
<html lang="ja" data-jw-profile="automotive" data-jw-density="large">           <!-- workshop staff app -->
<html lang="ja" data-jw-profile="beauty" data-jw-platform="line">               <!-- salon customer mini app -->
```

- **Profiles share one foundation.** Spacing, type scale, radius roles, status shapes, motion, focus and every component class are identical; a profile changes chrome, accent, default density and signature screens. They are not interchangeable skins: choose by domain, not by taste.
- **One profile per product.** Do not mix two profiles in one product. CarCare shows the result: workshop, login, public booking and console each have their own palette, 155 hex colors in all, and read as different products (CC:web/src/workshop.css:3; CC:web/src/pages/login.css:2-3; CC:web/src/publicBooking.css:2-4; CC:web/src/platform/console.css:5-10).
- **A new domain starts from `enterprise`** and changes only brand, action, accent and chrome tokens (section 9).
- In the token lists below, color names are written without the `--jw-color-` prefix; the lists are generated from `assets/tokens.json`.

## 2. Japanese Enterprise SaaS (`enterprise`)

- **Choose it when** the product is a general business tool: dashboard, lists, forms, settings. It is also the starting point for any domain not listed here.
- **Set** `data-jw-profile="enterprise"`, or nothing: it is the base.
- **Token differences.** None. Paper `canvas` `#f4f7f9`, ink `text` `#17345a`, ink `action` `#0b2447`, one blue `accent` `#0c5ba8`, white rail and header.
- **Chrome and navigation.** White `jw-sidebar` (`--jw-size-sidebar`, an icon rail below 1024px) separated by a border, white `jw-header` with the page title, `jw-bottom-nav` with at most five items under 768px. WorkPulse's shell is the model: collapsible rail with a persisted pin, 56px header, one scroll container (WP:src/components/app/sidebar.tsx:33-34; WP:src/components/app/app-main.tsx:22-23).
- **Density.** `standard`. Switch a console or log screen to `compact`.
- **Signature screens.**
  - Dashboard: `jw-kpi-grid`, then an attention list, then the table. Lead with what needs a decision, not with totals: Ocean Links opens with 要対応 (action required) and schedule risk, and every KPI links into the filtered list (OL:src/shared/i18n/resources.ts:4176-4187; OL:src/features/dashboard-home/components/dashboard-kpi.tsx:141-181). `jw-kpi--attention` marks the one tile that needs action.
  - Settings: section navigation, rows of label and control, and an unsaved / revert / save footer (WP:src/components/attendance/attendance-settings.tsx:237-306) through `jw-settings` and `jw-setting-row`.
  - Loading and empty: skeletons that mirror the final layout (WP:src/components/organization/people-tab.tsx:213-236); empty states that separate "no match" from "nothing yet" (OL:src/pages/ShipmentsPage.tsx:555-557).
- **Status vocabulary.** Deadline-centred derived states are named apart from stored ones: 期限間近 (due soon) → warning, 期限超過 (overdue) → danger, 確認待ち (awaiting review) → pending, 延長済み (extended) and 遅延完了 (completed late) → neutral tags (WP:src/lib/constants.ts:61-85).
- **Do not carry over.** WorkPulse's hue per status, gradient KPI card and frosted header; Ocean Links' hex layer beside its tokens.

## 3. Japanese Logistics Management (`logistics`)

- **Choose it when** the core object is a shipment or consignment with reference numbers, parties, documents and a multi-step flow.
- **Set** `data-jw-profile="logistics"`.
- **Token differences.** Chrome only; the palette is the base.
  <!-- gen:overrides-logistics -->
  - Chrome (10): `header-bg` `#0b2447` · `header-fg` `#ffffff` · `header-border` `#0b2447` · `sidebar-bg` `#0c5ba8` · `sidebar-fg` `#e6eef7` · `sidebar-fg-muted` `#d3e1ef` · `sidebar-hover` `rgba(255, 255, 255, 0.12)` · `sidebar-active-bg` `rgba(255, 255, 255, 0.18)` · `sidebar-active-fg` `#ffffff` · `sidebar-border` `rgba(255, 255, 255, 0.2)`
- **Chrome and navigation.** Ink top bar over an accent-blue rail with white type. Both follow Ocean Links' design document: "top bar stays ink", and the signed-in rail is accent blue with white type (OL:design-systems/ocean-links/DESIGN.md:45; OL:design-systems/ocean-links/tokens.css:67-71). The header that product ships today is white (OL:src/app/layouts/components/AppShell.tsx:678); the profile keeps the documented ink bar. Inside the rail and the bar, focus rings take the chrome's text color, because an accent ring disappears on accent chrome.
- **Density.** `standard`; wrap the shipment table in `data-jw-density="compact"` when more than about eight columns are shown.
- **Signature screens.**
  - Shipment table with column presets 簡易 / 標準 / 詳細 (simple / standard / detailed), per-column toggles and saved preferences: density by content, not by row height (OL:src/pages/ShipmentsPage.tsx:625-654; OL:src/features/shipments/components/shipment-table-settings.tsx:67-145). The reference number is a sticky first column with the route codes beneath it (OL:src/features/shipments/components/shipment-table.tsx:512-535).
  - Document codes in mono: B/L, container and booking numbers use `td.is-code` (`--jw-font-mono`) and never wrap (OL:src/features/shipments/components/shipment-table.tsx:550-551). Keep ETA, ETD, B/L, POL and POD in Latin (OL:src/shared/i18n/resources.ts:5355-5362).
  - Status timeline: a vertical stepper where done is a check, current is the accent with a 現在 (current) tag and `YYYY/MM/DD HH:mm`, future is a grey outline and a delayed current step turns red (OL:src/features/shipments/components/shipment-progress-timeline.tsx:64-167). In the carrier log a solid dot is an actual event and a dashed one a forecast (OL:src/features/shipments/components/shipment-tracking-timeline.tsx:16-96).
  - Detail as a tabbed `jw-drawer` over the list, so staff keep their place in a long filtered list (OL:src/app/router/routes.tsx:80-83).
  - Trust cues on every change: 更新者 (updated by), アップロード日時 (uploaded at), and 編集可 / ロック中 (editable / locked) with the reason (OL:src/shared/i18n/resources.ts:5411-5413,5569-5570).
- **Status vocabulary.** Ocean flow ブッキング → 書類受け → 船積み → 完了; customs flow 通関書類受付 → 通関申告 → 税関許可 → 受け渡し完了 (OL:src/features/shipments/types/index.ts:38-42,56-60). Flags sit beside the status, not inside it: 遅延 (delayed) as a danger tag, 緊急度 (priority) 低 / 通常 / 高 / 緊急 with 通常 as plain text. Tracking sync: 船会社番号待ち, 準備完了, 待機中, 確認中, 最新, 一部のみ, 確認失敗; event kinds 実績 / 予測 / 計画 / 未確認 (OL:src/shared/i18n/resources.ts:5319-5329).
- **Do not carry over.** The font-size remap layer, the four rival blues, uppercase tracked field labels (OL:src/features/dashboard/components/dashboard-panel.tsx:31), the page-local date picker that prints "4月 2026" (OL:src/pages/ShipmentsPage.tsx:1237-1310), drawers without a focus trap (OL:src/pages/AdminUsersPage.tsx:960-989).

## 4. Japanese CRM and Administration (`crm`)

- **Choose it when** the work is maintaining records: customers, tenants, users, roles. Staff sit at a desktop all day and move between a list and one record.
- **Set** `data-jw-profile="crm" data-jw-density="compact"`.
- **Token differences.** None; the base palette. The profile is layout and density.
- **Chrome and navigation.** Base white rail and header, at `compact` sizes: `--jw-size-header` `48px`, `--jw-size-sidebar` `224px`.
- **Density.** `compact` (14px body, 32px controls, 36px rows). On a tablet or phone the touch layer restores 44px controls by itself.
- **Signature screens.**
  - List and detail drawer: the filtered list stays put and the record opens in `jw-drawer` (`--jw-size-drawer`). The drawer needs a focus trap and focus restore, which Ocean Links' hand-rolled user drawer lacks (OL:src/pages/AdminUsersPage.tsx:960-989).
  - Customer record as `jw-dl`: 個人 / 法人 (individual / corporate), フリガナ, preferred contact channel, referring staff; history in tabs 車両 / 予約履歴 / 案件メモ (vehicles / booking history / case notes) (CC:web/src/components/NewReservationModal.tsx:506-547; CC:web/src/pages/CustomerDetailPage.tsx:188-225). Archive instead of delete (CC:web/src/pages/CustomersPage.tsx:155).
  - Contact-channel buttons: LINE / 電話 / SMS / メール with the customer's preferred channel emphasised and pre-written polite messages (CC:web/src/components/ContactButtons.tsx:1; CC:web/src/pages/AlertsPage.tsx:17-27).
  - Data-quality prompts in the list: a 確認項目 (items to check) column with a warning mark per missing field (CC:web/src/pages/CustomersPage.tsx:22,69), as `jw-status--warning`.
  - Audit trail: who and when on every change (OL:src/shared/i18n/resources.ts:5569-5570); manual or edited records flagged 追加 / 修正済 (added / corrected) with the reason, and a delete confirmation that says the operation is logged (WP:src/components/attendance/my-attendance.tsx:554-561; WP:src/messages/ja/attendance.json:269-277).
  - Permissions: bordered groups with a group checkbox, implied permissions locked, sensitive ones marked (CC:web/src/pages/PermissionPicker.tsx:68-84).
  - Identity at the counter: a customer number plus a rotating QR that staff scan to open the record (HK:src/components/salon/mypage-view.tsx:42-97).
- **Status vocabulary.** Contact 未連絡 → 連絡済 → 予約確定 (not contacted → contacted → booked) (CC:shared/src/domain.ts:25); staff 退職済み (resigned) as a neutral tag on a dimmed row (WP:src/components/organization/people-status-badge.tsx:6-17); tenant lifecycle trial, active, past due, suspended, cancelled mapped onto the five states (CC:web/src/platform/dashboard.css:3-27).
- **Do not carry over.** CarCare's separate slate console palette and second breakpoint ladder (CC:web/src/platform/console.css:5-14; CC:web/src/platform/dashboard.css:168-185); the cool-blue table header in Hikari's customer list (HK:src/components/admin/admin-customers-panel.module.css:174); avatar initials computed for space-separated Latin names (WP:src/lib/format.ts:114-118).

## 5. Japanese HR and Workforce Management (`hr`)

- **Choose it when** the product records working time or manages people: clock-in, time sheets, approvals, employee files.
- **Set** `data-jw-profile="hr"`.
- **Token differences.** Green-tinted neutrals, a green accent and a light grey rail.
  <!-- gen:overrides-hr -->
  - Surfaces and text (6): `canvas` `#f7fbf9` · `surface-muted` `#eef4f1` · `text` `#0d1915` · `text-secondary` `#154433` · `text-muted` `#586761` · `text-subtle` `#586761`
  - Borders (4): `border` `#dfe6e2` · `border-subtle` `#eef4f1` · `border-strong` `#d8e0dc` · `border-control` `#808f88`
  - Brand, action, accent (7): `brand` `#00875a` · `action` `#007a51` · `action-hover` `#005639` · `accent` `#007a51` · `accent-hover` `#005639` · `accent-soft` `#e5f5ec` · `focus` `#007a51`
  - Status (3): `success` `#007a51` · `success-strong` `#005639` · `success-soft` `#e5f5ec`
  - Chrome (9): `header-fg` `#0d1915` · `header-border` `#dfe6e2` · `sidebar-bg` `#f4f6f8` · `sidebar-fg` `#1f2a26` · `sidebar-fg-muted` `#586761` · `sidebar-hover` `#e7e9ec` · `sidebar-active-bg` `#e5f5ec` · `sidebar-active-fg` `#005639` · `sidebar-border` `#dee2e5`
  - Table (4): `table-header-bg` `#eef4f1` · `table-header-fg` `#154433` · `row-hover` `#f3f8f5` · `row-selected` `#e5f5ec`
  - Charts (5): `chart-1` `#00875a` · `chart-2` `#f97312` · `chart-3` `#009392` · `chart-4` `#f2a029` · `chart-5` `#64748b`
- **Chrome and navigation.** Light grey rail with a green active item, white header. Green is both accent and success here, so "done" is told apart by its check and label, not by hue. The orange `chart-2` is for charts only: it is 2.8:1 on white.
- **Density.** `standard`. WorkPulse itself runs at what is `compact` here, 36 and 32px controls with 14px body (WP:src/components/ui/button.tsx:24-28); use `compact` for the monthly time sheet.
- **Signature screens.**
  - Time clock: one `jw-btn--primary jw-btn--lg` whose label follows state, with the preconditions shown as verdict rows, `--:--` for unknown times and the shift rules printed under the button (WP:src/components/attendance/my-attendance.tsx:179-183,288-331,339-393). The user always sees why the action is unavailable. Build it flat: the source card is a green gradient (WP:src/components/attendance/my-attendance.tsx:227).
  - Attendance sheet: one row per day with date and weekday, in, out, break, total and status; 24-hour `HH:mm` in tabular figures; durations with unit words, `{h}時間{m}分` (WP:src/components/attendance/attendance-format.ts:5-17; WP:src/messages/ja/attendance.json:53-55). Monthly summary columns are right-aligned and only exceptions are emphasised (WP:src/components/attendance/team-month.tsx:136-180). Color Saturday with `--jw-color-saturday` and Sunday and holidays with `--jw-color-holiday`, which the source does not.
  - Approval queue: 申請 → 承認待ち → 承認済み / 却下 (request → pending → approved / rejected); a decision needs a note and shows who decided; the old value is struck through beside the new one (WP:src/components/task-detail/extensions-card.tsx:198-224). A 承認待ち tab carries the count (WP:src/components/app/notification-bell.tsx:125-131).
  - Privacy beside the action: a note where the camera is used says images stay on the device (WP:src/messages/ja/attendance.json:3,45).
  - Employee list: avatar, name and employee code, title, unit, role, status, join date (WP:src/components/organization/people-tab.tsx:190-205). Reports get a print stylesheet (WP:src/app/globals.css:500-543).
- **Status vocabulary.** 未打刻 (not clocked in) → danger in the team view; 勤務中 (working) and 昼休み中 (on break) → progress; 勤務終了 and 定時 (on time) → done; {n}分遅刻 and 早退 (late, left early) → warning; 退勤打刻なし (no clock-out) → danger; 追加 / 修正済 → neutral tag with the reason; 年次有給休暇, 休日 / 祝日, 打刻免除 (leave, day off, exempt) → neutral (WP:src/components/attendance/team-attendance.tsx:206-232; WP:src/components/attendance/my-attendance.tsx:538-577). Several can apply to one record; show at most one shape-coded status and the rest as tags.
- **Do not carry over.** A Latin-only font with no Japanese fallback, `dd/MM/yyyy`, a non-Japan time zone and the source country's public holidays (WP:src/app/layout.tsx:14-18; WP:src/lib/format.ts:17-27; WP:src/messages/ja/attendance.json:322-331); a different pastel hue per attendance state; disabled pinch zoom (WP:src/app/layout.tsx:58-59); `window.confirm` for deleting a record (WP:src/components/attendance/record-edit-dialog.tsx:94). The source has no overtime, remaining-leave or employee-initiated request screens: take those from the product's requirements.

## 6. Japanese Automotive Service (`automotive`)

- **Choose it when** the product schedules work on vehicles: a counter PC or tablet, a wall display and mechanics' phones on the floor.
- **Set** `data-jw-profile="automotive" data-jw-density="large"` on floor and counter devices.
- **Token differences.** The accent becomes brand and action, and the rail turns blue.
  <!-- gen:overrides-automotive -->
  - Brand, action, accent (3): `brand` `#0c5ba8` · `action` `#0c5ba8` · `action-hover` `#0a4c8c`
  - Chrome (7): `sidebar-bg` `#0c5ba8` · `sidebar-fg` `#e6eef7` · `sidebar-fg-muted` `#d3e1ef` · `sidebar-hover` `rgba(255, 255, 255, 0.12)` · `sidebar-active-bg` `rgba(255, 255, 255, 0.18)` · `sidebar-active-fg` `#ffffff` · `sidebar-border` `rgba(255, 255, 255, 0.18)`
- **Chrome and navigation.** Accent-blue sidebar, white header, blue primary button. At `large` the sidebar is `288px` (rail `80px`), the header `88px` and the phone tab bar `80px`. The header carries the branch switcher with 全店舗 (all branches) (CC:web/src/components/WorkshopHeader.tsx:46-53).
- **Density.** `large`: 20px body, 48px controls, 64px rows, from CarCare's 20px workshop base (CC:DESIGN.md:109-123). Offer the size as a user setting labelled 標準 / 大きい / 特大 (standard / large / extra large), which is easier to explain to a shop than browser zoom (CC:web/src/pages/DisplaySettingsTab.tsx:8). Office-only screens such as reports may use `standard`.
- **Signature screens.**
  - Dispatch board: staff rows against time, a load meter per person, an unassigned tray, today marked, and day headers with Sunday and holidays in `--jw-color-holiday`, Saturday in `--jw-color-saturday` and the holiday's name (CC:web/src/pages/DispatchBoard.tsx:61-75,333-338,382-417). Resources are staff, not bays. Build it from `jw-cal` and `jw-event`; let the board scroll inside its own container.
  - Job cards with shape-coded status: 仮予約 dashed outline (`jw-event--provisional`), 入庫予定 soft fill with a left stripe (`jw-event`), 作業中 solid fill (`jw-event--active`), 完了 white with a green stripe and a check (`jw-event--done`), 納車済 and キャンセル grey (`jw-event--cancelled`), overlap a red ring (`is-conflict`) (CC:DESIGN.md:84-90; CC:web/src/workshop.css:518-533). The legend is built from the same classes.
  - Phone: a personal time grid that opens at now with 自分の担当 (my jobs) selected, the tab bar, and every dialog as a full-width sheet with pinned actions (CC:web/src/pages/PhoneCalendar.tsx:122,205-220; CC:web/src/modalPhone.css:6-81).
  - Vehicle identity: the plate as one unbroken string in bold tabular figures above maker and model, for example 品川 300 あ 12-34 (CC:web/src/components/ReservationDrawer.tsx:183-187), with `jw-nowrap jw-num`.
  - Deadline list: 車検満了日 (inspection expiry) and similar dates with あとN日 / 本日 / N日超過 (N days left / today / N days over); seven days or fewer in the accent, past due in danger (CC:web/src/lib.ts:87-92; CC:web/src/components/ui.tsx:116).
  - Customer-facing booking (車検 or 点検 from a phone or from LINE) is not a staff screen: keep this profile's colors and add the platform layer (section 8), using the menu → date and slot → confirm flow of `examples/mobile/`. CarCare's own public booking is a four-step page with a sticky stepper and action bar (CC:web/src/publicBooking.css:77-94).
  - Closing checks: a completion checklist that catches missing mileage and an end-of-day やり残し (left undone) summary (CC:web/src/components/SmartCheckModal.tsx:86-196; CC:web/src/components/EodReminder.tsx:250-256).
- **Status vocabulary.** Work order 仮予約 → 入庫予定 → 作業中 → 完了 → 納車済, with キャンセル as an exit (CC:shared/src/domain.ts:15); services 車検, 点検, 3ヶ月点検, 整備, オイル交換, タイヤ交換, その他 (CC:shared/src/domain.ts:12); reminders 未連絡 → 連絡済 → 予約確定; loaner cars 空き / 貸出中 / 整備中 / 使用停止 (CC:web/src/pages/LoanersPage.tsx:117-147).
- **Do not carry over.** Five palettes and four antd themes in one product; color-named tokens; antd success and warning collapsed into blue; the phone calendar's amber, teal and purple by service type; three identical status pills (CC:web/src/workshop.css:113); the 30px page title and 50px figure, which `large` caps at 28 and 40px; a week that starts on Monday in one view and Sunday in another (CC:web/src/pages/SchedulePage.tsx:86,89); confirmations whose buttons do not name the action (CC:web/src/components/ReservationDrawer.tsx:275-276).

## 7. Japanese Beauty and Booking (`beauty`)

- **Choose it when** consumers book a service and staff run the day from a calendar: nail, hair, aesthetics, clinics, studios.
- **Set** `data-jw-profile="beauty"`; the customer app adds `data-jw-platform="line"`.
- **Token differences.** Warm neutrals, a dark rose accent, softer corners and brown-tinted shadows.
  <!-- gen:overrides-beauty -->
  - Surfaces and text (7): `canvas` `#f8f5f1` · `surface-muted` `#eee9e2` · `text` `#292524` · `text-secondary` `#4a403b` · `text-muted` `#6a645f` · `text-subtle` `#6a645f` · `text-disabled` `#9c948e`
  - Borders (4): `border` `#e8e1db` · `border-subtle` `#eee9e2` · `border-strong` `#d9cfc6` · `border-control` `#8e847c`
  - Brand, action, accent (7): `brand` `#b66b61` · `action` `#8f4d46` · `action-hover` `#70403b` · `accent` `#8f4d46` · `accent-hover` `#70403b` · `accent-soft` `#f2dfd8` · `focus` `#8f4d46`
  - Status (10): `success` `#526f5e` · `success-strong` `#3e6850` · `success-soft` `#e3eee6` · `warning` `#876a44` · `warning-strong` `#6f5636` · `warning-soft` `#f0e6d4` · `warning-border` `#9b7a4e` · `neutral` `#79716d` · `neutral-soft` `#eae7e4` · `scrim` `rgba(41, 37, 36, 0.45)`
  - Chrome (8): `header-fg` `#292524` · `header-border` `#e8e1db` · `sidebar-fg` `#4a403b` · `sidebar-fg-muted` `#6a645f` · `sidebar-hover` `#eee9e2` · `sidebar-active-bg` `#f2dfd8` · `sidebar-active-fg` `#8f4d46` · `sidebar-border` `#e8e1db`
  - Table (4): `table-header-bg` `#f8f5f1` · `table-header-fg` `#4a403b` · `row-hover` `#fbf9f6` · `row-selected` `#f2dfd8`
  - Charts (5): `chart-1` `#8f4d46` · `chart-2` `#526f5e` · `chart-3` `#9b7a4e` · `chart-4` `#79716d` · `chart-5` `#b66b61`
  - Radius (3): `--jw-radius-md` `10px` · `--jw-radius-lg` `12px` · `--jw-radius-xl` `16px`
  - Shadow (3): `--jw-shadow-sm` `0 2px 8px rgba(58, 42, 33, 0.07)` · `--jw-shadow-md` `0 6px 22px rgba(58, 42, 33, 0.07)` · `--jw-shadow-lg` `0 18px 50px rgba(52, 35, 28, 0.14)`
- **Chrome and navigation.** Warm paper, charcoal ink, a dark rose accent and softer corners. Back office: white rail with a rose active item, and on phones a bottom tab bar of the four most-used tasks plus その他 (more) (HK:src/components/admin/admin-dashboard.tsx:1883-1892). Customer app: no sidebar (section 8).
- **Density.** `standard`; phones get the touch layer. The softer radius is the only shape change: spacing and type stay on the shared scales.
- **Signature screens.**
  - Booking flow in three steps, menu → date and slot → confirm, then a completion view, with `jw-stepper`. Give the stepper one column per step; the source grid has four columns for three steps (HK:src/app/globals.css:252).
  - Menu as `jw-option` cards: name, one-sentence description, price as `¥6,600〜`, duration as `60分`; category chips with すべて (all) first.
  - Slot grid: the same slot list every day at 30-minute steps, three columns on phones, 24-hour times. Unavailable slots stay visible, greyed and struck, each with a short reason, so a customer can tell "full" from "closed" (HK:src/components/salon/booking-view.tsx:83-93,430-459). `jw-slot-grid`, `jw-slot:disabled`; while loading, disable in place with 確認中 (checking).
  - Date strip: `jw-day-strip` with the weekday above the day number, Saturday in `--jw-color-saturday`, Sunday and holidays in `--jw-color-holiday`. Do not copy the source's 60 chips in one strip (HK:src/lib/scheduling.ts:12): page by week beyond two weeks.
  - Sticky CTA named after the next action, with the chosen menu and running price beside it (HK:src/components/salon/booking-view.tsx:543-564), as `jw-sticky-cta`.
  - Honest request wording: the booking is a 予約リクエスト (booking request), the completion heading is サロンの確認をお待ちください (please wait for the salon's confirmation), prices are 〜 and （目安） (from, estimate) (HK:src/components/salon/booking-view.tsx:303-305,527-535). Add 税込 (tax included), which the source omits.
  - Cancel dialog that restates the booking and the policy, with キャンセルを確定 / 予約をそのままにする (HK:src/components/salon/mypage-view.tsx:375-399).
  - Back office: week calendar with a pinned time rail and a status legend that carries counts (HK:src/app/globals.css:6672-6721); a staff-by-day shift matrix with a sticky name column that reads like the paper シフト表 (HK:src/components/admin/admin-staff-schedule.module.css:326-350).
- **Status vocabulary.** Customer side: 予約リクエスト / 確認待ち / 予約確定 (request / awaiting confirmation / confirmed). Back office: 確認待ち → 予約確定 → 来店済み → 施術中 → 会計済み (pending → confirmed → arrived → in service → paid), and 無断キャンセル (no-show). Slot reasons: 満席, 定休日, 営業時間外, 受付終了, スタッフ休, 1時間前まで. Pick one label per state and keep it across calendar, table and customer app; the source has three sets.
- **Do not carry over.** Gradients, glass bars, noise texture, watermark kanji, asymmetric "leaf" corners and the serif display face (HK:src/app/salon-ui.css:14-29,43,222); the mid rose as a button fill (4.0:1 with white); five statuses colored with different hex values in four places (HK:src/app/globals.css:6794-6817,8932-8937,9484-9521); a per-branch brand color derived by arithmetic at runtime, which reaches only part of the UI (HK:src/lib/branding.ts:55-62): a salon brand is a complete, contrast-checked token set; restaurant terms in the POS; text under 12px.

## 8. Japanese Mobile and LINE Mini App (platform layer)

- **Choose it when** a customer-facing flow runs inside LINE (LIFF, Mini App) or in a phone browser: booking, membership card, my page, a public reservation form.
- **Set** `data-jw-platform="line"` beside the product's own `data-jw-profile`. It is a layer, not a palette.
- **Token differences.** The LINE colors, larger controls, a 16px gutter and 16px body text.
  <!-- gen:overrides-line-miniapp -->
  - Size (4): `--jw-size-control` `48px` · `--jw-size-control-lg` `52px` · `--jw-size-page-gutter` `16px` · `--jw-size-section-gap` `24px`
  - Type (3): `--jw-font-size-body` `1rem` (16px) · `--jw-font-size-label` `0.9375rem` (15px) · `--jw-font-size-title` `1.25rem` (20px)
- **Chrome and navigation.** No sidebar. `jw-miniapp` is a single column, `--jw-size-miniapp-max` wide and centered on larger screens, never a drawn phone bezel (HK:src/app/salon-ui.css:71-79). LINE supplies the top chrome, so `jw-miniapp__header` stays short: brand or title and one account entry. Below it use either `jw-sticky-cta` for a multi-step flow or `jw-bottom-nav` with four labelled tabs, ホーム / 予約 / 会員証 / マイページ (home / booking / membership card / my page). Budget the fixed chrome: with header, sticky footer and tab bar together the source leaves room for two rows of slots at 390×844 (`assets/screenshots/hikari-nail-line-miniapp/06-miniapp-booking-datetime-mobile.png`).
- **Density.** Touch. Do not combine with `large` (`references/design-tokens.md` section 2).
- **Signature patterns.**
  - Browse first, log in at confirm: menus and availability are open to anonymous users, login is asked only at the moment of commitment, and the draft survives the LINE OAuth round trip (HK:src/components/salon/booking-view.tsx:39-53,470; HK:src/lib/line-liff-login.ts:117-135).
  - Safe-area insets: `viewport-fit=cover`, and `env(safe-area-inset-bottom)` on the tab bar, sticky CTA, sheets and dialog footers, as `components.css` does. Check that the top inset survives later rules; in the source a later shorthand cancels it (HK:src/app/globals.css:985).
  - Inputs: 16px text so iOS does not zoom, 48px or taller, the right `type`, `inputmode` and `autocomplete`, an example in Japanese format (`例：090-0000-0000`) and a 必須 / 任意 (required / optional) mark (HK:src/components/salon/booking-view.module.css:8-44).
  - Phone dialogs are full-width sheets with the actions pinned above the safe area (CC:web/src/modalPhone.css:6-81); public form controls are 52px tall (CC:web/src/publicBooking.css:53).
  - Feedback is inline and persistent: an error box that stays, a dedicated completion view, in-place loading labels. Mirror the tab in the URL so LINE rich-menu links can open a specific tab.
  - LINE green only on LINE-owned buttons (`jw-btn--line`): login and add friend. Explain the benefit before the add-friend button (`references/colors.md` section 6).
- **Status vocabulary.** The product profile's own. A request that still needs approval says so: 仮予約 in the workshop, 予約リクエスト in the salon.
- **Do not carry over.** Stacked `backdrop-filter` layers; an 11.5px note field beside a 16px phone field (HK:src/app/salon-ui.css:259); targets under 44px such as the 39px header avatar (HK:src/app/salon-ui.css:87-93); `<html lang="vi">` corrected to `ja` only after hydration (HK:src/app/layout.tsx:64).

## 9. Adding a profile

Add one only for a new domain with its own chrome and signature screens. A customer's brand color is not a profile: keep the product's profile and override the brand tokens in one block loaded after `tokens.css`, then check the contrast pairs of step 2.

```css
:root { /* product brand override */
  --jw-color-brand: #1f4e79; --jw-color-action: #1f4e79; --jw-color-action-hover: #173b5c;
  --jw-color-accent: #1f4e79; --jw-color-accent-hover: #173b5c; --jw-color-accent-soft: #e8eef5; --jw-color-focus: #1f4e79;
}
```

With Ant Design or shadcn/ui pass the same values through the adapter (`{ ...std, token: { ...std.token, colorPrimary: brand, colorLink: brand } }`, or the matching `--primary`, `--ring` and `--accent-foreground` variables). Red stays reserved: a red brand goes on the logo and the header, not on `action`.

1. Start from `enterprise`. Add an entry under `profile` in `assets/tokens.json` with a `$description`, overriding existing token names only; the build fails on an unknown name. Change `brand`, `action`, `accent` (with their `-hover`, `-soft` and `focus` partners) and the `header-*` and `sidebar-*` tokens first. Tint the neutrals only if the brand needs it, as `hr` and `beauty` do. Give every value a `source`.
2. Check contrast: `text` and `text-muted` on `canvas` and `surface`, `on-action` on `action`, `accent` on `surface` and on `accent-soft`, `sidebar-fg` on `sidebar-bg`, and `sidebar-active-fg` on its background, at 4.5:1 or more; `border-control` on `surface`, `canvas` and `surface-muted` at 3:1 or more (`references/colors.md` sections 2 and 4 list the pairs). Leave `saturday` and `holiday` alone: they are the same in every profile.
3. Run `node scripts/build-tokens.mjs`, then the audit on an example screen in the new profile.
4. Document it here: a row in the selection table and a section with the same eight items as the profiles above.
