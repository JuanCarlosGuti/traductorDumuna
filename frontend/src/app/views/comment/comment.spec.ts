import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommentResponse, TranslatorStatus } from '../../core/models';
import { mount, queryAll, settle, text } from '../../shared/testing';
import { CommentView } from './comment';

const CLAUDE: TranslatorStatus = { available: true, provider: 'anthropic', model: 'claude-opus-5-5' };
const IDEA = 'Jehová nos ayuda a superar las dificultades';

// Made-up Damana: this public repo carries no real sentences from the speakers.
const HELP = { source: 'phrases' as const, reference: 'frase 3 (Prueba)', damana: 'Jehová nainguneka ñingui', spanish: 'Jehová nos ayuda en los problemas' };
const STRENGTH = { source: 'sentences' as const, reference: 'oración 8', damana: 'kʉñingui zhigua nʉnka', spanish: 'tenemos fuerzas' };

const RESPONSE: CommentResponse = {
  idea: IDEA,
  engine: true,
  simpler: ['Jehová nos ayuda cuando tenemos problemas', 'Jehová nos da fuerzas'],
  searches: [IDEA, 'Jehová nos ayuda cuando tenemos problemas', 'Jehová nos da fuerzas', 'problemas'],
  suggestions: [
    { damana: 'Jehová nainguneka ñingui', meaning: 'Jehová nos ayuda en los problemas', closeness: 'same', note: 'Frase real tal cual.', unknownWords: [], sources: [HELP] },
    {
      damana: 'Jehová nainguneka. Nunka zhigua',
      meaning: 'Jehová nos ayuda. Nos da fuerzas',
      closeness: 'close',
      note: 'Se juntaron dos frases.',
      unknownWords: ['Nunka'],
      sources: [HELP, STRENGTH],
    },
    { damana: 'kʉñingui zhigua', meaning: 'tenemos fuerzas', closeness: 'part', note: '', unknownWords: [], sources: [] },
  ],
  sentences: [],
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
    expect(text(fixture)).toContain('suele tardar unos 10 s');
    request.flush(RESPONSE);
    await settle(fixture);
    expect(text(fixture)).not.toContain('suele tardar');
  });

  it('shows each suggestion with how close it is, its meaning, its warnings and its sources', async () => {
    await start();
    await ask(IDEA);
    http.expectOne('/api/comment').flush(RESPONSE);
    await settle(fixture);

    expect(text(fixture)).toContain('Tu idea dicha más sencillo: «Jehová nos ayuda cuando tenemos problemas» · «Jehová nos da fuerzas»');
    const cards = queryAll(fixture, '.suggestion');
    expect(cards).toHaveLength(3);
    expect(cards.map((c) => c.querySelector('.closeness')!.textContent!.trim())).toEqual([
      'dice lo mismo',
      'idea parecida',
      'dice una parte',
    ]);
    expect(cards[1].querySelector('.closeness')!.classList).toContain('close');
    expect(cards[0].textContent).toContain('Dice: «Jehová nos ayuda en los problemas»');
    expect(cards[1].textContent).toContain('Estas palabras no están en el corpus');
    expect(cards[1].textContent).toContain('De dónde sale (2 frases reales)');
    expect(cards[1].textContent).toContain('kʉñingui zhigua nʉnka');
    expect(cards[2].querySelector('details')).toBeNull();
    expect(queryAll(fixture, '[lang="mbp"]').length).toBeGreaterThan(4);
  });

  it('says so when nothing in the corpus can say the idea', async () => {
    await start();
    await ask(IDEA);
    http.expectOne('/api/comment').flush({ ...RESPONSE, suggestions: [] });
    await settle(fixture);
    expect(text(fixture)).toContain('No encontré en el corpus con qué decir esta idea');
  });

  it('without an engine it shows the word search with a notice', async () => {
    await start({ available: false, provider: null, model: null });
    await ask(IDEA);
    http.expectOne('/api/comment').flush({ ...RESPONSE, engine: false, simpler: [], suggestions: [], sentences: [HELP] });
    await settle(fixture);

    expect(text(fixture)).toContain('No hay motor de IA configurado');
    expect(queryAll(fixture, '.sentence')[0].textContent).toContain('Jehová nainguneka ñingui');
    expect(queryAll(fixture, '.suggestion')).toHaveLength(0);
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
