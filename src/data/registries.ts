/** Source registries for supplemental (non-NCT) international trials. Design doc §3.3. */

export interface RegistryMeta {
  registry: string;
  source: string;
  sourceType: string;
  /** URL template for a real record. `{id}` is the local trial id. */
  urlTemplate: string;
}

export const REGISTRIES = {
  ANZCTR: {
    registry: 'ANZCTR',
    source: 'Australian New Zealand Clinical Trials Registry',
    sourceType: 'National registry',
    urlTemplate: 'https://www.anzctr.org.au/Trial/Registration/TrialReview.aspx?id={id}',
  },
  CTI: {
    registry: 'CTI',
    source: 'Cancer Trials Ireland',
    sourceType: 'National registry',
    urlTemplate: 'https://www.cancertrials.ie/trials/{id}',
  },
  EUCTR: {
    registry: 'EU-CTR',
    source: 'EU Clinical Trials Register',
    sourceType: 'Regional registry',
    urlTemplate: 'https://www.clinicaltrialsregister.eu/ctr-search/trial/{id}',
  },
} as const satisfies Record<string, RegistryMeta>;

export type RegistryKey = keyof typeof REGISTRIES;
