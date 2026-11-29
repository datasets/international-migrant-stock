// Build the tidy CSVs in data/ from the UN DESA International Migrant Stock 2024 workbooks in archive/.
//   node scripts/build.mjs        (no dependencies; Node 18+)
//
// Inputs (archive/, fetched by scripts/fetch.mjs):
//   undesa_pd_2024_ims_stock_by_sex_and_destination.xlsx         Table 1 (migrants by sex), Table 2 (population,
//                                                                thousands), Table 3 (migrants as % of population),
//                                                                Migrant notes (country footnotes)
//   undesa_pd_2024_ims_stock_by_sex_and_origin.xlsx              Table 1 (migrants by sex and origin)
//   undesa_pd_2024_ims_stock_by_sex_destination_and_origin.xlsx  Table 1 (migrants by sex, destination and origin)
// Outputs (data/):
//   by-destination.csv, by-origin.csv, destination-origin.csv
// The build stops with an error if any consistency check fails (see the checks at the end).

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { readSheet } from "./xlsx.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const A = (f) => join(ROOT, "archive", f);
const DEST = A("undesa_pd_2024_ims_stock_by_sex_and_destination.xlsx");
const ORIG = A("undesa_pd_2024_ims_stock_by_sex_and_origin.xlsx");
const OD = A("undesa_pd_2024_ims_stock_by_sex_destination_and_origin.xlsx");
const YEARS = [1990, 1995, 2000, 2005, 2010, 2015, 2020, 2024];
const HEADER_ROW = 10; // 0-based row of the column headers in every data table

const fail = [];
const check = (ok, msg) => { if (!ok) fail.push(msg); };

// --- Location classification -------------------------------------------------------------------
// UN location codes below 900 are countries and areas (M49). 2003 is "OTHER" (origin only).
// Codes 900 and above are the world and the UN's aggregates; their type follows the UN's own grouping
// (Population notes a-k in the destination workbook).
const AGG_TYPE = new Map();
const setType = (type, codes) => codes.forEach((c) => AGG_TYPE.set(c, type));
setType("World", [900]);
setType("SDG region", [1829, 1830, 1831, 1832, 1833, 1834, 1835, 1836]);
setType("Development group", [901, 902, 941, 934, 948]);
setType("Special group", [1636, 1637]);
setType("Income group", [1500, 1501, 1502, 1503, 1517, 1518, 1859, 5503, 5504]);
setType("Geographic region", [903, 935, 908, 904, 905, 909]);
setType("Subregion", [910, 911, 912, 913, 914, 5500, 906, 5501, 920, 922, 923, 924, 925, 926, 915, 916, 931, 927, 928, 954, 957]);
function locType(code) {
  if (code === 2003) return "Other";
  if (code < 900) return "Country/Area";
  const t = AGG_TYPE.get(code);
  if (!t) throw new Error(`Unclassified aggregate code ${code}`);
  return t;
}
// The six geographic regions are written in capitals in the source; write them in the UN's usual case.
const REGION_NAMES = { 903: "Africa", 935: "Asia", 908: "Europe", 904: "Latin America and the Caribbean", 905: "Northern America", 909: "Oceania", 2003: "Other" };
// Names carry a trailing "*" in the source ("* For country notes, please refer to Notes"); drop it.
const cleanName = (code, name) => REGION_NAMES[code] ?? String(name).trim().replace(/\*$/, "").trim();
// Some footnotes are double-encoded UTF-8 in the source ("RÃ©union"); repair them.
const fixMojibake = (s) => (/Ã/.test(s) ? Buffer.from(s, "latin1").toString("utf8") : s);

// Data type codes (Migrant notes): B foreign-born, C foreign citizens, R refugees added, I imputed.
function basis(dataType) {
  const t = new Set(String(dataType).trim().split(/\s+/).filter(Boolean));
  const parts = [];
  if (t.has("B")) parts.push("foreign-born");
  if (t.has("C")) parts.push("foreign citizens");
  if (t.has("I")) parts.push("imputed");
  return { basis: parts.join(" + "), refugees: t.size ? t.has("R") : null };
}

// --- Helpers -----------------------------------------------------------------------------------
function dataRows(file, sheet, minCols) {
  const rows = readSheet(file, sheet);
  return { header: rows[HEADER_ROW], rows: rows.slice(HEADER_ROW + 1).filter((r) => r.length >= minCols && typeof r[0] === "number") };
}
function yearCols(header, from) {
  // Three blocks of eight years: both sexes, males, females.
  const got = header.slice(from, from + 24).map(Number);
  const want = [...YEARS, ...YEARS, ...YEARS];
  check(JSON.stringify(got) === JSON.stringify(want), `year columns at ${from}: ${got}`);
}
const num = (v) => (v === "" || v === undefined ? null : v);
function csvCell(v) {
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "true" : "false";
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function writeCsv(name, cols, rows) {
  const out = [cols.join(",")];
  for (const r of rows) out.push(cols.map((c) => csvCell(r[c])).join(","));
  mkdirSync(join(ROOT, "data"), { recursive: true });
  writeFileSync(join(ROOT, "data", name), out.join("\n") + "\n");
  console.log(`data/${name}: ${rows.length} rows`);
}

// --- Destination -------------------------------------------------------------------------------
const notesRows = readSheet(DEST, "Migrant notes");
const NOTES = new Map(notesRows.filter((r) => typeof r[0] === "number").map((r) => [r[0], fixMojibake(String(r[1]).replace(/\s+/g, " ").trim())]));

const t1 = dataRows(DEST, "Table 1", 29);
check(t1.header[4] === "Location code" && t1.header[3] === "Data type", "destination Table 1 header");
yearCols(t1.header, 5);
const t2 = dataRows(DEST, "Table 2", 28);
yearCols(t2.header, 4);
const t3 = dataRows(DEST, "Table 3", 29);
yearCols(t3.header, 5);
const t2ByIndex = new Map(t2.rows.map((r) => [r[0], r]));
const t3ByIndex = new Map(t3.rows.map((r) => [r[0], r]));

const LOC = new Map(); // code -> { name, type }
const byDest = [];
const noData = [];
const noDataCodes = new Set();
for (const r of t1.rows) {
  const [idx, rawName, coverage, dataType, code] = r;
  const name = cleanName(code, rawName);
  const type = locType(code);
  const isAgg = type !== "Country/Area";
  if (!LOC.has(code)) LOC.set(code, { name, type });
  const p = t2ByIndex.get(idx), s = t3ByIndex.get(idx);
  check(p && String(p[1]).trim() === String(rawName).trim(), `Table 2 row ${idx} name ${p && p[1]} != ${rawName}`);
  check(s && s[4] === code, `Table 3 row ${idx} code`);
  const b = isAgg ? { basis: "", refugees: null } : basis(dataType);
  const note = coverage === "" ? "" : NOTES.get(coverage);
  check(coverage === "" || note, `missing note ${coverage}`);
  const vals = r.slice(5, 29);
  if (vals.every((v) => v === "")) { noData.push(name); noDataCodes.add(code); continue; }
  YEARS.forEach((year, i) => {
    const total = num(r[5 + i]), male = num(r[13 + i]), female = num(r[21 + i]);
    const popK = num(p[4 + i]);
    const pct = num(s[5 + i]);
    byDest.push({
      location_code: code, location: name, loc_type: type, is_aggregate: isAgg, year,
      migrants: total, migrants_male: male, migrants_female: female,
      population: popK === null ? null : Math.round(popK * 1000),
      migrants_pct_population: pct === null ? null : Math.round(pct * 1000) / 1000,
      estimate_basis: b.basis, refugees_added: b.refugees, data_type_code: isAgg ? "" : String(dataType).trim(), un_note: note,
    });
    check(total !== null && male !== null && female !== null, `${name} ${year}: missing migrant value`);
    if (total !== null && male !== null && female !== null) check(Math.abs(male + female - total) <= 1, `${name} ${year}: male+female ${male + female} != ${total}`);
    if (total !== null && popK) check(Math.abs((100 * total) / (popK * 1000) - pct) < 0.01, `${name} ${year}: pct ${pct} vs ${(100 * total) / (popK * 1000)}`);
  });
}

// --- Origin ------------------------------------------------------------------------------------
const o1 = dataRows(ORIG, "Table 1", 29);
check(o1.header[4] === "Location code", "origin Table 1 header");
yearCols(o1.header, 5);
const byOrig = [];
for (const r of o1.rows) {
  const code = r[4];
  const name = cleanName(code, r[1]);
  const type = locType(code);
  if (!LOC.has(code)) LOC.set(code, { name, type });
  check(LOC.get(code).name === name, `origin name ${name} != ${LOC.get(code).name}`);
  if (r.slice(5, 29).every((v) => v === "")) continue;
  YEARS.forEach((year, i) => {
    const total = num(r[5 + i]), male = num(r[13 + i]), female = num(r[21 + i]);
    byOrig.push({ location_code: code, location: name, loc_type: type, is_aggregate: !["Country/Area", "Other"].includes(type), year, migrants: total, migrants_male: male, migrants_female: female });
    check(total !== null && Math.abs(male + female - total) <= 1, `origin ${name} ${year}: male+female`);
  });
}

// --- Destination x origin ----------------------------------------------------------------------
const d1 = dataRows(OD, "Table 1", 31);
check(d1.header[4] === "Location code of destination" && d1.header[6] === "Location code of origin", "OD header");
yearCols(d1.header, 7);
const od = [];
const odEmpty = [];
for (const r of d1.rows) {
  const dc = r[4], oc = r[6];
  if (noDataCodes.has(dc) || noDataCodes.has(oc)) continue; // places with no estimates are left out of every table
  const dt = locType(dc), ot = locType(oc);
  check(LOC.has(dc) && LOC.has(oc), `OD unknown code ${dc} or ${oc}`);
  YEARS.forEach((year, i) => {
    const total = num(r[7 + i]), male = num(r[15 + i]), female = num(r[23 + i]);
    if (total === null && male === null && female === null) return;
    if (total === null || male === null || female === null) odEmpty.push(`${LOC.get(dc).name} <- ${LOC.get(oc).name} ${year}`);
    od.push({
      year, destination_code: dc, destination: LOC.get(dc).name, destination_is_aggregate: dt !== "Country/Area",
      origin_code: oc, origin: LOC.get(oc).name, origin_is_aggregate: !["Country/Area", "Other"].includes(ot),
      migrants: total, migrants_male: male, migrants_female: female,
    });
  });
}

// --- Cross-table checks ------------------------------------------------------------------------
const key = (a, b, y) => `${a}|${b}|${y}`;
const odMap = new Map(od.map((r) => [key(r.destination_code, r.origin_code, r.year), r.migrants]));
for (const r of byDest) check(r.migrants === null || odMap.get(key(r.location_code, 900, r.year)) === r.migrants, `OD dest total ${r.location} ${r.year}`);
for (const r of byOrig) check(odMap.get(key(900, r.location_code, r.year)) === r.migrants, `OD origin total ${r.location} ${r.year}`);
// Country rows add up to the world total (destination and origin), allowing for source rounding.
for (const year of YEARS) {
  const world = byDest.find((r) => r.location_code === 900 && r.year === year).migrants;
  const sumD = byDest.filter((r) => r.year === year && !r.is_aggregate).reduce((s, r) => s + r.migrants, 0);
  const sumO = byOrig.filter((r) => r.year === year && !r.is_aggregate).reduce((s, r) => s + r.migrants, 0);
  check(Math.abs(sumD - world) <= 300, `${year}: countries of destination sum ${sumD} vs world ${world}`);
  check(Math.abs(sumO - world) <= 300, `${year}: countries of origin (with Other) sum ${sumO} vs world ${world}`);
}

const DEST_COLS = ["location_code", "location", "loc_type", "is_aggregate", "year", "migrants", "migrants_male", "migrants_female", "population", "migrants_pct_population", "estimate_basis", "refugees_added", "data_type_code", "un_note"];
const ORIG_COLS = ["location_code", "location", "loc_type", "is_aggregate", "year", "migrants", "migrants_male", "migrants_female"];
const OD_COLS = ["year", "destination_code", "destination", "destination_is_aggregate", "origin_code", "origin", "origin_is_aggregate", "migrants", "migrants_male", "migrants_female"];

if (fail.length) {
  console.error(`${fail.length} check(s) failed:\n` + fail.slice(0, 40).join("\n"));
  process.exit(1);
}
writeCsv("by-destination.csv", DEST_COLS, byDest);
writeCsv("by-origin.csv", ORIG_COLS, byOrig);
writeCsv("destination-origin.csv", OD_COLS, od);
const countries = [...LOC.values()].filter((l) => l.type === "Country/Area").length;
console.log(`countries and areas: ${countries}; with no estimates (left out): ${noData.join(", ")}`);
console.log(`destination-origin cells with a missing sex split: ${odEmpty.length ? odEmpty.join("; ") : "none"}`);
