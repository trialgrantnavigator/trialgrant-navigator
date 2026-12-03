/**
 * Location from a typed description, wording and tables together, against the
 * real bundled tables in public/geo (as locationCheck.test.ts).
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BETA_PROFILES } from '@/data/betaProfiles';
import { COUNTRIES } from '@/data/countries';
import { SAMPLE_REPORTS } from '@/data/sampleReports';
import { scrubReport } from '@/lib/redaction';
import { REPORT_LIBRARY } from '@/lib/redaction/reportLibrary';
import { placeFromMention, SHARED_WITH_A_CITY_ABROAD } from './placeFromText';

const GEO = join(__dirname, '../../../public/geo');

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      const file = String(url).replace(/^\/geo\//, '').replace(/\?.*$/, '');
      try {
        const body = JSON.parse(readFileSync(join(GEO, file), 'utf8'));
        return { ok: true, json: async () => body } as Response;
      } catch {
        return { ok: false, status: 404, json: async () => ({}) } as Response;
      }
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The form's path: extract, then confirm, with the form's country if unstated. */
async function fill(text: string, formCountry = 'United States'): Promise<string | null> {
  const x = scrubReport(text).extracted;
  if (!x.locationMention) return null;
  const name = x.country ?? formCountry;
  const code = COUNTRIES.find(([n]) => n === name)![1];
  return placeFromMention(x.locationMention, code, x.country !== null);
}

describe('fills a place the text states clearly', () => {
  it.each([
    ['A 62-year-old woman in Chicago with stage IV lung cancer', 'Chicago, Illinois'],
    ['62 yo male from Seattle with metastatic melanoma', 'Seattle, Washington'],
    ['62F in Pittsburgh, stage 3 colon cancer', 'Pittsburgh, Pennsylvania'],
    ['A woman in Springfield, IL with breast cancer', 'Springfield, Illinois'],
    ['A man in Portland, Oregon with stage IV prostate cancer', 'Portland, Oregon'],
    ['A woman in Boston MA with ovarian cancer', 'Boston, Massachusetts'],
    ['I have stage 4 breast cancer and I live in Tucson', 'Tucson, Arizona'],
    ["I'm a 58 year old woman from Milwaukee with lymphoma", 'Milwaukee, Wisconsin'],
    ['I live in Houston, Texas and have melanoma.', 'Houston, Texas'],
    ['I live in St. Louis, MO and have melanoma.', 'Saint Louis, Missouri'],
    ['I live in Washington, D.C. and have melanoma.', 'Washington, District of Columbia'],
    ['I live in Kansas City, MO and have melanoma.', 'Kansas City, Missouri'],
    ['I live in Winston-Salem, NC and have melanoma.', 'Winston-Salem, North Carolina'],
    ['We live in New York City. My husband has stage IV lung cancer.', 'New York, New York'],
    ['My mom lives in Albuquerque and has stage 3 ovarian cancer', 'Albuquerque, New Mexico'],
    ['My dad in Anchorage has stage IV pancreatic cancer', 'Anchorage, Alaska'],
    ['My wife, who lives in Indianapolis, was diagnosed with breast cancer', 'Indianapolis, Indiana'],
    ['My mom has stage IV lung cancer. She lives in Tulsa.', 'Tulsa, Oklahoma'],
    ['My husband has glioblastoma, we live in New Orleans', 'New Orleans, Louisiana'],
    ['She is 67 and lives in Honolulu. Stage II breast cancer.', 'Honolulu, Hawaii'],
    ['I am 67 and live in Tucson. Stage II breast cancer.', 'Tucson, Arizona'],
    ['I have stage 4 lung cancer and live in Tucson', 'Tucson, Arizona'],
    ['My mom has stage 4 lung cancer and lives in Tulsa', 'Tulsa, Oklahoma'],
    ['A woman with stage IV lung cancer who lives in Chicago', 'Chicago, Illinois'],
    ['62 year old man with melanoma living in Seattle', 'Seattle, Washington'],
    ['I live in Moline, Illinois but would go to Chicago for a trial. Stage IV lung cancer.', 'Moline, Illinois'],
    ['A 58-year-old man in Toronto, Canada with stage IV colon cancer', 'Toronto, Ontario'],
    ['A woman in Dublin, Ireland with stage II breast cancer', 'Dublin, Leinster'],
    ['A man living in Glasgow, Scotland with melanoma', 'Glasgow, Scotland'],
    ['A woman in Vancouver, Washington with breast cancer', 'Vancouver, Washington'],
    ['A woman in Chicago, USA with breast cancer', 'Chicago, Illinois'],
  ])('%s', async (text, place) => {
    expect(await fill(text)).toBe(place);
  });

  it('fills every beta profile city as written, never a different one', async () => {
    for (const profile of BETA_PROFILES) {
      const city = profile.location.split(',')[0]!;
      const place = await fill(`I live in ${profile.location} and have cancer.`, profile.country);
      expect([profile.id, place?.replace(/^Saint /, 'St. ').split(',')[0]]).toEqual([profile.id, city]);
    }
  });

  it("uses the form's country when the text names none", async () => {
    expect(await fill('A woman in Toronto with lung cancer', 'Canada')).toBe('Toronto, Ontario');
    expect(await fill('A woman in Chicago with lung cancer', 'Canada')).toBeNull();
  });
});

describe('leaves Location blank', () => {
  it.each([
    // A name several places share: the form asks once the patient types it.
    'A 62-year-old woman in Springfield with stage IV lung cancer',
    'I live in Houston and have melanoma',
    'I live in Boston and have melanoma',
    'I live in Kansas City and have melanoma',
    // Not places.
    'A 62-year-old woman in remission from breast cancer',
    'A 62-year-old woman In Remission from breast cancer',
    'I am in remission. Stage II colon cancer.',
    'A man in Hospice with stage IV pancreatic cancer',
    'A woman in Stage IV breast cancer',
    'A patient in Phase 2 of a lung cancer trial',
    'A woman in Memorial Sloan Kettering with lymphoma',
    'A man in Cleveland Clinic with stage IV lung cancer',
    'A woman in Mayo Clinic with melanoma',
    'A woman in Mount Sinai Hospital with melanoma',
    'A woman in George Washington with melanoma',
    'A woman in Los Angeles cancer Network with melanoma',
    'A woman in Chicago hospital with stage IV lung cancer',
    'I live in a nursing home and have stage 4 lung cancer',
    'I live in fear of my stage IV lung cancer',
    'We live in a mobile home. Stage IV lung cancer.',
    // Bare states, countries and regions, some of which are also towns.
    'I live in Florida and have melanoma',
    'I live in Maine and have melanoma',
    'I live in New York and have melanoma',
    'I live in Georgia and have melanoma',
    'A man from Texas with stage IV lung cancer',
    'A woman from Mexico with lung cancer',
    'A woman from India with lung cancer',
    'I live in Southeastern Pennsylvania and have melanoma',
    'I live in Southern California and have melanoma',
    'I live in Central Illinois and have melanoma',
    'I live in East Texas and have melanoma',
    'I live in Upstate New York and have melanoma',
    'I live in Long Island, New York and have melanoma',
    'I live in Lake Michigan and have melanoma',
    'A woman in Toronto, Stage IV lung cancer, Canada',
    // Other countries' cities that are also US towns, with no country stated.
    'A woman in Vancouver with stage II breast cancer',
    'A woman in Sydney with stage II breast cancer',
    'A woman in Brisbane with stage II breast cancer',
    'A woman in Perth with stage II breast cancer',
    'A woman in Edinburgh with stage II breast cancer',
    'A woman in Munich with stage II breast cancer',
    'A woman in Copenhagen with stage II breast cancer',
    'A woman in Bogota with stage II breast cancer',
    'A woman in Nancy with stage II breast cancer',
    'A woman in Panama City with stage II breast cancer',
    // Somewhere other than home.
    'A woman with lung cancer treated in Chicago',
    'I was diagnosed in Chicago with stage IV lung cancer',
    'My oncologist in Chicago says stage IV lung cancer',
    'A woman in Chicago for treatment of stage IV lung cancer',
    'I used to live in Chicago. Stage IV lung cancer.',
    'I no longer live in Chicago. Stage IV lung cancer.',
    'I lived in Chicago for years. Stage IV lung cancer.',
    'A woman originally from Chicago with stage IV lung cancer',
    'Looking for trials in Chicago for stage IV lung cancer',
    'Willing to travel to Chicago for stage IV lung cancer',
    // Not the patient.
    'I live in Chicago. My dad has stage IV colon cancer.',
    'I live in Chicago and my mom was diagnosed with lung cancer',
    'I have lung cancer. My sister in Chicago found this site.',
    'I have lung cancer and my sister lives in Chicago',
    'I was diagnosed with lung cancer. My son, who lives in Chicago, told me about this.',
    'I read about a woman in Chicago. I have stage IV lung cancer.',
    'My dad has cancer. My sister lives in Chicago.',
    'My mom has cancer. My sister helps out, she lives in Chicago.',
    'I have lung cancer and my sister lives in Chicago and helps',
    'My mom has lung cancer and my dad lives in Chicago',
    'We live in Chicago. My mom has stage IV lung cancer.',
    // Two places.
    'I live in Chicago but I am from Seattle. Stage IV lung cancer.',
    'I live in Chicago and my husband lives in Seattle. He has stage IV lung cancer.',
    // Lowercase and unknown towns.
    'i live in chicago and have stage 4 lung cancer',
    'A woman in Gotham City with stage IV lung cancer',
  ])('%s', async (text) => {
    expect(await fill(text)).toBeNull();
  });

  it('never reads a location out of a report, even one naming the patient city', async () => {
    const report = `SURGICAL PATHOLOGY REPORT
Mercy Hospital, 2525 S Michigan Ave, Chicago, IL 60616
FINAL DIAGNOSIS: Invasive ductal carcinoma, left breast.
CLINICAL HISTORY: A 62-year-old woman in Chicago with a breast mass.`;
    expect(await fill(report)).toBeNull();
  });

  it('finds no location in any sample report, beta profile or library case', () => {
    const texts = [...SAMPLE_REPORTS, ...BETA_PROFILES, ...REPORT_LIBRARY].map((item) => item.text);
    expect(texts.length).toBeGreaterThan(160);
    expect(texts.filter((text) => scrubReport(text).extracted.locationMention !== null)).toEqual([]);
  });

  it('a labeled paste is not a description, even a short one', async () => {
    expect(await fill('Patient: 62-year-old woman in Chicago with lung cancer')).toBeNull();
  });
});

describe('places no text could make wrong', () => {
  const zips = () => JSON.parse(readFileSync(join(GEO, 'us-zips.json'), 'utf8')) as [string, string, string][];

  it('no country in the world, bare, is taken for a US town', async () => {
    const names = new Intl.DisplayNames(['en'], { type: 'region' });
    const countries: string[] = [];
    for (const a of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
      for (const b of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') {
        const name = names.of(a + b);
        if (name && name !== a + b) countries.push(name);
      }
    }
    expect(countries.length).toBeGreaterThan(200);
    for (const name of new Set(countries)) expect([name, await placeFromMention(name, 'US', false)]).toEqual([name, null]);
    // Looks up every country name: about 5 seconds, right at vitest's default limit.
  }, 30_000);

  it('no US state, bare, is taken for a town', async () => {
    const states = [...new Set(zips().map((row) => row[2]))];
    for (const name of states) expect([name, await placeFromMention(name, 'US', false)]).toEqual([name, null]);
  });

  it('the list of US cities sharing a name with a city abroad matches the tables', async () => {
    const fold = (await import('./cityGeocode')).fold;
    const us = new Map<string, Set<string>>();
    const zipCount = new Map<string, number>();
    for (const [, city, state] of zips()) {
      const key = fold(city);
      us.set(key, (us.get(key) ?? new Set()).add(state));
      zipCount.set(key, (zipCount.get(key) ?? 0) + 1);
    }
    const found = new Set<string>();
    for (const [, code] of COUNTRIES) {
      if (code === 'US') continue;
      const rows = JSON.parse(readFileSync(join(GEO, `cities-${code.toLowerCase()}.json`), 'utf8')) as [string, string, string, number, number, number][];
      for (const row of rows) {
        if (row[5] < 50000) continue;
        for (const name of [row[0], row[1]]) {
          const key = fold(name);
          if (key && us.get(key)?.size === 1 && (zipCount.get(key) ?? 0) >= 3) found.add(key);
        }
      }
    }
    expect([...found].sort()).toEqual([...SHARED_WITH_A_CITY_ABROAD].sort());
  });
});
