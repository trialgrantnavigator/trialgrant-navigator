import { describe, expect, it } from 'vitest';
import { displayTrialTitle } from './trialTitle';

// Real titles from the KRAS G12D pancreatic sample search (2026-10-02).
describe('displayTrialTitle', () => {
  it('removes the opening "A Study to Evaluate" boilerplate and measure words', () => {
    expect(
      displayTrialTitle(
        'A Study to Evaluate the Effectiveness and Safety of Setidegrasib, Given With Either mFOLFIRINOX or NALIRIFOX Chemotherapies, in People With Pancreatic Cancer',
      ),
    ).toBe('Setidegrasib, Given With Either mFOLFIRINOX or NALIRIFOX Chemotherapies, in People With Pancreatic Cancer');

    expect(
      displayTrialTitle(
        'A Study to Evaluate Chemotherapy With or Without INCB161734 in Previously Untreated, KRAS G12D-Mutated Metastatic Pancreatic Ductal Adenocarcinoma',
      ),
    ).toBe(
      'Chemotherapy With or Without INCB161734 in Previously Untreated, KRAS G12D-Mutated Metastatic Pancreatic Ductal Adenocarcinoma',
    );

    expect(
      displayTrialTitle(
        'A Study to Evaluate Safety, Pharmacokinetics, and Activity of GDC-7035 as a Single Agent and in Combination in Patients With Advanced Solid Tumors',
      ),
    ).toBe('GDC-7035 as a Single Agent and in Combination in Patients With Advanced Solid Tumors');
  });

  it('removes a phase lead-in, since the card already shows the phase', () => {
    expect(displayTrialTitle('A Phase 2 Study of VS-7375 in Patients With KRAS G12D-Mutated Pancreatic Cancer')).toBe(
      'VS-7375 in Patients With KRAS G12D-Mutated Pancreatic Cancer',
    );
    expect(
      displayTrialTitle('Phase 1 Study to Investigate TCRTs KRAS Mutation in Unresectable, Advanced, and/or Metastatic Solid Tumors'),
    ).toBe('TCRTs KRAS Mutation in Unresectable, Advanced, and/or Metastatic Solid Tumors');
  });

  it('removes "Study of" and tidies the registry spacing inside parentheses', () => {
    expect(
      displayTrialTitle(
        "Study of Zoldonrasib + Chemo of Investigator's Choice vs Placebo + Chemo of Investigator's Choice as First-line Treatment in Metastatic KRAS G12D-mutated Pancreatic Adenocarcinoma ( RASolute 305 )",
      ),
    ).toBe(
      "Zoldonrasib + Chemo of Investigator's Choice vs Placebo + Chemo of Investigator's Choice as First-line Treatment in Metastatic KRAS G12D-mutated Pancreatic Adenocarcinoma (RASolute 305)",
    );
  });

  it('leaves a title alone when anything other than allowlisted words leads it', () => {
    const titles = [
      'MOONRAY-01, A Study of LY3962673 in Participants With KRAS G12D-Mutant Solid Tumors',
      'iExosomes in Treating Participants With Metastatic Pancreas Cancer With KrasG12D Mutation',
      'Studying Chemotherapy With or Without Panitumumab for Unresectable, Locally Advanced, or Metastatic Pancreatic Cancer Without KRAS Mutations',
      'Osimertinib With or Without Bevacizumab as Initial Treatment for Patients With EGFR-Mutant Lung Cancer',
      'Pembrolizumab Study of Something',
    ];
    for (const title of titles) expect(displayTrialTitle(title)).toBe(title);
  });

  it('keeps the original when trimming would leave too little to read', () => {
    expect(displayTrialTitle('A Study of Drug X')).toBe('A Study of Drug X');
  });
});
