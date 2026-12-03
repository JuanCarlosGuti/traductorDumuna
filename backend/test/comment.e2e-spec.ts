import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import Database from 'better-sqlite3';
import request from 'supertest';
import { CommentModule } from '../src/comment/comment.module';
import { configureApp } from '../src/configure-app';
import { DB_CONNECTION } from '../src/database/database.constants';
import { DatabaseModule } from '../src/database/database.module';
import { QueryModule } from '../src/query/query.module';
import { ANTHROPIC_CLIENT } from '../src/translation/anthropic.provider';
import { TRANSLATOR_CONFIG } from '../src/translation/translator-config.provider';
import { TranslationModule } from '../src/translation/translation.module';

// Without an engine the comment assistant still answers with the word search:
// real sentences, no proposal. Made-up Damana: no speakers' sentences here.
describe('Comment assistant (e2e, no engine configured)', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [DatabaseModule.forRoot({ dbPath: ':memory:' }), QueryModule, TranslationModule, CommentModule],
    })
      .overrideProvider(ANTHROPIC_CLIENT)
      .useValue(null)
      .overrideProvider(TRANSLATOR_CONFIG)
      .useValue({ provider: null, model: '' })
      .compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    app
      .get<Database.Database>(DB_CONNECTION)
      .prepare(
        "INSERT INTO phrases (source, damana, spanish, notes, domain) VALUES ('Prueba', 'Jehová nainguneka ñingui', 'Jehová nos ayuda siempre', NULL, 'everyday')",
      )
      .run();
  });

  afterAll(async () => app.close());

  it('POST /api/comment returns the real sentences that share words with the idea', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/comment')
      .send({ idea: 'Jehová nos ayuda en las dificultades' })
      .expect(201);
    expect(res.body).toEqual({
      idea: 'Jehová nos ayuda en las dificultades',
      engine: false,
      searches: ['Jehová nos ayuda en las dificultades'],
      sentences: [expect.objectContaining({ damana: 'Jehová nainguneka ñingui', why: null })],
      alsoFound: [],
      proposal: null,
    });
  });

  it('POST /api/comment rejects an empty or blank idea with 400', async () => {
    await request(app.getHttpServer()).post('/api/comment').send({ idea: '' }).expect(400);
    await request(app.getHttpServer()).post('/api/comment').send({ idea: '   ' }).expect(400);
    await request(app.getHttpServer()).post('/api/comment').send({}).expect(400);
  });
});
