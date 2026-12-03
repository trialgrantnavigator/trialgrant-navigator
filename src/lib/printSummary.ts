/**
 * Questions to take to an oncology appointment, derived from the actual result set.
 *
 * This is the artifact that makes the tool useful in the room rather than on a
 * phone — §1's "first pass, not a replacement for your care team" only means
 * anything if it hands the patient something to have the conversation *with*.
 *
 * Every question is phrased as a question. Nothing here tells a patient what to
 * do, asserts eligibility, or ranks options clinically — the app cannot know
 * those things, and a printed page carries far more apparent authority than a
 * screen, so the restraint matters more here than anywhere else in the product.
 *
 * Questions are generated from what the pipeline actually observed, so the list
 * differs between patients. Generic question sheets already exist; the value
 * here is that it knows this search returned first-line-only trials, or that the
 * nearest site is 400 miles away.
 */

import type { PatientProfile } from '@/types';
import type { PipelineResult } from './pipeline';

export interface QuestionGroup {
  heading: string;
  questions: string[];
}

const FAR_SITE_MILES = 100;

export interface BuildQuestionsInput {
  profile: PatientProfile;
  result: PipelineResult;
  language: 'en' | 'es';
}

const COPY = {
  en: {
    aboutTrials: 'About these specific trials',
    eligibility: 'About whether I qualify',
    practical: 'Practical and financial',
    general: 'Questions worth asking regardless',

    askEligible: (ids: string) =>
      `Are any of these studies a realistic option for me: ${ids}? If not, what rules me out?`,
    askScreening:
      'What would screening involve, and how long would it take before I knew whether I was accepted?',
    askPriorUnknown:
      'Some of these studies only accept people who have not been treated yet. Given the treatment I have already had, which of them are still open to me?',
    askPriorStated: (lines: number) =>
      `I have had ${lines} previous ${lines === 1 ? 'line' : 'lines'} of treatment. Does that rule out any of these studies?`,
    askBiomarkerCurrency:
      'How current is my molecular testing? Would any of these studies require a fresh biopsy or repeat sequencing?',
    askStandardOfCare:
      'What is the standard treatment you would recommend if I did not join a study, and how would you compare the two?',
    askTrialVsNow:
      'Is now the right point in my treatment to be considering a trial, or is there a better moment?',

    askTravel: (miles: number) =>
      `The nearest study site I found is roughly ${Math.round(miles)} miles away. How often would I need to travel there, and for how long?`,
    askTravelUnknown:
      'If I joined one of these studies, how often would I need to travel to the site, and for how long each time?',
    askLocalAlternative:
      'Are there studies open at this center, or closer to home, that did not come up in this search?',
    askCosts:
      'What costs would I be responsible for — travel, lodging, scans, time off work — and what does the study cover?',
    askSocialWorker:
      'Is there a social worker or financial navigator here who can help me apply for travel assistance?',
    askInsurance: 'How would joining a study affect my insurance coverage for routine care?',

    askMissed:
      'This list came from a public registry search. Are there studies you know of that it would not have found?',
    askReferral:
      'If one of these looks worth pursuing, would you refer me, or should I contact the study team myself?',
    askSecondOpinion:
      'Would a second opinion at a specialist center be worth arranging at this point?',
    askTiming:
      'If I wanted to pursue one of these, what would the next step be and how quickly would I need to move?',
  },
  es: {
    aboutTrials: 'Sobre estos ensayos en concreto',
    eligibility: 'Sobre si cumplo los requisitos',
    practical: 'Aspectos prácticos y económicos',
    general: 'Preguntas útiles en cualquier caso',

    askEligible: (ids: string) =>
      `¿Alguno de estos estudios es una opción realista para mí: ${ids}? Si no, ¿qué me excluye?`,
    askScreening:
      '¿En qué consistiría el proceso de selección y cuánto tardaría en saber si me aceptan?',
    askPriorUnknown:
      'Algunos de estos estudios solo aceptan a personas que aún no han recibido tratamiento. Teniendo en cuenta el tratamiento que ya he recibido, ¿cuáles siguen abiertos para mí?',
    askPriorStated: (lines: number) =>
      `He recibido ${lines} ${lines === 1 ? 'línea' : 'líneas'} de tratamiento. ¿Eso me excluye de alguno de estos estudios?`,
    askBiomarkerCurrency:
      '¿Están actualizadas mis pruebas moleculares? ¿Alguno de estos estudios exigiría una nueva biopsia o repetir la secuenciación?',
    askStandardOfCare:
      '¿Cuál es el tratamiento estándar que me recomendaría si no participara en un estudio, y cómo compararía ambas opciones?',
    askTrialVsNow:
      '¿Es este el momento adecuado de mi tratamiento para plantearme un ensayo, o habría un momento mejor?',

    askTravel: (miles: number) =>
      `El centro más cercano que he encontrado está a unas ${Math.round(miles)} millas. ¿Con qué frecuencia tendría que desplazarme y durante cuánto tiempo?`,
    askTravelUnknown:
      'Si participara en uno de estos estudios, ¿con qué frecuencia tendría que acudir al centro y cuánto duraría cada visita?',
    askLocalAlternative:
      '¿Hay estudios abiertos en este centro, o más cerca de casa, que no hayan aparecido en esta búsqueda?',
    askCosts:
      '¿Qué gastos tendría que asumir yo — viajes, alojamiento, pruebas, días sin trabajar — y qué cubre el estudio?',
    askSocialWorker:
      '¿Hay aquí un trabajador social o alguien que pueda ayudarme a solicitar ayudas para el desplazamiento?',
    askInsurance: '¿Cómo afectaría participar en un estudio a la cobertura de mi seguro para la atención habitual?',

    askMissed:
      'Esta lista procede de una búsqueda en un registro público. ¿Conoce estudios que esa búsqueda no habría encontrado?',
    askReferral:
      'Si alguno merece la pena, ¿me derivaría usted o debería contactar yo mismo con el equipo del estudio?',
    askSecondOpinion:
      '¿Merecería la pena pedir una segunda opinión en un centro especializado en este momento?',
    askTiming:
      'Si quisiera seguir adelante con alguno, ¿cuál sería el siguiente paso y con qué rapidez tendría que actuar?',
  },
} as const;

export function buildQuestions(input: BuildQuestionsInput): QuestionGroup[] {
  const { profile, result, language } = input;
  const c = COPY[language];
  const groups: QuestionGroup[] = [];

  const ids = result.report.kept
    .slice(0, 3)
    .map((item) => item.trial.nctId ?? item.trial.candidateId)
    .filter(Boolean);

  if (ids.length > 0) {
    groups.push({
      heading: c.aboutTrials,
      questions: [c.askEligible(ids.join(', ')), c.askScreening, c.askStandardOfCare],
    });
  }

  const eligibility: string[] = [];
  // The app cannot tell whether prior therapy rules a study out, so it asks
  // rather than filtering — and says so plainly when it does not know.
  if (profile.priorTherapyLines === null) {
    eligibility.push(c.askPriorUnknown);
  } else if (profile.priorTherapyLines > 0) {
    eligibility.push(c.askPriorStated(profile.priorTherapyLines));
  }
  if (profile.biomarkers.length > 0) eligibility.push(c.askBiomarkerCurrency);
  eligibility.push(c.askTrialVsNow);
  groups.push({ heading: c.eligibility, questions: eligibility });

  const practical: string[] = [];
  if (result.nearestSiteMiles !== null && result.nearestSiteMiles >= FAR_SITE_MILES) {
    practical.push(c.askTravel(result.nearestSiteMiles));
  } else if (result.nearestSiteMiles === null) {
    practical.push(c.askTravelUnknown);
  }
  practical.push(c.askLocalAlternative, c.askCosts);
  if (result.grants.length > 0) practical.push(c.askSocialWorker);
  practical.push(c.askInsurance);
  groups.push({ heading: c.practical, questions: practical });

  groups.push({
    heading: c.general,
    questions: [c.askMissed, c.askReferral, c.askSecondOpinion, c.askTiming],
  });

  return groups;
}
