/**
 * Is this word something you can take a picture of?
 *
 * This is deliberately NOT an AI model and NOT an object detector. An object
 * detector looks at an image and finds objects in it; we have the opposite
 * problem: we have text and want to know if a photo would make sense.
 *
 * The rules below are small, local, and explainable. They combine three
 * signals:
 *   1. a short list of clearly abstract words per language
 *   2. endings that usually mark abstract nouns (-tion, -ité, -ness, ...)
 *   3. the part of speech already fetched from Wiktionary, when available
 *
 * The result is advice, not a ban. A word classified "no" still gets a
 * "Search anyway" button in the UI, because heuristics are sometimes wrong.
 * Keeping this module pure makes it easy to test with `node --test`.
 */
import { fold } from './core.js';

/** Clearly abstract words. Kept as space-separated strings to stay readable. */
const ABSTRACT_WORDS = {
  fr: `abstraction liberté justice vérité amour haine pensée idée temps espace
       bonheur tristesse colère espoir peur doute raison conscience mémoire
       imagination beauté force faiblesse culture société économie politique
       langage signification concept notion qualité quantité relation différence
       ressemblance cause effet but fin début vie mort âme esprit destin hasard
       chance sagesse folie silence sommeil rêve souvenir avenir passé présent
       éternité infini existence essence nature humidité sécheresse cherté
       pauvreté richesse solitude liberté égalité fraternité dignité honte
       fierté envie jalousie pitié sympathie antipathie confiance méfiance`,
  en: `abstraction freedom justice truth love hatred thought idea time space
       happiness sadness anger hope fear doubt reason conscience memory
       imagination beauty strength weakness culture society economy politics
       language meaning concept notion quality quantity relation difference
       resemblance cause effect purpose end beginning life death soul mind
       destiny chance luck wisdom folly silence sleep dream memory future past
       present eternity infinity existence essence loneliness equality dignity
       shame pride envy jealousy pity sympathy antipathy trust suspicion`,
  de: `abstraktion freiheit gerechtigkeit wahrheit liebe hass gedanke idee zeit
       raum glück trauer zorn hoffnung angst zweifel vernunft gewissen erinnerung
       phantasie schönheit stärke schwäche kultur gesellschaft wirtschaft
       politik sprache bedeutung begriff qualität quantität beziehung unterschied
       ursache wirkung zweck anfang ende leben tod seele geist schicksal weisheit
       einsamkeit gleichheit würde scham stolz neid mitgefühl vertrauen`,
  es: `abstracción libertad justicia verdad amor odio pensamiento idea tiempo
       espacio felicidad tristeza ira esperanza miedo duda razón conciencia
       memoria imaginación belleza fuerza debilidad cultura sociedad economía
       política lenguaje significado concepto noción calidad cantidad relación
       diferencia semejanza causa efecto fin principio vida muerte alma espíritu
       destino suerte sabiduría soledad igualdad dignidad vergüenza orgullo
       envidia celos piedad simpatía confianza`,
  it: `astrazione libertà giustizia verità amore odio pensiero idea tempo spazio
       felicità tristezza rabbia speranza paura dubbio ragione coscienza memoria
       immaginazione bellezza forza debolezza cultura società economia politica
       linguaggio significato concetto nozione qualità quantità relazione
       differenza somiglianza causa effetto scopo inizio fine vita morte anima
       spirito destino fortuna saggezza solitudine uguaglianza dignità vergogna
       orgullo invidia gelosia pietà simpatia fiducia`,
  pt: `abstração liberdade justiça verdade amor ódio pensamento ideia tempo espaço
       felicidade tristeza raiva esperança medo dúvida razão consciência memória
       imaginação beleza força fraqueza cultura sociedade economia política
       linguagem significado conceito noção qualidade quantidade relação
       diferença semelhança causa efeito fim começo vida morte alma espírito
       destino sorte sabedoria solidão igualdade dignidade vergonha orgulho
       inveja ciúme piedade simpatia confiança`,
  ru: `абстракция свобода справедливость истина любовь ненависть мысль идея время
       пространство счастье грусть гнев надежда страх сомнение разум совесть
       память воображение красота сила слабость культура общество экономика
       политика язык смысл понятие качество количество отношение различие
       причина следствие цель начало конец жизнь смерть душа дух судьба удача
       мудрость одиночество равенство достоинство стыд гордость зависть
       ревность жалость сочувствие доверие`,
};

/** Endings that usually turn a stem into an abstract noun. */
const ABSTRACT_ENDINGS = {
  fr: ['tion', 'sion', 'té', 'isme', 'ance', 'ence', 'itude', 'esse', 'logie', 'phobie', 'graphie', 'cratie'],
  en: ['tion', 'sion', 'ness', 'ity', 'ance', 'ence', 'ism', 'ship', 'hood', 'dom', 'logy', 'ancy', 'ency'],
  de: ['ung', 'heit', 'keit', 'schaft', 'lichkeit', 'igkeit', 'samkeit'],
  es: ['ción', 'sión', 'dad', 'tad', 'ismo', 'encia', 'ancia', 'ura'],
  it: ['zione', 'sione', 'ità', 'ismo', 'enza', 'anza'],
  pt: ['ção', 'são', 'dade', 'ismo', 'ência', 'ância'],
  ru: ['ость', 'ение', 'изм', 'ство', 'ность'],
};

/** Concrete nouns that happen to end like abstract ones. */
const CONCRETE_EXCEPTIONS = {
  fr: 'nation station portion location rotation caution sensation',
  en: 'station nation portion location rotation caution sensation',
  de: 'übung',
  es: 'estación nación porción',
  it: 'stazione nazione porzione',
  pt: 'estação nação porção',
  ru: 'упражнение',
};

/** Parts of speech that are never a photographable thing on their own. */
const NON_VISUAL_POS =
  /^(adverbe|adverb|préposition|preposition|conjonction|conjunction|pronom|pronoun|article|déterminant|determiner|numéral|numeral|interjection|auxiliaire|auxiliary)/i;

/** Parts of speech that are usually photographable. */
const VISUAL_POS = /^(nom|noun|substantif|adjectif|adjective)/i;

function asSet(text = '') {
  return new Set(text.trim().split(/\s+/).filter(Boolean));
}

const abstractCache = new Map();
const concreteCache = new Map();

function abstractSet(language) {
  if (!abstractCache.has(language)) {
    abstractCache.set(language, asSet(ABSTRACT_WORDS[language] || ''));
  }
  return abstractCache.get(language);
}

function concreteSet(language) {
  if (!concreteCache.has(language)) {
    concreteCache.set(language, asSet(CONCRETE_EXCEPTIONS[language] || ''));
  }
  return concreteCache.get(language);
}

/**
 * Pure: classify a word as 'yes', 'no' or 'unknown'.
 *
 * Returns `{ value, reason }` so the UI can explain the advice. A 'no' is never
 * a hard block — the picker offers a "search anyway" escape hatch.
 */
export function classifyPicturability(word, language = 'fr', dictionary = null) {
  const clean = fold(word, language);
  if (!clean) return { value: 'unknown', reason: 'No word to check yet.' };

  // A known concrete word wins before any ending rule.
  if (concreteSet(language).has(clean)) {
    return { value: 'yes', reason: 'A concrete thing — a photo should work.' };
  }

  if (abstractSet(language).has(clean)) {
    return { value: 'no', reason: 'This is usually an abstract idea, so a photo may not help.' };
  }

  const partOfSpeech = String(dictionary?.partOfSpeech || '');
  if (NON_VISUAL_POS.test(partOfSpeech)) {
    return {
      value: 'no',
      reason: `It is a ${partOfSpeech.toLowerCase()}, not a thing you can photograph.`,
    };
  }

  const endings = ABSTRACT_ENDINGS[language] || [];
  const ending = endings.find((suffix) => clean.endsWith(suffix));

  if (VISUAL_POS.test(partOfSpeech)) {
    if (ending && !/^(adjectif|adjective)/i.test(partOfSpeech)) {
      return {
        value: 'no',
        reason: `The “-${ending}” ending often marks an abstract idea.`,
      };
    }
    return { value: 'yes', reason: 'It is a noun, so it can often be pictured.' };
  }

  if (ending) {
    return { value: 'no', reason: `The “-${ending}” ending often marks an abstract idea.` };
  }

  return { value: 'unknown', reason: 'Not sure — you can still look for pictures.' };
}
