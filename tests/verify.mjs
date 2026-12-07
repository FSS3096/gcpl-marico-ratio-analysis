// Recomputes every ratio from inputs.json and compares with the Excel model's values.
import { readFileSync } from "node:fs";
import { computeRatios, META, YEARS, COMPANIES } from "../public/ratios.js";

const inputs = JSON.parse(readFileSync(new URL("../public/data/inputs.json", import.meta.url)));
const rows = readFileSync(new URL("../data/expected-ratios.csv", import.meta.url), "utf8").trim().split("\n").slice(1);
let checked = 0, bad = 0;
for (const line of rows) {
  const [co, fy, , ratio, value] = line.split(",");
  const got = computeRatios(inputs.companies[co][fy])[ratio];
  const want = value === "" ? null : Number(value);
  const ok = want === null ? got === null : got !== null && Math.abs(got - want) < 5e-4 * Math.max(1, Math.abs(want));
  checked++;
  if (!ok) { bad++; console.log("MISMATCH", co, fy, ratio, "expected", want, "got", got); }
}
const expected = COMPANIES.length * YEARS.length * META.length;
if (checked !== expected) { console.log(`expected ${expected} rows, found ${checked}`); bad++; }
console.log(`${checked} ratios checked against the workbook, ${bad} mismatches`);
process.exit(bad ? 1 : 0);
