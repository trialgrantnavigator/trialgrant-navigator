/**
 * People to talk to: free or toll-free lines staffed by cancer nurses and
 * specialists, shown under the trial results ("Talk it through with a
 * person"). Someone who gets three results, or none, otherwise has nowhere
 * to go next.
 *
 * Same standard as the travel programs (realGrants.ts): every field was read
 * from `source_url` on `last_verified`, and a field the page didn't state is
 * left out rather than filled from a search snippet (blank beats wrong).
 * Descriptions say only what the organization says it does: the Irish and
 * Australian lines don't claim trial-specific help on their own pages, so
 * their descriptions don't either. Re-check with the monthly program check.
 *
 * Checked and left out, 2026-10-07: LUNGevity (its page lists a general
 * HELPLine but doesn't confirm a trial navigator; GO2 covers lung cancer)
 * and the Colorectal Cancer Alliance (its trial-finder link now leads to a
 * long intake form, and the page doesn't say the help is free).
 */

export interface TrialHelpService {
  id: string;
  organization: string;
  name: string;
  description: { en: string; es: string };
  /** As the source page states them; absent when it doesn't. */
  hours?: { en: string; es: string };
  phone: string;
  email?: string;
  /** Where to learn more or ask for help: the page the record was read from. */
  source_url: string;
  last_verified: string;
  /** Same vocabulary as GrantDoc, so the same matching applies. */
  eligible_cancers: string[];
  eligible_countries: string[];
}

export const TRIAL_HELP: TrialHelpService[] = [
  {
    id: 'nci_cis',
    organization: 'National Cancer Institute',
    name: 'Cancer Information Service',
    description: {
      en: 'A free, confidential government line. Information specialists answer questions about treatment and clinical trials, by phone, live chat or email.',
      es: 'Una línea gubernamental gratuita y confidencial. Sus especialistas en información responden preguntas sobre el tratamiento y los ensayos clínicos, por teléfono, chat en vivo o correo electrónico.',
    },
    hours: { en: 'Mon–Fri, 9 a.m.–9 p.m. ET', es: 'Lun. a vie., 9 a. m. a 9 p. m. (hora del Este)' },
    phone: '1-800-422-6237',
    email: 'NCIinfo@nih.gov',
    source_url: 'https://www.cancer.gov/contact',
    last_verified: '2026-10-07',
    eligible_cancers: ['All Cancers'],
    eligible_countries: ['United States'],
  },
  {
    id: 'bcu_ctsc',
    organization: 'Blood Cancer United (formerly LLS)',
    name: 'Clinical Trial Nurse Navigators',
    description: {
      en: 'Free, one-on-one help from registered nurses who specialize in blood cancers. They help find trial options and can stay with you through the whole trial process. Ask for one on their website.',
      es: 'Ayuda gratuita y personal de enfermeras tituladas especializadas en cánceres de la sangre. Ayudan a encontrar opciones de ensayos y pueden acompañarle durante todo el ensayo. Solicítela en su sitio web.',
    },
    hours: { en: 'Phone: Mon–Fri, 9 a.m.–9 p.m. ET', es: 'Teléfono: lun. a vie., 9 a. m. a 9 p. m. (hora del Este)' },
    phone: '1-800-955-4572',
    source_url: 'https://bloodcancerunited.org/resources/patients/clinical-trial-support-center-ctsc',
    last_verified: '2026-10-07',
    eligible_cancers: ['Hematologic'],
    eligible_countries: ['United States'],
  },
  {
    id: 'mmrf_navigation',
    organization: 'Multiple Myeloma Research Foundation',
    name: 'Patient Navigation Center',
    description: {
      en: 'Registered oncology nurses who help people with myeloma find clinical trials and talk through testing and treatment options.',
      es: 'Enfermeras oncológicas tituladas que ayudan a las personas con mieloma a encontrar ensayos clínicos y a entender las pruebas y opciones de tratamiento.',
    },
    hours: { en: 'Mon–Fri, 9 a.m.–7 p.m. ET', es: 'Lun. a vie., 9 a. m. a 7 p. m. (hora del Este)' },
    phone: '1-888-841-6673',
    source_url: 'https://themmrf.org/patient-navigation-center/',
    last_verified: '2026-10-07',
    eligible_cancers: ['Multiple Myeloma'],
    eligible_countries: ['United States'],
  },
  {
    id: 'pancan_patient_services',
    organization: 'Pancreatic Cancer Action Network (PanCAN)',
    name: 'Patient Services',
    description: {
      en: 'Case managers do personalized clinical trial searches for people with pancreatic cancer, at no charge.',
      es: 'Sus gestores de casos hacen búsquedas personalizadas de ensayos clínicos para personas con cáncer de páncreas, sin costo.',
    },
    hours: { en: 'Mon–Fri, 7 a.m.–5 p.m. PT', es: 'Lun. a vie., 7 a. m. a 5 p. m. (hora del Pacífico)' },
    phone: '877-272-6226',
    email: 'info@pancan.org',
    source_url: 'https://pancan.org/facing-pancreatic-cancer/patient-services/contact-us/',
    last_verified: '2026-10-07',
    eligible_cancers: ['Pancreatic Cancer'],
    eligible_countries: ['United States'],
  },
  {
    id: 'go2_lungmatch',
    organization: 'GO2 for Lung Cancer',
    name: 'LungMATCH',
    description: {
      en: 'Trained navigators help people with lung cancer find clinical trials, learn how they work, and join one. Reached through GO2’s free HelpLine.',
      es: 'Navegadores capacitados ayudan a las personas con cáncer de pulmón a encontrar ensayos clínicos, entender cómo funcionan e inscribirse. Se accede por la línea de ayuda gratuita de GO2.',
    },
    hours: { en: 'Mon–Fri, 9 a.m.–5 p.m. ET', es: 'Lun. a vie., 9 a. m. a 5 p. m. (hora del Este)' },
    phone: '1-800-298-2436',
    email: 'support@go2.org',
    source_url: 'https://go2.org/lung-cancer-support/resources/lung-match',
    last_verified: '2026-10-07',
    eligible_cancers: ['Lung Cancer'],
    eligible_countries: ['United States'],
  },
  {
    id: 'komen_helpline',
    organization: 'Susan G. Komen',
    name: 'Breast Care Helpline',
    description: {
      en: 'Trained specialists help with when to consider a trial, how to find one, and how to choose between them. Spanish spoken.',
      es: 'Especialistas capacitados ayudan a saber cuándo considerar un ensayo, cómo encontrarlo y cómo elegir entre varios. Se habla español.',
    },
    hours: {
      en: 'Mon–Thu, 9 a.m.–7 p.m. ET; Fri, 9 a.m.–6 p.m. ET',
      es: 'Lun. a jue., 9 a. m. a 7 p. m.; vie., 9 a. m. a 6 p. m. (hora del Este)',
    },
    phone: '1-877-465-6636',
    email: 'clinicaltrialinfo@komen.org',
    source_url: 'https://www.komen.org/support-resources/breast-cancer-helpline/',
    last_verified: '2026-10-07',
    eligible_cancers: ['Breast Cancer'],
    eligible_countries: ['United States'],
  },
  {
    id: 'cruk_nurses',
    organization: 'Cancer Research UK',
    name: 'Cancer information nurses',
    description: {
      en: 'Freephone line. Nurses answer questions about clinical trials and can talk through whether a trial might suit you. Joining a trial goes through the trial’s own doctors.',
      es: 'Línea gratuita. Las enfermeras responden preguntas sobre los ensayos clínicos y pueden hablar con usted sobre si un ensayo podría convenirle. La inscripción se hace con los médicos del propio ensayo.',
    },
    hours: { en: 'Mon–Fri, 9 a.m.–5 p.m.', es: 'Lun. a vie., 9 a. m. a 5 p. m.' },
    phone: '0808 800 4040',
    source_url: 'https://www.cancerresearchuk.org/about-cancer/find-a-clinical-trial/how-to-join-a-clinical-trial',
    last_verified: '2026-10-07',
    eligible_cancers: ['All Cancers'],
    eligible_countries: ['United Kingdom'],
  },
  {
    id: 'ccs_helpline',
    organization: 'Canadian Cancer Society',
    name: 'Cancer Information Helpline',
    description: {
      en: 'Toll-free. Information specialists answer questions about cancer, including clinical trials, in English and French, with interpreters for other languages. Live chat too.',
      es: 'Línea gratuita. Especialistas en información responden preguntas sobre el cáncer, incluidos los ensayos clínicos, en inglés y francés, con intérpretes para otros idiomas. También por chat.',
    },
    hours: { en: 'Monday to Friday', es: 'De lunes a viernes' },
    phone: '1-888-939-3333',
    source_url: 'https://cancer.ca/en/living-with-cancer/how-we-can-help/talk-to-an-information-specialist',
    last_verified: '2026-10-07',
    eligible_cancers: ['All Cancers'],
    eligible_countries: ['Canada'],
  },
  {
    id: 'ics_support_line',
    organization: 'Irish Cancer Society',
    name: 'Support Line',
    description: {
      en: 'Freephone line. Cancer nurses answer any question about cancer, by phone, email or video call.',
      es: 'Línea gratuita. Enfermeras especializadas en cáncer responden cualquier pregunta sobre el cáncer, por teléfono, correo electrónico o videollamada.',
    },
    hours: { en: 'Mon–Fri, 9 a.m.–5 p.m.', es: 'Lun. a vie., 9 a. m. a 5 p. m.' },
    phone: '1800 200 700',
    email: 'supportline@irishcancer.ie',
    source_url: 'https://www.cancer.ie/our-services/support-line',
    last_verified: '2026-10-07',
    eligible_cancers: ['All Cancers'],
    eligible_countries: ['Ireland'],
  },
  {
    id: 'cancer_council_131120',
    organization: 'Cancer Council',
    name: '13 11 20',
    description: {
      en: 'Free and confidential. Experienced cancer health professionals answer questions for anyone affected by cancer, including people considering a clinical trial.',
      es: 'Gratuito y confidencial. Profesionales de la salud con experiencia en cáncer responden preguntas de cualquier persona afectada por el cáncer, incluidas las que están considerando un ensayo clínico.',
    },
    hours: { en: 'Mon–Fri, 9 a.m.–5 p.m.', es: 'Lun. a vie., 9 a. m. a 5 p. m.' },
    phone: '13 11 20',
    source_url: 'https://trials.cancervic.org.au/information/get-support',
    last_verified: '2026-10-07',
    eligible_cancers: ['All Cancers'],
    eligible_countries: ['Australia'],
  },
];
