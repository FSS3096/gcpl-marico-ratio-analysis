#!/usr/bin/env python3
"""Read the Excel model and write public/data/inputs.json.

Usage: python scripts/build_data.py [workbook.xlsx] [out.json]

Only raw statement inputs are exported. Every ratio is recomputed in the
browser (public/ratios.js) so users can edit inputs and see results update.
The workbook must have cached values (save it from Excel once after editing).
"""
import json, sys, datetime
import openpyxl

SRC = sys.argv[1] if len(sys.argv) > 1 else "data/GCPL-Marico-Ratio-Model.xlsx"
OUT = sys.argv[2] if len(sys.argv) > 2 else "public/data/inputs.json"
YEARS = ["FY26", "FY25", "FY24", "FY23", "FY22"]  # workbook column order

# (sheet, first data column, {field: row})
LAYOUT = {
    "GCPL": {
        "bs": ("GCPL - Balance Sheet", 3, {"ppe": 6, "receivables": 14, "cash": 15, "current_assets": 17,
               "total_assets": 19, "share_capital": 22, "total_equity": 24, "current_liabilities": 31, "total_liabilities": 33}),
        "is": ("GCPL - Income Statement", 4, {"revenue": 7, "gross_profit": 12, "ebit": 20, "finance_cost": 22, "pat": 26}),
        "val": {"face_value": 6, "close_price": 17},
    },
    "Marico": {
        "bs": ("Marico - Balance Sheet", 3, {"ppe": 7, "receivables": 15, "cash": 16, "current_assets": 18,
               "total_assets": 20, "share_capital": 23, "total_equity": 25, "current_liabilities": 32, "total_liabilities": 34}),
        "is": ("Marico - Income Statement", 4, {"revenue": 7, "gross_profit": 12, "ebit": 19, "finance_cost": 21, "pat": 25}),
        "val": {"face_value": 7, "close_price": 18},
    },
}

# Ratio-sheet locations (sheet, GCPL row, Marico row, ratio name, multiply by). Columns C..G = FY26..FY22.
RATIO_ROWS = [
    ("Liquidity Ratios", 7, 8, "Current ratio", 1), ("Liquidity Ratios", 24, 25, "Quick ratio", 1), ("Liquidity Ratios", 41, 42, "Cash ratio", 1),
    ("Solvency Ratios", 7, 8, "Interest coverage", 1), ("Solvency Ratios", 24, 25, "Debt to equity", 1), ("Solvency Ratios", 41, 42, "Asset to equity multiplier", 1),
    ("Efficiency Ratios", 7, 8, "Receivable turnover", 1), ("Efficiency Ratios", 24, 25, "Days sales outstanding", 1),
    ("Efficiency Ratios", 41, 42, "Fixed asset turnover", 1), ("Efficiency Ratios", 58, 59, "Total asset turnover", 1),
    ("Profitability Ratios", 7, 8, "Gross profit margin", 100), ("Profitability Ratios", 24, 25, "EBIT margin", 100),
    ("Profitability Ratios", 41, 42, "Net profit margin", 100), ("Profitability Ratios", 58, 59, "Return on equity", 100),
    ("Profitability Ratios", 75, 76, "Return on capital employed", 100), ("Profitability Ratios", 92, 93, "Return on assets", 100),
    ("Valuation Ratios", 29, 30, "Earnings per share", 1), ("Valuation Ratios", 46, 47, "Price to earnings", 1), ("Valuation Ratios", 63, 64, "Price to sales", 1),
]
FAMILY = {"Liquidity Ratios": "Liquidity", "Solvency Ratios": "Solvency", "Efficiency Ratios": "Efficiency", "Profitability Ratios": "Profitability", "Valuation Ratios": "Valuation"}

def write_expected(wb, path):
    """Workbook's own ratio values, used by tests/verify.mjs to check the browser engine."""
    lines = ["company,fy,category,ratio,value"]
    for sheet, rg, rm, name, mult in RATIO_ROWS:
        ws = wb[sheet]
        for co, row in (("GCPL", rg), ("Marico", rm)):
            for i, fy in enumerate(YEARS):
                v = ws.cell(row, 3 + i).value
                cell = f"{v * mult:.4f}" if isinstance(v, (int, float)) else ""
                lines.append(f"{co},{fy},{FAMILY[sheet]},{name},{cell}")
    with open(path, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

def main():
    wb = openpyxl.load_workbook(SRC, data_only=True)
    out = {"generated": datetime.date.today().isoformat(), "source": SRC.split("/")[-1],
           "years": list(reversed(YEARS)), "units": "INR crore except prices and face value (INR)", "companies": {}}
    val = wb["Valuation Ratios"]
    for co, lay in LAYOUT.items():
        rows = {}
        for i, fy in enumerate(YEARS):
            d = {}
            for key in ("bs", "is"):
                sheet, c0, fields = lay[key]
                ws = wb[sheet]
                for field, r in fields.items():
                    v = ws.cell(r, c0 + i).value
                    if not isinstance(v, (int, float)):
                        sys.exit(f"{co} {fy} {field}: expected a number in {sheet} row {r}, got {v!r} (re-save the workbook in Excel so formulas have cached values)")
                    d[field] = round(float(v), 4)
            d["face_value"] = float(val.cell(lay["val"]["face_value"], 3).value)
            price = val.cell(lay["val"]["close_price"], 3 + i).value
            d["close_price"] = float(price) if isinstance(price, (int, float)) else None
            rows[fy] = d
        out["companies"][co] = rows
    with open(OUT, "w", encoding="utf-8") as f:
        json.dump(out, f, indent=1, ensure_ascii=False)
        f.write("\n")
    write_expected(wb, "data/expected-ratios.csv")
    print(f"wrote {OUT}: {len(out['companies'])} companies x {len(YEARS)} years")

main()
