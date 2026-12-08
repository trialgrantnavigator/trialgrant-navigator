import { useEffect, useMemo, useRef, useState } from 'react';
import './ui/styles.css';
import { CANCER_TYPE_OPTIONS } from '@/data/cancerTypeOptions';
import { COUNTRIES, OFFERED_COUNTRIES, isOfferedCountry } from '@/data/countries';
import { STAGES, stageLabel } from '@/data/stages';
import { suggestCompletion } from '@/lib/inlineComplete';
import { readReportFile, type FileReadFailure } from '@/lib/redaction/readFile';
import { scrubReport } from '@/lib/redaction';
import { loadReferenceData, searchGrants, type ReferenceData } from '@/lib/firestoreData';
import { getAppCheckToken, initAppCheck } from '@/lib/firebase';
import { createLocalRanker } from '@/lib/matching/localRanker';
import { createProxyProvider, type MatchDegradeReason } from '@/lib/matching/proxyProvider';
import { runPipeline, summarizeResults, type PipelineResult, type PipelineStage } from '@/lib/pipeline';
import type { BiologicalSex, HealthFindings, PatientProfile, RedactionResult } from '@/types';
import { reportMetrics, reportVisit } from '@/lib/metrics';
import { reportClientError } from '@/lib/errorReporting';
import { ASSISTANCE_PROGRAM_COUNT } from '@/data/assistanceProgramCount';
import {
  deleteSaved,
  loadSaved,
  markRun,
  newSince,
  saveSearch,
  savedLabel,
  type SavedSearch,
} from '@/lib/savedSearches';
import { Impact } from './ui/Impact';
import { MinorNotice } from './ui/MinorNotice';
import { ModalDialog } from './ui/ModalDialog';
import { HowItWorks } from './ui/HowItWorks';
import { Privacy } from './ui/Privacy';
import { BetaFeedbackLauncher, BetaSamplePicker, BetaWelcome, recordBetaSearch } from './ui/Beta';
import { readBeta, writeBeta } from '@/lib/betaMode';
import type { BetaProfile } from '@/data/betaProfiles';
import { Emphasis } from './ui/Emphasis';
import { Results } from './ui/Results';
import { FloatingHelp } from './ui/FloatingHelp';
import { SOURCE_CODE_URL, STRINGS, type Lang, type Strings } from './ui/strings';
import { checkLocation, type LocationCheck } from '@/lib/retrieval/locationCheck';
import { placeFromMention } from '@/lib/retrieval/placeFromText';
import { Icon } from './ui/Icon';

type Step = 'intake' | 'loading' | 'results';

const NO_HEALTH_FINDINGS: HealthFindings = { hiv: false, ejectionFraction: null };

/**
 * What the loading screen says it is doing, mapped to what actually runs in
 * `runPipeline`, one line per real stage. Labels are plain language, but
 * each still names the work that stage really does: `pairing` is where the
 * model (or local ranker) ranks the pool, the slowest step, not only the
 * grant filter, so it says so. Nothing here is invented to pad the wait.
 */
const STAGE_PLAN = (t: Strings): Array<{ key: PipelineStage; label: string; sub: string }> => [
  { key: 'extracting', label: t.stageExtracting, sub: t.stageExtractingSub },
  { key: 'querying', label: t.stageQuerying, sub: t.stageQueryingSub },
  { key: 'pairing', label: t.stagePairing, sub: t.stagePairingSub },
  { key: 'auditing', label: t.stageAuditing, sub: t.stageAuditingSub },
];
const STAGE_ORDER: PipelineStage[] = ['extracting', 'querying', 'pairing', 'auditing', 'done'];

/** The walkthrough video's file in public/, or null to hide the link.
 *  Re-recorded 2026-12-02 from the current site (the 2026-10-30 cut showed
 *  the old founder signature). Use a new dated name for a new recording:
 *  videos are cached for 7 days. */
const WALKTHROUGH_VIDEO: string | null = '/walkthrough-2026-12-02.mp4';

export function App() {
  const [lang, setLang] = useState<Lang>('en');
  const t = STRINGS[lang];

  // No mode chooser: asking a newly diagnosed person to classify themselves
  // was friction before any value, and the sample reports it used to gate are
  // now offered inside the form itself.
  const [step, setStep] = useState<Step>('intake');
  const [watching, setWatching] = useState(false);
  // The logo and header text were previously inert — clicking either did
  // nothing, which reads as broken on any site with a clickable brand mark.
  // Only resets navigation state; entered profile fields and any result are
  // left alone so a stray click doesn't cost someone their work.
  function goHome() {
    navigate('/');
    setStep('intake');
  }
  const [showMission, setShowMission] = useState(false);

  const [reference, setReference] = useState<ReferenceData | null>(null);
  const [grantsUnavailable, setGrantsUnavailable] = useState(false);
  const [reportText, setReportText] = useState('');
  const [scrub, setScrub] = useState<RedactionResult | null>(null);
  // Which exact text `scrub` was computed from. Loading a sample runs
  // extraction immediately (§ below), which otherwise left the "De-identify &
  // extract" button sitting there looking un-clicked even though it had
  // already run — this is what lets the button reflect that honestly, and
  // fall back to its normal state the moment the text is edited and the old
  // result no longer applies.
  const [scrubbedFor, setScrubbedFor] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [fileReading, setFileReading] = useState(false);
  const [fileError, setFileError] = useState<FileReadFailure | null>(null);
  const [fileName, setFileName] = useState<string | null>(null);
  /** Lines OCR left out; null unless the text came from a photo or scan. */
  const [unclearLines, setUnclearLines] = useState<number | null>(null);

  const [relationship, setRelationship] = useState('self');
  const [age, setAge] = useState('');
  const [sex, setSex] = useState<BiologicalSex>('unspecified');
  const [cancerType, setCancerType] = useState('');
  const [cancerTypeExtracted, setCancerTypeExtracted] = useState(false);
  // The hint only -- never the committed value. cancerType itself is set
  // solely from what was actually typed, or from an accept action; the field
  // must never end up holding a suggestion the user did not choose.
  const [cancerTypeGhost, setCancerTypeGhost] = useState<string | null>(null);
  // Treatment history is often absent from a pathology report, so these only
  // ever show "From your report" — never a "not found" prompt for a field the
  // patient can reasonably leave as "Not sure".
  const [priorLinesExtracted, setPriorLinesExtracted] = useState(false);
  const [priorTreatmentsExtracted, setPriorTreatmentsExtracted] = useState(false);
  // Blank, not a guess: this used to default to 'Stage IV', so anyone whose
  // pasted text stated no stage at all (or who never touched the dropdown)
  // silently searched as Stage IV regardless of their real stage — sent as
  // fact to the real AI prompt, not just shown in the form. "Blank beats
  // wrong" (see extract.ts's header) applies here exactly as it does to
  // extraction: the user must affirmatively choose a stage.
  const [stage, setStage] = useState('');
  const [biomarkers, setBiomarkers] = useState('');
  const [priorLines, setPriorLines] = useState<string>('');
  const [priorTreatments, setPriorTreatments] = useState('');
  // From the report only (extract.ts extractProgressedOnTreatment): the
  // cancer grew on a treatment it names, so at least one prior line even
  // when "Prior lines" is blank. Not a form field.
  const [progressedOnTreatment, setProgressedOnTreatment] = useState(false);
  // From the report only (extract.ts extractHealthFindings), shown under the
  // form with a way to remove them. Stay in this browser.
  const [healthFindings, setHealthFindings] = useState<HealthFindings>(NO_HEALTH_FINDINGS);
  const [country, setCountry] = useState('United States');
  /** A country named in the text or a saved search that the site doesn't
   *  cover yet (US only at launch); shown as a note, never searched as it. */
  const [outsideCountry, setOutsideCountry] = useState<string | null>(null);
  const [location, setLocation] = useState('');
  // What the last description filled Location with, so a later paste can
  // clear it without touching anything the user typed themselves.
  const [extractedLocation, setExtractedLocation] = useState<string | null>(null);
  // The lookup takes a moment; the newest one wins and an empty-field check
  // happens when it lands, since the user may have started typing by then.
  const locationLookup = useRef(0);
  const locationNow = useRef(location);
  locationNow.current = location;
  // A location the on-device tables could not place, or one several places
  // share, for the text and country it was checked with (Megan's beta
  // feedback, 2026-10-14: a mistyped ZIP only showed up as an easy-to-miss
  // box on the results page). Shown under the field; never sent anywhere.
  const [locationIssue, setLocationIssue] = useState<{ text: string; countryCode: string; check: LocationCheck } | null>(null);
  const [travel, setTravel] = useState<'willing_with_grant' | 'strictly_local'>('willing_with_grant');
  const [acknowledged, setAcknowledged] = useState(false);
  const pastedRef = useRef(false);
  const reportRef = useRef<HTMLTextAreaElement>(null);
  // The report box grows with its text (2026-10-29). Fixed at about three
  // lines on a phone, a typed description scrolled out of sight while it was
  // being written, so it could not be reread before extracting. Capped so a
  // pasted full report doesn't push the form a page down; past the cap the
  // box scrolls as before.
  useEffect(() => {
    const el = reportRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight + 2, 320)}px`;
  }, [reportText]);
  const [extractionCount, setExtractionCount] = useState(0);
  // Saved searches live only in this browser (lib/savedSearches.ts).
  const [savedSearches, setSavedSearches] = useState<SavedSearch[]>(() => loadSaved());
  /** The saved entry the current results belong to — just saved, or rerun. */
  const [currentSavedId, setCurrentSavedId] = useState<string | null>(null);
  /** On a rerun: which trials are new, and since when. */
  const [newInfo, setNewInfo] = useState<{ ids: Set<string>; since: string } | null>(null);
  const [savedNeedsAck, setSavedNeedsAck] = useState(false);

  const [stageNow, setStageNow] = useState<PipelineStage>('extracting');
  const [poolCount, setPoolCount] = useState<number | null>(null);
  const [result, setResult] = useState<PipelineResult | null>(null);
  // Captured at search time so the printout reflects what was actually searched,
  // not whatever the form holds when the user hits print.
  const [lastProfile, setLastProfile] = useState<PatientProfile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [degraded, setDegraded] = useState<MatchDegradeReason | null>(null);

  useEffect(() => {
    initAppCheck();
    void loadReferenceData().then(setReference);
    // One anonymous "site visits" tick per page load (§11 totals only).
    void reportVisit({ baseUrl: import.meta.env.VITE_PROXY_BASE_URL ?? '', getAppCheckToken });
  }, []);

  // Screen readers pick pronunciation from the page language; it stayed
  // "en" on the Spanish site (2026-10-07 accessibility check).
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // When results arrive, move focus to their headline so screen readers
  // announce them, instead of leaving focus on a search button that is gone.
  useEffect(() => {
    if (step === 'results') requestAnimationFrame(() => document.getElementById('results-headline')?.focus());
  }, [step]);

  const countryCode = useMemo(
    () => COUNTRIES.find(([name]) => name === country)?.[1] ?? 'US',
    [country],
  );

  async function ingestFile(file: File) {
    setFileError(null);
    setFileName(null);
    setUnclearLines(null);
    setFileReading(true);
    try {
      const outcome = await readReportFile(file);
      if (!outcome.ok) {
        setFileError(outcome.reason);
        return;
      }
      setFileName(file.name);
      setUnclearLines(outcome.unclearLines ?? null);
      setReportText(outcome.text);
      // Same de-identification path as pasted text — the file has no shortcut.
      applyScrub(outcome.text);
    } finally {
      setFileReading(false);
    }
  }

  /**
   * "Start a new search" used to mean "go back to the intake screen with
   * every field still holding the previous search's values" -- the button's
   * own label promises a fresh start, but nothing backed that up. Same risk
   * category as the stale-cancer-type bug found via Profile #7: a caregiver
   * searching for a different family member, or the same patient after new
   * results, could easily miss a leftover biomarker or country sitting in a
   * field they never touched. Re-running the *same* search on purpose is
   * already served by the separate, dedicated "Run again" saved-search flow,
   * which correctly keeps the data -- so this can safely mean "blank".
   */
  /** "Edit" on the results page: back to the form with every field kept,
   *  unlike startNewSearch, which deliberately clears them. */
  function editSearch() {
    setStep('intake');
    requestAnimationFrame(() => document.getElementById('search-start')?.scrollIntoView());
  }

  /** The health note's link: back to the form at the description box, with
   *  every field kept, so a heart or HIV detail can be added and read. */
  function editDescription() {
    setStep('intake');
    requestAnimationFrame(() => {
      const box = document.getElementById('report');
      box?.scrollIntoView({ block: 'center' });
      (box as HTMLTextAreaElement | null)?.focus({ preventScroll: true });
    });
  }

  function startNewSearch() {
    setStep('intake');
    setResult(null);
    setLastProfile(null);
    setError(null);
    setDegraded(null);
    setGrantsUnavailable(false);
    setCurrentSavedId(null);
    setNewInfo(null);
    setSavedNeedsAck(false);

    setReportText('');
    setScrub(null);
    setScrubbedFor(null);
    setFileError(null);
    setFileName(null);
    setUnclearLines(null);

    setRelationship('self');
    setAge('');
    setSex('unspecified');
    setCancerType('');
    setCancerTypeExtracted(false);
    setCancerTypeGhost(null);
    setStage('');
    setBiomarkers('');
    setPriorLines('');
    setPriorLinesExtracted(false);
    setPriorTreatments('');
    setPriorTreatmentsExtracted(false);
    setProgressedOnTreatment(false);
    setHealthFindings(NO_HEALTH_FINDINGS);
    setCountry('United States');
    locationLookup.current += 1;
    setLocation('');
    setExtractedLocation(null);
    setTravel('willing_with_grant');
    setAcknowledged(false);
    // Land on the empty form, not wherever the results page was scrolled
    // to: on a phone that was the bottom of the homepage (Connor,
    // 2026-10-13), with the form several screens up.
    requestAnimationFrame(() => document.getElementById('search-start')?.scrollIntoView());
  }

  function applyScrub(text: string) {
    const outcome = scrubReport(text);
    setScrub(outcome);
    setScrubbedFor(text);
    const x = outcome.extracted;
    setExtractionCount((n) => n + 1);
    // Cancer type is set directly below, not through the field's own onChange,
    // so any hint left over from typing before this ran would now be showing
    // against text the user never typed -- clear it.
    setCancerTypeGhost(null);
    // Every extracted field below is fully re-derived from *this* text, not
    // merged with whatever the form already showed -- including clearing a
    // field this scrub found nothing for. A real case (Profile #7 testing):
    // pasting a glioblastoma profile, then pasting a second, unrelated
    // profile ("Adenoid Cystic Carcinoma...") on top of it without clearing
    // first, left the Cancer Type field silently showing "Glioblastoma" —
    // extraction correctly found no recognized cancer type in the new text,
    // but the old value from the *previous* paste was never cleared, so the
    // entire search silently ran against the wrong diagnosis. Country is the
    // one exception: it keeps its previous value when unstated, since unlike
    // every other field here it has no safe "unknown" state to fall back to
    // (it is a required dropdown that must always name some country to search
    // with), so a stale-but-previously-deliberate value is safer than
    // guessing a fresh default.
    setAge(x.age !== null ? String(x.age) : '');
    setSex(x.biologicalSex ?? 'unspecified');
    setRelationship(x.relationship ?? 'self');
    setStage(x.cancerStage ?? '');
    setBiomarkers(x.biomarkers.length > 0 ? x.biomarkers.join(', ') : '');
    const offered = x.country === null || isOfferedCountry(x.country);
    if (x.country && offered) setCountry(x.country);
    setOutsideCountry(offered ? null : x.country);
    // A place in a country we don't cover isn't looked up as a US city.
    fillLocation(offered ? x.locationMention : null, offered ? x.country : null);
    // The select's top option is "3 or more".
    setPriorLinesExtracted(x.priorTherapyLines !== null);
    setPriorLines(x.priorTherapyLines !== null ? String(Math.min(x.priorTherapyLines, 3)) : '');
    setPriorTreatmentsExtracted(x.priorTreatments.length > 0);
    setProgressedOnTreatment(x.progressedOnTreatment);
    setHealthFindings(x.healthFindings);
    setPriorTreatments(x.priorTreatments.length > 0 ? x.priorTreatments.join(', ') : '');
    // §4.2 — a cancer type we could not confidently determine is left blank for
    // the user to fill in, never guessed at.
    if (x.cancerType) {
      setCancerType(x.cancerType);
      setCancerTypeExtracted(true);
    } else {
      setCancerType('');
      setCancerTypeExtracted(false);
    }
  }

  /**
   * Location from a short description, on the device (placeFromText.ts). Like
   * every extracted field it follows *this* text, so a place the last paste
   * filled is cleared when this one states none; unlike them it stays out of
   * the way of a location the user typed, or the one a beta sample sets.
   */
  function fillLocation(mention: string | null, statedCountry: string | null) {
    const run = ++locationLookup.current;
    if (extractedLocation !== null && locationNow.current === extractedLocation) {
      setLocation('');
      locationNow.current = '';
    }
    setExtractedLocation(null);
    if (!mention || locationNow.current.trim()) return;
    const code = statedCountry ? (COUNTRIES.find(([name]) => name === statedCountry)?.[1] ?? countryCode) : countryCode;
    void placeFromMention(mention, code, statedCountry !== null).then((place) => {
      if (!place || run !== locationLookup.current || locationNow.current.trim()) return;
      setLocation(place);
      setExtractedLocation(place);
    });
  }

  /** Runs the location check; true when the search may go ahead. */
  async function locationReady(): Promise<boolean> {
    const check = await checkLocation(countryCode, location);
    if (check.kind === 'ok' || check.kind === 'unchecked') {
      setLocationIssue(null);
      return true;
    }
    setLocationIssue({ text: location, countryCode, check });
    return false;
  }

  async function search(override?: PatientProfile, fromSaved?: SavedSearch, options: { skipLocationCheck?: boolean } = {}) {
    // From the form only: a saved search or a results-page retry already
    // chose its place.
    if (!override && !options.skipLocationCheck && !(await locationReady())) {
      const field = document.getElementById('loc');
      field?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      field?.focus({ preventScroll: true });
      return;
    }
    // Adults only (18+). The button already requires it; this also covers a
    // saved search rerun, which skips the form and may have no age.
    const searchAge = override ? override.age : ageYears;
    if (searchAge === null || searchAge < 18) {
      setError(searchAge === null ? t.ageNeeded : t.minorTitle);
      document.getElementById('age')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setStep('loading');
    setStageNow('extracting');
    setPoolCount(null);
    // The search button sits at the bottom of a long form; without this the
    // loading screen opened scrolled to the footer, below the card itself.
    window.scrollTo(0, 0);
    setError(null);
    setDegraded(null);
    const profile: PatientProfile = override ?? {
      relationship: relationship as PatientProfile['relationship'],
      age: age ? Number.parseInt(age, 10) : null,
      biologicalSex: sex,
      cancerType,
      cancerStage: stage,
      biomarkers: biomarkers.split(',').map((b) => b.trim()).filter(Boolean),
      // Blank means "not stated", which the prompt treats as unknown rather
      // than as treatment-naive — assuming the latter is what surfaced
      // first-line-only trials to patients who had already been treated.
      priorTherapyLines: priorLines === '' ? null : Number.parseInt(priorLines, 10),
      priorTreatments,
      // Only while the treatments it was read with are still in the box.
      progressedOnTreatment: progressedOnTreatment && priorTreatments.trim() !== '',
      healthFindings,
      country,
      countryCode,
      locationText: location,
      travelWillingness: travel,
      language: lang,
    };

    setLastProfile(profile);

    try {
      // Reference data loads on mount, but a fast search can beat it. Waiting
      // costs a moment; proceeding without it silently drops every assistance
      // program and then reports that none matched.
      // A read that failed or timed out earlier is tried again rather than
      // kept for the rest of the visit.
      const ref = reference && !reference.degraded ? reference : await loadReferenceData();
      if (ref !== reference) setReference(ref);

      // Grants go through the proxy, not a direct Firestore read (§5 — the
      // curated grants collection is this project's own research, unlike the
      // public registry data supplemental trials are). The query needs the
      // patient's country, which is only known at this point, so this can't
      // be prefetched on mount the way supplemental trials are.
      const grantsResult = await searchGrants(country, {
        getAppCheckToken,
        proxyBaseUrl: import.meta.env.VITE_PROXY_BASE_URL ?? '',
      });
      setGrantsUnavailable(grantsResult.degraded || grantsResult.grants.length === 0);

      let fellBack = false;
      let fallbackReason: MatchDegradeReason | null = null;
      const outcome = await runPipeline({
        profile,
        supplementalTrials: ref.supplementalTrials,
        grants: grantsResult.grants,
        // Retrieval needs these too: the NCI query goes through our proxy.
        getAppCheckToken,
        proxyBaseUrl: import.meta.env.VITE_PROXY_BASE_URL ?? '',
        // The real model layer. Falls back to the local ranker on any refusal —
        // App Check not configured, daily ceiling reached, upstream outage — and
        // the UI says which happened rather than quietly showing lesser results.
        provider: import.meta.env.VITE_ENABLE_MODEL === 'false'
          ? createLocalRanker()
          : createProxyProvider({
              baseUrl: import.meta.env.VITE_PROXY_BASE_URL ?? '',
              getAppCheckToken,
              onDegrade: (reason) => {
                fellBack = true;
                fallbackReason = reason;
                setDegraded(reason);
              },
            }),
        onStage: setStageNow,
        onPoolAssembled: setPoolCount,
      });
      setResult(outcome);
      setStep('results');
      if (isBeta) {
        const unedited = betaSample && reportText === betaSample.text ? betaSample : null;
        // "AI ranked" only when the AI's list was used: the provider is the
        // model path even when it fell back to the local ranker, and a beta
        // record said "AI ranked" for a fallback (2026-10-12).
        setBetaSearchId(recordBetaSearch(outcome, profile, unedited, outcome.providerKind === 'model' && !fellBack, fallbackReason));
      }

      const shownIds = [...outcome.report.kept, ...outcome.withheldNonLocal].map(
        (k) => k.candidate.candidateId,
      );
      if (fromSaved) {
        setNewInfo({ ids: newSince(fromSaved, shownIds), since: fromSaved.lastRunAt });
        markRun(fromSaved.id, shownIds);
        setCurrentSavedId(fromSaved.id);
        setSavedSearches(loadSaved());
      } else {
        setNewInfo(null);
        setCurrentSavedId(null);
      }

      // Aggregate counters only (§11). Fired after results render so it can
      // never delay them, and deliberately not awaited.
      void reportMetrics({
        cancerType: profile.cancerType,
        countryCode: profile.countryCode,
        trialsSurfaced: outcome.report.kept.length,
        grantsSurfaced: outcome.grants.length,
        baseUrl: import.meta.env.VITE_PROXY_BASE_URL ?? '',
        getAppCheckToken,
      });
    } catch (error) {
      reportClientError('search_failed', error);
      setError('The trial registry could not be reached. Please try again in a moment.');
      setStep('intake');
    }
  }

  function saveCurrentSearch() {
    if (!lastProfile || !result) return;
    const ids = [...result.report.kept, ...result.withheldNonLocal].map((k) => k.candidate.candidateId);
    const entry = saveSearch(lastProfile, ids);
    if (entry) {
      setCurrentSavedId(entry.id);
      setSavedSearches(loadSaved());
    }
  }

  function rerunSaved(saved: SavedSearch) {
    // Same consent as any other search; a saved search is not a way around it.
    if (!acknowledged) {
      setSavedNeedsAck(true);
      document.getElementById('ack')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    const p = saved.profile;
    setRelationship(p.relationship);
    setAge(p.age === null ? '' : String(p.age));
    setSex(p.biologicalSex);
    setCancerType(p.cancerType);
    setCancerTypeExtracted(false);
    setStage(p.cancerStage);
    setBiomarkers(p.biomarkers.join(', '));
    setPriorLines(p.priorTherapyLines === null ? '' : String(p.priorTherapyLines));
    setPriorTreatments(p.priorTreatments);
    setProgressedOnTreatment(p.progressedOnTreatment ?? false);
    setHealthFindings(p.healthFindings ?? NO_HEALTH_FINDINGS);
    // A saved search from before US-only (2026-12-07) is not rerun as if
    // it were in the US: the note says why.
    if (!isOfferedCountry(p.country)) {
      setOutsideCountry(p.country);
      return;
    }
    setOutsideCountry(null);
    setCountry(p.country);
    setLocation(p.locationText);
    setTravel(p.travelWillingness);
    void search({ ...p, language: lang }, saved);
  }

  function removeSaved(id: string) {
    deleteSaved(id);
    setSavedSearches(loadSaved());
    if (currentSavedId === id) setCurrentSavedId(null);
  }

  // Unlinked transparency route (§11). Hosting rewrites every path to index.html,
  // so no router is needed for a single extra page.
  // Held in state rather than read straight from window.location at render.
  // Previously both flags were computed once per render from the live
  // pathname, which nothing ever changed — so a handler that only set state
  // (every nav button, and goHome) could not leave the page: `isHow` stayed
  // true and every `!isHow` branch stayed false. The brand mark and the whole
  // header were dead on /how-it-works and /impact alike.
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const onPop = () => setPath(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const route = path.replace(/\/$/, '');

  // Private beta (lib/betaMode.ts): /beta turns it on in this browser and
  // /beta/off turns it off; either way the address goes back to /.
  const [isBeta, setIsBeta] = useState(readBeta);
  // The fictional sample loaded from the beta picker, so the feedback form
  // can say which one was searched (only while its text is unedited).
  const [betaSample, setBetaSample] = useState<BetaProfile | null>(null);
  // Every beta search's results are recorded as they appear (Connor,
  // 2026-10-09), feedback or not; this is the record the form links to.
  const [betaSearchId, setBetaSearchId] = useState<string | null>(null);
  useEffect(() => {
    if (route !== '/beta' && route !== '/beta/off') return;
    const on = route === '/beta';
    writeBeta(on);
    setIsBeta(on);
    window.history.replaceState({}, '', '/');
    setPath('/');
  }, [route]);
  const isImpact = route === '/impact';
  const isHow = route === '/how-it-works';
  // Treated like the other info pages everywhere below: none of them is the
  // search flow, so `isInfo` stands for all three.
  const isPrivacy = route === '/privacy';
  // Leaving the page and coming back must not restart the walkthrough: the
  // player mounts with autoplay, so the flag that opens it has to be cleared
  // whenever the route changes, not just when the player is closed.
  useEffect(() => { setWatching(false); }, [route]);
  const isInfo = isImpact || isHow || isPrivacy;

  /** Real history entry, so Back still works and links stay shareable. */
  function navigate(to: string) {
    if (window.location.pathname !== to) {
      window.history.pushState({}, '', to);
    }
    setPath(to);
  }

  // Location is labelled Required, so the button has to mean it. Without a
  // city or ZIP there is no patient coordinate, so no site distance can be
  // computed and the results degrade to a nationwide list in registry order —
  // which looks like a ranking bug rather than a missing answer.
  const ageYears = /^\d{1,3}$/.test(age.trim()) ? Number(age.trim()) : null;
  const isMinor = ageYears !== null && ageYears < 18;
  const issueCheck =
    locationIssue && locationIssue.text === location && locationIssue.countryCode === countryCode ? locationIssue.check : null;
  const shownLocationIssue = issueCheck?.kind === 'choose' || issueCheck?.kind === 'unknown' ? issueCheck : null;
  const canSearch =
    acknowledged &&
    ageYears !== null &&
    ageYears >= 18 &&
    ageYears <= 120 &&
    cancerType.trim().length > 0 &&
    country.length > 0 &&
    location.trim().length > 0;

  return (
    <>
      {/* One bar, not two, and no disclosure toggle. The stacked pair consumed
          ~45% of the first screen on a phone, so the app led with two warnings
          before saying what it does. The synthetic-data caveat moves to the
          grants section, where it is actually true: the trials are live, so a
          global banner was both alarming and imprecise. The "More" control hid
          exactly one clause the visible line now carries outright, which is a
          poor trade for a tap and a row of header height. */}
      {/* One short line plus a link to the full terms (which say "not a
          medical device"); the loud yellow "RESEARCH DEMO" badge went, since
          it read as unfinished and the search checkbox already carries the
          research-prototype acknowledgment at the moment it matters. */}
      <aside className="bar" aria-label={t.disclaimerLabel}>
        <span>
          {t.disclaimerShort}{' '}
          <a
            href="/privacy#terms"
            onClick={(e) => {
              e.preventDefault();
              navigate('/privacy');
              requestAnimationFrame(() => document.getElementById('terms')?.scrollIntoView());
            }}
          >
            {t.disclaimerLink}
          </a>
        </span>
      </aside>

      <header className="app">
        <div className="header-in">
          <button
            type="button"
            className="brandlink"
            onClick={goHome}
            aria-label={t.brand}
          >
            <div className="mark">⧖</div>
            <div>
              <div className="brand">{t.brand}</div>
              <div className="brand-sub">{t.tagline}</div>
            </div>
          </button>
          <span className="spacer" />
          <nav className="nav">
            {/* Both labels ship and CSS picks one, so the phone gets a nav that
                fits on a single row without a resize listener deciding it. */}
            <button className={`navbtn ${!isInfo ? 'on' : ''}`} onClick={() => { navigate('/'); setStep('intake'); }}>
              <span className="nav-full">{t.navPatient}</span>
              <span className="nav-short">{t.navPatientShort}</span>
            </button>
            <button className="navbtn" onClick={() => setShowMission(true)}>
              {t.navMission}
            </button>
            <a
              className={`navbtn ${isHow ? 'on' : ''}`}
              href="/how-it-works"
              onClick={(e) => { e.preventDefault(); navigate('/how-it-works'); window.scrollTo(0, 0); }}
            >
              <span className="nav-full">{t.navHow}</span>
              <span className="nav-short">{t.navHowShort}</span>
            </a>
            <div className="langtog">
              <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
              <button className={lang === 'es' ? 'on' : ''} onClick={() => setLang('es')}>ES</button>
            </div>
          </nav>
        </div>
      </header>

      <main className="wrap">
        {isImpact && <Impact t={t} />}
        {isHow && <HowItWorks t={t} />}
        {isPrivacy && <Privacy t={t} />}
        {!isInfo && step === 'intake' && (
          <>
            {isBeta && <BetaWelcome t={t} />}
            {/* One statement of purpose and promises, in prose. Claims are
                worded to survive scrutiny: "nothing about your search is
                stored" is true, while "no personal information ever stored"
                would not be — the host keeps request logs with IP addresses
                for 30 days, as the privacy page says. */}
            {/* The "why" is the hero, not a section further down: the
                founder's story, a signed note, and the search one click away. */}
            <div className="hero-why">
              <div className="hero-why-text">
                {/* Phones only: the photo sits to the right of the headline,
                    so both paragraphs run full width below and the
                    search button comes up on the first screen. Desktop shows
                    the figure after this column instead; whichever is hidden
                    is display:none, so screen readers get the photo once. */}
                <div className="hero-head">
                  <div>
                    <h1 className="hero-title">{t.heroTitle}</h1>
                  </div>
                  <figure className="hero-print hero-print-inline">
                    <img src="/connor-and-dad.jpg" alt={t.missionPhotoAlt} />
                    <figcaption>{t.missionPhotoCaption}</figcaption>
                  </figure>
                </div>
                <p>{t.heroBody1}</p>
                <p><Emphasis text={t.heroBody2} /></p>
                <div className="hero-sig">
                  <span className="hero-faces" aria-hidden="true">
                    <img src="/connor.jpg" alt="" />
                  </span>
                  <span>
                    <span className="hero-hand">{t.heroSignature}</span>
                    <small>{t.heroSignatureRole}</small>
                  </span>
                </div>
                <div className="hero-ctas">
                  <button className="btn primary hero-cta-main" onClick={() => document.getElementById('search-start')?.scrollIntoView({ behavior: 'smooth' })}>{t.heroCtaSearch}</button>
                  <button className="btn soft" onClick={() => setShowMission(true)}>{t.heroCtaStory}</button>
                  <a className="btn soft" href="/how-it-works" onClick={(e) => { e.preventDefault(); navigate('/how-it-works'); window.scrollTo(0, 0); }}>{t.navHow}</a>
                </div>
                <p className="hero-privacy">
                  <a href="/privacy" onClick={(e) => { e.preventDefault(); navigate('/privacy'); window.scrollTo(0, 0); }}>
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
                    {t.footerPrivacy}
                  </a>
                </p>
              </div>
              <figure className="hero-print hero-print-side">
                <img src="/connor-and-dad.jpg" alt={t.missionPhotoAlt} />
                <figcaption>{t.missionPhotoCaption}</figcaption>
              </figure>
            </div>

            <div className="proof-strip">
              <div className="proof-free">
                <strong className="proof-short">{t.proofFreeTitle}</strong>
                <span className="proof-short">{t.proofFreeBody}</span>
                <strong className="proof-long">{t.proofFreeTitleLong}</strong>
                <span className="proof-long">{t.proofFreeBodyLong}</span>
              </div>
              <div><strong>{t.proofPrivateTitle}</strong><span>{t.proofPrivateBody}</span></div>
              <div><strong>{t.proofRegistriesTitle}</strong><span>{t.proofRegistriesBody}</span></div>
              <div><strong>{t.proofGrantsTitle(ASSISTANCE_PROGRAM_COUNT)}</strong><span>{t.proofGrantsBody}</span></div>
              <div>
                <strong>{t.proofOpenTitle}</strong>
                <span>
                  {t.proofOpenBody}{' '}
                  <a href={SOURCE_CODE_URL} target="_blank" rel="noreferrer">{t.sourceCodeLink}</a>
                </span>
              </div>
            </div>

            {savedSearches.length > 0 && (
              <div className="card">
                <h3>{t.savedTitle}</h3>
                <p className="muted">{t.savedBody}</p>
                <ul className="saved-list">
                  {savedSearches.map((saved) => (
                    <li key={saved.id}>
                      <span className="saved-what">
                        <strong>{savedLabel(saved.profile)}</strong>
                        <span className="muted">
                          {t.savedLastRun(
                            new Date(saved.lastRunAt).toLocaleDateString(lang === 'es' ? 'es' : 'en-US', {
                              month: 'short', day: 'numeric', year: 'numeric',
                            }),
                          )}
                        </span>
                      </span>
                      <span className="saved-actions">
                        <button className="btn primary sm" onClick={() => rerunSaved(saved)}>
                          {t.savedRun}
                        </button>
                        <button className="btn ghost sm" onClick={() => removeSaved(saved.id)}>
                          {t.savedDelete}
                        </button>
                      </span>
                    </li>
                  ))}
                </ul>
                {savedNeedsAck && !acknowledged && (
                  <div className="note warn" style={{ marginTop: 12 }}>
                    <span className="ico"><Icon name="alert" /></span>
                    <span>{t.savedNeedsAck}</span>
                  </div>
                )}
              </div>
            )}

            <div className="card search-start" id="search-start">
              <h2>{t.profileTitle}</h2>
              <p className="muted">{t.profileSubtitle}</p>
              {WALKTHROUGH_VIDEO && (
                <button type="button" className="watch-link" onClick={() => setWatching(true)}>
                  <span className="watch-play" aria-hidden="true" />
                  {t.watchLink}
                </button>
              )}

              {/* First thing in the form for beta testers, above the file drop
                  (Connor: below it, testers saw the upload first). */}
              {isBeta && (
                <BetaSamplePicker
                  t={t}
                  onPick={(profile) => {
                    setReportText(profile.text);
                    applyScrub(profile.text);
                    setCountry(profile.country);
                    setLocation(profile.location);
                    setBetaSample(profile);
                  }}
                />
              )}
              {/* Reads the file in the browser and hands the text to the same
                  scrub path as pasting. There is no upload endpoint. Hidden
                  for beta testers, who use the sample profiles (Connor). */}
              {!isBeta && <>
              <div
                className={`dropzone ${dragging ? 'over' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
                onDragLeave={() => setDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragging(false);
                  const file = e.dataTransfer.files[0];
                  if (file) void ingestFile(file);
                }}
              >
                <div className="dz-icon" aria-hidden="true"><Icon name="doc" size={26} /></div>
                <div className="dz-main">
                  <strong>{fileReading ? t.dropReading : t.dropTitle}</strong>
                  <span className="dz-sub">{t.dropSubtitle}, {t.dropOr}</span>
                </div>
                <label className="btn ghost sm dz-browse">
                  {t.dropBrowse}
                  <input
                    type="file"
                    accept=".pdf,.txt,.text,.md,text/plain,application/pdf,image/*,.heic,.heif"
                    className="sr"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) void ingestFile(file);
                      e.target.value = '';
                    }}
                  />
                </label>
              </div>
              <p className="dz-privacy"><Icon name="lock" size={13} /> {t.dropPrivacy}</p>
              </>}
              {fileName && !fileError && unclearLines === null && (
                <div className="note good" style={{ marginTop: 10 }}>
                  <span className="ico"><Icon name="check" /></span>
                  <span>{t.dropLoaded(fileName)}</span>
                </div>
              )}
              {fileName && !fileError && unclearLines !== null && (
                <div className="note warn" role="status" style={{ marginTop: 10 }}>
                  <span className="ico"><Icon name="check" /></span>
                  <span>
                    {t.dropLoadedPhoto(fileName)}
                    {unclearLines > 0 && <> {t.dropUnclearLines(unclearLines)}</>}
                  </span>
                </div>
              )}
              {fileError && (
                <div className="note bad" role="alert" style={{ marginTop: 10 }}>
                  <span className="ico"><Icon name="alert" /></span>
                  <span>
                    {fileError === 'unsupported_type' ? t.fileErrUnsupported
                      : fileError === 'no_text_found' ? t.fileErrNoText
                      : fileError === 'too_large' ? t.fileErrTooLarge
                      : t.fileErrParse}
                  </span>
                </div>
              )}

              <div className="field" style={{ marginTop: 16 }}>
                <label htmlFor="report">{isBeta ? t.betaPasteLabel : t.pasteLabel}</label>
                <textarea
                  id="report"
                  ref={reportRef}
                  value={reportText}
                  placeholder={t.pastePlaceholder}
                  // Pasting a report now de-identifies and extracts at once,
                  // the same as loading a file. Before, a pasted report did
                  // nothing until the button below was clicked, and anyone who
                  // moved straight on saw a form that looked half-filled —
                  // stage and biomarker placeholders read as extracted values
                  // — with age and cancer type still empty. Typing does not
                  // trigger this; only a paste does.
                  //
                  // Any non-empty paste qualifies, not just a "long enough"
                  // one. A length floor here used to require >40 characters,
                  // on the theory that a short paste was more likely noise
                  // than a real profile — but the app explicitly invites a
                  // short plain-language description ("Glioblastoma, no
                  // biomarkers listed, US" is 38 characters) as an
                  // alternative to pasting a full report, and a length floor
                  // can only ever be arbitrary: any number picked will always
                  // be wrong for some genuinely complete, shorter profile. The
                  // paste event itself already distinguishes deliberate
                  // content from incidental typing; nothing else is needed.
                  onPaste={() => { pastedRef.current = true; }}
                  onChange={(e) => {
                    setReportText(e.target.value);
                    if (pastedRef.current) {
                      pastedRef.current = false;
                      if (e.target.value.trim().length > 0) applyScrub(e.target.value);
                    }
                  }}
                />
                <p className="muted field-help">{t.pasteHelp}</p>
              </div>
              <div className="actions">
                {/* When the current text was already scrubbed — e.g. a sample
                    was loaded, which runs this automatically — the button
                    says so instead of implying nothing has happened yet. It
                    stays clickable: re-running is harmless if the patient
                    wants a fresh check. */}
                {scrub && scrubbedFor === reportText ? (
                  <button className="btn ghost" onClick={() => applyScrub(reportText)}>
                    <Icon name="check" size={14} /> {t.scrubDoneCta}
                  </button>
                ) : (
                  <button className="btn primary" disabled={!reportText.trim()} onClick={() => applyScrub(reportText)}>
                    {t.scrubCta}
                  </button>
                )}
                <button
                  className="btn ghost"
                  onClick={() => { setReportText(''); setScrub(null); setScrubbedFor(null); }}
                >
                  {t.clearCta}
                </button>
              </div>
            </div>

            {scrub && (
              <div className="card">
                {/* §4 rec 3 — three distinct states, never one reassuring banner.
                    A beta sample is a short fictional summary, not a report
                    layout, so "format not recognized" only confused testers
                    (Connor); say what it is instead. */}
                {betaSample && reportText === betaSample.text ? (
                  <div className="note good">
                    <span className="ico"><Icon name="check" /></span>
                    <span>
                      <strong>{t.betaSampleLoaded}</strong> {t.betaSampleLoadedBody}
                    </span>
                  </div>
                ) : scrub.outcome === 'description' ? (
                  <div className="note warn">
                    <span className="ico">ℹ</span>
                    <span>
                      <strong>{t.scrubDescriptionTitle}</strong>
                      {t.scrubDescriptionBody}
                      {scrub.heuristicMatches.length > 0 && ` ${t.scrubRedacted}: ${scrub.heuristicMatches.join(', ')}.`}
                    </span>
                  </div>
                ) : scrub.outcome === 'format_unrecognized' ? (
                  <div className="note bad" role="alert">
                    <span className="ico"><Icon name="alert" /></span>
                    <span>
                      <strong>{t.scrubUnknownTitle}</strong>
                      {t.scrubUnknownBody}
                    </span>
                  </div>
                ) : scrub.outcome === 'recognized_nothing_found' ? (
                  <div className="note warn">
                    <span className="ico">ℹ</span>
                    <span>
                      <strong>{t.scrubNothingTitle}</strong>
                      {t.scrubNothingBody}
                    </span>
                  </div>
                ) : (
                  <div className="note good">
                    <span className="ico"><Icon name="check" /></span>
                    <span>
                      <strong>{t.scrubCompleteTitle}</strong>
                      {t.scrubRedacted}: {scrub.redactedFields.join(', ')}
                      {scrub.heuristicMatches.length > 0 && `, ${scrub.heuristicMatches.join(', ')}`}
                      {' — '}
                      {t.scrubRetained}: {t.scrubRetainedList}
                    </span>
                  </div>
                )}
                <pre className="report" style={{ marginTop: 13 }} tabIndex={0} aria-label={t.scrubbedLabel}>{scrub.scrubbedText}</pre>
                <p className="muted" style={{ marginTop: 9 }}><Icon name="lock" size={13} /> {t.scrubLocal}</p>
              </div>
            )}

            {/* Keyed to each extraction so the fields are rebuilt already filled.
                On a Chromebook, age and cancer type looked empty after a report
                loaded and only appeared when clicked, although the values were
                set (the "From your report" badge showed). Not reproduced
                elsewhere; a freshly created input is drawn with its value, which
                rules out a stale redraw. Autofill is off on these fields too. */}
            <div className="card" key={`profile-${extractionCount}`}>
              {/* Required first, optional after, and nothing hidden. The two
                  fields that gate a search are worth about six lines; the rest
                  of the form is where this stops looking like a search box and
                  starts looking like it understands oncology, which is not
                  something to put behind a disclosure. Both groups get a
                  heading: with one on only the optional half, the required
                  fields could be told apart only by reading every label. */}
              <div className="required-head">
                <h3>{t.requiredTitle}</h3>
                <p className="muted">{t.requiredBody}</p>
              </div>

              <div className="grid1">
                <div className="field">
                  <label htmlFor="ct">
                    {t.fieldCancerType}
                    <span className="req" aria-hidden="true">*</span><span className="sr">{t.requiredMark}</span>
                    {scrub && (
                      <span className={`pill ${cancerTypeExtracted ? 'from' : 'missing'}`}>
                        {cancerTypeExtracted ? t.extractedBadge : t.notExtracted}
                      </span>
                    )}
                  </label>
                  {/* Ghost-text completion, not a datalist. The datalist's suggestion
                      popup is native OS chrome this stylesheet cannot reach -- on
                      Safari on a Mac in dark mode it rendered with dark, translucent
                      native styling against this always-light page, and
                      color-scheme: light did not fix it.
                      The field's real value is set only from what is typed, or from
                      an explicit accept (Tab, Enter, or Right Arrow at the end of the
                      text) -- never silently, from a suggestion appearing. A first
                      version used the input's own value plus a text selection, which
                      meant the committed value was already the full suggestion the
                      moment one appeared; the selection only looked unconfirmed. The
                      hint here is a separate, non-interactive overlay: the already-
                      typed portion is rendered transparent so it takes the same
                      width as the real text beneath it, and only the suggested
                      remainder is visible, in a muted colour, past the real cursor. */}
                  <div className="ct-wrap">
                    <input
                      id="ct"
                      aria-required="true"
                      autoComplete="off"
                      value={cancerType}
                      onKeyDown={(e) => {
                        if (!cancerTypeGhost) return;
                        const el = e.currentTarget;
                        const atEnd = el.selectionStart === cancerType.length && el.selectionEnd === cancerType.length;
                        if (e.key === 'Tab' || e.key === 'Enter' || (e.key === 'ArrowRight' && atEnd)) {
                          if (e.key !== 'Tab') e.preventDefault();
                          setCancerType(cancerTypeGhost);
                          setCancerTypeGhost(null);
                        }
                      }}
                      onChange={(e) => {
                        const typed = e.target.value;
                        setCancerType(typed);
                        setCancerTypeGhost(suggestCompletion(typed, CANCER_TYPE_OPTIONS));
                      }}
                    />
                    {cancerTypeGhost && (
                      <div className="ct-ghost" aria-hidden="true">
                        <span className="ct-ghost-typed">{cancerType}</span>
                        <span>{cancerTypeGhost.slice(cancerType.length)}</span>
                      </div>
                    )}
                  </div>
                  {/* Phone keyboards have no Tab or arrow keys, so on a phone the
                      gray suggestion above could not be accepted at all (Connor,
                      2026-10-15). A tap is still an explicit choice, unlike
                      accepting on space (which would cut off "lung
                      adenocarcinoma" at "lung ") or on leaving the field. */}
                  {cancerTypeGhost && (
                    <div className="place-choices ct-suggest">
                      <button
                        type="button"
                        className="btn ghost sm"
                        onClick={() => {
                          setCancerType(cancerTypeGhost);
                          setCancerTypeGhost(null);
                        }}
                      >
                        {t.ctUseSuggestion(cancerTypeGhost)}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Adults only at launch (Connor, 2026-10-07), so age is required:
                  the search stays off until an age of 18 or over is entered,
                  and under 18 shows where children's trials are found instead
                  of running a search. */}
              <div className="grid2" style={{ marginTop: 14 }}>
                <div className="field">
                  <label htmlFor="age">{t.fieldAge}<span className="req" aria-hidden="true">*</span><span className="sr">{t.requiredMark}</span></label>
                  <input id="age" aria-required="true" inputMode="numeric" autoComplete="off" value={age} onChange={(e) => setAge(e.target.value)} aria-describedby={isMinor ? 'minor-note' : undefined} />
                </div>
                <div className="field">
                  <label htmlFor="country">{t.fieldCountry}<span className="req" aria-hidden="true">*</span><span className="sr">{t.requiredMark}</span></label>
                  <select id="country" value={country} onChange={(e) => setCountry(e.target.value)} aria-describedby="country-note" disabled={OFFERED_COUNTRIES.length < 2}>
                    {OFFERED_COUNTRIES.map(([name]) => <option key={name} value={name}>{t.countryNames[name] ?? name}</option>)}
                  </select>
                </div>
              </div>
              {/* Full width under the age/country row, so the two fields keep
                  equal heights. A country we don't cover reads as a warning. */}
              <p
                id="country-note"
                className={outsideCountry ? 'note warn' : 'muted'}
                style={outsideCountry ? { marginTop: 10 } : { marginTop: 6, fontSize: 12.5 }}
              >
                {outsideCountry ? t.countryNotCovered(t.countryNames[outsideCountry] ?? outsideCountry) : t.countryUsOnly}
              </p>
              {isMinor && <MinorNotice t={t} />}
              <div className="field" style={{ marginTop: 14 }}>
                  <label htmlFor="loc">{countryCode === 'US' ? t.fieldLocationUs : t.fieldLocation}<span className="req" aria-hidden="true">*</span><span className="sr">{t.requiredMark}</span>{extractedLocation !== null && location === extractedLocation && <span className="pill from">{t.extractedBadge}</span>}</label>
                  <input
                    id="loc"
                    aria-required="true"
                    aria-invalid={shownLocationIssue ? true : undefined}
                    aria-describedby={shownLocationIssue ? 'loc-issue' : undefined}
                    autoComplete="off"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    onBlur={() => { if (location.trim()) void locationReady(); }}
                    placeholder={countryCode === 'US' ? t.phLocation : t.phLocationIntl}
                  />
                </div>
              {shownLocationIssue && (
                <div className="note warn location-issue" id="loc-issue" role="alert" style={{ marginTop: 8 }}>
                  <span className="ico" aria-hidden="true"><Icon name="alert" /></span>
                  <span>
                    {shownLocationIssue.kind === 'choose' ? (
                      <>
                        {t.locChoose(location.trim())}
                        <span className="place-choices">
                          {shownLocationIssue.options.map((choice) => (
                            <button key={choice} type="button" className="btn ghost sm" onClick={() => { setLocation(choice); setLocationIssue(null); }}>
                              {choice}
                            </button>
                          ))}
                        </span>
                      </>
                    ) : (
                      <>
                        {countryCode === 'US' ? t.locNotFoundUs(location.trim()) : t.locNotFound(location.trim())}
                        {shownLocationIssue.suggestion && (
                          <span className="place-choices">
                            <button type="button" className="btn primary sm" onClick={() => { setLocation(shownLocationIssue.suggestion ?? location); setLocationIssue(null); }}>
                              {t.locUseSuggestion(shownLocationIssue.suggestion)}
                            </button>
                          </span>
                        )}
                      </>
                    )}
                    <button type="button" className="link-btn location-anyway" disabled={!canSearch} onClick={() => void search(undefined, undefined, { skipLocationCheck: true })}>
                      {t.locSearchAnyway}
                    </button>
                  </span>
                </div>
              )}
              <p className="muted" style={{ marginTop: 6, fontSize: 12.5 }}>{t.locationHelp}</p>

              {/* §4.2 — the field the organ lock anchors to gets explicit confirmation. */}
              {scrub && !cancerTypeExtracted && (
                <div className="note warn" style={{ marginTop: 12 }}>
                  <span className="ico"><Icon name="alert" /></span>
                  <span>{t.confirmCancerType}</span>
                </div>
              )}

              <div className="optional-head">
                <h3>{t.optionalTitle}</h3>
                <p className="muted">{t.optionalBody}</p>
              </div>

              {/* Two and two, at every width. Four across was tight enough that
                  "Relationship to patient" and its select had no room to
                  breathe, and stage on its own line looked like an
                  afterthought. */}
              {/* Only age and sex stay paired on a phone. The other four hold values
                  too long for a half-width box at 16px — "United Kingdom",
                  "Family member" and "Stage IV (metastatic / advanced)" were all
                  being clipped — so they take the full width and stack. */}
              <div className="grid2">
                <div className="field">
                  <label htmlFor="rel">{t.fieldRelationship}</label>
                  <select id="rel" value={relationship} onChange={(e) => setRelationship(e.target.value)}>
                    <option value="self">{t.relSelf}</option>
                    <option value="caregiver">{t.relCaregiver}</option>
                    <option value="family_member">{t.relFamily}</option>
                    <option value="clinician">{t.relClinician}</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="stage">{t.fieldStage}</label>
                  <select id="stage" value={stage} onChange={(e) => setStage(e.target.value)}>
                    <option value="">{t.stageUnknown}</option>
                    {/* A report's sub-stage ("Stage IIB") is kept as read, and
                        searched with, but had no option here: the box showed
                        "unknown" while the search used IIB, so the value could
                        not be checked or corrected. Shown as its own option. */}
                    {stage && !STAGES.some((v) => v === stage) && <option value={stage}>{stageLabel(stage, t.stageNames, lang)}</option>}
                    {STAGES.map((v) => <option key={v} value={v}>{t.stageNames[v] ?? v}</option>)}
                  </select>
                </div>
              </div>

              <div className="grid2 grid-tight" style={{ marginTop: 14 }}>
                <div className="field">
                  <label htmlFor="sex">{t.fieldSex}</label>
                  <select id="sex" value={sex} onChange={(e) => setSex(e.target.value as BiologicalSex)}>
                    <option value="unspecified">—</option>
                    <option value="female">{t.sexFemale}</option>
                    <option value="male">{t.sexMale}</option>
                    <option value="intersex">{t.sexIntersex}</option>
                  </select>
                </div>
              </div>

              <div className="field" style={{ marginTop: 14 }}>
                <label htmlFor="bm">{t.fieldBiomarkers}</label>
                <input id="bm" autoComplete="off" value={biomarkers} onChange={(e) => setBiomarkers(e.target.value)} placeholder={t.phBiomarkers} />
              </div>

              <div className="grid2" style={{ marginTop: 14 }}>
                <div className="field">
                  <label htmlFor="lines">
                    {t.fieldPriorLines}
                    {scrub && priorLinesExtracted && <span className="pill from">{t.extractedBadge}</span>}
                  </label>
                  <select id="lines" value={priorLines} onChange={(e) => setPriorLines(e.target.value)}>
                    <option value="">{t.priorUnknown}</option>
                    <option value="0">{t.priorNone}</option>
                    <option value="1">1</option>
                    <option value="2">2</option>
                    <option value="3">{t.priorThreeOrMore}</option>
                  </select>
                </div>
                <div className="field">
                  <label htmlFor="priortx">
                    {t.fieldPriorTreatments}
                    {scrub && priorTreatmentsExtracted && <span className="pill from">{t.extractedBadge}</span>}
                  </label>
                  <input
                    id="priortx"
                    autoComplete="off"
                    value={priorTreatments}
                    onChange={(e) => setPriorTreatments(e.target.value)}
                    placeholder={t.phPriorTreatments}
                  />
                </div>
                {(healthFindings.hiv || healthFindings.ejectionFraction !== null) && (
                  <p className="health-note">
                    {t.healthNote(
                      [
                        healthFindings.hiv ? 'HIV' : '',
                        healthFindings.ejectionFraction !== null ? t.healthEf(healthFindings.ejectionFraction) : '',
                      ].filter(Boolean).join(', '),
                    )}{' '}
                    <button type="button" className="linklike" onClick={() => setHealthFindings(NO_HEALTH_FINDINGS)}>
                      {t.healthRemove}
                    </button>
                  </p>
                )}
              </div>
              <p className="muted" style={{ marginTop: 6, fontSize: 12.5 }}>{t.priorHelp}</p>

              <h3 style={{ marginTop: 20 }}>{t.travelTitle}</h3>
              <div className="radios" style={{ marginTop: 8 }}>
                <label className={`radio ${travel === 'willing_with_grant' ? 'on' : ''}`}>
                  <input type="radio" checked={travel === 'willing_with_grant'} onChange={() => setTravel('willing_with_grant')} />
                  <span>
                    <span className="t">{t.travelWilling}</span>
                    <span className="d">{t.travelWillingBody}</span>
                  </span>
                </label>
                <label className={`radio ${travel === 'strictly_local' ? 'on' : ''}`}>
                  <input type="radio" checked={travel === 'strictly_local'} onChange={() => setTravel('strictly_local')} />
                  <span>
                    <span className="t">{t.travelLocal}</span>
                    <span className="d">{t.travelLocalBody}</span>
                  </span>
                </label>
              </div>

              {/* One tick now carries two things: the prototype caution, and the
                  explicit consent Article 9 wants before health data is sent
                  anywhere. They are separate sentences rather than one blurred
                  paragraph, because consent has to be informed to count, and a
                  reader who skims should still see what they are agreeing to.
                  The link sits outside the label so tapping it opens the notice
                  instead of silently ticking the box. */}
              <label className="ack" id="ack" style={{ marginTop: 16 }}>
                <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
                <span>
                  <span className="t"><Icon name="alert" size={14} /> {t.ackTitle} ({t.required})</span>
                  <span className="d">{t.ackBody}</span>
                  <span className="d ack-consent">{t.ackConsent}</span>
                </span>
              </label>
              <p className="ack-link">
                <a
                  href="/privacy"
                  onClick={(e) => { e.preventDefault(); navigate('/privacy'); window.scrollTo(0, 0); }}
                >
                  {t.ackConsentLink}
                </a>
              </p>

              {error && (
                <div className="note bad" role="alert" style={{ marginTop: 12 }}>
                  <span className="ico"><Icon name="alert" /></span>
                  <span>{error}</span>
                </div>
              )}

              <button className="btn primary full" style={{ marginTop: 16 }} disabled={!canSearch} onClick={() => void search()}>
                {t.searchCta}
              </button>
            </div>

            <div className="stat-card">
              <div className="stat-text">
                <h2>{t.statEyebrow}</h2>
                <p><Emphasis text={t.statHeadline} /></p>
                <p><Emphasis text={t.statBody} /></p>
              </div>
              <div className="stat-clippings">
                <a
                  className="clipping clipping-1"
                  href={t.statClip1Url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span className="clipping-journal">{t.statClip1Journal}</span>
                  <span className="clipping-headline">{t.statClip1Headline}</span>
                  <span className="clipping-byline">{t.statClip1Byline}</span>
                  <span className="clipping-doi">{t.statClip1UrlLabel}</span>
                </a>
                <a
                  className="clipping clipping-2"
                  href={t.statClip2Url}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span className="clipping-journal">{t.statClip2Journal}</span>
                  <span className="clipping-headline">{t.statClip2Headline}</span>
                  <span className="clipping-byline">{t.statClip2Byline}</span>
                  <span className="clipping-doi">{t.statClip2UrlLabel}</span>
                </a>
              </div>
            </div>
          </>
        )}

        {!isInfo && step === 'loading' && (() => {
          const current = Math.min(STAGE_ORDER.indexOf(stageNow), 3);
          const searched = lastProfile
            ? [lastProfile.cancerType, lastProfile.cancerStage, lastProfile.locationText || lastProfile.country]
                .filter((part) => part && part !== t.stageUnknown)
                .join(', ')
            : '';
          return (
            <div className="loading">
              <div className="card loading-card">
                <div className="loading-step" role="status" aria-live="polite">
                  {t.loadingStepOf(current + 1, 4)}
                </div>
                <h2 className="loading-title">{t.loadingTitle}</h2>
                <p className="loading-duration">{t.loadingDuration}</p>
                {searched && <p className="loading-searched">{searched}</p>}
                <div className="loading-bar" aria-hidden="true">
                  {/* Completed stages fill whole quarters; the running one
                      shows as half its quarter, never as finished. */}
                  <span style={{ width: `${((current * 2 + 1) / 8) * 100}%` }} />
                </div>
                <ol className="loading-steps">
                  {STAGE_PLAN(t).map(({ key, label, sub }, i) => {
                    const state = i < current || stageNow === 'done' ? 'done' : i === current ? 'on' : 'todo';
                    return (
                      <li key={key} className={`loading-row ${state}`}>
                        <span className="loading-icon" aria-hidden="true">
                          {state === 'done' && (
                            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                          )}
                        </span>
                        <span className="loading-text">
                          <span className="loading-label">{label}</span>
                          <span className="loading-sub">{sub}</span>
                          {key === 'querying' && poolCount !== null && (
                            <span className="loading-count">{t.loadingFound(poolCount)}</span>
                          )}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </div>
              <div className="loading-ghosts" aria-hidden="true">
                <div className="ghost"><i /><i /><i /></div>
                <div className="ghost"><i /><i /></div>
              </div>
              <p className="loading-reassure">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2" /><path d="M8 11V8a4 4 0 0 1 8 0v3" /></svg>
                {t.loadingReassure}
              </p>
            </div>
          );
        })()}

        {!isInfo && step === 'results' && result && (
          <>
            <Results
              result={result}
              summary={summarizeResults(result)}
              t={t}
              language={lang}
              patientLocation={location || country}
              degraded={degraded}
              grantsUnavailable={grantsUnavailable}
              saved={{
                savedId: currentSavedId,
                onSave: saveCurrentSearch,
                newIds: newInfo?.ids ?? null,
                newSince: newInfo?.since ?? null,
              }}
              onEdit={editSearch}
              onEditDescription={editDescription}
              betaFeedbackSlotId={isBeta && lastProfile ? 'beta-fb-bottom' : undefined}
              topSlot={isBeta && lastProfile ? (
                <BetaFeedbackLauncher
                  bottomTargetId="beta-fb-bottom"
                  key={result.pool.length + lastProfile.locationText}
                  t={t}
                  result={result}
                  profile={lastProfile}
                  sample={betaSample && reportText === betaSample.text ? betaSample : null}
                  aiRanked={result.providerKind === 'model' && !degraded}
                  searchId={betaSearchId}
                />
              ) : undefined}
              onRetryLocation={(text) => {
                setLocation(text);
                if (lastProfile) void search({ ...lastProfile, locationText: text });
              }}
              profile={lastProfile ?? {
                relationship: 'self', age: null, biologicalSex: 'unspecified',
                cancerType, cancerStage: stage, biomarkers: [],
                priorTherapyLines: null, priorTreatments: '',
                country, countryCode, locationText: location,
                travelWillingness: travel, language: lang,
              }}
            />
            <div style={{ textAlign: 'center', marginTop: 24 }}>
              <button className="btn ghost" onClick={startNewSearch}>
                ← {t.searchAgain}
              </button>
            </div>
          </>
        )}

      </main>

      <FloatingHelp t={t} />

      {/* Opened from the search form's "watch a walkthrough" link rather than
          sitting as its own card. Nothing downloads until it's opened: the
          file is tens of megabytes. */}
      {watching && WALKTHROUGH_VIDEO && (
        <div className="overlay" onClick={() => setWatching(false)}>
          <div className="modal video-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t.watchTitle}>
            <button className="x" onClick={() => setWatching(false)} aria-label={t.close}>×</button>
            {/* Dated file names: videos and images are cached for 7 days
                (firebase.json), so a new video under the old name kept
                playing the old one on a phone that had watched it
                (2026-10-29). Give each new recording a new name. */}
            <video className="wt-player" src={WALKTHROUGH_VIDEO} poster="/walkthrough-2026-10-29-poster.jpg" controls autoPlay playsInline preload="none" />
          </div>
        </div>
      )}

      {showMission && (
        <ModalDialog onClose={() => setShowMission(false)} labelledBy="mission-title">
            <button className="x" onClick={() => setShowMission(false)} aria-label={t.close}>×</button>
            <h2 id="mission-title">{t.missionTitle}</h2>
            <p className="muted">{t.missionSubtitle}</p>
            <div className="quote">
              <div className="quote-inner">
                <figure className="quote-photo">
                  <img
                    src="/connor-and-dad.jpg"
                    alt={t.missionPhotoAlt}
                    loading="lazy"
                  />
                  <figcaption>{t.missionPhotoCaption}</figcaption>
                </figure>
                <div className="quote-text">
                  <div className="q">“{t.missionQuote}”</div>
                  <p>{t.missionBody1}</p>
                  <p>{t.missionBody2}</p>
                  {/* Signed, because this is Connor's story specifically — an
                      unsigned first-person account under two names reads as
                      either author's, which would misattribute a bereavement. */}
                  <p className="signature">— {t.missionSignature}</p>
                </div>
              </div>
            </div>
            <div className="pillars">
              {[
                [t.pillarPrecision, t.pillarPrecisionBody],
                [t.pillarGrants, t.pillarGrantsBody],
                [t.pillarAccess, t.pillarAccessBody],
                [t.pillarPrivacy, t.pillarPrivacyBody],
              ].map(([title, body]) => (
                <div className="pillar" key={title}>
                  <div className="t">{title}</div>
                  <div className="d">{body}</div>
                </div>
              ))}
            </div>
            <div style={{ textAlign: 'right', marginTop: 16 }}>
              <button className="btn primary" onClick={() => setShowMission(false)}>{t.missionClose}</button>
            </div>
        </ModalDialog>
      )}

      <footer className="app">
        {/* Sits above the attribution and is set apart deliberately: a
            dedication read as one more line of footer fine print would be
            worse than not having it. The name is not translated. */}
        <p className="memorial">In memory of Terry Hankins</p>
        {/* Four lines, not eight (Connor, 2026-10-07: the footer had grown
            busy). The email is behind "Contact" (the chat button shows it
            too), "open source soon" is on the homepage already, and the
            credits and legal lines share one line of small print. Required
            and kept: the GeoNames CC BY 4.0 credit, the not-affiliated
            statement, and the LLC. */}
        <p className="footer-line">{t.footerBuiltBy}</p>
        <p className="footer-line footer-links">
          <a href="/how-it-works">{t.navHow}</a>
          <a href="/privacy">{t.footerPrivacy}</a>
          <a href={`mailto:${t.contactEmail}`} target="_blank" rel="noreferrer">{t.footerContact}</a>
          {/* A door for navigators and clinicians: what they write back is
              what a page for them should say. */}
          <a href={`mailto:${t.contactEmail}?subject=${encodeURIComponent('Using TrialGrant Navigator with patients')}`} target="_blank" rel="noreferrer">
            {t.footerPros}
          </a>
        </p>
        <p className="footer-fine">
          {t.footerDataCredit}{' '}
          <a href="https://www.geonames.org" target="_blank" rel="noreferrer">GeoNames</a> (CC BY 4.0).{' '}
          {t.footerNotAffiliated} © 2026 TrialGrant Navigator LLC.
        </p>
      </footer>
    </>
  );
}
