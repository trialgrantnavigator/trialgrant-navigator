/**
 * Candidate pool assembly. Design doc §6 Layer 2 + Layer 3.
 *
 * Runs the tier fan-out, merges duplicates, folds in Firestore supplemental
 * trials, and tags site-level proximity. The result is the pool the registry
 * verification gate checks against in Phase 4 — so it must contain *both* the
 * live-registry candidates and the Firestore ones, per §6 Layer 4 rec 1.
 */

import type {
  PatientProfile,
  RetrievalTier,
  SupplementalTrialDoc,
  TrialCandidate,
} from '@/types';
import { normalizeSupplementalTrial } from '@/lib/normalize';
import { normalizeCtgovStudy } from './ctgovNormalize';
import { buildTierQueries } from './query';
import { buildIsrctnQuery } from './isrctnQuery';
import { geocodePatient, hasOpenSiteInCountry, resolveLocation, tagLocalSites } from './proximity';
import type { ResolvedLocation } from './geo';
import { evaluateRelevance, type ExclusionReason } from './relevance';
import type { TrialSearchTransport } from './transport';

const OPEN_STATUSES = new Set(['recruiting', 'not_yet_recruiting', 'enrolling_by_invitation']);

/** NCT IDs per lookup; the IDs travel in the URL. */
const LOOKUP_BATCH = 100;

export interface AssemblePoolOptions {
  transport: TrialSearchTransport;
  /** Firestore `supplemental_trials` documents. Read directly by the client (§5). */
  supplementalTrials: SupplementalTrialDoc[];
  /** NCI CTRP is off until the proxy exists and a key is configured (§3.2). */
  enableNci?: boolean;
  /**
   * Off by default pending the UK-launch regulatory question (progress.md,
   * "get it ready, gate it"). Even when on, only queried for a UK-resolved
   * profile — ISRCTN is a UK registry, and a trial with no UK site would be
   * dropped by the country filter below anyway, so querying it for other
   * countries would only spend the request for nothing.
   */
  enableIsrctn?: boolean;
}

export interface CandidatePool {
  candidates: TrialCandidate[];
  /** Where the patient was resolved to, and whether coordinates were obtained. */
  resolvedLocation: ResolvedLocation;
  /** Per-tier counts, for the provenance line shown to users (§10 Screen 5). */
  tierCounts: Partial<Record<RetrievalTier, number>>;
  transportName: string;
  /** How many were retrieved before relevance/eligibility filtering. */
  retrieved: number;
  /** Why retrieved candidates were set aside. Not safety drops — see relevance.ts. */
  filtered: Partial<Record<ExclusionReason, number>>;
}

/**
 * Fills in what one registry knows and the other does not, rather than picking
 * a winner.
 *
 * NCI site records carry coordinates; ClinicalTrials.gov records often do not,
 * and §5.2 forbids calling a geocoding service, so without this a trial listed
 * in both would show "United States" where it could have shown a real distance.
 * ClinicalTrials.gov stays the base record because its study status and site
 * list are the more current of the two — the question is not which source is
 * better, it is which field each source is better at.
 */
export function backfillSiteCoordinates(
  base: TrialCandidate,
  other: TrialCandidate,
): TrialCandidate {
  // Corroboration is recorded whether or not any coordinate was filled: the
  // fact that a second registry lists the same trial is worth showing on its
  // own, and it is the only way to tell from the outside that the second
  // source is contributing at all.
  const withSource: TrialCandidate = {
    ...base,
    corroboratedBy: [...new Set([...(base.corroboratedBy ?? []), other.source])],
  };

  const located = other.sites.filter((site) => site.lat !== null && site.lon !== null);
  if (located.length === 0) return withSource;

  const byCity = new Map<string, (typeof located)[number]>();
  for (const site of located) {
    const key = `${site.city.toLowerCase()}|${site.country.toLowerCase()}`;
    if (!byCity.has(key)) byCity.set(key, site);
  }

  let filled = 0;
  const sites = withSource.sites.map((site) => {
    if (site.lat !== null && site.lon !== null) return site;
    const match = byCity.get(`${site.city.toLowerCase()}|${site.country.toLowerCase()}`);
    if (!match) return site;
    filled += 1;
    return { ...site, lat: match.lat, lon: match.lon };
  });

  return filled > 0 ? { ...withSource, sites } : withSource;
}

function mergeCandidate(existing: TrialCandidate, incoming: TrialCandidate): TrialCandidate {
  return {
    ...existing,
    tiers: [...new Set([...existing.tiers, ...incoming.tiers])],
    // Keep whichever record knows about more sites; the narrow tiers sometimes
    // return a location subset.
    sites: incoming.sites.length > existing.sites.length ? incoming.sites : existing.sites,
  };
}

/**
 * Supplemental records matching the patient's country. Cancer-type filtering is
 * left to the organ lock in Phase 4 rather than being duplicated here — one
 * place deciding organ relevance is easier to reason about than two, and the
 * gate is the one that has to be right.
 */
function selectSupplemental(
  docs: SupplementalTrialDoc[],
  profile: PatientProfile,
): TrialCandidate[] {
  return docs
    .filter((doc) => doc.Country_code === profile.countryCode)
    .filter((doc) => OPEN_STATUSES.has(doc.recruiting_status))
    .map(normalizeSupplementalTrial);
}

/**
 * A trial NCI returned that the searches above did not. Those searches ask
 * ClinicalTrials.gov only for open trials, so a trial closed there never
 * enters from that side and its NCI record, which still says "Active", looks
 * like an open trial nobody else found. NCT05902169 (active, not recruiting)
 * reached a Baltimore patient as "Recruiting near you"; NCT05932862 an ovarian
 * patient; NCT06129747, which excludes BRCA carriers, a BRCA1 patient (Muse
 * test, 2026-11-06). Looked up by ID, the trial is either dropped as closed or
 * replaced by the same record every other trial uses. A failed lookup keeps
 * the NCI record, for the same reason a failed NCI search keeps the rest.
 */
async function reconcileNciOnly(byId: Map<string, TrialCandidate>, transport: TrialSearchTransport): Promise<void> {
  const ids = [...byId.values()].filter((c) => c.source === 'nci_ctrp' && c.nctId).map((c) => c.candidateId);
  const batches = Array.from({ length: Math.ceil(ids.length / LOOKUP_BATCH) }, (_, i) =>
    ids.slice(i * LOOKUP_BATCH, (i + 1) * LOOKUP_BATCH),
  );

  await Promise.all(
    batches.map(async (batch) => {
      const response = await transport
        .searchClinicalTrialsGov('tierB_indication', { 'filter.ids': batch.join(','), pageSize: LOOKUP_BATCH, countTotal: false })
        .catch(() => null);
      for (const study of response?.studies ?? []) {
        const record = normalizeCtgovStudy(study, { synthetic: transport.synthetic });
        const nci = record && byId.get(record.candidateId);
        if (!record || !nci) continue;
        if (!OPEN_STATUSES.has(record.recruitingStatus)) byId.delete(record.candidateId);
        else byId.set(record.candidateId, backfillSiteCoordinates({ ...record, tiers: nci.tiers }, nci));
      }
    }),
  );
}

export async function assembleCandidatePool(
  profile: PatientProfile,
  options: AssemblePoolOptions,
): Promise<CandidatePool> {
  const { transport, supplementalTrials } = options;
  const byId = new Map<string, TrialCandidate>();
  const tierCounts: Partial<Record<RetrievalTier, number>> = {};

  // Located on the device before anything is sent, so the "near you"
  // searches can ask for a radius (query.ts localArea). A table that fails
  // to load means a city-name search, as before, never no search.
  const anchor = await geocodePatient(profile).catch(() => null);
  const queries = buildTierQueries(profile, anchor);
  const responses = await Promise.all(
    queries.map(async ({ tier, params }) => ({
      tier,
      response: await transport.searchClinicalTrialsGov(tier, params),
    })),
  );

  for (const { tier, response } of responses) {
    let kept = 0;
    for (const study of response.studies ?? []) {
      const candidate = normalizeCtgovStudy(study, { synthetic: transport.synthetic });
      if (!candidate) continue;
      if (!OPEN_STATUSES.has(candidate.recruitingStatus)) continue;

      kept += 1;
      const withTier: TrialCandidate = { ...candidate, tiers: [tier] };
      const existing = byId.get(candidate.candidateId);
      byId.set(
        candidate.candidateId,
        existing ? mergeCandidate(existing, withTier) : withTier,
      );
    }
    tierCounts[tier] = kept;
  }

  if (options.enableNci) {
    // A second source must never cost us the first. The transport already
    // returns [] for a non-ok response, but a timeout or a network error
    // throws, and by this point the ClinicalTrials.gov candidates are already
    // in hand — losing the whole search to a slow supplementary registry would
    // be a strictly worse outcome than not querying it at all.
    let nciCandidates: TrialCandidate[] = [];
    try {
      nciCandidates = await transport.searchNci({ cancerType: profile.cancerType });
    } catch {
      nciCandidates = [];
    }
    for (const candidate of nciCandidates) {
      const existing = byId.get(candidate.candidateId);
      // A trial registered in both keeps its ClinicalTrials.gov record, whose
      // status and site list are more current; the ~85-90% overlap noted in
      // §3.2 makes this the common case, not the exception. But discarding the
      // NCI record wholesale threw away the coordinates it carries and
      // ClinicalTrials.gov often omits, which is the difference between
      // showing a distance and showing a country.
      if (!existing) {
        byId.set(candidate.candidateId, candidate);
      } else {
        byId.set(candidate.candidateId, backfillSiteCoordinates(existing, candidate));
      }
    }
    await reconcileNciOnly(byId, transport);
  }

  if (options.enableIsrctn && profile.countryCode === 'GB') {
    // Same never-cost-the-primary-search rule as NCI above.
    let isrctnCandidates: TrialCandidate[] = [];
    try {
      isrctnCandidates = await transport.searchIsrctn(buildIsrctnQuery(profile));
    } catch {
      isrctnCandidates = [];
    }
    for (const candidate of isrctnCandidates) {
      // ISRCTN's own id is the primary key (candidateId), so a trial cross-
      // registered on ClinicalTrials.gov -- keyed there by NCT id -- needs an
      // explicit lookup rather than a natural key collision, unlike the NCI
      // merge above where both sources key by NCT id already.
      const existing = candidate.nctId ? byId.get(candidate.nctId) : undefined;
      if (existing) {
        byId.set(existing.candidateId, {
          ...existing,
          corroboratedBy: [...new Set([...(existing.corroboratedBy ?? []), candidate.source])],
        });
      } else if (!byId.has(candidate.candidateId)) {
        byId.set(candidate.candidateId, candidate);
      }
    }
  }

  for (const candidate of selectSupplemental(supplementalTrials, profile)) {
    if (!byId.has(candidate.candidateId)) byId.set(candidate.candidateId, candidate);
  }

  // Anchors the patient to a coordinate — from the bundled ZIP/city table
  // first, the retrieved sites as a fallback — which is what makes true
  // distance possible without calling any geocoding *service* (§5.2).
  const resolved = await resolveLocation(profile, [...byId.values()]);

  const filtered: Partial<Record<ExclusionReason, number>> = {};

  const withSites = [...byId.values()]
    .map((candidate) => tagLocalSites(candidate, profile, resolved))
    .filter((candidate) => {
      if (candidate.source === 'firestore_supplemental') return true;
      if (hasOpenSiteInCountry(candidate, profile.countryCode)) return true;
      filtered.no_open_site_in_country = (filtered.no_open_site_in_country ?? 0) + 1;
      return false;
    });
  const candidates = withSites.filter((candidate) => {
    const verdict = evaluateRelevance(candidate, profile);
    if (!verdict.keep && verdict.reason) {
      filtered[verdict.reason] = (filtered[verdict.reason] ?? 0) + 1;
    }
    return verdict.keep;
  });

  return {
    candidates,
    tierCounts,
    transportName: transport.name,
    retrieved: withSites.length,
    filtered,
    resolvedLocation: resolved,
  };
}
