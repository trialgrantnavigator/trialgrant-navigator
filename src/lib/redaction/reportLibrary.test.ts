import { describe, expect, it } from 'vitest';
import { scrubReport } from './index';
import { REPORT_LIBRARY, type LibraryCase } from './reportLibrary';

function check(c: LibraryCase): void {
  const { extracted, scrubbedText } = scrubReport(c.text);
  const e = c.expect;
  if (e.age !== undefined) expect(extracted.age, 'age').toBe(e.age);
  if (e.sex !== undefined) expect(extracted.biologicalSex, 'sex').toBe(e.sex);
  if (e.cancerType !== undefined) expect(extracted.cancerType, 'cancer type').toBe(e.cancerType);
  if (e.stage !== undefined) expect(extracted.cancerStage, 'stage').toBe(e.stage);
  if (e.markers) {
    if (e.markers.length === 0) expect(extracted.biomarkers, 'markers').toEqual([]);
    else expect(extracted.biomarkers, 'markers').toEqual(expect.arrayContaining(e.markers));
  }
  for (const m of e.noMarkers ?? []) expect(extracted.biomarkers, `no ${m}`).not.toContain(m);
  if (e.treatments) expect(extracted.priorTreatments, 'treatments').toEqual(e.treatments);
  if (e.lines !== undefined) expect(extracted.priorTherapyLines, 'lines').toBe(e.lines);
  if (e.country !== undefined) expect(extracted.country, 'country').toBe(e.country);
  if (e.relationship !== undefined) expect(extracted.relationship, 'relationship').toBe(e.relationship);

  const sent = JSON.stringify(extracted).toLowerCase();
  for (const token of c.phi ?? []) expect(sent, `"${token}" in an extracted field`).not.toContain(token.toLowerCase());
  for (const token of c.phiScrubbed ?? []) expect(scrubbedText, `"${token}" left in scrubbed text`).not.toContain(token);
}

describe('report library', () => {
  for (const kind of [...new Set(REPORT_LIBRARY.map((c) => c.kind))]) {
    describe(kind, () => {
      for (const c of REPORT_LIBRARY.filter((x) => x.kind === kind)) {
        // A known gap passes only while still wrong: once fixed, this fails
        // as a reminder to delete its `gap` line.
        if (c.gap) it.fails(`${c.id} (known gap: ${c.gap})`, () => check(c));
        else it(c.id, () => check(c));
      }
    });
  }

  it('has unique ids', () => {
    expect(new Set(REPORT_LIBRARY.map((c) => c.id)).size).toBe(REPORT_LIBRARY.length);
  });
});
