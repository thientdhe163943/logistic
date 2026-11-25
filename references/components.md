# Components

Read this when you build, restyle or review a component: find it in the table, read that one file in `references/components/`, then open the matching screen in `examples/`. Each file is 20 to 35 lines; do not load them all.

**How to read a section.** Eight parts in a fixed order. Sizes are standard density; `compact`, `large` and touch values come from the same tokens (tables in `layout-system.md` and `responsive-design.md`). A size given without a token name is a literal inside `assets/components.css`. *Implementation* lists the `jw-` classes, then the same result with shadcn/ui + Tailwind (`theme.extend = tailwindTheme`, variables from `shadcnVariables(profile)`) and with Ant Design 5 (`<ConfigProvider theme={antdTheme(profile, density)}>`). Where a part says **not in components.css**, no class exists: implement the prose with tokens and do not invent a `jw-` name. Citations are `repo:path:line` with OL = Ocean Links, CC = CarCare, WP = WorkPulse, HK = Hikari Nail; rendered screenshots are cited as `CC:04-schedule-week-desktop.png`.

| Component | File | Rendered example |
| --- | --- | --- |
| App shell | `references/components/app-shell.md` | any example |
| Sidebar and top navigation | `references/components/navigation.md` | `examples/dashboard/` |
| Dashboard and KPI cards | `references/components/dashboard-kpi.md` | `examples/dashboard/` |
| Data tables and pagination | `references/components/data-table.md` | `examples/data-table/` |
| Search and filtering | `references/components/search-filter.md` | `examples/data-table/` |
| Forms and input groups | `references/components/forms.md` | `examples/forms/` |
| Buttons and icon buttons | `references/components/buttons.md` | any example |
| Select, checkbox, radio and toggle | `references/components/selection-controls.md` | `examples/forms/`, `examples/settings/` |
| Date and time pickers | `references/components/date-time-pickers.md` | `examples/forms/` |
| Status indicators | `references/components/status.md` | `examples/data-table/`, `examples/dashboard/` |
| Tabs and segmented controls | `references/components/tabs-segmented.md` | `examples/login/` (segmented) |
| Dialogs and confirmation modals | `references/components/dialogs.md` | `examples/data-table/` |
| Drawers | `references/components/drawers.md` | none |
| Toast notifications | `references/components/toasts.md` | `examples/settings/` |
| Login pages | `references/components/login.md` | `examples/login/` |
| Settings pages | `references/components/settings.md` | `examples/settings/` |
| Profile pages | `references/components/profile.md` | `examples/settings/` |
| Calendar and scheduling | `references/components/calendar-scheduling.md` | none |
| Mobile navigation | `references/components/mobile-navigation.md` | `examples/dashboard/` at 390px |
| LINE Mini App layouts | `references/components/line-miniapp.md` | `examples/mobile/` |
| Empty, loading and error states | `references/components/states.md` | `examples/data-table/` |
