# japan-web-design

The Lac Service logistics application lives in `frontend/` and `backend/`.
See [local startup](docs/development.md) and [implementation status](IMPLEMENTATION_STATUS.md).
The [Phase 4.8 checkpoint](docs/testing/PHASE_04_08_FINAL_REPORT.md) links isolated QA, recovery, security and UAT evidence.

An Agent Skill that makes AI coding agents build Japanese business web interfaces the way Asiagroup-AI's strongest
products do. It was extracted from four production repositories (`oceanlinks-frontend`, `CarCare`, `workpulseAsia`,
`hikari-nail-line-miniapp`) and normalized into one token system, one component specification and one audit script.

The skill itself is the folder `japan-web-design/` next to this file: `japan-web-design/SKILL.md` is what the agent reads. This file is for the people installing and maintaining it, and `REPORT.md` records what was retained, improved and rejected.

## Install

The skill is a plain folder that follows the [Agent Skills specification](https://agentskills.io/specification).
Copy or symlink the whole `japan-web-design/` directory (not this README or the report) into the place your agent loads skills from.

| Agent | Per user | Per project (commit it with the repo) |
| --- | --- | --- |
| Claude Code | `~/.claude/skills/japan-web-design/` | `<repo>/.claude/skills/japan-web-design/` |
| Codex CLI, Copilot CLI, Gemini CLI and other agents that read the shared location | `~/.agents/skills/japan-web-design/` | `<repo>/.agents/skills/japan-web-design/` |
| Claude.ai / Claude Desktop | Zip the folder and upload it under Settings → Capabilities → Skills | n/a |
| Any other agent | Point it at `SKILL.md` and tell it to follow the file; every path inside is relative | same |

```bash
# example: install for one project, for Claude Code and for agents that read .agents/skills
mkdir -p .claude/skills .agents/skills
cp -r /path/to/japan-web-design .claude/skills/
ln -s ../../.claude/skills/japan-web-design .agents/skills/japan-web-design
```

Requirements: none to read the skill. The scripts need Node.js 18 or newer. The rendered checks of the audit also need
Playwright in the project being audited (`npm i -D playwright && npx playwright install chromium`).

## Use

The agent loads the skill by itself when a task matches its description: building, redesigning, reviewing or auditing
an interface for Japanese users. You can also ask for it by name.

```text
Use the japan-web-design skill. Build the 取引先一覧 (customer list) screen for our logistics portal.
Redesign the settings page to follow japan-web-design; keep all existing behavior.
Audit src/ against japan-web-design and list what to fix first.
```

What the agent then does is fixed by the workflow in `SKILL.md`: inspect the project, pick a profile and density,
read only the reference files it needs, implement with tokens and existing components, render at three viewports,
run the audit, fix, and report what it verified.

### Use the assets directly

```html
<html lang="ja" data-jw-profile="logistics" data-jw-density="standard">
<link rel="stylesheet" href="tokens.css">       <!-- assets/tokens.css -->
<link rel="stylesheet" href="components.css">   <!-- assets/components.css, optional reference classes -->
```

```ts
import { tailwindTheme, shadcnVariables, antdTheme } from './theme'; // assets/theme.ts
// Tailwind 3:   theme: { extend: tailwindTheme }
// shadcn/ui:    write shadcnVariables('hr') onto :root
// Ant Design 5: <ConfigProvider theme={antdTheme('automotive', 'large')}>
```

Profiles: `enterprise`, `logistics`, `crm`, `hr`, `automotive`, `beauty`, plus the `data-jw-platform="line"` layer for
LINE Mini Apps. Densities: `compact`, `standard`, `large`. Wiring details: `references/design-tokens.md`.

Open `japan-web-design/examples/*/index.html` in a browser to see complete screens; add `?profile=hr&density=compact` to any of them to
view the same screen in another profile.

### Audit a project

```bash
# from the installed skill folder, or with the full path to it
node scripts/audit-design.mjs src/                       # static: colors, spacing, radius, type, a11y, l10n, duplication
node scripts/audit-design.mjs --url http://localhost:3000/dashboard --screenshots audit-shots/
                                                         # rendered: overflow, clipped text, contrast, tap targets at 1440 / 820 / 390 / 360px
node scripts/audit-design.mjs src/ --json > audit.json   # machine-readable
node scripts/audit-design.mjs src/ --strict              # exit 1 on warnings too (CI)
node scripts/audit-design.mjs --self-test
```

Run the rendered mode from the audited project's directory so the script finds that project's Playwright. For pages
behind a login pass `--storage-state state.json` (a Playwright storage state). The rules, their thresholds and what
the script cannot judge are listed in `references/quality-checklist.md`.

## Maintain

All paths in this section are inside `japan-web-design/`.

- **Tokens:** edit `assets/tokens.json` only, then run `node scripts/build-tokens.mjs` and `node scripts/gen-refs.mjs`.
  The first regenerates `assets/tokens.css` and `assets/theme.ts`; the second refills the token, contrast and profile
  tables in `references/` (the regions marked `<!-- gen:… -->`). Both accept `--check` and fail when their output is
  out of date (use them in CI). Every token carries its origin in `$extensions.source` (`repo:path:line`) or says why
  it was derived. Keep that true.
- **Components:** `assets/components.css` is the reference implementation and `references/components.md` the
  specification. Change them together, then re-run the audit on `assets/` and `examples/`.
- **A new product domain:** add a profile (procedure in `references/design-profiles.md`); do not fork the skill.
- **Evidence:** `references/repository-analysis.md` and `references/repos/` record what was found in each source
  repository; `REPORT.md`, beside this file, says what was retained, improved or rejected. Update them when a source product changes
  enough to matter.

## Layout

```text
README.md                    this file
REPORT.md                    retained / improved / rejected, with evidence and validation results
japan-web-design/            the skill: copy or symlink this folder only
├── SKILL.md                 workflow, profile table, rules, reference map (the agent's entry point)
├── references/              13 topic files, components/ (one file per component), repos/ (one digest per source repository)
├── assets/                  tokens.json → tokens.css, theme.ts · components.css · screenshots/
├── examples/                dashboard, data-table, settings, forms, login, mobile (static HTML)
└── scripts/                 audit-design.mjs · build-tokens.mjs · gen-refs.mjs
```

## Notes

- The screenshots under `assets/screenshots/` show the source products running locally with fictional seed data, and
  the skill's own examples. They contain product branding and are for internal reference.
- The examples load Noto Sans and Noto Sans JP from Google Fonts so they render anywhere; production apps self-host
  the fonts (`references/typography.md`).
- The source repositories were read and run locally. Nothing in them was modified.
