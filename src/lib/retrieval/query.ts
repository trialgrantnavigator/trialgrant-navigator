/**
 * Multi-tier query construction. Design doc §6 Layer 2.
 *
 * Builds parameters only — it performs no I/O. The tiers widen deliberately:
 * Tier 0 is narrowest (biomarker + city), Tier C broadest (biomarker across all
 * tumor types). A patient whose rare mutation returns nothing locally still gets
 * standard-of-care options from Tier B and basket protocols from Tier C.
 */

import type { PatientProfile, RetrievalTier } from '@/types';
import type { CtgovQuery } from './ctgovTypes';
import { CANONICAL_ORGAN_LABEL, organsIn } from '@/lib/gates/organProfiles';
import { GENES } from '@/lib/redaction/extract';
import type { LatLon } from './geo';

const PAGE_SIZE = 50;

/**
 * The condition-only local search can be large in a big cancer center's
 * city (Houston lung 249 open interventional studies within 60 miles, New
 * York breast 259, 2026-11-04), more than 5 pages of 50. Pages of 100 keep
 * all of them under the transport's 5-page cap.
 */
const LOCAL_PAGE_SIZE = 100;

/** Same radius the results page calls "near you" (proximity.ts). */
const LOCAL_RADIUS_MILES = 60;

/** Statuses worth retrieving. A closed trial is not an option for the patient. */
const OPEN_STATUSES = 'RECRUITING,NOT_YET_RECRUITING,ENROLLING_BY_INVITATION';

/**
 * ct.gov's default result order is unrelated to relevance or recency. For a
 * large national pool that exceeds the per-tier page cap, that means which
 * trials land in the retrieved window is arbitrary. Sorting by most-recently-
 * updated first also biases the retrieved set toward trials whose status is
 * actually current, which is a secondary win independent of the depth issue.
 */
const REGISTRY_SORT = 'LastUpdatePostDate:desc';

export interface TieredQuery {
  tier: RetrievalTier;
  params: CtgovQuery;
}

/**
 * Strips staging and histology qualifiers that narrow a registry search too far.
 * "Stage IV Invasive Ductal Carcinoma (Breast)" matches almost nothing as a
 * literal condition string; "Invasive Ductal Carcinoma Breast" matches broadly.
 */
export function cleanCancerType(cancerType: string): string {
  return cancerType
    .replace(/\bstage\s+(?:IV|III|II|I)[ABC]?\b/gi, '')
    .replace(/\b(?:metastatic|advanced|recurrent|refractory)\b/gi, '')
    .replace(/[()]/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Each marker as written, plus its gene on its own ("EGFR exon 19 deletion"
 * OR "EGFR"). Registries rarely spell a variant the way a report does:
 * "Ex19del", "EGFR-mutant", "sensitizing EGFR mutation". Measured live
 * (2026-10-14, lung, open): "EGFR exon 19 deletion" found 2 trials near
 * Houston and 5 in the US; with "OR EGFR", 39 and 99, among them two built
 * for patients whose cancer grew on osimertinib that the search had missed
 * outright (NCT07100080, NCT07315113). OR is a union on ClinicalTrials.gov,
 * so this only adds trials; scoring still ranks the exact variant above a
 * gene-only mention (score.ts biomarkerPoints).
 */
function biomarkerTerm(biomarkers: string[]): string {
  const terms: string[] = [];
  for (const marker of biomarkers) {
    if (!terms.includes(marker)) terms.push(marker);
    // A variant after a space ("KRAS G12C", "ALK fusion"), never a status:
    // "HER2-negative" OR "HER2" would pull in the HER2-positive trials the
    // patient is not for, and "KRAS wild-type" the mutant ones.
    const gene = GENES.find((g) => new RegExp(`^${g}\\s+(?!(?:negative|wild|wt\\b|not\\b|neg\\b))`, 'i').test(marker));
    if (gene && !terms.includes(gene)) terms.push(gene);
  }
  return terms.join(' OR ');
}

/**
 * Breast receptor status (extract.ts, 2026-10-12) narrows a search for the
 * patient's own cancer, but means nothing across cancers: it is kept out of
 * the pan-tumor tier, which exists for markers like KRAS that cross tumor
 * types. Within the cancer's own search, the targetable statuses are used
 * (ER/PR/HR-positive, HER2-negative); ER/PR-negative are not trial targets.
 * A triple-negative patient searches as "triple negative" instead: on
 * ClinicalTrials.gov "HER2-negative" mostly returns HR+/HER2- trials.
 */
const RECEPTOR_STATUS = /^(?:(?:ER|PR|HR|HER2)-(?:positive|negative)|(?:ER|HR|HER2)-low|triple-negative)$/i;

function organSearchMarkers(biomarkers: string[], cancerType: string): string[] {
  const other = biomarkers.filter((m) => !RECEPTOR_STATUS.test(m));
  // Breast only. A pancreatic report listing "HER2/neu: NEGATIVE" (the US
  // sample) would otherwise narrow a pancreatic search to trials that
  // mention HER2-negative. Elsewhere the status still reaches the AI and
  // the gates, just not the search.
  if (!organsIn(cancerType).has('breast')) return other;
  if (biomarkers.some((m) => /^triple-negative$/i.test(m))) return [...other, 'triple negative'];
  const targetable = biomarkers.filter((m) => RECEPTOR_STATUS.test(m) && !/^(?:ER|PR)-negative$|-low$/i.test(m));
  // ER-low fits trials on either side (extract.ts): search both, never the
  // literal label. Both, because OR is a union on ClinicalTrials.gov:
  // dropping "ER-positive" lost 23 of 214 US trials (2026-10-12), among
  // them HR+/HER2- treatment trials an ER-low patient may still fit.
  const low = biomarkers.find((m) => /^(?:ER|HR)-low$/i.test(m));
  if (low) return [...other, ...targetable, `${low.slice(0, 2).toUpperCase()}-positive`, 'triple negative'];
  return [...other, ...targetable];
}

const panTumorMarkers = (biomarkers: string[]) => biomarkers.filter((m) => !RECEPTOR_STATUS.test(m));

/**
 * The term actually sent to ClinicalTrials.gov's query.cond, as opposed to
 * the specific text kept everywhere else (extraction display, the organ
 * gate, relevance matching). query.cond does not do the broad keyword-OR
 * match the app's own gate does, so a narrow histological phrase undercounts
 * everywhere and, for a small registry like Ireland's, can undercount all
 * the way to a false zero -- measured directly: "Invasive Ductal Carcinoma"
 * returned 38 trials worldwide against "Breast Cancer" returning 3,379,
 * because most trials are tagged with the broad condition, not the subtype.
 *
 * The broad canonical term is not a superset of every specific one, though --
 * ct.gov's condition tagging is not hierarchical. Measured live: "Brain
 * Cancer" returns 394 open US trials but misses 126 of the 201 open US
 * trials tagged only "Glioblastoma" (63%), including a genuinely local,
 * recruiting one a real search missed entirely. So both terms are sent,
 * OR-combined -- confirmed live that OR is a true set union on ct.gov's
 * side (520 = 394 + 201 - 75 overlap), meaning this can only add matches
 * the canonical term alone would have missed, never drop ones it already
 * had (the Ireland fix's coverage is unaffected).
 *
 * Falls back to the cleaned extracted text alone for a cancer type the organ
 * profiles do not resolve, rather than guessing at a broader term for
 * something this app cannot itself recognise.
 */
/**
 * Five entries in CANONICAL_ORGAN_LABEL carry a parenthetical synonym for
 * readability in the UI ("Bile Duct (Biliary) Cancer", "Kidney (Renal)
 * Cancer", ...). Sent to ct.gov's query.cond literally, the parentheses are
 * not just inert punctuation to its Essie query parser -- measured live,
 * "Bile Duct (Biliary) Cancer" returns zero studies worldwide, open or not,
 * while the same label with the parenthetical reworded as an explicit
 * alternative, "Bile Duct Cancer OR Biliary Cancer", returns real results.
 * (The other four parenthetical labels happened not to zero out the same
 * way at the scale checked, but there is no reason to trust ct.gov's parser
 * to keep tolerating a construct it is not documented to support, so all
 * five get the same treatment.) OR can only add matches a plain label would
 * have found, never drop ones it already had, so this is safe to apply
 * unconditionally rather than only to the known-broken case.
 */
function expandParentheticalAlias(label: string): string {
  const match = label.match(/^(.+?)\s*\(([^)]+)\)\s*(.*)$/);
  if (!match) return label;
  const [, prefix, alias, suffix] = match;
  if (!suffix) return `${prefix} OR ${alias}`;
  return `${prefix} ${suffix} OR ${alias} ${suffix}`;
}

export function registryCondition(cancerType: string): string {
  const organ = [...organsIn(cancerType)][0];
  if (!organ) return cleanCancerType(cancerType);
  const canonical = CANONICAL_ORGAN_LABEL[organ];
  const canonicalForRegistry = expandParentheticalAlias(canonical);
  const specific = cleanCancerType(cancerType);
  // Compared against the canonical label with its own parentheses stripped
  // the same way cleanCancerType strips the patient's text, not against the
  // raw canonical label -- otherwise "Bile Duct (Biliary) Cancer" typed
  // verbatim never counts as "already the canonical label" (one side has
  // parens, the other doesn't) and gets redundantly OR-ed onto itself.
  if (!specific || specific.toLowerCase() === cleanCancerType(canonical).toLowerCase()) {
    return canonicalForRegistry;
  }
  return `${canonicalForRegistry} OR ${specific}`;
}

/**
 * Combines a query.cond term with an extra space-separated term (tierB's
 * "metastatic" qualifier). ct.gov's Essie syntax ANDs space-separated terms
 * but binds OR loosely across the whole expression, so an OR-combined
 * condition must be parenthesized before appending anything else --
 * confirmed live: without parentheses "Brain Cancer OR Glioblastoma
 * metastatic" returns 2,445 (nonsensically broad); parenthesized, 498.
 */
function conjoin(condition: string, extra: string): string {
  const base = condition.includes(' OR ') ? `(${condition})` : condition;
  return `${base} ${extra}`;
}

/**
 * Where the "near you" searches look. With the patient's coordinate (worked
 * out on the device from the bundled tables, proximity.geocodePatient), a
 * real 60-mile radius. Before 2026-11-04 this sent the city name
 * (`query.locn`), which only finds sites in a city of that name: a Raleigh
 * search missed the Chapel Hill and Durham trials 25 miles away, and over
 * 31 US beta profiles 577 of 1,628 nearby same-cancer treatment trials never
 * reached the pool. The coordinate is rounded to 2 decimals (under a mile),
 * which is no more than the city or ZIP code already said. The typed text is
 * still used when no coordinate could be found.
 */
function localArea(
  profile: PatientProfile,
  anchor: LatLon | null | undefined,
): Pick<CtgovQuery, 'query.locn' | 'filter.geo'> {
  if (!anchor) return { 'query.locn': profile.locationText };
  return {
    'filter.geo': `distance(${anchor.lat.toFixed(2)},${anchor.lon.toFixed(2)},${LOCAL_RADIUS_MILES}mi)`,
  };
}

export function buildTierQueries(profile: PatientProfile, anchor?: LatLon | null): TieredQuery[] {
  const condition = registryCondition(profile.cancerType);
  const biomarkers = biomarkerTerm(organSearchMarkers(profile.biomarkers, profile.cancerType));
  const panTumor = biomarkerTerm(panTumorMarkers(profile.biomarkers));
  const queries: TieredQuery[] = [];

  // Tier 0 — local precision. Skipped entirely when no location was given,
  // rather than silently degrading into a duplicate of Tier A.
  if (profile.locationText.trim().length > 0) {
    queries.push({
      tier: 'tier0_local',
      params: {
        'query.cond': condition,
        ...(biomarkers ? { 'query.term': biomarkers } : {}),
        ...localArea(profile, anchor),
        'filter.overallStatus': OPEN_STATUSES,
        pageSize: biomarkers ? PAGE_SIZE : LOCAL_PAGE_SIZE,
        countTotal: true,
        sort: REGISTRY_SORT,
      },
    });
    // Every open trial for the cancer nearby, whatever its biomarker
    // wording. Tier 0 asks for the patient's markers too, so it misses a
    // nearby trial that doesn't name them, and the national tiers fill
    // their page cap long before reaching most local ones (Houston lung,
    // 2026-11-04: 84 of 197 nearby treatment trials were in no tier).
    // Without markers Tier 0 already is this search.
    if (biomarkers) {
      queries.push({
        tier: 'tier0_local_condition',
        params: {
          'query.cond': condition,
          ...localArea(profile, anchor),
          'filter.overallStatus': OPEN_STATUSES,
          pageSize: LOCAL_PAGE_SIZE,
          countTotal: true,
          sort: REGISTRY_SORT,
        },
      });
    }
  }

  queries.push({
    tier: 'tierA_national',
    params: {
      'query.cond': condition,
      ...(biomarkers ? { 'query.term': biomarkers } : {}),
      'query.locn': profile.country,
      'filter.overallStatus': OPEN_STATUSES,
      pageSize: PAGE_SIZE,
      countTotal: true,
      sort: REGISTRY_SORT,
    },
  });

  queries.push({
    tier: 'tierB_indication',
    params: {
      'query.cond': conjoin(condition, 'metastatic'),
      'query.locn': profile.country,
      'filter.overallStatus': OPEN_STATUSES,
      pageSize: PAGE_SIZE,
      countTotal: true,
      sort: REGISTRY_SORT,
    },
  });

  // Tier C is only meaningful when there is a biomarker to carry across tumor
  // types. Without one it would return an undifferentiated list of every solid
  // tumor trial in the country.
  if (panTumor.length > 0) {
    queries.push({
      tier: 'tierC_pantumor',
      params: {
        'query.cond': 'Advanced Solid Tumors OR Pan-Tumor',
        'query.term': panTumor,
        'query.locn': profile.country,
        'filter.overallStatus': OPEN_STATUSES,
        pageSize: PAGE_SIZE,
        countTotal: true,
        sort: REGISTRY_SORT,
      },
    });
  }

  return queries;
}
