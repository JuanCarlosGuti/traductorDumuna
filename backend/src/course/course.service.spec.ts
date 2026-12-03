import Database from 'better-sqlite3';
import { runMigrations } from '../database/migrations';
import { CorpusRepository } from '../query/corpus.repository';
import { CourseRepository } from './course.repository';
import { CourseService } from './course.service';

describe('CourseService', () => {
  let db: Database.Database;
  let service: CourseService;

  beforeEach(() => {
    db = new Database(':memory:');
    runMigrations(db);
    const vocab = db.prepare('INSERT INTO vocabulary (spanish, damana, category, notes, source) VALUES (?, ?, NULL, NULL, ?)');
    vocab.run('Casa', 'Urraga', 'diccionario wiwa');
    vocab.run('Es', 'Nʉnka', 'diccionario wiwa');
    vocab.run('Verb: Hacer', 'Awa', 'diccionario wiwa');
    vocab.run('Igual, lo mismo', 'Ñingui', 'diccionario wiwa');
    vocab.run('Hermano', 'Ranshatu', 'diccionario wiwa');
    vocab.run('cómo', 'inzhina', 'elicitation');
    vocab.run('padre', 'ade', 'diccionario wiwa');
    const lesson = db.prepare(
      'INSERT INTO course_lessons (slug, position, title, status, explanation, pattern) VALUES (?, ?, ?, ?, ?, ?)',
    );
    lesson.run('donde', 2, 'Dónde: -mba', 'hypothesis', 'Se pega -mba.', 'lugar + -mba');
    lesson.run('es', 1, 'Es y está', 'hypothesis', 'nʉnka es «es».', null);
    db.prepare("UPDATE course_lessons SET variants = '[[\"-mba\",\"-nba\"]]' WHERE slug = 'donde'").run();
    const example = db.prepare(
      `INSERT INTO course_examples (lesson_slug, position, damana, spanish, mark, attested_source, attested_ref)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    );
    example.run('donde', 1, 'urragamba gontka', 'Uno en la casa.', '-mba', 'sentences', 's1');
    example.run('donde', 2, 'ranshade gontka', 'Mi papá es uno.', 'ransh-', 'sentences', 's2');
    example.run('es', 2, 'ñingui nunka', 'Lo mismo.', null, 'phrases', '7');
    example.run('es', 1, 'Awa nʉnka ranshatu', 'Es mi tío.', 'nʉnka', 'sentences', 'elic_1');
    example.run('es', 3, '¿Inzhina gontka?', '¿Cómo es?', 'inzhina', 'phrases', '67');
    service = new CourseService(new CourseRepository(db), new CorpusRepository(db));
  });

  afterEach(() => db.close());

  it('returns the lessons in order with their examples in order and where each was found', () => {
    const lessons = service.lessons();
    expect(lessons.map((l) => l.slug)).toEqual(['es', 'donde']);
    expect(lessons[0].examples.map((e) => e.damana)).toEqual(['Awa nʉnka ranshatu', 'ñingui nunka', '¿Inzhina gontka?']);
    expect(lessons[0].examples[0]).toMatchObject({ mark: 'nʉnka', attestedSource: 'sentences', attestedRef: 'elic_1' });
    expect(lessons[1]).toMatchObject({ title: 'Dónde: -mba', status: 'hypothesis', pattern: 'lugar + -mba', variants: [['-mba', '-nba']] });
    expect(lessons[0].variants).toEqual([]);
    expect(lessons[0].section).toBeNull();
  });

  it('gives the base of the word that carries the lesson affix and its meaning when the translation confirms it', () => {
    const [, donde] = service.lessons();
    expect(donde.examples[0].gloss).toEqual([
      { word: 'urragamba', meaning: 'casa', base: 'urraga' },
      { word: 'gontka', meaning: null, base: null },
    ]);
    // prefix: ranshade - «ransh-» = ade «padre»; «papá» in the translation counts as padre
    expect(donde.examples[1].gloss[0]).toEqual({ word: 'ranshade', meaning: 'padre', base: 'ade' });
  });

  it('only shows a dictionary meaning that the sentence translation confirms', () => {
    const [es] = service.lessons();
    expect(es.examples[0].gloss).toEqual([
      // the dictionary says «hacer»: not in «Es mi tío», so nothing is shown
      { word: 'Awa', meaning: null, base: null },
      { word: 'nʉnka', meaning: 'es', base: null },
      // «hermano» is not «tío»: a wrong meaning is worse than none
      { word: 'ranshatu', meaning: null, base: null },
    ]);
  });

  it('accepts small words such as «cómo», and keeps ʉ ≠ u and ñ ≠ n', () => {
    const [es] = service.lessons();
    expect(es.examples[1].gloss).toEqual([
      { word: 'ñingui', meaning: 'lo mismo', base: null },
      // nunka is not nʉnka: no meaning
      { word: 'nunka', meaning: null, base: null },
    ]);
    expect(es.examples[2].gloss[0]).toEqual({ word: 'Inzhina', meaning: 'cómo', base: null });
  });

  it('without a course it returns an empty list', () => {
    db.exec('DELETE FROM course_examples; DELETE FROM course_lessons;');
    expect(service.lessons()).toEqual([]);
  });
});
