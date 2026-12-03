/**
 * Does the trial's own title or condition list describe a disease setting
 * the patient's stated stage is not in? A ranking signal only: it moves a
 * trial down the list and never hides one (the stage gate,
 * gates/stageCompatibility.ts, is the narrow rule that hides).
 *
 * Why (2026-11-04): once "near you" searched a 60-mile radius, many more
 * nearby trials of every stage entered the pool, and nothing in the score
 * knew stage. A Stage IV bladder profile's no-AI top 10 gained a
 * before-surgery trial, a non-muscle-invasive bladder trial and a
 * post-surgery ctDNA trial, while a metastatic trial dropped out; Stage IV
 * pancreatic got a "locally advanced" radiation trial and a pancreatic-cyst
 * ablation study into the AI's 40.
 *
 * Read only from the title and conditions, where a registry states the
 * setting a trial is built for ("Neoadjuvant ...", "Stage II Breast Cancer
 * AJCC v8", "... Metastatic Castration-Resistant ..."). Eligibility text is
 * not read: it names other settings in passing ("prior adjuvant therapy
 * allowed") far too often.
 *
 * Scanned 2026-11-04 over the pools of all 31 US beta profiles (5,296
 * trials) and every one moved down read: one wrong catch of 378, fixed
 * (NCT05464082, "Predict, Prevent, and Treat Early Metastatic Recurrence of
 * TNBC", is for Stage I-III patients: "prevent ... recurrence" counts as an
 * earlier setting with up to four words between).
 *
 * Two directions, each only where the patient's stage says it plainly:
 * - Stage IV: a trial naming only an earlier setting (surgery, early stage,
 *   non-invasive, locally advanced, stage 0-III) and no advanced one.
 * - Stage I or II: a trial naming only advanced disease (metastatic, stage
 *   IV, advanced) and no earlier setting. Stage III is left alone: "locally
 *   advanced or metastatic" trials often take unresectable stage III.
 * A trial naming both, or neither, is neutral.
 *
 * Added after the Muse test (2026-11-06): a patient with a stated zero prior
 * treatments, not Stage IV, and a title about cancer that came back
 * (NCT06129747, "Ipsilateral Breast Tumor Recurrence"; NCT06295731, "R/M
 * OPSCC"). Stage IV is left out: "recurrent or metastatic" trials often take
 * new metastatic disease. Of 246 titles in 4,667 recruiting trials naming
 * recurrence, 175 pass this test; the wording around them was read.
 */

import type { PatientProfile, TrialCandidate } from '@/types';

export type StageSettingFit = 'mismatch' | 'neutral';

/** Advanced or metastatic disease. "Locally advanced" (and "locoregionally") is removed before this
 *  is tested: on its own it means disease that has not spread. */
const ADVANCED = /\bmetasta\w*|\bstage\s*(?:iv|4)[abc]?\b|\badvanced\b|\bunresectable\b|\binoperable\b/i;

/** A setting before spread: around surgery, early stage, or confined. */
const EARLIER =
  /\b(?:neo-?adjuvant|adjuvant|peri-?operative|pre-?operative|post-?operative|before surgery|after surgery|following surgery|resected|resectable|early[- ]stage|early breast|locali[sz]ed|non-?muscle[- ]invasive|nmibc|in situ|dcis|locally advanced|locoregional(?:ly)? advanced|limited[- ]stage|pathologic(?:al)? complete response|did not achieve pcr|prevent\w*(?:\W+\w+){0,4}\W+recurrence)\b|\bstage\s*(?:0|i{1,3}|[123])[abc]?\b(?!\s*(?:-|–|to|through)\s*(?:iv|4))/i;

/** Cancer that came back, said in a title. */
const RECURRENT_SETTING = /\brecurrence\b|\brecurrent\b|\bR\/M\b|\bre-?irradiation\b/i;
/** The title names recurrence as something else: to prevent, to fear, or
 *  beside newly diagnosed disease. */
const NOT_ONLY_RECURRENT =
  /\bnewly diagnosed\b|\bprimary\b|\bde novo\b|\buntreated\b|\bprevent\w*|\breduc\w*|\brisk\b|\bfear\b|\bdetect\w*|\bpredict\w*|\bsurveillance\b|\bmonitor\w*|\bfree\b|\b(?:or|and) recurrent\b|\bdelay\w*|\bwithout\b|\bafter\b/i;

function settingText(candidate: TrialCandidate): string {
  return [candidate.title, ...candidate.conditions].join(' | ');
}

type PatientStage = 'iv' | 'early' | 'other';

function patientStage(cancerStage: string): PatientStage {
  if (/^\s*stage\s*(?:iv|4)/i.test(cancerStage)) return 'iv';
  if (/^\s*stage\s*(?:0|i{1,2}|[12])(?:[abc]\d?)?\s*$/i.test(cancerStage)) return 'early';
  return 'other';
}

export function stageSettingFit(profile: PatientProfile, candidate: TrialCandidate): StageSettingFit {
  const stage = patientStage(profile.cancerStage);

  if (profile.priorTherapyLines === 0 && stage !== 'iv') {
    if (RECURRENT_SETTING.test(candidate.title) && !NOT_ONLY_RECURRENT.test(candidate.title)) return 'mismatch';
  }

  if (stage === 'other') return 'neutral';

  const text = settingText(candidate);
  const advanced = ADVANCED.test(text.replace(/\b(?:locally|locoregional(?:ly)?) advanced\b/gi, ' '));
  const earlier = EARLIER.test(text);

  if (stage === 'iv') return earlier && !advanced ? 'mismatch' : 'neutral';
  return advanced && !earlier ? 'mismatch' : 'neutral';
}
