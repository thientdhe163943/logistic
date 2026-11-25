# Typography

Read this when you choose fonts, sizes or weights, load Japanese fonts, or review a screen whose text looks too small, too large or unevenly weighted.

Contents: [1 Font stack](#1-font-stack) · [2 Loading](#2-loading) · [3 System fallbacks and the weight set](#3-system-fallbacks-and-the-weight-set) · [4 Type scale](#4-type-scale) · [5 Line-height and letter-spacing](#5-line-height-and-letter-spacing) · [6 Numerals and codes](#6-numerals-and-codes) · [7 Hierarchy on operational screens](#7-hierarchy-on-operational-screens) · [8 Mixed Japanese and Latin text](#8-mixed-japanese-and-latin-text) · [9 What not to do](#9-what-not-to-do) · [10 Wiring](#10-wiring)

Every value below is a token in `assets/tokens.json`. Citations name the source repository and file (`CC:web/src/typography.css:8`); `shots/CC:N` is line N of that repository's rendered-screenshot index (`screenshots/<repo>/INDEX.md`).

## 1. Font stack

```css
--jw-font-sans: 'Noto Sans Variable', 'Noto Sans', 'Noto Sans JP Variable', 'Noto Sans JP',
                'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Yu Gothic UI', 'Yu Gothic', Meiryo, sans-serif;
--jw-font-mono: 'IBM Plex Mono', 'Noto Sans Mono', ui-monospace, SFMono-Regular, Menlo, monospace;
```

- **Latin first, Japanese second, same family.** A browser resolves the stack per character: Noto Sans draws Latin letters, digits and Vietnamese diacritics, and Noto Sans JP draws kana and kanji with matching stroke weight, so a mixed string such as 2026年11月24日 looks like one font. CC ships this pairing (`CC:web/src/typography.css:3-8`); the system chain after it comes from OL (`OL:design-systems/ocean-links/tokens.css:41-43`).
- **One stack for every locale.** OL sets English in Inter and swaps the whole UI to its Japanese stack under `.lang-ja` with `!important` (`OL:src/shared/styles/tailwind.css:101-105,233-245`), so its Latin text changes design with the language. A Latin-first stack needs no swap.
- **System fonts are for the first paint and for offline use**, in an order that reaches Hiragino on Apple devices and Yu Gothic UI before Meiryo on Windows. They are not the design; section 3 explains what they cost.
- **One family for all text.** Headings use the same stack as body text. The mono stack is for codes only (section 6).

## 2. Loading

| Rule | Reason | Evidence |
| --- | --- | --- |
| Self-host through Fontsource: `@fontsource-variable/noto-sans` and `@fontsource-variable/noto-sans-jp` | Production must not depend on a font CDN at run time: corporate and shop-floor networks block them | `CC:web/src/typography.css:3-4`, `OL:src/main.tsx:6-8`; CC analysis §10, OL analysis §10 |
| Leave the subsetting to `unicode-range` | The Noto Sans JP stylesheet is 124 `@font-face` rules, one slice of characters each, and the browser downloads only the slices a page uses. Do not merge the files, inline them, or preload a slice | `@fontsource-variable/noto-sans-jp/wght.css` (124 rules); CC's comment at `CC:web/src/typography.css:1`; CC preloads nothing (CC analysis §2.3) |
| Keep `font-display: swap` | Fontsource sets it on every rule, so text is readable at once in the system fallback and then swaps. Do not hide text while fonts load | Same stylesheet; HK sets `display: "swap"` (`HK:src/app/layout.tsx:13`) |
| Use the variable files | One file per slice carries `font-weight: 100 900`, so the four weights cost one download | Same stylesheet |
| Load the mono face only if the product shows codes | A declared but unloaded font is a silent fallback | OL declares IBM Plex Mono and never loads it (`OL:design-systems/ocean-links/tokens.css:44`); WP's `--font-mono` points at an undefined variable while `font-mono` is used 41 times (`WP:src/app/globals.css:12`) |
| Ship the licence files | Noto fonts are under the OFL | CC keeps them in `web/public/fonts/` (CC analysis §2.3) |

`next/font/google` satisfies the first rule too: it fetches the files at build time and serves them from the application's own origin (section 10).

## 3. System fallbacks and the weight set

Until the webfont arrives, and whenever it cannot load, Japanese text is drawn by the operating system. These fonts have few weights, and the browser maps a missing weight to the nearest one it has (a missing 500 falls to 400 or lighter; a missing 600 or 700 goes heavier first).

| Platform | Japanese font reached by the stack | Weights it ships | 400 / 500 / 600 / 700 render as |
| --- | --- | --- | --- |
| macOS | Hiragino Sans | W0 to W9 | Four distinct weights |
| iOS, iPadOS | Hiragino Sans | W3 and W6, with heavier weights on newer versions | W3, W3, W6, W6 or heavier |
| Windows 10 and 11 | Yu Gothic UI | Light, Semilight, Regular, Semibold, Bold | Regular, Regular, Semibold, Bold |
| Windows without Yu Gothic | Meiryo | Regular, Bold | Regular, Regular, Bold, Bold |
| Android | Noto Sans CJK JP, through `sans-serif` | One Regular weight for most of Android's history; a variable font on recent versions | Regular, Regular, then a synthesized bold |

What follows from the table:

- **Load the webfont.** WP and HK name no Japanese family, so every device shows a different font with uncontrolled weights (`WP:src/app/layout.tsx:14-18`, `HK:src/app/readability.css:4-22`). Audit: `type/no-japanese-font`, `render/font-jp`.
- **The weight set is 400 / 500 / 600 / 700** (`--jw-font-weight-regular`, `-medium`, `-semibold`, `-bold`; CC's set, `CC:DESIGN.md:123`). All four lie inside the 100–900 axis of both Noto fonts, and in every fallback they collapse into two groups, regular (400, 500) and bold (600, 700), without changing the order of emphasis.
- **Hierarchy must survive with two weights.** Do not separate two levels only by 400 against 500, or only by 600 against 700; add size or color. Check a screen once with the webfont blocked.
- **No other weights.** HK declares 650, 720, 750, 780, 820 and 850 in about 40% of its weight declarations while its font ships hundreds from 400 to 800, so they cannot render as written (`HK:src/app/layout.tsx:12`, HK analysis §11). CC's older surfaces still use 800 and 650 (CC analysis §2.3). Light weights are excluded because thin kanji strokes break up on low-density office monitors.
- **`lang="ja"` decides the glyph shapes** where one system font covers Chinese, Japanese and Korean. HK serves `lang="vi"` until hydration (`HK:src/app/layout.tsx:64`).

| Weight | Token | Use |
| --- | --- | --- |
| 400 | `--jw-font-weight-regular` | Body text, table cells, values. The default: OL uses `font-semibold` 476 times and `font-normal` 14 times (OL analysis §2.4), which leaves nothing for emphasis |
| 500 | `--jw-font-weight-medium` | Form labels, navigation, tabs, buttons |
| 600 | `--jw-font-weight-semibold` | Section headings, card titles, the primary column of a table |
| 700 | `--jw-font-weight-bold` | Page and dialog titles, KPI figures |

## 4. Type scale

Sizes are `rem`, so they follow the reader's browser setting. The columns are the three densities (`data-jw-density`) and the automatic touch adjustment under `pointer: coarse`, which applies to `compact` and `standard`.

| Token | Role | compact | standard | large | touch | Weight | Line-height |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `--jw-font-size-caption` | Badges, counters, timestamps. The floor | 12 | 12 | 16 | 12 | 400 or 500 | snug |
| `--jw-font-size-small` | Helper text, dense table meta, codes | 13 | 13 | 18 | 13 | 400 | snug |
| `--jw-font-size-label` | Form labels, buttons, navigation, inputs | 14 | 14 | 18 | 15 | 500 | snug |
| `--jw-font-size-cell` | Table cells | 13 | 14 | 18 | 15 | 400 | snug |
| `--jw-font-size-body` | Reading text | 14 | 15 | 20 | 16 | 400 | body |
| `--jw-font-size-body-lg` | Card titles, mobile body, inputs on touch devices | 16 | 16 | 20 | 16 | 400, titles 600 | body |
| `--jw-font-size-heading` | Section headings, dialog titles | 18 | 18 | 24 | 18 | 600 or 700 | snug |
| `--jw-font-size-title` | Page title | 20 | 20 | 28 | 20 | 700 | tight |
| `--jw-font-size-display` | Login headline, completion screens | 24 | 24 | 32 | 24 | 700 | tight |
| `--jw-font-size-figure` | KPI numbers | 28 | 28 | 40 | 28 | 700 | tight |

- **12px is the floor for Japanese.** A kanji such as 鬱 or 警 needs more pixels than any Latin letter. `--jw-font-size-caption` is the smallest size and it is for short labels, not sentences.
- **Density is an attribute, not a set of overrides.** Set `data-jw-density` on a container and every size, control height and row height moves together. This is CC's structure: one base variable that the user can set to 標準 / 大きい / 特大 (`CC:web/src/workshop.css:17-19`, `CC:web/src/pages/DisplaySettingsTab.tsx:8`). `large` is that 20px floor mode with its title and figures capped lower. Offer density as a 文字サイズ setting where staff are older or read from a distance.
- **The LINE layer** (`data-jw-platform="line"`) sets body 16, label 15 and title 20.
- Do not set a pixel `font-size` on `html`: it breaks the `rem` scale and the reader's zoom.

## 5. Line-height and letter-spacing

| Token | Value | Use |
| --- | --- | --- |
| `--jw-line-height-tight` | 1.25 | KPI figures and titles that stay on one line |
| `--jw-line-height-snug` | 1.4 | Table cells, buttons, navigation, labels that may wrap to two lines |
| `--jw-line-height-body` | 1.6 | Japanese body text (`CC:web/src/workshop.css:33`, `CC:DESIGN.md:127`) |
| `--jw-line-height-relaxed` | 1.7 | Long-form Japanese: notices, terms, help |
| `--jw-letter-spacing-normal` | 0 | All Japanese text |
| `--jw-letter-spacing-wide` | 0.04em | Short headings on consumer screens only (`HK:src/app/globals.css:73`) |

- **Kanji fill the whole em square**, so Japanese set at Latin leading looks like touching lines. OL enlarged its sizes and kept Tailwind's line-heights, 16/20 and 14/16 (`OL:tailwind.config.ts:17-18`); it defines 1.7 for Japanese in a variable that no rule reads (`OL:src/shared/styles/tailwind.css:104`) and patches single components with `leading-[1.6]` (OL analysis §11). Audit: `type/tight-leading`.
- **Line-height travels with the size.** `tailwindTheme.fontSize` pairs each size with its line-height (`text-body` is 15px at 1.6, `text-label` 14px at 1.4, `text-title` 20px at 1.25), so no component sets leading by hand. Use unitless values.
- **Japanese is set solid.** Tracking is 0. OL resets it to `normal` for Japanese for this reason (`OL:src/shared/styles/tailwind.css:233-245`). Do not turn on proportional kana (`font-feature-settings: 'palt'`): none of the four products uses it (analyses §6), and it is not available in every fallback font, so lines would re-flow when the webfont swaps in.

## 6. Numerals and codes

- **Tabular figures wherever numbers are compared**: table columns, KPI figures, times, dates, prices, counts, pagination. Use `jw-num` or `td.is-num`; the KPI, calendar, day-strip and price components already set it. CC applies `tabular-nums` to every table (`CC:web/src/workshop.css:181`), the whole phone calendar (`CC:web/src/pages/phoneCalendar.css:13`) and its console dashboard (`CC:web/src/platform/dashboard.css:33`); OL sets it on KPI values (`OL:src/features/dashboard-home/components/dashboard-kpi.tsx:76`); WP uses it 162 times with right-aligned numeric columns (WP analysis §10).
- **Right-align numeric columns** and keep the unit attached to the number (`jw-nowrap`).
- **Mono for codes that must not be misread**: tracking numbers, container numbers, B/L numbers, order codes. `td.is-code` sets `--jw-font-mono` at `--jw-font-size-small` and keeps the code on one line, as OL does for B/L numbers (`OL:src/features/shipments/components/shipment-table.tsx:550-551`).
- **A code that contains kana or kanji stays in the sans stack.** The mono faces have no Japanese glyphs, so a vehicle plate such as 品川 300 あ 12-34 would mix two fonts. CC renders plates as bold sans text with tabular figures (`CC:web/src/components/ReservationDrawer.tsx:185`, CC analysis §6).

## 7. Hierarchy on operational screens

- **One page title at `--jw-font-size-title` (20px, 700)** and one `h1` per screen. OL renders two `h1` elements on its shipment list (`OL:src/app/layouts/components/AppShell.tsx:695`, `OL:src/pages/ShipmentsPage.tsx:563`).
- **Section headings at `--jw-font-size-heading` (18px, 600); card titles at `--jw-font-size-body-lg` (16px, 600).** Below that, hierarchy comes from weight, from color (`--jw-color-text`, `-text-secondary`, `-text-muted`) and from position, not from more sizes. CC's screens stay readable for this reason: weight and color do the work (`shots/CC:79`).
- **No display sizes inside the application.** `--jw-font-size-display` is for the login headline and completion screens, and `--jw-font-size-figure` for KPI numbers; nothing else is larger than the page title.
- **A title keeps one weight across screens.** HK's page titles are 22px at weight 500 on one screen and 700 on another (`shots/HK:139`).

Findings that this rule answers. Audit: `type/giant-heading` (40px and above, or Tailwind `text-5xl` and above), `type/size-sprawl`.

| Product | Finding | Source |
| --- | --- | --- |
| WP | A KPI card with a 60px number on a gradient; `text-5xl` and `text-6xl`; one-off 40, 36 and 32px sizes; 41 distinct arbitrary sizes | `WP:src/components/dashboard/kpi-cards.tsx:271,282`, WP analysis §2.2 |
| OL | `text-4xl` at 38px five times and `text-5xl` to `text-9xl` (50 to 130px) five times | OL analysis §2.4 |
| CC | A 34px dashboard hero and a 36px login headline; a 50px KPI figure and a 30px page title in the 20px workshop mode, which `large` density caps at 40 and 28 | `CC:web/src/platform/dashboard.css:54`, `CC:web/src/pages/login.css:46`, `CC:web/src/pages/home.css:8`, `CC:web/src/components/workshopHeader.css:14` |
| HK | A serif headline of up to 5.5rem beside the application; 81 distinct font sizes | `HK:src/app/salon-ui.css:67`, HK analysis §2.2 |

## 8. Mixed Japanese and Latin text

- **No space between Japanese and adjacent Latin letters or digits** (Excel出力, 全128件), and none inserted by the library: Ant Design puts a space between two kanji in a button unless `autoInsertSpace` is off (`CC:web/src/main.tsx:39`).
- **Half-width digits and Latin letters, full-width katakana and punctuation** (`japanese-localization.md`, section 7). Width errors show at once in a same-family stack because the full-width forms come from the Japanese font.
- **Industry abbreviations stay in Latin** and are typed in their real case: ETA, ETD, B/L, POL, POD (OL analysis §12). Do not create capitals with CSS.
- **Vietnamese and English text come from Noto Sans**, the first family, which has the diacritics. HK met split accents when a Japanese gothic font drew Vietnamese (`HK:src/app/globals.css:24`); the order of the stack prevents it.
- **Japanese quotation marks around a name inside a sentence**: タスク「{target}」 (`WP:src/messages/ja/notifications.json:34`).
- **Long Latin tokens inside Japanese text** (URLs, email addresses, codes) wrap through `overflow-wrap: anywhere` on `body`; dates, amounts and codes that must stay whole take `jw-nowrap`.

## 9. What not to do

| Do not | Why | Evidence | Audit rule |
| --- | --- | --- | --- |
| Set text under 12px | Kanji lose their inner strokes | HK: 42% of font-size declarations are under 12px and 16% under 10px, down to a 7px month label and an 8px slot count (`HK:src/app/globals.css:357`, `HK:src/app/readability.css:51-60`). WP: `text-[11px]` 188 times and `text-[10px]` 73 times, a 9px badge (`WP:src/components/app/sidebar.tsx:201,345`). CC: an 11px notification count (`CC:web/src/components/workshopHeader.css:44`) | `a11y/small-text`, `render/small-text` |
| Fix sizes afterwards with a remap or override layer | The class no longer states the rendered size, and the layers fight each other | OL remaps `text-[9px]` to 11px up to `text-[34px]` to 36px in global CSS, then again at 1536px and 1920px (`OL:src/shared/styles/tailwind.css:119-173,471-515`). HK's `readability.css` raises sizes and `salon-ui.css` lowers them again (HK analysis §11) | `type/size-sprawl`, `css/important-overuse` |
| Use negative letter-spacing | Kana and kanji already touch at 0 | CC `-.02em` on the header title and `-.03em` on the login headline (`CC:web/src/components/workshopHeader.css:14`, `CC:web/src/pages/login.css:46`); OL `--od-tracking-display: -0.03em` (`OL:design-systems/ocean-links/tokens.css:47`); WP `tracking-[-0.035em]` (`WP:src/app/(auth)/login/page.tsx:104`); HK on serif headings (`HK:src/app/salon-ui.css:67`) | `type/letter-spacing` |
| Use italics | Japanese fonts have no italic; the browser slants the glyphs | WP sets placeholder text in `italic` (`WP:src/components/task-detail/task-detail-view.tsx:112`); HK's italic regular price is hard to read (`shots/HK:121`) | `type/italic` |
| Use uppercase or wide-tracked eyebrow labels | Uppercase does nothing to Japanese, and tracking spreads kana apart | OL: 87 `uppercase` classes on field and section labels (`OL:src/shared/components/table/data-table-mobile-card.tsx:89`). WP: `text-[10px] font-bold tracking-[0.12em] uppercase` on sidebar groups (`WP:src/components/app/sidebar.tsx:345`). HK: `letter-spacing: .2em` eyebrows (`HK:src/app/globals.css:49`) | `type/uppercase`, `type/letter-spacing` |
| Use a display serif for Japanese headings | A Latin display face has no kana or kanji, so the heading falls back glyph by glyph | OL's Fraunces is Latin-only, and its own CSS forces headings back to the UI font inside the application (`OL:design-systems/ocean-links/tokens.css:39`, `OL:src/shared/styles/tailwind.css:247-260`). HK loads Noto Serif JP for customer headings and uses Georgia in admin modules (`HK:src/app/layout.tsx:18-24`, `HK:src/components/admin/admin-staff-schedule.module.css:63`) | `type/font-family-sprawl` |
| Apply `capitalize` to translated text | It does nothing to Japanese | WP on weekday names (`WP:src/components/attendance/my-attendance.tsx:71`) | — |

## 10. Wiring

**Plain CSS.** Import the fonts, then the tokens, then the components. `components.css` puts `--jw-font-sans`, `--jw-font-size-body` and `--jw-line-height-body` on `body`, and form controls inherit the font.

```css
@import '@fontsource-variable/noto-sans/wght.css';
@import '@fontsource-variable/noto-sans-jp/wght.css';
@import './tokens.css';      /* --jw-font-sans names 'Noto Sans Variable' and 'Noto Sans JP Variable' */
@import './components.css';  /* optional; without it: body { font: var(--jw-font-size-body)/var(--jw-line-height-body) var(--jw-font-sans); } */
```

**Tailwind 3.** `tailwindTheme` (from `assets/theme.ts`) supplies `font-sans`, `font-mono` and `text-caption` to `text-figure`, each with its line-height. Put `fontSize` outside `extend` as well, so the stock steps (`text-xs`, `text-5xl`) stop compiling. Tailwind 4: see `design-tokens.md`.

```ts
import { tailwindTheme } from './theme';
export default { content: ['./src/**/*.{ts,tsx}'], theme: { fontSize: tailwindTheme.fontSize, extend: tailwindTheme } };
// <h1 class="text-title font-bold">出荷一覧</h1>   <td class="font-mono text-small whitespace-nowrap">SAMPLE-2026-001</td>
```

**next/font.** Load Noto Sans JP next to the Latin face. This is the WorkPulse gap: it loads Be Vietnam Pro with the `latin` and `vietnamese` subsets and nothing for Japanese (`WP:src/app/layout.tsx:14-18`). `next/font` generates its own family names, so re-declare the token with the two variables in front of the same system chain.

```tsx
// app/layout.tsx
import { Noto_Sans, Noto_Sans_JP } from 'next/font/google'; // downloaded at build time, served from your origin
const latin = Noto_Sans({ subsets: ['latin', 'vietnamese'], display: 'swap', variable: '--font-latin' });
const jp = Noto_Sans_JP({ subsets: ['latin'], display: 'swap', variable: '--font-jp', preload: false }); // kana and kanji arrive as unicode-range slices
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ja" className={`${latin.variable} ${jp.variable}`}><body>{children}</body></html>;
}
```

```css
/* after tokens.css */
:root { --jw-font-sans: var(--font-latin), var(--font-jp), 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Yu Gothic UI', 'Yu Gothic', Meiryo, sans-serif; }
```

**Ant Design 5.** `antdTheme(profile, density)` passes the font stack, a 14px base (`fontSizeSM` 13, `fontSizeLG` 16) and line-height 1.6. antd receives resolved values, so with `next/font` hand it the variable instead, as CC does (`CC:web/src/workshopTheme.ts:36`).

```tsx
const theme = antdTheme('enterprise', 'standard');
<ConfigProvider locale={jaJP} button={{ autoInsertSpace: false }} theme={{ ...theme, token: { ...theme.token, fontFamily: 'var(--jw-font-sans)' } }}>
```
