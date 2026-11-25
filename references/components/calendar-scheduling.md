# Calendar and scheduling

Sizes are at standard density, and a size without a token name is a literal in `assets/components.css`. *Implementation* gives the `jw-` classes first, then the same result with shadcn/ui + Tailwind and with Ant Design 5 through `assets/theme.ts`.

Reference: CarCare's schedule: a dispatch board on desktop, a personal time grid on phones, view and date in the URL, job cards whose status is a shape (`CC:web/src/pages/SchedulePage.tsx:42-46,66-72`, `CC:web/src/pages/DispatchBoard.tsx:78-132`, `CC:web/src/pages/PhoneCalendar.tsx:205-220`, `CC:web/src/workshop.css:513-545`); Hikari's week calendar with a pinned time rail at 56px per hour and widths from real collisions (`HK:src/components/admin/admin-calendar.tsx:52`, `HK:src/lib/calendar-layout.ts`). Changed: time runs downwards and the columns are days, or staff in a one-day dispatch view, so one grid serves both; a day column is 112px so a full week fits at 1024px (CC's 160px columns show five of seven days at 1440px).

- **Anatomy.** Toolbar (previous, date field showing the period, next, `今日`, view `jw-segmented`, filter, primary `新規予約`) → legend built from the event classes → scroll region > `jw-cal`: a corner cell and one `jw-cal__head` per column, then a column of `jw-cal__time` labels and one `jw-cal__col` per day holding absolutely positioned `jw-event`s (`jw-event__time` + customer + service). The current time is a `jw-cal__now` line in today's column, its `top` set inline. Not in components.css: CarCare's horizontal staff-row board with its unassigned tray and load meter, a month grid, and an overdue mark for events.
- **Spacing and size.** Time column 56px; day column at least 112px; one hour is `--jw-cal-hour` (56px), so `top` and `height` are minutes ÷ 60 × 56px; event padding 4 × 8px, radius `--jw-radius-sm`, 3px left stripe; an event is never shorter than one line of time plus name, and 44px on touch (`CC:web/src/pages/PhoneCalendar.tsx:519-522`).
- **Typography.** Header 13px semibold tabular, `11/24 (火)`; time labels 12px muted; event 12px, start time semibold, customer with `様`. Show whole lines only, time and customer first (`CC:web/src/pages/PhoneCalendar.tsx:550-553`).
- **States.** Event: scheduled (accent-soft fill, accent stripe), `--provisional` 仮予約 (white, 2px dashed accent border), `--active` 対応中 (solid accent, white text), `--done` (white, green stripe, muted text), `--cancelled` (grey, struck through), `is-conflict` (2px danger ring). Header: `is-today` (accent underline), `is-sun` and `is-holiday` (`--jw-color-holiday`, with the holiday name), `is-sat` (`--jw-color-saturday`); both stay red and blue in every profile. Loading keeps the grid and shows a status line; an empty day says what to do next (`CC:web/src/pages/PhoneCalendar.tsx:369-373`).
- **Behaviour.** Keep view and date in the URL. Snap drags to 15 minutes (`CC:web/src/pages/DispatchBoard.tsx:19`); on desktop confirm a move only when it lands on a holiday or collides, on touch require a long press and always confirm (`CC:web/src/pages/PhoneCalendar.tsx:238-242`); finished jobs are locked. Dragging needs a keyboard path: the edit form in the drawer. Open today scrolled to the current time. Use one week start across every view.
- **Responsive.** From 1024px the week (56 + 7 × 112 = 840px fits beside the rail); 768–1023px three days (`--jw-cal-days: 3`); under 768px one day, with the week as a list of day rows that open the day (`CC:web/src/pages/PhoneCalendar.tsx:589-614`). The grid scrolls inside its own region, never the page.
- **Accessibility.** The scroll region is `role="region" tabindex="0"` with a label that says it scrolls; every event is focusable and its `aria-label` reads the whole record as a sentence (`CC:web/src/pages/DispatchBoard.tsx:91`); status is in that sentence and in the legend, not only in the fill.
- **Implementation.** Classes `jw-cal`, `jw-cal__head`, `jw-cal__time`, `jw-cal__col`, `jw-cal__now`, `jw-event` and modifiers. An event is a `<button>` (or a link).
  ```html
  <div class="jw-table-wrap" role="region" tabindex="0" aria-label="予約カレンダー（横にスクロールできます）">
    <div class="jw-cal" style="--jw-cal-days: 7">
      <div class="jw-cal__head"></div><div class="jw-cal__head is-today">11/24 (火)</div><div class="jw-cal__head is-sat">11/28 (土)</div>…
      <div><div class="jw-cal__time">9:00</div><div class="jw-cal__time">10:00</div>…</div>
      <div class="jw-cal__col">
        <button class="jw-event jw-event--provisional" style="top: 56px; height: 56px"
             aria-label="10:00〜11:00 山田 太郎 様 車検 仮予約"><span class="jw-event__time">10:00</span> 山田 太郎 様</button>
      </div>…
    </div>
  </div>
  ```
  - shadcn/ui + Tailwind: no calendar grid ships with shadcn; build this markup with `grid-cols-[56px_repeat(7,minmax(112px,1fr))]`, events `absolute inset-x-0.5 rounded-sm border-l-[3px] text-caption`.
  - Ant Design: its `Calendar` is a month picker, not a scheduler; keep the `jw-cal` markup inside the antd layout and use `Segmented`, `DatePicker` and `Drawer` around it.
- **Common mistakes.**
  - A board that does not fit its default width: 1340px of board in a 1088px box, the sixth day cut mid-card with no cue (`CC:04-schedule-week-desktop.png`); two day columns and a clipped filter at 390px (`HK:32-admin-appointments-calendar-mobile.png`).
  - Text that drops the customer: a one-hour job shows only a check mark, `09:00` and `オイル交…` (`CC:05-schedule-day-desktop.png`).
  - Colour meaning status on one device and service type on another (`CC:web/src/pages/phoneCalendar.css:4-9`), so the two legends disagree.
