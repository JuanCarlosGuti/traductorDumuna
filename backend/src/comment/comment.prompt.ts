import { normalize } from '../common/text/normalizer';
import { CorpusDomain } from '../query/query.enums';
import { FoundSense } from '../query/dictionary';
import { RetrievedFragment } from '../query/retrieval.service';

/** Simpler Spanish versions of the idea asked of the model. */
export const MAX_SIMPLER = 3;
/** Keyword searches asked of the model; the idea itself is always searched too. */
export const MAX_SEARCHES = 5;
/** Corpus sentences the model builds from. */
export const MAX_CANDIDATES = 30;
/** Dictionary words the model may swap in. */
export const MAX_WORDS = 30;
/** Suggestions in the answer. */
export const MAX_SUGGESTIONS = 4;
const MAX_TEXT_LENGTH = 120;

export type Closeness = 'same' | 'close' | 'part';
const CLOSENESS: Closeness[] = ['same', 'close', 'part'];

const DAMANA_LETTERS =
  'In Damana the vowel ʉ (U+0289) is a full letter distinct from u, and ñ is also a ' +
  'full letter: copy them exactly as they are, never replace them.';

const CONTEXT =
  'You help a Spanish speaker who is learning Damana (dʉmʉna), the language of the ' +
  'Wiwa people of the Sierra Nevada de Santa Marta (Colombia), to say a short comment ' +
  'at a Christian congregation meeting. The Damana corpus is small: Bible stories, ' +
  'meeting talks and comments, preaching phrases and everyday sentences written by Wiwa ' +
  'speakers, each with its Spanish translation. The learner cannot say everything yet: ' +
  'the goal is to convey the same message, or a close one, with what the corpus has.';

export const SEARCH_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    simpler: { type: 'array', items: { type: 'string' } },
    searches: { type: 'array', items: { type: 'string' } },
  },
  required: ['simpler', 'searches'],
  additionalProperties: false,
};

export function buildSearchSystemPrompt(): string {
  return (
    `${CONTEXT}\n\n` +
    'Given the IDEA, write:\n' +
    `1. simpler: up to ${MAX_SIMPLER} simpler ways to say the same message in Spanish: ` +
    'short, plain sentences with common words, the way the corpus speaks (Jehová, Dios, ' +
    'Jesús, la Biblia, ayudar, enseñar, querer, hermanos, problemas, fuerzas…). Keep ' +
    'the message; drop abstract words. For «Jehová nos ayuda a superar las ' +
    'dificultades»: «Jehová nos ayuda cuando tenemos problemas», «Jehová nos da ' +
    'fuerzas», «No estamos solos, Jehová nos ayuda».\n' +
    `2. searches: up to ${MAX_SEARCHES} short Spanish search queries (1 to 4 words) with ` +
    'the key words and their synonyms. The corpus is searched by words over the Spanish ' +
    'side, so a sentence is only found if it shares words with a query.\n\n' +
    'Answer only with JSON: {"simpler": ["..."], "searches": ["..."]}'
  );
}

export function buildSearchUserPrompt(idea: string): string {
  return `IDEA: ${idea}`;
}

/** Cleans a list of Spanish texts: no repeats (also against `seen`), none too long, at most `max`. */
function cleanTexts(raw: unknown, seen: Set<string>, max: number): string[] {
  const texts: string[] = [];
  for (const item of Array.isArray(raw) ? raw : []) {
    if (typeof item !== 'string') continue;
    const value = item.replace(/\s+/g, ' ').trim();
    const key = normalize(value);
    if (!value || value.length > MAX_TEXT_LENGTH || seen.has(key)) continue;
    seen.add(key);
    texts.push(value);
    if (texts.length === max) break;
  }
  return texts;
}

/** The first answer: simpler versions and searches, none equal to the idea or to each other. */
export function parseSearchStep(
  json: Record<string, unknown>,
  idea: string,
): { simpler: string[]; searches: string[] } {
  const seen = new Set([normalize(idea.trim())]);
  const simpler = cleanTexts(json.simpler, seen, MAX_SIMPLER);
  return { simpler, searches: cleanTexts(json.searches, seen, MAX_SEARCHES) };
}

export const COMPOSE_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    suggestions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          damana: { type: 'string' },
          meaning: { type: 'string' },
          closeness: { type: 'string', enum: CLOSENESS },
          sources: { type: 'array', items: { type: 'integer' } },
          note: { type: 'string' },
        },
        required: ['damana', 'meaning', 'closeness', 'sources', 'note'],
        additionalProperties: false,
      },
    },
  },
  required: ['suggestions'],
  additionalProperties: false,
};

export function buildComposeSystemPrompt(): string {
  return (
    `${CONTEXT} ${DAMANA_LETTERS}\n\n` +
    'You receive the IDEA, SIMPLER ways to say it, numbered CANDIDATES (real Damana ' +
    'sentences from the corpus with their Spanish translation) and DICTIONARY words.\n\n' +
    `Give up to ${MAX_SUGGESTIONS} suggestions: different ways the learner could say the ` +
    'message in Damana. A suggestion may be one short sentence or two or three short ' +
    'sentences in a row, if that conveys the message better.\n' +
    'Rules:\n' +
    '- Every suggestion must convey the idea, one of its simpler versions or a clearly ' +
    'close message: someone hearing it should get essentially the same point. Never ' +
    'suggest a sentence that only shares a word or a topic with the idea.\n' +
    '- Build from the material: a candidate as it is when it already says it; otherwise ' +
    'take pieces of candidates (words or groups of words, in the form they are written) ' +
    'and join them or swap one piece, or swap a noun or verb for a DICTIONARY word. Never ' +
    'invent a word, never write a word that is in no candidate and not in the dictionary, ' +
    'never add Spanish words. Proper names (Jehová, Jesús) may be used.\n' +
    '- Keep every sentence short, ideally under 10 words, so the learner can say it. ' +
    'When the useful candidate is long, use only the piece that carries the message, ' +
    'cut where a phrase ends, and say in the note what was left out.\n' +
    '- Make the suggestions really different: another wording or another side of the ' +
    'message (for example one about help, one about strength). Never repeat the same ' +
    'sentence with a small addition.\n' +
    '- Fewer changes to a real sentence is safer: prefer them. Best first.\n' +
    'For each suggestion: damana; meaning, what it really says in Spanish; closeness: ' +
    '"same" (says the idea), "close" (a simpler or close message) or "part" (only part ' +
    'of the idea, use only if nothing better exists); sources, the numbers of the ' +
    'candidates it uses; note, one short sentence in Spanish for a learner on how it was ' +
    'built (quote the Spanish of the pieces, never candidate numbers) and what is ' +
    'uncertain, such as a verb form taken from another person.\n' +
    'If nothing honest can be built, return an empty list.\n\n' +
    'Answer only with JSON: {"suggestions": [{"damana": "...", "meaning": "...", ' +
    '"closeness": "close", "sources": [1, 2], "note": "..."}]}'
  );
}

const DOMAIN_LABELS: Record<CorpusDomain, string> = {
  [CorpusDomain.everyday]: 'speakers',
  [CorpusDomain.grammar]: 'conjugation table',
  [CorpusDomain.biblical]: 'Bible stories booklet',
};

export function buildComposeUserPrompt(
  idea: string,
  simpler: string[],
  candidates: RetrievedFragment[],
  words: FoundSense[],
): string {
  const sections = [`IDEA: ${idea}`];
  if (simpler.length) sections.push(`SIMPLER:\n${simpler.map((s) => `- ${s}`).join('\n')}`);
  sections.push(
    `CANDIDATES:\n${candidates
      .map((c, i) => `[${i + 1}] ${c.damana}\n    = ${c.spanish} (${c.reference}; ${DOMAIN_LABELS[c.domain]})`)
      .join('\n')}`,
  );
  if (words.length) {
    sections.push(`DICTIONARY:\n${words.map((w) => `- ${w.spanish} = ${w.damana}`).join('\n')}`);
  }
  return sections.join('\n\n');
}

export interface ParsedSuggestion {
  damana: string;
  meaning: string;
  closeness: Closeness;
  /** Candidate positions (0-based), valid and without repeats. */
  sources: number[];
  note: string;
}

const text = (value: unknown): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '');

/** Index of a 1-based candidate number, or -1 if it is not one of the candidates. */
function position(value: unknown, total: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isInteger(n) && n >= 1 && n <= total ? n - 1 : -1;
}

/** Tolerant reading of the suggestions: no empty or repeated ones, only real candidate numbers. */
export function parseCompose(json: Record<string, unknown>, total: number): ParsedSuggestion[] {
  const suggestions: ParsedSuggestion[] = [];
  for (const raw of Array.isArray(json.suggestions) ? json.suggestions : []) {
    const item = (raw ?? {}) as Record<string, unknown>;
    const damana = text(item.damana);
    if (!damana || suggestions.some((s) => normalize(s.damana) === normalize(damana))) continue;
    const sources: number[] = [];
    for (const n of Array.isArray(item.sources) ? item.sources : []) {
      const index = position(n, total);
      if (index >= 0 && !sources.includes(index)) sources.push(index);
    }
    const closeness = CLOSENESS.includes(item.closeness as Closeness) ? (item.closeness as Closeness) : 'part';
    suggestions.push({ damana, meaning: text(item.meaning), closeness, sources, note: text(item.note) });
    if (suggestions.length === MAX_SUGGESTIONS) break;
  }
  return suggestions;
}
