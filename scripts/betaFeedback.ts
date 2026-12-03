/**
 * Download the private beta's records for review: every beta search
 * (beta_searches: the profile searched and the trials and programs shown,
 * in ranked order) with any feedback sent about it (beta_feedback) beneath.
 * See functions/src/betaFeedback.ts.
 *
 * Trials are looked up on ClinicalTrials.gov at download time so the
 * report reads "#1 <title> (Phase 3, Recruiting)" rather than bare IDs;
 * programs are named from src/data/realGrants.ts.
 *
 * Reads with your own Google Cloud login (gcloud auth application-default
 * login) and writes to private/ (git-ignored, never committed): a Markdown
 * report to read and a CSV of searches for a spreadsheet. Testers' words
 * stay out of the repo, which is meant to be open-sourced.
 *
 * Usage:
 *   npm run beta:feedback
 *   npm run beta:feedback -- --delete   (at launch: deletes every beta record, as the privacy page promises)
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore, type DocumentData, type Timestamp } from 'firebase-admin/firestore';
import { BETA_PROFILES } from '../src/data/betaProfiles';
import { REAL_GRANTS } from '../src/data/realGrants';

initializeApp({ credential: applicationDefault(), projectId: 'trialgrant-navigator' });
const db = getFirestore();

const when = (d: DocumentData) =>
  (d.createdAt as Timestamp | undefined)?.toDate().toISOString().slice(0, 16).replace('T', ' ') ?? '';

/** NCT ID -> "title (Phase 2, Recruiting)", looked up 100 at a time. */
async function trialNames(ids: string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const nct = [...new Set(ids.filter((id) => /^NCT\d{8}$/.test(id)))];
  for (let i = 0; i < nct.length; i += 100) {
    const batch = nct.slice(i, i + 100);
    const url = `https://clinicaltrials.gov/api/v2/studies?filter.ids=${batch.join(',')}&pageSize=100&fields=NCTId,BriefTitle,Phase,OverallStatus`;
    const data = (await (await fetch(url)).json()) as { studies?: Array<{ protocolSection: Record<string, Record<string, unknown>> }> };
    for (const s of data.studies ?? []) {
      const p = s.protocolSection;
      const phases = ((p.designModule?.phases as string[] | undefined) ?? []).map((x) => x.replace('PHASE', 'Phase ').replace('EARLY_', 'Early ')).join('/');
      const status = String(p.statusModule?.overallStatus ?? '').toLowerCase().replace(/_/g, ' ');
      names.set(String(p.identificationModule?.nctId), `${p.identificationModule?.briefTitle} (${[phases, status].filter(Boolean).join(', ')})`);
    }
  }
  return names;
}

const programName = (id: string) => {
  const g = REAL_GRANTS.find((x) => x.id === id);
  return g ? `${g.program_name} (${g.organization})` : id;
};

async function main() {
  const [searches, feedback] = await Promise.all([
    db.collection('beta_searches').orderBy('createdAt').get(),
    db.collection('beta_feedback').orderBy('createdAt').get(),
  ]);

  if (process.argv.includes('--delete')) {
    for (const snapshot of [searches, feedback]) {
      const batch = db.batch();
      snapshot.docs.forEach((doc) => batch.delete(doc.ref));
      await batch.commit();
    }
    console.log(`Deleted ${searches.size} beta searches and ${feedback.size} feedback submissions.`);
    return;
  }

  const notes = feedback.docs.map((doc) => doc.data());
  const names = await trialNames(searches.docs.flatMap((doc) => doc.data().trialIds ?? []));
  const label = (d: DocumentData) => BETA_PROFILES.find((p) => p.id === d.sampleId)?.label;

  const feedbackBlock = (f: DocumentData) => [
    `**Feedback** (${when(f)}, ${f.name || 'no name'}): trials looked right **${f.relevant ?? '-'}** · cost help useful **${f.costHelp ?? '-'}**`,
    f.note ? `> ${String(f.note).replace(/\n/g, '\n> ')}` : '_(no note)_',
  ].join('\n');

  const md: string[] = [
    `# Beta review: ${searches.size} searches, ${feedback.size} feedback notes (downloaded ${new Date().toISOString().slice(0, 10)})`, '',
  ];
  const rows: string[][] = [['when', 'sample', 'edited', 'cancer type', 'stage', 'age', 'country', 'city', 'AI', 'trials', 'programs', 'feedback']];
  for (const doc of searches.docs) {
    const s = doc.data();
    const p = s.profile ?? {};
    const mine = notes.filter((f) => f.searchId === s.searchId);
    md.push(
      `## ${when(s)} · ${label(s) ?? '(own description)'}${s.sampleId && !s.sampleUnedited ? ' · edited' : ''}`,
      `${p.cancerType || '?'} · ${p.stage || 'stage not given'} · ${p.age ?? '?'} ${p.sex ?? ''} · ${[p.biomarkers?.join(', '), p.location, p.country].filter(Boolean).join(' · ')} · ${s.aiRanked ? 'AI ranked' : `**sorted without AI**${s.fallbackReason ? ` (${s.fallbackReason})` : ''}`}`,
      '', `**Trials (${(s.trialIds ?? []).length}), in ranked order:**`,
      ...((s.trialIds ?? []) as string[]).map((id, i) => `${i + 1}. ${names.get(id) ?? '(not found on ClinicalTrials.gov)'} · ${id}`),
      ...((s.removed ?? []) as Array<{ id: string; reason: string }>).length
        ? ['', `**Removed by a safety check (${s.removed.length}):** ${(s.removed as Array<{ id: string; reason: string }>).map((r) => `${r.id} (${r.reason})`).join('; ')}`]
        : [],
      ...((s.heldBackIds ?? []) as string[]).length ? ['', `**Held back as not local (${s.heldBackIds.length}):** ${(s.heldBackIds as string[]).join(', ')}`] : [],
      '', `**Programs (${(s.programIds ?? []).length}):** ${((s.programIds ?? []) as string[]).map(programName).join('; ') || 'none'}`, '',
      ...(mine.length ? mine.map(feedbackBlock) : ['_No feedback sent for this search._']), '',
    );
    rows.push([when(s), label(s) ?? '', s.sampleId && !s.sampleUnedited ? 'yes' : '', p.cancerType ?? '', p.stage ?? '', String(p.age ?? ''), p.country ?? '', p.location ?? '',
      s.aiRanked ? 'AI' : 'no AI', (s.trialIds ?? []).join(' '), (s.programIds ?? []).join(' '),
      mine.map((f) => `${f.relevant ?? '-'}/${f.costHelp ?? '-'}: ${f.note ?? ''}`).join(' | ')]);
  }
  const orphans = notes.filter((f) => !f.searchId || !searches.docs.some((d) => d.data().searchId === f.searchId));
  if (orphans.length) md.push('## Feedback not linked to a recorded search', '', ...orphans.map((f) => `${feedbackBlock(f)}\n`));

  mkdirSync('private', { recursive: true });
  const stamp = new Date().toISOString().slice(0, 10);
  const cell = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
  writeFileSync(`private/beta-review-${stamp}.md`, md.join('\n'));
  writeFileSync(`private/beta-searches-${stamp}.csv`, rows.map((r) => r.map(cell).join(',')).join('\n'));
  console.log(`${searches.size} searches, ${feedback.size} feedback -> private/beta-review-${stamp}.md and beta-searches-${stamp}.csv`);
}

void main();
