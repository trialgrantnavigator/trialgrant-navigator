import { describe, expect, it } from 'vitest';
import { TRIAL_HELP } from '@/data/trialHelp';
import type { PatientProfile } from '@/types';
import { trialHelpFor } from './trialHelp';

const base: PatientProfile = {
  relationship: 'self', age: 60, biologicalSex: 'female',
  cancerType: 'Lung Cancer', cancerStage: 'Stage IV', biomarkers: [],
  priorTherapyLines: null, priorTreatments: '',
  country: 'United States', countryCode: 'US', locationText: 'Chicago, IL',
  travelWillingness: 'willing_with_grant', language: 'en',
};
const ids = (p: Partial<PatientProfile>) => trialHelpFor({ ...base, ...p }).map((s) => s.id);

describe('people to talk to', () => {
  it('puts the line for the cancer first, then the general line', () => {
    expect(ids({})).toEqual(['go2_lungmatch', 'nci_cis']);
    expect(ids({ cancerType: 'Pancreatic Cancer' })).toEqual(['pancan_patient_services', 'nci_cis']);
    expect(ids({ cancerType: 'Breast Cancer' })).toEqual(['komen_helpline', 'nci_cis']);
  });

  it('gives myeloma both the myeloma and the blood cancer nurses', () => {
    expect(ids({ cancerType: 'Multiple Myeloma' })).toEqual(['bcu_ctsc', 'mmrf_navigation', 'nci_cis']);
    expect(ids({ cancerType: 'Acute Myeloid Leukemia' })).toEqual(['bcu_ctsc', 'nci_cis']);
  });

  it('never offers a line for another cancer', () => {
    expect(ids({ cancerType: 'Prostate Cancer' })).toEqual(['nci_cis']);
    expect(ids({ cancerType: 'Colorectal Cancer' })).not.toContain('bcu_ctsc');
  });

  it('only offers lines in the patient’s own country', () => {
    expect(ids({ country: 'United Kingdom', countryCode: 'GB' })).toEqual(['cruk_nurses']);
    expect(ids({ country: 'Canada', countryCode: 'CA' })).toEqual(['ccs_helpline']);
    expect(ids({ country: 'Ireland', countryCode: 'IE' })).toEqual(['ics_support_line']);
    expect(ids({ country: 'Australia', countryCode: 'AU' })).toEqual(['cancer_council_131120']);
    expect(ids({ country: 'Germany', countryCode: 'DE' })).toEqual([]);
  });

  it('has a source, a check date and both languages on every record', () => {
    for (const s of TRIAL_HELP) {
      expect(s.source_url).toMatch(/^https:\/\//);
      expect(s.last_verified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(s.phone).toMatch(/\d/);
      expect(s.description.en && s.description.es).toBeTruthy();
      if (s.hours) expect(s.hours.en && s.hours.es).toBeTruthy();
    }
    expect(new Set(TRIAL_HELP.map((s) => s.id)).size).toBe(TRIAL_HELP.length);
  });
});
