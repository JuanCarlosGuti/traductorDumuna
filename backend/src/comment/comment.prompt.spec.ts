import { CorpusDomain, CorpusSource } from '../query/query.enums';
import { FoundSense } from '../query/dictionary';
import { RetrievedFragment } from '../query/retrieval.service';
import {
  buildComposeUserPrompt,
  MAX_SEARCHES,
  MAX_SIMPLER,
  MAX_SUGGESTIONS,
  parseCompose,
  parseSearchStep,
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

const word = (spanish: string, damana: string): FoundSense => ({
  word: spanish,
  spanish,
  damana,
  category: null,
  notes: null,
  source: 'dic',
  match: 'exact',
});

describe('parseSearchStep', () => {
  it('drops repeats across both lists, the idea itself, empty and non-text items, and caps them', () => {
    const { simpler, searches } = parseSearchStep(
      {
        simpler: ['Jehová nos ayuda', ' jehova  nos ayuda ', 'Nos ayuda a superar', 7, 'a', 'b', 'c'],
        searches: ['Jehová nos ayuda', 'problemas', '', ...Array.from({ length: 9 }, (_, i) => `búsqueda ${i}`)],
      },
      'nos ayuda a superar',
    );
    expect(simpler).toEqual(['Jehová nos ayuda', 'a', 'b']);
    expect(simpler).toHaveLength(MAX_SIMPLER);
    expect(searches[0]).toBe('problemas');
    expect(searches).toHaveLength(MAX_SEARCHES);
  });

  it('returns empty lists when the answer has none', () => {
    expect(parseSearchStep({}, 'idea')).toEqual({ simpler: [], searches: [] });
  });
});

describe('buildComposeUserPrompt', () => {
  it('carries the simpler versions, numbered candidates and dictionary words with ʉ and ñ intact', () => {
    const prompt = buildComposeUserPrompt(
      'el agua es buena',
      ['el agua sirve'],
      [fragment(7, 'nʉnka zhigua', 'el agua es buena'), fragment(9, 'ñingui gontka', 'otra vez lo hizo', CorpusDomain.biblical)],
      [word('agua', 'nʉnka')],
    );
    expect(prompt).toContain('IDEA: el agua es buena');
    expect(prompt).toContain('SIMPLER:\n- el agua sirve');
    expect(prompt).toContain('[1] nʉnka zhigua');
    expect(prompt).toContain('[2] ñingui gontka');
    expect(prompt).toContain('frase 9 (Prueba); Bible stories booklet');
    expect(prompt).toContain('DICTIONARY:\n- agua = nʉnka');
  });

  it('leaves out the empty sections', () => {
    const prompt = buildComposeUserPrompt('idea', [], [fragment(1, 'nʉnka', 'agua')], []);
    expect(prompt).not.toContain('SIMPLER');
    expect(prompt).not.toContain('DICTIONARY');
  });
});

describe('parseCompose', () => {
  it('drops empty and repeated suggestions, numbers that are not candidates and unknown closeness', () => {
    const suggestions = parseCompose(
      {
        suggestions: [
          { damana: ' nʉnka  ñingui ', meaning: 'el agua otra vez', closeness: 'same', sources: [2, 2, 0, 5, '1'], note: 'Frase real.' },
          { damana: 'NʉNKA ñingui', meaning: 'repetida', closeness: 'close', sources: [1], note: '' },
          { damana: '', meaning: 'vacía', closeness: 'close', sources: [1], note: '' },
          { damana: 'zhigua', meaning: 'bueno', closeness: 'muy cerca', note: 'sin fuentes' },
        ],
      },
      3,
    );
    expect(suggestions).toEqual([
      { damana: 'nʉnka ñingui', meaning: 'el agua otra vez', closeness: 'same', sources: [1, 0], note: 'Frase real.' },
      { damana: 'zhigua', meaning: 'bueno', closeness: 'part', sources: [], note: 'sin fuentes' },
    ]);
  });

  it('caps the suggestions and tolerates a malformed answer', () => {
    const many = Array.from({ length: 9 }, (_, i) => ({ damana: `frase ${i}`, closeness: 'close', sources: [1] }));
    expect(parseCompose({ suggestions: many }, 3)).toHaveLength(MAX_SUGGESTIONS);
    expect(parseCompose({ suggestions: 'x' }, 3)).toEqual([]);
    expect(parseCompose({ suggestions: [null, 4] }, 3)).toEqual([]);
  });
});
