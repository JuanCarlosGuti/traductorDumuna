import { normalize } from '../common/text/normalizer';
import { isSpanishNegation, isSpanishStopword } from '../common/text/stopwords-es';
import { tokenizeDamana } from '../common/text/tokenizer';
import { Language } from './query.enums';

/**
 * Feature of the input sentence that triggers a grammar rule. It is assigned
 * to each rule on import (based on its «tipo» and its «qué hace») and detected
 * in the sentence with simple heuristics at translation time.
 */
export type Trigger =
  | 'plural'
  | 'possessive'
  | 'negation'
  | 'question'
  | 'past'
  | 'future'
  /** Place: «en la casa», «al río», «aquí». Damana marks it on the noun (-mba, -rga). */
  | 'place'
  /** Grammatical person marked on the verb: «nosotros» (-kurra), «yo» (-nga)… */
  | 'person'
  /** «es» / «está» / «hay»: nʉnka, nuka, awa. */
  | 'copula';

export const TRIGGERS: Trigger[] = [
  'plural',
  'possessive',
  'negation',
  'question',
  'past',
  'future',
  'place',
  'person',
  'copula',
];

export interface GrammarRule {
  id: number;
  type: string | null;
  form: string;
  meaning: string | null;
  baseExample: string | null;
  ruleExample: string | null;
  exampleTranslation: string | null;
  notes: string | null;
  /** null = general rule: always included. */
  trigger: Trigger | null;
}

/**
 * Cap on rules that travel in the prompt. Raised from 8 to 14 on Dec 2, 2026,
 * when the hypotheses mined from the speakers' batch 1 (place, person,
 * copula…) were loaded as rules: a sentence with three features easily
 * needs ten.
 */
export const MAX_RULES = 14;

/**
 * Infers a rule's trigger from how it was described by whoever
 * filled in the sheet («pluraliza sustantivos», «posesivo / "de"», «negación»…).
 * Both the type AND the meaning are checked: in the template the type is usually just
 * «sufijo», which says nothing about the feature.
 */
export function inferTrigger(
  kind: string | null | undefined,
  meaning: string | null | undefined,
): Trigger | null {
  const text = normalize(`${kind ?? ''} ${meaning ?? ''}`);
  // Tense first: «pasado en primera persona» is a past rule, not a person rule.
  if (/pasado|preterit/.test(text)) return 'past';
  if (/futuro/.test(text)) return 'future';
  if (/negac|negativ/.test(text)) return 'negation';
  if (/pregunt|interrog/.test(text)) return 'question';
  // Person before plural: «nosotros» is first person plural, and what the
  // rule teaches is the person on the verb.
  if (/nosotros|ustedes|«yo»|«tu»|«el»|«ellos»|(primera|segunda|tercera) persona|persona (del|en el) verbo/.test(text)) {
    return 'person';
  }
  if (/plural/.test(text)) return 'plural';
  if (/poses|pertenen|genitiv|"de"|«de»|'de'/.test(text)) return 'possessive';
  if (/lugar|locativ|«en»|dentro de|hacia/.test(text)) return 'place';
  if (/\b(ser|estar|copula|copulativ|existencia)\b|«es»|«esta»|«hay»/.test(text)) return 'copula';
  return null;
}

/** Words that place the action somewhere: «en la casa», «al río», «aquí». */
const PLACE_MARKERS = new Set([
  'en', 'al', 'del', 'dentro', 'fuera', 'adentro', 'afuera', 'aqui', 'aca',
  'alla', 'alli', 'ahi', 'donde', 'adonde', 'encima', 'debajo', 'cerca',
  'lejos', 'arriba', 'abajo', 'hacia', 'desde', 'hasta', 'sobre', 'entre',
]);

/**
 * Pronouns that name the grammatical person. «él» is checked on the original
 * token (with its accent) because normalized it collides with the article «el».
 */
const PERSON_PRONOUNS = new Set([
  'yo', 'tu', 'usted', 'ella', 'nosotros', 'nosotras', 'ustedes', 'ellos',
  'ellas', 'me', 'te', 'nos', 'le', 'les',
]);

/**
 * Forms of «ser», «estar» and «haber» as existence. «esta» / «estas» are
 * left out on purpose: normalized they collide with the demonstratives
 * (esta casa), so «está» and «estás» are checked on the original token.
 */
const COPULA_FORMS = new Set([
  'es', 'son', 'soy', 'eres', 'somos', 'era', 'eran', 'eras', 'eramos',
  'fue', 'fueron', 'fui', 'fuimos', 'sera', 'seran', 'sere', 'seremos',
  'estoy', 'estan', 'estamos', 'estaba', 'estaban', 'estuvo', 'estuve',
  'estuvieron', 'estare', 'estara', 'estaran', 'hay', 'habia', 'habian',
  'hubo', 'habra',
]);

const PLURAL_DETERMINERS = new Set([
  'los', 'las', 'unos', 'unas', 'muchos', 'muchas', 'varios', 'varias',
  'todos', 'todas', 'algunos', 'algunas', 'pocos', 'pocas', 'ambos', 'ambas',
  'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez',
  'estos', 'estas', 'esos', 'esas', 'aquellos', 'aquellas', 'sus', 'mis', 'tus',
  'nuestros', 'nuestras',
]);

const POSSESSIVES = new Set([
  'mi', 'mis', 'tu', 'tus', 'su', 'sus', 'nuestro', 'nuestra', 'nuestros',
  'nuestras', 'vuestro', 'vuestra', 'vuestros', 'vuestras', 'mio', 'mia',
  'mios', 'mias', 'tuyo', 'tuya', 'tuyos', 'tuyas', 'suyo', 'suya', 'suyos',
  'suyas', 'de', 'del',
]);

const INTERROGATIVES = new Set([
  'que', 'quien', 'quienes', 'donde', 'adonde', 'cuando', 'como', 'cual',
  'cuales', 'cuanto', 'cuanta', 'cuantos', 'cuantas', 'por',
]);

const PAST_MARKERS = new Set([
  'ayer', 'anoche', 'antier', 'anteayer', 'antes', 'hace',
  'fue', 'fui', 'fueron', 'fuimos', 'era', 'eran', 'eras', 'eramos',
  'tuvo', 'tuve', 'tuvieron', 'tuvimos', 'hizo', 'hice', 'hicieron', 'hicimos',
  'vino', 'vine', 'vinieron', 'vinimos', 'dijo', 'dije', 'dijeron', 'dijimos',
  'pudo', 'pude', 'pudieron', 'puso', 'puse', 'pusieron', 'quiso', 'quise',
  'supo', 'supe', 'estuvo', 'estuve', 'estuvieron', 'estaba', 'estaban',
  'habia', 'habian', 'hubo', 'trajo', 'traje', 'dio', 'di', 'dieron', 'vio', 'vi',
]);

const FUTURE_MARKERS = new Set([
  'manana', 'luego', 'despues', 'pronto', 'proximo', 'proxima', 'proximos',
  'proximas', 'sera', 'seran', 'sere', 'seremos', 'habra', 'tendra', 'tendre',
  'ira', 'iran', 'ire', 'iremos', 'vendra', 'vendre', 'hara', 'hare', 'haremos',
]);

const RE_REGULAR_PAST = /(aron|ieron|aste|iste|aban|abas|aba|ian|ias|imos)$/;
const RE_REGULAR_FUTURE = /(remos|reis|aras|eras|iras|aran|eran|iran)$/;
const RE_FUTURE_PERIPHRASIS = /\b(voy|vas|va|vamos|van)\s+a\b/;

/**
 * Which grammatical features a Spanish sentence carries. These are deliberately
 * simple heuristics: a false positive only adds one extra rule
 * to the prompt (the model decides whether to apply it); a false negative leaves the
 * model without the hint.
 */
export function detectSpanishTriggers(text: string): Trigger[] {
  const tokens = tokenizeDamana(text);
  const normalizedTokens = tokens.map((t) => t.normalized);
  const originals = tokens.map((t) => t.original);
  const found = new Set<Trigger>();

  if (/[¿?]/.test(text) || INTERROGATIVES.has(normalizedTokens[0] ?? '')) {
    found.add('question');
  }
  if (normalizedTokens.some((t) => isSpanishNegation(t))) found.add('negation');
  if (normalizedTokens.some((t) => POSSESSIVES.has(t))) found.add('possessive');

  const lexicalPlural = normalizedTokens.some(
    (t) =>
      t.length >= 5 &&
      t.endsWith('s') &&
      !t.endsWith('mos') &&
      !t.endsWith('is') &&
      !isSpanishStopword(t),
  );
  if (normalizedTokens.some((t) => PLURAL_DETERMINERS.has(t)) || lexicalPlural) {
    found.add('plural');
  }

  const past =
    normalizedTokens.some((t) => PAST_MARKERS.has(t)) ||
    normalizedTokens.some((t) => t.length >= 5 && RE_REGULAR_PAST.test(t)) ||
    originals.some((t) => t.length >= 3 && /[óí]$/.test(t.normalize('NFC')));
  if (past) found.add('past');

  const future =
    normalizedTokens.some((t) => FUTURE_MARKERS.has(t)) ||
    normalizedTokens.some((t) => t.length >= 5 && RE_REGULAR_FUTURE.test(t)) ||
    originals.some((t) => t.length >= 4 && /r(á|án|é|ás)$/.test(t.normalize('NFC'))) ||
    RE_FUTURE_PERIPHRASIS.test(normalize(text));
  if (future) found.add('future');

  if (normalizedTokens.some((t) => PLACE_MARKERS.has(t))) found.add('place');

  const nfcOriginals = originals.map((t) => t.normalize('NFC').toLowerCase());
  const person =
    normalizedTokens.some((t) => PERSON_PRONOUNS.has(t)) ||
    nfcOriginals.includes('él') ||
    normalizedTokens.some((t) => t.length >= 5 && t.endsWith('mos'));
  if (person) found.add('person');

  const copula =
    normalizedTokens.some((t) => COPULA_FORMS.has(t)) ||
    nfcOriginals.some((t) => t === 'está' || t === 'estás');
  if (copula) found.add('copula');

  return TRIGGERS.filter((d) => found.has(d));
}

/**
 * The alternatives written in a rule's form, normalized and without
 * clarifications: «-mba / -nba» → ['-mba', '-nba']; «awa (+ bugui)» →
 * ['awa']; «ranzhe- / manzhe-» → ['ranzhe-', 'manzhe-'].
 */
export function formAlternatives(form: string): string[] {
  return normalize(form.replace(/\([^)]*\)/g, ' '))
    .split(/\s*[\/,;]\s*|\s+o\s+/)
    .map((a) => a.trim())
    .filter((a) => a.replace(/-/g, '').length > 0);
}

/**
 * In Damana there is no need to guess: a rule is triggered when some word
 * of the input carries its form. A form written «-ndzina» is a suffix (the
 * word must end in it and have something before), «dzi-» is a prefix and
 * a bare word such as «nʉnka» has to appear whole.
 */
export function rulesByDamanaSuffix(
  text: string,
  rules: GrammarRule[],
): GrammarRule[] {
  const tokens = tokenizeDamana(text).map((t) => t.normalized);
  return rules.filter((rule) =>
    formAlternatives(rule.form).some((alternative) => {
      if (alternative.startsWith('-')) {
        const suffix = alternative.replace(/^-+/, '');
        return tokens.some((t) => t.length > suffix.length && t.endsWith(suffix));
      }
      if (alternative.endsWith('-')) {
        const prefix = alternative.replace(/-+$/, '');
        return tokens.some((t) => t.length > prefix.length && t.startsWith(prefix));
      }
      return tokens.includes(alternative);
    }),
  );
}

export interface RuleSelection {
  triggers: Trigger[];
  rules: GrammarRule[];
}

/**
 * Rules that travel in the prompt: the general ones (no trigger) always,
 * plus those triggered by the sentence's features. In Damana they are triggered by
 * suffix; in Spanish by heuristics. Never more than MAX_RULES.
 */
export function selectRules(
  text: string,
  language: Language,
  rules: GrammarRule[],
): RuleSelection {
  let triggers: Trigger[];
  let triggered: GrammarRule[];

  if (language === Language.spanish) {
    triggers = detectSpanishTriggers(text);
    const activeOnes = new Set(triggers);
    triggered = rules.filter((r) => r.trigger !== null && activeOnes.has(r.trigger));
  } else {
    triggered = rulesByDamanaSuffix(text, rules);
    triggers = TRIGGERS.filter((d) => triggered.some((r) => r.trigger === d));
  }

  const general = rules.filter((r) => r.trigger === null);
  const seen = new Set<number>();
  const selection = [...triggered, ...general].filter((r) => {
    if (seen.has(r.id)) return false;
    seen.add(r.id);
    return true;
  });
  return { triggers: triggers, rules: selection.slice(0, MAX_RULES) };
}
