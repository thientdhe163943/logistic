#!/usr/bin/env node
// Generates assets/tokens.css and assets/theme.ts from assets/tokens.json (the single source of truth).
//   node scripts/build-tokens.mjs           write both files
//   node scripts/build-tokens.mjs --check   exit 1 if the generated files are out of date
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ASSETS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'assets');
const src = JSON.parse(fs.readFileSync(path.join(ASSETS, 'tokens.json'), 'utf8'));

// { group: { name: { $value } } }  →  [['group-name', value, description]]
const flatten = (set) => Object.entries(set).filter(([k]) => !k.startsWith('$')).flatMap(([group, leaves]) => Object.entries(leaves).filter(([k]) => !k.startsWith('$')).map(([name, leaf]) => {
  if (typeof leaf.$value !== 'string') throw new Error(`${group}.${name} has no string $value`);
  return [`${group}-${name}`, leaf.$value, leaf.$description];
}));
const base = flatten(src.base), baseNames = new Set(base.map(([n]) => n));
const layers = (obj) => Object.entries(obj).map(([name, set]) => [name, flatten(set), set.$description, set.$selector]);
const densities = layers(src.density), profiles = layers(src.profile), touch = flatten(src.touch);
for (const [name, list] of [...densities, ...profiles, ['touch', touch]]) for (const [n] of list) {
  if (!baseNames.has(n)) throw new Error(`${name} overrides unknown token ${n}`);
}

// standard has no overrides of its own: its block restates the base value of every density-dependent token, so a nested region can reset to it
const densityNames = new Set(densities.flatMap(([, list]) => list.map(([n]) => n)));
const standardReset = base.filter(([n]) => densityNames.has(n));
const block = (selector, list, indent = '') => list.length ? `${indent}${selector} {\n${list.map(([n, v]) => `${indent}  --jw-${n}: ${v};`).join('\n')}\n${indent}}\n` : '';
const css = `/* japan-web-design tokens — GENERATED from tokens.json by scripts/build-tokens.mjs. Do not edit by hand.
 *
 * Use:  <html lang="ja" data-jw-profile="enterprise" data-jw-density="standard">
 * Profiles: ${profiles.map(([n]) => n).join(', ')} (line-miniapp is the data-jw-platform="line" layer).
 * Densities: ${densities.map(([n]) => n).join(', ')}. Touch devices get 44px targets and 16px inputs automatically.
 * Every value and where it came from is documented in references/design-tokens.md.
 */

${block(':root', base)}
${densities.filter(([n]) => n !== 'large').map(([n, list, d]) => `/* ${d} */\n` + block(`[data-jw-density="${n}"]`, list.length ? list : standardReset)).join('')}
/* ${src.touch.$description} */
@media (pointer: coarse) {
${block(':root, [data-jw-density="compact"], [data-jw-density="standard"]', touch, '  ')}}

${profiles.map(([n, list, d, sel]) => (list.length ? `/* ${d} */\n` + block(sel || `[data-jw-profile="${n}"]`, list) : `/* ${n}: ${d} */\n`)).join('\n')}
/* Last, so an explicit large setting also wins over the LINE layer. */
${densities.filter(([n]) => n === 'large').map(([n, list, d]) => `/* ${d} */\n` + block(`[data-jw-density="${n}"]`, list)).join('')}`;

const px = (v) => (/^-?[\d.]+px$/.test(v) ? parseFloat(v) : /^-?[\d.]+rem$/.test(v) ? parseFloat(v) * 16 : v);
const obj = (list) => JSON.stringify(Object.fromEntries(list.map(([n, v]) => [n, v])), null, 2);
const ts = `// japan-web-design theme — GENERATED from tokens.json by scripts/build-tokens.mjs. Do not edit by hand.
// No imports: copy this file into any TypeScript project (React, Vue, Svelte, Node).

/** Base tokens (profile "enterprise", density "standard"). Keys are the CSS variable names without the --jw- prefix. */
export const tokens = ${obj(base)} as const;

export const densities = {
${densities.map(([n, list]) => `  ${JSON.stringify(n)}: ${obj(list).replace(/\n/g, '\n  ')},`).join('\n')}
} as const;

export const profiles = {
${profiles.map(([n, list]) => `  ${JSON.stringify(n)}: ${obj(list).replace(/\n/g, '\n  ')},`).join('\n')}
} as const;

/** Overrides applied under @media (pointer: coarse). */
export const touch = ${obj(touch)} as const;

export type TokenName = keyof typeof tokens;
export type ProfileName = keyof typeof profiles;
export type DensityName = keyof typeof densities;
export type Theme = Record<TokenName, string> & Record<string, string>;

/** Resolved token values for one profile and density. */
export function resolveTheme(profile: ProfileName = 'enterprise', density: DensityName = 'standard'): Theme {
  return { ...tokens, ...densities[density], ...profiles[profile] } as Theme;
}

/** The same values as CSS custom properties, e.g. for a style attribute or a CSS-in-JS global. */
export function cssVariables(profile: ProfileName = 'enterprise', density: DensityName = 'standard'): Record<string, string> {
  return Object.fromEntries(Object.entries(resolveTheme(profile, density)).map(([k, v]) => ['--jw-' + k, v]));
}

const v = (name: TokenName) => 'var(--jw-' + name + ')';
const toPx = (value: string): number => (value.endsWith('rem') ? parseFloat(value) * 16 : parseFloat(value));

/**
 * Tailwind CSS 3: \`theme: { extend: tailwindTheme }\`. Values are var() references, so profiles and
 * densities switch at runtime through the data attributes. Tailwind 4: see references/design-tokens.md for the @theme block.
 * shadcn/ui projects: take colors from shadcnVariables() instead of \`colors\` here. This \`accent\` is the strong accent color,
 * while shadcn's \`accent\` is a hover tint, so extending with both would restyle every shadcn hover state.
 */
export const tailwindTheme = {
  colors: {
    canvas: v('color-canvas'), surface: { DEFAULT: v('color-surface'), muted: v('color-surface-muted') },
    ink: { DEFAULT: v('color-text'), secondary: v('color-text-secondary'), muted: v('color-text-muted'), subtle: v('color-text-subtle'), disabled: v('color-text-disabled'), inverse: v('color-text-inverse') },
    line: { DEFAULT: v('color-border'), subtle: v('color-border-subtle'), strong: v('color-border-strong'), control: v('color-border-control') },
    brand: v('color-brand'), action: { DEFAULT: v('color-action'), hover: v('color-action-hover'), fg: v('color-on-action') },
    accent: { DEFAULT: v('color-accent'), hover: v('color-accent-hover'), soft: v('color-accent-soft'), fg: v('color-on-accent') },
    danger: { DEFAULT: v('color-danger'), soft: v('color-danger-soft') },
    warning: { DEFAULT: v('color-warning'), strong: v('color-warning-strong'), soft: v('color-warning-soft'), line: v('color-warning-border') },
    success: { DEFAULT: v('color-success'), strong: v('color-success-strong'), soft: v('color-success-soft') },
    neutral: { DEFAULT: v('color-neutral'), soft: v('color-neutral-soft') },
    sidebar: { DEFAULT: v('color-sidebar-bg'), fg: v('color-sidebar-fg'), 'fg-muted': v('color-sidebar-fg-muted'), hover: v('color-sidebar-hover'), active: v('color-sidebar-active-bg'), 'active-fg': v('color-sidebar-active-fg'), line: v('color-sidebar-border') },
    header: { DEFAULT: v('color-header-bg'), fg: v('color-header-fg'), line: v('color-header-border') },
    thead: { DEFAULT: v('color-table-header-bg'), fg: v('color-table-header-fg') }, row: { hover: v('color-row-hover'), selected: v('color-row-selected') },
    chart: { 1: v('color-chart-1'), 2: v('color-chart-2'), 3: v('color-chart-3'), 4: v('color-chart-4'), 5: v('color-chart-5') },
    saturday: v('color-saturday'), holiday: v('color-holiday'), focus: v('color-focus'), scrim: v('color-scrim'), 'line-green': v('color-line'),
  },
  fontFamily: { sans: v('font-sans'), mono: v('font-mono') },
  fontSize: {
    caption: [v('font-size-caption'), { lineHeight: v('line-height-snug') }], small: [v('font-size-small'), { lineHeight: v('line-height-snug') }],
    label: [v('font-size-label'), { lineHeight: v('line-height-snug') }], body: [v('font-size-body'), { lineHeight: v('line-height-body') }],
    'body-lg': [v('font-size-body-lg'), { lineHeight: v('line-height-body') }], heading: [v('font-size-heading'), { lineHeight: v('line-height-snug') }],
    title: [v('font-size-title'), { lineHeight: v('line-height-tight') }], display: [v('font-size-display'), { lineHeight: v('line-height-tight') }],
    figure: [v('font-size-figure'), { lineHeight: v('line-height-tight') }], cell: [v('font-size-cell'), { lineHeight: v('line-height-snug') }],
  },
  borderRadius: { none: '0', sm: v('radius-sm'), DEFAULT: v('radius-md'), md: v('radius-md'), lg: v('radius-lg'), xl: v('radius-xl'), '2xl': v('radius-2xl'), full: v('radius-full') },
  boxShadow: { none: 'none', sm: v('shadow-sm'), DEFAULT: v('shadow-md'), md: v('shadow-md'), lg: v('shadow-lg'), focus: v('shadow-focus') },
  height: { 'control-sm': v('size-control-sm'), control: v('size-control'), 'control-lg': v('size-control-lg'), row: v('size-row'), header: v('size-header'), 'bottom-nav': v('size-bottom-nav') },
  minHeight: { tap: v('size-tap-min'), row: v('size-row'), control: v('size-control'), 'bottom-nav': v('size-bottom-nav') },
  minWidth: { tap: v('size-tap-min') },
  width: { control: v('size-control'), tap: v('size-tap-min'), sidebar: v('size-sidebar'), 'sidebar-collapsed': v('size-sidebar-collapsed'), drawer: v('size-drawer') },
  maxWidth: { content: v('size-content-max'), form: v('size-form-max'), 'dialog-sm': v('size-dialog-sm'), dialog: v('size-dialog'), 'dialog-lg': v('size-dialog-lg'), miniapp: v('size-miniapp-max') },
  screens: { sm: tokens['breakpoint-sm'], md: tokens['breakpoint-md'], lg: tokens['breakpoint-lg'], xl: tokens['breakpoint-xl'], '2xl': tokens['breakpoint-2xl'] },
  transitionDuration: { fast: v('duration-fast'), DEFAULT: v('duration-fast'), base: v('duration-base'), slow: v('duration-slow') },
  transitionTimingFunction: { DEFAULT: v('ease-standard'), standard: v('ease-standard'), out: v('ease-out') },
  zIndex: { sticky: v('z-sticky'), 'bottom-nav': v('z-bottom-nav'), header: v('z-header'), sidebar: v('z-sidebar'), dropdown: v('z-dropdown'), drawer: v('z-drawer'), modal: v('z-modal'), toast: v('z-toast'), tooltip: v('z-tooltip') },
} as const;

/**
 * shadcn/ui variable set for one profile (shadcn checks boxes and switches with --primary, i.e. the action color; change those two
 * components to bg-ring / the accent if the product needs them to match components.css): write these on :root (values are plain colors, so declare
 * \`--color-background: var(--background)\` etc. in Tailwind 4, or use them directly without hsl() in Tailwind 3).
 */
export function shadcnVariables(profile: ProfileName = 'enterprise'): Record<string, string> {
  const t = resolveTheme(profile);
  return {
    '--background': t['color-canvas'], '--foreground': t['color-text'], '--card': t['color-surface'], '--card-foreground': t['color-text'],
    '--popover': t['color-surface'], '--popover-foreground': t['color-text'], '--primary': t['color-action'], '--primary-foreground': t['color-on-action'],
    '--secondary': t['color-surface-muted'], '--secondary-foreground': t['color-text'], '--muted': t['color-surface-muted'], '--muted-foreground': t['color-text-muted'],
    '--accent': t['color-accent-soft'], '--accent-foreground': t['color-accent'], '--destructive': t['color-danger'], '--border': t['color-border'],
    '--input': t['color-border-control'], '--ring': t['color-focus'], '--radius': t['radius-md'],
    '--sidebar': t['color-sidebar-bg'], '--sidebar-foreground': t['color-sidebar-fg'], '--sidebar-primary': t['color-action'], '--sidebar-primary-foreground': t['color-on-action'],
    '--sidebar-accent': t['color-sidebar-active-bg'], '--sidebar-accent-foreground': t['color-sidebar-active-fg'], '--sidebar-border': t['color-sidebar-border'], '--sidebar-ring': t['color-focus'],
    '--chart-1': t['color-chart-1'], '--chart-2': t['color-chart-2'], '--chart-3': t['color-chart-3'], '--chart-4': t['color-chart-4'], '--chart-5': t['color-chart-5'],
  };
}

/**
 * Ant Design 5 ThemeConfig: \`<ConfigProvider theme={antdTheme('automotive', 'large')}>\`.
 * antd computes derived colors in JS, so it receives resolved values rather than var() references.
 * colorPrimary is the action color (ink in enterprise and logistics); checkbox, radio and switch are set to the accent, as in components.css.
 * Success and warning stay distinct here; CarCare collapsed both into the accent, which made antd alerts unusable for status.
 */
export function antdTheme(profile: ProfileName = 'enterprise', density: DensityName = 'standard') {
  const t = resolveTheme(profile, density);
  const fontSize = toPx(t['font-size-label']);
  return {
    token: {
      colorPrimary: t['color-action'], colorInfo: t['color-accent'], colorLink: t['color-accent'], colorLinkHover: t['color-accent-hover'],
      colorSuccess: t['color-success'], colorWarning: t['color-warning'], colorError: t['color-danger'],
      colorText: t['color-text'], colorTextSecondary: t['color-text-muted'], colorTextPlaceholder: t['color-text-subtle'], colorTextDisabled: t['color-text-disabled'],
      colorBgLayout: t['color-canvas'], colorBgContainer: t['color-surface'], colorBgElevated: t['color-surface'], colorBgMask: t['color-scrim'],
      colorBorder: t['color-border-control'], colorBorderSecondary: t['color-border'], colorSplit: t['color-border-subtle'],
      fontFamily: t['font-sans'], fontSize, fontSizeSM: toPx(t['font-size-small']), fontSizeLG: toPx(t['font-size-body-lg']),
      lineHeight: Number(t['line-height-body']),
      controlHeight: toPx(t['size-control']), controlHeightSM: toPx(t['size-control-sm']), controlHeightLG: toPx(t['size-control-lg']),
      borderRadius: toPx(t['radius-md']), borderRadiusSM: toPx(t['radius-sm']), borderRadiusLG: toPx(t['radius-lg']),
      boxShadow: t['shadow-md'], boxShadowSecondary: t['shadow-md'],
      motionDurationFast: '0.15s', motionDurationMid: '0.22s', motionDurationSlow: '0.3s', motionEaseInOut: t['ease-standard'], motionEaseOut: t['ease-out'],
    },
    components: {
      Button: { primaryShadow: 'none', defaultShadow: 'none', dangerShadow: 'none', fontWeight: 500 },
      Card: { headerBg: t['color-surface'], borderRadiusLG: toPx(t['radius-md']), bodyPadding: toPx(t['space-6']) },
      Table: { headerBg: t['color-table-header-bg'], headerColor: t['color-table-header-fg'], rowHoverBg: t['color-row-hover'], rowSelectedBg: t['color-row-selected'], cellPaddingBlock: toPx(t['size-cell-y']), cellPaddingInline: toPx(t['size-cell-x']), cellFontSize: toPx(t['font-size-cell']), borderColor: t['color-border-subtle'] },
      Checkbox: { colorPrimary: t['color-accent'], colorPrimaryHover: t['color-accent-hover'] }, Radio: { colorPrimary: t['color-accent'], colorPrimaryHover: t['color-accent-hover'] }, Switch: { colorPrimary: t['color-accent'], colorPrimaryHover: t['color-accent-hover'] },
      Select: { optionSelectedBg: t['color-accent-soft'], optionSelectedColor: t['color-accent'] },
      Tabs: { itemSelectedColor: t['color-accent'], inkBarColor: t['color-accent'], itemHoverColor: t['color-accent-hover'] },
      Tag: { defaultBg: t['color-surface-muted'], defaultColor: t['color-text-secondary'], borderRadiusSM: toPx(t['radius-sm']) },
      Modal: { borderRadiusLG: toPx(t['radius-lg']) },
      Layout: { headerBg: t['color-header-bg'], siderBg: t['color-sidebar-bg'], bodyBg: t['color-canvas'], headerHeight: toPx(t['size-header']) },
    },
  };
}
`;

const out = [['tokens.css', css], ['theme.ts', ts]];
if (process.argv.includes('--check')) {
  const stale = out.filter(([f, body]) => !fs.existsSync(path.join(ASSETS, f)) || fs.readFileSync(path.join(ASSETS, f), 'utf8') !== body).map(([f]) => f);
  if (stale.length) { console.error(`out of date: ${stale.join(', ')} — run node scripts/build-tokens.mjs`); process.exit(1); }
  console.log(`tokens.css and theme.ts match tokens.json (${base.length} base tokens, ${profiles.length} profiles, ${densities.length} densities)`);
} else {
  for (const [f, body] of out) fs.writeFileSync(path.join(ASSETS, f), body);
  console.log(`wrote assets/tokens.css and assets/theme.ts (${base.length} base tokens, ${profiles.length} profiles, ${densities.length} densities)`);
}
