# Date and time pickers

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: CarCare. Its pickers keep the field read-only so the phone keyboard stays closed (21 call sites), use 24-hour `HH:mm` in 15-minute steps and show `YYYY年M月D日(曜)` or `YYYY/MM/DD` (`CC:web/src/components/NewReservationModal.tsx:458-461,576`), and clamp the popup to the phone width (`CC:web/src/pickerPhone.css:7-10`). Ocean Links turns the Japanese date field into a typed `YYYY/MM/DD` text input that still emits ISO values (`OL:src/shared/components/ui/TextField.tsx:43-96`). Rejected: `dd/MM/yyyy` under a Japanese UI (`WP:src/components/shared/date-field.tsx:62`) and five different date entry patterns in one product (WP).

- **Anatomy.** A `jw-field` with `jw-input jw-input--date`; a range is a `jw-input-group` of two date inputs joined by `jw-input-group__sep` `〜`; time is a second input or select beside the date. A calendar popup, when the library provides one: month header with labelled previous and next buttons, weekday row, day grid, optional `今日` shortcut.
- **Spacing and size.** Date field max width 11em; height `--jw-size-control`; popup on `--jw-radius-lg` with `--jw-shadow-md` at `--jw-z-dropdown`; day cells at least `--jw-size-control` (36px) on desktop and `--jw-size-tap-min` (44px) on touch (`CC:DESIGN.md:246`). The popup itself is not in components.css.
- **Typography.** 14px tabular numerals (16px on touch). Display `2026/11/24`, or `2026年11月24日(火)` where the weekday matters (bookings, schedules); time `14:30`, never 12-hour.
- **States.** Invalid and disabled as inputs. In the grid: today is outlined, selected is `--jw-color-action` fill, Sunday and public holidays use `--jw-color-holiday` and Saturday `--jw-color-saturday` (red and blue in every profile, the Japanese calendar convention and the one use of red that is not a problem state), and unavailable days are disabled with the reason stated near the field (CC both disables dates and explains, `CC:web/src/pages/TasksPage.tsx:220-255`).
- **Behaviour.** Store and send ISO `YYYY-MM-DD` and compute in fixed `Asia/Tokyo` (`CC:web/src/time.ts:7`). On desktop allow typing: accept `2026/11/24`, `20261124` and full-width digits, and format on blur. A native `<input type="date">` shows the browser's own locale format, so use it where that is acceptable (touch devices), and a text field or library picker where the `YYYY/MM/DD` display must be guaranteed. Time moves in 15-minute steps (`step="900"`, `minuteStep={15}`). Choose one week start per product: CC starts the desktop week on Monday and the month grid on Sunday (`CC:web/src/pages/SchedulePage.tsx:86,89`).
- **Responsive.** Under 768px: native date and time inputs are acceptable; a library picker keeps its input read-only so the keyboard does not cover the popup, shows one month of a range at a time and is no wider than `min(100%, viewport − 32px)`; a date sheet opens from the bottom (`CC:26-schedule-date-picker-mobile.png`).
- **Accessibility.** A visible label; the expected format as help text for typed fields; month buttons with `aria-label` (`前の月`, `次の月`); arrow-key movement in the grid, which OL's page-local picker lacks (`OL:src/pages/ShipmentsPage.tsx:1245-1266`); the two inputs of a range grouped with `role="group"` and each labelled.
- **Implementation.** Classes `jw-input--date`, `jw-input-group`, `jw-input-group__sep`.
  ```html
  <div class="jw-field">
    <label class="jw-label" for="d">予約日<span class="jw-required">必須</span></label>
    <input class="jw-input jw-input--date" id="d" type="date" min="2026-11-24">
  </div>
  <div class="jw-input-group" role="group" aria-label="対象期間">
    <input class="jw-input jw-input--date" inputmode="numeric" placeholder="2026/11/01" aria-label="開始日">
    <span class="jw-input-group__sep">〜</span>
    <input class="jw-input jw-input--date" inputmode="numeric" placeholder="2026/11/30" aria-label="終了日">
  </div>
  <input class="jw-input" type="time" step="900" aria-label="開始時刻">
  ```
  - shadcn/ui + Tailwind: `Popover` + `Calendar` with `locale={ja}` from date-fns and `format(date, 'yyyy/MM/dd')`; panel `rounded-lg shadow-md`; day cells `h-control w-control`. 
  - Ant Design: `DatePicker format="YYYY/MM/DD"` and `TimePicker format="HH:mm" minuteStep={15}`, with `inputReadOnly` on touch devices only so that desktop users can type (CarCare sets it everywhere); a period is one `RangePicker` with the same format and presets such as 今日 / 今週 / 今月 / 先月, under `<ConfigProvider locale={jaJP}>` with the dayjs `ja` locale.
- **Common mistakes.**
  - Mixed formats on one screen: `25/11/2026`, `2026/11/25水曜日` and `11/2026` in WP (`WP:04-attendance-clock-desktop.png`, `WP:11-users-table-desktop.png`); `23/11 – 29/11/2026` beside a `2026/11/23` input in HK (`HK:30-admin-appointments-calendar-desktop.png`).
  - A phone date sheet that leaves a third of its height blank (`CC:26-schedule-date-picker-mobile.png`): size the sheet to its content.
  - Different steps for the same booking: 15 minutes in the form and 30 in the move dialog (`CC:web/src/components/ReservationDrawer.tsx:339`).
