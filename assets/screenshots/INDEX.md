# Screenshots

Visual references for the standard. Two kinds:

- `examples/` shows the screens in `../../examples/`, which are built only from this skill's tokens and components.
  They are the target.
- The four product folders show the source products as they render today. They are evidence: each has strong
  patterns that the standard keeps and defects that it removes. Read the "do not copy" column before imitating one.

All product screenshots were taken from local runs at 1440×900 (desktop), 820×1180 (tablet) and 390×844 (mobile),
locale `ja-JP`, time zone `Asia/Tokyo`. Data is fictional: names, companies and contact details were replaced in the
local databases before capture. Japanese glyphs are Noto Sans JP, supplied to the capture browser because the capture
machine has no Japanese system font; WorkPulse and Hikari Nail do not load a Japanese font themselves, so on a real
device their text falls back to the system font. Images are reduced to 128 colors to keep the skill small.

## examples/ (the target)

| Files | Screen | Profile |
| --- | --- | --- |
| `dashboard-{desktop,tablet,mobile}.png` | Shipment operations dashboard | `logistics` |
| `data-table-{desktop,tablet,mobile}.png` | Customer master table with empty, loading, error states and a delete dialog | `crm`, `compact` |
| `settings-{desktop,tablet,mobile}.png` | Attendance settings and profile | `hr` |
| `forms-{desktop,tablet,mobile}.png` | Business partner registration form with validation | `enterprise` |
| `login-{desktop,tablet,mobile}.png` | Login | `enterprise` |
| `mobile-{desktop,tablet,mobile}.png`, `mobile-confirm-mobile.png` | Salon booking, date and time step and confirmation step | `beauty` + LINE layer |

## oceanlinks-frontend/ (logistics)

| File | Shows | Keep | Do not copy |
| --- | --- | --- | --- |
| `01-login-desktop.png` | Login with form card and photo panel | Short form, one primary action | Photo panel as decoration |
| `02-dashboard-desktop.png` | Admin dashboard: 4 KPI cards, chart, action queue | KPI row then work queue | Oversized type for a desktop console |
| `04-shipments-table-desktop.png` | Shipment table | Sticky first column, codes in mono, `YYYY/MM/DD`, column presets 簡易 / 標準 / 詳細 | Table wider than its container with the last column clipped and no scroll cue |
| `04-shipments-table-mobile.png` | Same list as cards | A real card list under 768px | |
| `05-shipment-detail-desktop.png` | Detail drawer with tabs and progress stepper | Status as a stepper | |
| `07-shipment-create-form-desktop.png` | Create form in a modal | Grouped fields, pinned footer | |
| `10-users-table-desktop.png` | User administration table | Filters above the table | Cells truncated to a few characters at 1440px |
| `11-user-edit-dialog-desktop.png` | Edit dialog | Pinned footer buttons | Blurred page behind the dialog |
| `13-sidebar-drawer-mobile.png` | Navigation drawer on a phone | Drawer for the full menu | |
| `14-shipments-empty-desktop.png` | Empty table | An explicit empty state | |

## CarCare/ (automotive service)

Rendered at the product's 20px base size, which is the `large` density of this standard.

| File | Shows | Keep | Do not copy |
| --- | --- | --- | --- |
| `01-login-desktop.png` | Staff login | Language switch on the login page | Dark photo panel |
| `02-home-desktop.png` | Dashboard: three figures, then deadline cards | Today's numbers first, then what needs action; colored top edge instead of filled cards | |
| `04-schedule-week-desktop.png` | Dispatch board: staff rows by day, load meters, legend, unassigned tray | Shape-coded job cards (dashed, tinted, solid, check), legend that repeats the card style | Week view that fits 5 of 7 days at 1440px |
| `07-new-reservation-modal-desktop.png` | New reservation dialog | Head, scrolling body, pinned footer | |
| `09-customers-desktop.png` | Customers and vehicles table | Two-line cells, 様 after names, bars-plus-label budget indicator | Low-contrast placeholder |
| `15-settings-desktop.png` | Settings, staff tab | Tabs as a segmented group | |
| `24-home-mobile.png` | Dashboard on a phone | Bottom tab bar with その他 | |
| `25-schedule-day-mobile.png` | Day schedule on a phone | A redesigned time grid, not a shrunken board | Per-service colors that the desktop board does not use |
| `28-new-reservation-modal-mobile.png` | Dialog on a phone | Full-width sheet with pinned actions | |
| `29-customers-mobile.png` | Customers as cards | Table to card list | |
| `32-booking-step1-datetime-mobile.png` | Public booking, date and time | Sticky stepper and action bar, large slots | Labels that break mid-word |

## workpulseAsia/ (HR and workforce)

| File | Shows | Keep | Do not copy |
| --- | --- | --- | --- |
| `02-dashboard-desktop.png` | Dashboard in the app shell | Light rail with grouped navigation, 56px header, one card recipe | |
| `04-attendance-clock-desktop.png` | Time clock | One state-driven button, preconditions listed beside it | Gradient clock card |
| `06-attendance-team-desktop.png` | Team attendance: stat tiles and monthly table | Right-aligned numeric columns, segmented period control | `11/2026` month format instead of 2026年11月 |
| `09-approvals-desktop.png` | Approval queue | Tab with count | |
| `11-users-table-desktop.png` | Users and roles | Avatar plus two-line identity cell, status with dot and text | Six stat tiles above a table |
| `19-calendar-month-desktop.png` | Month calendar | Mini calendar plus summary | |
| `22-dialog-add-user-desktop.png` | Add user dialog | Two-column form in a dialog | |
| `29-users-table-tablet.png` | Users on a tablet | | Table cut off at the right, headers breaking one character per line |
| `33-attendance-clock-mobile.png` | Time clock on a phone | Large single action | |
| `34-users-table-mobile.png` | Users on a phone | | A horizontally scrolling table where a card list belongs |

## hikari-nail-line-miniapp/ (beauty, booking, LINE Mini App)

| File | Shows | Keep | Do not copy |
| --- | --- | --- | --- |
| `01-miniapp-home-mobile.png` | Mini app home | Bottom tab bar with four items | Photo hero, 7–9px captions |
| `04-miniapp-booking-menu-mobile.png` | Booking step 1, menu | Stepper, disabled call to action until a choice is made | |
| `06-miniapp-booking-datetime-mobile.png` | Booking step 2, date and time | Day strip, 3-column slot grid, sticky footer naming the next action | Fixed chrome that leaves two slot rows visible, 8px capacity labels |
| `08-miniapp-booking-confirm-mobile.png` | Booking step 3, confirmation | Policy acknowledged before submit | |
| `10-miniapp-booking-complete-mobile.png` | Completion | Honest "request received, waiting for the salon" wording | |
| `11-miniapp-mypage-mobile.png` | My page | Upcoming booking first | |
| `16-miniapp-error-state-mobile.png` | Error state | A recoverable error screen | |
| `20-staff-overview-mobile.png` | Staff portal on a phone | | |
| `26-admin-dashboard-desktop.png` | Admin dashboard | "対応が必要" attention strip with counts | Oversized radius, tinted shadows, a non-Japanese label left in the period switch |
| `30-admin-appointments-calendar-desktop.png` | Appointment week calendar | Status legend | |
| `33-admin-customers-desktop.png` | Customer table | Filter column | |

The full capture sets (141 images with route tables, measurements and observations) are not part of the skill; the
findings drawn from them are in `../../references/repository-analysis.md` and `../../references/repos/`.
