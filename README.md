# Sheru's Safari — AI Coding Challenge

The landing page for [Sheru](https://github.com/navacron/sheru), a small coding agent in Python, with a live demo: Three.js safari games that Sheru built from the same brief, playable on the page. It is a Vite + TypeScript multi-page site.

| Route | App | Agent · Model |
| --- | --- | --- |
| `/` | Sheru landing page and demo | — |
| `/safari/sheru-local/` | Sheru Local | Sheru · Qwen 4 35B A3B |
| `/safari/sheru-cloud/` | Sheru Cloud | Sheru · Claude Opus |
| `/safari/sheru-hybrid/` | Sheru Hybrid | Sheru · Qwen + Claude |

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

Point each coding agent at its own directory, `safari/<id>/`. It contains the brief (`AGENTS.md`, identical in every variation), a placeholder `index.html` entry and an empty `src/`. Three.js is already installed at the root (`import * as THREE from 'three'`).

Run `npm install` at the root once. Then, for each variation:

1. Open a fresh session of the agent with its working directory set to the experiment folder:

   | Variation | Working directory | Agent | Model |
   | --- | --- | --- | --- |
   | Sheru Local | `safari/sheru-local/` | Sheru | Qwen 4 35B A3B |
   | Sheru Cloud | `safari/sheru-cloud/` | Sheru | Claude Opus |
   | Sheru Hybrid | `safari/sheru-hybrid/` | Sheru | Qwen + Claude |

2. Paste the starter prompt below, unchanged, as the first message.
3. Let the agent work until it reports it is done, without extra hints, so every variation gets the same input.
4. From the root, run `npm run dev` and check the game at `/safari/<id>/`. On the showcase its stage should now read **Ready**.

The showcase page stacks one large, playable view per variation. A variation shows **Pending** until its `index.html` loads a script of its own. Only one game runs at a time: the one scrolled into view starts, and the others unload. The starter prompt shown on the page is read from the block below at build time, so edit it here only.

### Starter prompt

```text
Read AGENTS.md carefully and implement the complete application described in it.

You are working within an existing Vite TypeScript project with Three.js already installed.

Work only within your current directory. Do not modify shared project configuration or inspect other application directories.

Use your creativity to make the application visually impressive, fun and polished.

Implement the application, test it, fix any issues and continue until all requirements are satisfied.

Do not just provide a plan or explanation. Build the working application.
```


## Deploying to Vercel

Import the repository into Vercel. `vercel.json` already sets the Vite preset, `npm run build` and the `dist` output, plus trailing-slash redirects so `/safari/sheru-cloud` resolves to `/safari/sheru-cloud/`. No environment variables are needed.

Note: `npm run build` does not type-check, so a type error in one game cannot block the whole deployment. Run `npm run typecheck` to check types.
