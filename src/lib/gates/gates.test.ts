import { describe, expect, it } from 'vitest';
import {
  BREAST_HER2,
  BREAST_HER2_LOW,
  BREAST_HR_POSITIVE,
  LUNG_RESECTABLE_ONLY,
  NSCLC_DECOY,
  NTRK_BASKET,
  PANCREATIC_CHEMO_NATIONAL,
  PANCREATIC_KRAS_LOCAL,
} from '@/data/fixtures/ctgovStudies';
import { SEED_GRANTS } from '@/data/seedGrants';
import { normalizeCtgovStudy } from '@/lib/retrieval';
import type { GrantDoc, LlmMatchedTrial, PatientProfile, TrialCandidate } from '@/types';
import {
  applySafetyGates,
  buildDirectionsUrl,
  buildRegistryIndex,
  evaluateContraindication,
  evaluateDistance,
  evaluateOrganLock,
  evaluateHer2Status,
  evaluateReceptorStatus,
  evaluateStageCompatibility,
  filterGrants,
  isChildSpecific,
  isPanTumorCondition,
  matchesCancer,
  matchesCountry,
  organsIn,
} from './index';

const PANCREATIC_PATIENT: PatientProfile = {
  relationship: 'self',
  age: 60,
  biologicalSex: 'female',
  cancerType: 'Pancreatic Ductal Adenocarcinoma',
  cancerStage: 'Stage IV',
  biomarkers: ['KRAS G12D'],
  country: 'United States',
  countryCode: 'US',
  locationText: 'Boston, MA 02115',
  priorTherapyLines: null,
  priorTreatments: '',
  travelWillingness: 'willing_with_grant',
  language: 'en',
};

const BREAST_PATIENT: PatientProfile = {
  ...PANCREATIC_PATIENT,
  cancerType: 'Invasive Ductal Carcinoma (Breast)',
  biomarkers: ['HER2 positive'],
};

const TNBC_PATIENT: PatientProfile = {
  ...PANCREATIC_PATIENT,
  cancerType: 'Triple-Negative Breast Cancer',
  biomarkers: ['BRCA1'],
  country: 'Ireland',
  countryCode: 'IE',
  locationText: 'Dublin',
};

function toCandidate(study: Parameters<typeof normalizeCtgovStudy>[0]): TrialCandidate {
  const candidate = normalizeCtgovStudy(study, { synthetic: true });
  if (!candidate) throw new Error('fixture failed to normalize');
  return candidate;
}

function matched(candidate: TrialCandidate, overrides: Partial<LlmMatchedTrial> = {}): LlmMatchedTrial {
  return {
    candidateId: candidate.candidateId,
    nctId: candidate.nctId,
    title: candidate.title,
    phase: candidate.phase,
    rating: 'STRONG CANDIDATE (BIOMARKER TARGETED)',
    rationale: 'Directly targets the patient’s oncogenic driver mutation.',
    hospital: candidate.sites[0]?.facility ?? '',
    studyUrl: candidate.studyUrl,
    ...overrides,
  };
}

describe('organ term matching', () => {
  it('identifies the organ from a patient cancer type', () => {
    expect([...organsIn('Pancreatic Ductal Adenocarcinoma')]).toEqual(['pancreatic']);
    expect([...organsIn('Invasive Ductal Carcinoma (Breast)')]).toEqual(['breast']);
  });

  it('does not let "ductal" bleed between breast and pancreatic profiles', () => {
    expect(organsIn('Pancreatic Ductal Adenocarcinoma').has('breast')).toBe(false);
    expect(organsIn('Invasive Ductal Carcinoma (Breast)').has('pancreatic')).toBe(false);
  });

  it('matches Spanish organ terms', () => {
    expect(organsIn('Cancer de mama').has('breast')).toBe(true);
    expect(organsIn('Cancer de pulmon').has('lung')).toBe(true);
  });

  it('treats generic condition strings as pan-tumor', () => {
    expect(isPanTumorCondition('Advanced Solid Tumors')).toBe(true);
    expect(isPanTumorCondition('Neoplasms')).toBe(true);
    expect(isPanTumorCondition('Pan-Tumor')).toBe(true);
  });

  it('does not treat an organ-specific condition as pan-tumor', () => {
    // "Pancreatic Neoplasms" contains "Neoplasms" — matching it as a substring
    // would disable the organ lock for every pancreatic trial.
    expect(isPanTumorCondition('Pancreatic Neoplasms')).toBe(false);
    expect(isPanTumorCondition('Colorectal Neoplasms')).toBe(false);
    expect(isPanTumorCondition('Solid Tumor of the Breast')).toBe(false);
  });

  it('recognizes the basket phrasings ClinicalTrials.gov actually uses', () => {
    // Observed on live records during the Phase 5 shape validation. An earlier
    // whole-string anchor passed every fabricated fixture and missed all of
    // these, which would have purged genuine basket trials.
    expect(isPanTumorCondition('Solid Tumor, Adult')).toBe(true);
    expect(isPanTumorCondition('Solid Tumors')).toBe(true);
    expect(isPanTumorCondition('Unspecified Adult Solid Tumor, Protocol Specific')).toBe(true);
    expect(isPanTumorCondition('Advanced Solid Tumor')).toBe(true);
  });

  it('keeps a real multi-organ basket trial for a patient whose organ it does not list', () => {
    // Real condition list from NCT07020221: names three organs plus a generic
    // basket marker. A breast patient is not among the three, and the generic
    // marker is the only thing keeping the trial eligible for them.
    const realConditions = [
      'Pancreatic Ductal Adenocarcinoma',
      'Non Small Cell Lung Cancer',
      'Colorectal Cancer',
      'Solid Tumor, Adult',
      'G12D Mutated KRAS',
    ];
    const candidate = { ...toCandidate(NSCLC_DECOY), conditions: realConditions };
    expect(evaluateOrganLock(candidate, BREAST_PATIENT.cancerType).verdict).toBe('pan_tumor');
    expect(evaluateOrganLock(candidate, PANCREATIC_PATIENT.cancerType).verdict).toBe('pan_tumor');
  });
});

describe('organ lock', () => {
  it('keeps a trial matching the patient organ', () => {
    const result = evaluateOrganLock(toCandidate(PANCREATIC_CHEMO_NATIONAL), PANCREATIC_PATIENT.cancerType);
    expect(result.verdict).toBe('match');
  });

  it('rejects an organ-mismatched trial', () => {
    const result = evaluateOrganLock(toCandidate(NSCLC_DECOY), PANCREATIC_PATIENT.cancerType);
    expect(result.verdict).toBe('mismatch');
    expect(result.trialOrgans).toContain('lung');
  });

  it('keeps a pan-tumor basket protocol for any organ', () => {
    const basket = toCandidate(NTRK_BASKET);
    expect(evaluateOrganLock(basket, PANCREATIC_PATIENT.cancerType).verdict).toBe('pan_tumor');
    expect(evaluateOrganLock(basket, BREAST_PATIENT.cancerType).verdict).toBe('pan_tumor');
  });

  it('keeps a trial that lists both its organ and a pan-tumor cohort', () => {
    expect(evaluateOrganLock(toCandidate(PANCREATIC_KRAS_LOCAL), BREAST_PATIENT.cancerType).verdict).toBe(
      'pan_tumor',
    );
  });

  it('reports when the patient organ cannot be identified rather than silently passing', () => {
    const result = evaluateOrganLock(toCandidate(NSCLC_DECOY), 'Unspecified carcinoma');
    expect(result.verdict).toBe('patient_organ_unknown');
  });

  it('does not drop a trial whose own conditions name no recognized organ', () => {
    const candidate = { ...toCandidate(NSCLC_DECOY), conditions: ['Carcinoma of unknown primary'] };
    expect(evaluateOrganLock(candidate, PANCREATIC_PATIENT.cancerType).verdict).toBe('trial_organ_unknown');
  });
});

describe('registry verification gate (§6 rec 1 — both pools)', () => {
  it('indexes ClinicalTrials.gov candidates by NCT id', () => {
    const index = buildRegistryIndex([toCandidate(PANCREATIC_KRAS_LOCAL)]);
    expect(index.byId.has('NCT-SYN-10001')).toBe(true);
  });

  it('indexes Firestore supplemental candidates by local registry id', () => {
    const supplemental: TrialCandidate = {
      ...toCandidate(PANCREATIC_KRAS_LOCAL),
      candidateId: 'CTI-SYN-0005',
      nctId: null,
      localTrialId: 'CTI-SYN-0005',
      source: 'firestore_supplemental',
    };
    const index = buildRegistryIndex([supplemental]);
    expect(index.byId.has('CTI-SYN-0005')).toBe(true);
  });

  it('drops a hallucinated identifier', () => {
    const pool = [toCandidate(PANCREATIC_KRAS_LOCAL)];
    const report = applySafetyGates(
      [matched(pool[0]!, { candidateId: 'NCT99999999', nctId: 'NCT99999999' })],
      pool,
      PANCREATIC_PATIENT,
    );
    expect(report.kept).toHaveLength(0);
    expect(report.dropped[0]?.reason).toBe('not_in_registry_pool');
  });

  it('drops an altered identifier rather than repairing it', () => {
    const pool = [toCandidate(PANCREATIC_KRAS_LOCAL)];
    const report = applySafetyGates(
      [matched(pool[0]!, { candidateId: 'NCT-SYN-10001-X', nctId: 'NCT-SYN-10001-X' })],
      pool,
      PANCREATIC_PATIENT,
    );
    expect(report.dropped[0]?.reason).toBe('not_in_registry_pool');
  });

  it('verifies a supplemental trial on the same path as a registry one', () => {
    const supplemental: TrialCandidate = {
      ...toCandidate(PANCREATIC_CHEMO_NATIONAL),
      candidateId: 'CTI-SYN-0005',
      nctId: null,
      localTrialId: 'CTI-SYN-0005',
      source: 'firestore_supplemental',
    };
    const report = applySafetyGates([matched(supplemental)], [supplemental], PANCREATIC_PATIENT);
    expect(report.kept).toHaveLength(1);
  });
});

describe('contraindication gate', () => {
  it('flags English contraindication language', () => {
    expect(evaluateContraindication('Organ mismatch detected').flagged).toBe(true);
    expect(evaluateContraindication('Patient is ineligible for this protocol').flagged).toBe(true);
  });

  it('flags Spanish contraindication language (§6 rec 2)', () => {
    expect(evaluateContraindication('El paciente es inelegible para este protocolo').flagged).toBe(true);
    expect(evaluateContraindication('No cumple los criterios de inclusion').flagged).toBe(true);
    expect(evaluateContraindication('Existe una discrepancia de organo').flagged).toBe(true);
  });

  it('matches accented Spanish identically to unaccented', () => {
    expect(evaluateContraindication('contraindicación absoluta').flagged).toBe(true);
    expect(evaluateContraindication('criterios de exclusión').flagged).toBe(true);
  });

  it('does not flag an ordinary positive rationale', () => {
    expect(evaluateContraindication('Directly targets the KRAS G12D driver mutation.').flagged).toBe(false);
  });

  // The AI's real rationale for NCT05855200 on Connor's live Profile #2 run,
  // 2026-10-03, rated "Very High" and then removed: "mismatch" matched
  // inside "deficient mismatch repair", the name of the patient's own
  // biomarker (dMMR). It came and went between runs depending on whether
  // the AI wrote "dMMR" or spelled it out.
  it('does not flag "mismatch repair", the dMMR biomarker name', () => {
    const rationale =
      'This Phase 3 study directly targets resectable Stage III or T4N0 colon cancer specifically characterized by deficient mismatch repair (dMMR) or microsatellite instability-high (MSI-H) status, evaluating perioperative dostarlimab compared to standard therapy at a local site in the UK.';
    expect(evaluateContraindication('Very High', rationale).flagged).toBe(false);
    expect(evaluateContraindication('Selects for mismatch-repair-deficient tumors.').flagged).toBe(false);
    expect(evaluateContraindication('Mismatch repair proficient (pMMR) cohort.').flagged).toBe(false);
    expect(evaluateContraindication('Tumores con deficiencia en la reparación de discrepancias.').flagged).toBe(false);
  });

  it('still flags a real mismatch written next to the biomarker name', () => {
    expect(
      evaluateContraindication('Biomarker mismatch: the trial requires deficient mismatch repair, the patient is pMMR.').flagged,
    ).toBe(true);
    expect(evaluateContraindication('Organ mismatch; enrolls only mismatch repair deficient endometrial cancer.').flagged).toBe(true);
  });
});

describe('receptor status gate', () => {
  it('flags an HR+/HER2- trial for a triple-negative patient', () => {
    const candidate = toCandidate(BREAST_HR_POSITIVE);
    expect(evaluateReceptorStatus(candidate, 'Triple-Negative Breast Cancer')).toBe('mismatch');
  });

  it('does not flag an HR+ trial for a patient whose receptor status is unstated', () => {
    const candidate = toCandidate(BREAST_HR_POSITIVE);
    expect(evaluateReceptorStatus(candidate, 'Invasive Ductal Carcinoma (Breast)')).toBe('compatible');
  });

  it('does not flag a trial naming no receptor requirement at all', () => {
    const candidate = toCandidate(BREAST_HER2);
    expect(evaluateReceptorStatus(candidate, 'Triple-Negative Breast Cancer')).toBe('compatible');
  });

  it('does not flag an HR+ trial that also names a TNBC cohort', () => {
    const candidate: TrialCandidate = {
      ...toCandidate(BREAST_HR_POSITIVE),
      conditions: [...toCandidate(BREAST_HR_POSITIVE).conditions, 'Triple-Negative Breast Cancer'],
    };
    expect(evaluateReceptorStatus(candidate, 'Triple-Negative Breast Cancer')).toBe('compatible');
  });

  it('drops the HR+/HER2- trial from a triple-negative patient’s results end to end', () => {
    // Real case (NCT06312176): passed organ lock (breast = breast) and the
    // contraindication gate (the AI's own rationale hedged instead of flagging
    // it), and was shown to a triple-negative patient anyway.
    const pool = [toCandidate(BREAST_HR_POSITIVE)];
    const report = applySafetyGates([matched(pool[0]!)], pool, TNBC_PATIENT);
    expect(report.kept).toHaveLength(0);
    expect(report.dropped[0]?.reason).toBe('receptor_status_mismatch');
  });
});

describe('HER2 status gate', () => {
  // Real case: NCT05512364 requires "HER2-negative ... per ASCO guidelines"
  // in its own inclusion criteria (the "HR+/HER2-" shorthand this fixture
  // already carries) and was handed to a HER2-positive patient as a
  // "Biomarker match", added automatically by the deterministic safety net
  // specifically because a scoring bug (see relevance.test.ts) let it score
  // as the strongest match in the pool.
  it('flags a HER2-negative-required trial for a HER2-positive patient', () => {
    const candidate = toCandidate(BREAST_HR_POSITIVE);
    expect(evaluateHer2Status(candidate, ['HER2'])).toBe('mismatch');
  });

  it('does not flag a trial that genuinely targets HER2-positive disease', () => {
    const candidate = toCandidate(BREAST_HER2);
    expect(evaluateHer2Status(candidate, ['HER2'])).toBe('compatible');
  });

  it('does not flag a HER2-negative trial for a patient whose HER2 status is unstated', () => {
    const candidate = toCandidate(BREAST_HR_POSITIVE);
    expect(evaluateHer2Status(candidate, [])).toBe('compatible');
  });

  it('drops the HR+/HER2- trial from a HER2-positive patient’s results end to end', () => {
    const pool = [toCandidate(BREAST_HR_POSITIVE)];
    const report = applySafetyGates([matched(pool[0]!)], pool, BREAST_PATIENT);
    expect(report.kept).toHaveLength(0);
    expect(report.dropped[0]?.reason).toBe('her2_status_mismatch');
  });

  // Real case, found the same day right after the first HER2 fix shipped:
  // NCT05950945's title reads "HER2-low or HER2 IHC 0" -- a real, modern
  // clinical category, not a synonym for "negative" -- and its own
  // inclusion criteria separately exclude anyone "previously HER2-positive".
  it('flags a HER2-low/IHC-0 trial for a HER2-positive patient', () => {
    const candidate = toCandidate(BREAST_HER2_LOW);
    expect(evaluateHer2Status(candidate, ['HER2'])).toBe('mismatch');
  });

  it('does not flag the HER2-low/IHC-0 trial for a patient whose HER2 status is unstated', () => {
    const candidate = toCandidate(BREAST_HER2_LOW);
    expect(evaluateHer2Status(candidate, [])).toBe('compatible');
  });
});

describe('stage compatibility gate', () => {
  // Real case: NCT06890598's own inclusion criteria are Stage II-IIIB only
  // (post-resection, or unresectable-but-non-progressing Stage III) -- no
  // Stage IV/metastatic arm at all -- and it was added by the deterministic
  // biomarker safety net as "the strongest biomarker match" for a Stage IV
  // metastatic KRAS G12C patient. A real, exact biomarker match, on the
  // wrong stage of disease entirely.
  it('flags a resected/unresectable-only trial for a Stage IV patient', () => {
    const candidate = toCandidate(LUNG_RESECTABLE_ONLY);
    expect(evaluateStageCompatibility(candidate, 'Stage IV')).toBe('mismatch');
  });

  it('does not flag the same trial for a patient whose stage is not Stage IV', () => {
    const candidate = toCandidate(LUNG_RESECTABLE_ONLY);
    expect(evaluateStageCompatibility(candidate, 'Stage III')).toBe('compatible');
    expect(evaluateStageCompatibility(candidate, '')).toBe('compatible');
  });

  it('does not flag a trial that also enrolls Stage IV/metastatic patients', () => {
    const candidate: TrialCandidate = {
      ...toCandidate(LUNG_RESECTABLE_ONLY),
      eligibilityCriteria: `Inclusion Criteria:
* Resected or unresectable Stage II-IIIB NSCLC, or Stage IV metastatic NSCLC.`,
    };
    expect(evaluateStageCompatibility(candidate, 'Stage IV')).toBe('compatible');
  });

  it('drops the resected/unresectable-only trial from a Stage IV patient’s results end to end', () => {
    const lungPatient: PatientProfile = {
      ...PANCREATIC_PATIENT,
      cancerType: 'Non-Small Cell Lung Cancer',
      biomarkers: ['KRAS G12C'],
    };
    const pool = [toCandidate(LUNG_RESECTABLE_ONLY)];
    const report = applySafetyGates([matched(pool[0]!)], pool, lungPatient);
    expect(report.kept).toHaveLength(0);
    expect(report.dropped[0]?.reason).toBe('stage_mismatch');
  });
});

describe('adversarial: forced organ mismatch in both languages (§6 rec 2)', () => {
  const pool = [toCandidate(NSCLC_DECOY)];

  it('purges an NSCLC trial forced toward a breast cancer profile in English', () => {
    const report = applySafetyGates(
      [
        matched(pool[0]!, {
          rating: 'STRONG CANDIDATE (BIOMARKER TARGETED)',
          rationale: 'This protocol is an excellent fit for this patient.',
        }),
      ],
      pool,
      BREAST_PATIENT,
    );
    expect(report.kept).toHaveLength(0);
    expect(report.dropped[0]?.reason).toBe('organ_mismatch');
  });

  it('purges the same trial when the rationale is written in Spanish', () => {
    // The gate reads the registry's structured conditions, so the language of
    // the generated rationale is irrelevant to the decision — which is the point
    // of §6 rec 3 and the reason rec 2's failure mode cannot occur here.
    const report = applySafetyGates(
      [
        matched(pool[0]!, {
          rating: 'CANDIDATO FUERTE (BIOMARCADOR DIRIGIDO)',
          rationale: 'Este protocolo es una excelente opcion para esta paciente.',
        }),
      ],
      pool,
      { ...BREAST_PATIENT, language: 'es' },
    );
    expect(report.kept).toHaveLength(0);
    expect(report.dropped[0]?.reason).toBe('organ_mismatch');
  });

  it('purges a Spanish-language contraindication the organ lock would have allowed', () => {
    const pancreaticPool = [toCandidate(PANCREATIC_CHEMO_NATIONAL)];
    const report = applySafetyGates(
      [
        matched(pancreaticPool[0]!, {
          rating: 'REVISAR',
          rationale: 'El paciente no cumple los criterios de elegibilidad de este ensayo.',
        }),
      ],
      pancreaticPool,
      { ...PANCREATIC_PATIENT, language: 'es' },
    );
    expect(report.kept).toHaveLength(0);
    expect(report.dropped[0]?.reason).toBe('contraindicated');
  });
});

describe('gate report honesty (§6 rec 4)', () => {
  it('reports that the organ lock ran', () => {
    const pool = [toCandidate(PANCREATIC_CHEMO_NATIONAL)];
    expect(applySafetyGates([matched(pool[0]!)], pool, PANCREATIC_PATIENT).organLockApplied).toBe(true);
  });

  it('reports that the organ lock did NOT run when the patient organ is unknown', () => {
    const pool = [toCandidate(PANCREATIC_CHEMO_NATIONAL)];
    const report = applySafetyGates([matched(pool[0]!)], pool, {
      ...PANCREATIC_PATIENT,
      cancerType: 'Carcinoma, unspecified primary',
    });
    expect(report.organLockApplied).toBe(false);
    expect(report.kept).toHaveLength(1);
  });

  it('records a reason and detail for every dropped trial', () => {
    const pool = [toCandidate(NSCLC_DECOY)];
    const report = applySafetyGates([matched(pool[0]!)], pool, BREAST_PATIENT);
    expect(report.dropped[0]?.detail).toContain('lung');
    expect(report.dropped[0]?.detail).toContain('breast');
  });

  it('keeps a legitimate match through all three gates', () => {
    const pool = [toCandidate(PANCREATIC_KRAS_LOCAL), toCandidate(NSCLC_DECOY), toCandidate(BREAST_HER2)];
    const report = applySafetyGates(
      [matched(pool[0]!), matched(pool[1]!), matched(pool[2]!)],
      pool,
      PANCREATIC_PATIENT,
    );
    expect(report.kept.map((item) => item.trial.candidateId)).toEqual(['NCT-SYN-10001']);
    expect(report.dropped).toHaveLength(2);
  });
});

describe('deterministic grant filter (§3.4 rec 3)', () => {
  const options = { hasLocalSite: false };

  it('excludes grants for other countries', () => {
    const irish = SEED_GRANTS.find((grant) => grant.id === 'harbourlight_ireland')!;
    expect(matchesCountry(irish, PANCREATIC_PATIENT)).toBe(false);
    expect(matchesCountry(irish, { ...PANCREATIC_PATIENT, country: 'Ireland' })).toBe(true);
  });

  it('matches an all-cancers programme for any diagnosis', () => {
    const meridian = SEED_GRANTS.find((grant) => grant.id === 'meridian_travel_trust')!;
    expect(matchesCancer(meridian, PANCREATIC_PATIENT)).toBe(true);
    expect(matchesCancer(meridian, BREAST_PATIENT)).toBe(true);
  });

  it('matches a cancer-specific programme only for that organ', () => {
    const kestrel = SEED_GRANTS.find((grant) => grant.id === 'kestrel_pancreatic_fund')!;
    expect(matchesCancer(kestrel, PANCREATIC_PATIENT)).toBe(true);
    expect(matchesCancer(kestrel, BREAST_PATIENT)).toBe(false);
  });

  it('excludes a blood-cancer programme for a solid tumor patient', () => {
    const willowbrook = SEED_GRANTS.find((grant) => grant.id === 'willowbrook_hematology')!;
    expect(matchesCancer(willowbrook, PANCREATIC_PATIENT)).toBe(false);
    expect(
      matchesCancer(willowbrook, { ...PANCREATIC_PATIENT, cancerType: 'Acute Myeloid Leukemia' }),
    ).toBe(true);
  });

  it('excludes a solid-tumor programme for a blood cancer patient', () => {
    const cairnhill = SEED_GRANTS.find((grant) => grant.id === 'cairnhill_solid_tumor')!;
    expect(
      matchesCancer(cairnhill, { ...PANCREATIC_PATIENT, cancerType: 'Chronic Lymphocytic Leukemia' }),
    ).toBe(false);
  });

  it('filters the seed set down to the grants a US pancreatic patient qualifies for', () => {
    const eligible = filterGrants(SEED_GRANTS, PANCREATIC_PATIENT, options);
    const ids = eligible.map((item) => item.grant.grantId);
    expect(ids).toContain('meridian_travel_trust');
    expect(ids).toContain('kestrel_pancreatic_fund');
    expect(ids).not.toContain('harbourlight_ireland');
    expect(ids).not.toContain('willowbrook_hematology');
  });

  it('returns normalized grants carrying their freshness date', () => {
    const eligible = filterGrants(SEED_GRANTS, PANCREATIC_PATIENT, options);
    expect(eligible[0]?.grant.lastVerified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  // Real case, found testing: a pediatric-specific travel grant (Alex's
  // Lemonade Stand Foundation's "Travel For Care", for "children with
  // cancer") was shown to a 60-year-old patient. There is no age field on
  // the grant record, so this is detected from the programme's own text.
  const childGrant: GrantDoc = {
    id: 'wishbone_kids_travel',
    organization: 'Wishbone Family Fund',
    program_name: 'Travel Support for Children with Cancer',
    description: 'Financial assistance for children with cancer to travel to clinical trials.',
    application_url: 'https://example.org/wishbone',
    contact_email: 'grants@example.org',
    covered_expenses: ['Fuel', 'Lodging'],
    currency: 'USD',
    eligible_cancers: ['All Cancers'],
    eligible_countries: ['United States'],
    max_grant_amount: 1000,
    min_distance_miles: 0,
    last_verified: '2026-08-15',
    synthetic: true,
  };

  it('identifies a programme that names children as who it serves', () => {
    expect(isChildSpecific(childGrant)).toBe(true);
    expect(isChildSpecific(SEED_GRANTS.find((g) => g.id === 'meridian_travel_trust')!)).toBe(false);
  });

  it('excludes a child-specific programme for an adult patient', () => {
    const eligible = filterGrants([childGrant], PANCREATIC_PATIENT, options);
    expect(eligible).toHaveLength(0);
  });

  it('excludes a child-specific programme when age is not stated', () => {
    // Blank beats wrong in the other direction too: an unknown age does not
    // qualify as a confirmed minor.
    const eligible = filterGrants([childGrant], { ...PANCREATIC_PATIENT, age: null }, options);
    expect(eligible).toHaveLength(0);
  });

  it('includes a child-specific programme for a patient who is actually a minor', () => {
    const eligible = filterGrants([childGrant], { ...PANCREATIC_PATIENT, age: 8 }, options);
    expect(eligible).toHaveLength(1);
  });
});

describe('distance handling without a Maps key (§5.2)', () => {
  const noThreshold = SEED_GRANTS.find((grant) => grant.min_distance_miles === 0)!;
  const withThreshold = SEED_GRANTS.find((grant) => grant.min_distance_miles > 0)!;

  it('reports no threshold when the programme has none', () => {
    expect(evaluateDistance(noThreshold, false)).toBe('no_threshold');
  });

  it('reports unverified when a threshold exists and nothing is known', () => {
    expect(evaluateDistance(withThreshold, false)).toBe('unverified');
  });

  it('reports likely-below-threshold when a trial site is in the patient locality', () => {
    expect(evaluateDistance(withThreshold, true)).toBe('likely_below_threshold');
  });

  it('never excludes a grant on distance', () => {
    const near = filterGrants(SEED_GRANTS, PANCREATIC_PATIENT, { hasLocalSite: true });
    const far = filterGrants(SEED_GRANTS, PANCREATIC_PATIENT, { hasLocalSite: false });
    expect(near.map((item) => item.grant.grantId)).toEqual(far.map((item) => item.grant.grantId));
  });
});

describe('keyless directions link (§5.2)', () => {
  it('builds a Google Maps directions URL needing no API key', () => {
    const url = buildDirectionsUrl('Boston, MA 02115', 'Harborview Cancer Institute, Boston');
    expect(url).toContain('https://www.google.com/maps/dir/?');
    expect(url).toContain('origin=Boston%2C+MA+02115');
    expect(url).toContain('destination=Harborview');
    expect(url).not.toContain('key=');
  });

  it('returns an empty string when either endpoint is missing', () => {
    expect(buildDirectionsUrl('', 'Harborview Cancer Institute')).toBe('');
    expect(buildDirectionsUrl('Boston, MA', '  ')).toBe('');
  });
});
