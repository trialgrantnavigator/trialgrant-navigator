import { describe, expect, it } from 'vitest';
import { CANONICAL_ORGAN_LABEL, organsIn, type OrganKey } from '@/lib/gates/organProfiles';
import { extractCancerType } from './extract';

// Everyday phrasings that came out blank (found 2026-10-08 writing beta
// sample profiles). Blank is the safe failure, but these are common.
describe('cancer type: common phrasings', () => {
  it.each([
    ['Diagnosis: Colon adenocarcinoma, Stage IV.', 'Colorectal Adenocarcinoma'],
    ['Diagnosis: Prostate adenocarcinoma, metastatic.', 'Prostate Adenocarcinoma'],
    ['Diagnosis: High-grade serous ovarian carcinoma, Stage IIIC.', 'High-Grade Serous Ovarian Carcinoma'],
    ['Diagnosis: Diffuse large B-cell lymphoma, relapsed.', 'Diffuse Large B-Cell Lymphoma'],
    ['Diagnosis: Follicular lymphoma.', 'Follicular Lymphoma'],
    ['Diagnosis: Hodgkin lymphoma.', 'Lymphoma'],
    ['Diagnosis: Osteosarcoma of the femur.', 'Sarcoma'],
  ])('%s', (text, expected) => {
    expect(extractCancerType(text)).toBe(expected);
  });

  it('still reads a plain "ovarian carcinoma" as ovarian', () => {
    expect(extractCancerType('Diagnosis: Ovarian carcinoma, Stage III.')).toBe('Ovarian Carcinoma');
  });

  it('labels new types so the organ lock and retrieval recognize them', () => {
    for (const label of ['Diffuse Large B-Cell Lymphoma', 'Follicular Lymphoma', 'Lymphoma']) expect(organsIn(label).has('lymphoma')).toBe(true);
    expect(organsIn('Sarcoma').has('sarcoma')).toBe(true);
  });
});

// Found 2026-10-17: 10 of the 28 cancer types the search form offers came
// out blank from text ("my mom has thyroid cancer"), because the phrase list
// was kept by hand apart from the form's list. Every type the form offers
// must now be readable, as written and as people say it, and must land on
// its own organ so the organ lock and the registry query use it.
describe('cancer type: every type the search form offers', () => {
  const cases = (Object.entries(CANONICAL_ORGAN_LABEL) as Array<[OrganKey, string]>).map(
    ([organ, label]) => [organ, label.replace(/\s*\(.*\)/, '')] as const,
  );

  it.each(cases)('%s: "%s" after a Diagnosis label', (organ, plain) => {
    const found = extractCancerType(`Diagnosis: ${plain}.`);
    expect(found).not.toBeNull();
    expect([...organsIn(found ?? '')]).toEqual([organ]);
  });

  it.each(cases)('%s: "%s" in a sentence', (organ, plain) => {
    const found = extractCancerType(`My mom has ${plain.toLowerCase()}.`);
    expect(found).not.toBeNull();
    expect([...organsIn(found ?? '')]).toEqual([organ]);
  });
});

describe('cancer type: the ten added 2026-10-17, in other words', () => {
  it.each([
    ['Papillary thyroid carcinoma, BRAF V600E.', 'Thyroid Cancer'],
    ['Medullary thyroid cancer, RET mutation.', 'Thyroid Cancer'],
    ['Squamous cell carcinoma of the cervix, Stage IIB.', 'Cervical Cancer'],
    ['Endometrial adenocarcinoma, endometrioid type.', 'Uterine (Endometrial) Cancer'],
    ['Uterine serous carcinoma.', 'Uterine (Endometrial) Cancer'],
    ['Esophageal squamous cell carcinoma.', 'Esophageal Cancer'],
    ['Adenocarcinoma of the oesophagus.', 'Esophageal Cancer'],
    ['Gallbladder cancer, Stage IV.', 'Bile Duct (Biliary) Cancer'],
    ['Unresectable gall bladder cancer.', 'Bile Duct (Biliary) Cancer'],
    ['Muscle-invasive bladder cancer.', 'Bladder Cancer'],
    ['Pleural mesothelioma, epithelioid type.', 'Mesothelioma'],
    ['Pancreatic neuroendocrine tumor, grade 2.', 'Neuroendocrine Tumor'],
    ['Small bowel carcinoid.', 'Neuroendocrine Tumor'],
    ['Nonseminoma, stage III.', 'Testicular Cancer'],
    ['Merkel cell carcinoma of the cheek.', 'Skin Cancer'],
    ['Non-melanoma skin cancer.', 'Skin Cancer'],
    ['High-risk MDS, TP53 mutated.', 'Myelodysplastic Syndrome (MDS)'],
    ['Smoldering myeloma.', 'Multiple Myeloma'],
  ])('%s', (text, expected) => {
    expect(extractCancerType(text)).toBe(expected);
  });

  // Blank beats wrong: each of these names an organ word next to a cancer
  // that is not that organ's cancer.
  it.each([
    ['Head and neck cancer, metastatic to cervical lymph nodes.', 'Head and Neck Cancer'],
    ['Uterine leiomyosarcoma.', 'Sarcoma'],
    ['Melanoma skin cancer, BRAF V600E.', 'Melanoma'],
    ['Small cell lung cancer, a neuroendocrine carcinoma.', 'Small Cell Lung Cancer'],
    ['AML arising from MDS.', null],
    ['History of endometrial carcinoma in 2015. Now colon cancer, Stage IV.', null],
  ])('%s', (text, expected) => {
    expect(extractCancerType(text)).toBe(expected);
  });

  it('leaves a gastroesophageal junction cancer blank rather than guess the organ', () => {
    expect(extractCancerType('Gastroesophageal junction adenocarcinoma, HER2 positive.')).toBeNull();
    expect(extractCancerType('Gastroesophageal cancer, Stage IV.')).toBeNull();
  });

  it('does not read a thyroid nodule or the uterine cervix alone as cancer', () => {
    expect(extractCancerType('History: benign thyroid nodule. Diagnosis: breast cancer.')).toBe('Breast Cancer');
    expect(extractCancerType('Normal uterine cervix on exam.')).toBeNull();
  });
});
