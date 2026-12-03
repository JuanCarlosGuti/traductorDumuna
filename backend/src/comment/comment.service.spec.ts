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
const CLAUDE: TranslatorConfig = { provider: 'anthropic', model: CLAUDE_MODEL };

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
    // Shares no word with the idea: only a simpler version can find it.
    phrase.run(STRENGTH, 'tenemos fuerzas cada día');
    db.prepare(
      `INSERT INTO sentences (external_id, damana, spanish, status, source, domain)
       VALUES ('b1', 'Jehová nʉnka gontka', 'Jehová hizo el agua', 'approved', 'lfb', 'biblical')`,
    ).run();
    db.prepare(
      "INSERT INTO vocabulary (spanish, damana, category, notes, source) VALUES ('fuerzas', 'dʉma', 'Otros', NULL, 'dic')",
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
    expect(retrieval.isAttestedWord('dʉma')).toBe(true); // from the dictionary
  });

  it('without an engine it answers with the word search alone', async () => {
    const r = await createService(null, { provider: null, model: '' }).suggest(`  ${IDEA} `);
    expect(r).toEqual(
      expect.objectContaining({ idea: IDEA, engine: false, simpler: [], searches: [IDEA], suggestions: [] }),
    );
    expect(r.sentences[0]).toEqual(expect.objectContaining({ damana: HELP }));
    expect(r.sentences.map((s) => s.damana)).not.toContain(STRENGTH);
  });

  it('rejects an idea that is only blank space', async () => {
    await expect(createService(null, { provider: null, model: '' }).suggest('   ')).rejects.toThrow(
      BadRequestException,
    );
  });

  it('searches with the simpler versions and builds suggestions whose sources come from the corpus', async () => {
    const create = jest
      .fn()
      .mockResolvedValueOnce(reply({ simpler: ['tenemos fuerzas cada día'], searches: ['problemas', IDEA] }))
      .mockImplementationOnce(async (params: { messages: { content: string }[] }) => {
        const prompt = params.messages[0].content;
        const help = numberOf(prompt, HELP);
        const strength = numberOf(prompt, STRENGTH);
        return reply({
          suggestions: [
            { damana: HELP, meaning: 'Jehová nos ayuda', closeness: 'same', sources: [help], note: 'Frase real.' },
            {
              // Nunka and ningui are misspelt on purpose: u for ʉ, n for ñ.
              damana: 'Jehová nainguneka. Nunka dʉma ningui',
              meaning: 'Jehová nos ayuda. Nos da fuerzas',
              closeness: 'close',
              sources: [help, strength, 99, help],
              note: 'Se juntaron dos frases.',
            },
            { damana: `${HELP} `, meaning: 'repetida', closeness: 'same', sources: [help], note: '' },
            { damana: 'kʉñingui zhigua', meaning: 'tenemos fuerzas', closeness: 'muy cerca', sources: [], note: '' },
          ],
        });
      });
    const r = await createService({ messages: { create } }, CLAUDE).suggest(IDEA);

    expect(create).toHaveBeenCalledTimes(2);
    expect(create.mock.calls[0][0].messages[0].content).toBe(`IDEA: ${IDEA}`);
    const compose = create.mock.calls[1][0];
    expect(compose.output_config.format.schema.required).toEqual(['suggestions']);
    expect(compose.messages[0].content).toContain(STRENGTH); // found only by a simpler version
    expect(compose.messages[0].content).toContain('DICTIONARY:\n- fuerzas = dʉma');

    expect(r.engine).toBe(true);
    expect(r.simpler).toEqual(['tenemos fuerzas cada día']);
    expect(r.searches).toEqual([IDEA, 'tenemos fuerzas cada día', 'problemas']);
    expect(r.sentences).toEqual([]);
    expect(r.suggestions).toHaveLength(3);
    expect(r.suggestions[0]).toEqual({
      damana: HELP,
      meaning: 'Jehová nos ayuda',
      closeness: 'same',
      note: 'Frase real.',
      unknownWords: [],
      sources: [expect.objectContaining({ damana: HELP, spanish: 'Jehová nos ayuda en los problemas' })],
    });
    expect(r.suggestions[1].sources.map((s) => s.damana)).toEqual([HELP, STRENGTH]);
    expect(r.suggestions[1].unknownWords).toEqual(['Nunka', 'ningui']);
    expect(r.suggestions[2].closeness).toBe('part');
  });

  it('with nothing found it does not make the second call', async () => {
    const create = jest.fn().mockResolvedValueOnce(reply({ simpler: [], searches: ['xyz'] }));
    const r = await createService({ messages: { create } }, CLAUDE).suggest('qwerty asdfg');
    expect(create).toHaveBeenCalledTimes(1);
    expect(r).toEqual(expect.objectContaining({ engine: true, suggestions: [], sentences: [] }));
  });
});
