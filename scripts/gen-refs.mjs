#!/usr/bin/env node
// Fills the <!-- gen:NAME --> … <!-- /gen:NAME --> regions of the japan-web-design reference files from assets/tokens.json,
// so token values, sources and contrast ratios in the docs cannot drift from the JSON.
//   node scripts/gen-refs.mjs            rewrite the regions in references/*.md
//   node scripts/gen-refs.mjs --print X  print one region (tokens | density | roles | palettes | overrides)
//   node scripts/gen-refs.mjs --check    exit 1 if a region is out of date
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const ARGS = process.argv.slice(2);
const J = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/tokens.json'), 'utf8'));
const leaves = (set) => Object.entries(set || {}).filter(([k]) => !k.startsWith('$')).flatMap(([g, ls]) => Object.entries(ls).filter(([k]) => !k.startsWith('$')).map(([n, l]) => ({ group: g, name: `${g}-${n}`, ...l })));
const flat = (set) => Object.fromEntries(leaves(set).map((l) => [l.name, l.$value]));
const base = flat(J.base);
const esc = (s) => String(s).replace(/\|/g, '\\|');
const px = (v) => (/^-?[\d.]+rem$/.test(v) ? ` (${parseFloat(v) * 16}px)` : '');
const code = (v) => '`' + v + '`';

// Uses for tokens that carry no $description in tokens.json (wording follows assets/components.css).
const USE = {
  'color-action-hover': 'Primary button hover and pressed.', 'color-on-action': 'Label and icon on the action fill.',
  'color-accent-hover': 'Link and ghost-button hover.', 'color-on-accent': 'Text on accent fills (checked box, active event block).',
  'color-danger-soft': 'Invalid field and danger alert background.', 'color-warning-soft': 'Warning alert and tag background.',
  'color-warning-border': 'Warning alert border, warning status diamond, toast stripe.', 'color-success-soft': 'Success alert and tag background.',
  'color-neutral-soft': 'Cancelled or inactive block background.', 'color-header-bg': 'App header background.', 'color-header-fg': 'App header text and icons.',
  'color-header-border': 'App header bottom line.', 'color-sidebar-fg': 'Sidebar item text.', 'color-sidebar-fg-muted': 'Sidebar group labels.',
  'color-sidebar-hover': 'Sidebar item hover.', 'color-sidebar-active-bg': 'Current sidebar item background.', 'color-sidebar-active-fg': 'Current sidebar item text, sidebar brand name.',
  'color-sidebar-border': 'Sidebar edge and dividers.', 'color-table-header-bg': 'Table and calendar header row.', 'color-row-hover': 'Table row hover.',
  'color-row-selected': 'Selected table row.', 'color-chart-1': 'Chart series 1 (the accent).', 'color-chart-2': 'Chart series 2.', 'color-chart-3': 'Chart series 3.',
  'color-chart-4': 'Chart series 4.', 'color-chart-5': 'Chart series 5.', 'font-weight-regular': 'Body text, table cells, values.',
  'space-0': 'Reset.', 'space-1': 'Tight gaps: breadcrumb, tab row, label stacks.', 'space-2': 'Default gap between sibling controls.', 'space-3': 'Input padding, card header padding.',
  'space-4': 'Card padding, form field gap, phone page gutter.', 'space-5': 'Form section gap, dialog body padding.', 'space-6': 'Page top padding, scrim padding, large-button padding.',
  'space-8': 'Login card padding, room for an icon inside an input.', 'space-10': 'Empty-state padding.', 'space-12': 'Page bottom padding.', 'space-16': 'Largest step; rarely needed in an operational screen.',
  'border-width-default': 'Every border and divider.', 'size-cell-x': 'Table cell horizontal padding. Changes with density.', 'size-cell-y': 'Table cell vertical padding. Changes with density.',
  'size-icon-sm': 'Icons inside inputs, tags and table cells.', 'size-icon': 'Default icon in buttons and navigation.', 'size-icon-lg': 'Bottom-navigation icons.',
  'size-sidebar-collapsed': 'Icon rail. Changes with density.', 'size-header': 'App header height. Changes with density.', 'size-section-gap': 'Gap between page sections. Changes with density.',
  'size-form-max': 'Maximum form width.', 'size-dialog-sm': 'Confirmation dialog width.', 'size-dialog': 'Default dialog width.', 'size-dialog-lg': 'Wide dialog (table or two-column form).',
  'size-drawer': 'Detail drawer width.', 'breakpoint-sm': 'Large phones.', 'breakpoint-lg': 'Settings navigation and two-column pages stack below it.', 'breakpoint-xl': 'Wide desktop layouts.',
  'ease-standard': 'Default easing for state changes.', 'ease-out': 'Entering sheets and drawers, press feedback.', 'z-base': 'In-flow content.', 'z-bottom-nav': 'Phone bottom navigation, sticky CTA.',
  'z-header': 'App header.', 'z-sidebar': 'Sidebar.', 'z-dropdown': 'Menus, popovers, date pickers.', 'z-drawer': 'Detail drawer.', 'z-modal': 'Scrim and dialog.', 'z-toast': 'Toasts, above dialogs.',
  'z-tooltip': 'Tooltips and the skip link.',
};

function tokens() {
  const out = [];
  for (const [group, ls] of Object.entries(J.base)) {
    out.push(`### ${group}`, '| Token | Value | Use | Source |', '| --- | --- | --- | --- |');
    for (const [n, l] of Object.entries(ls)) {
      const name = `${group}-${n}`, use = l.$description || USE[name];
      if (!use) throw new Error(`no use text for ${name}`);
      const source = (l.$extensions?.source || []).map((s) => s.replace(/^derived(:?)/, '**derived$1**')).join('; ');
      out.push(`| \`--jw-${name}\` | ${code(l.$value)}${px(l.$value)} | ${esc(use)} | ${esc(source)} |`);
    }
  }
  return out.join('\n');
}

function density() {
  const cols = [['compact', flat(J.density.compact)], ['standard', null], ['large', flat(J.density.large)], ['touch', flat(J.touch)], ['line', flat(J.profile['line-miniapp'])]];
  const names = Object.keys(base).filter((n) => cols.some(([, set]) => set && n in set));
  const out = ['| Token | `compact` | `standard` (base) | `large` | touch (`pointer: coarse`) | `data-jw-platform="line"` |', '| --- | --- | --- | --- | --- | --- |'];
  const cell = (v) => (v === undefined ? '—' : `${code(v)}${px(v)}`);
  for (const n of names) out.push(`| \`--jw-${n}\` | ${cols.map(([c, set]) => cell(set ? set[n] : base[n])).join(' | ')} |`);
  return out.join('\n');
}

// ── contrast ──
const rgb = (v) => { let m; if ((m = /^#([0-9a-f]{6})$/i.exec(v))) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16)).concat(1); if ((m = /^rgba?\(([^)]+)\)$/.exec(v))) { const p = m[1].split(/[,\s/]+/).filter(Boolean).map(parseFloat); return [p[0], p[1], p[2], p[3] ?? 1]; } throw new Error('color ' + v); };
const over = (t, b) => [0, 1, 2].map((i) => t[i] * t[3] + b[i] * (1 - t[3])).concat(1);
const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
const ratio = (fg, bg, under = '#ffffff') => { let B = rgb(bg); if (B[3] < 1) B = over(B, rgb(under)); let F = rgb(fg); if (F[3] < 1) F = over(F, B); const [h, l] = [lum(F), lum(B)].sort((a, b) => b - a); return ((h + 0.05) / (l + 0.05)).toFixed(1); };
const resolve = (profile) => ({ ...base, ...(profile && profile !== 'enterprise' && profile !== 'crm' ? flat(J.profile[profile]) : {}) });

// [token, role, used by, [[fg, bg, label]…]]
const ROLES = [
  ['canvas', 'Page background', '`body`, `jw-miniapp`', []],
  ['surface', 'Cards, tables, forms, dialogs, toasts', '`jw-card`, `jw-input`, `jw-dialog`, `jw-toast`', []],
  ['surface-muted', 'Wells, read-only and disabled fields, default tag', '`jw-segmented`, `jw-tag`, `jw-skeleton`', []],
  ['text', 'Body text, values, headings', 'everywhere', [['text', 'surface', 'surface'], ['text', 'canvas', 'canvas']]],
  ['text-secondary', 'Form labels, secondary values, sidebar items', '`jw-label`, `jw-status`, `jw-tag`', [['text-secondary', 'surface', 'surface'], ['text-secondary', 'surface-muted', 'surface-muted']]],
  ['text-muted', 'Captions, helper text, timestamps, column meta', '`jw-help`, `jw-muted`, `jw-table__secondary`', [['text-muted', 'surface', 'surface'], ['text-muted', 'canvas', 'canvas']]],
  ['text-subtle', 'Placeholders only', '`::placeholder`', [['text-subtle', 'surface', 'surface'], ['text-subtle', 'canvas', 'canvas: do not use']]],
  ['text-disabled', 'Disabled labels, unavailable slots', '`jw-btn`, `jw-slot`', [['text-disabled', 'surface', 'surface, exempt']]],
  ['text-inverse', 'Text on ink, accent and danger fills', '`jw-btn--danger-solid`, `jw-required`', [['text-inverse', 'danger', 'danger']]],
  ['border', 'Card, table and divider lines', '`jw-card`, `jw-dialog__header`, `jw-bottom-nav`', [['border', 'surface', 'surface, decorative']]],
  ['border-subtle', 'Row separators inside a bordered container', '`jw-table`, `jw-dl`', []],
  ['border-strong', 'Secondary button, chip and toast outline', '`jw-btn`, `jw-chip`, `jw-toast`', [['border-strong', 'surface', 'surface, decorative: the label carries the button']]],
  ['border-control', 'Input, select, checkbox, radio, slot outline', '`jw-input`, `jw-check`, `jw-slot`, `jw-switch`', [['border-control', 'surface', 'surface'], ['border-control', 'canvas', 'canvas'], ['border-control', 'surface-muted', 'surface-muted']]],
  ['brand', 'Identity: logo lockup, login brand', '`jw-login__brand`', [['brand', 'surface', 'surface']]],
  ['action', 'Primary button fill, selected slot and day', '`jw-btn--primary`, `jw-slot`, `jw-day`', [['on-action', 'action', '!for its white label']]],
  ['action-hover', 'Primary button hover', '`jw-btn--primary`', [['on-action', 'action-hover', '!for its white label']]],
  ['on-action', 'Label on the action fill', '`jw-btn--primary`', []],
  ['accent', 'Links, selected and active states, in-progress', '`a`, `jw-tab`, `jw-chip`, `jw-status--progress`, `jw-event`', [['accent', 'surface', 'surface'], ['accent', 'canvas', 'canvas'], ['accent', 'accent-soft', 'accent-soft']]],
  ['accent-hover', 'Link and ghost-button hover', '`a:hover`, `jw-btn--ghost`', [['accent-hover', 'surface', 'surface']]],
  ['accent-soft', 'Selected row, active nav, info alert wash', '`jw-alert`, `jw-option`, `jw-avatar`', []],
  ['on-accent', 'Text on accent fills', '`jw-event--active`, `jw-check`', [['on-accent', 'accent', 'accent']]],
  ['focus', 'Focus ring, 2px with 2px offset', '`:focus-visible`', [['focus', 'surface', 'surface'], ['focus', 'canvas', 'canvas']]],
  ['danger', 'Errors, overdue, conflicts, destructive actions', '`jw-error`, `jw-btn--danger`, `is-overdue`, `is-conflict`', [['danger', 'surface', 'surface'], ['danger', 'canvas', 'canvas'], ['danger', 'danger-soft', 'danger-soft']]],
  ['danger-soft', 'Invalid field and danger alert background', '`aria-invalid`, `jw-alert--danger`', []],
  ['warning', 'Warning icons', '`jw-alert--warning`, `jw-toast--warning`', [['warning', 'surface', 'surface'], ['warning', 'warning-soft', 'warning-soft']]],
  ['warning-strong', 'Warning text on the soft background', '`jw-alert--warning`, `jw-tag--warning`', [['warning-strong', 'warning-soft', 'warning-soft']]],
  ['warning-soft', 'Warning alert and tag background', '`jw-alert--warning`', []],
  ['warning-border', 'Warning alert border, status diamond', '`jw-alert--warning`, `jw-status--warning`', [['warning-border', 'surface', 'surface, non-text']]],
  ['success', 'Completed: stripe, check mark, icon', '`jw-status--done`, `jw-event--done`, `jw-toast`', [['success', 'surface', 'surface'], ['success', 'success-soft', 'success-soft: use `success-strong`']]],
  ['success-strong', 'Success text on the soft background', '`jw-tag--success`', [['success-strong', 'success-soft', 'success-soft']]],
  ['success-soft', 'Success alert and tag background', '`jw-alert--success`', []],
  ['neutral', 'Inactive, delivered, cancelled: dot and stripe', '`jw-status`, `jw-event--cancelled`', [['neutral', 'surface', 'surface: shape only, never text']]],
  ['neutral-soft', 'Cancelled block background', '`jw-event--cancelled`', [['text-muted', 'neutral-soft', '!for `text-muted` on it']]],
  ['scrim', 'Modal backdrop', '`jw-scrim`', []],
  ['saturday', 'Saturday in calendars and day strips; the same blue in every profile', '`jw-cal__head`, `jw-day`', [['saturday', 'surface', 'surface']]],
  ['holiday', 'Sunday and public holidays in calendars and day strips', '`jw-cal__head`, `jw-day`', [['holiday', 'surface', 'surface']]],
];
function roles() {
  const t = resolve('enterprise'), cssLines = fs.readFileSync(path.join(ROOT, 'assets/components.css'), 'utf8').split('\n');
  for (const [n, , used] of ROLES) for (const m of used.matchAll(/`((?:jw|is|aria)-[\w-]+)`/g)) {
    const re = new RegExp(`var\\(--jw-color-${n}\\)`);
    if (!cssLines.some((l) => l.includes(m[1]) && re.test(l))) console.error(`roles: ${m[1]} does not use --jw-color-${n} in components.css`);
  }
  const out = ['| Token | Value | Role | Used by | Contrast |', '| --- | --- | --- | --- | --- |'];
  for (const [n, role, used, pairs] of ROLES) {
    if (!(('color-' + n) in base)) throw new Error('unknown ' + n);
    const c = pairs.map(([fg, bg, label]) => `${ratio(t['color-' + fg], t['color-' + bg])}:1 ${label.startsWith('!') ? label.slice(1) : 'on ' + label}`).join('; ') || '—';
    out.push(`| \`--jw-color-${n}\` | ${code(base['color-' + n])} | ${role} | ${used} | ${c} |`);
  }
  return out.join('\n');
}

const PROFILES = ['enterprise', 'logistics', 'hr', 'automotive', 'beauty'];
function palettes() {
  const T = Object.fromEntries(PROFILES.map((p) => [p, resolve(p)]));
  const v = (p, n) => code(T[p]['color-' + n]);
  const r = (p, fg, bg, under) => ratio(T[p]['color-' + fg], T[p]['color-' + bg], under ? T[p]['color-' + under] : '#ffffff');
  const rows = [
    ['`canvas`', (p) => v(p, 'canvas')], ['`surface-muted`', (p) => v(p, 'surface-muted')],
    ['`text` (on surface)', (p) => `${v(p, 'text')} ${r(p, 'text', 'surface')}:1`], ['`text-muted` (on canvas)', (p) => `${v(p, 'text-muted')} ${r(p, 'text-muted', 'canvas')}:1`],
    ['`border` / `border-control`', (p) => `${v(p, 'border')} / ${v(p, 'border-control')}`], ['`brand`', (p) => v(p, 'brand')],
    ['`action` (white label)', (p) => `${v(p, 'action')} ${r(p, 'on-action', 'action')}:1`], ['`accent` (on surface)', (p) => `${v(p, 'accent')} ${r(p, 'accent', 'surface')}:1`],
    ['`accent-soft`', (p) => v(p, 'accent-soft')], ['`success` / `success-strong`', (p) => `${v(p, 'success')} / ${v(p, 'success-strong')}`],
    ['`warning` / `warning-strong`', (p) => `${v(p, 'warning')} / ${v(p, 'warning-strong')}`], ['`danger`', (p) => v(p, 'danger')],
    ['`header-bg` / `header-fg`', (p) => `${v(p, 'header-bg')} / ${v(p, 'header-fg')}`],
    ['`sidebar-bg` / `sidebar-fg`', (p) => `${v(p, 'sidebar-bg')} / ${v(p, 'sidebar-fg')} ${r(p, 'sidebar-fg', 'sidebar-bg')}:1`],
    ['`sidebar-active-bg` / `-fg`', (p) => `${v(p, 'sidebar-active-bg')} / ${v(p, 'sidebar-active-fg')} ${r(p, 'sidebar-active-fg', 'sidebar-active-bg', 'sidebar-bg')}:1`],
    ['`table-header-bg` / `-fg`', (p) => `${v(p, 'table-header-bg')} / ${v(p, 'table-header-fg')}`],
    ['`chart-1` … `chart-5`', (p) => [1, 2, 3, 4, 5].map((i) => v(p, 'chart-' + i)).join(' ')],
  ];
  const out = [`| Token (\`--jw-color-…\`) | ${PROFILES.map((p) => (p === 'enterprise' ? '`enterprise`, `crm`' : code(p))).join(' | ')} |`, `| --- | ${PROFILES.map(() => '---').join(' | ')} |`];
  for (const [label, fn] of rows) out.push(`| ${label} | ${PROFILES.map(fn).join(' | ')} |`);
  return out.join('\n');
}

// Per-profile override lists for design-profiles.md: the indented bullets after `<!-- gen:overrides-<profile> -->`.
const GROUPS = [
  ['Surfaces and text', /^color-(canvas|surface|text)/], ['Borders', /^color-border/], ['Brand, action, accent', /^color-(brand|action|on-action|accent|on-accent|focus)/],
  ['Status', /^color-(danger|warning|success|neutral|scrim)/], ['Chrome', /^color-(header|sidebar)/], ['Table', /^color-(table|row)/], ['Charts', /^color-chart/],
  ['LINE', /^color-(line|on-line)/], ['Radius', /^radius-/], ['Shadow', /^shadow-/], ['Size', /^size-/], ['Type', /^font-size-/],
];
function overridesOf(p) {
  const f = flat(J.profile[p]), names = Object.keys(f), out = [];
  for (const [label, re] of GROUPS) {
    const hit = names.filter((n) => re.test(n));
    if (hit.length) out.push(`  - ${label} (${hit.length}): ${hit.map((n) => `\`${n.startsWith('color-') ? n.slice(6) : '--jw-' + n}\` ${code(f[n])}${px(f[n])}`).join(' · ')}`);
  }
  const rest = names.filter((n) => !GROUPS.some(([, re]) => re.test(n)));
  if (rest.length) throw new Error(`ungrouped ${p}: ${rest}`);
  return out.join('\n');
}
const overrides = () => Object.keys(J.profile).map((p) => `#### ${p}\n${overridesOf(p) || 'none'}`).join('\n');

const REGIONS = { tokens, density, roles, palettes, overrides };
const FILES = { 'references/design-tokens.md': ['tokens', 'density'], 'references/colors.md': ['roles', 'palettes'], 'references/design-profiles.md': [] };
for (const f of Object.keys(FILES)) if (!fs.existsSync(path.join(ROOT, f))) delete FILES[f];
if (ARGS[0] === '--print') { console.log(REGIONS[ARGS[1]]()); process.exit(0); }
let stale = 0;
for (const [file, names] of Object.entries(FILES)) {
  const p = path.join(ROOT, file);
  let text = fs.readFileSync(p, 'utf8');
  for (const n of names) {
    // A region starts on the line after the marker and runs to the next "## " heading (or the end of the file).
    const marker = `<!-- gen:${n} -->\n`, at = text.indexOf(marker);
    if (at < 0) throw new Error(`${file}: region ${n} not found`);
    const from = at + marker.length, next = text.indexOf('\n## ', from - 1), to = next < 0 ? text.length : next + 1;
    text = text.slice(0, from) + REGIONS[n]() + '\n' + text.slice(to);
  }
  if (file.endsWith('design-profiles.md')) for (const prof of Object.keys(J.profile)) {
    // A block region: the marker line, then every following line that is an indented bullet.
    const m = new RegExp(`(^[ \\t]*<!-- gen:overrides-${prof} -->\\n)((?:  - .*\\n)*)`, 'm').exec(text);
    if (!m) { if (Object.keys(flat(J.profile[prof])).length) throw new Error(`${file}: block overrides-${prof} not found`); continue; }
    text = text.slice(0, m.index) + m[1] + overridesOf(prof) + '\n' + text.slice(m.index + m[0].length);
  }
  if (text !== fs.readFileSync(p, 'utf8')) { stale++; if (ARGS[0] !== '--check') fs.writeFileSync(p, text); }
  console.log(`${file}: ${ARGS[0] === '--check' ? (text !== fs.readFileSync(p, 'utf8') ? 'STALE' : 'ok') : 'written'} (${text.split('\n').length - 1} lines)`);
}
process.exit(ARGS[0] === '--check' && stale ? 1 : 0);
