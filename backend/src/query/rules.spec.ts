import { Language } from './query.enums';
import {
  detectSpanishTriggers,
  formAlternatives,
  inferTrigger,
  GrammarRule,
  MAX_RULES,
  rulesByDamanaSuffix,
  selectRules,
} from './rules';

const rule = (
  id: number,
  form: string,
  trigger: GrammarRule['trigger'],
): GrammarRule => ({
  id,
  type: 'sufijo',
  form: form,
  meaning: null,
  baseExample: null,
  ruleExample: null,
  exampleTranslation: null,
  notes: null,
  trigger: trigger,
});

describe('inferTrigger (based on «tipo de regla» and «qué hace»)', () => {
  it('pluraliza → plural', () => {
    expect(inferTrigger('sufijo', 'pluraliza sustantivos')).toBe('plural');
  });

  it('posesivo / "de" → posesivo', () => {
    expect(inferTrigger('sufijo', 'posesivo / "de"')).toBe('possessive');
  });

  it('negation, question, past and future, with and without accents', () => {
    expect(inferTrigger('partícula', 'Negación del verbo')).toBe('negation');
    expect(inferTrigger('sufijo', 'marca de pregunta')).toBe('question');
    expect(inferTrigger('sufijo', 'tiempo pasado')).toBe('past');
    expect(inferTrigger('sufijo', 'Futuro')).toBe('future');
  });

  it('place, person and copula rules (Dec 2026 hypotheses from the speakers)', () => {
    expect(inferTrigger('sufijo', 'lugar: «en, dentro de», pegado al sustantivo')).toBe('place');
    expect(inferTrigger('sufijo', '«nosotros» en el verbo (primera persona plural)')).toBe('person');
    expect(inferTrigger('sufijo', '«yo» en el verbo')).toBe('person');
    expect(inferTrigger('partícula', '«está» (estado) frente a «es» (ser)')).toBe('copula');
    expect(inferTrigger('partícula', '«hay» (existencia)')).toBe('copula');
    // tense wins over person; plural of the verb stays plural
    expect(inferTrigger('sufijo', 'pasado en tercera persona')).toBe('past');
    expect(inferTrigger('prefijo', 'plural en el verbo (ellos / ellas)')).toBe('plural');
    // the subject marker has no feature: general rule
    expect(inferTrigger('sufijo', 'marca al que hace la acción (sujeto)')).toBeNull();
  });

  it('no recognizable hint → null (general rule)', () => {
    expect(inferTrigger('sufijo', 'énfasis')).toBeNull();
    expect(inferTrigger(null, undefined)).toBeNull();
  });
});

describe('detectSpanishTriggers', () => {
  it('plural by determiner and by noun ending in -s', () => {
    expect(detectSpanishTriggers('los hombres caminan')).toContain('plural');
    expect(detectSpanishTriggers('llegaron muchas personas')).toContain('plural');
  });

  it('possessive by «mi/su» and by «de X»', () => {
    expect(detectSpanishTriggers('mi mamá cocina en la casa')).toContain('possessive');
    expect(detectSpanishTriggers('la casa de Dios')).toContain('possessive');
  });

  it('negation and question', () => {
    expect(detectSpanishTriggers('no quiero comer')).toContain('negation');
    expect(detectSpanishTriggers('¿dónde está el agua?')).toContain('question');
    expect(detectSpanishTriggers('Quién vino')).toContain('question');
  });

  it('past by accented ending, regular and irregular', () => {
    expect(detectSpanishTriggers('ayer comí yuca')).toContain('past');
    expect(detectSpanishTriggers('ellos llegaron tarde')).toContain('past');
    expect(detectSpanishTriggers('él fue al río')).toContain('past');
  });

  it('future by adverb, ending and the «va a» periphrasis', () => {
    expect(detectSpanishTriggers('mañana iré al pueblo')).toContain('future');
    expect(detectSpanishTriggers('comeremos pescado')).toContain('future');
    expect(detectSpanishTriggers('vamos a aprender')).toContain('future');
  });

  it('a neutral sentence triggers nothing', () => {
    expect(detectSpanishTriggers('agua fresca')).toEqual([]);
  });

  it('place by «en», «al», «del» and place adverbs', () => {
    expect(detectSpanishTriggers('el perro duerme en la casa')).toContain('place');
    expect(detectSpanishTriggers('voy al río')).toContain('place');
    expect(detectSpanishTriggers('vengo del cerro')).toContain('place');
    expect(detectSpanishTriggers('ven aquí')).toContain('place');
    expect(detectSpanishTriggers('la casa de mi mamá')).not.toContain('place');
  });

  it('person by pronoun, by «él» with its accent and by the -mos ending', () => {
    expect(detectSpanishTriggers('nosotros comemos yuca')).toContain('person');
    expect(detectSpanishTriggers('vamos a comer ahora')).toEqual(expect.arrayContaining(['future', 'person']));
    expect(detectSpanishTriggers('él come yuca')).toContain('person');
    expect(detectSpanishTriggers('el niño come yuca')).not.toContain('person');
    expect(detectSpanishTriggers('mi mamá me llamó')).toContain('person');
  });

  it('copula by «es», «está», «hay»; the demonstrative «esta» does not count', () => {
    expect(detectSpanishTriggers('la casa es grande')).toContain('copula');
    expect(detectSpanishTriggers('la casa está lejos')).toContain('copula');
    expect(detectSpanishTriggers('hay mucha gente')).toContain('copula');
    expect(detectSpanishTriggers('esta casa grande')).not.toContain('copula');
  });
});

describe('formAlternatives and rulesByDamanaSuffix (suffix, prefix or whole word)', () => {
  it('splits the alternatives of a form and drops clarifications', () => {
    expect(formAlternatives('-mba / -nba')).toEqual(['-mba', '-nba']);
    expect(formAlternatives('awa (+ bugui)')).toEqual(['awa']);
    expect(formAlternatives('ranzhe- / manzhe-')).toEqual(['ranzhe-', 'manzhe-']);
    expect(formAlternatives('bion, inzhina, ʉnshina')).toEqual(['bion', 'inzhina', 'ʉnshina']);
  });

  it('a particle written without hyphen must appear as a whole word, and ʉ ≠ u', () => {
    const copula = [rule(10, 'nuka / nʉnka', 'copula')];
    expect(rulesByDamanaSuffix('zuamtun nuka', copula)).toHaveLength(1);
    expect(rulesByDamanaSuffix('akuiangʉma nʉnka', copula)).toHaveLength(1);
    expect(rulesByDamanaSuffix('akuiangʉma nunka', copula)).toHaveLength(0);
    expect(rulesByDamanaSuffix('nukuga', copula)).toHaveLength(0);
  });

  it('a prefix written «dzi-» needs something after it; a word with ñ matches whole', () => {
    const prefix = [rule(11, 'dzi-', 'plural')];
    expect(rulesByDamanaSuffix('gʉntshanburru dzinuka', prefix)).toHaveLength(1);
    expect(rulesByDamanaSuffix('dzi nuka', prefix)).toHaveLength(0);
    const question = [rule(12, 'bion, ñi', 'question')];
    expect(rulesByDamanaSuffix('ñi muka', question)).toHaveLength(1);
    expect(rulesByDamanaSuffix('ni muka', question)).toHaveLength(0);
  });

  it('never sends more than MAX_RULES (14) rules', () => {
    const many = Array.from({ length: 20 }, (_, i) => rule(100 + i, `-x${i}`, null));
    expect(MAX_RULES).toBe(14);
    expect(selectRules('agua', Language.spanish, many).rules).toHaveLength(14);
  });
});

describe('selectRules', () => {
  const rules = [
    rule(1, '-ndzina', 'plural'),
    rule(2, '-nzhe', 'possessive'),
    rule(3, 'nun', 'negation'),
    rule(4, '-ki', null), // general
  ];

  it('in Spanish it selects by triggers and always adds the general ones', () => {
    const r = selectRules('mi mamá cocina', Language.spanish, rules);
    expect(r.triggers).toEqual(['possessive']);
    expect(r.rules.map((x) => x.id)).toEqual([2, 4]);
  });

  it('in Damana it is triggered by suffix: terruandzina → plural (-ndzina)', () => {
    const r = selectRules('terruandzina dzinaia', Language.damana, rules);
    expect(r.rules.map((x) => x.id)).toEqual([1, 4]);
    expect(r.triggers).toEqual(['plural']);
  });

  it('in Damana the suffix requires something before it and respects ʉ ≠ u', () => {
    const withU = [rule(5, '-ʉnka', 'future')];
    expect(selectRules('awʉnka', Language.damana, withU).rules).toHaveLength(1);
    expect(selectRules('awunka', Language.damana, withU).rules).toHaveLength(0);
    expect(selectRules('ʉnka', Language.damana, withU).rules).toHaveLength(0);
  });

  it('with no features only the general ones remain', () => {
    const r = selectRules('el agua es una', Language.spanish, rules);
    expect(r.rules.map((x) => x.id)).toEqual([4]);
  });
});
