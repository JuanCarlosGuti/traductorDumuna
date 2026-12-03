import Anthropic from '@anthropic-ai/sdk';
import { BadRequestException } from '@nestjs/common';
import Database from 'better-sqlite3';
import { runMigrations } from '../database/migrations';
import { PendingRepository } from '../pending/pending.repository';
import { CorpusRepository } from '../query/corpus.repository';
import { RetrievalService } from '../query/retrieval.service';
import { TranslationService } from '../translation/translation.service';
import { TranslationsRepository } from '../translation/translations.repository';
import { CLAUDE_MODEL, TranslatorConfig } from '../translation/translator-config.provider';
import { ValidatedRepository } from '../translation/validated.repository';
import { CommentService } from './comment.service';

// Made-up Damana built from sample words: this public repo carries no real
// sentences from the speakers.
const HELP = 'Jehová nainguneka ñingui';
const STRENGTH = 'kʉñingui zhigua nʉnka';
const IDEA = 'Jehová nos ayuda a superar las dificultades';

describe('CommentService', () => {
  let db: Database.Database;
  let retrieval: RetrievalService;

  beforeEach(() => {
    db = new Database(':memory:');
    runMigrations(db);
    const phrase = db.prepare(
      "INSERT INTO phrases (source, damana, spanish, notes, domain) VALUES ('Prueba', ?, ?, NULL, 'everyday')",
    );
    phrase.run(HELP, 'Jehová nos ayuda en los problemas');
    // Shares no word with the idea: only a reworded search can find it.
    phrase.run(STRENGTH, 'tenemos fuerzas cada día');
    db.prepare(
      `INSERT INTO sentences (external_id, damana, spanish, status, source, domain)
       VALUES ('b1', 'Jehová nʉnka gontka', 'Jehová hizo el agua', 'approved', 'lfb', 'biblical')`,
    ).run();
    db.prepare(
      "INSERT INTO vocabulary (spanish, damana, category, notes, source) VALUES ('ayudar', 'guneka', 'Verbos', NULL, 'dic')",
    ).run();
    retrieval = new RetrievalService(new CorpusRepository(db));
  });

  afterEach(() => db.close());

  function createService(client: unknown, config: TranslatorConfig): CommentService {
    const translation = new TranslationService(
      client as Anthropic | null,
      config,
      retrieval,
      new TranslationsRepository(db),
      new PendingRepository(db),
      new ValidatedRepository(db),
    );
    return new CommentService(translation, retrieval);
  }

  const reply = (json: unknown) => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(json) }] });

  /** Number given to a sentence in the candidates list the engine received. */
  const numberOf = (prompt: string, damana: string): number => {
    const line = prompt.split('\n').find((l) => l.endsWith(`] ${damana}`));
    return Number(line?.match(/^\[(\d+)\]/)?.[1]);
  };

  it('knows which Damana words are in the corpus: ʉ ≠ u and ñ ≠ n', () => {
    expect(retrieval.isAttestedWord('nʉnka')).toBe(true);
    expect(retrieval.isAttestedWord('NʉNKA')).toBe(true);
    expect(retrieval.isAttestedWord('nunka')).toBe(false);
    expect(retrieval.isAttestedWord('ñingui')).toBe(true);
    expect(retrieval.isAttestedWord('ningui')).toBe(false);
    expect(retrieval.isAttestedWord('guneka')).toBe(true); // from the dictionary
  });

  it('without an engine it answers with the word search alone', async () => {
    const r = await createService(null, { provider: null, model: '' }).suggest(`  ${IDEA} `);
    expect(r.engine).toBe(false);
    expect(r.idea).toBe(IDEA);
    expect(r.searches).toEqual([IDEA]);
    expect(r.sentences[0]).toEqual(expect.objectContaining({ damana: HELP, why: null }));
    expect(r.sentences.map((s) => s.damana)).not.toContain(STRENGTH);
    expect(r.proposal).toBeNull();
  });

  it('rejects an idea that is only blank space', async () => {
    await expect(createService(null, { provider: null, model: '' }).suggest('   ')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('searches with the reworded idea, takes the sentences from the corpus and checks the proposal', async () => {
    const create = jest
      .fn()
      .mockResolvedValueOnce(reply({ searches: ['fuerzas cada día', IDEA, 'problemas'] }))
      .mockImplementationOnce(async (params: { messages: { content: string }[] }) => {
        const prompt = params.messages[0].content;
        const help = numberOf(prompt, HELP);
        const strength = numberOf(prompt, STRENGTH);
        return reply({
          chosen: [
            { number: help, why: 'Dice casi lo mismo.' },
            { number: 99, why: 'no es un candidato' },
            { number: help, why: 'repetida' },
            { number: strength, why: '' },
          ],
          // nunka and ningui are misspelt on purpose: u for ʉ, n for ñ.
          proposal: 'Jehová nainguneka nunka ningui',
          meaning: 'Jehová nos ayuda',
          pieces: [
            { text: 'Jehová nainguneka', number: help },
            { text: 'zhigua', number: strength },
            { text: 'gontka', number: strength },
            { text: 'nʉnka', number: 99 },
          ],
          note: 'Se juntaron dos frases.',
          confidence: 1.4,
        });
      });
    const service = createService({ messages: { create } }, { provider: 'anthropic', model: CLAUDE_MODEL });

    const r = await service.suggest(IDEA);

    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[0][0].messages[0].content).toBe(`IDEA: ${IDEA}`);
    const composeCall = create.mock.calls[1][0];
    expect(composeCall.output_config.format.schema.required).toContain('proposal');
    expect(composeCall.messages[0].content).toContain(STRENGTH); // found only by a reworded search

    expect(r.engine).toBe(true);
    expect(r.searches).toEqual([IDEA, 'fuerzas cada día', 'problemas']);
    expect(r.sentences).toEqual([
      expect.objectContaining({ damana: HELP, spanish: 'Jehová nos ayuda en los problemas', why: 'Dice casi lo mismo.' }),
      expect.objectContaining({ damana: STRENGTH, why: null }),
    ]);
    expect(r.alsoFound.map((s) => s.damana)).not.toContain(HELP);
    expect(r.proposal).toEqual({
      damana: 'Jehová nainguneka nunka ningui',
      meaning: 'Jehová nos ayuda',
      pieces: [
        { text: 'Jehová nainguneka', reference: expect.stringContaining('frase'), found: true },
        { text: 'zhigua', reference: expect.stringContaining('frase'), found: true },
        { text: 'gontka', reference: expect.stringContaining('frase'), found: false },
      ],
      unknownWords: ['nunka', 'ningui'],
      note: 'Se juntaron dos frases.',
      confidence: 1,
    });
  });

  it('an empty proposal means there is none', async () => {
    const create = jest
      .fn()
      .mockResolvedValueOnce(reply({ searches: [] }))
      .mockResolvedValueOnce(
        reply({ chosen: [], proposal: '', meaning: '', pieces: [], note: 'Nada encaja.', confidence: 0 }),
      );
    const r = await createService({ messages: { create } }, { provider: 'anthropic', model: CLAUDE_MODEL }).suggest(IDEA);
    expect(r.proposal).toBeNull();
    expect(r.sentences).toEqual([]);
    expect(r.alsoFound[0].damana).toBe(HELP);
  });

  it('with nothing found it does not make the second call', async () => {
    const create = jest.fn().mockResolvedValueOnce(reply({ searches: ['xyz'] }));
    const r = await createService({ messages: { create } }, { provider: 'anthropic', model: CLAUDE_MODEL }).suggest(
      'qwerty asdfg',
    );
    expect(create).toHaveBeenCalledTimes(1);
    expect(r).toEqual(expect.objectContaining({ engine: true, sentences: [], alsoFound: [], proposal: null }));
  });
});
