import { CorpusDomain, CorpusSource } from '../query/query.enums';
import { RetrievedFragment } from '../query/retrieval.service';
import {
  buildComposeUserPrompt,
  MAX_CHOSEN,
  MAX_SEARCHES,
  parseCompose,
  parseSearches,
} from './comment.prompt';

const fragment = (id: number, damana: string, spanish: string, domain = CorpusDomain.everyday): RetrievedFragment => ({
  source: CorpusSource.phrases,
  domain,
  id,
  reference: `frase ${id} (Prueba)`,
  damana,
  spanish,
  weight: 1,
  score: 1,
});

describe('parseSearches', () => {
  it('drops repeats, the idea itself, empty and non-text items, and caps the list', () => {
    const searches = parseSearches(
      {
        searches: [
          'Jehová nos ayuda',
          ' jehova  nos ayuda ',
          'Nos ayuda a superar',
          '',
          42,
          ...Array.from({ length: 10 }, (_, i) => `búsqueda ${i}`),
        ],
      },
      'nos ayuda a superar',
    );
    expect(searches[0]).toBe('Jehová nos ayuda');
    expect(searches).not.toContain('Nos ayuda a superar');
    expect(searches).toHaveLength(MAX_SEARCHES);
  });

  it('returns nothing when the answer has no list', () => {
    expect(parseSearches({}, 'idea')).toEqual([]);
  });
});

describe('buildComposeUserPrompt', () => {
  it('numbers the candidates from 1 and keeps ʉ and ñ', () => {
    const prompt = buildComposeUserPrompt('el agua es buena', [
      fragment(7, 'nʉnka zhigua', 'el agua es buena'),
      fragment(9, 'ñingui gontka', 'otra vez lo hizo', CorpusDomain.biblical),
    ]);
    expect(prompt).toContain('IDEA: el agua es buena');
    expect(prompt).toContain('[1] nʉnka zhigua');
    expect(prompt).toContain('[2] ñingui gontka');
    expect(prompt).toContain('frase 9 (Prueba); Bible stories booklet');
  });
});

describe('parseCompose', () => {
  it('keeps only candidate numbers, once each, and clamps the confidence', () => {
    const answer = parseCompose(
      {
        chosen: [
          { number: 2, why: 'dice lo mismo' },
          { number: 2, why: 'repetida' },
          { number: 0, why: 'no existe' },
          { number: 5, why: 'fuera de rango' },
          { number: '1', why: 'número como texto' },
        ],
        proposal: ' nʉnka ñingui ',
        meaning: 'el agua otra vez',
        pieces: [
          { text: 'nʉnka', number: 1 },
          { text: 'ñingui', number: 9 },
          { text: '', number: 2 },
        ],
        note: 'se juntaron dos piezas',
        confidence: 1.7,
      },
      3,
    );
    expect(answer.chosen).toEqual([
      { index: 1, why: 'dice lo mismo' },
      { index: 0, why: 'número como texto' },
    ]);
    expect(answer.proposal).toBe('nʉnka ñingui');
    expect(answer.pieces).toEqual([{ text: 'nʉnka', index: 0 }]);
    expect(answer.confidence).toBe(1);
  });

  it('caps the chosen sentences and tolerates a malformed answer', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ number: i + 1, why: '' }));
    expect(parseCompose({ chosen: many }, 9).chosen).toHaveLength(MAX_CHOSEN);
    expect(parseCompose({ chosen: 'x', pieces: null, confidence: 'alta' }, 3)).toEqual({
      chosen: [],
      proposal: '',
      meaning: '',
      pieces: [],
      note: '',
      confidence: 0,
    });
  });
});
