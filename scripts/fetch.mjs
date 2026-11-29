// Download the UN DESA International Migrant Stock 2024 files this dataset is built from into archive/, unchanged.
//   node scripts/fetch.mjs        (no dependencies; Node 18+)
//
// Source: United Nations, Department of Economic and Social Affairs (UN DESA), Population Division,
// International Migrant Stock 2024, keyless .xlsx downloads linked from
// https://www.un.org/development/desa/pd/content/international-migrant-stock
//
// Frozen snapshot: the series is revised every few years (the data page lists 2017, 2019, 2020 and 2024 editions).
// On a new edition, change the file names here, rebuild and rewrite the README.

import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ARCHIVE = join(dirname(fileURLToPath(import.meta.url)), "..", "archive");
const UA = "datahub-commons-refresh/1.0 (+https://github.com/datasets; hello@datahub.io)";
const FILES_BASE = "https://www.un.org/development/desa/pd/sites/www.un.org.development.desa.pd/files/";

export const FILES = [
  ["undesa_pd_2024_ims_stock_by_sex_and_destination.xlsx", FILES_BASE + "undesa_pd_2024_ims_stock_by_sex_and_destination.xlsx"],
  ["undesa_pd_2024_ims_stock_by_sex_and_origin.xlsx", FILES_BASE + "undesa_pd_2024_ims_stock_by_sex_and_origin.xlsx"],
  ["undesa_pd_2024_ims_stock_by_sex_destination_and_origin.xlsx", FILES_BASE + "undesa_pd_2024_ims_stock_by_sex_destination_and_origin.xlsx"],
  ["undesa_pd_2025_intlmigstock_2024_key_facts_and_figures_advance-unedited.pdf", FILES_BASE + "undesa_pd_2025_intlmigstock_2024_key_facts_and_figures_advance-unedited.pdf"],
  // Data page and UN site terms, archived for provenance (licence and terms).
  ["international-migrant-stock.html", "https://www.un.org/development/desa/pd/content/international-migrant-stock"],
  ["un-terms-of-use.html", "https://www.un.org/en/about-us/terms-of-use"],
];

const out = { retrieved: new Date().toISOString().slice(0, 10), userAgent: UA, files: [] };
for (const [name, url] of FILES) {
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`${name}: HTTP ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  writeFileSync(join(ARCHIVE, name), buf);
  const sha256 = createHash("sha256").update(buf).digest("hex");
  const lastModified = res.headers.get("last-modified");
  out.files.push({ name, url, bytes: buf.length, sha256, lastModified });
  console.log(`${name}  ${buf.length} bytes  last-modified ${lastModified}  sha256 ${sha256}`);
}
writeFileSync(join(ARCHIVE, "sources.json"), JSON.stringify(out, null, 2) + "\n");
