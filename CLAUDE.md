# Corpus Damana App

Study app for Damana (dʉmʉna), the language of the Wiwa people
(Sierra Nevada de Santa Marta, Colombia). User: developer experienced
with TypeScript/Angular and backend work.

The codebase, docs and tooling are in English. What Spanish-speaking users
and the native speakers see stays in Spanish: the UI text, user-facing error
messages, the corpus data and the Excel files exchanged with the speakers
(their sheet names and column headers are part of that data contract).

Owner decision (Dec 2, 2026): the English translation and the move of the
real corpus to a private repo were done in Nov 2026 for an external AI
evaluation project that is now over. The repo STAYS public and in English
anyway: the sensitive part (the corpus and the speakers' files) already
lives in the private data repo, and reverting 363 files for a cosmetic gain
is not worth it. Do not propose reverting the translation.

## Deployment status (Oct 2026) — read before touching infra

- **IN PRODUCTION: https://corpus-damana.onrender.com** — Render free plan
  via [`render.yaml`](render.yaml) (blueprint). Every push to `main`
  redeploys automatically; the build copies the real corpus from the private
  data repo over `/data` (`scripts/fetch-data.mjs`) and regenerates
  `corpus.db` from it (so adding corpus = editing the files in the private
  data repo + `npm run import:corpus` to test locally + pushing BOTH repos;
  see "Data lives in a private repo" below).
- **Also IN PRODUCTION since Oct 21, 2026: own server with Kamal 2** →
  `damana.crearcodecesar.com` (netcup VPS <SERVER_IP>, user `deploy`, same
  pattern as cesar-travel and board-checkup: references in
  `C:\dev\proyectos\cesar-travel` and `C:\dev\proyectos\infra-servidor\RUNBOOK.md`;
  the private key `infra-servidor\llaves\id_crearcode` is NOT opened or
  printed). Files: `Dockerfile`, `config/deploy.yml`, `.kamal/secrets`,
  `.github/workflows/deploy.yml`. The corpus is baked into the image
  (`npm run import:corpus` during the build, which is why reglas_damana.xlsx
  and the formato_elicitacion*.xlsx files are NOT in .dockerignore).
  `GET /api/health` (public) is the kamal-proxy healthcheck: 503 if the
  database has no corpus. First deploy on Oct 21, 2026 (Actions secrets
  created with `gh secret set`; A record `damana` in Cloudflare, grey
  cloud). Render is not cancelled until a stable week has passed; both
  serve the same `main`, and their runtime databases are independent.
- **Password access, single user.** The owner asked to remove it on
  Oct 3, 2026 and to restore it on Oct 5 ("only I should have access"); it
  was never deployed without it. AUTH_USERNAME and AUTH_PASSWORD are
  secrets in the Render dashboard. Do not remove authentication unless asked.
- **Current translation engine: Claude** `claude-opus-5-5` via
  `ANTHROPIC_API_KEY` (it takes priority in the code; 5-15 s per
  translation). Paid with the monthly API credits of the claude.ai Max
  plan (org "Juan's Individual Org" on console.anthropic.com, key named
  "corpus-damana"; credits renew on the 5th of each month and do not
  roll over). Render already has it as a service secret (since commit
  7a05483). Do not change the default model unless asked; `ANTHROPIC_MODEL`
  overrides it through the environment.
- **Fallback: Groq** `openai/gpt-oss-120b` (~2 s/translation, free): still
  configured on Render and Kamal (TRANSLATOR_BASE_URL + TRANSLATOR_MODEL +
  TRANSLATOR_API_KEY) and the code only uses it when the Anthropic key is
  missing. Ollama was dropped for being slow (~29 s with qwen2.5:7b),
  although support through the variables still exists. Locally both keys
  are Windows user variables.
- **Legacy Spanish environment names** (TRADUCTOR_*, AUTH_USUARIO,
  AUTH_DIAS_SESION, ANTHROPIC_MODELO, ANTHROPIC_ESFUERZO, CORPUS_DATOS_*)
  are still read as a fallback (`backend/src/common/env.ts`,
  `scripts/fetch-data.mjs`), and the workflow falls back to the old GitHub
  secret names, so existing Render variables and secrets keep working.
  Renaming them is optional.
- The GitHub Actions secret `ANTHROPIC_API_KEY` (for Kamal) already exists
  (Juan created it on Oct 21, 2026). If it were ever missing, the workflow
  exports it empty and the own server would translate with Groq.
- Render pitfalls already hit (do not repeat): it requires
  `NODE_VERSION >= 24.15.0` (the Angular CLI rejects lower versions) and,
  being a monorepo with npm workspaces (single lock at the root),
  EVERYTHING is installed/built from the root — `npm ci` per subfolder
  leaves `node_modules` where the runtime cannot resolve them
  (`Cannot find module`). Do not set NODE_ENV=production on Render: `npm ci`
  would skip the devDependencies and there would be nothing to build with.
- Render's filesystem is ephemeral: `corpus.db` is regenerated on every
  deploy (fine: it is read-only at runtime) and the tables written at
  runtime (`srs_progress`, `translations`, `pending_items`,
  `validated_pairs`) do NOT persist in production, only locally.
- `main.ts` accepts `PORT` (locally 3001 is used when another project
  holds 3000). One-off demo without Render:
  `cloudflared tunnel --url http://localhost:<port>`.

## Data lives in a private repo (Nov 2026) — local setup
- Since Nov 12, 2026 this public repo only versions a SAMPLE corpus in
  `data/` (see DATA.md). The real corpus, the Excel batches exchanged with
  the speakers and `material-externo/` live in the private repo
  `JuanCarlosGuti/traductorDumuna-datos` (folder `datos/`, Spanish name kept
  on purpose; local clone in `C:\dev\proyectos\traductorDumuna-datos`).
  Never put real data in this repo's `data/`.
- Locally the app and the importer read the private clone through the
  Windows user variable
  `CORPUS_DATA_DIR=C:\dev\proyectos\traductorDumuna-datos\datos` (set with
  `setx` on Dec 2, 2026; the backend does not load `.env`). The generated
  `corpus.db` lives there too (gitignored in that repo). Playwright overrides
  the variable with `e2e/data`, so the browser tests never see the real data.
- Workflow for new corpus: drop or edit the files in the private clone →
  `npm run import:corpus` here → the four test layers → commit in the
  private repo (messages in Spanish there, it is a data repo) and here if
  code changed → push both; CI fetches the private repo before building.
- `respaldos/` in the private repo keeps what must not be lost. On Dec 2,
  2026 it received the local database from before the English schema
  (`corpus_local_esquema_es.db`, plus `pendientes.csv` with 515 rows,
  `traducciones.csv` with 38 and `progreso_srs.csv` with 6) and batch 1
  exactly as the speakers returned it. `runMigrations` DROPS a database that
  is still on the Spanish schema, so never open a pre-Nov-2026 `corpus.db`
  with the current code without backing it up first.
- The Spanish-era local copy of this repo had one unpushed docs commit
  (Oct 22, 2026); it is kept on the local branch `docs-es-2026-10-22` and
  its content was folded into these docs on Dec 2, 2026.

## Stack (all TypeScript)
- Monorepo with npm workspaces: /backend and /frontend.
- Backend: NestJS 11, better-sqlite3 (synchronous access, no ORM; own
  repository layer in a ports-and-adapters style), csv-parse for import,
  exceljs for the Excel files (rules, elicitation, pending export),
  @nestjs/swagger for documentation.
- Frontend: Angular standalone components with signals. Views: Search,
  Dictionary (+entry), Grammar, Course, Flashcards, Translator, Comment,
  Pending.
- Production: a single process; NestJS serves the Angular build with
  @nestjs/serve-static.
- Authentication: single user (AUTH_USERNAME + AUTH_PASSWORD) with a
  signed token (@nestjs/jwt, AUTH_JWT_SECRET, 30 days). Global guard over
  all of /api except what is marked with @Public(): /api/auth/status and
  /api/auth/login. The frontend static files do NOT go through the guard —
  the SPA must load to show the login and Render runs the health check
  against "/". Without configured credentials auth is disabled (local
  development, with a warning at startup), BUT in production missing
  credentials = startup fails on purpose: an API left open by accident goes
  unnoticed, a broken deploy does not. "Production" is detected with
  RENDER=true, not with NODE_ENV.
- Tests, four layers (all must pass before pushing):
  - `npm test` — Jest, backend. Pure unit tests (text, sm2, support,
    rules, dictionary, chrF, elicitation) and integration with in-memory
    SQLite (services + repositories; the importer generates its test Excel
    files with exceljs in a temporary directory).
  - `npm run test:e2e` — Jest + supertest. HTTP routes with Nest running in
    memory. Mind the name: it is an API test, not a browser e2e.
  - `npm run test:front` — Vitest. Components with TestBed and a mocked
    HttpClient. In zoneless mode, `fixture.whenStable()` does NOT wait for
    the component's promises: use `settle()` from shared/testing.ts or the
    DOM is read half-rendered.
  - `npm run test:browser` — Playwright, real Chromium against the backend
    serving the Angular build with auth enabled. It is the ONLY layer that
    checks that frontend and backend understand each other. It uses its own
    corpus in e2e/data (it does not touch /data) and starts WITHOUT a
    translation engine (it clears TRANSLATOR_* and ANTHROPIC_API_KEY) so no
    real calls are spent.
- Free Groq returns 429 on the fourth translation per minute: the
  compatible provider waits for Retry-After (capped at 30 s) and retries
  twice; `npm run evaluate -- --pause 15000` spaces out the calls.
- Assisted translator: Claude via @anthropic-ai/sdk (ANTHROPIC_API_KEY,
  priority; structured output with `output_config.format` json_schema) or
  any OpenAI-compatible API (TRANSLATOR_BASE_URL + TRANSLATOR_MODEL
  [+ TRANSLATOR_API_KEY]; `response_format json_object` is requested and if
  the provider rejects it with 400 the call is retried without it).
- Engine settings through the environment: `TRANSLATOR_TEMPERATURE`
  (compatible provider only; 0.2 by default, clamped to 0-2: same sentence,
  same translation) and `ANTHROPIC_EFFORT` (Claude only: low | medium |
  high | xhigh | max; if missing, the API default applies; owner decision
  of Oct 22, 2026: **low** in production, because the prompt already
  carries the dictionary, the rules and the examples and long reasoning
  only adds output tokens and waiting; in Kamal it is in `config/deploy.yml`
  (env.clear), on Render Juan sets it in the dashboard). Claude is NOT
  sent a temperature: claude-opus-5-5 rejects it with 400 (adaptive
  thinking). The system prompt goes as a block with `cache_control:
  ephemeral` (claude-opus-5-5 caches prefixes from 512 tokens and this
  prompt is around 750; the cache lasts 5 min, so it only saves during
  bursts). Every translation writes one log line and stores in
  `translations` (v7: input_tokens, output_tokens, cache_read_tokens,
  cache_creation_tokens, duration_ms) the usage reported by the provider.

## General-purpose translator (Oct 2026) — how it works
- The biblical corpus (lfb) is still the main source of grammar and
  morphology, but NO longer the main source of examples.
- Retrieval (`query/retrieval.service.ts`, `retrieveContext`), in this
  order: (a) word-by-word dictionary (`query/dictionary.ts`: exact →
  without accents → colloquial Spanish synonym (mamá→madre, short list
  SYNONYMS_ES) → singular → 5-letter prefix marked "possible"; multi-word
  entries are included if all their words are in the sentence), (b) proper
  names with the table's spelling, (c) applicable rules (`query/rules.ts`:
  plural/possessive/negation/question/past/future/place/person/copula
  triggers from heuristics in Spanish; in Damana a rule fires when a word
  carries its form — «-mba» suffix, «dzi-» prefix, «nʉnka» whole word, «/»
  separates alternatives; each rule's trigger is inferred at import time
  from its "tipo" + "qué hace"; at most MAX_RULES = 14 per prompt, raised
  from 8 on Dec 2, 2026), (d) TF-IDF examples spread by domain: ≤6
  everyday, ≤4 grammar, ≤4 biblical (2 if there are ≥4 everyday), ≤14 in
  total, without near-duplicates.
- Grammar rules (Dec 2, 2026): besides -ndzina (plural, two rows) and
  -nzhe (possessive), reglas_damana.xlsx carries 14 HYPOTHESES mined from
  the speakers' batch 1 sentences (place -mba/-rga, nosotros -kurra, past
  -narga/-antka, plural -burru, agent -ga, nuka/nʉnka, awa «hay», negation
  -un/-kun/-uni and ningua/ninengua/buiy, yo -nga/-uga, possessive
  prefixes, question words). Owner decision: what the speakers already
  gave goes in unless inconsistent, so they are loaded now; their note
  starts with «HIPÓTESIS sin confirmar» and the prompt shows rule notes
  (cut at 240 characters) and tells the model these are tentative. They
  are loaded and corrected with `herramientas/cargar_hipotesis_reglas.js`
  in the private repo (`--reemplazar` rewrites them). A rule's examples and
  notes must NEVER quote a test sentence (two consecutive words of any
  `pruebas_traduccion.csv` answer): on Dec 2 they quoted nine of the 48
  tests and chrF jumped from 0.41 to a fake 0.52. The loader refuses such
  rules and `npm run evaluate` warns and records `leaks` in the report.
  Features still without a rule make the prompt say so plainly ("feature
  detected, but the corpus has no recorded rule"); for negation it points
  to the negative forms in the dictionary (No quiero → Nandunun, No hay →
  Nanún…). Spanish negations (`isSpanishNegation`,
  common/text/stopwords-es.ts) count as content when indexing multi-word
  entries: "No quiero" is only included if the sentence has "no". Rules
  are confirmed by the speakers, never invented.
- Prompt (`translation/prompt.ts`) with fixed sections: GRAMMAR RULES,
  DICTIONARY FOR THIS SENTENCE, EVERYDAY EXAMPLES, GRAMMAR EXAMPLES,
  BIBLICAL CORPUS EXAMPLES, SENTENCE TO TRANSLATE. Dictionary forms are
  lowercased (the Wiwa dictionary capitalizes them and the model copied
  «Kʉn», «Mba» mid-sentence) unless the user wrote the word capitalized
  mid-sentence; each line says its source and, for the same word, the
  speakers' 2026 forms go first and the model is told to prefer them.
  JSON response: translation, gloss, words_without_equivalent,
  applied_rules, confidence, brief_explanation. Whatever is not in the
  corpus goes in brackets `[word]` and is recorded in `pending_items`.
- The speakers are paid per word: the importer does NOT record as pending
  an unfilled elicitation row whose word is already in the vocabulary
  (including one brought by the same batch), and it closes open pending
  items that the vocabulary covers (`importer/vocabulary-coverage.ts`:
  Spanish alternatives, parentheses, singular; ʉ ≠ u, ñ ≠ n). On Oct 21,
  2026 that closed 277 of the 515 items in batch 1 that the corpus already
  knew, and about as many more when external vocabulary was loaded (207
  open on Oct 21; 66 open after batch 1 came back filled on Nov 28, 2026).
  A resolved pending item that the translator asks for again reopens by
  itself.
- Cycle with the speakers: /pendientes view → "exportar lote" generates
  `formato_elicitacion_pendientes_<date>.xlsx` (columns of the elicitation
  format, cells to fill in yellow). The batch that comes back filled is
  placed in the private data repo (`datos/`, read through CORPUS_DATA_DIR)
  and `npm run import:corpus` absorbs it (idempotent by id). When an id is
  in several files, the later file (alphabetical) wins CELL BY CELL: an
  empty cell never erases an answer an earlier file has (Dec 2, 2026; the
  validation workbook repeats batch rows). Check the returned file before
  importing: the speakers may delete columns (batch 1 came back without
  `id` and `ambito`; see the Data section).
- The "esta traducción es correcta" / "corregir" buttons save to
  `validated_pairs` (a future everyday source; not yet used by retrieval).
- `npm run evaluate`: translates `data/pruebas_traduccion.csv` (Spanish →
  Damana) and saves in `/evaluations/<date>_<model>.{json,md}` the exact
  match, chrF (own implementation, `evaluation/chrf.ts`) and the % of words
  without equivalent per scope. It does not record translations or pending
  items. The tests come from the importer: 1 out of every 10 complete
  elicitation rows, chosen by a stable hash of the id (not by position) so
  a test never becomes an example in the next batch; rows can also be
  added by hand (they are never deleted). Before translating it checks that
  no grammar rule quotes a test (see Grammar rules above).
- `npm run tests:from-validated`: dumps the pairs in `validated_pairs` into
  `data/pruebas_traduccion.csv` with scope "validadas" (idempotent: merges
  by normalized pair and never deletes rows), so that `npm run evaluate`
  measures them separately.

## Normalization with the speakers (Oct 2026) — owner decisions
- Goal: normalize the data even if that means deleting or correcting, and
  collect what is missing for a multi-purpose translator. Damana has little
  vocabulary and a very different grammar: grammar is what is missing the
  most. Religious language is not forbidden (it is what there is most of);
  it just must not be the only thing the translator can say.
- Workflow: many inexperienced speakers do the first pass (they are
  cheaper) and ONE person experienced in translating publications reviews.
  What is validated in the app only enters retrieval after that review.
  They work on a laptop with Excel.
- `npm run doubts` (`backend/src/review/`) does NOT correct anything: it
  generates `data/dudas_para_hablantes_<date>.xlsx` with whatever is
  unclear, one sheet per question type and the answers in yellow:
  1 spelling (same word with several spellings: u/ʉ, w/u, y/i,
  ndzina/nyina, h/j), 2 a Spanish word with several Damana words, 3 a
  Damana form with several meanings (including those that only differ by
  the accent: Ako "córtelo" / Akó "lo cortó"), 4 entries to clarify (same
  as the Spanish, several forms in one cell, notes shifted across rows),
  5 repeated endings (-mba, -win, -ga…). It is raw input: the private repo
  folds it into the single validation workbook (below) and keeps it in
  `herramientas/entradas/`.
- `spellingSkeleton()` (common/text/skeleton.ts) merges u with ʉ ONLY to
  detect those doubts; do not use it to search, index or correct.
- `formato_elicitacion_lote2_gramatica.xlsx`: minimal sentences that change
  just one thing (person, tense, negation, question) to extract rules. It
  comes from `review/paradigms.ts`, an APPEND-ONLY list (the id is the
  position), written by `npm run grammar-batch` (never overwrites an
  existing file; `-- --force` does). Until Dec 2, 2026 `npm run doubts`
  wrote it as a side effect.
- ONE workbook goes to the reviewers (owner request, Dec 2, 2026):
  `datos/formato_elicitacion_validacion_<date>.xlsx` in the private repo,
  generated by `herramientas/generar_cuaderno_validacion.js`. Sheets: read
  first (instructions and the 14 grammar questions in plain words),
  1 grammar rules by topic (hypotheses the translator already uses, ones
  seen but unused, the books' 26), 2 sentences to translate (grammar
  batch 2 = 110, batch 3 = 167 from `herramientas/lote3_gramatica.js`, and
  the 61 batch 1 words still untranslated, with their batch 1 ids), then
  endings, function words, machine translations, dictionary vs speakers,
  synonyms, polysemy, accent, spelling, u/ʉ, entries to clarify, book words
  and Damana words without meaning. Its name matches the elicitation
  pattern on purpose: sheet 2 is the only one with `palabra_es`, so the
  importer absorbs it when it comes back. Every sheet starts with a green
  row marked EJEMPLO, already filled, with an Excel note on each cell
  explaining what goes there (owner request); its examples use words and
  sentences already in the corpus or rows marked as invented, so they do
  not suggest answers to the real questions. The importer skips any row
  whose id starts with EJEMPLO (`EXAMPLE_ROW_ID` in
  importer/elicitation.ts) and so does the answer reader. The other answers are collected
  by `herramientas/leer_respuestas_validacion.js` into
  `respuestas_validacion_<date>.csv`; with `--aplicar` it applies only the
  clear grammar verdicts to reglas_damana.xlsx (sí → «CONFIRMADA por el
  revisor», no → removed, anything else is left for a person). Vocabulary
  answers are applied by hand after reading the CSV.
- Pending owner decision: Render persistent disk (paid) so that pending
  items and validated pairs survive deploys.

## Comment assistant (Dec 2026)
- Owner request (Dec 3, 2026): say an idea in Spanish («Jehová nos ayuda a
  superar las dificultades») and get help to comment at a meeting with
  what the corpus already has. Tab «Comentar» (`/comentar`,
  `frontend/src/app/views/comment/`), API `POST /api/comment`
  (`backend/src/comment/`). It is not the translator: it does not try to
  say the exact sentence, it offers several ways to convey the same or a
  close message with what the corpus has.
- Two engine calls through `TranslationService.complete()` (same engine,
  model, effort and errors as the translator): (1) the idea is rewritten
  as up to 3 simpler Spanish sentences in the corpus's plain style plus up
  to 5 keyword searches, because retrieval is TF-IDF over words, not
  meaning; (2) the idea, the simpler versions, up to 30 candidate
  sentences (the union of `RetrievalService.similar` over every query,
  best score kept, near-duplicates out) and up to 30 dictionary words
  (`RetrievalService.lookUp` over the idea and simpler versions, prefix
  guesses left out) go to the model, which returns up to 4 suggestions:
  one to three short sentences each, built from candidate pieces or a
  dictionary swap, with their real meaning, closeness (same / close /
  part), the candidates used and a note. About 8-11 s with Claude at
  effort low.
- First owner feedback (Dec 3, 2026): the first version (picked real
  sentences plus ONE proposal) «puts examples of different things,
  sometimes unrelated». Hence the rules in the prompt: every suggestion
  must convey the idea or a close message (never one that only shares a
  word or topic), short sentences (a long candidate is trimmed to the
  piece that carries the message), and really different suggestions.
- Guards: the sources under each suggestion come from the corpus, never
  from the model (it answers with candidate numbers);
  `RetrievalService.isAttestedWord` flags suggestion words found in no
  corpus text or dictionary entry (ʉ ≠ u, ñ ≠ n). Nothing is recorded (no
  translations row, no pending items).
- Without an engine it still answers with the word search alone
  (`engine: false`, `sentences`, no suggestions); the browser tests use
  that path.

## Course «Frases sencillas» (Dec 2026)
- Owner request (Dec 3, 2026): a course in the app on building simple
  sentences with what the corpus already has. Tab «Curso» (`/curso`,
  `frontend/src/app/views/course/`), API `GET /api/course`
  (`backend/src/course/`), tables `course_lessons` / `course_examples`
  (migrations v8 to v10).
- Content: `curso_frases_sencillas.json` in the data folder (the real one
  in the private repo: 32 lessons, 272 examples in four sections, «Frases
  sencillas», «Comentar en la reunión», «Predicar» and «Dar un discurso»;
  the middle two were added on Dec 3, 2026 from the corpus meeting and
  preaching phrases, and «Dar un discurso» the same day from the conference
  talks (ordering ideas with numbers, asking the audience to do something,
  questions to the audience, connectors, -ga and -nzhe), which also gave a
  few sentences to three earlier lessons. Later that day six lessons were
  mined from the whole corpus by checking each pattern against the
  translations: counting, time words, -win «con», -ega / awega «para»,
  -erru «si» and retelling Bible accounts (-ga + awantka / nanantka).
  Candidates that did not hold up were left out: -shkʉ is mostly the
  «pero» of ukuashkʉ / awashkʉ, not «cuando», and -rru alone mixes the
  plural -burru with nouns. `data/` and
  `e2e/data/` carry a 2-lesson sample). Spanish keys, like the other data
  files: id, seccion, titulo, estado (frases | regla | hipotesis → set_phrases | rule |
  hypothesis), explicacion, patron, variantes, ejemplos [damana, espanol,
  marca]. `marca` is what the exercises practise: «-mba» suffix, «ransh-»
  prefix, «nʉnka» whole word. `variantes` groups marks written differently
  for the same thing (-mba / -nba): the exercises never offer one as the
  wrong answer for the other, since both are attested.
- Hard rule: the course only teaches REAL sentences. The importer keeps an
  example only if the same Damana exists in the corpus (sentences,
  phrases, conjugations; accents, capitals and punctuation aside, ʉ ≠ u,
  ñ ≠ n) and reports the rest; a mark that is not in its sentence is
  dropped. Reserved test sentences are not in the corpus, so they cannot
  enter the course. A malformed file stops the import (and the deploy).
- Word-by-word gloss: only a dictionary meaning that the sentence's own
  translation confirms (and the base without the lesson affix:
  urragamba → urraga + -mba). Prefix guesses were tried and were mostly
  wrong (ranshe «mi» came out as «hermano»), so unknown words show «—».
- Exercises (complete the mark, order the words, pick the meaning) are
  built in the browser from the lesson's sentences only; the best score
  per lesson lives in localStorage.
- Most lessons are hypotheses from batch 1: when the validation workbook
  comes back, update the lessons together with reglas_damana.xlsx.

## External material (Oct 2026)
- `material-externo/` (now in the private data repo; the copy left on this
  machine inside the public clone is gitignored): external sources about
  Damana (Living Dictionary, SIL 1973/74/1990/2012, Trillos 2004-05, Wiwa
  Gago). Inventory in `FUENTES.md`, reading notes in `INFORME-LECTURA.md`,
  result in `INFORME-INTEGRACION.md`, outputs in `salida/` (see the next
  point). `pdf/` and `texto/` are kept out of git (the repo is public and
  Hoppe 1973/74 is copyrighted) and out of the Docker image. NOTHING goes
  into the corpus without going through the cross-check
  (`herramientas/cruzar_vocabulario.js`) and without the owner's approval;
  anything doubtful goes to the speakers. Watch out: the extracted PDFs
  have ᵾ (U+1D7E) instead of ʉ; the tools normalize it, the importer does
  not yet.
- Outputs in `salida/`: from the cross-check, vocabulario_nuevo (200
  candidates with their confidence), divergencias, coincidencias (with a
  note when the gloss was only written differently) and
  correcciones_u_partida; frases_nuevas (6 pairs + 43 glossed sentences
  from Trillos); reglas_propuestas (md and csv, 26 rules);
  pendientes_cubiertas; variantes_u_en_corpus; vocabulario_cargado_<date>
  (what did enter the corpus); and two Excel workbooks:
  `preguntas_hablantes.xlsx` (ONLY real doubts: 17 meanings in conflict +
  7 rules; the speakers are paid per word) and
  `revision_material_externo.xlsx` (everything else, for the reviewer: new
  words, spelling, different words, similar spelling, Hoppe 1974, remaining
  rules, u for ʉ in the corpus, already resolved, and the monolingual text
  to translate as optional). Neither follows the formato_elicitacion_*
  pattern on purpose: the importer does not read Damana → Spanish rows nor
  apply answers from these sheets yet.
- Tools in `herramientas/` (node, nothing to install; they do not touch
  the corpus unless stated): cruzar_vocabulario.js (cross-check with the
  corpus; equivalent glosses and the ʉ rule), generar_preguntas_hablantes.js
  (the two workbooks), variantes_u_en_corpus.js, pendientes_cubiertas.js
  (which pending items the corpus or the external material covers) and
  cargar_pendientes_cubiertas.js (with `--aplicar` it appends to
  corpus_vocabulario_v3.csv the high-confidence candidates that cover
  pending items; without the flag it only writes the output CSV). On Oct 21,
  2026 that loaded 35 words, with their `fuente` and the URL in `notas`.
- What the reviewer confirms is loaded by hand (vocabulary into the CSV
  with its source, rules into reglas_damana.xlsx) and then
  `npm run import:corpus`; the 43 Trillos sentences and the Damana → Spanish
  rows need the importer changes described in INFORME-INTEGRACION.md.
- To add another source: PDF in `pdf/`, text in `texto/`, a row in
  FUENTES.md, its words in `salida/fuentes/<source>.csv` and run the
  cross-check again; the approved NEW ones are added to
  corpus_vocabulario_v3.csv with their `fuente`.
- Conference talks (Dec 3, 2026): Juan's own material (six meeting talks
  from a WhatsApp chat and one assembly talk, prepared by speakers; he
  owns it) in `material-externo/conferencias/`. `preparar_discursos.js`
  cleans and aligns it into `discursos_2026-12_pares.csv` (263 pairs: 141
  sentence pairs, 122 paragraph pairs; 16 Damana-only paragraphs set
  aside). `cargar_discursos.js` (dry run; `--aplicar` writes) removes
  what would clash — the «(nombre)» placeholder, pairs already in the
  corpus or repeated, pairs containing a test answer, two Spanish typos —
  leaves u spellings that the corpus also uses (duma, nekunkurra) for the
  reviewer, reserves 1 in 10 sentences of 3-20 words as tests with scope
  «discursos» (same FNV-1a hash as the importer; never one citing a rule
  example) and appends the rest to corpus_frases_v2.csv with fuente
  «discursos 2026-12 (WhatsApp|asamblea)». Approved by Juan and loaded on
  Dec 3, 2026: 256 phrases, 6 tests; details in
  `conferencias/discursos_2026-12_cambios.csv`. Rerunning it adds nothing.

## Data — /data folder (UTF-8 CSV with BOM)
The file names and column headers below are the shared data format (also
used by the private data repo and by the speakers), so they stay in
Spanish. The importer maps the CSV headers to English names when reading.
- corpus_oraciones.csv: id, damana, espanol, estado, fuente (~2,800
  pairs; estado = "aprobado" ~1,957 or "revisar" ~843, stored as
  `approved` / `review`). Biblical domain.
- corpus_frases_v2.csv: fuente, damana, espanol, notas (387 phrases: 131
  from meetings/questions + 256 from the conference talks loaded on Dec 3,
  2026, see External material). Everyday domain.
- corpus_vocabulario_v3.csv: espanol, damana, categoria, notas, fuente
  (1,806 entries on Dec 2, 2026: 918 from the Wiwa dictionary + 590
  "nativas 2026-10" + 35 from the external material loaded on Oct 21, 2026
  with their `fuente` and the URL in `notas` + 245 words and 18
  approximations from por_traducir_lote2; it replaced v2 in Oct 2026). The
  elicitation batches add their words at import time (412 from batch 1),
  not to this CSV: 2,218 vocabulary rows in the database.
- corpus_conjugaciones.csv: damana, espanol, lema, fuente, notas
  (~267 verb forms of 23 lemmas). Grammar domain.
- reglas_damana.xlsx: sheet "reglas" (tipo, forma, qué hace, ejemplo base,
  ejemplo con la regla, traducción, notas) and sheet "nombres propios".
- formato_elicitacion*.xlsx: batches filled in by native speakers, sheet
  "elicitacion" (id, ambito, palabra_es, palabra_dm, ejemplo_es,
  ejemplo_dm, variante, notas). Each row yields one vocabulary entry and
  one everyday sentence; whatever is missing stays in `pending_items`. The
  ʉ may come as "ü" or "u+" (it is normalized, protecting
  vergüenza/pingüino…). Batch 1 (514 rows) came back filled on Nov 28,
  2026: 412 words and 459 sentences (400 rows complete, 43 empty; 17 notes
  say the word has no Damana equivalent). The speakers had DELETED the `id`
  and `ambito` columns; the rows were still aligned 1:1 with the git
  version, so both columns were restored by position before importing
  (without them the importer labels everything `otro` and reserves no test
  rows). The file exactly as delivered is in the private repo under
  `respaldos/2026-12-02/`. Against the dictionary: 188 new words, 113 that
  match, 109 that differ (for the reviewer, nothing was overwritten); 2
  copied in Spanish (ciudad, puente) and 1 with two forms in one cell (tío).
  They also cleared 15 pre-filled `variante` hints (rows 258-296).
- por_traducir_lote2.xlsx (Nov 18, 2026, in the private repo): a speakers'
  answer sheet that no script generates or reads yet (its columns do not
  match `npm run missing-words` / `missing-words:apply`). Sheet "espanol
  por traducir": 300 rows answered, 246 with a Damana word (all new to the
  vocabulary), 54 explanations that the word has no direct translation
  (mostly function words: de, la, se, le, no, lo, su) and 1 copied as-is
  (arca). Sheet "damana por traducir": empty. On Dec 2, 2026
  `herramientas/cargar_lote2.js` (private repo) appended 245 pairs to
  corpus_vocabulario_v3.csv with fuente «hablantes lote 2 (nov 2026)» and
  18 forms the speakers gave inside their explanations with fuente «…,
  aproximación» (le = uguia, lo = awantka, su = nanzhe…); carro =
  shekunogua was left out because shekunogua is «burro» in batch 1.
- pruebas_traduccion.csv: espanol, damana_esperado, ambito (written by the
  importer; can be extended by hand). 54 rows: 48 from batch 1 and 6 with
  scope «discursos» from the conference talks.
- corpus.db (gitignored) is regenerated with `npm run import:corpus`.

## Domain rules (verified)
- ʉ (U+0289) is a full letter of the Damana alphabet. Search, tokenization
  and sorting treat it as a letter; ʉ ≠ u ALWAYS.
- ñ is also a full letter (in Damana: ñingui, kʉñingui; in Spanish
  año ≠ ano); ñ ≠ n ALWAYS.
- Normalize with normalize() from backend/src/common/text/normalizer.ts:
  lowercase + NFD, recompose n + U+0303 → ñ (preserve it) and then strip
  the combining marks U+0300–U+036F. It strips accents (á→a), does NOT
  touch ʉ (it does not decompose in NFD) and does NOT degrade ñ→n. Careful:
  stripping the marks without recomposing first WOULD turn ñ→n (NFD
  decomposes ñ into n + combining tilde); the prior recomposition is
  mandatory.
- Tokenize Damana with /[^\p{L}ʉ']+/u (split on everything that is not a
  Unicode letter, ʉ or an internal apostrophe).
- The importer turns ü/Ü → ʉ/Ʉ in the Damana columns (ü does not exist in
  Damana; some Word sources use it as a workaround for ʉ). See
  fixDamanaSpelling() in backend/src/common/text/spelling.ts; for
  elicitation, normalizeWrittenDamana() adds "u+" → ʉ and protects Spanish
  words with ü. A plain u is NEVER converted (u and ʉ are different
  letters) and typographic quotes are kept. The source files are not
  modified. Speakers typing on a laptop often hit a capital Ü (or U+) in
  the middle of a lowercase word (dugangÜma, kÜjka: 38 words in batch 1),
  so normalizeWrittenDamana() reads a Ʉ preceded by a lowercase letter as
  ʉ; a word-initial Ʉnkua or an all-caps DɄMA keep the capital (Dec 2,
  2026).
- Read CSVs with csv-parse: { bom: true } and header mapping to English
  column names (`CSV_COLUMNS` in importer.service.ts).
- Sentences with status `review` take part in the translator's retrieval
  with half the score (REVIEW_WEIGHT = 0.5).
- Owner decision (Oct 21, 2026): when the same word appears in one source
  with ʉ and in another with u in the same position, **the form with ʉ
  prevails**, whether the source is old or new; dropping it is an error
  because it changes the sound (ʉ sounds roughly "half guttural"; u as in
  Spanish). The ʉ was an improvement in the writing system and old texts,
  including the Bible booklet, sometimes write u where ʉ belongs: when
  READING old text one must allow that a u may be ʉ, but what is kept and
  written is the form with ʉ. Nobody is asked, except when the variant
  with u could be ANOTHER word (e.g. "duma" versus "dʉma"): the reviewer
  decides that with `material-externo/herramientas/variantes_u_en_corpus.js`.
  The external-material cross-check applies it on its own
  (`correcciones_u_partida.csv`); the same rule applies when resolving
  sheet 1 of the doubts document (u/ʉ). Already applied: Sal "Nungu" →
  "Nʉngu" in the vocabulary and in the two lfb sentences of p033. This
  does NOT change that u ≠ ʉ in search and indexing: it is only for
  deciding which of two variants is kept.

## Conventions
- Every service has tests; always include one case with ʉ and one with ñ.
- Small commits per feature, messages in English.
- Code, comments, docs and tooling in English; UI text, user-facing error
  messages and speaker-facing files in Spanish.
- The SQLite database (data/corpus.db) is in .gitignore; it is regenerated
  with the importer. The tables srs_progress, translations,
  validated_pairs and pending_items survive re-imports and migrations
  (never drop them; the importer only adds elicitation pending items and
  closes the ones that come back complete). Exception: a database still on
  the old Spanish schema (table `oraciones`) is dropped and rebuilt once by
  `runMigrations`, runtime rows included — back it up first (the Dec 2,
  2026 copy is in the private repo's `respaldos/`).
