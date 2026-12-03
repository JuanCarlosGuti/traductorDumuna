import { CourseExample, CourseLesson } from '../../core/models';
import { buildExercises, markKind, sameWords, sentenceWords, shuffle, splitMark, variantsOf } from './exercises';

const ex = (damana: string, spanish: string, mark: string | null = null): CourseExample => ({
  damana,
  spanish,
  mark,
  attestedSource: 'sentences',
  attestedRef: 'x',
  gloss: [],
});

const lesson = (slug: string, examples: CourseExample[], variants: string[][] = []): CourseLesson => ({
  slug,
  position: 1,
  title: slug,
  status: 'hypothesis',
  explanation: '',
  pattern: null,
  variants,
  section: null,
  examples,
});

/** Deterministic random numbers for the tests. */
const seq = (...values: number[]) => {
  let i = 0;
  return () => values[i++ % values.length];
};

describe('splitMark', () => {
  it('finds a suffix, a prefix and a whole word', () => {
    expect(splitMark('kʉñingui gontka urragamba', '-mba')).toEqual({
      before: 'kʉñingui gontka urraga',
      marked: 'mba',
      after: '',
    });
    expect(splitMark('ranshade gontka shkua', 'ransh-')).toEqual({ before: '', marked: 'ransh', after: 'ade gontka shkua' });
    expect(splitMark('shkua nunka manzhe urraga?', 'manzhe')).toEqual({ before: 'shkua nunka ', marked: 'manzhe', after: ' urraga?' });
  });

  it('keeps ʉ ≠ u and ñ ≠ n, ignores capitals and accents, and skips punctuation', () => {
    expect(splitMark('Gontka nʉnka', 'nʉnka')).toEqual({ before: 'Gontka ', marked: 'nʉnka', after: '' });
    expect(splitMark('shkua manzhe tua nunka', 'nʉnka')).toBeNull();
    expect(splitMark('ningui tua', 'ñingui')).toBeNull();
    expect(splitMark('¿Shkua mʉnka?', 'shkua')).toEqual({ before: '¿', marked: 'Shkua', after: ' mʉnka?' });
    expect(splitMark('Gontká tua', 'gontka')).toEqual({ before: '', marked: 'Gontká', after: ' tua' });
  });

  it('a suffix needs something before it', () => {
    expect(splitMark('mba nuka', '-mba')).toBeNull();
    expect(markKind('-mba')).toBe('suffix');
    expect(markKind('ransh-')).toBe('prefix');
    expect(markKind('ushi')).toBe('word');
  });
});

describe('words and order', () => {
  it('splits a sentence into words without edge punctuation', () => {
    expect(sentenceWords('¿Shkua mʉnka?')).toEqual(['Shkua', 'mʉnka']);
    expect(sentenceWords('tua nuka shkua nuka?')).toEqual(['tua', 'nuka', 'shkua', 'nuka']);
  });

  it('compares the order without capitals or accents, but ʉ ≠ u', () => {
    expect(sameWords(['gontká', 'tua'], ['Gontká', 'tua'])).toBe(true);
    expect(sameWords(['gontka', 'nunka'], ['Gontka', 'nʉnka'])).toBe(false);
  });

  it('shuffle keeps every item', () => {
    expect(shuffle([1, 2, 3, 4], seq(0.9, 0.1, 0.5)).sort()).toEqual([1, 2, 3, 4]);
  });
});

describe('buildExercises', () => {
  const donde = lesson('donde', [
    ex('kʉñingui gontka urragamba', 'El cielo en la casa.', '-mba'),
    ex('shkuarga gontka', 'Hacia el uno.', '-rga'),
    ex('tuakurra urraganba', 'Vamos en la casa.', '-nba'),
    ex('gontkakun', 'No es uno.', '-kun'),
  ]);
  const es = lesson('es', [ex('shkua tua nʉnka', 'El uno es.', 'nʉnka'), ex('urraga gontka nuka', 'La casa está.', 'nuka')]);

  it('makes one exercise per example, rotating complete, order and meaning', () => {
    const exercises = buildExercises(donde, [donde, es], seq(0.3, 0.7, 0.1, 0.9));
    expect(exercises.map((e) => e.kind)).toEqual(['complete', 'order', 'meaning', 'complete']);
  });

  it('complete: blanks the mark and offers only marks of the same kind, the answer among them', () => {
    const [first] = buildExercises(donde, [donde, es], seq(0.3, 0.7, 0.1, 0.9));
    if (first.kind !== 'complete') throw new Error('expected complete');
    expect(first.before).toBe('kʉñingui gontka urraga');
    expect(first.after).toBe('');
    expect(first.options).toContain('-mba');
    expect(first.options.every((o) => o.startsWith('-'))).toBe(true);
    expect(new Set(first.options).size).toBe(first.options.length);
    expect(first.options.length).toBeLessThanOrEqual(4);
  });

  it('order: the same words, shuffled into another order', () => {
    const exercises = buildExercises(donde, [donde, es], seq(0.3, 0.7, 0.1, 0.9));
    const order = exercises[1];
    if (order.kind !== 'order') throw new Error('expected order');
    expect([...order.words].sort()).toEqual(['gontka', 'shkuarga']);
    expect(order.words).not.toEqual(order.answer);
  });

  it('meaning: the right translation plus others from the course', () => {
    const meaning = buildExercises(donde, [donde, es], seq(0.3, 0.7, 0.1, 0.9))[2];
    if (meaning.kind !== 'meaning') throw new Error('expected meaning');
    expect(meaning.answer).toBe('Vamos en la casa.');
    expect(meaning.options).toContain('Vamos en la casa.');
    expect(meaning.options.length).toBe(4);
  });

  it('never offers a declared variant of the answer as a wrong option (-nba for -mba)', () => {
    const withVariants = lesson('donde', donde.examples, [['-mba', '-nba']]);
    for (const value of [0, 0.25, 0.5, 0.75, 0.99]) {
      const [first] = buildExercises(withVariants, [withVariants, es], seq(value));
      if (first.kind !== 'complete') throw new Error('expected complete');
      expect(first.options).toContain('-mba');
      expect(first.options).not.toContain('-nba');
    }
    expect([...variantsOf('-nba', withVariants)]).toEqual(['suffix:mba']);
    expect(variantsOf('-rga', withVariants).size).toBe(0);
  });

  it('falls back to another kind when the example has no mark or is one word long (with ñ)', () => {
    const saludos = lesson('saludos', [ex('gontkashkua', 'Una palabra.'), ex('ñingui tua', 'otra vez')]);
    const [one, two] = buildExercises(saludos, [saludos, es], seq(0.2, 0.8));
    // one word and no mark: neither complete nor order
    expect(one.kind).toBe('meaning');
    // no mark: order
    expect(two.kind).toBe('order');
  });
});
