import { YEARS, COMPANIES, META, FAMILIES, computeRatios, dupont, growth, balanceGap, liveValuation, shares, fmt } from "./ratios.js";

const $ = (s, r = document) => r.querySelector(s);
const SVG = "http://www.w3.org/2000/svg";
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function svg(tag, attrs = {}) {
  const e = document.createElementNS(SVG, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  return e;
}
const colorVar = (co) => (co === "GCPL" ? "var(--c-gcpl)" : "var(--c-marico)");
const cls = (co) => co.toLowerCase();
const fin = (v) => (v == null || !isFinite(v) ? null : v);

// ---------- state ----------
let base = null; // inputs as exported from the workbook
let cur = null; // working copy (with edits)
let R = {}; // R[co][fy][ratio]
const S = { from: 0, to: YEARS.length - 1, cos: { GCPL: true, Marico: true }, family: "All", q: "", quotes: null, quotesError: null, tab: "GCPL" };
const STORE = "gm-ratio-edits-v1";

const INPUT_GROUPS = [
  ["Income statement (₹ crore)", [["revenue", "Total revenue"], ["gross_profit", "Gross profit"], ["ebit", "EBIT"], ["finance_cost", "Finance cost"], ["pat", "Profit after tax"]]],
  ["Balance sheet (₹ crore)", [["ppe", "Property, plant and equipment"], ["receivables", "Trade receivables"], ["cash", "Cash and equivalents"], ["current_assets", "Total current assets"], ["total_assets", "Total assets"], ["share_capital", "Share capital"], ["total_equity", "Total equity"], ["current_liabilities", "Total current liabilities"], ["total_liabilities", "Total liabilities"]]],
  ["Market (₹)", [["face_value", "Face value per share"], ["close_price", "Closing price, 31 March"]]],
];

function loadEdits() {
  try { return JSON.parse(localStorage.getItem(STORE) || "{}"); } catch { return {}; }
}
function saveEdits() {
  const edits = {};
  for (const co of COMPANIES) for (const fy of YEARS) for (const f in base[co][fy]) {
    const a = cur[co][fy][f], b = base[co][fy][f];
    if (a !== b && !(a == null && b == null)) edits[`${co}|${fy}|${f}`] = a;
  }
  try { localStorage.setItem(STORE, JSON.stringify(edits)); } catch { /* storage unavailable */ }
  return Object.keys(edits).length;
}
function countEdits() {
  let n = 0;
  for (const co of COMPANIES) for (const fy of YEARS) for (const f in base[co][fy]) if (cur[co][fy][f] !== base[co][fy][f]) n++;
  return n;
}

function recompute() {
  R = {};
  for (const co of COMPANIES) {
    R[co] = {};
    for (const fy of YEARS) {
      const r = computeRatios(cur[co][fy]);
      for (const k in r) r[k] = fin(r[k]);
      R[co][fy] = r;
    }
  }
}

const yearsInRange = () => YEARS.slice(S.from, S.to + 1);
const endYear = () => YEARS[S.to];
const latest = () => YEARS[YEARS.length - 1];

// ---------- lede ----------
function leaders(fy) {
  const rows = [];
  for (const m of META) {
    const g = R.GCPL[fy][m.name], k = R.Marico[fy][m.name];
    let leader = null;
    if (m.better !== "neutral" && g != null && k != null) {
      const rg = round(g, m.unit), rk = round(k, m.unit);
      if (rg !== rk) leader = (m.better === "higher" ? rg > rk : rg < rk) ? "GCPL" : "Marico";
    }
    rows.push({ m, g, k, leader });
  }
  return rows;
}
const round = (v, unit) => +v.toFixed(unit === "%" || unit === "days" ? 1 : 2);

function renderLede() {
  const fy = endYear();
  const rows = leaders(fy);
  const compared = rows.filter((r) => r.m.better !== "neutral" && r.g != null && r.k != null).length;
  const g = rows.filter((r) => r.leader === "GCPL").length, k = rows.filter((r) => r.leader === "Marico").length;
  const v = (co, name, unit) => fmt(R[co][fy][name], unit);
  $("#lede").innerHTML = "";
  const parts = [
    `In ${fy}, GCPL leads on `, b(g), " of ", b(compared), " directly comparable ratios and Marico on ", b(k),
    ". Return on equity is ", b(v("GCPL", "Return on equity", "%")), " for GCPL and ", b(v("Marico", "Return on equity", "%")),
    " for Marico; debt to equity is ", b(v("GCPL", "Debt to equity", "x")), " against ", b(v("Marico", "Debt to equity", "x")), ".",
  ];
  for (const p of parts) $("#lede").append(p instanceof Node ? p : document.createTextNode(p));
}
function b(t) { const e = el("b", null, String(t)); return e; }

// ---------- live prices ----------
function renderLive() {
  const grid = $("#live-grid");
  grid.replaceChildren();
  const fy = latest();
  const q = S.quotes;
  for (const co of COMPANIES) {
    const inp = cur[co][fy];
    const quote = q && q[co] && q[co].ok ? q[co] : null;
    const price = quote ? quote.price : inp.close_price;
    const lv = liveValuation(inp, price);
    const card = el("div", "live-card");
    const top = el("div", "live-top");
    const d = el("i", "dot" + (quote ? " on" : ""));
    top.append(d, document.createTextNode(`${co} · NSE ${quote ? quote.symbol : ""}`.trim()));
    const pr = el("div", "live-price", "₹" + price.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
    const chg = el("div", "live-chg");
    if (quote && quote.changePct != null) {
      chg.classList.add(quote.change >= 0 ? "up" : "down");
      chg.textContent = `${quote.change >= 0 ? "+" : ""}${quote.change.toFixed(2)} (${quote.changePct >= 0 ? "+" : ""}${quote.changePct.toFixed(2)}%) today` + (quote.asOf ? ` · ${new Date(quote.asOf).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}` : "");
    } else {
      chg.textContent = quote ? "" : `31 March ${fy} close (live feed unavailable)`;
      chg.style.color = "var(--muted)";
    }
    const m = el("div", "live-metrics");
    const metric = (label, val) => { const x = el("div"); x.append(el("b", null, val), document.createTextNode(label)); return x; };
    m.append(
      metric("P/E on FY26 EPS", lv.pe == null ? "n/m" : lv.pe.toFixed(1) + "x"),
      metric("Price to sales", lv.ps == null ? "n/m" : lv.ps.toFixed(2) + "x"),
      metric("Market cap (₹ cr)", lv.marketCap == null ? "n/m" : Math.round(lv.marketCap).toLocaleString("en-IN")),
    );
    card.append(top, pr, chg, m);
    grid.append(card);
  }
  const st = $("#live-status");
  st.replaceChildren();
  if (S.quotes) {
    const t = new Date(S.quotesAt || Date.now()).toLocaleTimeString("en-IN");
    st.textContent = `Prices refresh every 30 seconds while this tab is open. Last checked ${t}. The feed can be delayed by about 15 minutes outside this page's control.`;
  } else {
    const n = el("span", "note", S.quotesError ? `Live feed unavailable (${S.quotesError}). Showing 31 March ${fy} closing prices instead. Live prices work on the deployed site, not when opening the file directly.` : "Connecting to the price feed…");
    st.append(n);
  }
}

async function pollQuotes() {
  if (document.visibilityState === "hidden") return;
  try {
    const r = await fetch("/api/quote", { cache: "no-store" });
    if (!r.ok) throw new Error("HTTP " + r.status);
    const j = await r.json();
    const ok = COMPANIES.some((c) => j.quotes[c] && j.quotes[c].ok);
    if (!ok) throw new Error(COMPANIES.map((c) => j.quotes[c] && j.quotes[c].error).filter(Boolean)[0] || "no quotes");
    S.quotes = j.quotes; S.quotesAt = j.fetchedAt; S.quotesError = null;
  } catch (e) {
    S.quotes = null; S.quotesError = String(e.message || e);
  }
  renderLive();
}

// ---------- snapshot ----------
function renderKpis() {
  const fy = endYear(), prevFy = S.to > 0 ? YEARS[S.to - 1] : null;
  $("#snap-sub").textContent = `Total revenue (operating revenue plus other income), EBIT and profit after tax in ₹ crore for ${fy}` + (prevFy ? `, with the change from ${prevFy}.` : " (no earlier year to compare with).") + (prevFy === "FY25" ? " GCPL's FY25 base is as originally reported, before the company restated it." : "");
  const box = $("#kpis");
  box.replaceChildren();
  for (const [title, field] of [["Total revenue", "revenue"], ["EBIT (operating profit)", "ebit"], ["Profit after tax", "pat"]]) {
    const k = el("div", "kpi");
    k.append(el("h3", null, title), el("small", null, prevFy ? `₹ crore, ${fy} vs ${prevFy}` : `₹ crore, ${fy}`));
    for (const co of COMPANIES) {
      const row = el("div", "krow");
      const sw = el("i", "sw " + cls(co));
      const v = cur[co][fy][field];
      row.append(sw, el("span", "co", co), el("b", "big", isFinite(v) ? v.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "n/m"));
      if (prevFy) {
        const g = growth(v, cur[co][prevFy][field]);
        const c = el("span", "chg " + (g == null ? "" : g >= 0 ? "up" : "down"), g == null ? "" : `${g > 0 ? "+" : ""}${g.toFixed(1)}%`);
        row.append(c);
      }
      k.append(row);
    }
    box.append(k);
  }
}

// ---------- scoreboard ----------
function visible(m) {
  if (S.family !== "All" && m.family !== S.family) return false;
  const q = S.q.trim().toLowerCase();
  return !q || m.name.toLowerCase().includes(q) || m.definition.toLowerCase().includes(q);
}
function renderScore() {
  const fy = endYear();
  const rows = leaders(fy).filter((r) => visible(r.m));
  $("#score-sub").textContent = `${fy} values side by side. The leader is whoever is better on that ratio's direction (higher or lower). Valuation ratios are context, so no leader is called.`;
  const tb = $("#score-body");
  tb.replaceChildren();
  if (!rows.length) {
    const tr = el("tr"); const td = el("td", "empty", "No ratios match the current filter."); td.colSpan = 6; tr.append(td); tb.append(tr); return;
  }
  for (const { m, g, k, leader } of rows) {
    const tr = el("tr");
    tr.append(el("td", "cat", m.family), el("td", null, m.name),
      el("td", "n" + (leader === "GCPL" ? " win" : ""), fmt(g, m.unit)),
      el("td", "n" + (leader === "Marico" ? " win" : ""), fmt(k, m.unit)),
      el("td", null, m.better === "higher" ? "Higher" : m.better === "lower" ? "Lower" : "Context only"));
    const ld = el("td", null, leader || "—");
    if (leader) ld.prepend(el("i", "dot " + cls(leader)), "");
    if (leader) { ld.firstChild.style.background = colorVar(leader); }
    tr.append(ld);
    tb.append(tr);
  }
}

// ---------- DuPont ----------
function renderDupont() {
  const fy = endYear();
  const d = Object.fromEntries(COMPANIES.map((co) => [co, dupont(cur[co][fy])]));
  const f = (v, u) => fmt(fin(v), u);
  const ratio = (a, b2) => (fin(a) != null && fin(b2) ? (a / b2).toFixed(2) + "x" : "n/m");
  $("#dup-sub").textContent = `${fy} return on equity split into net margin × asset turnover × equity multiplier. It shows whether a gap in ROE comes from margin, from how hard assets work, or from leverage.`;
  const tb = $("#dup-body");
  tb.replaceChildren();
  for (const co of ["Marico", "GCPL"]) {
    const tr = el("tr");
    const first = el("td", null, co); first.prepend(el("i", "dot " + cls(co)), ""); first.firstChild.style.background = colorVar(co);
    tr.append(first, el("td", "n", f(d[co].margin, "%")), el("td", "n", f(d[co].turnover, "x")), el("td", "n", f(d[co].multiplier, "x")), el("td", "n", f(d[co].roe, "%")));
    tb.append(tr);
  }
  const tr = el("tr");
  tr.append(el("td", null, "Marico ÷ GCPL"), el("td", "n", ratio(d.Marico.margin, d.GCPL.margin)), el("td", "n", ratio(d.Marico.turnover, d.GCPL.turnover)), el("td", "n", ratio(d.Marico.multiplier, d.GCPL.multiplier)), el("td", "n win", ratio(d.Marico.roe, d.GCPL.roe)));
  tb.append(tr);
}

// ---------- charts ----------
function niceScale(lo, hi, n = 4) {
  if (hi - lo < 1e-9) hi = lo + 1;
  const step0 = (hi - lo) / n, mag = Math.pow(10, Math.floor(Math.log10(step0))), norm = step0 / mag;
  const step = (norm < 1.5 ? 1 : norm < 3 ? 2 : norm < 7 ? 5 : 10) * mag;
  const a = Math.floor(lo / step) * step, c = Math.ceil(hi / step) * step, ticks = [];
  for (let v = a; v <= c + step * 1e-6; v += step) ticks.push(+v.toFixed(10));
  return { lo: a, hi: c, ticks, step };
}

function buildCard(m) {
  const ys = yearsInRange();
  const card = el("article", "card");
  card.id = "chart-" + m.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  card.append(el("h3", null, m.name), el("p", "def", m.definition));
  const chips = el("div", "chips");
  const endFy = endYear();
  for (const co of COMPANIES) {
    if (!S.cos[co]) continue;
    const s = el("span"); const i = el("i", "sw " + cls(co)); i.style.marginRight = "6px";
    s.append(i, document.createTextNode(`${co} ${endFy}`), el("b", null, fmt(R[co][endFy][m.name], m.unit)));
    chips.append(s);
  }
  card.append(chips);
  const plot = el("div", "plot");
  card.append(plot);
  drawChart(plot, m, ys);
  return card;
}

function drawChart(box, m, ys) {
  const cos = COMPANIES.filter((c) => S.cos[c]);
  const series = cos.map((co) => ys.map((y) => ({ y, v: R[co][y][m.name] })));
  const vals = series.flat().map((p) => p.v).filter((v) => v != null);
  const W = Math.max(240, box.clientWidth || 290), H = 170, mg = { t: 12, r: 14, b: 22, l: 46 };
  if (!vals.length) { box.append(el("p", "empty", "Not meaningful for the selected years.")); return; }
  const all = m.baseline != null ? vals.concat(m.baseline) : vals;
  const sc = niceScale(Math.min(0, ...all), Math.max(...all) * 1.08);
  const x = (i) => (ys.length === 1 ? (mg.l + W - mg.r) / 2 : mg.l + (i * (W - mg.l - mg.r)) / (ys.length - 1));
  const y = (v) => mg.t + (1 - (v - sc.lo) / (sc.hi - sc.lo)) * (H - mg.t - mg.b);
  const dp = sc.step < 0.1 ? 2 : sc.step < 1 ? 1 : 0;
  const tf = (v) => v.toFixed(dp) + (m.unit === "%" ? "%" : "");
  const root = svg("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${m.name}, ${ys[0]} to ${ys[ys.length - 1]}. ` + cos.map((co, i) => `${co} ${fmt(series[i][ys.length - 1].v, m.unit)}`).join(", ") });
  for (const t of sc.ticks) {
    root.append(svg("line", { x1: mg.l, x2: W - mg.r, y1: y(t), y2: y(t), stroke: "var(--grid)" }));
    const tx = svg("text", { x: mg.l - 8, y: y(t) + 4, "text-anchor": "end" }); tx.textContent = tf(t); root.append(tx);
  }
  ys.forEach((yr, i) => { const tx = svg("text", { x: x(i), y: H - 5, "text-anchor": "middle" }); tx.textContent = yr; root.append(tx); });
  if (m.baseline != null) root.append(svg("line", { x1: mg.l, x2: W - mg.r, y1: y(m.baseline), y2: y(m.baseline), stroke: "var(--ref)", "stroke-dasharray": "4 3" }));
  series.forEach((s, si) => {
    let d = "", pen = false;
    s.forEach((p, i) => { if (p.v == null) { pen = false; return; } d += `${pen ? "L" : "M"}${x(i).toFixed(1)},${y(p.v).toFixed(1)}`; pen = true; });
    root.append(svg("path", { d, fill: "none", "stroke-width": 2, stroke: colorVar(cos[si]) }));
    s.forEach((p, i) => { if (p.v != null) root.append(svg("circle", { cx: x(i), cy: y(p.v), r: 3.5, fill: colorVar(cos[si]) })); });
  });
  const guide = svg("line", { y1: mg.t, y2: H - mg.b, stroke: "var(--axis)", style: "display:none" });
  root.append(guide);
  const tip = el("div", "tip"); tip.style.display = "none";
  const show = (ev) => {
    const r = box.getBoundingClientRect(), px = ev.clientX - r.left;
    let best = 0, bd = 1e9;
    ys.forEach((_, i) => { const dd = Math.abs(x(i) * (r.width / W) - px); if (dd < bd) { bd = dd; best = i; } });
    const xx = x(best);
    guide.setAttribute("x1", xx); guide.setAttribute("x2", xx); guide.style.display = "";
    tip.replaceChildren(el("b", null, ys[best]));
    cos.forEach((co, si) => {
      const line = el("div"); const dt = el("i", "dot"); dt.style.background = colorVar(co);
      line.append(dt, document.createTextNode(`${co} ${fmt(series[si][best].v, m.unit)}`)); tip.append(line);
    });
    tip.style.display = "block";
    const left = Math.min(Math.max(0, xx * (r.width / W) - tip.offsetWidth / 2), r.width - tip.offsetWidth);
    tip.style.left = left + "px";
  };
  const hide = () => { guide.style.display = "none"; tip.style.display = "none"; };
  const hit = svg("rect", { x: mg.l - 10, y: 0, width: W - mg.l - mg.r + 20, height: H, fill: "transparent" });
  hit.addEventListener("pointermove", show); hit.addEventListener("pointerdown", show); hit.addEventListener("pointerleave", hide);
  root.append(hit);
  box.replaceChildren(root, tip);
}

function renderFamilies() {
  const host = $("#families");
  host.replaceChildren();
  let any = false;
  for (const fam of FAMILIES) {
    const ms = META.filter((m) => m.family === fam && visible(m));
    if (!ms.length) continue;
    any = true;
    const sec = el("section", "family"); sec.id = fam.toLowerCase();
    sec.append(el("h2", null, fam), el("p", "sub", FAMILY_BLURB[fam]));
    const grid = el("div", "grid");
    sec.append(grid);
    host.append(sec);
    for (const m of ms) grid.append(buildCard(m));
  }
  if (!any) host.append(el("p", "empty", "No ratios match the current filter."));
}
const FAMILY_BLURB = {
  Liquidity: "Can the company pay its short-term bills? Higher means more cushion. The dashed line marks 1.0x, where the measure just covers current liabilities.",
  Solvency: "How much leverage sits behind the business, and do profits cover the interest bill? Lower debt to equity and a lower equity multiplier are safer; higher interest coverage is safer.",
  Efficiency: "How hard the assets work: how quickly customers pay, and how much revenue each rupee of fixed or total assets produces. Fewer days to collect is better; higher turnover is better.",
  Profitability: "How much of each rupee of revenue, equity and assets turns into profit. GCPL's FY24 carries a large one-off exceptional item, which is why its FY24 margins and returns dip.",
  Valuation: "What the market pays for earnings and sales, using 31 March closing prices. This is context, not a scorecard. A gap in a line means the ratio is not meaningful, for example when earnings per share is negative.",
};

// ---------- inputs editor ----------
function buildInputs() {
  const tbl = $("#inputs-table");
  tbl.replaceChildren();
  const co = S.tab;
  const head = el("tr"); head.append(el("th", null, "Line item"));
  for (const fy of YEARS) head.append(el("th", "n", fy));
  const thead = el("thead"); thead.append(head); tbl.append(thead);
  const body = el("tbody");
  for (const [group, fields] of INPUT_GROUPS) {
    const g = el("tr", "group"); const gt = el("td", null, group); gt.colSpan = YEARS.length + 1; g.append(gt); body.append(g);
    for (const [key, label] of fields) {
      const tr = el("tr"); tr.append(el("td", "lbl", label));
      for (const fy of YEARS) {
        const td = el("td", "n");
        const inp = el("input"); inp.type = "number"; inp.step = "any"; inp.inputMode = "decimal";
        inp.setAttribute("aria-label", `${co} ${label} ${fy}`);
        const v = cur[co][fy][key];
        inp.value = v == null || !isFinite(v) ? "" : String(v);
        if (cur[co][fy][key] !== base[co][fy][key]) inp.classList.add("edited");
        inp.addEventListener("input", () => {
          const raw = inp.value.trim();
          cur[co][fy][key] = raw === "" ? NaN : Number(raw);
          inp.classList.toggle("edited", cur[co][fy][key] !== base[co][fy][key]);
          scheduleRender();
        });
        td.append(inp); tr.append(td);
      }
      body.append(tr);
    }
  }
  const chk = el("tr", "group"); const ct = el("td", null, "Check"); ct.colSpan = YEARS.length + 1; chk.append(ct); body.append(chk);
  const gapRow = el("tr"); gapRow.id = "gap-row"; gapRow.append(el("td", "lbl", "Assets − (equity + liabilities)"));
  for (const fy of YEARS) { const td = el("td", "n"); td.dataset.fy = fy; gapRow.append(td); }
  body.append(gapRow);
  tbl.append(body);
  updateGap();
}

function updateGap() {
  const co = S.tab;
  let bad = 0;
  document.querySelectorAll("#gap-row td[data-fy]").forEach((td) => {
    const gap = balanceGap(cur[co][td.dataset.fy]);
    const ok = isFinite(gap) && Math.abs(gap) < 0.5;
    td.className = "n " + (ok ? "gap-ok" : "gap-bad");
    td.textContent = isFinite(gap) ? gap.toFixed(2) : "n/m";
    if (!ok) bad++;
  });
  $("#inputs-note").textContent = bad
    ? `The balance sheet no longer balances in ${bad} year${bad > 1 ? "s" : ""} (assets differ from equity plus liabilities). Ratios still calculate, but check the edit.`
    : "The balance sheet balances in every year: assets equal equity plus liabilities.";
}

// ---------- render orchestration ----------
let pending = false;
function scheduleRender() {
  if (pending) return;
  pending = true;
  requestAnimationFrame(() => { pending = false; renderAll(false); });
}
function renderAll(rebuildInputs = true) {
  recompute();
  renderLede(); renderLive(); renderKpis(); renderScore(); renderDupont(); renderFamilies();
  if (rebuildInputs) buildInputs(); else updateGap();
  const n = countEdits();
  $("#reset").disabled = n === 0;
  $("#reset").textContent = n ? `Reset inputs (${n} edited)` : "Reset inputs";
  saveEdits();
}

function exportCsv() {
  const lines = ["company,fy,family,ratio,value,unit"];
  for (const co of COMPANIES) for (const fy of YEARS) for (const m of META) {
    const v = R[co][fy][m.name];
    lines.push([co, fy, m.family, `"${m.name}"`, v == null ? "" : v.toFixed(4), m.unit].join(","));
  }
  const url = URL.createObjectURL(new Blob([lines.join("\n") + "\n"], { type: "text/csv" }));
  const a = el("a"); a.href = url; a.download = "gcpl-marico-ratios.csv"; document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
}

// ---------- boot ----------
async function init() {
  try {
    const r = await fetch("data/inputs.json");
    if (!r.ok) throw new Error("HTTP " + r.status);
    base = (await r.json()).companies;
  } catch (e) {
    $("#lede").textContent = "Could not load data/inputs.json. If you opened this file directly, serve the folder instead (for example: npx serve public).";
    return;
  }
  cur = JSON.parse(JSON.stringify(base));
  const edits = loadEdits();
  for (const key in edits) { const [co, fy, f] = key.split("|"); if (cur[co] && cur[co][fy] && f in cur[co][fy]) cur[co][fy][f] = edits[key] === null ? NaN : edits[key]; }

  for (const sel of ["#from", "#to"]) for (const y of YEARS) $(sel).append(new Option(y, y));
  $("#from").value = YEARS[S.from]; $("#to").value = YEARS[S.to];
  $("#family").append(new Option("All families", "All")); for (const f of FAMILIES) $("#family").append(new Option(f, f));

  $("#from").addEventListener("change", (e) => { S.from = YEARS.indexOf(e.target.value); if (S.from > S.to) { S.to = S.from; $("#to").value = YEARS[S.to]; } renderAll(false); });
  $("#to").addEventListener("change", (e) => { S.to = YEARS.indexOf(e.target.value); if (S.to < S.from) { S.from = S.to; $("#from").value = YEARS[S.from]; } renderAll(false); });
  for (const co of COMPANIES) $("#co-" + co).addEventListener("change", (e) => {
    S.cos[co] = e.target.checked;
    if (!COMPANIES.some((c) => S.cos[c])) { S.cos[co] = true; e.target.checked = true; } // keep at least one
    renderAll(false);
  });
  $("#family").addEventListener("change", (e) => { S.family = e.target.value; renderAll(false); });
  $("#search").addEventListener("input", (e) => { S.q = e.target.value; renderAll(false); });
  $("#reset").addEventListener("click", () => { cur = JSON.parse(JSON.stringify(base)); renderAll(true); });
  $("#export").addEventListener("click", exportCsv);
  document.querySelectorAll(".tabs button").forEach((btn) => btn.addEventListener("click", () => {
    S.tab = btn.dataset.co;
    document.querySelectorAll(".tabs button").forEach((x) => x.setAttribute("aria-selected", String(x === btn)));
    buildInputs();
  }));
  let rz; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => renderAll(false), 150); });

  renderAll(true);
  pollQuotes();
  setInterval(pollQuotes, 30000);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") pollQuotes(); });
}
init();
