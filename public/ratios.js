// Ratio engine: pure functions, shared by the browser and the Node tests.
// Percent ratios are in percentage points (12.5 means 12.5%).

export const YEARS = ["FY22", "FY23", "FY24", "FY25", "FY26"];
export const COMPANIES = ["GCPL", "Marico"];

// name, family, unit, better direction, baseline for the chart, definition
export const META = [
  ["Current ratio", "Liquidity", "x", "higher", 1, "Current assets ÷ Current liabilities"],
  ["Quick ratio", "Liquidity", "x", "higher", 1, "(Cash + Trade receivables) ÷ Current liabilities"],
  ["Cash ratio", "Liquidity", "x", "higher", 1, "Cash and equivalents ÷ Current liabilities"],
  ["Interest coverage", "Solvency", "x", "higher", null, "EBIT ÷ Finance cost"],
  ["Debt to equity", "Solvency", "x", "lower", null, "Total liabilities ÷ Total equity"],
  ["Asset to equity multiplier", "Solvency", "x", "lower", null, "Total assets ÷ Total equity"],
  ["Receivable turnover", "Efficiency", "x", "higher", null, "Total revenue ÷ Trade receivables"],
  ["Days sales outstanding", "Efficiency", "days", "lower", null, "Trade receivables ÷ Total revenue × 365"],
  ["Fixed asset turnover", "Efficiency", "x", "higher", null, "Total revenue ÷ Net fixed assets (PP&E only)"],
  ["Total asset turnover", "Efficiency", "x", "higher", null, "Total revenue ÷ Total assets"],
  ["Gross profit margin", "Profitability", "%", "higher", null, "Gross profit ÷ Total revenue"],
  ["EBIT margin", "Profitability", "%", "higher", null, "EBIT ÷ Total revenue"],
  ["Net profit margin", "Profitability", "%", "higher", null, "PAT ÷ Total revenue"],
  ["Return on equity", "Profitability", "%", "higher", null, "PAT ÷ Total equity"],
  ["Return on capital employed", "Profitability", "%", "higher", null, "EBIT ÷ (Total equity + Total liabilities)"],
  ["Return on assets", "Profitability", "%", "higher", null, "PAT ÷ Total assets"],
  ["Earnings per share", "Valuation", "₹", "neutral", null, "PAT ÷ Shares outstanding"],
  ["Price to earnings", "Valuation", "x", "neutral", null, "Closing price ÷ EPS (not meaningful when EPS is negative)"],
  ["Price to sales", "Valuation", "x", "neutral", null, "Market capitalisation ÷ Total revenue"],
].map(([name, family, unit, better, baseline, definition]) => ({ name, family, unit, better, baseline, definition }));

export const FAMILIES = ["Liquidity", "Solvency", "Efficiency", "Profitability", "Valuation"];

const div = (a, b) => (isFinite(a) && isFinite(b) && b !== 0 ? a / b : null);

export function shares(i) {
  return div(i.share_capital, i.face_value);
}

// i = one company-year of raw inputs (see public/data/inputs.json)
export function computeRatios(i) {
  const sh = shares(i);
  const eps = div(i.pat, sh);
  const price = i.close_price;
  return {
    "Current ratio": div(i.current_assets, i.current_liabilities),
    "Quick ratio": div(i.cash + i.receivables, i.current_liabilities),
    "Cash ratio": div(i.cash, i.current_liabilities),
    "Interest coverage": div(i.ebit, i.finance_cost),
    "Debt to equity": div(i.total_liabilities, i.total_equity),
    "Asset to equity multiplier": div(i.total_assets, i.total_equity),
    "Receivable turnover": div(i.revenue, i.receivables),
    "Days sales outstanding": div(i.receivables, i.revenue) == null ? null : (i.receivables / i.revenue) * 365,
    "Fixed asset turnover": div(i.revenue, i.ppe),
    "Total asset turnover": div(i.revenue, i.total_assets),
    "Gross profit margin": pct(div(i.gross_profit, i.revenue)),
    "EBIT margin": pct(div(i.ebit, i.revenue)),
    "Net profit margin": pct(div(i.pat, i.revenue)),
    "Return on equity": pct(div(i.pat, i.total_equity)),
    "Return on capital employed": pct(div(i.ebit, i.total_equity + i.total_liabilities)),
    "Return on assets": pct(div(i.pat, i.total_assets)),
    "Earnings per share": eps,
    "Price to earnings": price != null && eps != null && eps > 0 ? price / eps : null,
    "Price to sales": price != null && sh != null ? div(price * sh, i.revenue) : null,
  };
}

function pct(v) {
  return v == null ? null : v * 100;
}

// Balance sheet identity: assets should equal equity + liabilities.
export function balanceGap(i) {
  return i.total_assets - (i.total_equity + i.total_liabilities);
}

// ROE = net margin x asset turnover x equity multiplier
export function dupont(i) {
  const r = computeRatios(i);
  return {
    margin: r["Net profit margin"],
    turnover: r["Total asset turnover"],
    multiplier: r["Asset to equity multiplier"],
    roe: r["Return on equity"],
  };
}

export function growth(cur, prev) {
  return prev ? (cur / prev - 1) * 100 : null;
}

// Live valuation from a current market price and the latest-year inputs.
export function liveValuation(i, price) {
  const sh = shares(i);
  const eps = div(i.pat, sh);
  return {
    price,
    marketCap: sh != null ? price * sh : null, // INR crore
    pe: eps != null && eps > 0 ? price / eps : null,
    ps: sh != null ? div(price * sh, i.revenue) : null,
  };
}

export function fmt(v, unit) {
  if (v == null || !isFinite(v)) return "n/m";
  if (unit === "%") return v.toFixed(1) + "%";
  if (unit === "x") return v.toFixed(2) + "x";
  if (unit === "days") return v.toFixed(1) + " d";
  return "₹" + v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}
