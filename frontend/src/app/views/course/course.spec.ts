import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';
import { CourseExample, CourseLesson } from '../../core/models';
import { mount, queryAll, settle, text } from '../../shared/testing';
import { CourseView, PROGRESS_KEY } from './course';

const ex = (damana: string, spanish: string, mark: string | null, gloss: CourseExample['gloss'] = []): CourseExample => ({
  damana,
  spanish,
  mark,
  attestedSource: 'sentences',
  attestedRef: 'x',
  gloss,
});

const LESSONS: CourseLesson[] = [
  {
    slug: 'es-y-esta',
    position: 1,
    title: 'Es y está: nʉnka y nuka',
    status: 'hypothesis',
    explanation: 'nʉnka al final dice cómo es algo.',
    pattern: 'cosa + cómo es + nʉnka',
    variants: [],
    section: 'Frases sencillas',
    examples: [
      ex('shkua tua nʉnka', 'El uno es.', 'nʉnka', [
        { word: 'shkua', meaning: 'uno', base: null },
        { word: 'tua', meaning: null, base: null },
        { word: 'nʉnka', meaning: 'es', base: null },
      ]),
      ex('urraga gontka nuka', 'La casa está.', 'nuka'),
    ],
  },
  {
    slug: 'donde',
    position: 2,
    title: 'Dónde: -mba y -rga',
    status: 'set_phrases',
    explanation: 'Se pega al lugar.',
    pattern: null,
    variants: [['-mba', '-nba']],
    section: 'Predicar',
    examples: [
      ex('kʉñingui gontka urragamba', 'El cielo en la casa.', '-mba', [
        { word: 'urragamba', meaning: 'casa', base: 'urraga' },
      ]),
      ex('shkuarga gontka', 'Hacia el uno.', '-rga'),
    ],
  },
];

describe('Curso', () => {
  let fixture: ComponentFixture<CourseView>;
  let http: HttpTestingController;

  const start = async (lessons: CourseLesson[] = LESSONS) => {
    fixture = await mount(CourseView);
    http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/course').flush(lessons);
    await settle(fixture);
  };

  const click = async (el: HTMLElement) => {
    el.click();
    await settle(fixture);
  };

  const button = (label: string | RegExp) =>
    queryAll(fixture, 'button').find((b) =>
      typeof label === 'string' ? b.textContent?.trim() === label : label.test(b.textContent ?? ''),
    )!;

  beforeEach(() => {
    localStorage.removeItem(PROGRESS_KEY);
    // deterministic shuffles
    vi.spyOn(Math, 'random').mockReturnValue(0);
  });

  afterEach(() => {
    http.verify();
    vi.restoreAllMocks();
  });

  it('lists the lessons with their status and number of sentences', async () => {
    await start();
    expect(queryAll(fixture, '.lesson-card').length).toBe(2);
    expect(text(fixture)).toContain('Es y está: nʉnka y nuka');
    expect(text(fixture)).toContain('por confirmar');
    expect(text(fixture)).toContain('frases hechas');
    expect(text(fixture)).toContain('2 oraciones');
  });

  it('groups the lessons under their section and numbers them inside it', async () => {
    await start();
    expect(queryAll(fixture, 'h2.section-title').map((h) => h.textContent?.trim())).toEqual(['Frases sencillas', 'Predicar']);
    const numbers = queryAll(fixture, '.lesson-card .small:first-child').map((s) => s.textContent?.trim());
    expect(numbers).toEqual(['Lección 1', 'Lección 1']);
  });

  it('opening a lesson shows the explanation, the pattern and the sentences with the mark highlighted (ʉ intact)', async () => {
    await start();
    await click(queryAll(fixture, '.lesson-card')[0]);
    expect(text(fixture)).toContain('nʉnka al final dice cómo es algo.');
    expect(text(fixture)).toContain('cosa + cómo es + nʉnka');
    expect(queryAll(fixture, 'mark.mark').map((m) => m.textContent)).toEqual(['nʉnka', 'nuka']);
    expect(queryAll(fixture, 'p.damana[lang="mbp"]').length).toBe(2);
  });

  it('the word-by-word gloss shows the base + affix and «—» when the meaning is not known', async () => {
    await start();
    await click(queryAll(fixture, '.lesson-card')[1]);
    await click(button(/Ver palabra por palabra/));
    const items = queryAll(fixture, '.gloss li').map((li) =>
      Array.from(li.querySelectorAll('span')).map((s) => s.textContent?.trim()),
    );
    expect(items).toEqual([['urraga + -mba', 'casa']]);
    await click(button('← Todas las lecciones'));
    await click(queryAll(fixture, '.lesson-card')[0]);
    await click(button(/Ver palabra por palabra/));
    expect(text(fixture)).toContain('—');
  });

  it('practice: a right answer says «¡Bien!», a wrong one shows the answer, and the best score is saved', async () => {
    await start();
    await click(queryAll(fixture, '.lesson-card')[0]);
    await click(button(/Practicar/));
    expect(text(fixture)).toContain('ejercicio 1 de 2');

    // 1: complete «shkua tua ___» with nʉnka
    expect(text(fixture)).toContain('Completa la oración');
    expect(text(fixture)).toContain('shkua tua ___');
    await click(button('nʉnka'));
    expect(text(fixture)).toContain('¡Bien!');
    await click(button('Siguiente'));

    // 2: order the words of «urraga gontka nuka», in the wrong order on purpose
    expect(text(fixture)).toContain('Ordena las palabras');
    const words = () => queryAll(fixture, '.options .word-chip').filter((b) => !(b as HTMLButtonElement).disabled);
    while (words().length) await click(words()[words().length - 1]);
    await click(button('Comprobar'));
    expect(text(fixture)).toContain('No esta vez.');
    expect(text(fixture)).toContain('La respuesta es urraga gontka nuka');

    await click(button('Ver resultado'));
    expect(text(fixture)).toContain('Acertaste 1 de 2');
    expect(JSON.parse(localStorage.getItem(PROGRESS_KEY)!)).toEqual({ 'es-y-esta': { best: 1, total: 2 } });

    await click(button('Volver a la lección'));
    await click(button('← Todas las lecciones'));
    expect(text(fixture)).toContain('mejor resultado: 1 de 2');
  });

  it('without a course it suggests running the importer', async () => {
    await start([]);
    expect(text(fixture)).toContain('No hay curso');
  });

  it('if the load fails it says so', async () => {
    fixture = await mount(CourseView);
    http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/course').error(new ProgressEvent('error'));
    await settle(fixture);
    expect(text(fixture)).toContain('No se pudo cargar el curso');
  });
});
