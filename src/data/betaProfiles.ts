/**
 * Sample profiles for beta testers (/beta), on top of the four full sample
 * reports in sampleReports.ts. Connor, 2026-10-08: "at least 20", spread
 * across the cancers, stages and situations real users will bring, so
 * testers mostly use these instead of real reports.
 *
 * Every profile is invented. Written as a short case summary, not a full
 * pathology report, the way a family member might describe things; each
 * one is tested (betaProfiles.test.ts) to extract the cancer type, stage,
 * age, sex, biomarkers and country listed in `expect`, so a tester never
 * starts from a half-filled form. `location` fills the city field, which
 * no summary states in a form the extractor reads.
 */

export interface BetaProfile {
  id: string;
  /** Shown in the picker, grouped by `group`. */
  label: string;
  group: string;
  country: string;
  location: string;
  text: string;
  /** What extraction must find in `text` (betaProfiles.test.ts). */
  expect: {
    age: number;
    sex: 'female' | 'male';
    cancerType: string;
    stage: string | null;
    biomarkers: string[];
  };
}

const summary = (lines: string[]) => ['CASE SUMMARY (fictional patient, for testing)', ...lines].join('\n');

export const BETA_PROFILES: BetaProfile[] = [
  {
    id: 'lung-egfr', group: 'Lung', label: 'Lung, EGFR, after osimertinib (58, Houston)',
    country: 'United States', location: 'Houston, TX',
    text: summary([
      'Patient: 58-year-old female.',
      'Diagnosis: Non-small cell lung cancer (adenocarcinoma), Stage IV, spread to bone.',
      'Biomarkers: EGFR exon 19 deletion. PD-L1 10%.',
      'Prior treatment: osimertinib for 18 months, then the cancer grew again.',
      'Country: United States.',
    ]),
    expect: { age: 58, sex: 'female', cancerType: 'Non-Small Cell Lung Cancer', stage: 'Stage IV', biomarkers: ['EGFR exon 19 deletion'] },
  },
  {
    id: 'lung-kras', group: 'Lung', label: 'Lung, KRAS G12C, after chemo-immunotherapy (71, Denver)',
    country: 'United States', location: 'Denver, CO',
    text: summary([
      'Patient: 71-year-old male, former smoker.',
      'Diagnosis: Non-small cell lung cancer (adenocarcinoma), Stage IV.',
      'Biomarkers: KRAS G12C mutation. PD-L1 60%.',
      'Prior treatment: carboplatin, pemetrexed and pembrolizumab; cancer progressed.',
      'Country: United States.',
    ]),
    expect: { age: 71, sex: 'male', cancerType: 'Non-Small Cell Lung Cancer', stage: 'Stage IV', biomarkers: ['KRAS G12C', 'PD-L1 high'] },
  },
  {
    id: 'lung-alk', group: 'Lung', label: 'Lung, ALK, newly diagnosed (44, Seattle)',
    country: 'United States', location: 'Seattle, WA',
    text: summary([
      'Patient: 44-year-old female, never smoked.',
      'Diagnosis: Non-small cell lung cancer (adenocarcinoma), Stage IIIB.',
      'Biomarkers: ALK fusion (ALK rearrangement).',
      'Prior treatment: none yet, newly diagnosed.',
      'Country: United States.',
    ]),
    expect: { age: 44, sex: 'female', cancerType: 'Non-Small Cell Lung Cancer', stage: 'Stage IIIB', biomarkers: ['ALK fusion'] },
  },
  {
    id: 'breast-hrpos', group: 'Breast', label: 'Breast, HR+/HER2-, after a CDK4/6 inhibitor (52, Atlanta)',
    country: 'United States', location: 'Atlanta, GA',
    text: summary([
      'Patient: 52-year-old female.',
      'Diagnosis: Invasive ductal carcinoma of the breast, Stage IV, spread to liver.',
      'Biomarkers: ER positive, PR positive, HER2 negative. PIK3CA mutation.',
      'Prior treatment: letrozole with palbociclib for 2 years; cancer progressed.',
      'Country: United States.',
    ]),
    expect: { age: 52, sex: 'female', cancerType: 'Invasive Ductal Carcinoma (Breast)', stage: 'Stage IV', biomarkers: ['PIK3CA', 'ER-positive', 'PR-positive', 'HER2-negative'] },
  },
  {
    id: 'breast-tnbc', group: 'Breast', label: 'Breast, triple negative, newly diagnosed (38, Philadelphia)',
    country: 'United States', location: 'Philadelphia, PA',
    text: summary([
      'Patient: 38-year-old female.',
      'Diagnosis: Invasive ductal carcinoma of the breast, triple negative, Stage II.',
      'Biomarkers: ER negative, PR negative, HER2 negative. BRCA1 mutation.',
      'Prior treatment: none yet.',
      'Country: United States.',
    ]),
    expect: { age: 38, sex: 'female', cancerType: 'Invasive Ductal Carcinoma (Breast)', stage: 'Stage II', biomarkers: ['BRCA1', 'ER-negative', 'PR-negative', 'HER2-negative', 'triple-negative'] },
  },
  {
    id: 'breast-her2', group: 'Breast', label: 'Breast, HER2+, metastatic (61, Phoenix)',
    country: 'United States', location: 'Phoenix, AZ',
    text: summary([
      'Patient: 61-year-old female.',
      'Diagnosis: Invasive ductal carcinoma of the breast, Stage IV, spread to lungs.',
      'Biomarkers: HER2 positive (IHC 3+). ER negative.',
      'Prior treatment: trastuzumab, pertuzumab and docetaxel; then trastuzumab deruxtecan.',
      'Country: United States.',
    ]),
    expect: { age: 61, sex: 'female', cancerType: 'Invasive Ductal Carcinoma (Breast)', stage: 'Stage IV', biomarkers: ['HER2', 'ER-negative'] },
  },
  {
    id: 'breast-er-low', group: 'Breast', label: 'Breast, ER-low (5%), after chemotherapy (54, Charlotte)',
    country: 'United States', location: 'Charlotte, NC',
    text: summary([
      'Patient: 54-year-old female.',
      'Diagnosis: Invasive ductal carcinoma of the breast, Stage IV, spread to the liver.',
      'Biomarkers: ER low positive (5%), PR negative, HER2 IHC 1+.',
      'Prior treatment: paclitaxel; cancer progressed.',
      'Country: United States.',
    ]),
    expect: { age: 54, sex: 'female', cancerType: 'Invasive Ductal Carcinoma (Breast)', stage: 'Stage IV', biomarkers: ['ER-low', 'PR-negative', 'HER2-negative', 'HER2-low'] },
  },
  {
    id: 'breast-tnbc-ihc', group: 'Breast', label: 'Breast, triple negative, came back after chemotherapy (45, Detroit)',
    country: 'United States', location: 'Detroit, MI',
    text: summary([
      'Patient: 45-year-old female.',
      'Diagnosis: Invasive ductal carcinoma of the breast, Stage IV, spread to the lungs.',
      'Biomarkers: ER negative, PR negative, HER2 IHC 1+.',
      'Prior treatment: pembrolizumab with chemotherapy; cancer came back.',
      'Country: United States.',
    ]),
    expect: { age: 45, sex: 'female', cancerType: 'Invasive Ductal Carcinoma (Breast)', stage: 'Stage IV', biomarkers: ['ER-negative', 'PR-negative', 'HER2-negative', 'HER2-low', 'triple-negative'] },
  },
  {
    id: 'breast-recurrence', group: 'Breast', label: 'Breast, HR+, came back years later (63, St. Louis)',
    country: 'United States', location: 'St. Louis, MO',
    text: summary([
      'Patient: 63-year-old female.',
      'Diagnosis: Invasive ductal carcinoma of the breast, originally Stage IIA in 2017. Now Stage IV, spread to the bones.',
      'Biomarkers: ER positive, PR positive, HER2 negative.',
      'Prior treatment: surgery, then tamoxifen for 5 years.',
      'Country: United States.',
    ]),
    expect: { age: 63, sex: 'female', cancerType: 'Invasive Ductal Carcinoma (Breast)', stage: 'Stage IV', biomarkers: ['ER-positive', 'PR-positive', 'HER2-negative'] },
  },
  {
    id: 'crc-msi', group: 'Colorectal', label: 'Colon, MSI-high (49, Chicago)',
    country: 'United States', location: 'Chicago, IL',
    text: summary([
      'Patient: 49-year-old male.',
      'Diagnosis: Colon adenocarcinoma, Stage IV, spread to liver.',
      'Biomarkers: MSI-H (mismatch repair deficient). BRAF wild-type.',
      'Prior treatment: none yet.',
      'Country: United States.',
    ]),
    expect: { age: 49, sex: 'male', cancerType: 'Colorectal Adenocarcinoma', stage: 'Stage IV', biomarkers: ['MSI-H', 'dMMR'] },
  },
  {
    id: 'crc-kras', group: 'Colorectal', label: 'Rectal, KRAS G12D, after FOLFOX (66, Boston)',
    country: 'United States', location: 'Boston, MA',
    text: summary([
      'Patient: 66-year-old female.',
      'Diagnosis: Rectal adenocarcinoma (colorectal cancer), Stage IV, spread to lungs.',
      'Biomarkers: KRAS G12D mutation. Microsatellite stable (MSS).',
      'Prior treatment: FOLFOX with bevacizumab; cancer progressed.',
      'Country: United States.',
    ]),
    expect: { age: 66, sex: 'female', cancerType: 'Colorectal Adenocarcinoma', stage: 'Stage IV', biomarkers: ['KRAS G12D', 'MSS'] },
  },
  {
    id: 'pancreas', group: 'Pancreatic', label: 'Pancreatic, KRAS G12D, after FOLFIRINOX (67, Columbus)',
    country: 'United States', location: 'Columbus, OH',
    text: summary([
      'Patient: 67-year-old female (her daughter is searching for her).',
      'Diagnosis: Pancreatic ductal adenocarcinoma, Stage IV, spread to liver.',
      'Biomarkers: KRAS G12D mutation.',
      'Prior treatment: FOLFIRINOX for 6 months; cancer progressed.',
      'Country: United States.',
    ]),
    expect: { age: 67, sex: 'female', cancerType: 'Pancreatic Ductal Adenocarcinoma', stage: 'Stage IV', biomarkers: ['KRAS G12D'] },
  },
  {
    id: 'prostate', group: 'Prostate', label: 'Prostate, BRCA2, castration-resistant (72, Nashville)',
    country: 'United States', location: 'Nashville, TN',
    text: summary([
      'Patient: 72-year-old male.',
      'Diagnosis: Prostate adenocarcinoma, metastatic castration-resistant, Stage IV, spread to bone.',
      'Biomarkers: BRCA2 mutation.',
      'Prior treatment: leuprolide and enzalutamide; PSA rising.',
      'Country: United States.',
    ]),
    expect: { age: 72, sex: 'male', cancerType: 'Prostate Adenocarcinoma', stage: 'Stage IV', biomarkers: ['BRCA2'] },
  },
  {
    id: 'ovarian', group: 'Ovarian', label: 'Ovarian, BRCA1, came back after platinum (59, Minneapolis)',
    country: 'United States', location: 'Minneapolis, MN',
    text: summary([
      'Patient: 59-year-old female.',
      'Diagnosis: High-grade serous ovarian carcinoma, Stage IIIC, recurrent.',
      'Biomarkers: BRCA1 mutation.',
      'Prior treatment: carboplatin and paclitaxel, then olaparib; cancer came back.',
      'Country: United States.',
    ]),
    expect: { age: 59, sex: 'female', cancerType: 'High-Grade Serous Ovarian Carcinoma', stage: 'Stage IIIC', biomarkers: ['BRCA1'] },
  },
  {
    id: 'melanoma', group: 'Skin', label: 'Melanoma, BRAF V600E, after immunotherapy (45, Salt Lake City)',
    country: 'United States', location: 'Salt Lake City, UT',
    text: summary([
      'Patient: 45-year-old male.',
      'Diagnosis: Cutaneous melanoma, Stage IV, spread to lungs and brain.',
      'Biomarkers: BRAF V600E mutation.',
      'Prior treatment: nivolumab and ipilimumab; cancer progressed.',
      'Country: United States.',
    ]),
    expect: { age: 45, sex: 'male', cancerType: 'Cutaneous Melanoma', stage: 'Stage IV', biomarkers: ['BRAF V600E'] },
  },
  {
    id: 'aml', group: 'Blood', label: 'Leukemia (AML), FLT3, newly diagnosed (63, Cleveland)',
    country: 'United States', location: 'Cleveland, OH',
    text: summary([
      'Patient: 63-year-old male.',
      'Diagnosis: Acute myeloid leukemia (AML), newly diagnosed.',
      'Biomarkers: FLT3-ITD mutation. NPM1 mutation.',
      'Prior treatment: none yet.',
      'Country: United States.',
    ]),
    expect: { age: 63, sex: 'male', cancerType: 'Acute Myeloid Leukemia', stage: null, biomarkers: ['FLT3', 'NPM1'] },
  },
  {
    id: 'myeloma', group: 'Blood', label: 'Multiple myeloma, relapsed after 3 treatments (68, Miami)',
    country: 'United States', location: 'Miami, FL',
    text: summary([
      'Patient: 68-year-old female.',
      'Diagnosis: Multiple myeloma, relapsed and refractory.',
      'Biomarkers: none known.',
      'Prior treatment: 3 prior lines of therapy, including lenalidomide, bortezomib and daratumumab.',
      'Country: United States.',
    ]),
    expect: { age: 68, sex: 'female', cancerType: 'Multiple Myeloma', stage: null, biomarkers: [] },
  },
  {
    id: 'lymphoma', group: 'Blood', label: 'Lymphoma (DLBCL), came back after R-CHOP (57, Los Angeles)',
    country: 'United States', location: 'Los Angeles, CA',
    text: summary([
      'Patient: 57-year-old male.',
      'Diagnosis: Diffuse large B-cell lymphoma, relapsed.',
      'Biomarkers: CD20 positive.',
      'Prior treatment: R-CHOP; lymphoma came back within a year.',
      'Country: United States.',
    ]),
    expect: { age: 57, sex: 'male', cancerType: 'Diffuse Large B-Cell Lymphoma', stage: null, biomarkers: [] },
  },
  {
    id: 'gbm', group: 'Brain', label: 'Glioblastoma, after surgery and radiation (54, Baltimore)',
    country: 'United States', location: 'Baltimore, MD',
    text: summary([
      'Patient: 54-year-old male.',
      'Diagnosis: Glioblastoma, IDH-wildtype.',
      'Biomarkers: MGMT promoter unmethylated.',
      'Prior treatment: surgery, then radiation with temozolomide; tumor growing again.',
      'Country: United States.',
    ]),
    expect: { age: 54, sex: 'male', cancerType: 'Glioblastoma', stage: null, biomarkers: [] },
  },
  {
    id: 'bladder', group: 'Bladder and kidney', label: 'Bladder, FGFR3, metastatic (70, Pittsburgh)',
    country: 'United States', location: 'Pittsburgh, PA',
    text: summary([
      'Patient: 70-year-old male.',
      'Diagnosis: Urothelial carcinoma of the bladder, Stage IV.',
      'Biomarkers: FGFR3 mutation.',
      'Prior treatment: enfortumab vedotin and pembrolizumab; cancer progressed.',
      'Country: United States.',
    ]),
    expect: { age: 70, sex: 'male', cancerType: 'Urothelial Carcinoma', stage: 'Stage IV', biomarkers: ['FGFR3'] },
  },
  {
    id: 'kidney', group: 'Bladder and kidney', label: 'Kidney, clear cell, metastatic (62, Portland)',
    country: 'United States', location: 'Portland, OR',
    text: summary([
      'Patient: 62-year-old male.',
      'Diagnosis: Clear cell renal cell carcinoma (kidney cancer), Stage IV, spread to lungs.',
      'Biomarkers: VHL mutation.',
      'Prior treatment: nivolumab and ipilimumab; cancer progressed.',
      'Country: United States.',
    ]),
    expect: { age: 62, sex: 'male', cancerType: 'Renal Cell Carcinoma', stage: 'Stage IV', biomarkers: ['VHL'] },
  },
  {
    id: 'liver', group: 'Liver and stomach', label: 'Liver (HCC), can’t be removed by surgery (65, San Antonio)',
    country: 'United States', location: 'San Antonio, TX',
    text: summary([
      'Patient: 65-year-old male.',
      'Diagnosis: Hepatocellular carcinoma (liver cancer), Stage III, unresectable.',
      'Biomarkers: none known.',
      'Prior treatment: none yet.',
      'Country: United States.',
    ]),
    expect: { age: 65, sex: 'male', cancerType: 'Hepatocellular Carcinoma', stage: 'Stage III', biomarkers: [] },
  },
  {
    id: 'gastric', group: 'Liver and stomach', label: 'Stomach, HER2+, metastatic (60, San Diego)',
    country: 'United States', location: 'San Diego, CA',
    text: summary([
      'Patient: 60-year-old male.',
      'Diagnosis: Gastric adenocarcinoma (stomach cancer), Stage IV.',
      'Biomarkers: HER2 positive.',
      'Prior treatment: none yet.',
      'Country: United States.',
    ]),
    expect: { age: 60, sex: 'male', cancerType: 'Gastric Adenocarcinoma', stage: 'Stage IV', biomarkers: ['HER2'] },
  },
  {
    id: 'head-neck', group: 'Head and neck', label: 'Throat (oropharynx), HPV+ (56, Raleigh)',
    country: 'United States', location: 'Raleigh, NC',
    text: summary([
      'Patient: 56-year-old male.',
      'Diagnosis: Squamous cell carcinoma of the oropharynx (head and neck cancer), Stage III.',
      'Biomarkers: HPV positive (p16 positive).',
      'Prior treatment: none yet.',
      'Country: United States.',
    ]),
    expect: { age: 56, sex: 'male', cancerType: 'Head and Neck Squamous Cell Carcinoma', stage: 'Stage III', biomarkers: ['HPV-positive'] },
  },
  {
    id: 'anal', group: 'Other cancers', label: 'Anal, HPV+, after chemoradiation (59, Kansas City)',
    country: 'United States', location: 'Kansas City, MO',
    text: summary([
      'Patient: 59-year-old female.',
      'Diagnosis: Squamous cell carcinoma of the anal canal, Stage IV, spread to the liver.',
      'Biomarkers: p16 positive.',
      'Prior treatment: chemoradiation, then carboplatin and paclitaxel.',
      'Country: United States.',
    ]),
    expect: { age: 59, sex: 'female', cancerType: 'Anal Squamous Cell Carcinoma', stage: 'Stage IV', biomarkers: ['HPV-positive'] },
  },
  {
    id: 'sarcoma', group: 'Other cancers', label: 'Sarcoma (leiomyosarcoma), after doxorubicin (55, Indianapolis)',
    country: 'United States', location: 'Indianapolis, IN',
    text: summary([
      'Patient: 55-year-old female.',
      'Diagnosis: Leiomyosarcoma, Stage IV, spread to the lungs.',
      'Prior treatment: doxorubicin; cancer grew.',
      'Country: United States.',
    ]),
    expect: { age: 55, sex: 'female', cancerType: 'Sarcoma', stage: 'Stage IV', biomarkers: [] },
  },
  {
    id: 'uk-lung', group: 'Outside the US', label: 'UK: lung, KRAS G12C (66, Manchester)',
    country: 'United Kingdom', location: 'Manchester',
    text: summary([
      'Patient: 66-year-old male.',
      'Diagnosis: Non-small cell lung cancer (adenocarcinoma), Stage IV.',
      'Biomarkers: KRAS G12C mutation.',
      'Prior treatment: pembrolizumab with chemotherapy; cancer progressed.',
      'Country: United Kingdom.',
    ]),
    expect: { age: 66, sex: 'male', cancerType: 'Non-Small Cell Lung Cancer', stage: 'Stage IV', biomarkers: ['KRAS G12C'] },
  },
  {
    id: 'canada-breast', group: 'Outside the US', label: 'Canada: breast, HR+/HER2- (48, Toronto)',
    country: 'Canada', location: 'Toronto, ON',
    text: summary([
      'Patient: 48-year-old female.',
      'Diagnosis: Invasive lobular carcinoma of the breast, Stage IV, spread to bone.',
      'Biomarkers: ER positive, HER2 negative.',
      'Prior treatment: letrozole with ribociclib; cancer progressed.',
      'Country: Canada.',
    ]),
    expect: { age: 48, sex: 'female', cancerType: 'Invasive Lobular Carcinoma (Breast)', stage: 'Stage IV', biomarkers: ['ER-positive', 'HER2-negative'] },
  },
  // Three with a condition trials commonly exclude for (2026-10-12): not
  // read into any field yet, so beta results show whether the AI avoids
  // trials these patients could not join, before building a checklist.
  {
    id: 'lung-brain-mets', group: 'Special cases', label: 'Lung, ALK, spread to the brain (52, Chicago)',
    country: 'United States', location: 'Chicago, IL',
    text: summary([
      'Patient: 52-year-old female.',
      'Diagnosis: Non-small cell lung cancer (adenocarcinoma), Stage IV.',
      'Biomarkers: ALK fusion.',
      'Spread to the brain: 3 brain metastases, not yet treated with radiation.',
      'Prior treatment: alectinib for 2 years; the cancer grew.',
      'Country: United States.',
    ]),
    expect: { age: 52, sex: 'female', cancerType: 'Non-Small Cell Lung Cancer', stage: 'Stage IV', biomarkers: ['ALK fusion'] },
  },
  {
    id: 'crc-hiv', group: 'Special cases', label: 'Colon, KRAS G12C, living with HIV (58, Atlanta)',
    country: 'United States', location: 'Atlanta, GA',
    text: summary([
      'Patient: 58-year-old male.',
      'Diagnosis: Colon adenocarcinoma, Stage IV, spread to the liver.',
      'Biomarkers: KRAS G12C mutation. MSS.',
      'Other health: HIV, well controlled on medication for 15 years.',
      'Prior treatment: FOLFOX, then FOLFIRI; the cancer grew.',
      'Country: United States.',
    ]),
    expect: { age: 58, sex: 'male', cancerType: 'Colorectal Adenocarcinoma', stage: 'Stage IV', biomarkers: ['KRAS G12C', 'MSS'] },
  },
  {
    id: 'breast-heart', group: 'Special cases', label: 'Breast, HER2+, with heart failure (67, Houston)',
    country: 'United States', location: 'Houston, TX',
    text: summary([
      'Patient: 67-year-old female.',
      'Diagnosis: Invasive ductal carcinoma of the breast, Stage IV, spread to the bones.',
      'Biomarkers: HER2 positive (IHC 3+). ER negative.',
      'Other health: heart failure, heart pumping at 40% (ejection fraction 40%).',
      'Prior treatment: trastuzumab and pertuzumab; the cancer grew.',
      'Country: United States.',
    ]),
    expect: { age: 67, sex: 'female', cancerType: 'Invasive Ductal Carcinoma (Breast)', stage: 'Stage IV', biomarkers: ['HER2', 'ER-negative'] },
  },
  {
    id: 'male-breast', group: 'Special cases', label: 'Breast cancer in a man, HR+ (66, Tampa)',
    country: 'United States', location: 'Tampa, FL',
    text: summary([
      'Patient: 66-year-old male.',
      'Diagnosis: Invasive ductal carcinoma of the breast, Stage IV, spread to the bones.',
      'Biomarkers: ER positive, PR positive, HER2 negative.',
      'Prior treatment: tamoxifen; cancer progressed.',
      'Country: United States.',
    ]),
    expect: { age: 66, sex: 'male', cancerType: 'Invasive Ductal Carcinoma (Breast)', stage: 'Stage IV', biomarkers: ['ER-positive', 'PR-positive', 'HER2-negative'] },
  },
  {
    id: 'minor', group: 'Special cases', label: 'Under 18: shows children’s resources, no search (16, Denver)',
    country: 'United States', location: 'Denver, CO',
    text: summary([
      'Patient: 16-year-old male.',
      'Diagnosis: Osteosarcoma of the femur.',
      'Prior treatment: chemotherapy and surgery.',
      'Country: United States.',
    ]),
    expect: { age: 16, sex: 'male', cancerType: 'Sarcoma', stage: null, biomarkers: [] },
  },
];
