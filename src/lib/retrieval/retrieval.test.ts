import { describe, expect, it } from 'vitest';
import { PANCREATIC_KRAS_LOCAL, NSCLC_DECOY } from '@/data/fixtures/ctgovStudies';
import { SEED_TRIALS } from '@/data/seedTrials';
import type { PatientProfile, TrialCandidate, TrialSite } from '@/types';
import {
  assembleCandidatePool,
  backfillSiteCoordinates,
  buildTierQueries,
  cleanCancerType,
  createFixtureTransport,
  hasOpenSiteInCountry,
  isSiteNearPatient,
  normalizeCtgovStudy,
  primarySite,
  registryCondition,
  tagLocalSites,
  type CtgovStudy,
} from './index';

const PATIENT: PatientProfile = {
  relationship: 'self',
  age: 60,
  biologicalSex: 'female',
  cancerType: 'Pancreatic Ductal Adenocarcinoma',
  cancerStage: 'Stage IV',
  biomarkers: ['KRAS G12D', 'TP53 R273H'],
  country: 'United States',
  countryCode: 'US',
  locationText: 'Boston, MA 02115',
  priorTherapyLines: null,
  priorTreatments: '',
  travelWillingness: 'willing_with_grant',
  language: 'en',
};

function candidate(): TrialCandidate {
  const normalized = normalizeCtgovStudy(PANCREATIC_KRAS_LOCAL, { synthetic: true });
  if (!normalized) throw new Error('fixture failed to normalize');
  return normalized;
}

describe('cleanCancerType', () => {
  it('strips staging and qualifiers that over-narrow a registry query', () => {
    expect(cleanCancerType('Stage IV Metastatic Pancreatic Ductal Adenocarcinoma')).toBe(
      'Pancreatic Ductal Adenocarcinoma',
    );
  });

  it('removes parentheses from extracted cancer-type labels', () => {
    expect(cleanCancerType('Invasive Ductal Carcinoma (Breast)')).toBe(
      'Invasive Ductal Carcinoma Breast',
    );
  });
});

// The bug this exists to fix: ClinicalTrials.gov's query.cond does not do
// the app's own broad keyword-OR match. Measured live, "Invasive Ductal
// Carcinoma" -- specific, medically correct, exactly what an extraction
// pipeline would produce -- returned 38 trials worldwide; "Breast Cancer"
// returned 3,379, because most trials are tagged with the broad condition,
// not the histological subtype. Against a small registry like Ireland's the
// narrow phrase undercounted all the way to a false, silent zero: four
// tiers queried, four real totalCount: 0 responses, no error anywhere to
// surface -- a Stage III triple-negative BRCA1 breast cancer search that
// should have found real matches instead found nothing, and said so as if
// that were the true answer.
//
// The broad canonical term turned out not to be a superset of every specific
// one, though -- ct.gov's tagging isn't hierarchical. Both terms are now sent
// OR-combined (see registryCondition's own doc comment for the glioblastoma
// case that found this), so the assertions below changed from "only the
// broad term" to "both, OR-combined" -- this can only add matches the broad
// term alone missed, never drop ones it already had.
describe('registryCondition', () => {
  it('broadens a specific extracted diagnosis, OR-combined with the registry-tagged condition', () => {
    expect(registryCondition('Pancreatic Ductal Adenocarcinoma')).toBe(
      'Pancreatic Cancer OR Pancreatic Ductal Adenocarcinoma',
    );
    expect(registryCondition('Invasive Ductal Carcinoma (Breast)')).toBe(
      'Breast Cancer OR Invasive Ductal Carcinoma Breast',
    );
  });

  it('is insensitive to staging and qualifier language, same as the organ gate', () => {
    expect(registryCondition('Stage III Invasive Ductal Carcinoma (Breast)')).toBe(
      'Breast Cancer OR Invasive Ductal Carcinoma Breast',
    );
    expect(registryCondition('Metastatic Pancreatic Ductal Adenocarcinoma')).toBe(
      'Pancreatic Cancer OR Pancreatic Ductal Adenocarcinoma',
    );
  });

  it('does not duplicate the term when the cleaned diagnosis already is the canonical label', () => {
    expect(registryCondition('Breast Cancer')).toBe('Breast Cancer');
  });

  it('falls back to the cleaned extracted text for a cancer type the organ profiles do not resolve', () => {
    expect(registryCondition('Stage IV Some Very Rare Unlisted Cancer')).toBe(
      'Some Very Rare Unlisted Cancer',
    );
  });

  // Measured live: query.cond="Brain Cancer" returns 394 open US trials but
  // completely misses 126 of the 201 open US trials tagged only
  // "Glioblastoma" (63%) -- not "beyond a page limit", absent from the
  // result set at any depth, including a genuinely local, recruiting trial
  // a real Profile #6 search missed entirely. OR is a true set union on
  // ct.gov's side (measured live: 520 = 394 + 201 - 75 overlap), so this
  // recovers the missing trials without narrowing the Ireland-fix coverage.
  it('recovers glioblastoma-specific trials the broad "Brain Cancer" term alone misses', () => {
    expect(registryCondition('Glioblastoma')).toBe('Brain Cancer OR Glioblastoma');
  });

  // Measured live: query.cond="Bile Duct (Biliary) Cancer" (the raw
  // CANONICAL_ORGAN_LABEL, parentheses and all) returns zero studies
  // worldwide, open or not -- the parenthetical breaks ct.gov's Essie query
  // parser entirely, not just a scoping quirk. Rewording it as an explicit
  // "X OR Y" alternative, "Bile Duct Cancer OR Biliary Cancer", returns real
  // results. Found via a 54-profile synthetic batch against the live
  // registry (2026-10-01) when this exact combination came back with an
  // empty pool for no other reason.
  it('expands a parenthetical canonical label into an OR alternative instead of sending it literally', () => {
    expect(registryCondition('Bile Duct (Biliary) Cancer')).toBe(
      'Bile Duct Cancer OR Biliary Cancer',
    );
    expect(registryCondition('Gastric (Stomach) Cancer')).toBe(
      'Gastric Cancer OR Stomach Cancer',
    );
    expect(registryCondition('Kidney (Renal) Cancer')).toBe('Kidney Cancer OR Renal Cancer');
    expect(registryCondition('Uterine (Endometrial) Cancer')).toBe(
      'Uterine Cancer OR Endometrial Cancer',
    );
    expect(registryCondition('Myelodysplastic Syndrome (MDS)')).toBe(
      'Myelodysplastic Syndrome OR MDS',
    );
  });

  it('still OR-combines a specific extracted diagnosis with the expanded canonical alias', () => {
    expect(registryCondition('Cholangiocarcinoma (Bile Duct)')).toBe(
      'Bile Duct Cancer OR Biliary Cancer OR Cholangiocarcinoma Bile Duct',
    );
  });
});

describe('buildTierQueries', () => {
  it('uses the broadened registry condition, OR-combined with the specific diagnosis, in query.cond', () => {
    // tierC_pantumor deliberately does not carry the condition at all -- its
    // whole point is to search across tumor types -- so only the tiers that
    // do carry one are checked here. tierB additionally appends "metastatic",
    // parenthesizing the OR-combined condition first (see `conjoin`), so it's
    // checked separately from the tiers that carry the condition bare.
    const bare = buildTierQueries(PATIENT).filter(
      (q) => q.tier !== 'tierC_pantumor' && q.tier !== 'tierB_indication',
    );
    for (const query of bare) {
      expect(query.params['query.cond']).toBe(
        'Pancreatic Cancer OR Pancreatic Ductal Adenocarcinoma',
      );
    }

    const indication = buildTierQueries(PATIENT).find((q) => q.tier === 'tierB_indication');
    expect(indication?.params['query.cond']).toBe(
      '(Pancreatic Cancer OR Pancreatic Ductal Adenocarcinoma) metastatic',
    );
  });

  it('requests every tier sorted by most-recently-updated first, so a large national pool is not truncated arbitrarily', () => {
    for (const query of buildTierQueries(PATIENT)) {
      expect(query.params.sort).toBe('LastUpdatePostDate:desc');
    }
  });

  it('builds all five tiers for a profile with location and biomarkers', () => {
    const tiers = buildTierQueries(PATIENT).map((query) => query.tier);
    expect(tiers).toEqual([
      'tier0_local',
      'tier0_local_condition',
      'tierA_national',
      'tierB_indication',
      'tierC_pantumor',
    ]);
  });

  it('skips the local tier when no location was given', () => {
    const tiers = buildTierQueries({ ...PATIENT, locationText: '  ' }).map((query) => query.tier);
    expect(tiers).not.toContain('tier0_local');
  });

  it('skips the pan-tumor tier when there is no biomarker to carry across tumor types', () => {
    const tiers = buildTierQueries({ ...PATIENT, biomarkers: [] }).map((query) => query.tier);
    expect(tiers).not.toContain('tierC_pantumor');
  });

  it('scopes the local tier to the patient location and the national tier to the country', () => {
    const queries = buildTierQueries(PATIENT);
    const local = queries.find((query) => query.tier === 'tier0_local');
    const national = queries.find((query) => query.tier === 'tierA_national');
    expect(local?.params['query.locn']).toBe('Boston, MA 02115');
    expect(national?.params['query.locn']).toBe('United States');
  });

  it('requests only open statuses', () => {
    for (const query of buildTierQueries(PATIENT)) {
      expect(query.params['filter.overallStatus']).toContain('RECRUITING');
    }
  });
});

describe('normalizeCtgovStudy', () => {
  it('preserves the registry condition list verbatim', () => {
    expect(candidate().conditions).toEqual([
      'Pancreatic Ductal Adenocarcinoma',
      'Advanced Solid Tumors',
    ]);
  });

  it('formats combined phases', () => {
    expect(candidate().phase).toBe('Phase 1/Phase 2');
  });

  it('maps registry status onto the internal vocabulary', () => {
    expect(candidate().recruitingStatus).toBe('recruiting');
  });

  it('emits no study URL for synthetic responses', () => {
    expect(candidate().studyUrl).toBe('');
  });

  it('emits a registry URL for live responses', () => {
    const live = normalizeCtgovStudy(PANCREATIC_KRAS_LOCAL, { synthetic: false });
    expect(live?.studyUrl).toBe('https://clinicaltrials.gov/study/NCT-SYN-10001');
  });

  it('drops a study with no NCT id, since the registry gate could not verify it', () => {
    expect(normalizeCtgovStudy({ protocolSection: {} }, { synthetic: true })).toBeNull();
  });

  it('normalizes every site with a resolved country code', () => {
    const sites = candidate().sites;
    expect(sites).toHaveLength(2);
    expect(sites[0]?.countryCode).toBe('US');
    expect(sites[0]?.city).toBe('Boston');
  });
});

describe('proximity tagging (§6 Layer 3)', () => {
  it('matches a site on city name', () => {
    expect(isSiteNearPatient(candidate().sites[0]!, 'Boston, MA 02115')).toBe(true);
  });

  it('matches a site on postal code', () => {
    expect(isSiteNearPatient(candidate().sites[0]!, '02115')).toBe(true);
  });

  it('does not match an unrelated location', () => {
    expect(isSiteNearPatient(candidate().sites[0]!, 'Phoenix, AZ 85004')).toBe(false);
  });

  it('never tags when the patient gave no location', () => {
    expect(isSiteNearPatient(candidate().sites[0]!, '')).toBe(false);
  });

  it('refuses a city-name match when the resolved state contradicts the site\'s own state', () => {
    // The Bloomington, Illinois / Bloomington, Indiana bug: a same-named city
    // in the wrong state must not read as near just because the name matches.
    const site = candidate().sites[0]!;
    expect(isSiteNearPatient({ ...site, city: 'Bloomington', state: 'Illinois' }, 'Bloomington, Indiana', 'Indiana')).toBe(false);
  });

  it('still allows a city-name match when the resolved state agrees', () => {
    const site = candidate().sites[0]!;
    expect(isSiteNearPatient({ ...site, city: 'Bloomington', state: 'Indiana' }, 'Bloomington, Indiana', 'Indiana')).toBe(true);
  });

  it('is unaffected by the state parameter when no state was resolved', () => {
    // Backward compatible: omitting the third argument keeps prior behaviour.
    expect(isSiteNearPatient(candidate().sites[0]!, 'Boston, MA 02115')).toBe(true);
  });

  it('tags only the open, in-country, nearby site', () => {
    const tagged = tagLocalSites(candidate(), PATIENT);
    expect(tagged.sites[0]?.isLocalRecruiting).toBe(true);
    // Chicago site is in-country and nearby-by-nothing, and is not yet recruiting.
    expect(tagged.sites[1]?.isLocalRecruiting).toBe(false);
  });

  it('does not tag a site in a different country even if the city name matches', () => {
    const tagged = tagLocalSites(candidate(), { ...PATIENT, countryCode: 'IE' });
    expect(tagged.sites.every((site) => !site.isLocalRecruiting)).toBe(true);
  });

  it('prefers a local site as the primary site', () => {
    const tagged = tagLocalSites(candidate(), PATIENT);
    expect(primarySite(tagged)?.city).toBe('Boston');
  });

  it('ranks a site with a known nearby distance ahead of one with no distance at all', () => {
    // The real bug this guards against: a Fayetteville, AR patient's top
    // result for a KRAS G12D trial (NCT07409272) was shown with "The
    // University of Tokyo Hospital" as its site, even though the same
    // trial has a recruiting site in Fort Smith, AR, 49 miles away. Root
    // cause: siteRank()'s fallback locality tiers (1-5) were compared
    // directly against real computed mile distances, so any site with an
    // uncomputable distance (no registry coordinates, as with many
    // international sites) always sorted ahead of a real nearby site more
    // than 5 miles away -- which is nearly every genuinely local site,
    // since the "local" radius is 60 miles.
    const nearbyKnownDistance: TrialSite = {
      facility: 'Mercy Cancer Center',
      city: 'Fort Smith',
      state: 'Arkansas',
      country: 'United States',
      countryCode: 'US',
      postalCode: '72903',
      status: 'recruiting',
      lat: 35.38592,
      lon: -94.39855,
      distanceMiles: null,
      isLocalRecruiting: false,
    };
    const unknownDistance: TrialSite = {
      facility: 'The University of Tokyo Hospital',
      city: 'Bunkyo-ku',
      state: 'Tokyo',
      country: 'Japan',
      countryCode: '', // Japan isn't in COUNTRY_CODES, same as the live data that triggered this
      postalCode: null,
      status: 'recruiting',
      lat: null,
      lon: null,
      distanceMiles: null,
      isLocalRecruiting: false,
    };
    const trial: TrialCandidate = { ...candidate(), sites: [unknownDistance, nearbyKnownDistance] };
    const resolved = {
      city: 'Fayetteville',
      state: 'Arkansas',
      coords: { lat: 36.0626, lon: -94.1574 },
    };
    const arPatient: PatientProfile = { ...PATIENT, countryCode: 'US', locationText: 'Fayetteville, AR 72701' };
    const tagged = tagLocalSites(trial, arPatient, resolved);
    expect(primarySite(tagged)?.city).toBe('Fort Smith');
    expect(primarySite(tagged)?.isLocalRecruiting).toBe(true);
  });

  it('reports whether any open site exists in the country', () => {
    expect(hasOpenSiteInCountry(candidate(), 'US')).toBe(true);
    expect(hasOpenSiteInCountry(candidate(), 'DE')).toBe(false);
  });
});

describe('assembleCandidatePool', () => {
  const options = { transport: createFixtureTransport(), supplementalTrials: SEED_TRIALS };

  it('merges a study appearing in several tiers into one candidate', async () => {
    const pool = await assembleCandidatePool(PATIENT, options);
    const merged = pool.candidates.filter((item) => item.candidateId === 'NCT-SYN-10001');
    expect(merged).toHaveLength(1);
    expect(merged[0]?.tiers.length).toBeGreaterThan(1);
  });

  // Adding a second registry must not put the first one's results at risk.
  it('keeps the ClinicalTrials.gov results when the NCI source throws', async () => {
    const failing = {
      ...createFixtureTransport(),
      async searchNci(): Promise<TrialCandidate[]> {
        throw new Error('NCI timed out');
      },
    };
    const pool = await assembleCandidatePool(PATIENT, {
      transport: failing,
      supplementalTrials: SEED_TRIALS,
      enableNci: true,
    });
    expect(pool.candidates.length).toBeGreaterThan(0);
    expect(pool.candidates.some((item) => item.candidateId === 'NCT-SYN-10001')).toBe(true);
  });

  // NCI carries coordinates where ClinicalTrials.gov often does not, and we may
  // not call a geocoding service, so the merge has to take the field rather
  // than discard the record.
  it('fills missing coordinates from the NCI record without replacing it', () => {
    const base = candidate();
    const withoutCoords = {
      ...base,
      sites: base.sites.map((site) => ({ ...site, lat: null, lon: null })),
    };
    const fromNci = {
      ...base,
      source: 'nci_ctrp' as const,
      recruitingStatus: 'STALE_STATUS',
      sites: base.sites.map((site) => ({ ...site, lat: 42.36, lon: -71.06 })),
    };

    const merged = backfillSiteCoordinates(withoutCoords, fromNci);
    expect(merged.sites[0]?.lat).toBe(42.36);
    expect(merged.sites[0]?.lon).toBe(-71.06);
    // The base record still wins on everything it is the better source for.
    expect(merged.recruitingStatus).toBe(base.recruitingStatus);
    expect(merged.source).toBe(base.source);
  });

  it('never overwrites coordinates the base record already has', () => {
    const base = candidate();
    const withCoords = {
      ...base,
      sites: base.sites.map((site) => ({ ...site, lat: 1, lon: 2 })),
    };
    const fromNci = {
      ...base,
      sites: base.sites.map((site) => ({ ...site, lat: 99, lon: 99 })),
    };
    expect(backfillSiteCoordinates(withCoords, fromNci).sites[0]?.lat).toBe(1);
  });

  it('leaves the sites alone when the other source has no coordinates either', () => {
    const base = candidate();
    const bare = { ...base, sites: base.sites.map((s) => ({ ...s, lat: null, lon: null })) };
    const merged = backfillSiteCoordinates(bare, { ...bare, source: 'nci_ctrp' as const });
    expect(merged.sites).toEqual(bare.sites);
  });

  // Appearing in two registries is worth showing even when neither adds a
  // field, and it is the only outside signal that the second source is live.
  it('records corroboration even when nothing is filled in', () => {
    const base = candidate();
    const bare = { ...base, sites: base.sites.map((s) => ({ ...s, lat: null, lon: null })) };
    const merged = backfillSiteCoordinates(bare, { ...bare, source: 'nci_ctrp' as const });
    expect(merged.corroboratedBy).toEqual(['nci_ctrp']);
    expect(merged.source).toBe(base.source);
  });

  // The NCI call is the only retrieval request that passes through our own
  // server, so what it carries is a privacy question, not just a wire-format
  // one. Anything beyond the cancer type reaches us for no purpose.
  it('sends the cancer type to NCI and nothing else', async () => {
    const seen: unknown[] = [];
    const spying = {
      ...createFixtureTransport(),
      async searchNci(request: unknown): Promise<TrialCandidate[]> {
        seen.push(request);
        return [];
      },
    };
    await assembleCandidatePool(PATIENT, {
      transport: spying,
      supplementalTrials: SEED_TRIALS,
      enableNci: true,
    });
    expect(seen).toHaveLength(1);
    expect(Object.keys(seen[0] as object)).toEqual(['cancerType']);
    expect(JSON.stringify(seen[0])).not.toContain('Boston');
    expect(JSON.stringify(seen[0])).not.toContain('KRAS');
  });

  it('records which tiers a candidate came from', async () => {
    const pool = await assembleCandidatePool(PATIENT, options);
    const found = pool.candidates.find((item) => item.candidateId === 'NCT-SYN-10001');
    expect(found?.tiers).toContain('tier0_local');
    expect(found?.tiers).toContain('tierC_pantumor');
  });

  it('drops trials that are closed to enrolment', async () => {
    const pool = await assembleCandidatePool(PATIENT, options);
    expect(pool.candidates.some((item) => item.candidateId === 'NCT-SYN-10007')).toBe(false);
  });

  it('drops trials with no open site in the patient country', async () => {
    const pool = await assembleCandidatePool(PATIENT, options);
    expect(pool.candidates.some((item) => item.candidateId === 'NCT-SYN-10008')).toBe(false);
  });

  it('retains the organ-mismatched decoy — rejecting it is the gate’s job, not retrieval’s', async () => {
    const pool = await assembleCandidatePool(PATIENT, options);
    expect(pool.candidates.some((item) => item.candidateId === 'NCT-SYN-10004')).toBe(true);
  });

  it('includes Firestore supplemental trials in the same pool', async () => {
    // §6 Layer 4 rec 1: the registry gate verifies against both pools, so both
    // must be present in the single pool it checks.
    const irish = { ...PATIENT, country: 'Ireland', countryCode: 'IE' };
    const pool = await assembleCandidatePool(irish, options);
    expect(pool.candidates.some((item) => item.source === 'firestore_supplemental')).toBe(true);
  });

  it('excludes supplemental trials from other countries', async () => {
    const pool = await assembleCandidatePool(PATIENT, options);
    const supplemental = pool.candidates.filter((item) => item.source === 'firestore_supplemental');
    expect(supplemental).toHaveLength(0);
  });

  it('excludes supplemental trials that are not open to enrolment', async () => {
    const irish = { ...PATIENT, country: 'Ireland', countryCode: 'IE' };
    const pool = await assembleCandidatePool(irish, options);
    // CTI-SYN-0017 is suspended in the seed data.
    expect(pool.candidates.some((item) => item.localTrialId === 'CTI-SYN-0017')).toBe(false);
  });

  it('makes no NCI call while the flag is off', async () => {
    let called = false;
    const transport = createFixtureTransport();
    const spy = {
      ...transport,
      searchNci: async () => {
        called = true;
        return [];
      },
    };
    await assembleCandidatePool(PATIENT, { transport: spy, supplementalTrials: SEED_TRIALS });
    expect(called).toBe(false);
  });

  it('includes NCI candidates when the flag is on', async () => {
    const nciCandidate = normalizeCtgovStudy(NSCLC_DECOY, { synthetic: true });
    if (!nciCandidate) throw new Error('fixture failed to normalize');
    const transport = createFixtureTransport({
      nciCandidates: [{ ...nciCandidate, candidateId: 'NCI-SYN-0001', source: 'nci_ctrp' }],
    });
    const pool = await assembleCandidatePool(PATIENT, {
      transport,
      supplementalTrials: SEED_TRIALS,
      enableNci: true,
    });
    expect(pool.candidates.some((item) => item.source === 'nci_ctrp')).toBe(true);
  });

  it('reports per-tier counts for the provenance line', async () => {
    const pool = await assembleCandidatePool(PATIENT, options);
    expect(pool.tierCounts.tier0_local).toBeGreaterThan(0);
    expect(pool.transportName).toBe('fixture');
  });

  // ISRCTN is UK-only data; querying it for a non-UK profile would return
  // nothing usable (hasOpenSiteInCountry would drop it downstream anyway) and
  // spends a request for nothing. Also stands in as the "get it ready, gate
  // it" check: the flag being on must not be enough by itself.
  describe('ISRCTN gating (progress.md: "get it ready, gate it")', () => {
    const UK_PATIENT: PatientProfile = { ...PATIENT, country: 'United Kingdom', countryCode: 'GB', locationText: 'London' };
    const isrctnCandidate: TrialCandidate = {
      ...candidate(),
      candidateId: 'ISRCTN00000001',
      nctId: null,
      localTrialId: 'ISRCTN00000001',
      source: 'isrctn' as const,
      sites: candidate().sites.map((s) => ({ ...s, country: 'United Kingdom', countryCode: 'GB' })),
    };

    it('makes no ISRCTN call while the flag is off', async () => {
      let called = false;
      const transport = { ...createFixtureTransport(), searchIsrctn: async () => { called = true; return []; } };
      await assembleCandidatePool(UK_PATIENT, { transport, supplementalTrials: SEED_TRIALS });
      expect(called).toBe(false);
    });

    it('makes no ISRCTN call for a non-UK profile even when the flag is on', async () => {
      let called = false;
      const transport = { ...createFixtureTransport(), searchIsrctn: async () => { called = true; return []; } };
      await assembleCandidatePool(PATIENT, { transport, supplementalTrials: SEED_TRIALS, enableIsrctn: true });
      expect(called).toBe(false);
    });

    it('includes ISRCTN candidates for a UK profile when the flag is on', async () => {
      const transport = createFixtureTransport({ isrctnCandidates: [isrctnCandidate] });
      const pool = await assembleCandidatePool(UK_PATIENT, {
        transport,
        supplementalTrials: SEED_TRIALS,
        enableIsrctn: true,
      });
      expect(pool.candidates.some((item) => item.source === 'isrctn')).toBe(true);
    });

    it('merges an ISRCTN record into its ClinicalTrials.gov twin as corroboration, not a duplicate', async () => {
      const ukCtgovStudy: CtgovStudy = {
        protocolSection: {
          identificationModule: { nctId: 'NCT05057013', briefTitle: 'A UK/US trial', officialTitle: 'A UK/US trial' },
          statusModule: { overallStatus: 'RECRUITING' },
          descriptionModule: { briefSummary: 'Cross-registered trial.' },
          conditionsModule: { conditions: ['Pancreatic Cancer'], keywords: [] },
          designModule: { studyType: 'INTERVENTIONAL', phases: ['PHASE1'] },
          contactsLocationsModule: {
            locations: [{ facility: 'A London Site', city: 'London', country: 'United Kingdom', status: 'RECRUITING' }],
          },
        },
      };
      const crossRegistered: TrialCandidate = { ...isrctnCandidate, nctId: 'NCT05057013' };
      const transport = createFixtureTransport({
        tierResults: {
          tier0_local: [ukCtgovStudy],
          tierA_national: [ukCtgovStudy],
          tierB_indication: [],
          tierC_pantumor: [],
        },
        isrctnCandidates: [crossRegistered],
      });
      const pool = await assembleCandidatePool(UK_PATIENT, {
        transport,
        supplementalTrials: SEED_TRIALS,
        enableIsrctn: true,
      });

      const twin = pool.candidates.filter((c) => c.candidateId === 'NCT05057013');
      expect(twin).toHaveLength(1);
      expect(twin[0]?.source).toBe('clinicaltrials_gov');
      expect(twin[0]?.corroboratedBy).toEqual(['isrctn']);
      // The ISRCTN record must not also appear as its own separate card.
      expect(pool.candidates.some((c) => c.candidateId === 'ISRCTN00000001')).toBe(false);
    });
  });
});
