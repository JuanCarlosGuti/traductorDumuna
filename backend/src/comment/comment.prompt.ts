import { normalize } from '../common/text/normalizer';
import { CorpusDomain } from '../query/query.enums';
import { RetrievedFragment } from '../query/retrieval.service';

/** Search phrases asked of the model; the idea itself is always searched too. */
export const MAX_SEARCHES = 5;
/** Corpus sentences the model chooses from and builds with. */
export const MAX_CANDIDATES = 30;
/** Real sentences the model may pick for the answer. */
export const MAX_CHOSEN = 5;
const MAX_SEARCH_LENGTH = 80;

const DAMANA_LETTERS =
  'In Damana the vowel ʉ (U+0289) is a full letter distinct from u, and ñ is also a ' +
  'full letter: copy them exactly as they are, never replace them.';

const CONTEXT =
  'You help a Spanish speaker who is learning Damana (dʉmʉna), the language of the ' +
  'Wiwa people of the Sierra Nevada de Santa Marta (Colombia), to prepare a short ' +
  'comment for a Christian congregation meeting. The Damana corpus is small: Bible ' +
  'stories, meeting talks and comments, preaching phrases and everyday sentences ' +
  'written by Wiwa speakers, each with its Spanish translation.';

export const SEARCH_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: { searches: { type: 'array', items: { type: 'string' } } },
  required: ['searches'],
  additionalProperties: false,
};

export function buildSearchSystemPrompt(): string {
  return (
    `${CONTEXT}\n\n` +
    'The corpus is searched by words over the Spanish side, so a sentence is only ' +
    'found if it shares words with the query. Given the IDEA the person wants to say, ' +
    `write up to ${MAX_SEARCHES} short Spanish search queries (2 to 6 words each) with ` +
    'the words that corpus sentences expressing the idea, or a close one, would likely ' +
    'contain: the key words of the idea, synonyms, simpler and more common wording, and ' +
    'related ideas of the same theme. For «Jehová nos ayuda a superar las dificultades» ' +
    'good queries are «Jehová nos ayuda», «problemas», «nos da fuerzas», «estamos ' +
    'desanimados», «no estamos solos».\n\n' +
    'Answer only with JSON: {"searches": ["...", "..."]}'
  );
}

export function buildSearchUserPrompt(idea: string): string {
  return `IDEA: ${idea}`;
}

/** The model's queries, cleaned: no repeats, none equal to the idea, at most MAX_SEARCHES. */
export function parseSearches(json: Record<string, unknown>, idea: string): string[] {
  const raw = Array.isArray(json.searches) ? json.searches : [];
  const seen = new Set([normalize(idea.trim())]);
  const searches: string[] = [];
  for (const item of raw) {
    if (typeof item !== 'string') continue;
    const search = item.replace(/\s+/g, ' ').trim();
    const key = normalize(search);
    if (!search || search.length > MAX_SEARCH_LENGTH || seen.has(key)) continue;
    seen.add(key);
    searches.push(search);
  }
  return searches.slice(0, MAX_SEARCHES);
}

export const COMPOSE_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    chosen: {
      type: 'array',
      items: {
        type: 'object',
        properties: { number: { type: 'integer' }, why: { type: 'string' } },
        required: ['number', 'why'],
        additionalProperties: false,
      },
    },
    proposal: { type: 'string' },
    meaning: { type: 'string' },
    pieces: {
      type: 'array',
      items: {
        type: 'object',
        properties: { text: { type: 'string' }, number: { type: 'integer' } },
        required: ['text', 'number'],
        additionalProperties: false,
      },
    },
    note: { type: 'string' },
    confidence: { type: 'number' },
  },
  required: ['chosen', 'proposal', 'meaning', 'pieces', 'note', 'confidence'],
  additionalProperties: false,
};

export function buildComposeSystemPrompt(): string {
  return (
    `${CONTEXT} ${DAMANA_LETTERS}\n\n` +
    'You receive the IDEA the person wants to express and a numbered list of ' +
    'CANDIDATES: real Damana sentences from the corpus with their Spanish translation ' +
    'and source. Very often no sentence says exactly the idea. Do this:\n' +
    `1. chosen: up to ${MAX_CHOSEN} candidates a person could say to express the idea ` +
    'or a close one (the same idea in simpler words, a more general idea, or a related ' +
    'one that also works as a comment), best first. For each, one short sentence in ' +
    'Spanish saying how it relates to the idea; say plainly when it only covers part of ' +
    'it. Never pick one that contradicts the idea. Pick none if none fits.\n' +
    '2. proposal: one short Damana sentence (ideally under 10 words) for the comment. ' +
    'Prefer, in this order: (a) one candidate as it is, if it already expresses the ' +
    'idea; (b) a candidate with one word or piece swapped for a piece of another ' +
    'candidate; (c) two candidate pieces joined. Use ONLY words that appear in the ' +
    'candidates, copied exactly: never invent or translate a word yourself and never ' +
    'add Spanish words. If no honest proposal is possible, leave it empty.\n' +
    '3. meaning: what the proposal really says, in Spanish, even if it differs from the ' +
    'idea.\n' +
    '4. pieces: each piece of the proposal with the number of the candidate it was ' +
    'copied from.\n' +
    '5. note: one or two short sentences in Spanish on what was changed or joined and ' +
    'what is uncertain (for example, a verb form taken from another person).\n' +
    '6. confidence: from 0 to 1, how sure you are that the proposal is correct Damana ' +
    'and says the meaning.\n' +
    'Write for a learner, not a linguist: short and plain. The reader does not see the ' +
    'candidate numbers: in why and note never mention them; quote the Damana words or ' +
    'the Spanish meaning instead.\n\n' +
    'Answer only with JSON: {"chosen": [{"number": 1, "why": "..."}], "proposal": "...", ' +
    '"meaning": "...", "pieces": [{"text": "...", "number": 1}], "note": "...", ' +
    '"confidence": 0.5}'
  );
}

const DOMAIN_LABELS: Record<CorpusDomain, string> = {
  [CorpusDomain.everyday]: 'speakers',
  [CorpusDomain.grammar]: 'conjugation table',
  [CorpusDomain.biblical]: 'Bible stories booklet',
};

export function buildComposeUserPrompt(idea: string, candidates: RetrievedFragment[]): string {
  const lines = candidates.map(
    (c, i) => `[${i + 1}] ${c.damana}\n    = ${c.spanish} (${c.reference}; ${DOMAIN_LABELS[c.domain]})`,
  );
  return `IDEA: ${idea}\n\nCANDIDATES:\n${lines.join('\n')}`;
}

export interface ComposeAnswer {
  /** Candidate positions (0-based), valid and without repeats, best first. */
  chosen: { index: number; why: string }[];
  proposal: string;
  meaning: string;
  pieces: { text: string; index: number }[];
  note: string;
  confidence: number;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/** Index of a 1-based candidate number, or -1 if it is not one of the candidates. */
function position(value: unknown, total: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(n) && n >= 1 && n <= total ? n - 1 : -1;
}

/** Tolerant reading of the model's answer: drops numbers that are not candidates. */
export function parseCompose(json: Record<string, unknown>, total: number): ComposeAnswer {
  const chosen: ComposeAnswer['chosen'] = [];
  for (const item of Array.isArray(json.chosen) ? json.chosen : []) {
    const index = position((item as { number?: unknown })?.number, total);
    if (index < 0 || chosen.some((c) => c.index === index)) continue;
    chosen.push({ index, why: text((item as { why?: unknown }).why) });
  }
  const pieces: ComposeAnswer['pieces'] = [];
  for (const item of Array.isArray(json.pieces) ? json.pieces : []) {
    const index = position((item as { number?: unknown })?.number, total);
    const piece = text((item as { text?: unknown })?.text);
    if (index >= 0 && piece) pieces.push({ text: piece, index });
  }
  const confidence = Number(json.confidence);
  return {
    chosen: chosen.slice(0, MAX_CHOSEN),
    proposal: text(json.proposal),
    meaning: text(json.meaning),
    pieces,
    note: text(json.note),
    confidence: Number.isFinite(confidence) ? Math.min(1, Math.max(0, confidence)) : 0,
  };
}
