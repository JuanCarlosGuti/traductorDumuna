import { FoundSense } from '../query/dictionary';
import { CorpusDomain, CorpusSource } from '../query/query.enums';
import { GrammarRule } from '../query/rules';
import { RetrievedContext } from '../query/retrieval.service';
import { TranslationDirection } from './dto/translation.dto';
import {
  buildSystemPrompt,
  buildUserPrompt,
  displayForm,
  MAX_RULE_NOTE,
  orderSenses,
  sourceLabel,
} from './prompt';

const sense = (word: string, spanish: string, damana: string, source: string | null): FoundSense => ({
  word,
  spanish,
  damana,
  category: null,
  notes: null,
  source,
  match: 'exact',
});

const rule = (form: string, meaning: string, trigger: GrammarRule['trigger'], notes: string | null = null): GrammarRule => ({
  id: 1,
  type: 'sufijo',
  form,
  meaning,
  baseExample: null,
  ruleExample: null,
  exampleTranslation: null,
  notes,
  trigger,
});

const context = (partial: Partial<RetrievedContext>): RetrievedContext => ({
  dictionary: [],
  properNames: [],
  triggers: [],
  rules: [],
  examples: [],
  ...partial,
});

const ES_DM = TranslationDirection.spanish_to_damana;

describe('displayForm (dictionary capitals do not travel to the prompt)', () => {
  it('lowers the first letter of a capitalized form, including Ʉ → ʉ and Ñ → ñ', () => {
    expect(displayForm('Kʉn', false)).toBe('kʉn');
    expect(displayForm('Mba', false)).toBe('mba');
    expect(displayForm(`${String.fromCharCode(0x0244)}nkua`, false)).toBe('ʉnkua');
    expect(displayForm('Ñingwa', false)).toBe('ñingwa');
    expect(displayForm('Nujkunanún nanka', false)).toBe('nujkunanún nanka');
  });

  it('keeps forms with other capitals and already lowercase ones', () => {
    expect(displayForm(`D${String.fromCharCode(0x0244)}MA`, false)).toBe(`D${String.fromCharCode(0x0244)}MA`);
    expect(displayForm('urraga', false)).toBe('urraga');
  });

  it('keeps the case when asked (word capitalized mid-sentence)', () => {
    expect(displayForm('Kunkujshina', true)).toBe('Kunkujshina');
  });
});

describe('sourceLabel and orderSenses (speakers first)', () => {
  it('labels the speakers and the old dictionary readably', () => {
    expect(sourceLabel('elicitation')).toContain('native speakers 2026');
    expect(sourceLabel('hablantes lote 2 (nov 2026)')).toContain('native speakers 2026');
    expect(sourceLabel('nativas 2026-10')).toContain('native speakers 2026');
    expect(sourceLabel('diccionario wiwa')).toBe('Wiwa dictionary (older)');
    expect(sourceLabel('Living Dictionary 2026')).toBe('Living Dictionary 2026');
    expect(sourceLabel(null)).toBe('unknown source');
  });

  it('within the same word the speakers\' form goes first; other words keep their order', () => {
    const ordered = orderSenses([
      sense('abuela', 'Abuela', 'Abutʉna', 'diccionario wiwa'),
      sense('abuela', 'abuela', 'ransaga', 'elicitation'),
      sense('año', 'Año', 'Kʉgui', 'diccionario wiwa'),
    ]);
    expect(ordered.map((s) => s.damana)).toEqual(['ransaga', 'Abutʉna', 'Kʉgui']);
  });
});

describe('buildUserPrompt', () => {
  it('lowercases dictionary forms, shows the source and keeps a proper name capitalized mid-sentence', () => {
    const user = buildUserPrompt(
      'mi abuela ve a Kunkujshina',
      ES_DM,
      context({
        dictionary: [
          sense('abuela', 'Abuela', 'Abutʉna', 'diccionario wiwa'),
          sense('abuela', 'abuela', 'ransaga', 'elicitation'),
          sense('Kunkujshina', 'Dios', 'Kunkujshina', 'diccionario wiwa'),
        ],
      }),
    );
    const dictionarySection = user.split('=== DICTIONARY FOR THIS SENTENCE ===')[1].split('===')[0];
    const lines = dictionarySection.trim().split('\n');
    expect(lines[0]).toBe('- abuela → ransaga (abuela) [exact; native speakers 2026 (elicitation)]');
    expect(lines[1]).toBe('- abuela → abutʉna (abuela) [exact; Wiwa dictionary (older)]');
    expect(lines[2]).toBe('- Kunkujshina → Kunkujshina (Dios) [exact; Wiwa dictionary (older)]');
  });

  it('a capitalized word at the START of the sentence is still lowercased (it is just the sentence capital)', () => {
    const user = buildUserPrompt('Kʉn duerme', ES_DM, context({ dictionary: [sense('Kʉn', 'Perro', 'Kʉn', 'diccionario wiwa')] }));
    expect(user).toContain('- Kʉn → kʉn (perro) [exact');
  });

  it('rules carry their note (truncated) and the hints for place, person and copula without a rule', () => {
    const longNote = `HIPÓTESIS sin confirmar (lote 1, 28 de 60): ${'x'.repeat(300)}`;
    const user = buildUserPrompt(
      'el perro está en la casa',
      ES_DM,
      context({
        triggers: ['place', 'person', 'copula'],
        rules: [rule('-mba / -nba', 'lugar: «en, dentro de»', 'place', longNote)],
      }),
    );
    expect(user).toContain('- -mba / -nba — lugar: «en, dentro de» [place] Note: HIPÓTESIS sin confirmar');
    expect(user).toContain(`${'x'.repeat(MAX_RULE_NOTE - 'HIPÓTESIS sin confirmar (lote 1, 28 de 60): '.length)}…`);
    expect(user).not.toContain('x'.repeat(MAX_RULE_NOTE + 1));
    expect(user).not.toContain('- place: feature detected');
    expect(user).toContain('- person: feature detected, but the corpus has no rule');
    expect(user).toContain('- copula: feature detected, but the corpus has no rule');
    expect(user).toContain('Features detected in the sentence: place, person, copula.');
  });

  it('Damana → Spanish lowercases the Spanish gloss too and keeps ñ', () => {
    const user = buildUserPrompt(
      'kʉñingui ñi',
      TranslationDirection.damana_to_spanish,
      context({
        dictionary: [sense('kʉñingui', 'Cielo', 'Kʉñingui', 'diccionario wiwa')],
        examples: [
          {
            source: CorpusSource.sentences,
            domain: CorpusDomain.everyday,
            id: 1,
            reference: 'oración 1',
            damana: 'kʉñingui zhʉnka',
            spanish: 'el cielo es azul',
            weight: 1,
            score: 0.5,
          },
        ],
      }),
    );
    expect(user).toContain('- kʉñingui → cielo (kʉñingui) [exact; Wiwa dictionary (older)]');
    expect(user).toContain('Damana: kʉñingui zhʉnka');
  });
});

describe('buildSystemPrompt', () => {
  it('tells the model about lowercase forms, the speakers\' preference and the hypotheses', () => {
    const system = buildSystemPrompt(ES_DM);
    expect(system).toContain('shown in lowercase');
    expect(system).toContain('Prefer the form the native speakers gave in 2026');
    expect(system).toContain('HIPÓTESIS');
  });
});
