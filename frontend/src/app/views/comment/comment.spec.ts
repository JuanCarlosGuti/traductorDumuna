import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommentResponse, TranslatorStatus } from '../../core/models';
import { mount, queryAll, settle, text } from '../../shared/testing';
import { CommentView } from './comment';

const CLAUDE: TranslatorStatus = { available: true, provider: 'anthropic', model: 'claude-opus-5-5' };
const IDEA = 'Jehová nos ayuda a superar las dificultades';

// Made-up Damana: this public repo carries no real sentences from the speakers.
const RESPONSE: CommentResponse = {
  idea: IDEA,
  engine: true,
  searches: [IDEA, 'nos da fuerzas', 'problemas'],
  sentences: [
    {
      source: 'phrases',
      reference: 'frase 3 (Prueba)',
      damana: 'Jehová nainguneka ñingui',
      spanish: 'Jehová nos ayuda en los problemas',
      why: 'Dice casi lo mismo.',
    },
    { source: 'sentences', reference: 'oración 8', damana: 'kʉñingui zhigua nʉnka', spanish: 'tenemos fuerzas', why: null },
  ],
  alsoFound: [{ source: 'phrases', reference: 'frase 5 (Prueba)', damana: 'nʉnka gontka', spanish: 'hizo el agua', why: null }],
  proposal: {
    damana: 'Jehová nainguneka nunka',
    meaning: 'Jehová nos ayuda siempre',
    pieces: [
      { text: 'Jehová nainguneka', reference: 'frase 3 (Prueba)', found: true },
      { text: 'nunka', reference: 'oración 8', found: false },
    ],
    unknownWords: ['nunka'],
    note: 'Se juntaron dos frases.',
    confidence: 0.64,
  },
};

describe('Comentar', () => {
  let fixture: ComponentFixture<CommentView>;
  let http: HttpTestingController;

  const start = async (status: TranslatorStatus = CLAUDE) => {
    fixture = await mount(CommentView);
    http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/translate/status').flush(status);
    await settle(fixture);
  };

  const ask = async (idea: string) => {
    const area = (fixture.nativeElement as HTMLElement).querySelector('textarea')!;
    area.value = idea;
    area.dispatchEvent(new Event('input'));
    await settle(fixture);
    (fixture.nativeElement as HTMLElement).querySelector('form')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
  };

  afterEach(() => http.verify());

  it('sends the idea and shows the waiting notice while Claude works', async () => {
    await start();
    await ask(`  ${IDEA}  `);
    const request = http.expectOne('/api/comment');
    expect(request.request.body).toEqual({ idea: IDEA });
    expect(text(fixture)).toContain('suele tardar entre 10 y 20 s');
    request.flush(RESPONSE);
    await settle(fixture);
    expect(text(fixture)).not.toContain('suele tardar');
  });

  it('shows the built sentence, its pieces, the words outside the corpus and the real sentences', async () => {
    await start();
    await ask(IDEA);
    http.expectOne('/api/comment').flush(RESPONSE);
    await settle(fixture);

    const page = text(fixture);
    expect(page).toContain('Frase para tu comentario');
    expect(page).toContain('Jehová nainguneka nunka');
    expect(page).toContain('Dice: «Jehová nos ayuda siempre»');
    expect(page).toContain('confianza 64 %');
    expect(page).toContain('Estas palabras no están en el corpus');
    expect(page).toContain('(no aparece igual en esa frase)');
    expect(page).toContain('Buscó: Jehová nos ayuda a superar las dificultades · nos da fuerzas · problemas');

    const sentences = queryAll(fixture, '.sentence');
    expect(sentences).toHaveLength(2);
    expect(sentences[0].textContent).toContain('Jehová nainguneka ñingui');
    expect(sentences[0].textContent).toContain('Dice casi lo mismo.');
    expect(sentences[1].textContent).toContain('kʉñingui zhigua nʉnka');
    expect(queryAll(fixture, '[lang="mbp"]').length).toBeGreaterThan(3);
    expect(page).toContain('Otras frases que encontró la búsqueda (1)');
  });

  it('without an engine it explains that only the word search is shown', async () => {
    await start({ available: false, provider: null, model: null });
    await ask(IDEA);
    http.expectOne('/api/comment').flush({ ...RESPONSE, engine: false, proposal: null, alsoFound: [] });
    await settle(fixture);

    const page = text(fixture);
    expect(page).toContain('No hay motor de IA configurado');
    expect(page).toContain('Frases del corpus con palabras de tu idea');
    expect(page).not.toContain('Frase para tu comentario');
  });

  it('shows the server message when the request fails', async () => {
    await start();
    await ask(IDEA);
    http
      .expectOne('/api/comment')
      .flush({ message: 'La clave ANTHROPIC_API_KEY no es válida' }, { status: 502, statusText: 'Bad Gateway' });
    await settle(fixture);
    expect(queryAll(fixture, '[role="alert"]')[0].textContent).toContain('ANTHROPIC_API_KEY no es válida');
  });
});
