import { describe, expect, it } from 'vitest';
import { SAMPLE_REPORTS } from '@/data/sampleReports';
import {
  extractBiomarkers,
  extractCancerType,
  extractCountry,
  extractPriorTherapyLines,
  extractPriorTreatments,
  findDiagnosisSection,
  extractStage,
  scrubReport,
} from './index';

function report(id: string): string {
  const found = SAMPLE_REPORTS.find((sample) => sample.id === id);
  if (!found) throw new Error(`sample report not found: ${id}`);
  return found.text;
}

/** Identifier values that must not survive a scrub of any sample report. */
const LEAKED_IDENTIFIERS = [
  'Marla Quinton',
  'H. Ferreira',
  'Imogen Castellan',
  'Peter Oyelaran',
  'Cormac Ballinderry',
  'Aoife Tremayne',
  'Harriet Ngata',
  'Declan Marchetti',
  'pathology@example.org',
  'cellularpathology@example.org',
  'histopathology@example.org',
  'anatpath@example.org',
];

describe('scrubReport across all sample report formats', () => {
  for (const sample of SAMPLE_REPORTS) {
    describe(sample.label, () => {
      it('recognizes the format', () => {
        expect(scrubReport(sample.text).outcome).toBe('redacted');
      });

      it('redacts the patient name', () => {
        const result = scrubReport(sample.text);
        expect(result.redactedFields).toContain('Patient Name');
        expect(result.scrubbedText).not.toContain('SAMPLE, Jordan');
        expect(result.scrubbedText).not.toContain('Sample, Alex');
        expect(result.scrubbedText).not.toContain('Sample, Niamh');
        expect(result.scrubbedText).not.toContain('SAMPLE, Riley');
      });

      it('redacts the date of birth while retaining age', () => {
        const result = scrubReport(sample.text);
        expect(result.redactedFields).toContain('Date of Birth');
        expect(result.scrubbedText).toMatch(/\[REDACTED — AGE: \d{1,3}\]/);
      });

      it('leaves no clinician name or contact address in the output', () => {
        const { scrubbedText } = scrubReport(sample.text);
        for (const identifier of LEAKED_IDENTIFIERS) {
          expect(scrubbedText).not.toContain(identifier);
        }
      });

      it('retains the clinical content matching depends on', () => {
        const { scrubbedText } = scrubReport(sample.text);
        expect(scrubbedText).toMatch(/DIAGNOSIS/i);
        expect(scrubbedText.length).toBeGreaterThan(sample.text.length * 0.5);
      });
    });
  }
});

describe('non-US label coverage (§4 rec 1)', () => {
  it('redacts an NHS number', () => {
    const result = scrubReport(report('uk_pennine_nsclc'));
    expect(result.redactedFields).toContain('National Health Identifier');
    expect(result.scrubbedText).not.toContain('000 000 0000');
  });

  it('redacts a Consultant line, not just Attending Physician', () => {
    const result = scrubReport(report('uk_pennine_nsclc'));
    expect(result.redactedFields).toContain('Physician');
  });

  it('redacts an Irish IHI number and Chart Number', () => {
    const result = scrubReport(report('ie_brendans_breast'));
    expect(result.redactedFields).toContain('National Health Identifier');
    expect(result.redactedFields).toContain('Medical Record Number');
    expect(result.scrubbedText).not.toContain('SB-000000');
  });

  it('redacts an Australian Medicare number and UR number', () => {
    const result = scrubReport(report('au_tasman_colorectal'));
    expect(result.redactedFields).toContain('National Health Identifier');
    expect(result.scrubbedText).not.toContain('TB000000');
  });

  it('handles D.O.B. and Date of Birth as well as DOB', () => {
    for (const id of ['uk_pennine_nsclc', 'ie_brendans_breast', 'au_tasman_colorectal']) {
      expect(scrubReport(report(id)).redactedFields).toContain('Date of Birth');
    }
  });
});

describe('flattened text (§4 — PDF extraction must preserve line structure)', () => {
  // A PDF extractor that joins every text item with a space produces exactly
  // this, and it silently defeats redaction: the identifier patterns anchor on
  // `(?:^|\n|\s{2,})`, so with no line breaks and no double spaces there is
  // nothing for them to match. Shipped once, caught before deploy.
  const FLAT =
    'SURGICAL PATHOLOGY REPORT PATIENT NAME: Sample, Alex MRN: 88213345 ' +
    'DATE OF BIRTH: 04/11/1965 ATTENDING PHYSICIAN: Dr. R. Mensah ' +
    'FINAL DIAGNOSIS: Pancreatic ductal adenocarcinoma, Stage IV';

  const STRUCTURED = [
    'SURGICAL PATHOLOGY REPORT',
    'PATIENT NAME: Sample, Alex',
    'MRN: 88213345',
    'DATE OF BIRTH: 04/11/1965',
    'ATTENDING PHYSICIAN: Dr. R. Mensah',
    'FINAL DIAGNOSIS: Pancreatic ductal adenocarcinoma, Stage IV',
  ].join('\n');

  it('redacts every identifier once line structure is present', () => {
    const out = scrubReport(STRUCTURED).scrubbedText;
    expect(out).not.toContain('88213345');
    expect(out).not.toContain('04/11/1965');
    expect(out).not.toContain('Sample, Alex');
    expect(out).not.toContain('Mensah');
  });

  it('still extracts the clinical fields from structured text', () => {
    const { extracted } = scrubReport(STRUCTURED);
    expect(extracted.cancerType).toBe('Pancreatic Ductal Adenocarcinoma');
    expect(extracted.cancerStage).toBe('Stage IV');
  });

  it('demonstrates why flattening is unsafe: the same content leaks when unlined', () => {
    // Documents the failure mode so nobody "simplifies" the PDF reader back to
    // a plain join. This asserts the leak exists, which is why readFile.ts
    // must never hand scrubReport text shaped like this.
    const out = scrubReport(FLAT).scrubbedText;
    expect(out).toContain('88213345');
    expect(scrubReport(FLAT).outcome).toBe('format_unrecognized');
  });
});

describe('two-column header handling', () => {
  it('does not destroy a second field sharing the line', () => {
    // The original end-of-line approach would take FACILITY with the name.
    const { scrubbedText } = scrubReport(report('us_northwold_pancreatic'));
    expect(scrubbedText).toContain('Northwold Main Hospital');
    expect(scrubbedText).toContain('DATE OF COLLECTION: 01/14/2026');
  });
});

describe('three-state outcome (§4 rec 3)', () => {
  it('reports a short typed description as a description, not an unknown report', () => {
    // The form invites "a sentence or two"; warning that its "report format"
    // was not recognized read as an error (Connor, 2026-10-29).
    const typed =
      'My wife is 52. She has stage 4 breast cancer that spread to her liver. ER positive, PR positive, HER2 negative, PIK3CA mutation. She took letrozole and palbociclib for 2 years, then it grew.';
    expect(scrubReport(typed).outcome).toBe('description');
    expect(scrubReport('Just some notes I typed about my appointment next week.').outcome).toBe('description');
  });

  it('still catches identifiers in a description, and never calls it a success', () => {
    const result = scrubReport('Contact me at someone@example.org about the results.');
    expect(result.heuristicMatches).toContain('Email address');
    expect(result.outcome).toBe('description');
  });

  it('keeps format_unrecognized for longer text in an unknown layout', () => {
    // What a pasted report we don't know looks like: several lines, no known
    // section headers. The strong "review this yourself" warning stays.
    const unknownLayout = [
      'Patient: Jane Example',
      'Seen at Riverside Clinic on 03/02/2026',
      'Breast mass, left, biopsy',
      'Invasive ductal carcinoma, grade 2',
      'ER 95%, PR 40%, HER2 1+',
    ].join('\n');
    expect(scrubReport(unknownLayout).outcome).toBe('format_unrecognized');
    expect(scrubReport('word '.repeat(150)).outcome).toBe('format_unrecognized');
  });

  it('keeps format_unrecognized for a short one-line report with labels', () => {
    // A report copied out of a PDF as one line is short, and its identifiers
    // are the ones the label pass misses (see the flattened-text test).
    expect(scrubReport('Name: Jane Example. Breast cancer, stage 4, ER positive.').outcome).toBe('format_unrecognized');
    expect(scrubReport('Seen 3/2. Diagnosis: breast cancer. Plan: chemo.').outcome).toBe('format_unrecognized');
  });

  it('keeps format_unrecognized for a record number or a report heading without a colon', () => {
    expect(scrubReport('MRN 00482913 KRAS G12C detected. Lung adenocarcinoma.').outcome).toBe('format_unrecognized');
    expect(scrubReport('DOB 04/11/1965, pancreatic cancer, stage 4.').outcome).toBe('format_unrecognized');
    expect(scrubReport('CLINICAL HISTORY\n63-year-old man with a lung mass. No prior treatment.').outcome).toBe('format_unrecognized');
  });

  it('reports format_unrecognized even when the heuristic pass caught something', () => {
    // An identifier was removed, but the layout is still unknown — claiming
    // success here is exactly the false-safety signal §4 rec 3 warns about.
    const lines = ['Contact me at someone@example.org about the results.', 'Line two', 'Line three', 'Line four', 'Line five'];
    const result = scrubReport(lines.join('\n'));
    expect(result.heuristicMatches).toContain('Email address');
    expect(result.outcome).toBe('format_unrecognized');
  });

  it('reports recognized_nothing_found for a de-identified report', () => {
    const clean = [
      'CLINICAL HISTORY:',
      'A 61-year-old female with a pancreatic mass.',
      '',
      'FINAL DIAGNOSIS:',
      'Pancreatic ductal adenocarcinoma. Stage IV.',
      '',
      'MOLECULAR:',
      '- KRAS: POSITIVE (G12D)',
    ].join('\n');
    const result = scrubReport(clean);
    expect(result.outcome).toBe('recognized_nothing_found');
    expect(result.redactedFields).toEqual([]);
  });

  it('distinguishes all three states from one another', () => {
    const outcomes = new Set([
      scrubReport(report('us_northwold_pancreatic')).outcome,
      scrubReport('Random unrelated text with no structure at all.').outcome,
      scrubReport('CLINICAL HISTORY:\nA 61-year-old female.\n\nDIAGNOSIS:\nGlioblastoma.').outcome,
    ]);
    expect(outcomes.size).toBe(3);
  });
});

describe('extraction', () => {
  it('extracts age and sex from each report', () => {
    const expectations: Array<[string, number, string]> = [
      ['us_northwold_pancreatic', 60, 'female'],
      ['uk_pennine_nsclc', 67, 'male'],
      ['ie_brendans_breast', 53, 'female'],
      ['au_tasman_colorectal', 59, 'male'],
    ];
    for (const [id, age, sex] of expectations) {
      const { extracted } = scrubReport(report(id));
      expect(extracted.age).toBe(age);
      expect(extracted.biologicalSex).toBe(sex);
    }
  });

  it('extracts stage', () => {
    expect(extractStage(report('us_northwold_pancreatic'))).toBe('Stage IV');
    expect(extractStage(report('uk_pennine_nsclc'))).toBe('Stage IIIB');
    expect(extractStage(report('ie_brendans_breast'))).toBe('Stage III');
  });

  it('extracts cancer type from the diagnosis section', () => {
    expect(extractCancerType(report('us_northwold_pancreatic'))).toBe('Pancreatic Ductal Adenocarcinoma');
    expect(extractCancerType(report('uk_pennine_nsclc'))).toBe('Non-Small Cell Lung Cancer');
    expect(extractCancerType(report('ie_brendans_breast'))).toBe('Invasive Ductal Carcinoma (Breast)');
    expect(extractCancerType(report('au_tasman_colorectal'))).toBe('Colorectal Adenocarcinoma');
  });

  describe('prior treatment', () => {
    const history = (body: string) => `CLINICAL HISTORY:\n${body}\n\nFINAL DIAGNOSIS:\nPancreatic ductal adenocarcinoma.\n`;

    it('reads one prior line and the regimen from a stated first-line treatment', () => {
      const text = history(
        '62-year-old male with pancreatic adenocarcinoma diagnosed 02/2026, treated\nwith first-line FOLFIRINOX (8 cycles). Restaging CT shows progression.',
      );
      expect(extractPriorTherapyLines(text)).toBe(1);
      expect(extractPriorTreatments(text)).toEqual(['FOLFIRINOX']);
    });

    it('counts cycles as one line, not several', () => {
      expect(extractPriorTherapyLines(history('Status post first-line FOLFIRINOX x 12 cycles.'))).toBe(1);
    });

    it('ignores a line that is only planned — "to guide second-line options"', () => {
      const text = history(
        'Treated with first-line FOLFIRINOX. Biopsy obtained for genomic profiling to guide second-line options.',
      );
      expect(extractPriorTherapyLines(text)).toBe(1);
    });

    it('reads an explicit count and treatment-naive statements', () => {
      expect(extractPriorTherapyLines(history('Metastatic NSCLC after two prior lines of therapy.'))).toBe(2);
      expect(extractPriorTherapyLines(history('Newly diagnosed, treatment-naive.'))).toBe(0);
    });

    it('lists regimens in the order given', () => {
      const text = history('Received first-line FOLFIRINOX, then progressed on second-line gemcitabine and nab-paclitaxel.');
      expect(extractPriorTreatments(text)).toEqual(['FOLFIRINOX', 'gemcitabine', 'nab-paclitaxel']);
      expect(extractPriorTherapyLines(text)).toBe(2);
    });

    it('does not report drugs that were only recommended or considered', () => {
      const text = history('Not a candidate for FOLFIRINOX; gemcitabine monotherapy is being considered.');
      expect(extractPriorTreatments(text)).toEqual([]);
      expect(extractPriorTherapyLines(text)).toBeNull();
    });

    it('does not read drug names from outside the clinical history', () => {
      const text = 'FINAL DIAGNOSIS:\nPancreatic ductal adenocarcinoma.\n\nCOMMENT:\nFOLFIRINOX-based trials may be relevant.';
      expect(extractPriorTreatments(text)).toEqual([]);
    });

    it('returns null rather than guessing when the history contradicts itself', () => {
      expect(extractPriorTherapyLines(history('Treatment-naive. Treated with first-line FOLFOX.'))).toBeNull();
    });

    it('stays silent on the built-in samples, which state no treatment history', () => {
      for (const id of ['us_northwold_pancreatic', 'uk_pennine_nsclc', 'ie_brendans_breast', 'au_tasman_colorectal']) {
        expect(extractPriorTherapyLines(report(id))).toBeNull();
      }
    });

    // Real case, reported testing Profile #5 (multiple myeloma, 2 prior
    // lines, US): a short plain-language profile with no section headers at
    // all extracted neither the line count nor the drug names. Both
    // extractors only ever looked inside a labelled "Clinical History"
    // section, and returned nothing at all when the whole report was one
    // unstructured sentence with no such section to find.
    it('reads prior therapy from a short plain-language profile with no section headers', () => {
      const text = 'Multiple myeloma, 2 prior lines (lenalidomide, bortezomib), US';
      expect(extractPriorTherapyLines(text)).toBe(2);
      expect(extractPriorTreatments(text)).toEqual(['lenalidomide', 'bortezomib']);
    });

    it('still does not read drug names from outside the clinical history in a structured report', () => {
      // Guards the fix above: a *structured* report with no history section
      // (section headers exist, just not one for history) must still stay
      // silent rather than pick up an incidental drug mention elsewhere.
      const text = 'FINAL DIAGNOSIS:\nPancreatic ductal adenocarcinoma.\n\nCOMMENT:\nFOLFIRINOX-based trials may be relevant.';
      expect(extractPriorTreatments(text)).toEqual([]);
      expect(extractPriorTherapyLines(text)).toBeNull();
    });
  });

  describe('standard US part-labeled diagnoses', () => {
    // Most US surgical pathology reports open each diagnosis with a capitalized
    // specimen line. The extractor used to read that line as the next section
    // heading, find an empty diagnosis, and leave the cancer type blank.

    it('reads past a lettered specimen line', () => {
      const text = [
        'FINAL DIAGNOSIS:',
        'A. LIVER, SEGMENT 6, CORE NEEDLE BIOPSY:',
        '   - METASTATIC PANCREATIC DUCTAL ADENOCARCINOMA, moderately differentiated.',
        '',
        'IMMUNOHISTOCHEMISTRY:',
        '- CK7: POSITIVE',
      ].join('\n');
      expect(extractCancerType(text)).toBe('Pancreatic Ductal Adenocarcinoma');
    });

    it('reads past a single-specimen site line and diagnosis written in capitals', () => {
      const text = [
        'FINAL DIAGNOSIS:',
        'PANCREAS, BODY, ENDOSCOPIC ULTRASOUND-GUIDED FNA:',
        'ADENOCARCINOMA OF THE PANCREAS, POORLY DIFFERENTIATED',
        '',
        'COMMENT:',
        'Correlation with imaging is recommended.',
      ].join('\n');
      expect(extractCancerType(text)).toBe('Pancreatic Ductal Adenocarcinoma');
    });

    it('reads past numbered parts', () => {
      const text = [
        'DIAGNOSIS:',
        'PART 1: LUNG, RIGHT UPPER LOBE, WEDGE RESECTION:',
        '- Lung adenocarcinoma, acinar predominant.',
        'PART 2: LYMPH NODE, STATION 7, EXCISION:',
        '- One lymph node, negative for carcinoma (0/1).',
      ].join('\n');
      expect(extractCancerType(text)).toBe('Non-Small Cell Lung Cancer');
    });

    it('still ends the diagnosis at a real section heading', () => {
      // A comment naming a second cancer must stay outside the diagnosis
      // block, or it would make the result ambiguous and blank it out.
      const text = [
        'FINAL DIAGNOSIS:',
        'A. PANCREAS, BIOPSY:',
        '- Pancreatic ductal adenocarcinoma.',
        '',
        'COMMENT:',
        'History of invasive ductal carcinoma of the breast (2014) is noted.',
      ].join('\n');
      expect(extractCancerType(text)).toBe('Pancreatic Ductal Adenocarcinoma');
    });

    it('falls back to the whole report when the diagnosis section is empty', () => {
      const text = ['FINAL DIAGNOSIS:', '', 'MICROSCOPIC DESCRIPTION:', 'Consistent with pancreatic ductal adenocarcinoma.'].join('\n');
      expect(findDiagnosisSection(text)).toBeNull();
      expect(extractCancerType(text)).toBe('Pancreatic Ductal Adenocarcinoma');
    });
  });

  it('does not treat a metastatic site as the primary diagnosis', () => {
    // The US report describes hepatic lesions alongside a pancreatic primary.
    expect(extractCancerType(report('us_northwold_pancreatic'))).not.toMatch(/hepato|liver|cholangio/i);
  });

  it('returns null rather than guessing when two primaries are named', () => {
    const ambiguous = [
      'FINAL DIAGNOSIS:',
      'Invasive ductal carcinoma of the breast and a separate glioblastoma.',
    ].join('\n');
    expect(extractCancerType(ambiguous)).toBeNull();
  });

  it('returns null when no recognized diagnosis is present', () => {
    expect(extractCancerType('FINAL DIAGNOSIS:\nSomething not in the phrase list.')).toBeNull();
  });

  it('falls back to lay phrasing when no precise clinical term matches', () => {
    // The exact free-text case that motivated this: a patient typing their own
    // words rather than pasting a structured pathology report.
    expect(extractCancerType('Connor Hankins pancreatic cancer KRAS G12-D')).toBe('Pancreatic Cancer');
    expect(extractCancerType('I have breast cancer, stage II')).toBe('Breast Cancer');
    expect(extractCancerType('diagnosed with lung cancer last month')).toBe('Lung Cancer');
  });

  it('maps lay phrasing to a generic label, not the specific subtype a structured report would name', () => {
    // "pancreatic cancer" does not say ductal adenocarcinoma, even though
    // that's the most common subtype — asserting it would be a guess the
    // patient never made.
    expect(extractCancerType('pancreatic cancer')).toBe('Pancreatic Cancer');
    expect(extractCancerType('pancreatic cancer')).not.toBe('Pancreatic Ductal Adenocarcinoma');
  });

  it('still prefers precise clinical terminology over lay phrasing when both are present', () => {
    expect(extractCancerType('pancreatic ductal adenocarcinoma, formerly called pancreatic cancer')).toBe(
      'Pancreatic Ductal Adenocarcinoma',
    );
  });

  // Real gap found running a test profile: head and neck cancer had zero
  // coverage in either phrase list, even though the organ lock and registry
  // query system already recognized "Head and Neck Cancer" as a canonical
  // organ label -- the free-text extractor just never got matching phrases.
  it('extracts head and neck squamous cell carcinoma, "head and neck" and "squamous" separated as real phrasing puts them', () => {
    expect(extractCancerType('Head and neck cancer (squamous cell), Stage IV, HPV-positive, US')).toBe(
      'Head and Neck Squamous Cell Carcinoma',
    );
    expect(extractCancerType('HNSCC diagnosed last year')).toBe('Head and Neck Squamous Cell Carcinoma');
  });

  it('falls back to the generic "Head and Neck Cancer" label when no histology is stated', () => {
    expect(extractCancerType('diagnosed with head and neck cancer')).toBe('Head and Neck Cancer');
  });
});

describe('biomarker extraction polarity', () => {
  it('extracts positive findings from the US report', () => {
    const markers = extractBiomarkers(report('us_northwold_pancreatic'));
    expect(markers).toContain('KRAS G12D');
    expect(markers).toContain('TP53 R273H');
    expect(markers).toContain('MSS');
    expect(markers).toContain('TMB-Low');
  });

  it('excludes negative and wild-type results', () => {
    const markers = extractBiomarkers(report('us_northwold_pancreatic')).join(' | ');
    // Reporting these as biomarkers would steer matching toward trials the
    // patient is ineligible for.
    // A negative HER2 result is reported as "HER2-negative" (2026-10-12), never as HER2.
    expect(markers).not.toMatch(/\bHER2\b(?!-negative)/);
    expect(markers).toMatch(/\bHER2-negative\b/);
    expect(markers).not.toMatch(/\bBRCA1\b/);
    expect(markers).not.toMatch(/\bBRCA2\b/);
    expect(markers).not.toMatch(/\bPALB2\b/);
    expect(markers).not.toMatch(/\bNTRK/);
    expect(markers).not.toMatch(/PD-L1/);
  });

  it('extracts an exon-level variant', () => {
    expect(extractBiomarkers(report('uk_pennine_nsclc'))).toContain('EGFR exon 19 deletion');
  });

  it('excludes ALK and ROS1 when no rearrangement was detected', () => {
    const markers = extractBiomarkers(report('uk_pennine_nsclc')).join(' | ');
    expect(markers).not.toMatch(/\bALK\b/);
    expect(markers).not.toMatch(/\bROS1\b/);
  });

  it('captures high PD-L1 expression but not low', () => {
    expect(extractBiomarkers(report('uk_pennine_nsclc'))).toContain('PD-L1 high');
    expect(extractBiomarkers(report('us_northwold_pancreatic'))).not.toContain('PD-L1 high');
  });

  it('extracts MSI-H and TMB-High from the Australian report', () => {
    const markers = extractBiomarkers(report('au_tasman_colorectal'));
    expect(markers).toContain('MSI-H');
    expect(markers).toContain('TMB-High');
    expect(markers).toContain('BRAF V600E');
  });

  // Real case: a patient pasted "Colon cancer, Stage III, MSI-High,
  // untreated, UK" and it produced zero biomarkers. The MSI pattern only
  // matched the bare abbreviation ("MSI-H") or the fully spelled-out phrase
  // ("microsatellite instability high") -- unlike its sibling TMB-High
  // pattern one line below it in extract.ts, which already handled a
  // hyphen-or-space "High" spelled out in full. "MSI-High" is at least as
  // common in patient-written free text as "MSI-H", so this was a real gap,
  // not the deliberate narrowing that e.g. excludes bare "UK"/"US".
  it('extracts MSI-High spelled out in full, not just the MSI-H abbreviation', () => {
    expect(extractBiomarkers('Colon cancer, Stage III, MSI-High, untreated, UK')).toContain(
      'MSI-H',
    );
    expect(extractBiomarkers('Colon cancer, Stage III, MSI High, untreated, UK')).toContain(
      'MSI-H',
    );
  });

  // Real gap found the same day, same testing round: HPV status had zero
  // coverage anywhere in the biomarker extractor, despite being one of the
  // most clinically load-bearing biomarkers for head-and-neck trial
  // eligibility. p16 IHC is the accepted surrogate marker for HPV status in
  // oropharyngeal pathology and is reported at least as often as direct
  // testing, so both are recognized.
  it('extracts HPV and p16 status, both polarities', () => {
    expect(extractBiomarkers('Head and neck cancer, Stage IV, HPV-positive, US')).toContain(
      'HPV-positive',
    );
    expect(extractBiomarkers('Oropharyngeal carcinoma, p16-positive')).toContain('HPV-positive');
    expect(extractBiomarkers('Head and neck cancer, HPV-negative')).toContain('HPV-negative');
  });

  // Real gap found testing a prostate cancer profile: "AR-V7 positive"
  // produced zero biomarkers, silently dropping a clinically load-bearing
  // marker -- AR-V7 positivity is a known primary-resistance marker for
  // abiraterone/enzalutamide in metastatic castration-resistant prostate
  // cancer, not a minor detail.
  it('extracts AR-V7 status, both polarities', () => {
    expect(
      extractBiomarkers('Prostate cancer, Stage IV, AR-V7 positive, 2 prior lines, US'),
    ).toContain('AR-V7-positive');
    expect(extractBiomarkers('Metastatic prostate cancer, AR-V7 negative')).toContain(
      'AR-V7-negative',
    );
  });

  it('excludes wild-type KRAS and NRAS', () => {
    const markers = extractBiomarkers(report('au_tasman_colorectal')).join(' | ');
    expect(markers).not.toMatch(/\bKRAS\b/);
    expect(markers).not.toMatch(/\bNRAS\b/);
  });

  it('extracts a germline BRCA1 pathogenic variant', () => {
    const markers = extractBiomarkers(report('ie_brendans_breast'));
    expect(markers.some((marker) => marker.startsWith('BRCA1'))).toBe(true);
    expect(markers).toContain('HRD-positive');
  });

  // A real user's free text, one sentence, comma-separated: "triple-negative"
  // matched the same NEGATIVE_RESULT check as an actual negative marker, and
  // a whole-line check discarded BRCA1-positive along with it -- the marker
  // the intake page's own copy calls out as the one that matters most for
  // this exact profile.
  it('does not let a receptor-status phrase on the same line suppress an unrelated positive marker', () => {
    const markers = extractBiomarkers(
      'Breast cancer, Stage III, triple-negative, BRCA1-positive, Ireland',
    );
    expect(markers).toContain('BRCA1');
  });

  it('still excludes a gene explicitly marked negative in its own clause', () => {
    const markers = extractBiomarkers('BRCA1-negative, BRCA2-positive');
    expect(markers).not.toContain('BRCA1');
    expect(markers).toContain('BRCA2');
  });

  // Real case, reported testing Profile #4 (melanoma/BRAF V600E/Australia):
  // "Melanoma, Stage IV, BRAF V600E, Australia" extracted no biomarkers at
  // all, because the clause "BRAF V600E" has no "positive"/"mutation"/
  // "detected" word for POSITIVE_RESULT to match. A named point mutation is
  // itself a positive finding -- nobody states "BRAF V600E" for a gene that
  // tested negative -- so a specific variant now counts as evidence on its
  // own, without needing an accompanying keyword.
  it('treats a named point mutation as a positive finding on its own', () => {
    const markers = extractBiomarkers('Melanoma, Stage IV, BRAF V600E, Australia');
    expect(markers).toContain('BRAF V600E');
  });

  it('still requires a positive-result word for a bare gene name with no variant', () => {
    const markers = extractBiomarkers('Family history of BRCA1 in a maternal aunt');
    expect(markers).not.toContain('BRCA1');
  });

  // Real case, reported testing Profile #8 (ovarian/BRCA2/Canada): "Ovarian
  // cancer, Stage IV, BRCA2, 1 prior line (carboplatin/paclitaxel), Canada"
  // extracted no biomarkers at all. Unlike BRAF V600E, BRCA1/BRCA2 are
  // commonly self-reported with no variant notation at all -- just the bare
  // gene name -- and a gene named with nothing else at all in its own
  // clause is, in this specific unstructured style, as much a positive
  // finding as a named variant: nobody types just "BRCA2" for a gene that
  // tested negative.
  it('treats a bare gene name as positive when it is the entire clause, in unstructured text', () => {
    const markers = extractBiomarkers(
      'Ovarian cancer, Stage IV, BRCA2, 1 prior line (carboplatin/paclitaxel), Canada',
    );
    expect(markers).toContain('BRCA2');
  });

  it('does not extend that leniency to a structured multi-gene panel report', () => {
    // Guards the fix above: a genuine NGS panel commonly lists every gene it
    // tested, regardless of result ("Genes tested: TP53, BRCA1, BRCA2"). A
    // bare mention there says nothing about polarity and must still need an
    // explicit positive-result word, exactly as before this fix.
    const text = `CLINICAL HISTORY:
60-year-old with ovarian cancer.

MOLECULAR DIAGNOSTICS:
Genes tested: TP53, BRCA1, BRCA2
KRAS Mutation: POSITIVE (G12D)

FINAL DIAGNOSIS:
Ovarian carcinoma.`;
    const markers = extractBiomarkers(text);
    expect(markers).toEqual(['KRAS G12D']);
  });

  it('handles several positive markers listed together in one sentence', () => {
    const markers = extractBiomarkers('ER-negative, PR-negative, HER2-negative, BRCA1-positive, PIK3CA-positive');
    expect(markers).toContain('BRCA1');
    expect(markers).toContain('PIK3CA');
    expect(markers.join(' ')).not.toMatch(/\bHER2\b(?!-negative)/);
    expect(markers).toEqual(expect.arrayContaining(['ER-negative', 'PR-negative', 'HER2-negative', 'triple-negative']));
  });

  it('does not mistake lab values or measurements for variants', () => {
    const markers = extractBiomarkers(report('us_northwold_pancreatic')).join(' | ');
    expect(markers).not.toMatch(/68|1\.1|38\.4/);
  });
});

describe('extractCountry', () => {
  it('finds a country named in free text, exactly the case a user reported', () => {
    expect(extractCountry('Breast cancer, Stage III, triple-negative, BRCA1-positive, Ireland')).toBe(
      'Ireland',
    );
  });

  it('does not read an abbreviation that doubles as an ordinary word or a name', () => {
    // "us" is an ordinary word, and "UK" also starts the names of studies
    // and schemes ("UK Biobank", "UK NEQAS" on lab reports) that say
    // nothing about where the patient lives.
    expect(extractCountry('Please contact us for details.')).toBeNull();
    expect(extractCountry('UK Biobank sample reference.')).toBeNull();
    expect(extractCountry('Laboratory participates in UK NEQAS.')).toBeNull();
  });

  it('does not read the University of Kentucky as the UK', () => {
    expect(extractCountry('Surgery at UK HealthCare in Lexington.')).toBeNull();
    expect(extractCountry('She was treated at UK last spring.')).toBeNull();
  });

  // Connor's Profile #2 input, 2026-10-03: "UK" was ignored and the form
  // stayed on its default, United States.
  it('reads "UK" written as the place, in capitals', () => {
    expect(extractCountry('Colon cancer, Stage III, MSI-High, untreated, UK')).toBe('United Kingdom');
    expect(extractCountry('Patient lives in the UK.')).toBe('United Kingdom');
    expect(extractCountry('Treated in the U.K. since 2024.')).toBe('United Kingdom');
  });

  it('does not read a lowercase "uk" as the country', () => {
    expect(extractCountry('see the uk link')).toBeNull();
  });

  it('reads the UK by its constituent country or "Great Britain"', () => {
    expect(extractCountry('Patient is from Manchester, England.')).toBe('United Kingdom');
    expect(extractCountry('Lives in Glasgow, Scotland.')).toBe('United Kingdom');
    expect(extractCountry('Resident of Great Britain.')).toBe('United Kingdom');
  });

  it('does not read New England as England', () => {
    expect(extractCountry('Seen at a clinic in New England.')).toBeNull();
  });

  it('recognizes the full name written out', () => {
    expect(extractCountry('Diagnosed and treated in the United Kingdom.')).toBe('United Kingdom');
    expect(extractCountry('Patient resides in the United States.')).toBe('United States');
  });

  // Northern Ireland is part of the United Kingdom, not the Republic of
  // Ireland -- a bare "Ireland" match would get exactly the wrong country.
  it('reads "Northern Ireland" as the United Kingdom, not Ireland', () => {
    expect(extractCountry('Patient is from Belfast, Northern Ireland.')).toBe('United Kingdom');
  });

  it('still recognizes Ireland on its own', () => {
    expect(extractCountry('Patient is from Dublin, Ireland.')).toBe('Ireland');
  });

  it('returns null rather than guess when no supported country is named', () => {
    expect(extractCountry('A patient with Stage III breast cancer.')).toBeNull();
  });
});
