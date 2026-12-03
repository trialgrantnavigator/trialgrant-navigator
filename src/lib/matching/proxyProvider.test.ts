import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PatientProfile, TrialCandidate } from '@/types';
import { createProxyProvider, type PageVisibility } from './proxyProvider';

const PATIENT: PatientProfile = {
  relationship: 'self', age: 58, biologicalSex: 'female',
  cancerType: 'Lung Cancer', cancerStage: 'Stage IV', biomarkers: [],
  priorTherapyLines: null, priorTreatments: '',
  country: 'United States', countryCode: 'US', locationText: 'Houston, TX',
  travelWillingness: 'willing_with_grant', language: 'en',
};

const CANDIDATE: TrialCandidate = {
  candidateId: 'NCT00000001', nctId: 'NCT00000001', localTrialId: null,
  source: 'clinicaltrials_gov', tiers: ['tierA_national'], title: 'A Lung Study',
  phase: 'Phase 2', studyType: 'Interventional', primaryPurpose: 'TREATMENT',
  minAgeYears: null, maxAgeYears: null, eligibleSex: 'ALL', eligibilityCriteria: '',
  conditions: ['Lung Cancer'], biomarkers: [], recruitingStatus: 'recruiting',
  briefSummary: '', sites: [], studyUrl: 'https://clinicaltrials.gov/study/NCT00000001',
  lastSyncedUtc: null, synthetic: true,
};

const AI_PICK = { candidateId: 'NCT00000001', nctId: 'NCT00000001', title: 'From the AI' };

/** A page whose visibility the test controls. */
function fakePage(hidden = false) {
  const listeners = new Set<() => void>();
  const page: PageVisibility & { set(h: boolean): void } = {
    isHidden: () => hidden,
    onChange: (cb) => { listeners.add(cb); return () => listeners.delete(cb); },
    set: (h) => { hidden = h; listeners.forEach((cb) => cb()); },
  };
  return page;
}

const ok = () => new Response(JSON.stringify({ matchedTrials: [AI_PICK] }), { status: 200 });

afterEach(() => vi.unstubAllGlobals());

describe('createProxyProvider — leaving the page mid-search', () => {
  it('asks the AI again once the person is back, instead of falling back', async () => {
    // Connor, 2026-10-15: switching apps on an iPhone while the AI worked
    // cut the connection, and results came back "Sorted without AI".
    const page = fakePage();
    const fetchMock = vi.fn()
      .mockImplementationOnce(async () => {
        page.set(true); // phone goes to the background mid-request
        throw new TypeError('Load failed');
      })
      .mockImplementationOnce(async () => ok());
    vi.stubGlobal('fetch', fetchMock);
    const onDegrade = vi.fn();

    const pending = createProxyProvider({ visibility: page, onDegrade }).match(PATIENT, [CANDIDATE], 'en');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1); // waits while still in the background
    page.set(false);

    const result = await pending;
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onDegrade).not.toHaveBeenCalled();
    expect(result.map((t) => t.title)).toEqual(['From the AI']);
  });

  it('asks again each time the person comes back, up to 3 tries', async () => {
    // 2026-10-23 beta: the phone left the page during the first AI wait and
    // again during the retry; with one retry the search fell back though
    // the server answered both times.
    const page = fakePage();
    const lost = async () => {
      page.set(true);
      throw new TypeError('Load failed');
    };
    const fetchMock = vi.fn().mockImplementationOnce(lost).mockImplementationOnce(lost).mockImplementationOnce(async () => ok());
    vi.stubGlobal('fetch', fetchMock);
    const onDegrade = vi.fn();

    const pending = createProxyProvider({ visibility: page, onDegrade }).match(PATIENT, [CANDIDATE], 'en');
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    page.set(false);
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    page.set(false);

    const result = await pending;
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(onDegrade).not.toHaveBeenCalled();
    expect(result.map((t) => t.title)).toEqual(['From the AI']);
  });

  it('gives up after 3 tries', async () => {
    const page = fakePage();
    const fetchMock = vi.fn().mockImplementation(async () => {
      page.set(true);
      queueMicrotask(() => page.set(false));
      throw new TypeError('Load failed');
    });
    vi.stubGlobal('fetch', fetchMock);
    const onDegrade = vi.fn();

    await createProxyProvider({ visibility: page, onDegrade }).match(PATIENT, [CANDIDATE], 'en');
    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(onDegrade).toHaveBeenCalledWith('network_error');
  });

  it('still falls back at once when the connection fails with the page in view', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('Load failed'));
    vi.stubGlobal('fetch', fetchMock);
    const onDegrade = vi.fn();

    const result = await createProxyProvider({ visibility: fakePage(), onDegrade }).match(PATIENT, [CANDIDATE], 'en');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onDegrade).toHaveBeenCalledWith('network_error');
    expect(result.length).toBeGreaterThan(0); // the no-AI ranking
  });

  it('does not retry a refusal from the server, even after leaving the page', async () => {
    const page = fakePage();
    const fetchMock = vi.fn().mockImplementation(async () => {
      page.set(true);
      return new Response(JSON.stringify({ code: 'rate_limited' }), { status: 429 });
    });
    vi.stubGlobal('fetch', fetchMock);
    const onDegrade = vi.fn();

    await createProxyProvider({ visibility: page, onDegrade }).match(PATIENT, [CANDIDATE], 'en');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(onDegrade).toHaveBeenCalledWith('rate_limited');
  });
});
