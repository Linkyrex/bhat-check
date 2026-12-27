# bhat-check

A dashboard for the price of one baht weight (15.244 g, 96.5 % pure) of gold in Thai baht, with a candlestick chart for 1 month to 5 years. It shows as "Wenika" in the browser.

The price is calculated from the international gold price and the USD/THB rate. It is not the official rate of the Gold Traders Association of Thailand and leaves out local premiums and making charges.

## Data

| What | Source |
|---|---|
| Current price | gold-api.com and open.er-api.com |
| History and previous close | Yahoo Finance (unofficial endpoint, may stop working) |

## Run locally

Needs Node.js 24 and pnpm 10.

```bash
pnpm install
PORT=8080 pnpm --filter @workspace/api-server run dev
```

The dashboard calls the API under `/api` on its own origin, and the Vite config has no proxy, so running both locally needs a reverse proxy in front. To run the dashboard alone without the API, use the static mode:

```bash
node artifacts/gold-plotter/scripts/snapshot-history.mjs
VITE_STATIC_DATA=true PORT=3000 BASE_PATH=/ pnpm --filter @workspace/gold-plotter run dev
```

`pnpm-workspace.yaml` was set up for Linux on Replit and excludes the macOS ARM binaries. On an Apple Silicon Mac, first remove the `darwin-arm64` lines from its `overrides` list.

## GitHub Pages

Pages serves only static files, so the Express API does not run there. `.github/workflows/deploy.yml` builds the dashboard in static mode: the browser fetches the current price itself, and the history is a snapshot taken by the workflow once a day, with its time shown under the chart. If Yahoo refuses the request, the workflow reuses the last published snapshot. In the repository settings, Pages must use "GitHub Actions" as its source.

## Tech

TypeScript, React, Vite, Recharts, Express 5, pnpm workspaces, Zod, Orval.

## Status and licence

Demo. There is no licence file in the repository, so no rights to reuse are granted.
