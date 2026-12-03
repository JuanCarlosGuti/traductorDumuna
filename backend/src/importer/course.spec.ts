import { CorpusSource } from '../query/query.enums';
import {
  comparableDamana,
  CorpusAttestation,
  markFits,
  markKind,
  parseCourseFile,
  planCourse,
} from './course';

const file = (lecciones: unknown[]) => ({ lecciones });

describe('parseCourseFile', () => {
  it('maps the Spanish keys and status values, and fixes ü → ʉ in the Damana', () => {
    const [lesson] = parseCourseFile(
      file([
        {
          id: 'es-y-esta',
          titulo: 'Es y está',
          estado: 'hipótesis',
          explicacion: 'nʉnka es «es».',
          patron: '… nʉnka',
          ejemplos: [{ damana: 'shkua tua nünka', espanol: 'El uno es.', marca: 'nünka' }],
        },
      ]),
    );
    expect(lesson).toEqual({
      slug: 'es-y-esta',
      title: 'Es y está',
      status: 'hypothesis',
      explanation: 'nʉnka es «es».',
      pattern: '… nʉnka',
      variants: [],
      section: null,
      examples: [{ damana: 'shkua tua nʉnka', spanish: 'El uno es.', mark: 'nʉnka' }],
    });
  });

  it('reads the section of each lesson (optional)', () => {
    const lessons = parseCourseFile(
      file([
        { id: 'a', titulo: 't', estado: 'frases', explicacion: 'x', seccion: ' Comentar en la reunión ', ejemplos: [] },
        { id: 'b', titulo: 't', estado: 'frases', explicacion: 'x', ejemplos: [] },
      ]),
    );
    expect(lessons.map((l) => l.section)).toEqual(['Comentar en la reunión', null]);
  });

  it('accepts frases and regla, and an example without a mark', () => {
    const lessons = parseCourseFile(
      file([
        { id: 'saludos', titulo: 'Saludar', estado: 'frases', explicacion: 'x', ejemplos: [{ damana: 'Gontká tua múkʉ', espanol: 'Una frase' }] },
        { id: 'plural', titulo: 'Varios', estado: 'regla', explicacion: 'x', ejemplos: [] },
      ]),
    );
    expect(lessons.map((l) => l.status)).toEqual(['set_phrases', 'rule']);
    expect(lessons[0].examples[0].mark).toBeNull();
    expect(lessons[0].pattern).toBeNull();
  });

  it('reads the variant groups, fixing ü → ʉ and dropping groups of one', () => {
    const [lesson] = parseCourseFile(
      file([
        { id: 'donde', titulo: 't', estado: 'hipotesis', explicacion: 'x', variantes: [['-mba', '-nba'], ['-kurra'], ['nünka', 'nunka']], ejemplos: [] },
      ]),
    );
    expect(lesson.variants).toEqual([
      ['-mba', '-nba'],
      ['nʉnka', 'nunka'],
    ]);
    expect(() =>
      parseCourseFile(file([{ id: 'a', titulo: 't', estado: 'frases', explicacion: 'x', variantes: ['-mba'], ejemplos: [] }])),
    ).toThrow('variantes');
  });

  it('rejects a malformed file with a message that says where', () => {
    expect(() => parseCourseFile({})).toThrow('lecciones');
    expect(() => parseCourseFile(file([{ id: 'Con Espacios', titulo: 't', estado: 'frases', explicacion: 'x', ejemplos: [] }]))).toThrow('lesson 1');
    expect(() => parseCourseFile(file([{ id: 'a', titulo: 't', estado: 'otro', explicacion: 'x', ejemplos: [] }]))).toThrow('estado');
    expect(() =>
      parseCourseFile(
        file([
          { id: 'a', titulo: 't', estado: 'frases', explicacion: 'x', ejemplos: [] },
          { id: 'a', titulo: 't', estado: 'frases', explicacion: 'x', ejemplos: [] },
        ]),
      ),
    ).toThrow('repeated');
  });
});

describe('marks', () => {
  it('a hyphen in front is a suffix, at the end a prefix, none a whole word', () => {
    expect(markKind('-mba')).toBe('suffix');
    expect(markKind('ransh-')).toBe('prefix');
    expect(markKind('nʉnka')).toBe('word');
  });

  it('checks the mark against the tokens of the sentence, with ʉ ≠ u and ñ ≠ n', () => {
    expect(markFits('kʉñingui gontka urragamba', '-mba')).toBe(true);
    expect(markFits('ranshade gontka shkua', 'ransh-')).toBe(true);
    expect(markFits('shkua tua nʉnka', 'nʉnka')).toBe(true);
    expect(markFits('shkua tua nunka', 'nʉnka')).toBe(false);
    expect(markFits('ñingui tua ukurra', 'ñingui')).toBe(true);
    expect(markFits('ningui tua ukurra', 'ñingui')).toBe(false);
    // the suffix needs something before it
    expect(markFits('mba', '-mba')).toBe(false);
  });
});

describe('planCourse', () => {
  const attestation = new CorpusAttestation([
    { source: CorpusSource.sentences, ref: 's1', damana: 'shkua tua nʉnka' },
    { source: CorpusSource.phrases, ref: '46', damana: 'Gontká tua múkʉ' },
    { source: CorpusSource.sentences, ref: 'o3', damana: 'ñingui tua ukurra' },
  ]);

  it('keeps attested examples with where they were found; capitals, accents and punctuation do not matter', () => {
    const plan = planCourse(
      parseCourseFile(
        file([
          {
            id: 'muestra',
            titulo: 't',
            estado: 'frases',
            explicacion: 'x',
            ejemplos: [
              { damana: 'gontka tua mukʉ.', espanol: 'Una frase' },
              { damana: 'Ñingui tua ukurra', espanol: 'otra vez al monte', marca: 'ñingui' },
            ],
          },
        ]),
      ),
      attestation,
    );
    expect(plan.rejected).toEqual([]);
    expect(plan.lessons[0].examples.map((e) => [e.source, e.ref, e.mark])).toEqual([
      ['phrases', '46', null],
      ['sentences', 'o3', 'ñingui'],
    ]);
  });

  it('rejects what is not in the corpus (u instead of ʉ is another sentence) and drops a mark that is not there', () => {
    const plan = planCourse(
      parseCourseFile(
        file([
          {
            id: 'es',
            titulo: 't',
            estado: 'hipotesis',
            explicacion: 'x',
            ejemplos: [
              { damana: 'shkua tua nunka', espanol: 'El uno es.' },
              { damana: 'shkua tua nʉnka', espanol: 'El uno es.', marca: '-mba' },
            ],
          },
        ]),
      ),
      attestation,
    );
    expect(plan.rejected).toEqual([
      { lesson: 'es', damana: 'shkua tua nunka', reason: 'not in the corpus' },
      { lesson: 'es', damana: 'shkua tua nʉnka', reason: 'mark «-mba» not in the sentence (dropped)' },
    ]);
    expect(plan.lessons[0].examples).toHaveLength(1);
    expect(plan.lessons[0].examples[0].mark).toBeNull();
  });

  it('comparableDamana keeps ʉ and ñ and drops punctuation and accents', () => {
    expect(comparableDamana('¿Shkua mʉnka?')).toBe('shkua mʉnka');
    expect(comparableDamana('Gontkandzina tuá  ñingui.')).toBe('gontkandzina tua ñingui');
  });
});
