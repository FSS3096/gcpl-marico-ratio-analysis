# GCPL vs Marico: ratio analysis

Five-year (FY22 to FY26) ratio comparison of Godrej Consumer Products and Marico, built from the group's Excel model and shown as an interactive dashboard.

**What it does**

- **Live share prices** for both stocks (NSE), with P/E, price to sales and market cap recalculated on the latest price.
- **Editable inputs.** Change any revenue, profit, balance sheet or price figure and all 19 ratios, charts, the scoreboard and the ROE breakdown update instantly in the browser. A balance-sheet check flags edits that break assets = equity + liabilities.
- **Controls** for the year range, companies, ratio family and search; hover any chart for values; export the current ratios to CSV.
- **Excel-driven data.** The workbook in `data/` is the source of truth. Push a new version and a GitHub Action regenerates the dashboard data.
- **Verified.** `npm test` recomputes every ratio in the browser engine and compares it with the workbook: 190 company-year values, 0 mismatches.

## Structure

```
data/GCPL-Marico-Ratio-Model.xlsx   source model (ratios are live formulas)
data/expected-ratios.csv            workbook's own ratio values, generated, used by tests
scripts/build_data.py               workbook -> public/data/inputs.json (+ expected values)
public/ratios.js                    ratio engine (shared by browser and tests)
public/app.js, index.html, styles   the dashboard
public/verdict.html                 one-page investment note
api/quote.js                        serverless live-price endpoint (Vercel)
tests/verify.mjs                    engine vs workbook
.github/workflows/                  CI and data rebuild
```

## Run locally

```bash
npm run dev        # serves public/ at http://localhost:3000 (live prices need the deployed API)
npm test           # verify the engine against the workbook
```

## Update the data

1. Edit `data/GCPL-Marico-Ratio-Model.xlsx` and save it in Excel (so formulas have cached values).
2. `python3 scripts/build_data.py` (needs `pip install openpyxl`), or just push and let the `Rebuild data from Excel` workflow do it.

## Deploy (Vercel)

Import the repo in Vercel. No build step is needed: `vercel.json` serves `public/` and Vercel picks up `api/quote.js` as a function. Every push redeploys.

## Live price caveats

`api/quote.js` reads Yahoo Finance's public chart endpoint (`GODREJCP.NS`, `MARICO.NS`). It is unofficial, can be delayed by about 15 minutes, and may break without notice. If it fails, the dashboard falls back to the 31 March FY26 closing prices and says so. Live P/E uses the latest price over FY26 EPS (a trailing figure), so it is not comparable with the 31 March P/E in the valuation charts.

## Limits

GCPL's FY25 is as originally reported (later restated, with no change to EBIT, PBT or PAT). Year-end balances are used, not averages. Marico's share count is approximate (share capital is rounded to whole crores) and its EPS includes minority interest. A student analysis, not investment advice.
