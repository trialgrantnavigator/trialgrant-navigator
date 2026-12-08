/**
 * EN/ES interface strings. Design doc §9 — the toggle must be genuinely
 * translated, not a placeholder.
 *
 * Kept as one flat object per language so a missing key is a type error rather
 * than a silent fallback to English in the middle of a Spanish page.
 */

export type Lang = 'en' | 'es';

/** The public code (Apache 2.0), public since 2026-12-02. */
export const SOURCE_CODE_URL = 'https://github.com/trialgrantnavigator/trialgrant-navigator';

const en = {
  brand: 'TrialGrant Navigator',
  tagline: 'Free research prototype — clinical trial finder and financial grant assistant.',

  syntheticTag: 'Synthetic data',
  syntheticGrantsBody:
    'Some assistance programs below are fabricated test records: their organizations, award amounts and application links are invented and do not exist. Treat every program here as unverified until you have checked it directly. The clinical trials above are live records from ClinicalTrials.gov and the NCI trials registry.',
  // Short on purpose (Connor's mockup, 2026-10-06); the link opens the full
  // terms, which still say "not a medical device" and to see a doctor.
  disclaimerShort: 'Informational only, not medical advice.',
  disclaimerLink: 'Full disclaimer',
  disclaimerLabel: 'Disclaimer',
  scrubbedLabel: 'Your report with identifying details removed',
  hiwCompareFeature: 'Feature',

  builtByTitle: 'Who built this',
  builtByBody:
    'TrialGrant Navigator was built by Connor Hankins after a family diagnosis made clear how hard trial matching and travel logistics are, even when the right trial exists. It is independent, non-commercial, and free.',
  builtByContact: 'Questions or corrections:',
  contactEmail: 'trialgrantnavigator@gmail.com',
  footerBuiltBy: 'Built by Connor Hankins. Independent and non-commercial.',
  footerContact: 'Contact',
  footerDataCredit: 'Trial data from ClinicalTrials.gov and NCI. Locations from',
  footerNotAffiliated: 'Not affiliated with any registry, hospital, or institution.',
  footerPrivacy: 'Privacy & terms',
  footerPros: 'Using this with patients?',
  ppTitle: 'Privacy & terms',
  ppLede:
    'What happens to your information when you use TrialGrant Navigator, and the terms for using this free research prototype, in plain language.',
  ppUpdated: 'Last updated October 7, 2026',
  ppShortTitle: 'The short version',
  ppShortList: [
    'Your pathology report is read and de-identified in your own browser. The report itself is never uploaded or stored.',
    'To search, a short list of clinical fields is sent to ClinicalTrials.gov, to the NCI trials registry, and to an AI model. It never includes your name, date of birth, record numbers or contact details.',
    'There are no accounts, no advertising, and no analytics or tracking tools.',
    'Nothing you enter into the search is stored on our servers.',
  ],
  ppSentTitle: 'What is sent, and to whom',
  ppSentList: [
    ['ClinicalTrials.gov (U.S. National Library of Medicine)', 'Your cancer type, biomarkers, country, and the city or ZIP code you entered (as that place’s map coordinates when the app can look them up on your device), to search the registry. Sent directly from your browser; the registry’s own privacy policy applies.'],
    ['Our server on Google Cloud, and Google’s Vertex AI (Gemini)', 'Age, sex, cancer type, stage, biomarkers, prior treatment, country and location as entered, with the trials found, to rank them and write the summaries. If you draft a message, the same clinical fields plus the trial or program and any exclusion questions you chose to include. We do not store any of this. Google Cloud processes it under its own terms.'],
    ['The NCI trials registry (U.S. National Cancer Institute)', 'Your cancer type, to search their registry. Unlike ClinicalTrials.gov, this one goes through our server rather than straight from your browser, because the access key has to stay on our side. We do not store it.'],
    ['Europe PMC (European Bioinformatics Institute)', 'The public registry ID of a trial you are shown, to check whether any published literature references it. Sent directly from your browser, never with anything from your clinical profile.'],
    ['Google reCAPTCHA', 'Keeps automated traffic off the service by collecting information about your browser and device.'],
    ['Google Maps, only if you click Directions', 'The location you entered and the trial site’s address, to show the route.'],
    ['Us, only if you email us', 'Whatever you choose to write. Please leave out names, dates of birth and other identifying details.'],
  ] as Array<[string, string]>,
  ppRecaptcha: 'This site is protected by reCAPTCHA, and the Google {privacy} and {terms} apply.',
  ppGooglePrivacy: 'Privacy Policy',
  ppGoogleTerms: 'Terms of Service',
  ppKeptTitle: 'What is kept',
  ppKeptIntro: 'On our servers, three things, none containing your report or anything read from it (invited beta testers’ feedback is the one exception, below):',
  ppKeptLocalTitle: 'In your own browser',
  ppKeptLocal: [
    'Saved searches, only if you choose to save one: the clinical fields you entered and the IDs of the trials shown. They never leave your device, and you can delete them from the search page.',
    'A short-lived token from the anti-abuse check.',
  ],
  ppNeverTitle: 'What we never do',
  ppNeverList: [
    'Sell, rent or share your information for advertising.',
    'Store your pathology report or your clinical profile.',
    'Use what you enter to train AI models.',
    'Ask you to create an account.',
  ],
  // Matches the EU draft's section (branch gdpr-eu), now true on the live
  // site: age is required and under 18 runs no search (2026-10-07).
  ppChildrenTitle: 'Children',
  ppChildrenBody:
    'This service is for adults 18 and over. It does not search for anyone under 18: entering a younger age shows where children’s trials are found instead, and nothing is sent. The trials it searches are largely adult oncology studies. A parent looking for a trial for a child should work through their treating hospital.',
  ppTermsTitle: 'Terms of use',
  ppTermsList: [
    'TrialGrant Navigator is a research prototype, provided for information only. It does not give medical advice, diagnosis or treatment, and it is not a medical device.',
    'It cannot tell you whether you are eligible for a trial or an assistance program. Only the trial team or program can decide that. Please discuss anything you find with your care team.',
    'Trial and assistance information comes from public sources and may be incomplete, out of date or wrong. Always confirm details directly with the trial or program.',
    'The service is provided free and “as is”, without warranties of any kind. To the extent the law allows, its creators are not liable for decisions made using it.',
    'Please do not misuse the service, including by overloading it with automated requests.',
    'TrialGrant Navigator is independent. It is not affiliated with or endorsed by ClinicalTrials.gov, any hospital, trial sponsor or assistance program.',
  ],
  // Names who is responsible for the service and its data. The liability
  // wording in the terms is left for the lawyer to update to the LLC.
  ppOperatorTitle: 'Who runs this',
  ppOperatorBody: 'TrialGrant Navigator is operated by TrialGrant Navigator LLC, an Illinois limited liability company.',
  ppContactTitle: 'Questions and requests',
  ppContactBody:
    'Email us at any time. Because we don’t store your searches or anything tied to you, there is usually nothing of yours for us to delete; request logs expire on their own after 30 days.',
  ppChangesTitle: 'Changes',
  ppChangesBody: 'If this page changes, the date at the top will change with it.',
  fabLabel: 'Contact & feedback',
  fabTitle: 'Get in touch',
  fabBody:
    'A question, a correction, an idea, or a result that looked wrong — every message goes straight to Connor, and it shapes what gets built next.',
  fabSubject: 'TrialGrant Navigator',
  fabTemplate:
    'Your question or feedback:\n\n\n\nIf a result looked wrong, the trial ID (e.g. NCT01234567) helps us find it.\n\n(Please don’t include names, dates of birth, or other identifying details.)',
  fabPrivacy: 'Please don’t include names, dates of birth, or other identifying details.',
  fabEmailUs: 'Email us',
  fabCopy: 'Copy address',
  fabCopied: 'Copied',


  navPatient: 'Search',
  navPatientShort: 'Search',
  navMission: 'Mission',
  navHow: 'How it works',
  navHowShort: 'How it works',

  promiseTitle: 'Always 100% free for patients and families',
  promiseBody:
    'TrialGrant Navigator came out of a personal family experience and will stay completely free and open to all. Cancer is already an overwhelming emotional, clinical and financial burden. There will never be subscriptions, paywalls, premium tiers or gated access.',

  firstPassTitle: 'A first pass, not a replacement for your care team',
  firstPassBody:
    'This tool surfaces possibilities worth asking about. It cannot assess whether you are eligible, and it is not a substitute for your oncologist or a human patient navigator.',

  privacyTitle: 'Clinical guidance & 100% client-side privacy',
  privacyBody:
    'Identifying details are removed in your browser before anything is sent. Your report is never uploaded and never stored.',

  profileTitle: 'Clinical profile',
  profileSubtitle: 'Tell us what you know. Cancer type, age, and location are all we need.',

  assurePrivacy: 'Private by design',
  assurePrivacySub: 'Identifying details are removed in your browser. Your report is never uploaded.',
  assureFirstPass: 'A first pass',
  assureFirstPassSub: 'It surfaces trials worth asking about. It cannot judge whether you are eligible.',
  assureFree: 'Free, always',
  assureFreeSub: 'No accounts, no paywalls, no ads — for patients and families.',
  assureMore: 'What each of these means',
  assureHide: 'Hide details',
  introTitle: 'Built after a family diagnosis',
  introBody1:
    'TrialGrant Navigator came out of **one family’s experience** of how hard it is to find a clinical trial, even when the right one exists. Listings are written for researchers, eligibility rules are dense, and the cost of travel stops people who would otherwise qualify. And finding a trial turned out to be only half of it: once one was found, the logistics and the financial burden of actually getting there were their own separate fight. Our aim is to make **life-changing trials easier to reach**, and to pair them with the programs that help cover travel and lodging.',
  introBody2:
    'It is **free and always will be**: no accounts, no paywalls, no ads, no commercial partnerships. Your pathology report is de-identified in your own browser and **never uploaded**, and nothing about your search is stored on our servers. It is **a first pass to bring to your oncologist**, not medical advice, and it cannot tell you whether you are eligible.',
  // Founder copy is Connor's story. If another founder's story is added,
  // it's two families: never word it as one shared family, and don't name
  // their relative without their say-so.
  heroTitle: 'The right trial can exist and still feel out of reach.',
  heroBody1:
    'I learned this when cancer reached my family. Finding a trial was only half of it. Getting there was its own fight.',
  // **...** is bold (Emphasis.tsx): the one sentence that says what the tool is.
  // "grants to get you there", not "grants that help you get there": the
  // shorter ending fits three full lines in Safari at 393-430px (Connor's
  // iPhone ended on "get there." alone, and joining words left a gap
  // instead; 2026-10-07). At 375px it ends on "you there." Test line
  // breaks in real Safari before changing this sentence.
  heroBody2:
    'So I built the tool we wish we’d had: **a free, private way to find cancer trials you may qualify for, and grants to get you there.**',
  heroSignature: 'Connor',
  heroSignatureRole: 'Founder, TrialGrant Navigator',
  heroCtaSearch: 'Start a free search',
  heroCtaStory: 'Our story',
  // Free and Independent were two boxes until 2026-10-02; combined to make
  // room for Open source. Short on desktop (one line per title at five
  // boxes), fuller on phones, where this box spans the full width.
  proofFreeTitle: 'Free, independent',
  proofFreeBody: 'No account, no ads, no commercial ties.',
  proofFreeTitleLong: 'Free and independent',
  proofFreeBodyLong:
    'No account, no ads, no paywall. Not affiliated with ClinicalTrials.gov, NCI, or any hospital, drug company, or trial sponsor, and no one pays to have a trial shown.',
  // The code went public on 2026-12-02 (SOURCE_CODE_URL).
  proofOpenTitle: 'Open source',
  proofOpenBody: 'The matching and safety rules are published, so anyone can check them.',
  sourceCodeLink: 'See the code',
  proofPrivateTitle: 'Private by design',
  proofPrivateBody: 'Your report is de-identified in your browser and never uploaded.',
  proofRegistriesTitle: 'Screened trials',
  proofRegistriesBody: 'Live from ClinicalTrials.gov and NCI, each checked for cancer type, biomarkers, and stage.',
  watchLink: 'Watch a short walkthrough',
  // Counted from the data (assistanceProgramCount.ts), never typed in.
  proofGrantsTitle: (n: number) => `${n} assistance programs`,
  proofGrantsBody: 'Hand-checked help with travel, lodging and other costs, plus a drafted inquiry for you to send.',
  watchTitle: 'Watch the walkthrough',
  needTitle: 'What you’ll need:',
  needBody: 'a pathology report (or your diagnosis and any biomarkers), and your city or ZIP code.',

  diffEyebrow: 'A few things about how this works',
  diffFilterTitle: 'A filtered list, not a directory',
  diffFilterBody:
    'Every result already passed **organ, biomarker, stage, and safety screening** before you see it. Trials that clearly do not fit are filtered out before they reach your screen.',
  diffRegistryTitle: '2 live trial registries, plus linked research',
  diffRegistryBody:
    'Every search queries **ClinicalTrials.gov** and the **NCI** trials registry live, checks **Europe PMC** for any published research that names each trial, and adds a hand-verified collection of international trials, starting with **Ireland**.',
  diffGrantsTitle: (n: number) => `${n} verified travel and lodging programs`,
  diffGrantsBody:
    'Every match is paired with real, **hand-checked** travel and lodging assistance programs for that location, not a generic national list.',
  diffOpenTitle: 'Open-source safety logic',
  diffOpenBody:
    'The matching algorithm and **safety gates** that filter every trial are published as open source, so anyone can check how a match is made instead of taking our word for it.',
  statEyebrow: 'Why this matters',
  statHeadline:
    'Most cancer patients **never have a trial available** where they’re treated, and families earning under $50,000 a year are **about a third less likely** to join one.',
  statBody:
    '**TrialGrant Navigator helps with both**: finding trials beyond your hospital, and funding the trip to get there.',
  statClip1Journal: 'JNCI, March 2019',
  statClip1Headline: 'No trial available for 55.6% of patients at their own institution',
  statClip1Byline: 'Unger, Vaidya, Hershman, Minasian, Fleury — meta-analysis of barriers to cancer trial participation',
  statClip1Url: 'https://academic.oup.com/jnci/article/111/3/245/5307078',
  statClip1UrlLabel: 'doi.org/10.1093/jnci/djy221',
  statClip2Journal: 'JAMA Oncology, 2015',
  statClip2Headline: 'Income under $50,000 meant 32% lower odds of enrolling',
  statClip2Byline: 'Unger, Gralow, Albain, Ramsey, Hershman — prospective survey of newly diagnosed patients',
  statClip2Url: 'https://jamanetwork.com/journals/jamaoncology/fullarticle/2457394',
  statClip2UrlLabel: 'doi.org/10.1001/jamaoncol.2015.3924',

  pasteLabel: 'Paste a report, or describe the situation in your own words',
  pastePlaceholder:
    'Paste a pathology report here — or just write what you know, for example: my mom has stage 4 pancreatic cancer, she is 67, her testing showed KRAS G12D, and she has had FOLFIRINOX.',
  requiredTitle: 'What we need',
  requiredBody: 'Three things: what the cancer is, the patient’s age, and where you are.',
  optionalTitle: 'Optional details',
  optionalBody: 'Every one of these sharpens the match, and you can skip any of them.',
  requiredMark: 'Required',
  pasteHelp:
    'You do not need a report to start. A sentence or two is enough, and you can correct anything it fills in below.',
  // "e.g." so example text is never mistaken for a value pulled from the report.
  phBiomarkers: 'e.g. KRAS G12D, TP53',
  phPriorTreatments: 'e.g. FOLFIRINOX, gemcitabine',
  phLocation: 'e.g. Springfield, IL or 62701',
  phLocationIntl: 'Your city or town',
  scrubCta: 'De-identify & extract',
  scrubDoneCta: 'Already de-identified & extracted — run again',
  clearCta: 'Clear',

  scrubCompleteTitle: 'Privacy scrub complete (100% in-browser)',
  scrubNothingTitle: 'Report recognized — no identifiers found',
  scrubUnknownTitle: 'Report format not recognized',
  scrubUnknownBody:
    'We could not confidently identify this report layout, so we cannot confirm that identifying details were removed. Please review the text below yourself and delete anything identifying before continuing.',
  scrubDescriptionTitle: 'This looks like your own description, not a report.',
  scrubDescriptionBody:
    ' If you typed a name, address or anything else that could identify someone, delete it before you search.',
  scrubRedacted: 'Removed',
  scrubRetained: 'Kept for matching',
  scrubRetainedList: 'Age, sex, cancer type, stage, biomarkers, prior treatment',
  scrubLocal: 'Parsed locally in your browser — nothing uploaded, nothing stored.',
  scrubNothingBody:
    'This looks like a pathology report, but no identifying fields were found to remove. If you expected identifiers here, check the text before continuing.',

  fieldRelationship: 'Relationship',
  relSelf: 'Self',
  relCaregiver: 'Caregiver',
  relFamily: 'Family member',
  relClinician: 'Clinician',
  fieldAge: 'Patient age',
  ageNeeded: 'Enter the patient’s age to search. This tool is for adults 18 and over.',
  // Under-18 notice (MinorNotice.tsx). Adults only at launch (2026-10-07).
  minorTitle: 'This tool is for adults 18 and over.',
  minorBody: 'Cancer trials for children are mostly run through children’s hospitals and the Children’s Oncology Group, and the child’s care team is the best route to them, so this tool won’t search for anyone under 18.',
  minorCog: 'Children’s Oncology Group',
  minorPrograms: 'Programs that help families of children with cancer with travel and lodging:',
  fieldSex: 'Biological sex',
  sexFemale: 'Female',
  sexMale: 'Male',
  sexIntersex: 'Intersex',
  fieldCancerType: 'Cancer type',
  fieldStage: 'Cancer stage',
  stageUnknown: 'Not sure / not stated',
  fieldBiomarkers: 'Biomarkers',
  fieldPriorLines: 'Prior lines of treatment',
  fieldPriorTreatments: 'Which treatments (if any)',
  priorHelp:
    'Many trials accept only untreated patients, or only treated ones. Blank means we cannot screen for it.',
  priorUnknown: 'Not sure / prefer not to say',
  priorNone: '0 — no previous treatment',
  healthNote: (found: string): string =>
    `Read from your text: ${found}. Used only in this browser to leave out trials that exclude it, and never sent anywhere.`,
  healthEf: (percent: number): string => `ejection fraction ${percent}%`,
  healthRemove: 'Remove',
  healthCoverageNote: {
    none: 'HIV and heart function were not checked because neither was mentioned. Other health conditions are never checked. Ask each study team about anything that applies to you.',
    hiv: 'Trials that clearly exclude HIV were left out. Heart function and other health conditions were not checked, so ask each study team.',
    heart: 'Trials with a heart function limit you are below were left out. HIV and other health conditions were not checked, so ask each study team.',
    both: 'Trials that clearly exclude HIV, or have a heart function limit you are below, were left out. Other health conditions were not checked, so ask each study team.',
  },
  // After the note, where heart or HIV wasn't checked (2026-12-03, instead
  // of a line on the form everyone would see). Heart needs a number: the
  // check reads an ejection fraction, not "heart failure" alone.
  healthAddLink: {
    none: 'Add heart function (EF %) or HIV to your description',
    hiv: 'Add heart function (EF %) to your description',
    heart: 'Add HIV to your description',
  } as Record<string, string>,
  priorThreeOrMore: '3 or more',
  stageNames: {
    'Stage I': 'Stage I',
    'Stage II': 'Stage II',
    'Stage III': 'Stage III',
    'Stage IV': 'Stage IV (advanced)',
    'Not applicable': 'Not applicable',
  } as Record<string, string>,
  countryNames: {
    'United States': 'United States',
    Ireland: 'Ireland',
    'United Kingdom': 'United Kingdom',
    Australia: 'Australia',
    'New Zealand': 'New Zealand',
    Germany: 'Germany',
    France: 'France',
    Spain: 'Spain',
    Italy: 'Italy',
    Netherlands: 'Netherlands',
    Canada: 'Canada',
  } as Record<string, string>,

  impactLoading: 'Loading…',
  impactTitle: 'Impact so far',
  impactSubtitle: 'Anonymous running totals. No search, and no person, is recorded individually.',
  impactEmpty: 'No searches have been completed yet. Numbers will appear here once people start using the tool.',
  impactVisits: 'site visits',
  impactFeedbackAnswer: 'Answer',
  impactFeedbackTitle: 'Feedback from the results page',
  impactFeedbackResponses: (n: number) => `${n} ${n === 1 ? 'response' : 'responses'}`,
  impactFeedbackByRole: 'By who is searching',
  // Results-page feedback (FeedbackCard.tsx; questions in functions/src/feedback.ts).
  fbTitle: 'Was this useful?',
  fbIntro: 'A few taps, all optional. Only the totals are kept, nothing about you or your search.',
  fbQuestion: {
    helpful: 'Compared with other ways you’ve looked for trials, was this…',
    role: 'Who are you searching for?',
    plan: 'Did you find a trial you plan to ask a doctor about?',
    travel: 'Was the travel help useful?',
  },
  fbAnswer: {
    helpful: { more: 'More helpful', same: 'About the same', less: 'Less helpful', first: 'First time looking' },
    role: { self: 'Myself', family: 'A family member or friend', professional: 'A patient (I’m a navigator or clinician)' },
    plan: { yes: 'Yes', maybe: 'Maybe', no: 'No' },
    travel: { yes: 'Yes', not_needed: 'Didn’t need it', no: 'No', not_looked: 'Didn’t look' },
  },
  fbSend: 'Send',
  fbThanks: 'Thank you. If you want to tell us more, use Contact & feedback in the corner.',
  impactSessions: 'searches completed',
  impactTrials: 'trials surfaced',
  impactGrants: 'assistance programs surfaced',
  impactByCancer: 'By cancer group',
  impactByCountry: 'By country',
  impactPrivacyTitle: 'How these numbers work',
  impactPrivacyBody: (threshold: number) =>
    `These are running totals only — there is no record of any individual search behind them, and no way to query one out. Breakdowns below ${threshold} are shown as a range rather than an exact figure, because a rare diagnosis in a small country could otherwise identify someone even with no name attached.`,
  fieldCountry: 'Country',
  countryUsOnly: 'For now, the site covers trials in the United States.',
  countryNotCovered: (country: string) =>
    `Your text mentions ${country}. For now, the site covers trials in the United States only, so trials in ${country} aren't included.`,
  // US label names the state: a bare "Springfield" can't be placed (it's in
  // 30+ states). Elsewhere only city names are matched, not postcodes.
  fieldLocationUs: 'City and state, or ZIP code',
  fieldLocation: 'City or town',
  // Was "Only ever sent to the public trials registry": not true, the AI
  // matching prompt includes it too (functions/src/prompt.ts). Corrected
  // 2026-10-07; the server never logs it.
  locationHelp: 'Sent with your search to the trial registries and our AI matching service, and not saved.',

  extractedBadge: 'From your report',
  notExtracted: 'Not found — please enter',
  confirmCancerType: 'Please confirm the cancer type before searching. Matching is anchored to it.',

  travelTitle: 'How far can you travel?',
  travelWilling: 'I could travel with help',
  travelWillingBody: 'Sites nationwide, paired with travel grant programs.',
  travelLocal: 'Close to home only',
  travelLocalBody: 'Only sites near where you already are.',

  ackTitle: 'Before you search',
  ackBody:
    'I understand TrialGrant Navigator is an experimental research prototype. It does not provide medical advice, diagnosis, or clinical recommendations. All trial eligibility and financial assistance programs must be reviewed with a qualified oncologist or healthcare provider.',
  ackConsent:
    'I also consent to the clinical details I have entered \u2014 which are health data \u2014 being sent to the trials registry and to the AI model to run this search, as described in the privacy notice. They are not stored, and I can stop at any time by not searching.',
  ackConsentLink: 'Read what is sent, and to whom',

  searchCta: 'Find trials & assistance',
  searchAgain: 'Start a new search',

  hiwTitle: 'How matching works',
  hiwLede: 'The method behind the matching and the checks around it: each step the service performs, what information leaves your device, and what it does not check.',
  hiwOnDevice: 'On your device',
  hiwD1Title: 'Report entered',
  hiwD1Body: 'Pasted, typed, or opened from a PDF, photo or text file.',
  hiwD2Title: 'Details read, identifiers removed',
  hiwD2Body: 'The form is filled in for you to check and correct.',
  hiwBoundaryNote: 'only de-identified clinical fields are transmitted',
  hiwD3Title: 'Registry search',
  hiwD3Body: 'Up to five queries to ClinicalTrials.gov, and one to NCI.',
  hiwD4Title: 'Clear mismatches set aside',
  hiwD4Body: 'Not a treatment study, wrong age or sex, none open in your country.',
  hiwD5Title: 'Shortlist scored',
  hiwD5Body: 'Every remaining trial is scored in your browser; the top 40 go on.',
  hiwD6Title: 'AI ranking and summaries',
  hiwD6Body: 'The AI sees only those 40 and the form fields, never your report.',
  hiwD7Title: 'Safety screening',
  hiwD7Body: (n: number) => `${n} checks in code, after the AI answers.`,
  hiwD8Title: 'Results and travel help',
  hiwD8Body: 'With counts of what was removed, and matching assistance programs.',
  hiwD9Title: 'Draft a message',
  hiwD9Body: 'Optional. To your doctor, or to an assistance program.',
  hiwDiagramFoot: 'The report text itself is not transmitted.',
  hiwDiagramAlt: (n: number) =>
    `Process diagram. On your device: a report is entered, its clinical details are read into the form for you to check, and identifiers are removed. Only de-identified clinical fields are transmitted. The service then runs up to five queries to ClinicalTrials.gov and one to the NCI registry, sets aside studies that are not options for you or that fail the safety checks, scores the rest and keeps the 40 highest, sends those 40 to an AI model that ranks them and writes the summaries, applies the ${n} safety checks in code again, and displays the results with matching assistance programs. Afterwards you can optionally have a message drafted to your doctor or to an assistance program.`,

  hiwPrivacyTitle: '1. Your report is de-identified on your device',
  hiwPrivacyBody:
    'De-identification runs in your browser before any network request is made. The report text is not transmitted. What is sent is a short list of clinical fields, used to search the registry.',
  hiwStaysTitle: 'Not transmitted',
  hiwStaysList: [
    'The report text',
    'Patient name',
    'Date of birth',
    'Medical record and hospital numbers',
    'National health identifiers',
    'Clinician and pathologist names',
    'Specimen identifiers',
    'Addresses, telephone numbers, email',
  ],
  hiwSentTitle: 'Transmitted, to search with',
  hiwSentList: [
    'Age',
    'Biological sex',
    'Cancer type',
    'Stage',
    'Biomarkers',
    'Country',
    'City or ZIP code, as entered',
    'Prior lines of treatment',
    'Prior treatments, if entered',
  ],
  hiwPrivacyNote:
    'This is the complete set of fields in the request.',

  hiwStoredTitle: '2. What is recorded',
  hiwStoredBody:
    'Three things are kept on our servers. None contains your report or anything read from it.',
  hiwStoredList: [
    'Aggregate counts: how many times the site has been visited, the answers to the optional tap-only feedback questions on the results page, and, recorded after results are displayed, the general cancer group, the country, and how many trials and assistance programs were shown. These are running totals only and are not linked to an individual visit or search; no cookie or identifier is used. They are published on the transparency page.',
    'A one-way scrambled form of your network address, used to limit automated abuse of the service and deleted automatically, usually within a day. It cannot be reversed to identify you.',
    'Standard request logs kept by our hosting provider, Google Cloud, for 30 days: the time, your network (IP) address, browser type and the page you came from. If something goes wrong on the page, they also hold a short error note: the error message with any links, numbers and quoted text removed, the page and your browser type, never anything you entered. They are used only for security and fixing problems.',
  ],

  hiwStoredLocal:
    'If you choose to save a search, it is kept only in your own browser: the clinical fields you entered and the IDs of the trials shown, so it can be run again and new trials marked. It is never sent to us, and you can delete it at any time from the search page.',

  hiwRetrievalTitle: '3. Up to five registry searches',
  hiwRetrievalBody:
    'The service runs up to five separate queries against ClinicalTrials.gov and one against the NCI trials registry, then merges the results, so a trial found by more than one query or registry appears once. ClinicalTrials.gov registers trials worldwide; NCI covers US cancer trials. Where a trial appears in both, the ClinicalTrials.gov record is shown — its status and site list are more current — and NCI is used to fill in site coordinates it lacks. In practice the two overlap heavily, so NCI mostly corroborates rather than adds.',
  hiwTiers: [
    ['Near you', 'Your diagnosis and biomarkers at sites recruiting within 60 miles of the location entered. Not run if no location was given.'],
    ['Near you, any biomarker', 'Every open trial for your diagnosis within 60 miles, whether or not it names your biomarkers. Run only when a biomarker was entered.'],
    ['Nationwide', 'Your diagnosis and biomarkers across your country.'],
    ['Metastatic indication', 'A broader search for advanced disease, which registries often record under different wording.'],
    ['Pan-tumor biomarker', 'Basket trials that enroll by mutation rather than by organ. Run only when a biomarker was entered.'],
  ],
  hiwRetrievalNote:
    'Only studies listed as recruiting, not yet recruiting, or enrolling by invitation are retrieved. Closed and completed studies are excluded. Distances to trial sites are calculated on your device, using tables of US ZIP codes and towns that are included with the app — your location is not sent to a mapping service. For the searches near you, ClinicalTrials.gov receives the map coordinates of the city or ZIP code entered, looked up in those tables.',
  hiwSetAsideBody:
    'Before anything is scored, studies that are not options for you are set aside: studies whose main purpose is not treatment (screening, supportive care and observational studies, for example), studies outside your age or sex, studies with no open site in your country, and studies for a different cancer. A basket trial that enrolls several cancers stays when it names yours. Trials that fail one of the safety checks in section 5 are set aside here too, so they never take a place on the shortlist.',

  hiwModelTitle: '4. How the shortlist is chosen, ranked and described',
  hiwShortlistBody:
    'A search can return several hundred trials, and only 40 fit in one request to the model. The service therefore scores every remaining trial and keeps the 40 highest. This scoring is ordinary code running in your browser, not a model, and it decides which trials the model is able to consider at all — anything below the cut is never seen by it. The score rewards:',
  hiwScoreList: [
    ['A matching biomarker', 'The strongest signal. A trial naming your exact variant, such as KRAS G12D, scores above one naming only the gene, since the gene alone also covers variants you do not have.'],
    ['A matching cancer type', 'Judged by organ, using the same anatomical vocabulary as the safety check in the next section. Basket trials that enroll by mutation rather than by organ are credited separately, and lower.'],
    ['A trial for your stage', 'For Stage IV, trials built only for earlier disease (before or after surgery, early stage, not yet spread) are placed lower; for Stage I or II, trials only for metastatic disease are. They are never removed for this, and Stage III is not adjusted.'],
    ['A recruiting site near you', 'Within 60 miles of the location entered.'],
    ['Trial phase', 'A minor factor, slightly favoring later phases. It is never enough to outweigh a biomarker or cancer-type match.'],
    ['Currently recruiting', 'Studies that have closed are never retrieved in the first place, so this only separates a trial recruiting today from one about to open, or one enrolling by invitation. That is why it is a small factor and not a large one.'],
  ] as Array<[string, string]>,
  hiwShortlistNote:
    'Distance and phase can only ever break a tie. Nothing in this scoring is a judgment about whether you qualify — it decides what is worth looking at, not what you are eligible for.',
  hiwModelBody:
    'An AI model then ranks those 40 and writes the plain-language summary shown on each result. Each trial is sent with up to 900 characters of the published eligibility criteria. It is instructed to describe why a trial may be relevant, and not to state that you are eligible. If the AI leaves out the trial that scored highest for your biomarker, code adds it back, unless its criteria conflict with your prior treatment.',
  hiwLineOfTherapyTitle: 'Prior treatment is screened',
  hiwLineOfTherapyBody:
    'Before results are ranked, each trial\u2019s published criteria are checked for two common requirements: studies that require no previous treatment, and studies that require previous treatment. Where this conflicts with what you entered, the AI is told not to select the trial, and the ranking used without AI leaves it out. This is a limited reading of the criteria text, not an eligibility assessment.',
  hiwModelNote:
    'The checks in the next section are applied in code before the shortlist is made and again after the model responds, and do not depend on it. If the model is unavailable, the results page states this and trials are ordered by the same scoring alone.',

  hiwGatesTitle: '5. Automated safety checks',
  hiwGatesBody: (n: number) =>
    `${n} checks are applied in code to the trials the AI chose, in order. They do not depend on the AI. Each removes trials, and the number removed is shown with your results. All but the first and last read only the trial and your details, so they also run before the shortlist is made: the AI is never offered a trial they would remove.`,
  hiwGateList: [
    ['Registry verification', 'Each trial identifier must match one returned by the search. Identifiers are not corrected or approximately matched; any that do not match are removed.'],
    ['Anatomical check', 'Compares the registry\u2019s structured condition list against your diagnosis and removes trials for a different organ, including where biomarkers match. Pan-tumor and basket trials are exempt.'],
    ['Breast receptor status', 'Removes trials that require hormone-receptor-positive disease when your details say triple-negative, and trials that require HER2-negative disease when they say HER2-positive.'],
    ['Gene status', 'Removes trials that name the gene you have a mutation in only as normal (wild-type), such as a \u201cKRAS wild-type\u201d trial for someone with a KRAS mutation.'],
    ['Mutation in the eligibility criteria', 'Removes trials whose eligibility criteria exclude the mutation you have, such as one requiring \u201cabsence of ALK rearrangements\u201d for someone with an ALK fusion. Trials with an exception or a group for that mutation are kept.'],
    ['Microsatellite status', 'Removes trials that need the opposite MSI or mismatch-repair status from yours (MSI-high/dMMR versus stable/pMMR). Some basket trials covering several cancers are kept.'],
    ['Stage', 'For Stage IV, removes trials limited to earlier disease (resected, resectable, or unresectable but not spread) that have no group for metastatic disease, and trials whose exclusion criteria rule out Stage IV.'],
    ['Contraindication check', 'Removes any result whose summary contains contraindication language, in English or Spanish.'],
  ],

  hiwGrantsTitle: '6. Financial assistance programs',
  hiwGrantsBody:
    'Assistance programs are matched entirely in code, by country and cancer type. No AI model is involved in this step and none is sent the program list. Each program shows the date its details were last checked.',
  hiwGrantsNote:
    'Where a program states a minimum travel distance, that requirement is displayed but is not used to exclude it, because the distance cannot always be measured. Check each program\u2019s requirements directly before applying.',

  hiwCompareTitle: 'How this compares to other ways of searching',
  hiwCompareIntro:
    'Most people look for trials with a web search, a general AI chatbot, or ClinicalTrials.gov itself. Each has its place. This is what differs.',
  hiwCompareCols: ['', 'TrialGrant Navigator', 'Web search', 'General AI chatbot', 'ClinicalTrials.gov directly'],
  hiwCompareRows: [
    ['Cost and account', 'Free, no account', 'Free, no account', 'Varies; usually an account', 'Free, no account'],
    ['Reads a pathology report for you', 'Yes', 'No', 'Yes', 'No'],
    ['Identifying details in your report', 'Removed on your device. The report itself is never sent anywhere — only a short list of clinical fields is.', 'Not applicable', 'Sent to the chatbot provider with the rest of the report, unless you remove them yourself first', 'Not applicable — no report upload'],
    ['Trial data', 'Searched live on ClinicalTrials.gov and NCI when you search', 'Pages of varying age', 'Varies; may draw on older training data', 'Live registry'],
    ['Searching by your cancer type and biomarkers', 'Several searches, merged', 'Manual', 'Depends on how you ask', 'Manual, one search at a time'],
    ['Built-in safety checks', 'In code, after the AI answers: every trial must come from the registry search, and trials for a different cancer type, the opposite receptor, gene or MSI status, or an earlier stage are removed, as are results with contraindication language. Prior treatment is screened too.', 'None', 'Only what you know to ask for — each trial needs checking yourself', 'Not applicable — you judge each record'],
    ['Distance and a study contact for each trial', 'Yes (distance within the US)', 'Manual', 'Varies', 'Contacts listed; distance manual'],
    ['Linked publications shown', 'Yes, where Europe PMC links any to the trial', 'Manual', 'Only if you ask, and only from training data', 'No'],
    ['Travel and financial assistance', 'Matched to your diagnosis, country and distance', 'Manual', 'Varies', 'No'],
    ['Preparing for your doctor', 'Exclusion self-check and a drafted message', 'No', 'Yes, if you ask', 'No'],
  ] as Array<[string, string, string, string, string]>,
  hiwCompareNotes: [
    'A blinded evaluation of matching accuracy is planned. Results will be published on this page.',
    'ClinicalTrials.gov is the authoritative source for trial information, and this tool is built on it. None of these replaces your oncologist or a patient navigator.',
  ],
  hiwLimitsTitle: 'What this service does not do',
  hiwLimitsList: [
    'It does not read most eligibility criteria. Prior treatment is screened against the published text, but performance status, organ function and washout periods are not assessed. HIV and heart ejection fraction are checked only when your report states them, and only in your browser. Other health conditions are not checked.',
    'It does not determine whether you are eligible. Eligibility is decided by each trial\u2019s own screening team.',
    'Distances are measured between cities, not exact addresses: the registry places each site at the center of its city. A site in your own city shows “Your city” instead of a distance. Where the registry gives no location, sites are matched by city or country.',
    'Site locations come from each trial’s own registry entry and are sometimes a clinic group’s office address rather than the hospital where patients are seen, so check the address before planning travel.',
    'Coverage is limited to ClinicalTrials.gov and the NCI trials registry. Trials registered only on a national or EU registry will not appear.',
    'Registry records may be out of date, and a trial shown here may have closed.',
    'A publication count next to a trial means Europe PMC linked it to a real published article by name — not that the trial reported its own results. Often it is a broader review article that happens to mention the trial, sometimes alongside trials for a different cancer type entirely.',
  ],
  hiwLimitsNote:
    'These results are a starting point for a discussion with your care team, not a substitute for one.',
  hiwSource:
    'The source code is published as open source, so every statement on this page can be checked against it.',

  loadingTitle: 'Finding trials worth asking about',
  // Production logs, 2026-10-12: 33 of 35 real searches finished within
  // 30 s, half within 20 (nearly all of it the AI step; the registry
  // searches take about 1 s). Recheck if the model or retrieval changes.
  loadingDuration: 'This usually takes less than 30 seconds.',
  loadingStepOf: (n: number, total: number) => `Step ${n} of ${total}`,
  // Shown instead of a distance when a site is in the patient's own city
  // (formatSiteDistance): registry coordinates are city centers.
  siteSameCity: 'Your city',
  loadingFound: (n: number) => `${n} ${n === 1 ? 'study' : 'studies'} found`,
  stageExtracting: 'Reading your report',
  stageExtractingSub: 'Only de-identified clinical details are used',
  stageQuerying: 'Searching ClinicalTrials.gov and NCI',
  stageQueryingSub: 'Sites near you first, then nationwide',
  stagePairing: 'Ranking trials for your profile',
  stagePairingSub: 'By fit and distance, and checking travel help',
  stageAuditing: 'Screening each trial for safety',
  stageAuditingSub: 'Cancer type, biomarkers, and stage',
  loadingReassure: 'Your report stays on this device.',
  withheldTitle: (n: number) => `${n} ${n === 1 ? 'study is' : 'studies are'} hidden because no site is near you`,
  withheldBody: 'You said you cannot travel for treatment, so these are held back rather than dropped.',
  withheldShow: 'Show them anyway',
  withheldHide: 'Hide them again',
  dropTitle: 'Drop a pathology report here',
  dropSubtitle: 'PDF, photo or text file',
  dropBrowse: 'Choose a file',
  dropOr: 'or use the box below',
  dropReading: 'Reading file… a photo can take up to a minute',
  dropPrivacy: 'Read in your browser. The file is never uploaded.',
  dropLoaded: (name: string) => `Loaded ${name}`,
  // Shown instead of dropLoaded when the text was read from a photo or scan
  // (OCR): recognition can misread, so the check is asked for every time.
  dropLoadedPhoto: (name: string) => `${name} was read from an image, which can misread words. Check each detail below against your report before searching.`,
  dropUnclearLines: (n: number) => `${n} ${n === 1 ? 'line was' : 'lines were'} too unclear to read and left out, so some details may be blank.`,
  fileErrUnsupported: 'That file type cannot be read. Use a PDF, a photo or a text file.',
  fileErrNoText: 'No readable text found. For a photo, try again with the page flat, in good light, taken straight on and filling the frame. Or paste the text instead.',
  fileErrTooLarge: 'That file is too large to read in the browser. Try a text file, or paste the relevant section.',
  fileErrParse: 'That file could not be read. It may be corrupt or password-protected.',

  groupBestTitle: 'Best matches for your profile',
  // Was "Ones with a site near you come first" -- true, but read as a
  // stronger distance guarantee than this group actually gives: a
  // biomarker match is the primary sort here, so a trial on the other
  // side of the world can still rank just below a single local one (found
  // via Muse testing: a Tokyo site ranked #2 for a Boston patient). The
  // rewrite states the real priority up front instead of letting "come
  // first" imply distance dominates.
  groupBestNote:
    'These list a biomarker from your report, wherever in the world it is studied. Ones with a site near you come first among them.',
  groupNearestTitle: 'Closest to you',
  groupNearestNote: 'Recruiting near the location you gave, though they do not list your biomarkers.',
  groupOtherTitle: 'Also relevant',
  groupOtherNote: 'Matched on your diagnosis. Worth a look if the groups above do not fit.',
  keptCount: (kept: number) => `${kept} worth asking about`,
  /**
   * pool: retrieved from the registries. matched: how many the ranking step
   * (the AI, or the local ranker when it is unavailable) judged close enough
   * to this patient's profile to consider at all -- a broadened registry
   * query (§6) can retrieve real trials for the right cancer type that are
   * still the wrong fit -- wrong hormone-receptor or HER2 status, wrong
   * stage -- and matched is where that narrowing actually happens, before
   * the deterministic safety gates ever run. dropped: removed by those
   * gates afterward, a different and stricter check. organLockApplied:
   * whether the patient's cancer type was recognised at all.
   */
  reviewedNote: (pool: number, matched: number, dropped: number, organLockApplied: boolean) => {
    const narrowed = matched < pool;
    const matchedClause = narrowed
      ? `${matched} matched this patient's profile closely enough to show`
      : null;
    const safetyClause = organLockApplied
      ? dropped > 0
        ? `safety screening removed ${dropped} more`
        : 'every trial shown passed automated safety screening'
      : dropped > 0
        ? `${dropped} removed by safety screening`
        : null;
    const clauses = [`${pool} trials reviewed`, matchedClause, safetyClause].filter(
      (clause): clause is string => clause !== null,
    );
    return clauses.join(', ');
  },
  resultsTitle: 'Trials worth asking about',
  resultsSearchLabel: 'Your search',
  resultsEdit: 'Edit',
  resultsHeadline: (n: number) => `${n} ${n === 1 ? 'trial' : 'trials'} worth asking about`,
  // One paragraph, so the first trial reaches a phone's first screen
  // (Connor, 2026-10-12). "Treatment trials", not "every trial tests a
  // treatment": relevance.ts drops supportive care, screening, diagnostic,
  // observational and unphased prevention/health-services studies, but
  // registry purpose labels are imperfect (~30 "treatment"-labeled exercise
  // and symptom studies remain across 5 cancers).
  resultsLede:
    'Treatment trials that fit this profile closely enough to bring to an oncologist. Only the trial team can say who is eligible.',
  howFound: 'How these were found',
  tabTrials: (n: number) => `Trials (${n})`,
  tabTravel: (n: number) => (n > 0 ? `Travel & cost help (${n})` : 'Travel & cost help'),
  grantsTravelGroup: 'Travel and lodging',
  grantsCostGroup: 'Other help with costs',
  titleShowFull: 'Show full title',
  titleShowLess: 'Show less',
  seeDetails: 'Details',
  hideDetails: 'Hide',
  askDoctor: 'Draft a note to my doctor',
  callAction: 'Call site',
  emailAction: 'Email site',
  travelMayHelp: 'Travel help may cover this trip',
  helpThereTitle: 'Help getting there',
  helpThereBody: 'Hand-checked programs that help with travel, lodging and other costs, matched to the diagnosis and location.',
  helpThereCta: 'See travel help',
  // Under the trial list (data/trialHelp.ts). Says only what is true of
  // every line shown: each card says for itself what it helps with.
  trialHelpTitle: 'Talk it through with a person',
  trialHelpBody: 'Cancer nurses and specialists you can call. Have your report, or this list, in front of you when you do.',
  trialHelpCall: (phone: string) => `Call ${phone}`,
  trialHelpEmail: 'Email',
  trialHelpSite: 'Website',
  // Private beta (/beta; Beta.tsx). Only invited testers see these.
  betaBadge: 'Private beta',
  betaInstructionsBadge: 'Beta instructions · not part of the site',
  betaPasteLabel: 'Or describe a made-up situation instead',
  betaSampleLoaded: 'Fictional sample profile loaded.',
  betaSampleLoadedBody: 'Nothing in it describes a real person. Check the fields below, add anything you like, then search.',
  betaFbOpen: 'Give beta feedback',
  betaFbOpenAgain: 'Feedback sent ✓ · send more',
  betaWelcomeTitle: 'Thanks for testing!',
  betaWelcomeBody:
    'This is the real site before launch. Pick a sample profile below and search, then tap the gold “Give beta feedback” button on the results page.',
  betaWelcomeTips: [
    'Use a sample profile or invented details, not a real person’s.',
    'Try a few profiles, and the Travel & cost help tab.',
    // Matches what recordBetaSearch sends and the privacy page's beta
    // section (Connor, 2026-10-23: the beta box should say what's saved).
    'Each search saves the form’s fields (cancer type, stage, age, sex, biomarkers, country and city) and which trials and programs were shown or screened out, so we can check them. Never the text you paste or type.',
    'Only Connor can see it, and it’s all deleted when the beta ends.',
  ],
  betaPickLabel: 'Start here: pick a sample profile',
  betaPickPlaceholder: (n: number) => `Tap to choose one of ${n} ▾`,
  betaFbTitle: 'Beta feedback',
  betaFbIntro: 'What did you find? Short answers are fine.',
  betaFbRelevant: 'Did the trials look right for this profile?',
  betaFbRelevantAnswers: { yes: 'Yes', some: 'Some of them', no: 'No', unsure: 'Not sure' },
  betaFbCost: 'Was the Travel & cost help useful?',
  betaFbCostAnswers: { yes: 'Yes', some: 'Somewhat', no: 'No', skipped: 'Didn’t look' },
  betaFbNoteLabel: 'Anything wrong, confusing or missing?',
  betaFbNotePlaceholder: 'For example: the second trial is for a different cancer; I didn’t understand “phase 2”; the travel tab was empty…',
  betaFbNameLabel: 'Your first name (optional, so we can ask you about it)',
  betaFbSaved: (sample: boolean) =>
    `What’s saved, with this search’s record: your answers, what you type here, your first name if you give it,${sample ? ' which sample profile you used,' : ''} and the IDs of the trials and programs shown. Please don’t include anyone’s real medical details.`,
  betaFbSend: 'Send feedback',
  betaFbSending: 'Sending…',
  betaFbThanks: 'Thank you! Sent. Try another profile if you have time.',
  betaFbFailed: 'That didn’t send. Please try again, or text Connor.',
  ppBetaTitle: 'Private beta feedback',
  ppBetaBody:
    'Before launch, people we invite can test the site in a beta mode only they see. In beta mode, each search records the fields searched (cancer type, stage, age, sex, biomarkers, country and city) and the IDs of the trials and programs shown or screened out, so we can check the results. If they send the feedback form, we also store what they type in it and their first name if they give it. The report or description text itself is never stored. Only Connor can read this, and it’s deleted when the beta ends.',
  // "What this trial involves" (TrialExplainer.tsx): the trial's own
  // ClinicalTrials.gov record, no AI. The facts lines restate registry
  // fields; phase wording follows NCI's "How clinical trials work".
  explainToggle: 'What this trial involves',
  explainHide: 'Hide what this trial involves',
  explainLoading: 'Loading the trial’s registry record…',
  explainFailed: 'The registry record couldn’t be loaded right now.',
  explainRetry: 'Try again',
  explainFactsTitle: 'At a glance',
  explainPhase: (phases: string) => `Phase ${phases}`,
  // Card phase line (phaseLabel.ts): short forms of explainPhaseMeaning.
  phaseShort: {
    EARLY_PHASE1: 'a first, very small test in people',
    '1': 'tests safety and dose',
    '1/2': 'tests safety, then whether it works',
    '2': 'tests whether it works',
    '2/3': 'tests whether it works, then compares it with standard treatment',
    '3': 'compares it with standard treatment',
    '4': 'studies an approved treatment',
  } as Record<string, string>,
  phaseEarly: 'Early Phase 1',
  phaseNone: 'No phase listed',
  explainPhaseMeaning: {
    EARLY_PHASE1: 'a first, very small test in people',
    PHASE1: 'tests whether a new treatment is safe and finds the right dose, in a small group',
    PHASE2: 'tests whether a new treatment seems to work against the cancer',
    PHASE3: 'compares a new treatment with the current standard treatment',
    PHASE4: 'studies an approved treatment’s long-term safety and effectiveness',
  } as Record<string, string>,
  explainRandomized: 'People are assigned to groups by chance. Neither you nor your doctor can choose the group.',
  explainNotRandomized: 'Groups are not assigned by chance.',
  explainPlacebo: 'One group gets a placebo (an inactive substance).',
  explainNoPlacebo: 'No placebo is listed in the registry record.',
  explainOpenLabel: 'Open-label: everyone knows which treatment they get.',
  explainBlinded: 'Blinded: to keep the comparison fair, some of the people involved don’t know who gets which treatment.',
  explainGroups: (n: number) => (n === 1 ? 'One treatment group.' : `${n} groups.`),
  explainSize: (n: number, estimated: boolean) =>
    estimated ? `About ${n.toLocaleString('en-US')} people planned.` : `${n.toLocaleString('en-US')} people took part.`,
  explainGroupsTitle: 'What each group gets, in the registry’s words',
  explainGiven: 'Given',
  explainNote: (date: string | null) =>
    `From this trial’s ClinicalTrials.gov record${date ? ` (updated ${date})` : ''}. The trial team has the final word.`,
  travelCallout: (n: number) =>
    `${n} ${n === 1 ? 'program' : 'programs'} may help with travel and costs`,
  filterLabel: 'Filter trials',
  filterAll: 'All',
  filterNear: 'Near you',
  filterBiomarker: 'Biomarker match',
  filterPhase3: 'Phase 3',
  filterNone: 'None of these trials',
  filterEvery: 'Every trial here already matches',
  noDistanceNote:
    'Distances could not be worked out for this search, so these are ordered without regard to how far away they are. Check the city or ZIP code you entered.',
  locationSuggest: (typed: string, suggestion: string) =>
    `We couldn’t find “${typed}”, so no distances are shown. Did you mean ${suggestion}?`,
  locationSuggestCta: (suggestion: string) => `Search ${suggestion}`,
  placeChoose: (city: string) => `There’s more than one ${city}, so no distances are shown yet. Which one?`,
  placeChooseHintUs: 'Or tap Edit above and add your state or ZIP code.',
  placeChooseHint: 'Or tap Edit above and add your province, state or region.',
  // Checked on the form before searching (Megan, 2026-10-14).
  locNotFoundUs: (typed: string) =>
    `We couldn’t find “${typed}”. Check the ZIP code, or type a city and state, like “Chicago, IL”.`,
  locNotFound: (typed: string) => `We couldn’t find “${typed}”. Check the spelling, or add the province, state or region.`,
  locUseSuggestion: (suggestion: string) => `Use ${suggestion}`,
  locChoose: (city: string) => `There’s more than one ${city}. Which one?`,
  ctUseSuggestion: (option: string) => `Use “${option}”`,
  locSearchAnyway: 'Search anyway, without distances',
  srcCtgov: 'ClinicalTrials.gov',
  srcNci: 'NCI',
  srcIsrctn: 'ISRCTN',
  srcBoth: 'ClinicalTrials.gov + NCI',
  srcLabel: 'Record from',
  provenanceSources: (ctgov: number, nci: number, both: number): string =>
    both > 0
      ? `Live query across ClinicalTrials.gov and the NCI trials registry. ${both} of these appear in both; ${ctgov} came from ClinicalTrials.gov alone and ${nci} from NCI alone.`
      : nci > 0
        ? `Live query across ClinicalTrials.gov and the NCI trials registry. ${ctgov} of these came from ClinicalTrials.gov and ${nci} from NCI.`
        : 'Live multi-tier query across ClinicalTrials.gov, which registers trials worldwide.',
  provenance: 'Live multi-tier query across ClinicalTrials.gov, which registers trials worldwide.',
  localSite: 'Recruiting near you',
  moreBiomarkers: (n: number): string => `+${n} more`,
  localSiteNotYet: 'Near you, not yet recruiting',
  localSiteInvitation: 'Near you, by invitation',
  viewRoute: 'Directions',
  viewRegistry: 'View on registry',
  publicationsLink: (n: number): string =>
    n === 1 ? '1 related publication' : `${n} related publications`,

  savedTitle: 'Your saved searches',
  savedBody:
    'Kept only in this browser. This list is never sent to us or stored on our servers, and running one again works exactly like a new search. Anyone using this browser can see them, so delete them on a shared computer.',
  savedLastRun: (when: string) => `Last run ${when}`,
  savedRun: 'Run again',
  savedDelete: 'Delete',
  savedNeedsAck: 'Please tick the research prototype acknowledgment further down this page, then choose Run again.',
  saveAction: 'Save search',
  saveHint: 'Saved only in this browser. Nothing is sent to us.',
  savedAction: 'Saved',
  savedNote:
    'Saved only in this browser. Nothing is sent to us. Run it again later from the search page to see which trials are new.',
  newSinceLine: (n: number, when: string) =>
    n === 0
      ? `No new trials since you last ran this search on ${when}.`
      : `${n} ${n === 1 ? 'trial is' : 'trials are'} new since you last ran this search on ${when}, marked “New” below.`,
  newBadge: 'New',
  primaryHospital: 'Site',
  contactSite: 'Site contact',
  contactSponsor: 'Study contact',
  travelHelpLbl: 'Travel help',
  travelHelpBody: (programs: string[]) =>
    `At this distance, ${programs.join(', ')} may apply — details below.`,
  staleStatus: (when: string) =>
    `The study team last confirmed this trial is recruiting in ${when}. Registries expect that at least once a year, so call to check it is still enrolling.`,
  criteriaToggle: 'Who can join this study',
  criteriaHide: 'Hide requirements',
  criteriaIntro:
    'Published by the trial team, shown here word for word. Only the trial can decide whether someone qualifies — some requirements need test results or a clinician\u2019s assessment. Bring anything you are unsure about to your care team.',
  criteriaInclusion: 'May be eligible if',
  criteriaExclusion: 'Not eligible if',
  criteriaUnlabelled: 'Requirements',
  criteriaFull: 'Read the full record on ClinicalTrials.gov',

  exclToggle: 'Check these exclusions yourself',
  exclTitle: 'Check this trial’s exclusions',
  exclIntro:
    'These are the trial’s own exclusion criteria, word for word. Marking them here is only to help you and your care team talk about this trial.',
  exclWarnTitle: 'This is not an eligibility decision. ',
  exclWarnBody:
    'Nothing here can tell you whether you qualify. Many exclusions have exceptions, and several need test results or a doctor’s assessment to answer at all. Only the trial team decides. Take anything you mark to your doctor.',
  exclApplies: 'May apply to me',
  exclDoesNotApply: 'Does not apply',
  exclUnsure: 'Not sure',
  exclProgress: (answered: number, total: number) => `${answered} of ${total} answered`,
  exclFlaggedTitle: (n: number) => (n === 1 ? '1 thing to ask about' : `${n} things to ask about`),
  exclFlaggedBody:
    'Bring these to your care team. Something that looks like it applies does not necessarily rule you out — ask before assuming it does.',
  exclClearedTitle: 'Nothing marked to ask about',
  exclClearedBody:
    'This does not mean you qualify. Trials also have requirements that cannot be self-assessed, and only the trial team can confirm eligibility. This is still worth raising with your doctor.',
  exclAskDoctor: 'Ask my doctor about these',
  exclCopyQuestions: 'Copy these questions',
  exclCopied: 'Copied',
  exclReset: 'Clear answers',
  exclCardSummary: (flagged: number, total: number) =>
    `Exclusion self-check: ${flagged} of ${total} to ask about`,
  exclCardCleared: 'Exclusion self-check: nothing marked — still confirm with the trial team',
  exclQHeading: (trial: string) => `Questions about ${trial}`,
  exclQPreamble:
    'These are exclusion criteria from the trial’s registry record that I think may apply to me, or was not sure about. I would like to check them with you.',
  exclQApplies: 'May apply to me:',
  exclQUnsure: 'Not sure:',
  exclQSource: 'Registry record:',

  rationaleTitle: 'Why this appeared',
  screenNotRun: 'The organ safety check could not run because the cancer type was not recognized, so trials for other cancers may appear here.',
  registrySynced: (date: string) => `Registry record last synced ${date}`,
  syntheticNoRegistryLink: 'Synthetic record — no registry link',
  inKindSupport: 'IN-KIND SUPPORT',
  // Shown when the browser couldn't pass App Check: almost always an ad or
  // content blocker, Private Browsing, or strict tracking protection
  // (Connor's own Safari, 2026-10-07). Not "not enabled in this build",
  // which told a real visitor the site was unfinished.
  degradeAppCheckFailed:
    'Your browser blocked a security check we use to protect the AI matching. This is often caused by an ad blocker, a content blocker or Private Browsing. Turning it off for this site and searching again brings back the AI’s explanations.',
  // Preview links can never pass App Check (only the real site is
  // registered), so on a preview that's the honest reason.
  degradePreview: 'Preview links can’t reach the AI, so this is expected here. The live site uses it.',
  degradeRateLimited: 'Today’s AI matching capacity has been reached. Searching again tomorrow brings back the AI’s explanations.',
  degradeTooMany:
    'Several searches came from your network in a short time, so this one skipped the AI step. Nothing is wrong. Wait a few minutes and search again for the AI-written summaries.',
  degradeUpstreamFailure: 'The AI matching service didn’t respond this time. Searching again usually works.',
  degradeNetworkError: 'The AI matching service couldn’t be reached. Check your connection and search again.',
  degradeNotConfigured: 'AI matching isn’t switched on for this copy of the site.',
  showMore: 'Show more trials',

  emptyPoolTitle: 'No trials found',
  emptyPoolBody:
    'The registries returned no open trials matching this profile in your country. This does not mean none exist — try broadening the location, or ask your oncologist about trials outside the registries we search.',
  allDroppedTitle: 'No trials passed screening',
  allDroppedBody: (dropped: number) =>
    `We reviewed ${dropped} possible trial${dropped === 1 ? '' : 's'} and none passed our safety screening. We do not list the ones we removed, because they were removed for being a poor match for this diagnosis.`,
  noneSelectedTitle: 'No close matches',
  noneSelectedBody: (screened: number) =>
    `We found ${screened} open trial${screened === 1 ? '' : 's'} but none matched this profile closely enough to suggest.`,

  grantsTitle: 'Financial assistance',
  grantsSubtitle: 'Programs that help with travel, lodging and other costs, matched to the diagnosis and location.',
  grantsNone: 'No assistance programs matched this profile.',
  grantsUnavailable:
    'The assistance programs could not be loaded, so none could be checked against your profile. This is a fault on our side, not a sign that there are none — try again shortly.',
  grantApply: 'Verify & apply',
  grantVerified: 'Details last checked',
  grantSource: 'source',
  grantDiscontinued: 'This program has closed. ',
  grantCheckFirst: 'Check before applying. ',
  distanceUnverified: 'Requires a minimum travel distance we could not verify — check before applying.',
  distanceMeets: (miles: number, min: number) =>
    `Requires ${min}+ miles of travel; your nearest trial site is about ${Math.round(miles)} miles away.`,
  // Under a mile means the site is in the patient's own city (registry
  // coordinates are city centers; see formatSiteDistance), so don't say
  // "about 0 miles away".
  distanceBelowMeasured: (miles: number, min: number) =>
    miles < 1
      ? `Requires ${min}+ miles of travel, but your nearest trial site is in your city, so you may not qualify.`
      : `Requires ${min}+ miles of travel, but your nearest trial site is about ${Math.round(miles)} miles away, so you may not qualify.`,
  distanceBelow: 'Requires a minimum travel distance; a trial site appears to be local to you, so you may not qualify.',

  localRankerTag: 'Sorted without AI',
  // Follows the reason above, so it says only what is true in every case.
  localRankerBody:
    'The trials below are still matched and safety-checked, but sorted by registry data (biomarker overlap and distance), and their text comes from those fields, not from the AI.',

  missionTitle: 'Why I built TrialGrant Navigator',
  missionSubtitle: 'Removing clinical, geographic and financial barriers to cancer care.',
  missionQuote:
    'There is a moment in almost every family’s life that divides time into "before" and "after."',
  missionBody1:
    'For my family that was my dad’s Stage IV pancreatic cancer diagnosis. What we discovered was that the hardest part was not just facing the illness — it was the navigation: making sense of complex genomic pathology reports, deciphering clinical trial registries, and finding non-profit travel grants so that distance would not decide treatment options.',
  missionBody2:
    'We realized this is an everyday crisis for families worldwide. Even when targeted therapies or trials exist, patients and community oncologists often cannot find them in time, and the cost of travel and lodging creates an unjust barrier to hope.',
  pillarPrecision: 'Precision oncology',
  pillarPrecisionBody: 'Cross-references tumor biomarkers and safety criteria against global registries.',
  pillarGrants: 'Direct travel grants',
  pillarGrantsBody: 'Pairs trials with non-profit travel and lodging programs to offset transit barriers.',
  pillarAccess: 'Universal accessibility',
  pillarAccessBody: 'Drag-and-drop reports, plain-language summaries, and bilingual support.',
  pillarPrivacy: 'Private by design',
  pillarPrivacyBody: 'Your report is read in your browser and never uploaded. Only a short list of clinical fields is sent to search, and none of it is stored.',
  missionPhotoAlt: 'Connor Hankins as a boy in a baseball uniform, standing with his father on a porch',
  missionPhotoCaption: 'Connor and his dad',
  missionSignature: 'Connor Hankins',
  missionClose: 'Continue to navigator',

  close: 'Close',
  required: 'required',

  printAction: 'Print',
  printTitle: 'Clinical trial search summary',
  printDisclaimer:
    'Produced by TrialGrant Navigator, a research tool. This is NOT medical advice and NOT a determination that you qualify for anything listed. Every study below must be checked with your oncologist or the study team before acting on it.',
  printProfile: 'The details this search used',
  printNotStated: 'Not stated',
  printGeneratedOn: (date: string) => `Generated ${date}. Trial information can change daily — reconfirm before acting.`,
  printTrials: (n: number) => `Studies found (${n})`,
  printNoTrials: 'No studies passed screening for this profile.',
  printGrants: (n: number) => `Financial assistance programs (${n})`,
  printDistanceUnverified: 'Has a minimum travel-distance requirement that was not verified.',
  printQuestions: 'Questions to ask',
  printQuestionsIntro:
    'These are drawn from what this search actually returned. They are questions, not recommendations — the tool cannot tell whether any study is right for you.',
  printFooter:
    'Trial data from ClinicalTrials.gov and the NCI trials registry. TrialGrant Navigator is not affiliated with any registry, hospital, or study sponsor, and does not provide medical advice.',

  draftClinician: 'Draft a message to my doctor',
  draftGrant: 'Draft an inquiry',
  draftClinicianTitle: 'Draft message to your care team',
  draftGrantTitle: 'Draft inquiry to this program',
  draftSubtitle: 'A starting point you can edit. You send it yourself — nothing is sent for you.',
  draftLoading: 'Drafting…',
  draftReviewTitle: 'Read this before sending',
  draftReviewBody:
    'Fill in anything in [square brackets] and change whatever does not sound like you. This draft does not claim you are eligible — that is for the person you are writing to decide.',
  draftSubject: 'Subject',
  draftBody: 'Message',
  draftCopy: 'Copy',
  draftCopied: 'Copied',
  draftOpenMail: 'Open in email',
  draftFailedTitle: 'Could not draft a message',
  draftFailedBody: 'The drafting service did not respond. You can still contact them directly using the details on the listing.',
  draftFailedRateLimited: 'We have reached today’s capacity for drafting. Please try again tomorrow.',
};

const es: typeof en = {
  brand: 'TrialGrant Navigator',
  tagline: 'Prototipo de investigación gratuito — buscador de ensayos clínicos y asistencia financiera.',

  syntheticTag: 'Datos sintéticos',
  syntheticGrantsBody:
    'Algunos programas de ayuda que figuran abajo son registros de prueba inventados: sus organizaciones, importes y enlaces no existen. Considere cada programa como no verificado hasta comprobarlo directamente. Los ensayos clínicos de arriba son registros en vivo de ClinicalTrials.gov y del registro de ensayos del NCI.',
  disclaimerShort: 'Solo informativo, no es consejo médico.',
  disclaimerLink: 'Aviso completo',
  disclaimerLabel: 'Aviso',
  scrubbedLabel: 'Su informe sin datos identificativos',
  hiwCompareFeature: 'Característica',

  builtByTitle: 'Quién ha creado esto',
  builtByBody:
    'TrialGrant Navigator fue creado por Connor Hankins, tras un diagnóstico familiar que dejó claro lo difícil que es encontrar ensayos y resolver los desplazamientos, incluso cuando el ensayo adecuado existe. Es independiente, sin ánimo de lucro y gratuito.',
  builtByContact: 'Preguntas o correcciones:',
  contactEmail: 'trialgrantnavigator@gmail.com',
  footerBuiltBy: 'Creado por Connor Hankins. Independiente y sin fines comerciales.',
  footerContact: 'Contacto',
  footerDataCredit: 'Datos de ensayos de ClinicalTrials.gov y el NCI. Ubicaciones de',
  footerNotAffiliated: 'Sin vínculo con ningún registro, hospital ni institución.',
  footerPrivacy: 'Privacidad y condiciones',
  footerPros: '¿Lo usa con pacientes?',
  ppTitle: 'Privacidad y condiciones',
  ppLede:
    'Qué ocurre con su información cuando usa TrialGrant Navigator y las condiciones de uso de este prototipo de investigación gratuito, en lenguaje sencillo.',
  ppUpdated: 'Última actualización: 7 de octubre de 2026',
  ppShortTitle: 'En resumen',
  ppShortList: [
    'Su informe de patología se lee y se anonimiza en su propio navegador. El informe nunca se sube ni se almacena.',
    'Para buscar, se envía una breve lista de datos clínicos a ClinicalTrials.gov, al registro de ensayos del NCI y a un modelo de IA. Nunca incluye su nombre, fecha de nacimiento, números de historia ni datos de contacto.',
    'No hay cuentas, publicidad ni herramientas de análisis o seguimiento.',
    'Nada de lo que introduce en la búsqueda se almacena en nuestros servidores.',
  ],
  ppSentTitle: 'Qué se envía y a quién',
  ppSentList: [
    ['ClinicalTrials.gov (Biblioteca Nacional de Medicina de EE. UU.)', 'Su tipo de cáncer, biomarcadores, país y la ciudad o código postal que introdujo (como las coordenadas de ese lugar cuando la aplicación puede calcularlas en su dispositivo), para buscar en el registro. Se envía directamente desde su navegador; se aplica la política de privacidad del registro.'],
    ['Nuestro servidor en Google Cloud y Vertex AI de Google (Gemini)', 'Edad, sexo, tipo de cáncer, estadio, biomarcadores, tratamiento previo, país y ubicación tal como se introdujo, junto con los ensayos encontrados, para ordenarlos y redactar los resúmenes. Si redacta un mensaje, los mismos datos clínicos más el ensayo o programa y las preguntas sobre exclusiones que decida incluir. No almacenamos nada de esto. Google Cloud lo procesa según sus propias condiciones.'],
    ['El registro de ensayos del NCI (Instituto Nacional del Cáncer de EE. UU.)', 'Su tipo de cáncer, para buscar en su registro. A diferencia de ClinicalTrials.gov, esta consulta pasa por nuestro servidor en lugar de ir directamente desde su navegador, porque la clave de acceso debe permanecer en nuestro lado. No la almacenamos.'],
    ['Europe PMC (Instituto Europeo de Bioinformática)', 'El identificador público de registro de un ensayo que se le muestra, para comprobar si existe literatura publicada que lo mencione. Se envía directamente desde su navegador, nunca con datos de su perfil clínico.'],
    ['Google reCAPTCHA', 'Mantiene el tráfico automatizado fuera del servicio recopilando información sobre su navegador y dispositivo.'],
    ['Google Maps, solo si pulsa Cómo llegar', 'La ubicación que introdujo y la dirección del centro del ensayo, para mostrar la ruta.'],
    ['Nosotros, solo si nos escribe', 'Lo que decida escribir. Por favor, no incluya nombres, fechas de nacimiento ni otros datos identificativos.'],
  ] as Array<[string, string]>,
  ppRecaptcha: 'Este sitio está protegido por reCAPTCHA y se aplican la {privacy} y las {terms} de Google.',
  ppGooglePrivacy: 'Política de Privacidad',
  ppGoogleTerms: 'Condiciones del Servicio',
  ppKeptTitle: 'Qué se conserva',
  ppKeptIntro: 'En nuestros servidores, tres cosas, ninguna con su informe ni nada extraído de él (los comentarios de quienes invitamos a la beta son la única excepción, más abajo):',
  ppKeptLocalTitle: 'En su propio navegador',
  ppKeptLocal: [
    'Las búsquedas guardadas, solo si decide guardar una: los datos clínicos que introdujo y los identificadores de los ensayos mostrados. Nunca salen de su dispositivo y puede borrarlas desde la página de búsqueda.',
    'Un token de corta duración de la comprobación antiabuso.',
  ],
  ppNeverTitle: 'Lo que nunca hacemos',
  ppNeverList: [
    'Vender, alquilar o compartir su información con fines publicitarios.',
    'Almacenar su informe de patología o su perfil clínico.',
    'Usar lo que introduce para entrenar modelos de IA.',
    'Pedirle que cree una cuenta.',
  ],
  ppChildrenTitle: 'Menores',
  ppChildrenBody:
    'Este servicio es para adultos de 18 años o más. No busca para menores de 18 años: si se introduce una edad menor, se muestra dónde encontrar ensayos infantiles y no se envía nada. Los ensayos que busca son sobre todo estudios de oncología de adultos. Un padre o una madre que busque un ensayo para su hijo debería hacerlo a través de su hospital.',
  ppTermsTitle: 'Condiciones de uso',
  ppTermsList: [
    'TrialGrant Navigator es un prototipo de investigación, solo con fines informativos. No ofrece consejo, diagnóstico ni tratamiento médico, y no es un producto sanitario.',
    'No puede decirle si es elegible para un ensayo o programa de ayuda. Solo el equipo del ensayo o el programa puede decidirlo. Comente lo que encuentre con su equipo médico.',
    'La información sobre ensayos y ayudas procede de fuentes públicas y puede estar incompleta, desactualizada o ser incorrecta. Confirme siempre los detalles directamente con el ensayo o programa.',
    'El servicio se ofrece gratis y «tal cual», sin garantías de ningún tipo. En la medida en que la ley lo permita, sus creadores no son responsables de las decisiones tomadas con él.',
    'Por favor, no haga un uso indebido del servicio, por ejemplo sobrecargándolo con solicitudes automatizadas.',
    'TrialGrant Navigator es independiente. No está afiliado ni respaldado por ClinicalTrials.gov, ningún hospital, promotor de ensayos ni programa de ayuda.',
  ],
  ppOperatorTitle: 'Quién lo gestiona',
  ppOperatorBody: 'TrialGrant Navigator está gestionado por TrialGrant Navigator LLC, una sociedad de responsabilidad limitada de Illinois (Estados Unidos).',
  ppContactTitle: 'Preguntas y solicitudes',
  ppContactBody:
    'Escríbanos cuando quiera. Como no almacenamos sus búsquedas ni nada vinculado a usted, normalmente no hay nada suyo que borrar; los registros técnicos caducan solos a los 30 días.',
  ppChangesTitle: 'Cambios',
  ppChangesBody: 'Si esta página cambia, también cambiará la fecha que aparece arriba.',
  fabLabel: 'Contacto y comentarios',
  fabTitle: 'Escríbanos',
  fabBody:
    'Una pregunta, una corrección, una idea o un resultado que parecía incorrecto: cada mensaje llega directamente a Connor y ayuda a decidir qué mejorar.',
  fabSubject: 'TrialGrant Navigator',
  fabTemplate:
    'Su pregunta o comentario:\n\n\n\nSi algún resultado parecía incorrecto, el identificador del ensayo (p. ej. NCT01234567) nos ayuda a encontrarlo.\n\n(Por favor, no incluya nombres, fechas de nacimiento ni otros datos identificativos.)',
  fabPrivacy: 'Por favor, no incluya nombres, fechas de nacimiento ni otros datos identificativos.',
  fabEmailUs: 'Escribirnos',
  fabCopy: 'Copiar dirección',
  fabCopied: 'Copiada',


  navPatient: 'Buscar',
  navPatientShort: 'Buscar',
  navMission: 'Misión',
  navHow: 'Cómo funciona',
  navHowShort: 'Método',

  promiseTitle: 'Siempre 100% gratuito para pacientes y familias',
  promiseBody:
    'TrialGrant Navigator nació de una experiencia familiar y seguirá siendo completamente gratuito y abierto. El cáncer ya es una carga emocional, clínica y financiera abrumadora. Nunca habrá suscripciones, muros de pago ni niveles premium.',

  firstPassTitle: 'Un primer paso, no un sustituto de su equipo médico',
  firstPassBody:
    'Esta herramienta muestra posibilidades por las que vale la pena preguntar. No puede evaluar si usted es elegible y no sustituye a su oncólogo ni a un navegador de pacientes.',

  privacyTitle: 'Orientación clínica y privacidad 100% en su navegador',
  privacyBody:
    'Los datos identificativos se eliminan en su navegador antes de enviar nada. Su informe nunca se sube ni se almacena.',

  profileTitle: 'Perfil clínico',
  profileSubtitle: 'Cuéntenos lo que sepa. El tipo de cáncer, la edad y la ubicación es todo lo que necesitamos.',

  assurePrivacy: 'Privado por diseño',
  assurePrivacySub: 'Los datos identificativos se eliminan en su navegador. Su informe nunca se sube.',
  assureFirstPass: 'Un primer paso',
  assureFirstPassSub: 'Muestra ensayos por los que preguntar. No puede juzgar si usted es elegible.',
  assureFree: 'Gratis, siempre',
  assureFreeSub: 'Sin cuentas, sin muros de pago, sin anuncios: para pacientes y familias.',
  assureMore: 'Qué significa cada una',
  assureHide: 'Ocultar detalles',
  introTitle: 'Creado tras un diagnóstico en la familia',
  introBody1:
    'TrialGrant Navigator nació de **la experiencia de una familia** y de lo difícil que resulta encontrar un ensayo clínico, incluso cuando el adecuado existe. Los registros están escritos para investigadores, los criterios de elegibilidad son densos y el coste del viaje deja fuera a personas que sí podrían participar. Y encontrar un ensayo resultó ser solo la mitad del camino: una vez encontrado, la logística y la carga financiera de llegar hasta él fueron una lucha aparte. Nuestro objetivo es **acercar ensayos que pueden cambiar una vida** y unirlos a los programas que ayudan con el viaje y el alojamiento.',
  introBody2:
    'Es **gratuito y siempre lo será**: sin cuentas, sin muros de pago, sin anuncios, sin acuerdos comerciales. Su informe de patología se anonimiza en su propio navegador y **nunca se sube**, y no se almacena nada de su búsqueda en nuestros servidores. Es **un primer paso para llevar a su oncólogo**, no consejo médico, y no puede decirle si usted es elegible.',
  heroTitle: 'El ensayo adecuado puede existir y aun así parecer inalcanzable.',
  heroBody1:
    'Lo aprendí cuando el cáncer llegó a mi familia. Encontrar un ensayo era solo la mitad del camino. Llegar hasta él fue una lucha aparte.',
  heroBody2:
    'Por eso creé la herramienta que nos habría gustado tener: **una forma gratuita y privada de encontrar ensayos sobre el cáncer para los que podría cumplir los requisitos, y ayudas para llegar hasta ellos.**',
  heroSignature: 'Connor',
  heroSignatureRole: 'Fundador de TrialGrant Navigator',
  heroCtaSearch: 'Buscar gratis',
  heroCtaStory: 'Nuestra historia',
  proofFreeTitle: 'Gratis, independientes',
  proofFreeBody: 'Sin cuenta, sin anuncios, sin vínculos comerciales.',
  proofFreeTitleLong: 'Gratis e independientes',
  proofFreeBodyLong:
    'Sin cuenta, sin anuncios, sin muros de pago. Sin afiliación con ClinicalTrials.gov, el NCI ni ningún hospital, empresa farmacéutica o patrocinador de ensayos, y nadie paga para que se muestre un ensayo.',
  proofOpenTitle: 'Código abierto',
  proofOpenBody: 'Las reglas de búsqueda y de seguridad están publicadas para que cualquiera pueda revisarlas.',
  sourceCodeLink: 'Ver el código',
  proofPrivateTitle: 'Privado por diseño',
  proofPrivateBody: 'Su informe se anonimiza en su navegador y nunca se sube.',
  proofRegistriesTitle: 'Ensayos filtrados',
  proofRegistriesBody: 'En vivo desde ClinicalTrials.gov y el NCI, cada uno revisado por tipo de cáncer, biomarcadores y estadio.',
  watchLink: 'Vea un recorrido breve',
  proofGrantsTitle: (n: number) => `${n} programas de ayuda`,
  proofGrantsBody: 'Ayuda verificada a mano para el viaje, el alojamiento y otros gastos, con una consulta redactada lista para enviar.',
  watchTitle: 'Vea el recorrido',
  needTitle: 'Lo que necesitará:',
  needBody: 'un informe de patología (o su diagnóstico y los biomarcadores que conozca) y su ciudad o código postal.',

  diffEyebrow: 'Algunas cosas sobre cómo funciona esto',
  diffFilterTitle: 'Una lista filtrada, no un directorio',
  diffFilterBody:
    'Cada resultado ya pasó por un filtro de **órgano, biomarcador, estadio y seguridad** antes de que lo vea. Los ensayos que claramente no encajan se descartan antes de llegar a su pantalla.',
  diffRegistryTitle: '2 registros de ensayos en vivo, más investigación vinculada',
  diffRegistryBody:
    'Cada búsqueda consulta en vivo **ClinicalTrials.gov** y el registro de ensayos del **NCI**, revisa **Europe PMC** en busca de investigación publicada que mencione cada ensayo, y añade una colección verificada a mano de ensayos internacionales, empezando por **Irlanda**.',
  diffGrantsTitle: (n: number) => `${n} programas de viaje y alojamiento verificados`,
  diffGrantsBody:
    'Cada coincidencia se combina con programas reales, **verificados a mano**, de ayuda para viaje y alojamiento en esa ubicación, no con una lista genérica nacional.',
  diffOpenTitle: 'Lógica de seguridad de código abierto',
  diffOpenBody:
    'El algoritmo de coincidencia y los **filtros de seguridad** que examinan cada ensayo están publicados como código abierto, para que cualquiera pueda comprobar cómo se hace una coincidencia en lugar de confiar en nuestra palabra.',
  statEyebrow: 'Por qué importa esto',
  statHeadline:
    'La mayoría de los pacientes con cáncer **nunca tienen un ensayo disponible** donde reciben tratamiento, y las familias con ingresos menores a $50,000 tienen **alrededor de un tercio menos** de probabilidades de participar en uno.',
  statBody:
    '**TrialGrant Navigator ayuda con ambas partes**: encontrar ensayos más allá de su hospital, y financiar el viaje para llegar.',
  statClip1Journal: 'JNCI, marzo de 2019',
  statClip1Headline: 'Sin ensayo disponible para el 55.6% de los pacientes en su propio centro',
  statClip1Byline: 'Unger, Vaidya, Hershman, Minasian, Fleury — metanálisis de barreras a la participación en ensayos oncológicos',
  statClip1Url: 'https://academic.oup.com/jnci/article/111/3/245/5307078',
  statClip1UrlLabel: 'doi.org/10.1093/jnci/djy221',
  statClip2Journal: 'JAMA Oncology, 2015',
  statClip2Headline: 'Ingresos menores a $50,000 significaron 32% menos probabilidades de inscribirse',
  statClip2Byline: 'Unger, Gralow, Albain, Ramsey, Hershman — encuesta prospectiva de pacientes recién diagnosticados',
  statClip2Url: 'https://jamanetwork.com/journals/jamaoncology/fullarticle/2457394',
  statClip2UrlLabel: 'doi.org/10.1001/jamaoncol.2015.3924',

  pasteLabel: 'Pegue un informe, o describa la situación con sus propias palabras',
  pastePlaceholder:
    'Pegue aquí un informe de patología, o simplemente escriba lo que sepa, por ejemplo: mi madre tiene cáncer de páncreas en estadio 4, tiene 67 años, sus análisis mostraron KRAS G12D y ha recibido FOLFIRINOX.',
  requiredTitle: 'Lo que necesitamos',
  requiredBody: 'Tres cosas: qué cáncer es, la edad del paciente y dónde se encuentra.',
  optionalTitle: 'Datos opcionales',
  optionalBody: 'Cada uno de estos afina la búsqueda, y puede omitir cualquiera.',
  requiredMark: 'Obligatorio',
  pasteHelp:
    'No necesita un informe para empezar. Con una o dos frases basta, y puede corregir abajo cualquier dato.',
  phBiomarkers: 'p. ej. KRAS G12D, TP53',
  phPriorTreatments: 'p. ej. FOLFIRINOX, gemcitabina',
  phLocation: 'p. ej. Springfield, IL o 62701',
  phLocationIntl: 'Su ciudad o localidad',
  scrubCta: 'Anonimizar y extraer',
  scrubDoneCta: 'Ya anonimizado y extraído — volver a ejecutar',
  clearCta: 'Borrar',

  scrubCompleteTitle: 'Anonimización completa (100% en el navegador)',
  scrubNothingTitle: 'Informe reconocido — no se encontraron identificadores',
  scrubUnknownTitle: 'Formato de informe no reconocido',
  scrubUnknownBody:
    'No hemos podido identificar con seguridad este formato, así que no podemos confirmar que se hayan eliminado los datos identificativos. Revise el texto usted mismo y borre cualquier dato personal antes de continuar.',
  scrubDescriptionTitle: 'Esto parece una descripción suya, no un informe.',
  scrubDescriptionBody:
    ' Si escribió un nombre, una dirección u otro dato que pueda identificar a alguien, bórrelo antes de buscar.',
  scrubRedacted: 'Eliminado',
  scrubRetained: 'Conservado para la búsqueda',
  scrubRetainedList: 'Edad, sexo, tipo de cáncer, estadio, biomarcadores, tratamiento previo',
  scrubLocal: 'Procesado localmente en su navegador — nada se sube ni se guarda.',
  scrubNothingBody:
    'Parece un informe de patología, pero no se encontraron campos identificativos que eliminar. Si esperaba encontrarlos, revise el texto antes de continuar.',

  fieldRelationship: 'Relación',
  relSelf: 'Yo (paciente)',
  relCaregiver: 'Cuidador/a',
  relFamily: 'Familiar',
  relClinician: 'Profesional clínico',
  fieldAge: 'Edad del paciente',
  ageNeeded: 'Introduzca la edad del paciente para buscar. Esta herramienta es para adultos de 18 años o más.',
  minorTitle: 'Esta herramienta es para adultos de 18 años o más.',
  minorBody: 'Los ensayos de cáncer infantil se realizan sobre todo en hospitales pediátricos y a través del Children’s Oncology Group, y el equipo médico del niño es la mejor vía para acceder a ellos, por eso esta herramienta no busca para menores de 18 años.',
  minorCog: 'Children’s Oncology Group',
  minorPrograms: 'Programas que ayudan con el viaje y el alojamiento a las familias de niños con cáncer:',
  fieldSex: 'Sexo biológico',
  sexFemale: 'Femenino',
  sexMale: 'Masculino',
  sexIntersex: 'Intersexual',
  fieldCancerType: 'Tipo de cáncer',
  fieldStage: 'Estadio',
  stageUnknown: 'No estoy seguro / no indicado',
  fieldBiomarkers: 'Biomarcadores',
  fieldPriorLines: 'Líneas de tratamiento previas',
  fieldPriorTreatments: 'Qué tratamientos (si los hubo)',
  priorHelp:
    'Muchos ensayos solo aceptan a pacientes sin tratamiento previo, o que ya han probado uno. Si lo deja en blanco no podemos filtrar por este criterio.',
  priorUnknown: 'No estoy seguro / prefiero no decirlo',
  priorNone: '0: ningún tratamiento previo',
  healthNote: (found: string): string =>
    `Leído de su texto: ${found}. Se usa solo en este navegador para omitir ensayos que lo excluyen, y nunca se envía a ningún sitio.`,
  healthEf: (percent: number): string => `fracción de eyección ${percent}%`,
  healthRemove: 'Quitar',
  healthCoverageNote: {
    none: 'No se comprobaron el VIH ni la función cardíaca porque no se mencionó ninguno. Otras afecciones nunca se comprueban. Pregunte a cada equipo del estudio por lo que le corresponda.',
    hiv: 'Se omitieron los ensayos que excluyen claramente el VIH. No se comprobaron la función cardíaca ni otras afecciones, así que pregunte a cada equipo del estudio.',
    heart: 'Se omitieron los ensayos con un límite de función cardíaca por debajo del cual usted se encuentra. No se comprobaron el VIH ni otras afecciones, así que pregunte a cada equipo del estudio.',
    both: 'Se omitieron los ensayos que excluyen claramente el VIH o con un límite de función cardíaca por debajo del cual usted se encuentra. No se comprobaron otras afecciones, así que pregunte a cada equipo del estudio.',
  },
  healthAddLink: {
    none: 'Añada a su descripción la función cardíaca (FEVI %) o el VIH',
    hiv: 'Añada a su descripción la función cardíaca (FEVI %)',
    heart: 'Añada el VIH a su descripción',
  },
  priorThreeOrMore: '3 o más',
  stageNames: {
    'Stage I': 'Estadio I',
    'Stage II': 'Estadio II',
    'Stage III': 'Estadio III',
    'Stage IV': 'Estadio IV (avanzado)',
    'Not applicable': 'No aplica',
  },
  countryNames: {
    'United States': 'Estados Unidos',
    Ireland: 'Irlanda',
    'United Kingdom': 'Reino Unido',
    Australia: 'Australia',
    'New Zealand': 'Nueva Zelanda',
    Germany: 'Alemania',
    France: 'Francia',
    Spain: 'España',
    Italy: 'Italia',
    Netherlands: 'Países Bajos',
    Canada: 'Canadá',
  },

  impactLoading: 'Cargando…',
  impactTitle: 'Impacto hasta ahora',
  impactSubtitle: 'Totales anónimos acumulados. No se registra ninguna búsqueda ni ninguna persona de forma individual.',
  impactEmpty: 'Todavía no se ha completado ninguna búsqueda. Los números aparecerán aquí cuando la herramienta empiece a usarse.',
  impactVisits: 'visitas al sitio',
  impactFeedbackAnswer: 'Respuesta',
  impactFeedbackTitle: 'Opiniones desde la página de resultados',
  impactFeedbackResponses: (n: number) => `${n} ${n === 1 ? 'respuesta' : 'respuestas'}`,
  impactFeedbackByRole: 'Según quién busca',
  fbTitle: '¿Le ha sido útil?',
  fbIntro: 'Unos toques, todos opcionales. Solo se guardan los totales, nada sobre usted ni su búsqueda.',
  fbQuestion: {
    helpful: 'Comparado con otras formas en que ha buscado ensayos, esto ha sido…',
    role: '¿Para quién busca?',
    plan: '¿Encontró un ensayo sobre el que piensa preguntar a un médico?',
    travel: '¿Le fue útil la ayuda de viaje?',
  },
  fbAnswer: {
    helpful: { more: 'Más útil', same: 'Más o menos igual', less: 'Menos útil', first: 'Es la primera vez que busco' },
    role: { self: 'Para mí', family: 'Para un familiar o amigo', professional: 'Para un paciente (soy navegador o clínico)' },
    plan: { yes: 'Sí', maybe: 'Quizá', no: 'No' },
    travel: { yes: 'Sí', not_needed: 'No la necesitaba', no: 'No', not_looked: 'No la miré' },
  },
  fbSend: 'Enviar',
  fbThanks: 'Gracias. Si quiere contarnos más, use Contacto y opiniones en la esquina.',
  impactSessions: 'búsquedas completadas',
  impactTrials: 'ensayos mostrados',
  impactGrants: 'programas de ayuda mostrados',
  impactByCancer: 'Por grupo de cáncer',
  impactByCountry: 'Por país',
  impactPrivacyTitle: 'Cómo funcionan estas cifras',
  impactPrivacyBody: (threshold: number) =>
    `Son solo totales acumulados: no hay ningún registro de búsquedas individuales detrás de ellos ni forma de extraer una. Los desgloses por debajo de ${threshold} se muestran como un rango y no como una cifra exacta, porque un diagnóstico poco frecuente en un país pequeño podría identificar a alguien aunque no haya ningún nombre.`,
  fieldCountry: 'País',
  countryUsOnly: 'Por ahora, el sitio cubre ensayos en Estados Unidos.',
  countryNotCovered: (country: string) =>
    `Su texto menciona ${country}. Por ahora, el sitio solo cubre ensayos en Estados Unidos, así que no incluye ensayos en ${country}.`,
  fieldLocationUs: 'Ciudad y estado, o código postal',
  fieldLocation: 'Ciudad o localidad',
  locationHelp: 'Se envía con su búsqueda a los registros de ensayos y a nuestro servicio de emparejamiento con IA, y no se guarda.',

  extractedBadge: 'De su informe',
  notExtracted: 'No encontrado — introdúzcalo',
  confirmCancerType: 'Confirme el tipo de cáncer antes de buscar. La búsqueda se ancla a este dato.',

  travelTitle: '¿Hasta dónde puede viajar?',
  travelWilling: 'Podría viajar con ayuda',
  travelWillingBody: 'Centros de todo el país, con programas de ayuda al viaje.',
  travelLocal: 'Solo cerca de casa',
  travelLocalBody: 'Solo centros cerca de donde ya se encuentra.',

  ackTitle: 'Antes de buscar',
  ackBody:
    'Entiendo que TrialGrant Navigator es un prototipo experimental de investigación. No proporciona consejo médico, diagnóstico ni recomendaciones clínicas. Toda elegibilidad y programa de ayuda debe revisarse con un oncólogo o profesional sanitario cualificado.',
  ackConsent:
    'Consiento también que los datos clínicos que he introducido — que son datos de salud — se envíen al registro de ensayos y al modelo de IA para realizar esta búsqueda, según se describe en el aviso de privacidad. No se almacenan, y puedo dejar de hacerlo en cualquier momento no realizando búsquedas.',
  ackConsentLink: 'Ver qué se envía y a quién',

  searchCta: 'Buscar ensayos y ayudas',
  searchAgain: 'Empezar otra búsqueda',

  hiwTitle: 'Cómo funciona el emparejamiento',
  hiwLede: 'El método del emparejamiento y las comprobaciones que lo rodean: cada paso que realiza el servicio, qué información sale de su dispositivo y qué no se comprueba.',
  hiwOnDevice: 'En su dispositivo',
  hiwD1Title: 'Se introduce el informe',
  hiwD1Body: 'Pegado, escrito o abierto desde un PDF, una foto o un archivo de texto.',
  hiwD2Title: 'Se leen los datos y se eliminan los identificadores',
  hiwD2Body: 'El formulario se rellena para que usted lo revise y corrija.',
  hiwBoundaryNote: 'solo se transmiten campos clínicos anonimizados',
  hiwD3Title: 'Búsqueda en el registro',
  hiwD3Body: 'Hasta cinco consultas a ClinicalTrials.gov y una al NCI.',
  hiwD4Title: 'Se apartan los que claramente no encajan',
  hiwD4Body: 'No son de tratamiento, edad o sexo distintos, o sin centro en su país.',
  hiwD5Title: 'Preselección puntuada',
  hiwD5Body: 'Cada ensayo restante se puntúa en su navegador; pasan los 40 mejores.',
  hiwD6Title: 'Ordenación y resúmenes con IA',
  hiwD6Body: 'La IA solo ve esos 40 y los campos del formulario, nunca su informe.',
  hiwD7Title: 'Filtros de seguridad',
  hiwD7Body: (n: number) => `${n} comprobaciones en código, tras la respuesta de la IA.`,
  hiwD8Title: 'Resultados y ayuda para viajes',
  hiwD8Body: 'Con el recuento de lo descartado y los programas de ayuda que encajan.',
  hiwD9Title: 'Redactar un mensaje',
  hiwD9Body: 'Opcional. Para su médico o para un programa de ayudas.',
  hiwDiagramFoot: 'El texto del informe no se transmite.',
  hiwDiagramAlt: (n: number) =>
    `Diagrama del proceso. En su dispositivo: se introduce un informe, sus datos clínicos se pasan al formulario para que usted los revise y se eliminan los identificadores. Solo se transmiten campos clínicos anonimizados. El servicio realiza hasta cinco consultas a ClinicalTrials.gov y una al registro del NCI, aparta los estudios que no son una opción para usted o que no superan las comprobaciones de seguridad, puntúa el resto y conserva los 40 mejores, envía esos 40 a un modelo de IA que los ordena y redacta los resúmenes, vuelve a aplicar las ${n} comprobaciones de seguridad en código y muestra los resultados con los programas de ayuda que encajan. Después, opcionalmente, puede pedir que se redacte un mensaje para su médico o para un programa de ayudas.`,

  hiwPrivacyTitle: '1. Su informe se anonimiza en su dispositivo',
  hiwPrivacyBody:
    'La anonimización se ejecuta en su navegador antes de cualquier petición de red. El texto del informe no se transmite. Lo que se envía es una breve lista de campos clínicos, usada para consultar el registro.',
  hiwStaysTitle: 'No se transmite',
  hiwStaysList: [
    'El texto del informe',
    'Nombre del paciente',
    'Fecha de nacimiento',
    'Números de historia clínica y de hospital',
    'Identificadores sanitarios nacionales',
    'Nombres de médicos y patólogos',
    'Identificadores de muestras',
    'Direcciones, teléfonos, correo electrónico',
  ],
  hiwSentTitle: 'Se transmite, para buscar',
  hiwSentList: [
    'Edad',
    'Sexo biológico',
    'Tipo de cáncer',
    'Estadio',
    'Biomarcadores',
    'País',
    'Ciudad o código postal, tal como se indicó',
    'Líneas de tratamiento previas',
    'Tratamientos previos, si se indicaron',
  ],
  hiwPrivacyNote:
    'Este es el conjunto completo de campos de la petición.',

  hiwStoredTitle: '2. Qué se registra',
  hiwStoredBody:
    'En nuestros servidores se conservan tres cosas. Ninguna contiene su informe ni nada extraído de él.',
  hiwStoredList: [
    'Recuentos agregados: cuántas veces se ha visitado el sitio, las respuestas a las preguntas opcionales de opinión de la página de resultados (solo con toques, sin texto) y, una vez mostrados los resultados, el grupo general de cáncer, el país y cuántos ensayos y programas de ayuda se mostraron. Son totales acumulados y no se vinculan a una visita ni a una búsqueda concreta; no se usa ninguna cookie ni identificador. Se publican en la página de transparencia.',
    'Una forma cifrada e irreversible de su dirección de red, usada para limitar el uso abusivo automatizado del servicio y eliminada automáticamente, normalmente en un día. No puede revertirse para identificarle.',
    'Registros técnicos estándar que guarda nuestro proveedor de alojamiento, Google Cloud, durante 30 días: la hora, su dirección de red (IP), el tipo de navegador y la página de procedencia. Si algo falla en la página, también guardan una breve nota del error: el mensaje sin enlaces, números ni texto entre comillas, la página y el tipo de navegador, nunca nada de lo que usted haya escrito. Solo se usan por seguridad y para resolver problemas.',
  ],

  hiwStoredLocal:
    'Si decide guardar una búsqueda, se conserva solo en su propio navegador: los campos clínicos que introdujo y los identificadores de los ensayos mostrados, para poder repetirla y marcar los ensayos nuevos. Nunca se nos envía, y puede borrarla en cualquier momento desde la página de búsqueda.',

  hiwRetrievalTitle: '3. Hasta cinco búsquedas en el registro',
  hiwRetrievalBody:
    'El servicio lanza hasta cinco consultas independientes contra ClinicalTrials.gov y una contra el registro de ensayos del NCI, y combina los resultados, de modo que un ensayo encontrado por varias consultas o registros aparece una sola vez. ClinicalTrials.gov registra ensayos de todo el mundo; el NCI cubre ensayos oncológicos de EE. UU. Cuando un ensayo figura en ambos, se muestra el registro de ClinicalTrials.gov — su estado y su lista de centros son más actuales — y el del NCI se usa para completar las coordenadas que falten. En la práctica se solapan mucho, por lo que el NCI corrobora más que añade.',
  hiwTiers: [
    ['Cerca de usted', 'Su diagnóstico y biomarcadores en centros que reclutan a menos de 60 millas de la ubicación indicada. No se ejecuta si no se indicó ninguna.'],
    ['Cerca de usted, cualquier biomarcador', 'Todos los ensayos abiertos para su diagnóstico a menos de 60 millas, nombren o no sus biomarcadores. Se ejecuta solo si se indicó un biomarcador.'],
    ['A nivel nacional', 'Su diagnóstico y biomarcadores en todo su país.'],
    ['Indicación metastásica', 'Una búsqueda más amplia para enfermedad avanzada, que los registros suelen recoger con otra terminología.'],
    ['Biomarcador pan-tumoral', 'Ensayos cesta que reclutan por mutación y no por órgano. Se ejecuta solo si se indicó un biomarcador.'],
  ],
  hiwRetrievalNote:
    'Solo se obtienen estudios en reclutamiento, pendientes de reclutar o con reclutamiento por invitación. Los estudios cerrados o finalizados se excluyen. Las distancias hasta los centros se calculan en su dispositivo, con tablas de códigos postales y localidades de EE. UU. incluidas en la aplicación: su ubicación no se envía a ningún servicio de mapas. Para las búsquedas cerca de usted, ClinicalTrials.gov recibe las coordenadas de la ciudad o código postal indicados, obtenidas de esas tablas.',
  hiwSetAsideBody:
    'Antes de puntuar nada, se apartan los estudios que no son una opción para usted: estudios cuyo objetivo principal no es el tratamiento (por ejemplo, de cribado, de cuidados de apoyo u observacionales), estudios fuera de su edad o sexo, estudios sin ningún centro abierto en su país y estudios de otro cáncer. Un ensayo cesta que incluye varios cánceres se mantiene cuando nombra el suyo. También se apartan aquí los ensayos que no superan alguna de las comprobaciones de seguridad de la sección 5, para que no ocupen un lugar en la preselección.',

  hiwModelTitle: '4. Cómo se preselecciona, ordena y describe',
  hiwShortlistBody:
    'Una búsqueda puede devolver varios cientos de ensayos, y solo 40 caben en una consulta al modelo. Por eso el servicio puntúa cada ensayo restante y conserva los 40 mejores. Esta puntuación es código corriente que se ejecuta en su navegador, no un modelo, y determina qué ensayos puede llegar a considerar el modelo: nada por debajo del corte llega a verlo. La puntuación premia:',
  hiwScoreList: [
    ['Un biomarcador coincidente', 'La señal más fuerte. Un ensayo que nombra su variante exacta, como KRAS G12D, puntúa por encima de otro que solo nombra el gen, ya que el gen por sí solo abarca también variantes que usted no tiene.'],
    ['Un tipo de cáncer coincidente', 'Se juzga por órgano, con el mismo vocabulario anatómico que la comprobación de seguridad de la sección siguiente. Los ensayos tipo cesta, que reclutan por mutación y no por órgano, se puntúan aparte y por debajo.'],
    ['Un ensayo para su estadio', 'Para el estadio IV, los ensayos pensados solo para enfermedad más temprana (antes o después de la cirugía, en estadio inicial, sin diseminación) se colocan más abajo; para los estadios I o II, los que son solo para enfermedad metastásica. Nunca se descartan por este motivo, y el estadio III no se ajusta.'],
    ['Un centro reclutando cerca de usted', 'A menos de 60 millas de la ubicación indicada.'],
    ['La fase del ensayo', 'Un factor menor, que favorece ligeramente las fases avanzadas. Nunca basta para superar una coincidencia de biomarcador o de tipo de cáncer.'],
    ['Que esté reclutando', 'Los estudios ya cerrados no se obtienen en ningún momento, así que esto solo distingue un ensayo que recluta hoy de otro a punto de abrir o que recluta por invitación. Por eso es un factor pequeño y no uno grande.'],
  ] as Array<[string, string]>,
  hiwShortlistNote:
    'La distancia y la fase solo pueden desempatar. Nada de esta puntuación es un juicio sobre si usted califica: decide qué merece la pena mirar, no para qué es elegible.',
  hiwModelBody:
    'A continuación, un modelo de IA ordena esos 40 y redacta el resumen en lenguaje sencillo de cada resultado. Cada ensayo se envía con hasta 900 caracteres de los criterios de elegibilidad publicados. Tiene instrucciones de describir por qué un ensayo puede ser relevante y de no afirmar que usted es elegible. Si la IA deja fuera el ensayo con mayor puntuación para su biomarcador, el código lo vuelve a añadir, salvo que sus criterios choquen con su tratamiento previo.',
  hiwLineOfTherapyTitle: 'Se comprueba el tratamiento previo',
  hiwLineOfTherapyBody:
    'Antes de ordenar los resultados, se revisan los criterios publicados de cada ensayo en busca de dos requisitos habituales: estudios que exigen no haber recibido tratamiento previo y estudios que exigen haberlo recibido. Cuando esto entra en conflicto con lo indicado, se indica a la IA que no lo seleccione, y la ordenación sin IA lo deja fuera. Es una lectura limitada del texto de los criterios, no una evaluación de elegibilidad.',
  hiwModelNote:
    'Las comprobaciones de la sección siguiente se aplican en código antes de la preselección y de nuevo después de la respuesta del modelo, y no dependen de él. Si el modelo no está disponible, la página de resultados lo indica y los ensayos se ordenan únicamente con esa misma puntuación.',

  hiwGatesTitle: '5. Comprobaciones automáticas de seguridad',
  hiwGatesBody: (n: number) =>
    `Se aplican ${n} comprobaciones en código a los ensayos elegidos por la IA, en orden. No dependen de la IA. Cada una descarta ensayos, y el número descartado se muestra junto a sus resultados. Todas salvo la primera y la última leen solo el ensayo y sus datos, así que también se aplican antes de la preselección: a la IA nunca se le ofrece un ensayo que descartarían.`,
  hiwGateList: [
    ['Verificación de registro', 'Cada identificador debe coincidir con uno devuelto por la búsqueda. Los identificadores no se corrigen ni se aproximan; los que no coinciden se descartan.'],
    ['Comprobación anatómica', 'Compara la lista estructurada de afecciones del registro con su diagnóstico y descarta ensayos de otro órgano, incluso si coinciden los biomarcadores. Los ensayos pan-tumorales y cesta quedan exentos.'],
    ['Receptores en cáncer de mama', 'Descarta ensayos que exigen enfermedad con receptores hormonales positivos cuando sus datos indican triple negativo, y ensayos que exigen HER2 negativo cuando indican HER2 positivo.'],
    ['Estado del gen', 'Descarta ensayos que nombran el gen en el que usted tiene una mutación solo como normal (\u201cwild-type\u201d), por ejemplo un ensayo para \u201cKRAS wild-type\u201d ante una mutación de KRAS.'],
    ['Mutación en los criterios de elegibilidad', 'Descarta ensayos cuyos criterios de elegibilidad excluyen la mutación que usted tiene, por ejemplo uno que exige \u201causencia de reordenamientos de ALK\u201d ante una fusión de ALK. Se mantienen los ensayos con una excepción o con un grupo para esa mutación.'],
    ['Inestabilidad de microsatélites', 'Descarta ensayos que necesitan el estado de MSI o de reparación de errores contrario al suyo (MSI alta/dMMR frente a estable/pMMR). Algunos ensayos cesta que abarcan varios cánceres se mantienen.'],
    ['Estadio', 'Con estadio IV, descarta ensayos limitados a enfermedad más temprana (resecada, resecable o irresecable sin diseminación) que no tienen un grupo para enfermedad metastásica, y ensayos cuyos criterios de exclusión descartan el estadio IV.'],
    ['Comprobación de contraindicaciones', 'Descarta cualquier resultado cuyo resumen contenga lenguaje de contraindicación, en inglés o español.'],
  ],

  hiwGrantsTitle: '6. Programas de ayuda económica',
  hiwGrantsBody:
    'Los programas de ayuda se emparejan enteramente en código, por país y tipo de cáncer. Ningún modelo de IA interviene en este paso ni recibe la lista de programas. Cada programa muestra la fecha de su última comprobación.',
  hiwGrantsNote:
    'Cuando un programa establece una distancia mínima de desplazamiento, ese requisito se muestra pero no se usa para excluirlo, porque la distancia no siempre puede medirse. Compruebe directamente los requisitos de cada programa antes de solicitarlo.',

  hiwCompareTitle: 'Cómo se compara con otras formas de buscar',
  hiwCompareIntro:
    'La mayoría de las personas buscan ensayos con un buscador web, un chatbot de IA general o el propio ClinicalTrials.gov. Cada uno tiene su lugar. Esto es lo que cambia.',
  hiwCompareCols: ['', 'TrialGrant Navigator', 'Buscador web', 'Chatbot de IA general', 'ClinicalTrials.gov directamente'],
  hiwCompareRows: [
    ['Coste y cuenta', 'Gratis, sin cuenta', 'Gratis, sin cuenta', 'Varía; normalmente con cuenta', 'Gratis, sin cuenta'],
    ['Lee un informe de patología por usted', 'Sí', 'No', 'Sí', 'No'],
    ['Datos identificativos de su informe', 'Se eliminan en su dispositivo. El informe nunca se envía: solo se envía una breve lista de datos clínicos.', 'No aplica', 'Se envían al proveedor del chatbot con el resto del informe, salvo que usted los elimine antes', 'No aplica: no se sube ningún informe'],
    ['Datos de ensayos', 'Búsqueda en tiempo real en ClinicalTrials.gov y el NCI al buscar', 'Páginas de antigüedad variable', 'Varía; puede basarse en datos de entrenamiento antiguos', 'Registro en tiempo real'],
    ['Búsqueda por tipo de cáncer y biomarcadores', 'Varias búsquedas combinadas', 'Manual', 'Depende de cómo pregunte', 'Manual, una búsqueda cada vez'],
    ['Controles de seguridad integrados', 'En código, tras la respuesta de la IA: cada ensayo debe proceder de la búsqueda en el registro, y se eliminan los ensayos de otro tipo de cáncer, de estado de receptores, gen o MSI contrario o de un estadio más temprano, así como los resultados con lenguaje de contraindicación. También se revisa el tratamiento previo.', 'Ninguno', 'Solo lo que usted sepa pedir; cada ensayo debe comprobarse', 'No aplica: usted valora cada registro'],
    ['Distancia y contacto del estudio para cada ensayo', 'Sí (distancia dentro de EE. UU.)', 'Manual', 'Varía', 'Contactos en el registro; distancia manual'],
    ['Publicaciones vinculadas', 'Sí, cuando Europe PMC las vincula al ensayo', 'Manual', 'Solo si lo pide, y solo de los datos de entrenamiento', 'No'],
    ['Ayuda para viajes y gastos', 'Según su diagnóstico, país y distancia', 'Manual', 'Varía', 'No'],
    ['Preparación para su médico', 'Autorrevisión de exclusiones y mensaje redactado', 'No', 'Sí, si lo pide', 'No'],
  ] as Array<[string, string, string, string, string]>,
  hiwCompareNotes: [
    'Está previsto realizar una evaluación ciega de la precisión de las coincidencias. Los resultados se publicarán en esta página.',
    'ClinicalTrials.gov es la fuente de referencia sobre ensayos, y esta herramienta se basa en ella. Nada de esto sustituye a su oncólogo ni a un navegador de pacientes.',
  ],
  hiwLimitsTitle: 'Lo que este servicio no hace',
  hiwLimitsList: [
    'No lee la mayoría de los criterios de elegibilidad. El tratamiento previo sí se contrasta con el texto publicado, pero el estado funcional, la función de los órganos y los periodos de lavado no se evalúan. El VIH y la fracción de eyección cardíaca se comprueban solo cuando su informe los indica, y solo en su navegador. Otras afecciones no se comprueban.',
    'No determina si usted es elegible. La elegibilidad la decide el equipo de selección de cada ensayo.',
    'Las distancias se miden entre ciudades, no entre direcciones exactas: el registro sitúa cada centro en el centro de su ciudad. Un centro en su propia ciudad muestra «Su ciudad» en lugar de una distancia. Si el registro no da una ubicación, los centros se emparejan por ciudad o país.',
    'La ubicación de cada centro procede de la propia ficha del ensayo en el registro y a veces es la dirección de la oficina de un grupo de clínicas y no la del hospital donde se atiende a los pacientes, así que compruebe la dirección antes de planear el viaje.',
    'La cobertura se limita a ClinicalTrials.gov y al registro de ensayos del NCI. Los ensayos registrados solo en un registro nacional o de la UE no aparecerán.',
    'Los registros pueden estar desactualizados, y un ensayo mostrado aquí puede haber cerrado.',
    'Un número de publicaciones junto a un ensayo significa que Europe PMC lo vinculó por nombre a un artículo publicado real, no que el ensayo haya reportado sus propios resultados. A menudo se trata de un artículo de revisión más amplio que menciona el ensayo, a veces junto a ensayos de un tipo de cáncer totalmente distinto.',
  ],
  hiwLimitsNote:
    'Estos resultados son un punto de partida para hablar con su equipo médico, no un sustituto de esa conversación.',
  hiwSource:
    'El código fuente está publicado como código abierto, para que cada afirmación de esta página pueda comprobarse.',

  loadingTitle: 'Buscando ensayos sobre los que vale la pena preguntar',
  loadingDuration: 'Esto suele tardar menos de 30 segundos.',
  loadingStepOf: (n: number, total: number) => `Paso ${n} de ${total}`,
  siteSameCity: 'Su ciudad',
  loadingFound: (n: number) => `${n} ${n === 1 ? 'estudio encontrado' : 'estudios encontrados'}`,
  stageExtracting: 'Leyendo su informe',
  stageExtractingSub: 'Solo se usan datos clínicos anonimizados',
  stageQuerying: 'Buscando en ClinicalTrials.gov y el NCI',
  stageQueryingSub: 'Primero centros cercanos, luego en todo el país',
  stagePairing: 'Ordenando los ensayos para su perfil',
  stagePairingSub: 'Por afinidad y distancia, y revisando ayudas de viaje',
  stageAuditing: 'Revisando la seguridad de cada ensayo',
  stageAuditingSub: 'Tipo de cáncer, biomarcadores y estadio',
  loadingReassure: 'Su informe permanece en este dispositivo.',
  withheldTitle: (n: number) => `${n} ${n === 1 ? 'estudio está oculto' : 'estudios están ocultos'} porque no hay un centro cerca de usted`,
  withheldBody: 'Indicó que no puede viajar para recibir tratamiento, así que se retienen en lugar de descartarse.',
  withheldShow: 'Mostrarlos de todos modos',
  withheldHide: 'Volver a ocultarlos',
  dropTitle: 'Arrastre aquí un informe de patología',
  dropSubtitle: 'PDF, foto o archivo de texto',
  dropBrowse: 'Elegir un archivo',
  dropOr: 'o use el cuadro de abajo',
  dropReading: 'Leyendo el archivo… una foto puede tardar hasta un minuto',
  dropPrivacy: 'Se lee en su navegador. El archivo nunca se sube.',
  dropLoaded: (name: string) => `Cargado ${name}`,
  dropLoadedPhoto: (name: string) => `${name} se leyó a partir de una imagen, lo que puede dar errores. Compruebe cada dato de abajo con su informe antes de buscar.`,
  dropUnclearLines: (n: number) => `${n} ${n === 1 ? 'línea no se pudo leer con claridad y se omitió' : 'líneas no se pudieron leer con claridad y se omitieron'}, así que algunos datos pueden quedar en blanco.`,
  fileErrUnsupported: 'No se puede leer ese tipo de archivo. Use un PDF, una foto o un archivo de texto.',
  fileErrNoText: 'No se encontró texto legible. Si es una foto, vuelva a intentarlo con la página plana, buena luz, tomada de frente y ocupando toda la imagen. O pegue el texto.',
  fileErrTooLarge: 'Ese archivo es demasiado grande para leerlo en el navegador. Pruebe con un archivo de texto o pegue la sección relevante.',
  fileErrParse: 'No se pudo leer ese archivo. Puede estar dañado o protegido con contraseña.',

  groupBestTitle: 'Mejores coincidencias con su perfil',
  groupBestNote:
    'Incluyen un biomarcador de su informe, sin importar en qué parte del mundo se estudie. Los que tienen un centro cerca aparecen primero entre ellos.',
  groupNearestTitle: 'Más cerca de usted',
  groupNearestNote: 'Reclutan cerca de la ubicación indicada, aunque no mencionan sus biomarcadores.',
  groupOtherTitle: 'También relevantes',
  groupOtherNote: 'Coinciden con su diagnóstico. Merecen un vistazo si los grupos anteriores no encajan.',
  keptCount: (kept: number) => `${kept} por los que preguntar`,
  reviewedNote: (pool: number, matched: number, dropped: number, organLockApplied: boolean) => {
    const narrowed = matched < pool;
    const matchedClause = narrowed
      ? `${matched} coincidieron lo bastante con el perfil como para mostrarse`
      : null;
    const safetyClause = organLockApplied
      ? dropped > 0
        ? `el filtro de seguridad descartó ${dropped} más`
        : 'todos los mostrados superaron el filtro automático de seguridad'
      : dropped > 0
        ? `${dropped} descartados por el filtro de seguridad`
        : null;
    const clauses = [`${pool} ensayos revisados`, matchedClause, safetyClause].filter(
      (clause): clause is string => clause !== null,
    );
    return clauses.join(', ');
  },
  resultsTitle: 'Ensayos por los que vale la pena preguntar',
  resultsSearchLabel: 'Su búsqueda',
  resultsEdit: 'Editar',
  resultsHeadline: (n: number) =>
    `${n} ${n === 1 ? 'ensayo' : 'ensayos'} sobre los que vale la pena preguntar`,
  resultsLede:
    'Ensayos de tratamiento que encajan con este perfil lo suficiente como para consultarlos con un oncólogo. Solo el equipo del ensayo puede decidir quién es elegible.',
  howFound: 'Cómo se encontraron',
  tabTrials: (n: number) => `Ensayos (${n})`,
  tabTravel: (n: number) => (n > 0 ? `Ayuda con viajes y gastos (${n})` : 'Ayuda con viajes y gastos'),
  grantsTravelGroup: 'Viaje y alojamiento',
  grantsCostGroup: 'Otras ayudas con los gastos',
  titleShowFull: 'Ver título completo',
  titleShowLess: 'Ver menos',
  seeDetails: 'Detalles',
  hideDetails: 'Ocultar',
  askDoctor: 'Mensaje para mi médico',
  callAction: 'Llamar al centro',
  emailAction: 'Escribir al centro',
  travelMayHelp: 'Una ayuda de viaje podría cubrir este desplazamiento',
  helpThereTitle: 'Ayuda para llegar',
  helpThereBody: 'Programas verificados a mano que ayudan con el viaje, el alojamiento y otros gastos, según el diagnóstico y la ubicación.',
  helpThereCta: 'Ver ayudas de viaje',
  trialHelpTitle: 'Hable con una persona',
  trialHelpBody: 'Enfermeras y especialistas en cáncer a quienes puede llamar. Tenga a mano su informe, o esta lista, cuando llame.',
  trialHelpCall: (phone: string) => `Llamar al ${phone}`,
  trialHelpEmail: 'Correo',
  trialHelpSite: 'Sitio web',
  betaBadge: 'Beta privada',
  betaInstructionsBadge: 'Instrucciones de la beta · no son parte del sitio',
  betaPasteLabel: 'O describa una situación inventada',
  betaSampleLoaded: 'Perfil de ejemplo ficticio cargado.',
  betaSampleLoadedBody: 'No describe a ninguna persona real. Revise los campos de abajo, añada lo que quiera y busque.',
  betaFbOpen: 'Enviar comentarios de la beta',
  betaFbOpenAgain: 'Comentarios enviados ✓ · enviar más',
  betaWelcomeTitle: '¡Gracias por probar!',
  betaWelcomeBody:
    'Este es el sitio real antes del lanzamiento. Elija un perfil de ejemplo abajo y busque; luego toque el botón dorado «Enviar comentarios de la beta» en la página de resultados.',
  betaWelcomeTips: [
    'Use un perfil de ejemplo o datos inventados, no los de una persona real.',
    'Pruebe varios perfiles y la pestaña Ayuda con viajes y gastos.',
    'Cada búsqueda guarda los campos del formulario (tipo de cáncer, estadio, edad, sexo, biomarcadores, país y ciudad) y qué ensayos y programas se mostraron o se descartaron, para revisarlos. Nunca el texto que pegue o escriba.',
    'Solo Connor puede verlo, y todo se borra cuando termine la beta.',
  ],
  betaPickLabel: 'Empiece aquí: elija un perfil de ejemplo',
  betaPickPlaceholder: (n: number) => `Toque para elegir uno de ${n} ▾`,
  betaFbTitle: 'Comentarios de la beta',
  betaFbIntro: '¿Qué encontró? Las respuestas cortas están bien.',
  betaFbRelevant: '¿Los ensayos parecían adecuados para este perfil?',
  betaFbRelevantAnswers: { yes: 'Sí', some: 'Algunos', no: 'No', unsure: 'No estoy seguro' },
  betaFbCost: '¿Le fue útil la Ayuda con viajes y gastos?',
  betaFbCostAnswers: { yes: 'Sí', some: 'Algo', no: 'No', skipped: 'No la miré' },
  betaFbNoteLabel: '¿Algo incorrecto, confuso o que falte?',
  betaFbNotePlaceholder: 'Por ejemplo: el segundo ensayo es de otro cáncer; no entendí “fase 2”; la pestaña de viajes estaba vacía…',
  betaFbNameLabel: 'Su nombre (opcional, para poder preguntarle)',
  betaFbSaved: (sample: boolean) =>
    `Qué se guarda, junto con el registro de esta búsqueda: sus respuestas, lo que escriba aquí, su nombre si lo da,${sample ? ' qué perfil de ejemplo usó,' : ''} y los identificadores de los ensayos y programas mostrados. No incluya datos médicos reales de nadie.`,
  betaFbSend: 'Enviar comentarios',
  betaFbSending: 'Enviando…',
  betaFbThanks: '¡Gracias! Enviado. Si tiene tiempo, pruebe otro perfil.',
  betaFbFailed: 'No se pudo enviar. Inténtelo de nuevo o escriba a Connor.',
  ppBetaTitle: 'Comentarios de la beta privada',
  ppBetaBody:
    'Antes del lanzamiento, las personas que invitamos pueden probar el sitio en un modo beta que solo ven ellas. En el modo beta, cada búsqueda registra los datos buscados (tipo de cáncer, estadio, edad, sexo, biomarcadores, país y ciudad) y los identificadores de los ensayos y programas mostrados o descartados, para poder revisar los resultados. Si envían el formulario de comentarios, también guardamos lo que escriben y su nombre si lo dan. El texto del informe o de la descripción nunca se guarda. Solo Connor puede leerlo, y se borra cuando termina la beta.',
  explainToggle: 'En qué consiste este ensayo',
  explainHide: 'Ocultar en qué consiste este ensayo',
  explainLoading: 'Cargando el registro del ensayo…',
  explainFailed: 'No se pudo cargar el registro del ensayo en este momento.',
  explainRetry: 'Intentar de nuevo',
  explainFactsTitle: 'De un vistazo',
  explainPhase: (phases: string) => `Fase ${phases}`,
  phaseShort: {
    EARLY_PHASE1: 'una primera prueba, muy pequeña, en personas',
    '1': 'prueba la seguridad y la dosis',
    '1/2': 'prueba la seguridad y luego si funciona',
    '2': 'prueba si funciona',
    '2/3': 'prueba si funciona y luego lo compara con el tratamiento estándar',
    '3': 'lo compara con el tratamiento estándar',
    '4': 'estudia un tratamiento aprobado',
  } as Record<string, string>,
  phaseEarly: 'Fase 1 temprana',
  phaseNone: 'Sin fase indicada',
  explainPhaseMeaning: {
    EARLY_PHASE1: 'una primera prueba, muy pequeña, en personas',
    PHASE1: 'prueba si un tratamiento nuevo es seguro y busca la dosis adecuada, en un grupo pequeño',
    PHASE2: 'prueba si un tratamiento nuevo parece funcionar contra el cáncer',
    PHASE3: 'compara un tratamiento nuevo con el tratamiento estándar actual',
    PHASE4: 'estudia la seguridad y eficacia a largo plazo de un tratamiento aprobado',
  } as Record<string, string>,
  explainRandomized: 'Las personas se asignan a los grupos al azar. Ni usted ni su médico pueden elegir el grupo.',
  explainNotRandomized: 'Los grupos no se asignan al azar.',
  explainPlacebo: 'Un grupo recibe un placebo (una sustancia inactiva).',
  explainNoPlacebo: 'El registro del ensayo no menciona ningún placebo.',
  explainOpenLabel: 'Abierto: todos saben qué tratamiento reciben.',
  explainBlinded: 'Ciego: para que la comparación sea justa, algunas de las personas que participan no saben quién recibe cada tratamiento.',
  explainGroups: (n: number) => (n === 1 ? 'Un solo grupo de tratamiento.' : `${n} grupos.`),
  explainSize: (n: number, estimated: boolean) =>
    estimated ? `Se prevén unas ${n.toLocaleString('es-US')} personas.` : `Participaron ${n.toLocaleString('es-US')} personas.`,
  explainGroupsTitle: 'Qué recibe cada grupo, según el registro (en inglés)',
  explainGiven: 'Se administra',
  explainNote: (date: string | null) =>
    `Del registro de este ensayo en ClinicalTrials.gov${date ? ` (actualizado el ${date})` : ''}. La última palabra la tiene el equipo del ensayo.`,
  travelCallout: (n: number) =>
    `${n} ${n === 1 ? 'programa puede' : 'programas pueden'} ayudar con el viaje y los gastos`,
  filterLabel: 'Filtrar ensayos',
  filterAll: 'Todos',
  filterNear: 'Cerca de usted',
  filterBiomarker: 'Coincide en biomarcador',
  filterPhase3: 'Fase 3',
  filterNone: 'Ninguno de estos ensayos',
  filterEvery: 'Todos los ensayos ya coinciden',
  noDistanceNote:
    'No se han podido calcular las distancias en esta búsqueda, por lo que el orden no tiene en cuenta lo lejos que están. Revise la ciudad o el código postal que ha introducido.',
  locationSuggest: (typed: string, suggestion: string) =>
    `No encontramos «${typed}», así que no se muestran distancias. ¿Quiso decir ${suggestion}?`,
  locationSuggestCta: (suggestion: string) => `Buscar ${suggestion}`,
  placeChoose: (city: string) => `Hay más de un lugar llamado ${city}, así que aún no se muestran distancias. ¿Cuál es el suyo?`,
  placeChooseHintUs: 'O toque Editar arriba y añada su estado o código postal.',
  placeChooseHint: 'O toque Editar arriba y añada su provincia, estado o región.',
  locNotFoundUs: (typed: string) =>
    `No encontramos «${typed}». Revise el código postal o escriba una ciudad y un estado, como «Chicago, IL».`,
  locNotFound: (typed: string) => `No encontramos «${typed}». Revise cómo está escrito o añada la provincia, el estado o la región.`,
  locUseSuggestion: (suggestion: string) => `Usar ${suggestion}`,
  locChoose: (city: string) => `Hay más de un lugar llamado ${city}. ¿Cuál es el suyo?`,
  ctUseSuggestion: (option: string) => `Usar «${option}»`,
  locSearchAnyway: 'Buscar de todos modos, sin distancias',
  srcCtgov: 'ClinicalTrials.gov',
  srcNci: 'NCI',
  srcIsrctn: 'ISRCTN',
  srcBoth: 'ClinicalTrials.gov + NCI',
  srcLabel: 'Registro de',
  provenanceSources: (ctgov: number, nci: number, both: number): string =>
    both > 0
      ? `Consulta en vivo en ClinicalTrials.gov y en el registro de ensayos del NCI. ${both} figuran en ambos; ${ctgov} proceden solo de ClinicalTrials.gov y ${nci} solo del NCI.`
      : nci > 0
        ? `Consulta en vivo en ClinicalTrials.gov y en el registro de ensayos del NCI. ${ctgov} proceden de ClinicalTrials.gov y ${nci} del NCI.`
        : 'Consulta multinivel en vivo en ClinicalTrials.gov, que registra ensayos de todo el mundo.',
  provenance: 'Consulta multinivel en vivo en ClinicalTrials.gov, que registra ensayos de todo el mundo.',
  localSite: 'Recluta cerca de usted',
  moreBiomarkers: (n: number): string => `+${n} más`,
  localSiteNotYet: 'Cerca de usted, aún no recluta',
  localSiteInvitation: 'Cerca de usted, por invitación',
  viewRoute: 'Cómo llegar',
  viewRegistry: 'Ver en el registro',
  publicationsLink: (n: number): string =>
    n === 1 ? '1 publicación relacionada' : `${n} publicaciones relacionadas`,

  savedTitle: 'Sus búsquedas guardadas',
  savedBody:
    'Se guardan solo en este navegador. Esta lista nunca se nos envía ni se almacena en nuestros servidores, y repetir una búsqueda funciona igual que una búsqueda nueva. Cualquiera que use este navegador puede verlas, así que bórrelas en un ordenador compartido.',
  savedLastRun: (when: string) => `Última vez: ${when}`,
  savedRun: 'Volver a buscar',
  savedDelete: 'Borrar',
  savedNeedsAck: 'Marque la confirmación del prototipo de investigación más abajo en esta página y luego elija Volver a buscar.',
  saveAction: 'Guardar búsqueda',
  saveHint: 'Se guarda solo en este navegador. No se nos envía nada.',
  savedAction: 'Guardada',
  savedNote:
    'Guardada solo en este navegador; no se nos envía nada. Vuelva a ejecutarla más adelante desde la página de búsqueda para ver qué ensayos son nuevos.',
  newSinceLine: (n: number, when: string) =>
    n === 0
      ? `No hay ensayos nuevos desde la última vez que hizo esta búsqueda, el ${when}.`
      : `${n} ${n === 1 ? 'ensayo es nuevo' : 'ensayos son nuevos'} desde la última vez que hizo esta búsqueda, el ${when}; aparecen marcados como «Nuevo».`,
  newBadge: 'Nuevo',
  primaryHospital: 'Centro',
  contactSite: 'Contacto del centro',
  contactSponsor: 'Contacto del estudio',
  travelHelpLbl: 'Ayuda de viaje',
  travelHelpBody: (programs: string[]) =>
    `A esta distancia, podría aplicar: ${programs.join(', ')}. Detalles más abajo.`,
  staleStatus: (when: string) =>
    `El equipo del estudio confirmó por última vez que recluta en ${when}. Los registros esperan esa confirmación al menos una vez al año, así que llame para comprobar que sigue reclutando.`,
  criteriaToggle: 'Quién puede participar en este estudio',
  criteriaHide: 'Ocultar requisitos',
  criteriaIntro:
    'Publicado por el equipo del ensayo y reproducido aquí literalmente. Solo el ensayo puede decidir si alguien cumple los requisitos, y algunos exigen pruebas médicas o la valoración de un profesional. Consulte con su equipo médico cualquier duda.',
  criteriaInclusion: 'Puede ser elegible si',
  criteriaExclusion: 'No es elegible si',
  criteriaUnlabelled: 'Requisitos',
  criteriaFull: 'Ver el registro completo en ClinicalTrials.gov',

  exclToggle: 'Revise usted mismo estas exclusiones',
  exclTitle: 'Revise las exclusiones de este ensayo',
  exclIntro:
    'Estos son los criterios de exclusión del propio ensayo, palabra por palabra. Marcarlos aquí solo sirve para que usted y su equipo médico hablen sobre este ensayo.',
  exclWarnTitle: 'Esto no es una decisión de elegibilidad. ',
  exclWarnBody:
    'Nada de esto puede decirle si usted califica. Muchas exclusiones tienen excepciones, y varias requieren resultados de pruebas o la valoración de un médico para siquiera responderse. Solo el equipo del ensayo decide. Lleve a su médico todo lo que marque.',
  exclApplies: 'Puede aplicarme',
  exclDoesNotApply: 'No me aplica',
  exclUnsure: 'No estoy seguro',
  exclProgress: (answered: number, total: number) => `${answered} de ${total} respondidos`,
  exclFlaggedTitle: (n: number) => (n === 1 ? '1 punto que consultar' : `${n} puntos que consultar`),
  exclFlaggedBody:
    'Lleve esto a su equipo médico. Que algo parezca aplicarle no significa necesariamente que quede excluido: pregunte antes de darlo por hecho.',
  exclClearedTitle: 'No marcó nada que consultar',
  exclClearedBody:
    'Esto no significa que usted califique. Los ensayos también tienen requisitos que no se pueden autoevaluar, y solo el equipo del ensayo puede confirmar la elegibilidad. Aun así, merece la pena comentarlo con su médico.',
  exclAskDoctor: 'Consultar esto con mi médico',
  exclCopyQuestions: 'Copiar estas preguntas',
  exclCopied: 'Copiado',
  exclReset: 'Borrar respuestas',
  exclCardSummary: (flagged: number, total: number) =>
    `Autorrevisión de exclusiones: ${flagged} de ${total} que consultar`,
  exclCardCleared:
    'Autorrevisión de exclusiones: nada marcado — confírmelo igualmente con el equipo del ensayo',
  exclQHeading: (trial: string) => `Preguntas sobre ${trial}`,
  exclQPreamble:
    'Estos son criterios de exclusión del registro del ensayo que creo que pueden aplicarme, o sobre los que no estaba seguro. Me gustaría consultarlos con usted.',
  exclQApplies: 'Puede aplicarme:',
  exclQUnsure: 'No estoy seguro:',
  exclQSource: 'Registro del ensayo:',

  rationaleTitle: 'Por qué aparece',
  screenNotRun: 'La comprobación de órgano no pudo ejecutarse porque no se reconoció el tipo de cáncer, así que pueden aparecer ensayos de otros cánceres.',
  registrySynced: (date: string) => `Registro sincronizado por última vez el ${date}`,
  syntheticNoRegistryLink: 'Registro sintético — sin enlace al registro',
  inKindSupport: 'Apoyo en especie',
  degradeAppCheckFailed:
    'Su navegador bloqueó una comprobación de seguridad que usamos para proteger la coincidencia por IA. Suele deberse a un bloqueador de anuncios o de contenido, o a la navegación privada. Si lo desactiva para este sitio y busca de nuevo, volverán las explicaciones de la IA.',
  degradePreview: 'Los enlaces de vista previa no pueden usar la IA, así que aquí es lo esperado. El sitio publicado sí la usa.',
  degradeRateLimited: 'Se ha alcanzado la capacidad de coincidencia por IA de hoy. Si busca de nuevo mañana, volverán las explicaciones de la IA.',
  degradeTooMany:
    'Se han hecho varias búsquedas desde su red en poco tiempo, así que esta omitió el paso de IA. No ocurre nada malo. Espere unos minutos y busque de nuevo para obtener los resúmenes escritos por la IA.',
  degradeUpstreamFailure: 'El servicio de coincidencia por IA no respondió esta vez. Volver a buscar suele funcionar.',
  degradeNetworkError: 'No se pudo contactar con el servicio de coincidencia por IA. Revise su conexión y busque de nuevo.',
  degradeNotConfigured: 'La coincidencia por IA no está activada en esta copia del sitio.',
  showMore: 'Ver más ensayos',

  emptyPoolTitle: 'No se encontraron ensayos',
  emptyPoolBody:
    'Los registros no devolvieron ensayos abiertos para este perfil en su país. Esto no significa que no existan: pruebe a ampliar la ubicación o pregunte a su oncólogo por ensayos fuera de los registros que consultamos.',
  allDroppedTitle: 'Ningún ensayo pasó el filtro',
  allDroppedBody: (dropped: number) =>
    `Revisamos ${dropped} ensayo${dropped === 1 ? '' : 's'} posible${dropped === 1 ? '' : 's'} y ninguno pasó nuestro filtro de seguridad. No mostramos los descartados, porque se eliminaron por no corresponder a este diagnóstico.`,
  noneSelectedTitle: 'Sin coincidencias cercanas',
  noneSelectedBody: (screened: number) =>
    `Encontramos ${screened} ensayo${screened === 1 ? '' : 's'} abierto${screened === 1 ? '' : 's'}, pero ninguno coincide lo suficiente con este perfil.`,

  grantsTitle: 'Ayuda financiera',
  grantsSubtitle: 'Programas que ayudan con el viaje, el alojamiento y otros gastos, según el diagnóstico y la ubicación.',
  grantsNone: 'Ningún programa de ayuda coincide con este perfil.',
  grantsUnavailable:
    'No se han podido cargar los programas de ayuda, por lo que no se ha podido comprobar ninguno con su perfil. Es un fallo nuestro, no una señal de que no existan: vuelva a intentarlo en un momento.',
  grantApply: 'Verificar y solicitar',
  grantVerified: 'Datos comprobados por última vez',
  grantSource: 'fuente',
  grantDiscontinued: 'Este programa ha cerrado. ',
  grantCheckFirst: 'Compruébelo antes de solicitar. ',
  distanceUnverified: 'Exige una distancia mínima de viaje que no hemos podido verificar — compruébelo antes de solicitar.',
  distanceMeets: (miles: number, min: number) =>
    `Exige más de ${min} millas de viaje; su centro más cercano está a unas ${Math.round(miles)} millas.`,
  distanceBelowMeasured: (miles: number, min: number) =>
    miles < 1
      ? `Exige más de ${min} millas de viaje, pero su centro más cercano está en su ciudad, por lo que quizá no cumpla el requisito.`
      : `Exige más de ${min} millas de viaje, pero su centro más cercano está a unas ${Math.round(miles)} millas, por lo que quizá no cumpla el requisito.`,
  distanceBelow: 'Exige una distancia mínima de viaje; parece haber un centro cerca de usted, por lo que quizá no cumpla el requisito.',

  localRankerTag: 'Ordenado sin IA',
  localRankerBody:
    'Los ensayos de abajo siguen emparejados y revisados, pero ordenados según los datos del registro (coincidencia de biomarcadores y distancia), y su texto sale de esos campos, no de la IA.',

  missionTitle: 'Por qué creé TrialGrant Navigator',
  missionSubtitle: 'Eliminar las barreras clínicas, geográficas y económicas al tratamiento del cáncer.',
  missionQuote:
    'Hay un momento en casi todas las familias que divide el tiempo en "antes" y "después".',
  missionBody1:
    'Para mi familia fue el diagnóstico de cáncer de páncreas en estadio IV de mi padre. Descubrimos que lo más difícil no era solo afrontar la enfermedad, sino la navegación: entender informes genómicos complejos, descifrar los registros de ensayos clínicos y encontrar ayudas de viaje para que la distancia no decidiera las opciones de tratamiento.',
  missionBody2:
    'Nos dimos cuenta de que esto es una crisis cotidiana para familias de todo el mundo. Aunque existan terapias dirigidas o ensayos, los pacientes y los oncólogos no siempre los encuentran a tiempo, y el coste del viaje y el alojamiento crea una barrera injusta a la esperanza.',
  pillarPrecision: 'Oncología de precisión',
  pillarPrecisionBody: 'Cruza biomarcadores y criterios de seguridad con registros globales.',
  pillarGrants: 'Ayudas de viaje directas',
  pillarGrantsBody: 'Combina ensayos con programas de viaje y alojamiento sin ánimo de lucro.',
  pillarAccess: 'Accesibilidad universal',
  pillarAccessBody: 'Informes arrastrables, resúmenes en lenguaje claro y soporte bilingüe.',
  pillarPrivacy: 'Privacidad desde el diseño',
  pillarPrivacyBody: 'Su informe se lee en su navegador y nunca se sube. Solo se envía una lista breve de datos clínicos para la búsqueda, y nada de eso se almacena.',
  missionPhotoAlt: 'Connor Hankins de niño, con uniforme de béisbol, junto a su padre en un porche',
  missionPhotoCaption: 'Connor y su padre',
  missionSignature: 'Connor Hankins',
  missionClose: 'Continuar a la herramienta',

  close: 'Cerrar',
  required: 'obligatorio',

  printAction: 'Imprimir',
  printTitle: 'Resumen de búsqueda de ensayos clínicos',
  printDisclaimer:
    'Generado por TrialGrant Navigator, una herramienta de investigación. Esto NO es consejo médico ni una confirmación de que usted cumpla los requisitos de nada de lo aquí incluido. Cada estudio debe comprobarse con su oncólogo o con el equipo del estudio antes de actuar.',
  printProfile: 'Datos utilizados en esta búsqueda',
  printNotStated: 'No indicado',
  printGeneratedOn: (date: string) => `Generado el ${date}. La información de los ensayos puede cambiar a diario: confírmela antes de actuar.`,
  printTrials: (n: number) => `Estudios encontrados (${n})`,
  printNoTrials: 'Ningún estudio pasó el filtro para este perfil.',
  printGrants: (n: number) => `Programas de ayuda financiera (${n})`,
  printDistanceUnverified: 'Exige una distancia mínima de viaje que no se ha verificado.',
  printQuestions: 'Preguntas que hacer',
  printQuestionsIntro:
    'Proceden de lo que esta búsqueda ha devuelto realmente. Son preguntas, no recomendaciones: la herramienta no puede saber si un estudio es adecuado para usted.',
  printFooter:
    'Datos de ensayos de ClinicalTrials.gov y del registro de ensayos del NCI. TrialGrant Navigator no está afiliado a ningún registro, hospital ni promotor, y no proporciona consejo médico.',

  draftClinician: 'Redactar un mensaje para mi médico',
  draftGrant: 'Redactar una consulta',
  draftClinicianTitle: 'Borrador de mensaje para su equipo médico',
  draftGrantTitle: 'Borrador de consulta a este programa',
  draftSubtitle: 'Un punto de partida que puede editar. Usted lo envía: no se envía nada en su nombre.',
  draftLoading: 'Redactando…',
  draftReviewTitle: 'Léalo antes de enviarlo',
  draftReviewBody:
    'Complete lo que aparece entre [corchetes] y cambie lo que no suene como usted. Este borrador no afirma que usted cumpla los requisitos: eso lo decide la persona a quien escribe.',
  draftSubject: 'Asunto',
  draftBody: 'Mensaje',
  draftCopy: 'Copiar',
  draftCopied: 'Copiado',
  draftOpenMail: 'Abrir en el correo',
  draftFailedTitle: 'No se pudo redactar el mensaje',
  draftFailedBody: 'El servicio de redacción no respondió. Puede contactar directamente con los datos que aparecen en la ficha.',
  draftFailedRateLimited: 'Hemos alcanzado la capacidad de redacción de hoy. Inténtelo mañana.',
};

export const STRINGS: Record<Lang, typeof en> = { en, es };
export type Strings = typeof en;
