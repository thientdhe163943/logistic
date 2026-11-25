#!/usr/bin/env node
// japan-web-design audit: zero-dependency static checks, plus rendered checks when Playwright is installed.
//
//   node audit-design.mjs <dir|file>...            static scan of source files
//   node audit-design.mjs --url <url> [--url ...]  rendered scan at 1440 / 820 / 390 / 360px
//   node audit-design.mjs --self-test              run the built-in fixtures
//
// Options: --tokens <tokens.css>  --json  --strict  --max <n>  --screenshots <dir>
//          --browser <chrome path>  --storage-state <file>  --wait <ms>
//          --playwright <dir>   a folder whose node_modules has Playwright (default: the current directory)
//          --include-tests      also scan test, fixture and script folders inside the target
//
// Exit code: 0 clean, 1 errors found (or warnings with --strict), 2 usage error.
// Rule IDs and thresholds are documented in references/quality-checklist.md.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));

// ───────────────────────── thresholds (calibrated on the four source repos) ─────────────────────────
const T = {
  distinctHardcodedColors: 12, // above this a codebase has stopped using its palette
  nearDuplicateDistance: 12, // redmean RGB distance; #0c5ba8 vs #0b5cab is ~6
  hueFamilies: 4, // saturated hue families with 3+ uses before it reads as random accents
  offGridShare: 0.2, // share of spacing values off the 4px grid (2px and 6px half-steps are allowed)
  distinctRadii: 5,
  overRoundedPx: 16, // the top of the radius scale (phone sheets); anything above it reads as a consumer template
  importantCount: 30, // !important at this scale means an override layer is patching the real styles
  pillCount: 12,
  fixedWidthPx: 360, // narrowest supported phone
  distinctFontSizes: 9,
  minFontPx: 12, // below this Japanese glyphs lose stroke detail; under 11 is an error
  hardMinFontPx: 11,
  giantHeadingPx: 40,
  distinctFontStacks: 3,
  gradients: 2, // a select caret and a calendar grid line are drawn with gradients; more than that is decoration
  backdropBlur: 2,
  distinctShadows: 5,
  keyframes: 6,
  slowTransitionMs: 400,
  tapTargetPx: 44,
  desktopTargetPx: 24,
};

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit', 'coverage', 'vendor', '.turbo', '.cache', 'storybook-static', '__snapshots__', 'playwright-report', 'test-results']);
const STYLE_EXT = new Set(['.css', '.scss', '.sass', '.less', '.pcss']);
const MARKUP_EXT = new Set(['.tsx', '.jsx', '.html', '.htm', '.vue', '.svelte', '.astro']);
const SCRIPT_EXT = new Set(['.ts', '.js', '.mjs', '.cjs']);
const TOKEN_FILE = /(^|[\\/._-])(tokens?|theme|themes|variables|palette|design-system|colors?)([\\/._-]|$)/i;
const TEST_FILE = /(\.(test|spec|stories|d)\.[a-z]+$)|(^|[\\/])(__tests__|__mocks__|e2e|tests?|fixtures?|scripts?|migrations?)[\\/]/i;
const JA_FONT = /noto sans (jp|cjk)|noto serif jp|hiragino|yu ?gothic|yugothic|meiryo|biz ud|m plus|zen kaku|ibm plex sans jp|source han|ms p?gothic|osaka|sans-serif|system-ui/i;
const JA_FONT_NAMED = /noto sans (jp|cjk)|noto serif jp|hiragino|yu ?gothic|yugothic|meiryo|biz ud|m plus|zen kaku|ibm plex sans jp|source han|ms p?gothic|osaka/i;
const FRAMEWORK_VARS = /^--(tw|ant|radix|swiper|next|un|chakra|mui|bs|el|v|vp|font|sat|sal|sar|sab)-/;
const TAILWIND4_VARS = /^--(color|spacing|text|radius|shadow|ease|animate|container|breakpoint|leading|tracking|default|inset-shadow|drop-shadow|blur|aspect)(-|$)/;
const SERVER_CODE = /(^|[\\/])(api|server|emails?|workers?)[\\/]|route\.[tj]s$/;
const FIXED_COUNT_GRID = /week|calendar|cal-|month|nav|tab|otp|pin|stepper|meter|segment|keypad|rating|swatch|legend/i;
const HUE_ALIAS = { amber: 'orange', emerald: 'green', sky: 'cyan', purple: 'violet', fuchsia: 'magenta', pink: 'magenta' };

// ───────────────────────── color helpers ─────────────────────────
const clamp = (x, a = 0, b = 255) => Math.min(b, Math.max(a, x));
function parseColor(raw) {
  let s = raw.trim().toLowerCase();
  if (NAMED_COLORS[s]) s = NAMED_COLORS[s];
  let m;
  if ((m = /^#([0-9a-f]{3,8})$/.exec(s))) {
    let h = m[1];
    if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join('');
    if (h.length !== 6 && h.length !== 8) return null;
    return { r: parseInt(h.slice(0, 2), 16), g: parseInt(h.slice(2, 4), 16), b: parseInt(h.slice(4, 6), 16), a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1 };
  }
  const nums = (body) => body.replace(/[,/]/g, ' ').trim().split(/\s+/);
  const alpha = (v) => (v === undefined ? 1 : v.endsWith('%') ? parseFloat(v) / 100 : parseFloat(v));
  if ((m = /^rgba?\(([^)]+)\)$/.exec(s))) {
    const p = nums(m[1]);
    if (p.length < 3 || p.some((v) => /var|calc/.test(v))) return null;
    const ch = (v) => (v.endsWith('%') ? (parseFloat(v) * 255) / 100 : parseFloat(v));
    return { r: clamp(ch(p[0])), g: clamp(ch(p[1])), b: clamp(ch(p[2])), a: alpha(p[3]) };
  }
  if ((m = /^hsla?\(([^)]+)\)$/.exec(s))) {
    const p = nums(m[1]);
    if (p.length < 3 || p.some((v) => /var|calc/.test(v))) return null;
    const h = (((parseFloat(p[0]) % 360) + 360) % 360) / 360, sat = parseFloat(p[1]) / 100, l = parseFloat(p[2]) / 100;
    const q = l < 0.5 ? l * (1 + sat) : l + sat - l * sat, pp = 2 * l - q;
    const hue = (t) => { t = (t + 1) % 1; return t < 1 / 6 ? pp + (q - pp) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? pp + (q - pp) * (2 / 3 - t) * 6 : pp; };
    return { r: hue(h + 1 / 3) * 255, g: hue(h) * 255, b: hue(h - 1 / 3) * 255, a: alpha(p[3]) };
  }
  if ((m = /^oklch\(([^)]+)\)$/.exec(s))) {
    const p = nums(m[1]);
    if (p.length < 3 || p.some((v) => /var|calc/.test(v))) return null;
    const L = p[0].endsWith('%') ? parseFloat(p[0]) / 100 : parseFloat(p[0]), C = parseFloat(p[1]), h = (parseFloat(p[2]) * Math.PI) / 180;
    const a = C * Math.cos(h), b = C * Math.sin(h);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, mm = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, ss = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const lin = [4.0767416621 * l - 3.3077115913 * mm + 0.2309699292 * ss, -1.2684380046 * l + 2.6097574011 * mm - 0.3413193965 * ss, -0.0041960863 * l - 0.7034186147 * mm + 1.707614701 * ss];
    const [r, g, bb] = lin.map((x) => { x = clamp(x, 0, 1); return 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055); });
    return { r, g, b: bb, a: alpha(p[3]) };
  }
  return null;
}
const hex = (c) => '#' + [c.r, c.g, c.b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
const colorKey = (c) => hex(c) + (c.a < 1 ? `/${Math.round(c.a * 100)}` : '');
function redmean(a, b) {
  const rm = (a.r + b.r) / 2, dr = a.r - b.r, dg = a.g - b.g, db = a.b - b.b;
  return Math.sqrt((2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db);
}
function hueFamily(c) {
  const r = c.r / 255, g = c.g / 255, b = c.b / 255, max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2, d = max - min;
  if (d < 0.08) return null;
  const sat = d / (1 - Math.abs(2 * l - 1) || 1);
  if (sat < 0.3 || l < 0.18 || l > 0.82) return null; // tints, near-blacks and greys do not read as accents
  const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return ['red', 'orange', 'yellow', 'lime', 'green', 'teal', 'cyan', 'blue', 'indigo', 'violet', 'magenta', 'rose'][Math.floor((h * 60 + 15) / 30) % 12];
}
const NAMED_COLORS = { white: '#ffffff', black: '#000000', red: '#ff0000', blue: '#0000ff', green: '#008000', gray: '#808080', grey: '#808080', silver: '#c0c0c0', orange: '#ffa500', yellow: '#ffff00', purple: '#800080', pink: '#ffc0cb', navy: '#000080', teal: '#008080', gold: '#ffd700', brown: '#a52a2a', cyan: '#00ffff', aqua: '#00ffff', magenta: '#ff00ff', fuchsia: '#ff00ff', lime: '#00ff00', maroon: '#800000', olive: '#808000', crimson: '#dc143c', coral: '#ff7f50', salmon: '#fa8072', tomato: '#ff6347', indigo: '#4b0082', violet: '#ee82ee', beige: '#f5f5dc', ivory: '#fffff0', lightgray: '#d3d3d3', lightgrey: '#d3d3d3', darkgray: '#a9a9a9', darkgrey: '#a9a9a9', whitesmoke: '#f5f5f5', royalblue: '#4169e1', skyblue: '#87ceeb', steelblue: '#4682b4', slategray: '#708090', lightblue: '#add8e6', darkblue: '#00008b', darkgreen: '#006400', darkred: '#8b0000', hotpink: '#ff69b4' };
const NAMED_RE = new RegExp(`(?<![\\w-])(${Object.keys(NAMED_COLORS).join('|')})(?![\\w-(])`, 'gi');
const COLOR_PROP = /^(color|background(-color)?|border(-(top|right|bottom|left|inline|block)(-(start|end))?)?(-color)?|outline(-color)?|fill|stroke|box-shadow|text-decoration(-color)?|caret-color|accent-color|column-rule(-color)?)$/;
const COLOR_RE = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![0-9a-zA-Z_-])|\b(?:rgba?|hsla?|oklch)\([^()]*\)/g;

function toPx(v) {
  const m = /^(-?\d*\.?\d+)(px|rem|em)?$/.exec(String(v).trim());
  if (!m) return null;
  if (!m[2]) return parseFloat(m[1]) === 0 ? 0 : null;
  return m[2] === 'px' ? parseFloat(m[1]) : m[2] === 'rem' ? parseFloat(m[1]) * 16 : null; // em depends on context
}

// ───────────────────────── tiny CSS reader (rules + declarations with line numbers) ─────────────────────────
function lineIndex(text) {
  const starts = [0];
  for (let i = 0; i < text.length; i++) if (text.charCodeAt(i) === 10) starts.push(i + 1);
  return (pos) => { let lo = 0, hi = starts.length - 1; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= pos) lo = mid; else hi = mid - 1; } return lo + 1; };
}
function parseCss(src, lineOffset = 0) {
  const text = src.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' ')).replace(/^[ \t]*\/\/.*$/gm, (m) => ' '.repeat(m.length));
  const lineAt = lineIndex(text), rules = [], stack = [];
  let start = 0;
  const pushDecls = (blk, chunk, offset) => { if (chunk.trim()) blk.chunks.push({ chunk, offset }); };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"' || c === "'") { const q = c; i++; while (i < text.length && text[i] !== q) { if (text[i] === '\\') i++; i++; } continue; }
    if (c === '(' && /url$/i.test(text.slice(Math.max(0, i - 3), i))) { // data: URIs contain ; { and )
      if (text[i + 1] === '"' || text[i + 1] === "'") continue; // quoted: the string branch above skips it whole
      while (i < text.length && text[i] !== ')') i++;
      continue;
    }
    if (c === '{') {
      if (text[i - 1] === '#' || text[i - 1] === '$') { let d = 1; i++; while (i < text.length && d) { if (text[i] === '{') d++; else if (text[i] === '}') d--; i++; } i--; continue; } // #{...} / ${...}
      const seg = text.slice(start, i), cut = seg.lastIndexOf(';');
      if (cut >= 0 && stack.length) pushDecls(stack[stack.length - 1], seg.slice(0, cut + 1), start);
      stack.push({ prelude: seg.slice(cut + 1).trim().replace(/\s+/g, ' '), line: lineAt(start + cut + 1), chunks: [] });
      start = i + 1;
    } else if (c === '}') {
      const blk = stack.pop();
      if (blk) {
        pushDecls(blk, text.slice(start, i), start);
        const decls = [];
        for (const { chunk, offset } of blk.chunks) {
          let p = 0;
          for (const part of chunk.split(';')) {
            const colon = part.indexOf(':');
            if (colon > 0) {
              const prop = part.slice(0, colon).trim().toLowerCase(), value = part.slice(colon + 1).trim();
              if (/^(--)?[a-z_-][\w-]*$/.test(prop) && value) decls.push({ prop, value, line: lineAt(offset + p + part.search(/\S/)) + lineOffset });
            }
            p += part.length + 1;
          }
        }
        const chain = [...stack.map((s) => s.prelude), blk.prelude];
        if (decls.length) rules.push({ selector: chain.filter((s) => !s.startsWith('@')).join(' ') || blk.prelude, at: chain.filter((s) => s.startsWith('@')), decls, line: blk.line + lineOffset });
      }
      start = i + 1;
    } else if (c === ';' && stack.length === 0) start = i + 1;
  }
  return rules;
}

// ───────────────────────── static scan ─────────────────────────
function walk(target, out = []) {
  const st = fs.statSync(target);
  if (st.isFile()) { out.push(target); return out; }
  for (const e of fs.readdirSync(target, { withFileTypes: true })) {
    if (e.name.startsWith('.') && e.name !== '.storybook') continue;
    const p = path.join(target, e.name);
    if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name)) walk(p, out); } else if (e.isFile()) out.push(p);
  }
  return out;
}

function loadTokens(file) {
  const byColor = new Map(), names = new Set();
  if (!file || !fs.existsSync(file)) return { byColor, names };
  for (const rule of parseCss(fs.readFileSync(file, 'utf8'))) for (const d of rule.decls) {
    if (!d.prop.startsWith('--')) continue;
    names.add(d.prop);
    const c = parseColor(d.value);
    if (c && !byColor.has(colorKey(c))) byColor.set(colorKey(c), d.prop);
  }
  return { byColor, names };
}

function staticAudit(targets, opts = {}) {
  const tokens = loadTokens(opts.tokens);
  const findings = [];
  const add = (rule, severity, file, line, message, hint) => findings.push({ rule, severity, file, line, message, hint });
  const S = { // aggregates
    files: 0, colors: new Map(), colorUses: 0, spacing: new Map(), offGrid: 0, spacingTotal: 0, radii: new Map(), pills: 0, radiusTotal: 0,
    fontSizes: new Map(), fontWeights: new Map(), fontStacks: new Map(), shadows: new Map(), gradients: [], blurs: [], keyframes: new Set(),
    definedVars: new Set(tokens.names), usedVars: new Map(), blocks: new Map(), classDefs: new Map(), components: new Map(), twPalettes: new Map(),
    important: 0, declTotal: 0, importantAt: null, tailwind4: false, nextFonts: [], nextFontAt: null,
  };
  const rel = (f) => path.relative(process.cwd(), f) || f;
  const bump = (map, key, where) => { const e = map.get(key) || { n: 0, where }; e.n++; map.set(key, e); };

  const noteColor = (raw, file, line, ctx) => {
    const c = parseColor(raw);
    if (!c || c.a === 0) return;
    S.colorUses++;
    const key = colorKey(c), e = S.colors.get(key) || { n: 0, c, where: `${rel(file)}:${line}`, ctx };
    e.n++; S.colors.set(key, e);
    const token = tokens.byColor.get(key);
    add('color/hardcoded', 'warn', file, line, `hard-coded color ${raw.trim()} in ${ctx}`, token ? `use var(${token})` : 'move it to a token, or map it to the nearest existing one');
  };
  const noteFontSize = (px, raw, file, line) => {
    bump(S.fontSizes, `${+px.toFixed(2)}px`, `${rel(file)}:${line}`);
    if (px < T.hardMinFontPx) add('a11y/small-text', 'error', file, line, `font-size ${raw} (${+px.toFixed(1)}px) is unreadable for Japanese text`, `minimum is ${T.minFontPx}px; use the caption token`);
    else if (px < T.minFontPx) add('a11y/small-text', 'warn', file, line, `font-size ${raw} (${+px.toFixed(1)}px) is below the ${T.minFontPx}px floor for Japanese text`, 'kanji lose stroke detail under 12px');
    if (px >= T.giantHeadingPx) add('type/giant-heading', 'warn', file, line, `font-size ${raw} is landing-page scale`, 'page titles in business apps stay at 20–24px; hierarchy comes from weight and position');
  };
  const noteFontStack = (v, file, line) => {
    if (/^var\(|^inherit$|monospace/.test(v)) return;
    const stack = v.replace(/["']/g, '').replace(/\s*,\s*/g, ', ');
    bump(S.fontStacks, stack, `${rel(file)}:${line}`);
    if (!JA_FONT.test(stack) && !/serif|cursive|fantasy/.test(stack)) add('type/no-japanese-font', 'warn', file, line, `font stack has no Japanese family or generic fallback: ${stack}`, 'end every stack with Noto Sans JP → Hiragino Sans → Yu Gothic UI → Meiryo → sans-serif');
  };
  const noteSpacing = (px, raw, file, line, prop) => {
    if (px === null || px < 0) return;
    S.spacingTotal++; bump(S.spacing, `${px}px`, `${rel(file)}:${line}`);
    if (px > 2 && px !== 6 && px % 4 !== 0) { S.offGrid++; add('spacing/off-grid', 'info', file, line, `${prop}: ${raw} is off the 4px grid`, 'use the spacing scale (2·4·6·8·12·16·20·24·32)'); }
  };
  const noteRadius = (value, file, line) => {
    for (const part of value.split(/[\s/]+/)) {
      if (/^(50|100)%$/.test(part)) { S.pills++; S.radiusTotal++; continue; }
      const px = toPx(part);
      if (px === null) continue;
      S.radiusTotal++;
      if (px >= 999) { S.pills++; continue; }
      if (px === 0) continue;
      bump(S.radii, `${px}px`, `${rel(file)}:${line}`);
      if (px > T.overRoundedPx) add('radius/over-rounded', 'warn', file, line, `border-radius ${part} on a surface or control`, 'controls 4–6px, cards 6px, dialogs 10px, mobile sheets 12–16px');
    }
  };
  const noteShadow = (value, file, line) => {
    if (/^(none|inherit|initial|unset)$/.test(value) || /^var\(/.test(value)) return;
    if (/^inset\s+-?\d+px\s+0\s+(0\s+)?/.test(value) || /^inset\s+0\s+-?\d+px\s+(0\s+)?/.test(value) || /^0 0 0 \d+px/.test(value)) return; // rings and edge stripes are borders, not elevation
    bump(S.shadows, value.replace(/\s+/g, ' '), `${rel(file)}:${line}`);
    for (const layer of value.split(/,(?![^(]*\))/)) {
      const lens = [...layer.matchAll(/(-?\d*\.?\d+)px/g)].map((m) => parseFloat(m[1]));
      const col = (layer.match(COLOR_RE) || [])[0], c = col && parseColor(col);
      const blur = lens[2] ?? 0, y = Math.abs(lens[1] ?? 0), a = c ? c.a : 1;
      if ((blur >= 40 && a >= 0.2) || (y >= 20 && a >= 0.2) || (c && c.r + c.g + c.b < 12 && a >= 0.25 && blur >= 8)) add('decor/heavy-shadow', 'warn', file, line, `heavy shadow: ${layer.trim()}`, 'elevation is a low-opacity navy tint; cards use a 1px border instead');
    }
  };

  const scanDecl = (d, rule, file, isTokenFile) => {
    const { prop, line } = d, value = d.value.replace(/\s*!important\s*$/i, ''), v = value.toLowerCase();
    S.declTotal++;
    if (value !== d.value) { S.important++; S.importantAt ??= { file, line }; }
    if (prop.startsWith('--')) S.definedVars.add(prop);
    for (const m of value.matchAll(/var\(\s*(--[\w-]+)\s*([,)])/g)) if (m[2] === ')' && !S.usedVars.has(m[1])) S.usedVars.set(m[1], { file, line });
    const inMedia = rule.at.some((a) => /^@(media|container)/.test(a));
    if (!prop.startsWith('--') && !isTokenFile) for (const m of value.matchAll(COLOR_RE)) noteColor(m[0], file, line, prop);
    if (COLOR_PROP.test(prop) && !isTokenFile) for (const m of value.matchAll(NAMED_RE)) noteColor(m[0], file, line, prop);
    if (/gradient\(/.test(v) && !prop.startsWith('--')) S.gradients.push({ file, line, value });
    if (prop === 'backdrop-filter' || prop === '-webkit-backdrop-filter') { if (prop === 'backdrop-filter' && v !== 'none') S.blurs.push({ file, line }); }
    if (prop === 'font-size') {
      const clampMax = /clamp\([^,]+,[^,]+,\s*([^)]+)\)/.exec(v);
      const px = toPx(clampMax ? clampMax[1] : v);
      if (px !== null) noteFontSize(px, value, file, line);
      const relSize = /^(\d*\.?\d+)(em|%)$/.exec(v);
      if (relSize && (relSize[2] === '%' ? +relSize[1] / 100 : +relSize[1]) < 0.75) add('a11y/small-text', 'info', file, line, `font-size ${value} is relative and falls under 12px inside a 16px parent`, 'use a size token');
    } else if (prop === 'font') {
      // shorthand: [style weight] size[/line-height] family
      const m = /(\d*\.?\d+)(px|rem)(?:\s*\/\s*[\d.]+(?:px|rem|em|%)?)?\s*(.*)$/.exec(v);
      if (m) { noteFontSize(m[2] === 'px' ? parseFloat(m[1]) : parseFloat(m[1]) * 16, m[1] + m[2], file, line); if (m[3]) noteFontStack(m[3], file, line); }
    } else if (prop === 'font-weight') bump(S.fontWeights, v, `${rel(file)}:${line}`);
    else if (prop === 'font-family') noteFontStack(v, file, line);
    else if (prop.startsWith('--') && /font|sans|serif|mincho|gothic|family/.test(prop) && /,/.test(v) && /["']|\b(sans-serif|serif|system-ui)\b/.test(v) && !/^(calc|max|min|clamp)\(/.test(v)) noteFontStack(v, file, line); // a stack kept in a custom property
    else if (/^(padding|margin|gap|row-gap|column-gap|inset)(-(top|right|bottom|left|inline|block)(-(start|end))?)?$/.test(prop)) {
      for (const part of v.split(/\s+/)) noteSpacing(toPx(part), part, file, line, prop);
    } else if (/^border(-(top|bottom)-(left|right))?-radius$/.test(prop)) noteRadius(v, file, line);
    else if (prop === 'box-shadow') noteShadow(v, file, line);
    else if (prop === 'width' || prop === 'min-width') {
      const px = toPx(v);
      // a guard is a max-width that can shrink (relative, or narrower than a phone), or a min-width query at least as wide
      const guarded = rule.decls.some((x) => x.prop === 'max-width' && (/%|vw|min\(|calc\(|clamp\(|var\(/.test(x.value) || (toPx(x.value) ?? Infinity) < T.fixedWidthPx)) || rule.at.some((a) => { const m = /min-width:\s*(\d+)px/.exec(a); return m && +m[1] >= (px ?? 0); });
      if (px !== null && px >= T.fixedWidthPx && !guarded && !/(^|[\s.#>_-])(table|thead|tbody|col|colgroup|th|td)(?=$|[\s.#:>_\[,-])|calendar|board|timeline|gantt|scroll/i.test(rule.selector)) rule._fixedWidth = { prop, value, line };
      if (/^(calc\(\s*)?100vw\s*\)?$/.test(v)) add('overflow/100vw', 'warn', file, line, `${prop}: ${value}`, '100vw includes the scrollbar and causes sideways scroll; use 100%');
    } else if (prop === 'white-space' && v === 'nowrap') {
      const handled = rule.decls.some((x) => x.prop === 'text-overflow' || (x.prop.startsWith('overflow') && /hidden|auto|scroll|clip/.test(x.value)));
      if (!handled) add('overflow/nowrap', 'info', file, line, `white-space: nowrap without overflow handling (${rule.selector.slice(0, 60)})`, 'Japanese labels are often longer than the English they replaced; add ellipsis or allow wrapping');
    } else if (prop === 'outline' && /^(none|0)\b/.test(v)) rule._outlineNone = line;
    else if (prop === 'line-height') {
      const n = parseFloat(v);
      if (/^\d*\.?\d+$/.test(v) && n < 1.5 && rule.selector.split(',').some((sel) => /(^|[\s>+~])(html|body|p|\.prose)$/.test(sel.trim()))) add('type/tight-leading', 'warn', file, line, `line-height ${v} on ${rule.selector.slice(0, 40)}`, 'Japanese body text needs 1.6–1.7');
    } else if (prop === 'letter-spacing') {
      const em = /^(-?\d*\.?\d+)em$/.exec(v);
      if (em && (+em[1] >= 0.12 || +em[1] <= -0.02)) add('type/letter-spacing', 'info', file, line, `letter-spacing ${v}`, 'wide or negative tracking distorts Japanese text; keep 0–0.04em and reserve wide tracking for short Latin labels');
    } else if (prop === 'text-transform' && v === 'uppercase') add('type/uppercase', 'info', file, line, 'text-transform: uppercase', 'has no effect on Japanese and shouts in mixed labels');
    else if (prop === 'font-style' && v === 'italic') add('type/italic', 'info', file, line, 'font-style: italic', 'Japanese fonts have no italics; browsers fake a slant. Use weight or color');
    else if (prop === 'word-break' && v === 'break-all') add('l10n/break-all', 'info', file, line, 'word-break: break-all', 'splits numbers and Latin words mid-token; use overflow-wrap: anywhere with line-break: strict');
    else if (prop === 'grid-template-columns' && !inMedia) {
      const rep = /repeat\(\s*(\d+)\s*,/.exec(v), fixed = (v.match(/\b\d+px\b/g) || []).length;
      if (((rep && +rep[1] >= 3) || fixed >= 3) && !/auto-fit|auto-fill/.test(v) && !FIXED_COUNT_GRID.test(rule.selector)) rule._fixedGrid = { line, value };
    } else if (/^(transition|animation)(-duration)?$/.test(prop)) {
      for (const m of v.matchAll(/(\d*\.?\d+)(ms|s)\b/g)) {
        const ms = m[2] === 's' ? parseFloat(m[1]) * 1000 : parseFloat(m[1]);
        if (prop.startsWith('transition') && ms > T.slowTransitionMs) add('decor/slow-transition', 'info', file, line, `transition ${m[0]}`, 'UI transitions stay within 150–220ms');
      }
      if (prop === 'animation' && /infinite/.test(v) && !/spin|rotate|pulse|skeleton|shimmer|loading|progress/.test(v)) add('decor/infinite-animation', 'warn', file, line, `infinite animation: ${value}`, 'looping motion is only for loading indicators');
    }
  };

  const scanCss = (src, file, lineOffset, isTokenFile) => {
    const rules = parseCss(src, lineOffset);
    const hasFocusVisible = /:focus-visible|:focus\b/.test(src);
    const hasQueries = /@media|@container/.test(src);
    let layoutDecls = 0, total = 0;
    for (const m of src.matchAll(/@keyframes\s+([\w-]+)/g)) S.keyframes.add(m[1]);
    if (/@import\s+["']tailwindcss|@theme\b/.test(src)) S.tailwind4 = true;
    for (const rule of rules) {
      for (const d of rule.decls) { total++; if (/^(display|grid-template-columns|flex-direction|width|min-width|position)$/.test(d.prop)) layoutDecls++; scanDecl(d, rule, file, isTokenFile); }
      if (rule._outlineNone && !hasFocusVisible) add('a11y/outline-none', 'warn', file, rule._outlineNone, `outline removed with no :focus-visible style in this file (${rule.selector.slice(0, 50)})`, 'keyboard users need a visible ring: 2px accent, 2px offset');
      if (rule._fixedWidth) { // a narrower override inside a max-width query is the phone layout
        const sel = rule.selector, w = rule._fixedWidth, overridden = rules.some((r) => r !== rule && r.selector === sel && r.at.some((a) => /max-width/.test(a)) && r.decls.some((d) => /^(width|max-width|min-width|display)$/.test(d.prop)));
        if (!overridden) add(w.prop === 'width' ? 'overflow/fixed-width' : 'overflow/min-width', w.prop === 'width' ? 'warn' : 'info', file, w.line, `${w.prop}: ${w.value} with no max-width guard (${sel.slice(0, 60)})`, w.prop === 'width' ? 'use max-width: 100% or min(100%, …) so 360–390px phones do not scroll sideways' : 'fine inside a scroll container; otherwise it forces sideways scroll on phones');
      }
      if (rule._fixedGrid) {
        const sel = rule.selector, overridden = rules.some((r) => r !== rule && r.at.some((a) => /^@(media|container)/.test(a)) && r.selector === sel && r.decls.some((d) => d.prop === 'grid-template-columns'));
        if (!overridden) add('responsive/fixed-grid', 'warn', file, rule._fixedGrid.line, `${sel.slice(0, 50)} { grid-template-columns: ${rule._fixedGrid.value} } never changes at smaller widths`, 'use repeat(auto-fit, minmax(…, 1fr)) or add tablet and phone overrides');
      }
      if (rule.decls.length >= 5 && !rule.at.some((a) => a.startsWith('@keyframes') || a.startsWith('@font-face'))) {
        const sig = rule.decls.map((d) => `${d.prop}:${d.value}`).sort().join(';'), e = S.blocks.get(sig) || [];
        e.push(`${rel(file)}:${rule.line} ${rule.selector.slice(0, 40)}`); S.blocks.set(sig, e);
      }
      for (const m of rule.selector.matchAll(/(?:^|,)\s*\.([a-zA-Z][\w-]*)\s*(?=,|$)/g)) {
        if (rule.at.length) continue;
        const e = S.classDefs.get(m[1]) || new Set(); e.add(rel(file)); S.classDefs.set(m[1], e);
      }
    }
    if (total >= 80 && layoutDecls >= 12 && !hasQueries && !isTokenFile) add('responsive/no-breakpoints', 'warn', file, 1, `${total} declarations with layout rules and no @media or @container query`, 'write the phone layout with the desktop one (breakpoints 768 / 1024 / 1280 / 1440)');
  };

  const TW_SPACE = /(?<![\w-])-?(?:p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-\[(-?\d*\.?\d+(?:px|rem))\]/g;
  const TW_SPACE_STD = /(?<![\w\[-])-?(?:p|px|py|pt|pr|pb|pl|ps|pe|m|mx|my|mt|mr|mb|ml|ms|me|gap|gap-x|gap-y|space-x|space-y)-(\d+(?:\.5)?)(?![\w.\]%/])/g;
  const TW_PALETTE = /(?<![\w-])(?:bg|text|border|ring|from|via|to|fill|stroke|divide|outline|decoration|shadow|accent)-(red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-(?:\d{2,3})\b/g;
  const scanMarkup = (src, file, ext) => {
    const isToken = TOKEN_FILE.test(path.basename(file)) || (SCRIPT_EXT.has(ext) && SERVER_CODE.test(file));
    const nf = /import\s*\{([^}]+)\}\s*from\s*['"]next\/font\/google['"]/.exec(src);
    if (nf) { S.nextFonts.push(...nf[1].split(',').map((x) => x.trim().split(/\s+as\s+/)[0]).filter(Boolean)); S.nextFontAt ??= { file, line: src.slice(0, nf.index).split('\n').length }; }
    if (ext !== '.ts' && ext !== '.js' && ext !== '.mjs' && ext !== '.cjs') {
      for (const m of src.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) scanCss(m[1], file, src.slice(0, m.index).split('\n').length - 1, false);
    }
    for (const m of src.matchAll(/['"`](--[\w-]+)['"`]\s*[:,]/g)) S.definedVars.add(m[1]);
    if (MARKUP_EXT.has(ext)) for (const m of src.matchAll(/\bstyle\s*=\s*"([^"]*)"/g)) { // style="…" is CSS too; colors are already caught by the line scan below
      const line = src.slice(0, m.index).split('\n').length, rule = { selector: 'style attribute', at: [], decls: [] };
      for (const part of m[1].split(';')) { const c = part.indexOf(':'); if (c > 0) rule.decls.push({ prop: part.slice(0, c).trim().toLowerCase(), value: part.slice(c + 1).trim(), line }); }
      for (const d of rule.decls) { scanDecl(d, rule, file, true); if (COLOR_PROP.test(d.prop)) for (const n of d.value.matchAll(NAMED_RE)) noteColor(n[0], file, line, 'style attribute'); }
      if (rule._fixedWidth) add('overflow/fixed-width', 'warn', file, line, `style attribute sets ${rule._fixedWidth.prop}: ${rule._fixedWidth.value}`, 'move it to a class with a max-width guard');
    }
    const lines = src.split('\n');
    const isHtml = ext === '.html' || ext === '.htm';
    let inStyleBlock = false;
    lines.forEach((text, idx) => {
      const line = idx + 1;
      if (/<style\b/i.test(text)) inStyleBlock = true;
      if (inStyleBlock) { if (/<\/style>/i.test(text)) inStyleBlock = false; return; } // already scanned as CSS
      if (text.length > 4000) return; // minified or data blobs
      for (const m of text.matchAll(/var\(\s*(--[\w-]+)\s*([,)])/g)) if (m[2] === ')' && !S.usedVars.has(m[1])) S.usedVars.set(m[1], { file, line });
      if (!isToken) {
        for (const m of text.matchAll(/-\[(#[0-9a-fA-F]{3,8}|(?:rgba?|hsla?|oklch)\([^\]]*\))\]/g)) noteColor(m[1].replace(/_/g, ' '), file, line, 'utility class');
        for (const m of text.matchAll(/(?:['"`:]\s*)(#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4}))(?=['"`;\s])/g)) noteColor(m[1], file, line, 'inline style / script');
        for (const m of text.matchAll(/['"`]\s*((?:rgba?|hsla?|oklch)\([^()'"`]*\))/g)) noteColor(m[1], file, line, 'inline style / script');
        for (const m of text.matchAll(TW_PALETTE)) bump(S.twPalettes, m[1], `${rel(file)}:${line}`);
      }
      for (const m of text.matchAll(TW_SPACE)) noteSpacing(toPx(m[1]), m[1], file, line, 'utility');
      if (/class(Name)?=|cn\(|clsx\(|cva\(/.test(text)) for (const m of text.matchAll(TW_SPACE_STD)) noteSpacing(+m[1] * 4, m[0], file, line, 'utility');
      for (const m of text.matchAll(/(?<![\w-])text-\[(\d*\.?\d+)(px|rem)\]/g)) noteFontSize(m[2] === 'px' ? +m[1] : +m[1] * 16, m[0], file, line);
      for (const m of text.matchAll(/\bfontSize:\s*['"]?(\d*\.?\d+)(px)?['"]?\s*[,}]/g)) noteFontSize(+m[1], `fontSize: ${m[1]}`, file, line);
      for (const m of text.matchAll(/(?<![\w-])rounded(?:-[a-z]{1,2})?-\[(\d*\.?\d+(?:px|rem))\]/g)) noteRadius(m[1], file, line);
      for (const m of text.matchAll(/(?<![\w-:])rounded(?:-[a-z]{1,2})?-(3xl|4xl)\b/g)) add('radius/over-rounded', 'info', file, line, `${m[0]} is 24px+ in stock Tailwind (check the theme's --radius scale)`, 'controls 4–6px, cards 6px, dialogs 10px, mobile sheets 12–16px');
      for (const _ of text.matchAll(/(?<![\w-])rounded-full\b/g)) { S.pills++; S.radiusTotal++; }
      for (const m of text.matchAll(/(?<![\w-])bg-(?:gradient|linear|radial|conic)-?(?:to-)?[a-z]*\b/g)) S.gradients.push({ file, line, value: m[0] });
      for (const _ of text.matchAll(/(?<![\w-])backdrop-blur(?:-\w+)?\b/g)) S.blurs.push({ file, line });
      for (const m of text.matchAll(/(?<![\w-])shadow-\[([^\]]+)\]/g)) noteShadow(m[1].replace(/_/g, ' ').toLowerCase(), file, line);
      for (const m of text.matchAll(/(?<![\w-:])shadow-(xl|2xl)\b/g)) add('decor/heavy-shadow', 'warn', file, line, `${m[0]}`, 'elevation is a low-opacity navy tint; cards use a 1px border instead');
      for (const m of text.matchAll(/(?<![\w-:])text-([5-9]xl)\b/g)) add('type/giant-heading', 'warn', file, line, `${m[0]} is landing-page scale`, 'page titles in business apps stay at 20–24px');
      for (const m of text.matchAll(/(?<![\w-])w-\[(\d+)px\]/g)) if (+m[1] >= T.fixedWidthPx && !/max-w-|sm:|md:|lg:|xl:/.test(text)) add('overflow/fixed-width', 'warn', file, line, `${m[0]} with no max-w guard`, 'add max-w-full or a responsive variant');
      if (/(?<![\w-])w-screen\b/.test(text)) add('overflow/100vw', 'warn', file, line, 'w-screen', '100vw includes the scrollbar; use w-full');
      if (/(?<![\w-])whitespace-nowrap\b/.test(text) && !/truncate|overflow-|text-ellipsis|shrink-0|line-clamp/.test(text)) add('overflow/nowrap', 'info', file, line, 'whitespace-nowrap without overflow handling', 'add truncate, or let the Japanese label wrap');
      const cols = /(?<![\w-:])grid-cols-([3-9]|1[0-2])\b/.exec(text);
      if (cols && !/(?:sm|md|lg|xl|2xl|@\w+):grid-cols-|max-(?:sm|md|lg):grid-cols-/.test(text) && !FIXED_COUNT_GRID.test(text) && !FIXED_COUNT_GRID.test(file)) add('responsive/fixed-grid', 'warn', file, line, `${cols[0]} with no responsive variant on this element`, 'start from grid-cols-1 or 2 and widen at md / lg');
      if (/(?<![\w-:])outline-none\b/.test(text) && !/focus-visible:|focus:(?:ring|outline|border)|focus-within:/.test(text)) add('a11y/outline-none', 'warn', file, line, 'outline-none without a focus-visible replacement', 'add focus-visible:outline-2 focus-visible:outline-offset-2');
      if (/(?<![\w-])uppercase\b/.test(text) && /class(Name)?=/.test(text)) add('type/uppercase', 'info', file, line, 'uppercase utility', 'has no effect on Japanese and shouts in mixed labels');
      if (/(?<![\w-])italic\b/.test(text) && /class(Name)?=/.test(text) && !/not-italic/.test(text)) add('type/italic', 'info', file, line, 'italic utility', 'Japanese fonts have no italics; use weight or color');
      if (/(?<![\w-])break-all\b/.test(text) && /class(Name)?=/.test(text)) add('l10n/break-all', 'info', file, line, 'break-all utility', 'use [overflow-wrap:anywhere] with line-break: strict');
      if (/\.toLocale(Date|Time)?String\(\s*\)/.test(text) || /new Intl\.(DateTimeFormat|NumberFormat)\(\s*\)/.test(text)) add('l10n/implicit-locale', 'warn', file, line, 'locale-dependent formatting with no explicit locale', "pass 'ja-JP' (and timeZone: 'Asia/Tokyo'); the server and the browser can disagree");
      if (/['"`](?:MM\/DD\/YYYY|M\/D\/YYYY|MM-DD-YYYY|MMM D,? YYYY|MMMM D,? YYYY|h{1,2}:mm ?[aA])['"`]/.test(text)) add('l10n/us-date-format', 'warn', file, line, 'US-style date or 12-hour time format string', 'Japanese UI: YYYY/MM/DD or YYYY年M月D日(ddd), 24-hour HH:mm');
      if (/[0-9０-９日時分件][ \t]*[\uFF5E\u2013][ \t]*[0-9０-９]/.test(text)) add('l10n/range-mark', 'info', file, line, 'a range written with the full-width tilde (U+FF5E) or an en dash', 'Japanese UI ranges use the wave dash 〜 (U+301C): 10:00〜12:00, 1〜20件');
      if (/[ｦ-ﾟ]{2,}/.test(text)) add('l10n/halfwidth-kana', 'info', file, line, 'half-width katakana in a UI string', 'use full-width katakana (カタカナ)');
      if (/[０-９Ａ-Ｚａ-ｚ]{2,}/.test(text)) add('l10n/fullwidth-alnum', 'info', file, line, 'full-width digits or Latin letters in a UI string', 'use half-width digits and Latin letters');
      if (/tab[iI]ndex=\{?["']?[1-9]/.test(text)) add('a11y/tabindex-positive', 'warn', file, line, 'positive tabindex', 'breaks the natural focus order; use 0 or -1');
      if (/user-scalable\s*=\s*(no|0)|maximum-scale\s*=\s*1(\.0)?\b|userScalable:\s*false|maximumScale:\s*1\b/.test(text)) add('a11y/zoom-disabled', 'error', file, line, 'viewport meta disables pinch zoom', 'remove user-scalable=no / maximum-scale=1; keep inputs at 16px to stop iOS auto-zoom instead');
    });
    if (MARKUP_EXT.has(ext)) {
      const lineOf = (i) => src.slice(0, i).split('\n').length;
      for (const m of src.matchAll(/<(img|Image)\b([^>]*?)\/?>/g)) if (!/\balt\s*=/.test(m[2]) && !/\{\.\.\./.test(m[2])) add('a11y/img-alt', 'error', file, lineOf(m.index), `<${m[1]}> without alt`, 'describe the image, or alt="" if decorative');
      for (const m of src.matchAll(/<(button|Button|IconButton|a)\b((?:[^>"'{}]|"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\})*)>([\s\S]{0,400}?)<\/\1>/g)) {
        const inner = m[3].replace(/<[^>]*>/g, '').trim();
        if (!inner && !/aria-label|aria-labelledby|title=|\{\.\.\./.test(m[2]) && !/alt=["'][^"']+["']|aria-label|<title>|\{/.test(m[3])) add('a11y/icon-button-name', 'warn', file, lineOf(m.index), `icon-only ${m[1] === 'a' ? 'link' : 'button'} with no accessible name`, 'add aria-label (and a tooltip): aria-label="編集"');
      }
      for (const m of src.matchAll(/<(div|span|li|td|tr)\b([^>]*\bon[Cc]lick\s*=[^>]*)>/g)) if (!/\brole\s*=|tab[iI]ndex/.test(m[2])) add('a11y/clickable-div', 'warn', file, lineOf(m.index), `<${m[1]} onClick> is not keyboard reachable`, 'use <button> or <a>; a whole-row link is an <a> stretched over the row');
      for (const m of src.matchAll(/<(input|textarea|select)\b((?:[^>"'{}]|"[^"]*"|'[^']*'|\{(?:[^{}]|\{[^{}]*\})*\})*)>/g)) {
        if (/type\s*=\s*["'](hidden|submit|button|reset|image)["']/.test(m[2]) || /\{\.\.\./.test(m[2])) continue;
        if (!/\bid\s*=|aria-label|aria-labelledby|\btitle\s*=/.test(m[2])) {
          const before = src.slice(Math.max(0, m.index - 300), m.index);
          if (!/<label\b[^>]*>(?:(?!<\/label>)[\s\S])*$/.test(before)) add('a11y/input-label', 'warn', file, lineOf(m.index), `<${m[1]}> has no id, aria-label or wrapping <label>`, 'a placeholder is not a label; put a visible label above the field');
        }
      }
      if (isHtml && /<head\b/i.test(src)) {
        if (!/<meta[^>]+name=["']viewport["']/i.test(src)) add('responsive/viewport-meta', 'error', file, 1, 'no viewport meta tag', '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">');
        const html = /<html\b[^>]*>/i.exec(src);
        if (html && !/\blang\s*=/.test(html[0])) add('a11y/html-lang', 'warn', file, 1, '<html> has no lang attribute', 'lang="ja" selects Japanese glyph variants and the right line-breaking rules');
        else if (html && !/\blang\s*=\s*["']?ja/i.test(html[0]) && /[\u3040-\u30ff\u4e00-\u9faf]/.test(src)) add('a11y/html-lang', 'warn', file, 1, `the page contains Japanese text but declares ${/\blang\s*=\s*["']?[\w-]+["']?/i.exec(html[0])[0]}`, 'lang="ja" selects Japanese glyph variants and the right line-breaking rules');
      }
      if (/<table\b|<Table\b/.test(src) && !/overflow-x|overflow-auto|overflow:\s*auto|scroll=\{|table-wrap|data-table/.test(src)) add('overflow/table-no-wrapper', 'info', file, 1, 'table without a horizontal scroll container in this file', 'wrap dense tables in overflow-x: auto, or switch to card rows under 768px');
    }
  };

  for (const target of targets) {
    for (const file of walk(target)) {
      const ext = path.extname(file).toLowerCase(), r = rel(file), within = file === target ? path.basename(file) : path.relative(target, file);
      if (!STYLE_EXT.has(ext) && !MARKUP_EXT.has(ext) && !SCRIPT_EXT.has(ext)) continue;
      if (/\.min\.|\.d\.ts$/.test(file) || (!opts.includeTests && TEST_FILE.test(within))) continue;
      let src; try { if (fs.statSync(file).size > 1.5e6) continue; src = fs.readFileSync(file, 'utf8'); } catch { continue; }
      S.files++;
      if (STYLE_EXT.has(ext)) scanCss(src, file, 0, TOKEN_FILE.test(path.basename(file)));
      else scanMarkup(src, file, ext);
      const base = path.basename(file, ext);
      if (/^\.(tsx|jsx|vue|svelte)$/.test(ext) && /^[A-Z][A-Za-z0-9]+$/.test(base)) { const e = S.components.get(base) || []; e.push(r); S.components.set(base, e); }
    }
  }

  // ── aggregate rules ──
  const top = (map, n = 8) => [...map.entries()].sort((a, b) => b[1].n - a[1].n).slice(0, n).map(([k, v]) => `${k}×${v.n}`).join(', ');
  const opaque = [...S.colors.values()].filter((e) => e.c.a === 1);
  if (S.colors.size > T.distinctHardcodedColors) add('color/sprawl', 'warn', null, null, `${S.colors.size} distinct hard-coded colors across ${S.colorUses} uses (limit ${T.distinctHardcodedColors})`, `most used: ${top(S.colors)}`);
  const pairs = [];
  for (let i = 0; i < opaque.length; i++) for (let j = i + 1; j < opaque.length; j++) {
    const d = redmean(opaque[i].c, opaque[j].c);
    const pure = (c) => c.r + c.g + c.b === 765 || c.r + c.g + c.b === 0;
    if (d > 0 && d <= (pure(opaque[i].c) || pure(opaque[j].c) ? 5 : T.nearDuplicateDistance)) pairs.push({ d, a: opaque[i], b: opaque[j] }); }
  pairs.sort((x, y) => y.a.n + y.b.n - (x.a.n + x.b.n));
  for (const p of pairs.slice(0, opts.max ?? 8)) add('color/near-duplicate', 'warn', null, null, `${hex(p.a.c)} (×${p.a.n}, ${p.a.where}) and ${hex(p.b.c)} (×${p.b.n}, ${p.b.where}) are the same color to the eye`, 'keep one and reference it through a token');
  if (pairs.length > (opts.max ?? 8)) add('color/near-duplicate', 'info', null, null, `${pairs.length - (opts.max ?? 8)} more near-duplicate pairs not listed`, null);
  const hues = new Map();
  for (const e of opaque) { const h = hueFamily(e.c); if (h) hues.set(h, (hues.get(h) || 0) + e.n); }
  for (const [k, v] of S.twPalettes) { const fam = HUE_ALIAS[k] || k; hues.set(fam, (hues.get(fam) || 0) + v.n); }
  const families = [...hues].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]);
  if (families.length > T.hueFamilies) add('color/random-accents', 'warn', null, null, `${families.length} saturated hue families in use (limit ${T.hueFamilies}): ${families.map(([k, v]) => `${k}×${v}`).join(', ')}`, 'one brand accent plus danger, warning and success; other statuses differ by shape and label');
  if (S.spacingTotal >= 20 && S.offGrid / S.spacingTotal > T.offGridShare) add('spacing/inconsistent', 'warn', null, null, `${S.offGrid} of ${S.spacingTotal} spacing values (${Math.round((100 * S.offGrid) / S.spacingTotal)}%) are off the 4px grid`, `most used: ${top(S.spacing, 12)}`);
  if (S.radii.size > T.distinctRadii) add('radius/sprawl', 'warn', null, null, `${S.radii.size} distinct border radii (limit ${T.distinctRadii})`, `in use: ${top(S.radii, 14)}; the scale is 4 / 6 / 10 / 12 / full`);
  if (S.pills > T.pillCount && S.pills / Math.max(1, S.radiusTotal) > 0.15) add('radius/pill-overuse', 'warn', null, null, `${S.pills} fully rounded shapes (${Math.round((100 * S.pills) / S.radiusTotal)}% of radius declarations)`, 'pills are for avatars, switches and filter chips; status labels use a 3–4px radius or plain text');
  if (S.fontSizes.size > T.distinctFontSizes) add('type/size-sprawl', 'warn', null, null, `${S.fontSizes.size} distinct font sizes (limit ${T.distinctFontSizes})`, `in use: ${top(S.fontSizes, 16)}; the scale is 12 / 13 / 14 / 15 / 16 / 18 / 20 / 24`);
  const oddWeights = [...S.fontWeights.keys()].filter((w) => /^\d+$/.test(w) && !['400', '500', '600', '700'].includes(w));
  if (oddWeights.length) add('type/weight-sprawl', 'info', null, null, `non-standard font weights: ${oddWeights.join(', ')}`, 'Yu Gothic and Meiryo ship only regular and bold, so 650/750/800 collapse on Windows; use 400 / 500 / 700');
  if (S.fontStacks.size > T.distinctFontStacks) add('type/font-family-sprawl', 'warn', null, null, `${S.fontStacks.size} distinct font-family stacks (limit ${T.distinctFontStacks})`, top(S.fontStacks, 5));
  if (S.fontStacks.size && ![...S.fontStacks.keys()].some((s) => JA_FONT_NAMED.test(s)) && !opts.tokens) add('type/no-japanese-font', 'warn', null, null, 'no font stack in the project names a Japanese family', 'Japanese text will fall back to whatever the OS picks, with mismatched weights');
  if (S.gradients.length > T.gradients) add('decor/gradients', 'warn', S.gradients[0].file, S.gradients[0].line, `${S.gradients.length} gradients (limit ${T.gradients})`, 'flat fills; a gradient needs a functional reason such as a photo scrim');
  if (S.blurs.length > T.backdropBlur) add('decor/glass', 'warn', S.blurs[0].file, S.blurs[0].line, `${S.blurs.length} backdrop blurs (limit ${T.backdropBlur})`, 'opaque surfaces with a 1px border; blur at most on one sticky bar');
  if (S.shadows.size > T.distinctShadows) add('decor/shadow-sprawl', 'warn', null, null, `${S.shadows.size} distinct box-shadows (limit ${T.distinctShadows})`, 'three elevations: popover, dropdown, modal');
  if (S.keyframes.size > T.keyframes) add('decor/animation-count', 'info', null, null, `${S.keyframes.size} @keyframes animations: ${[...S.keyframes].slice(0, 10).join(', ')}`, 'motion is for state changes and loading only');
  if (S.important > T.importantCount && (S.important > 150 || S.important / Math.max(1, S.declTotal) > 0.03)) add('css/important-overuse', 'warn', S.importantAt.file, S.importantAt.line, `${S.important} !important declarations (${Math.round((100 * S.important) / S.declTotal)}% of all declarations)`, 'an override layer is patching the base styles; fix the base rule or the token instead');
  if (S.nextFonts.length && !S.nextFonts.some((f) => /JP|Japanese|M_PLUS|Zen_|BIZ_|Sawarabi|Kosugi|Shippori|Klee/i.test(f)) && ![...S.fontStacks.keys()].some((st) => JA_FONT_NAMED.test(st))) add('type/no-japanese-font', 'warn', S.nextFontAt.file, S.nextFontAt.line, `next/font loads ${S.nextFonts.join(', ')} and no Japanese face`, 'load Noto_Sans_JP as well and put it after the Latin face in --font-sans');
  for (const [name, at] of S.usedVars) if (!S.definedVars.has(name) && !FRAMEWORK_VARS.test(name) && !(S.tailwind4 && TAILWIND4_VARS.test(name))) add('tokens/undefined-var', 'warn', at.file, at.line, `var(${name}) is never defined in the scanned files`, 'a typo or a missing token: define it in tokens.css or add a fallback');
  for (const [name, files] of S.components) {
    const dirs = new Set(files.map((f) => path.dirname(f)));
    if (dirs.size > 1) add('dup/component-name', 'warn', null, null, `component ${name} exists in ${files.length} places: ${files.slice(0, 4).join(', ')}`, 'keep one shared component and delete or re-export the others');
  }
  let dupBlocks = 0;
  for (const where of S.blocks.values()) if (where.length >= 3 && dupBlocks++ < (opts.max ?? 8)) add('dup/css-block', 'info', null, null, `identical declaration block ×${where.length}: ${where.slice(0, 3).join(' | ')}`, 'extract a shared class or component');
  let dupClasses = 0;
  for (const [cls, files] of S.classDefs) if (files.size >= 3 && dupClasses++ < (opts.max ?? 8)) add('dup/class-redefinition', 'info', null, null, `.${cls} is defined in ${files.size} files: ${[...files].slice(0, 4).join(', ')}`, 'one definition per component class');

  return { findings, stats: { files: S.files, hardcodedColors: S.colors.size, colorUses: S.colorUses, spacingValues: S.spacing.size, offGridShare: S.spacingTotal ? +(S.offGrid / S.spacingTotal).toFixed(3) : 0, radii: [...S.radii.keys()], pills: S.pills, fontSizes: [...S.fontSizes.keys()].sort((a, b) => parseFloat(a) - parseFloat(b)), fontStacks: S.fontStacks.size, shadows: S.shadows.size, gradients: S.gradients.length, backdropBlurs: S.blurs.length, keyframes: S.keyframes.size } };
}

// ───────────────────────── rendered scan (Playwright, optional) ─────────────────────────
const VIEWPORTS = [{ name: 'desktop', width: 1440, height: 900 }, { name: 'tablet', width: 820, height: 1180 }, { name: 'mobile', width: 390, height: 844 }, { name: 'small', width: 360, height: 740 }];

/* c8 ignore start: runs inside the browser */
function inPageAudit({ mobile, minFont, tap, desktopTap, width }) {
  // Mobile Chrome zooms out to fit overflowing content, so innerWidth lies; the configured viewport width is the truth.
  const vw = width, out = { overflow: null, offenders: [], smallText: [], smallTextJa: [], tapTargets: [], clipped: [], contrast: [], unlabeled: [], imgAlt: [], lang: document.documentElement.lang || '', bodyFont: getComputedStyle(document.body).fontFamily };
  const css = (el) => getComputedStyle(el);
  const visible = (el) => { const r = el.getBoundingClientRect(), s = css(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0.05; };
  const name = (el) => { const id = el.id ? `#${el.id}` : '', cls = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 2).join('.') : ''; const t = (el.innerText || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 24); return `${el.tagName.toLowerCase()}${id}${cls}${t ? ` “${t}”` : ''}`; };
  const push = (arr, item, cap = 12) => { if (arr.length < cap) arr.push(item); else arr.more = (arr.more || 0) + 1; };
  const scrollClipped = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) { const o = css(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') return true; } return false; };

  out.overflow = { scrollWidth: document.documentElement.scrollWidth, innerWidth: vw, overflows: document.documentElement.scrollWidth > vw + 1 };
  const all = [...document.body.querySelectorAll('*')].filter(visible);
  if (out.overflow.overflows) for (const el of all) { const r = el.getBoundingClientRect(); if ((r.right > vw + 1 || r.left < -1) && !scrollClipped(el) && ![...el.children].some((c) => c.getBoundingClientRect().right > vw + 1)) push(out.offenders, `${name(el)} right=${Math.round(r.right)}px`, 6); }

  const parseRgb = (s) => { const m = /rgba?\(([^)]+)\)/.exec(s); if (!m) return null; const p = m[1].split(/[,\s/]+/).filter(Boolean).map(parseFloat); return { r: p[0], g: p[1], b: p[2], a: p[3] === undefined ? 1 : p[3] }; };
  const over = (top, bottom) => ({ r: top.r * top.a + bottom.r * (1 - top.a), g: top.g * top.a + bottom.g * (1 - top.a), b: top.b * top.a + bottom.b * (1 - top.a), a: 1 });
  const lum = (c) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
  const bgOf = (el) => { const layers = []; for (let p = el; p; p = p.parentElement) { const s = css(p); if (s.backgroundImage !== 'none') return null; const c = parseRgb(s.backgroundColor); if (c && c.a > 0) { layers.push(c); if (c.a === 1) break; } } let base = { r: 255, g: 255, b: 255, a: 1 }; for (const l of layers.reverse()) base = over(l, base); return base; };
  const seenPairs = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const text = n.nodeValue.trim(), el = n.parentElement;
    if (!text || !el || !visible(el) || /^(SCRIPT|STYLE|NOSCRIPT|OPTION)$/.test(el.tagName)) continue;
    const s = css(el), size = parseFloat(s.fontSize);
    if (size < minFont) push(/[\u3040-\u30ff\u4e00-\u9faf]/.test(text) ? out.smallTextJa : out.smallText, `${size}px ${name(el)}`);
    const bg = bgOf(el), fgRaw = parseRgb(s.color);
    if (bg && fgRaw) {
      const fg = over(fgRaw, bg), [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a), ratio = (hi + 0.05) / (lo + 0.05);
      const large = size >= 24 || (size >= 18.66 && +s.fontWeight >= 700), key = `${s.color}|${s.backgroundColor}|${large}`;
      if (ratio < (large ? 3 : 4.5) && !seenPairs.has(key) && !el.closest('[disabled],[aria-disabled="true"]')) { seenPairs.add(key); push(out.contrast, `${ratio.toFixed(2)}:1 ${name(el)} (${s.color} on rgb(${Math.round(bg.r)}, ${Math.round(bg.g)}, ${Math.round(bg.b)}))`); }
    }
  }
  for (const el of all) {
    const s = css(el), ownText = [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
    if (ownText && el.clientWidth > 4 && (s.overflowX === 'hidden' || s.overflowX === 'clip') && el.scrollWidth > el.clientWidth + 1 && s.textOverflow !== 'ellipsis') push(out.clipped, `${name(el)} (${el.scrollWidth}px of text in ${el.clientWidth}px)`);
  }
  const min = mobile ? tap : desktopTap;
  for (const el of document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=tab],[role=link],[role=menuitem],[role=switch],[role=checkbox],summary')) {
    if (!visible(el) || el.disabled) continue;
    let box = el;
    if (/^(checkbox|radio)$/.test(el.type || '')) box = el.closest('label') || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) || el;
    const r = box.getBoundingClientRect(), s = css(el);
    const inline = el.tagName === 'A' && s.display.startsWith('inline') && el.parentElement && el.parentElement.innerText.trim().length > (el.innerText || '').trim().length + 4;
    if (!inline && (r.width < min - 0.5 || r.height < min - 0.5)) push(out.tapTargets, `${Math.round(r.width)}×${Math.round(r.height)} ${name(el)}`);
    const labelled = el.getAttribute('aria-label') || el.getAttribute('aria-labelledby') || el.getAttribute('title');
    if (/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)) {
      if (/^(submit|button|reset|image)$/.test(el.type || '')) continue;
      const hasLabel = labelled || el.closest('label') || (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`));
      if (!hasLabel) push(out.unlabeled, `${name(el)}${el.getAttribute('placeholder') ? ' (placeholder only)' : ''}`);
    } else if (!labelled && !(el.innerText || '').trim() && !el.querySelector('img[alt]:not([alt=""]),svg[aria-label],svg title')) push(out.unlabeled, name(el));
  }
  for (const img of document.querySelectorAll('img:not([alt])')) if (visible(img)) push(out.imgAlt, name(img));
  out.hasJapanese = /[぀-ヿ一-龯]/.test(document.body.innerText);
  for (const k of ['offenders', 'smallText', 'smallTextJa', 'tapTargets', 'clipped', 'contrast', 'unlabeled', 'imgAlt']) out[k] = { items: [...out[k]], more: out[k].more || 0 };
  return out;
}
/* c8 ignore stop */

async function renderAudit(urls, opts) {
  let pw = null;
  for (const base of [opts.playwright && path.resolve(opts.playwright) + path.sep, process.cwd() + path.sep, HERE + path.sep].filter(Boolean)) for (const mod of ['playwright', 'playwright-core', '@playwright/test']) {
    if (pw) break;
    try { pw = createRequire(base)(mod); } catch { /* try the next location */ }
  }
  if (!pw || !pw.chromium) return { skipped: 'Playwright was not found from the current directory. Run this command from a project that has it, pass --playwright <dir>, or install it (`npm i -D playwright && npx playwright install chromium`). Until then, inspect the pages by hand at 1440 / 820 / 390 / 360px and say that the rendered checks did not run.' };
  const findings = [], shots = [];
  const add = (rule, severity, where, message, hint) => findings.push({ rule, severity, file: where, line: null, message, hint });
  const browser = await pw.chromium.launch(opts.browser ? { executablePath: opts.browser } : {});
  try {
    for (const vp of VIEWPORTS) {
      const mobile = vp.width < 768;
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, locale: 'ja-JP', timezoneId: 'Asia/Tokyo', deviceScaleFactor: 1, hasTouch: mobile, isMobile: mobile, ...(opts.storageState ? { storageState: opts.storageState } : {}) });
      for (const url of urls) {
        const page = await ctx.newPage(), where = `${url} @${vp.name} ${vp.width}px`;
        try {
          await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 }).catch(() => page.goto(url, { waitUntil: 'load', timeout: 45000 }));
          await page.evaluate(() => document.fonts && document.fonts.ready);
          if (opts.wait) await page.waitForTimeout(opts.wait);
          const r = await page.evaluate(inPageAudit, { mobile, minFont: T.minFontPx, tap: T.tapTargetPx, desktopTap: T.desktopTargetPx, width: vp.width });
          const list = (x) => x.items.join('; ') + (x.more ? `; +${x.more} more` : '');
          if (r.overflow.overflows) add('render/h-overflow', 'error', where, `page scrolls sideways: content is ${r.overflow.scrollWidth}px wide in a ${r.overflow.innerWidth}px viewport`, r.offenders.items.length ? `widest offenders: ${list(r.offenders)}` : 'look for fixed widths, long unbroken strings and wide tables');
          if (r.smallTextJa.items.length) add('render/small-text', 'error', where, `${r.smallTextJa.items.length + r.smallTextJa.more} Japanese text nodes under ${T.minFontPx}px`, list(r.smallTextJa));
          if (r.smallText.items.length) add('render/small-text', 'warn', where, `${r.smallText.items.length + r.smallText.more} text nodes under ${T.minFontPx}px`, list(r.smallText));
          if (r.clipped.items.length) add('render/clipped-text', 'warn', where, `${r.clipped.items.length + r.clipped.more} elements clip their text with no ellipsis`, list(r.clipped));
          if (r.contrast.items.length) add('render/contrast', 'warn', where, `${r.contrast.items.length + r.contrast.more} text/background pairs below WCAG AA`, list(r.contrast));
          if (r.tapTargets.items.length) add('render/tap-target', mobile ? 'warn' : 'info', where, `${r.tapTargets.items.length + r.tapTargets.more} interactive elements smaller than ${mobile ? T.tapTargetPx : T.desktopTargetPx}px`, list(r.tapTargets));
          if (r.unlabeled.items.length) add('render/unlabeled-control', 'warn', where, `${r.unlabeled.items.length + r.unlabeled.more} controls with no accessible name`, list(r.unlabeled));
          if (r.imgAlt.items.length) add('render/img-alt', 'error', where, `${r.imgAlt.items.length + r.imgAlt.more} images without alt`, list(r.imgAlt));
          if (vp.name === 'desktop') {
            if (r.hasJapanese && !/^ja\b/i.test(r.lang)) add('render/lang', 'warn', where, `page shows Japanese text but <html lang="${r.lang}">`, 'set lang="ja" so browsers pick Japanese glyphs and line-breaking');
            if (r.hasJapanese && !JA_FONT_NAMED.test(r.bodyFont)) add('render/font-jp', 'info', where, `body font-family names no Japanese family: ${r.bodyFont.slice(0, 90)}`, 'add Noto Sans JP → Hiragino Sans → Yu Gothic UI → Meiryo');
          }
          if (opts.screenshots) {
            fs.mkdirSync(opts.screenshots, { recursive: true });
            const slug = url.replace(/^[a-z]+:\/+/, '').replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '').slice(-60) || 'page';
            const file = path.join(opts.screenshots, `${slug}-${vp.name}.png`);
            await page.screenshot({ path: file, fullPage: true }); shots.push(file);
          }
        } catch (e) { add('render/load-failed', 'error', where, `could not audit the page: ${String(e.message || e).split('\n')[0]}`, null); }
        await page.close();
      }
      await ctx.close();
    }
  } finally { await browser.close(); }
  return { findings, screenshots: shots };
}

// ───────────────────────── report ─────────────────────────
const MANUAL = [
  'Alignment: icons sit on the text baseline; labels, values and numbers share left/right edges down a column.',
  'Hierarchy: one page title, one primary action per view; nothing else competes at the same weight.',
  'Density: an operational screen shows its working set without scrolling at 1440×900; no hero-sized whitespace.',
  'Cards: sibling cards share one height and padding; no card nested inside a card.',
  'Color: red appears only on errors, overdue and destructive actions; one accent hue per screen.',
  'Japanese copy: natural business phrasing, consistent terms (保存 / キャンセル / 削除), no clipped or orphaned characters.',
  'States: empty, loading, error and success exist for every data region and were actually looked at.',
  'Viewports: desktop 1440, tablet 820 and phone 390 were each inspected in a real render, not inferred from the code.',
];
const ORDER = { error: 0, warn: 1, info: 2 };
function report(all, stats, opts) {
  const byRule = new Map();
  for (const f of all) { const e = byRule.get(f.rule) || { severity: f.severity, items: [] }; if (ORDER[f.severity] < ORDER[e.severity]) e.severity = f.severity; e.items.push(f); byRule.set(f.rule, e); }
  const counts = { error: 0, warn: 0, info: 0 };
  for (const f of all) counts[f.severity]++;
  if (opts.json) { console.log(JSON.stringify({ counts, stats, findings: all, manualReview: MANUAL }, null, 2)); return counts; }
  const max = opts.max ?? 8, rel = (f) => (f ? (/^[a-z]+:\/\//.test(f) ? f : path.relative(process.cwd(), f) || f) : '');
  console.log(`\njapan-web-design audit — ${counts.error} errors, ${counts.warn} warnings, ${counts.info} notes`);
  if (stats) console.log(`scanned ${stats.files} files · ${stats.hardcodedColors} hard-coded colors · ${stats.fontSizes.length} font sizes · ${stats.radii.length} radii · ${stats.shadows} shadows · ${stats.gradients} gradients · ${Math.round(stats.offGridShare * 100)}% spacing off-grid`);
  const rules = [...byRule.entries()].sort((a, b) => ORDER[a[1].severity] - ORDER[b[1].severity] || b[1].items.length - a[1].items.length);
  for (const [rule, { severity, items }] of rules) {
    console.log(`\n${severity === 'error' ? '✖' : severity === 'warn' ? '▲' : '·'} ${rule}  (${items.length})`);
    for (const f of items.slice(0, max)) console.log(`    ${f.file ? `${rel(f.file)}${f.line ? ':' + f.line : ''}  ` : ''}${f.message}${f.hint ? `\n      → ${f.hint}` : ''}`);
    if (items.length > max) console.log(`    … ${items.length - max} more (use --max ${items.length} or --json)`);
  }
  if (!all.length) console.log('\nNo automatic findings.');
  console.log('\nNot machine-checkable — look at the rendered screens for these:');
  for (const m of MANUAL) console.log(`  □ ${m}`);
  return counts;
}

// ───────────────────────── self-test ─────────────────────────
function selfTest() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jwd-audit-'));
  const write = (name, body) => fs.writeFileSync(path.join(dir, name), body);
  write('bad.css', `
    .card { color: #0c5ba8; background: linear-gradient(#fff, #eee); border-radius: 24px; padding: 13px; box-shadow: 0 30px 60px rgba(0,0,0,.4); width: 480px; }
    .link { color: #0b5cab; font-size: 9px; outline: none; white-space: nowrap; font-family: "Be Vietnam Pro"; }
    .grid { display: grid; grid-template-columns: repeat(4, 1fr); color: var(--missing-token); }
    .hero h1 { font-size: 56px; letter-spacing: .2em; text-transform: uppercase; font-style: italic; }
    .named { color: red; border-radius: 18px; }
    .capped { width: 500px; max-width: 500px; }`);
  write('good.css', `
    :root { --jw-accent: #0c5ba8; }
    .card { color: var(--jw-accent); border-radius: 6px; padding: 16px; max-width: 100%; width: 480px; font-family: "Noto Sans JP", sans-serif; }
    .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); }
    .btn:focus-visible { outline: 2px solid var(--jw-accent); }`);
  write('Bad.tsx', `export const Bad = () => (<div onClick={go} className="grid grid-cols-4 rounded-3xl bg-[#ff00aa] text-[10px] shadow-2xl">
    <img src="/a.png" /><button><Icon /></button><a href="/x"><Icon /></a><input placeholder="検索" /><p style="font-size: 9px">10:00\uFF5E12:00</p>{new Date().toLocaleDateString()}</div>);`);
  write('page.html', '<html lang="en"><head><meta name="viewport" content="width=device-width, user-scalable=no"></head><body><p>予約</p></body></html>');
  const bad = staticAudit([path.join(dir, 'bad.css'), path.join(dir, 'Bad.tsx'), path.join(dir, 'page.html')]);
  const good = staticAudit([path.join(dir, 'good.css')]);
  fs.rmSync(dir, { recursive: true, force: true });
  const has = (res, rule) => res.findings.some((f) => f.rule === rule);
  const expectBad = ['color/hardcoded', 'color/near-duplicate', 'radius/over-rounded', 'spacing/off-grid', 'decor/heavy-shadow', 'overflow/fixed-width', 'a11y/small-text', 'a11y/outline-none', 'overflow/nowrap', 'type/no-japanese-font', 'responsive/fixed-grid', 'tokens/undefined-var', 'type/giant-heading', 'type/letter-spacing', 'type/uppercase', 'type/italic', 'a11y/img-alt', 'a11y/icon-button-name', 'a11y/clickable-div', 'a11y/input-label', 'l10n/implicit-locale', 'a11y/zoom-disabled', 'a11y/html-lang', 'l10n/range-mark'];
  const missing = expectBad.filter((r) => !has(bad, r));
  const said = (res, text) => res.findings.some((f) => f.message.includes(text));
  for (const text of ['hard-coded color red', 'border-radius 18px', 'width: 500px', 'icon-only link', 'declares lang="en"', 'font-size 9px']) if (!said(bad, text)) missing.push(`message: ${text}`);
  const falsePositives = good.findings.filter((f) => f.severity !== 'info').map((f) => `${f.rule}: ${f.message}`);
  const colorOk = hex(parseColor('oklch(0.55 0.125 162)')) === '#00875a' && hex(parseColor('hsl(214 73% 16%)')) === '#0b2547' && colorKey(parseColor('rgba(11, 36, 71, 0.12)')) === '#0b2447/12';
  if (missing.length || falsePositives.length || !colorOk) {
    console.error('self-test FAILED', { missing, falsePositives, colorOk });
    process.exit(1);
  }
  console.log(`self-test passed: ${expectBad.length} rules fire on the bad fixture, none on the good one, color math correct`);
}

// ───────────────────────── cli ─────────────────────────
async function main() {
  const argv = process.argv.slice(2), opts = { urls: [], targets: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i], next = () => argv[++i];
    if (a === '--self-test') return selfTest();
    else if (a === '--url') opts.urls.push(next());
    else if (a === '--tokens') opts.tokens = next();
    else if (a === '--json') opts.json = true;
    else if (a === '--strict') opts.strict = true;
    else if (a === '--include-tests') opts.includeTests = true;
    else if (a === '--max') opts.max = +next();
    else if (a === '--screenshots') opts.screenshots = next();
    else if (a === '--browser') opts.browser = next();
    else if (a === '--storage-state') opts.storageState = next();
    else if (a === '--wait') opts.wait = +next();
    else if (a === '--playwright') opts.playwright = next();
    else if (a === '-h' || a === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 15).map((l) => l.replace(/^\/\/ ?/, '')).join('\n')); return; }
    else if (a.startsWith('--')) { console.error(`unknown option ${a}`); process.exit(2); }
    else opts.targets.push(a);
  }
  if (!opts.targets.length && !opts.urls.length) { console.error('usage: node audit-design.mjs <dir|file>... [--url <url>]... (see --help)'); process.exit(2); }
  for (const t of opts.targets) if (!fs.existsSync(t)) { console.error(`not found: ${t}`); process.exit(2); }
  if (opts.tokens && !fs.existsSync(opts.tokens)) { console.error(`not found: ${opts.tokens} (--tokens)`); process.exit(2); }
  if (!opts.tokens) { const own = path.join(HERE, '..', 'assets', 'tokens.css'); if (fs.existsSync(own)) opts.tokens = own; }
  let findings = [], stats = null;
  if (opts.targets.length) ({ findings, stats } = staticAudit(opts.targets, opts));
  if (stats && stats.files === 0) { console.error(`nothing to audit: no CSS, HTML, JSX, Vue or script files under ${opts.targets.join(', ')}${opts.includeTests ? '' : ' (test, fixture and script folders are skipped; add --include-tests to scan them)'}`); process.exit(2); }
  if (opts.urls.length) {
    const r = await renderAudit(opts.urls, opts);
    // a requested check that could not run is an error, so it never reads as a pass
    if (r.skipped) { if (!opts.json) console.error(`rendered scan skipped: ${r.skipped}`); findings.push({ rule: 'render/skipped', severity: 'error', file: null, line: null, message: 'rendered checks were requested and did not run', hint: r.skipped }); }
    else { findings.push(...r.findings); if (r.screenshots.length && !opts.json) console.log(`screenshots: ${r.screenshots.join(', ')}`); }
  }
  const counts = report(findings, stats, opts);
  process.exitCode = counts.error || (opts.strict && counts.warn) ? 1 : 0; // not process.exit(): it truncates piped --json output
}
main().catch((e) => { console.error(e); process.exit(2); });
