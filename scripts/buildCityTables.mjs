/**
 * Builds public/geo/cities-<cc>.json, one small offline city table per
 * supported non-US country, from GeoNames (CC BY 4.0, https://www.geonames.org).
 *
 * Usage:
 *   node scripts/buildCityTables.mjs <dir containing cities1000.txt and admin1CodesASCII.txt>
 *
 * Inputs are GeoNames' cities1000 dump (every place with 1,000+ people) and
 * its admin1 code list (province/state names). Download both from
 * https://download.geonames.org/export/dump/ and unzip cities1000.zip.
 *
 * Each row: [name, asciiName, region, lat, lon, population]. Same privacy
 * stance as us-zips.json: the app downloads the table and matches the
 * patient's text against it on the device; no geocoding service is called.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

// Every supported country except the US, which has its own ZIP table. Kept
// in step with src/data/countries.ts by the check below.
const COUNTRY_CODES = ['IE', 'GB', 'AU', 'NZ', 'DE', 'FR', 'ES', 'IT', 'NL', 'CA'];

const dir = process.argv[2];
if (!dir) {
  console.error('usage: node scripts/buildCityTables.mjs <geonames dir>');
  process.exit(1);
}

const countriesSource = readFileSync(new URL('../src/data/countries.ts', import.meta.url), 'utf8');
const declared = [...countriesSource.matchAll(/\['[^']+', '([A-Z]{2})'\]/g)].map((m) => m[1]).filter((c) => c !== 'US');
if (declared.sort().join() !== [...COUNTRY_CODES].sort().join()) {
  console.error(`countries.ts lists ${declared.join(',')}, this script builds ${COUNTRY_CODES.join(',')}`);
  process.exit(1);
}

const regions = new Map();
for (const line of readFileSync(join(dir, 'admin1CodesASCII.txt'), 'utf8').split('\n')) {
  const [code, name] = line.split('\t');
  if (code && name) regions.set(code, name);
}

const rows = new Map(COUNTRY_CODES.map((cc) => [cc, []]));
for (const line of readFileSync(join(dir, 'cities1000.txt'), 'utf8').split('\n')) {
  const f = line.split('\t');
  if (f.length < 15) continue;
  const [, name, asciiName, , lat, lon, featureClass, , cc, , admin1, , , , population] = f;
  if (!rows.has(cc) || featureClass !== 'P') continue;
  rows.get(cc).push([
    name,
    asciiName === name ? '' : asciiName,
    regions.get(`${cc}.${admin1}`) ?? '',
    Number(Number(lat).toFixed(4)),
    Number(Number(lon).toFixed(4)),
    Number(population) || 0,
  ]);
}

for (const [cc, list] of rows) {
  list.sort((a, b) => b[5] - a[5]);
  const out = join('public', 'geo', `cities-${cc.toLowerCase()}.json`);
  writeFileSync(out, JSON.stringify(list));
  console.log(`${out}: ${list.length} places`);
}
