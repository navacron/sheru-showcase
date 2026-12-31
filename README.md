# Sheru's Safari — AI Coding Challenge

A Vite + TypeScript multi-page site that compares five Three.js safari games built by different AI coding agents, side by side.

| Route | App | Agent · Model |
| --- | --- | --- |
| `/` | Showcase | — |
| `/safari/sheru-local/` | Sheru Local | Sheru · Qwen |
| `/safari/sheru-cloud/` | Sheru Cloud | Sheru · Claude |
| `/safari/sheru-hybrid/` | Sheru Hybrid | Sheru · Qwen + Claude |
| `/safari/pi-local/` | Pi Local | Pi · Qwen |
| `/safari/pi-cloud/` | Pi Cloud | Pi · Claude |

## Local development

Requires Node 20.19+ or 22.12+.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build → dist/
npm run preview    # serve dist/ locally
npm run typecheck  # optional: tsc across the showcase and all games
```

## Running an experiment

Point each coding agent at its own directory, `safari/<id>/`. It contains the brief (`AGENTS.md`, identical in all five), a placeholder `index.html` entry and an empty `src/`. Three.js is already installed at the root (`import * as THREE from 'three'`).

The showcase marks an app **Ready** once its `index.html` loads a script of its own. Until then it shows **Pending**. Previews start only when clicked, and only one runs at a time.

## Deploying to Vercel

Import the repository into Vercel. `vercel.json` already sets the Vite preset, `npm run build` and the `dist` output, plus trailing-slash redirects so `/safari/pi-cloud` resolves to `/safari/pi-cloud/`. No environment variables are needed.

Note: `npm run build` does not type-check, so a type error in one game cannot block the whole deployment. Run `npm run typecheck` to check types.
