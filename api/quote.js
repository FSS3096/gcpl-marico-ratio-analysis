// Vercel serverless function: GET /api/quote
// Returns the latest NSE prices for GCPL and Marico from Yahoo Finance's public chart endpoint.
// This is an unofficial, unauthenticated feed: it can be delayed (typically ~15 minutes) or change
// without notice. The dashboard falls back to the 31 March closing prices when it fails.

const SYMBOLS = { GCPL: "GODREJCP.NS", Marico: "MARICO.NS" };
const HOSTS = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];

async function fetchOne(symbol) {
  let lastError;
  for (const host of HOSTS) {
    try {
      const url = `https://${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&range=5d`;
      const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0", Accept: "application/json" } });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      const m = j?.chart?.result?.[0]?.meta;
      if (!m || typeof m.regularMarketPrice !== "number") throw new Error("no price in response");
      const prev = typeof m.chartPreviousClose === "number" ? m.chartPreviousClose : null;
      return {
        price: m.regularMarketPrice,
        previousClose: prev,
        change: prev ? m.regularMarketPrice - prev : null,
        changePct: prev ? ((m.regularMarketPrice - prev) / prev) * 100 : null,
        asOf: m.regularMarketTime ? new Date(m.regularMarketTime * 1000).toISOString() : null,
        currency: m.currency || "INR",
      };
    } catch (e) {
      lastError = e;
    }
  }
  throw lastError;
}

export default async function handler(req, res) {
  const entries = await Promise.all(
    Object.entries(SYMBOLS).map(async ([co, sym]) => {
      try {
        return [co, { ok: true, symbol: sym, ...(await fetchOne(sym)) }];
      } catch (e) {
        return [co, { ok: false, symbol: sym, error: String(e.message || e) }];
      }
    })
  );
  res.setHeader("Cache-Control", "s-maxage=30, stale-while-revalidate=60");
  res.status(200).json({ fetchedAt: new Date().toISOString(), quotes: Object.fromEntries(entries) });
}
