import { CourseExample, CourseLesson } from '../../core/models';
import { normalize } from '../../shared/normalizer';

/**
 * Exercises of the course «Frases sencillas». They are built ONLY from the
 * lesson's real sentences: the learner orders, completes or recognises a
 * sentence the speakers wrote, and is never shown Damana made up by the app.
 */
export type Rng = () => number;

export interface MeaningExercise {
  kind: 'meaning';
  example: CourseExample;
  options: string[];
  answer: string;
}

export interface OrderExercise {
  kind: 'order';
  example: CourseExample;
  /** The sentence's words, shuffled. */
  words: string[];
  answer: string[];
}

export interface CompleteExercise {
  kind: 'complete';
  example: CourseExample;
  /** The sentence around the blank. */
  before: string;
  after: string;
  options: string[];
  answer: string;
}

export type Exercise = MeaningExercise | OrderExercise | CompleteExercise;

export const MAX_OPTIONS = 4;
export const MAX_ORDER_WORDS = 6;

export type MarkKind = 'suffix' | 'prefix' | 'word';

/** «-mba» is a suffix, «ransh-» a prefix, «nʉnka» a whole word (same convention as the course file). */
export function markKind(mark: string): MarkKind {
  if (mark.startsWith('-')) return 'suffix';
  if (mark.endsWith('-')) return 'prefix';
  return 'word';
}

const markCore = (mark: string): string => normalize(mark.replace(/^-+|-+$/g, '').trim());

export function shuffle<T>(items: T[], rng: Rng): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

const EDGE_PUNCTUATION = /^[¿¡"«(]+|[?!.,;:"»)]+$/g;

/** The words of a sentence as written, without the punctuation at their edges. */
export function sentenceWords(damana: string): string[] {
  return damana
    .split(/\s+/)
    .map((w) => w.replace(EDGE_PUNCTUATION, ''))
    .filter(Boolean);
}

export interface MarkSplit {
  before: string;
  /** The marked part as written in the sentence (urragamba → «mba»). */
  marked: string;
  after: string;
}

/**
 * Where the mark is in the sentence: the first word that ends with the
 * suffix, starts with the prefix or is the word. Compared without accents or
 * capitals, with ʉ ≠ u and ñ ≠ n. null if the mark is not there.
 */
export function splitMark(damana: string, mark: string): MarkSplit | null {
  const kind = markKind(mark);
  const core = markCore(mark);
  if (!core) return null;
  const pattern = /[^\s¿¡"«(?!.,;:"»)]+/g;
  for (const match of damana.matchAll(pattern)) {
    const word = match[0].normalize('NFC');
    const start = match.index ?? 0;
    const folded = normalize(word);
    // normalize() keeps one character per character of an NFC word, so
    // positions found in the folded word are valid in the original.
    if (folded.length !== word.length) continue;
    const end = start + word.length;
    if (kind === 'word' && folded === core) {
      return { before: damana.slice(0, start), marked: damana.slice(start, end), after: damana.slice(end) };
    }
    if (kind === 'suffix' && folded.length > core.length && folded.endsWith(core)) {
      const cut = end - core.length;
      return { before: damana.slice(0, cut), marked: damana.slice(cut, end), after: damana.slice(end) };
    }
    if (kind === 'prefix' && folded.length > core.length && folded.startsWith(core)) {
      const cut = start + core.length;
      return { before: damana.slice(0, start), marked: damana.slice(start, cut), after: damana.slice(cut) };
    }
  }
  return null;
}

/** Order answers are compared without accents, capitals or punctuation. */
export function sameWords(chosen: string[], answer: string[]): boolean {
  const key = (words: string[]) => words.map((w) => normalize(w.replace(EDGE_PUNCTUATION, ''))).join(' ');
  return key(chosen) === key(answer);
}

function uniqueBy<T>(items: T[], key: (item: T) => string): T[] {
  const seen = new Set<string>();
  return items.filter((item) => {
    const k = key(item);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Marks the lesson declares as variants of the answer (-mba / -nba): offering
 * one as the wrong option for the other would teach something false, since
 * both are attested for the same thing.
 */
export function variantsOf(mark: string, lesson: CourseLesson): Set<string> {
  const key = (m: string) => `${markKind(m)}:${markCore(m)}`;
  const group = lesson.variants.find((g) => g.some((m) => key(m) === key(mark)));
  return new Set((group ?? []).map(key).filter((k) => k !== key(mark)));
}

/** Options: the answer plus distractors (this lesson first, then the rest), shuffled. */
function withDistractors(answer: string, candidates: string[], rng: Rng, key: (s: string) => string): string[] {
  const distractors = uniqueBy(candidates, key).filter((c) => key(c) !== key(answer));
  return shuffle([answer, ...distractors.slice(0, MAX_OPTIONS - 1)], rng);
}

/**
 * One exercise per example. The kind rotates (complete, order, meaning) so a
 * lesson mixes the three, and falls back to another kind when an example does
 * not allow it (no mark, a one-word sentence, nothing to compare with).
 */
export function buildExercises(lesson: CourseLesson, all: CourseLesson[], rng: Rng = Math.random): Exercise[] {
  const others = all.filter((l) => l.slug !== lesson.slug);
  const spanishPool = [...lesson.examples, ...others.flatMap((l) => l.examples)].map((e) => e.spanish);
  const marksOf = (lessons: CourseLesson[]) =>
    lessons.flatMap((l) => l.examples.map((e) => e.mark)).filter((m): m is string => !!m);
  const markPool = [...marksOf([lesson]), ...shuffle(marksOf(others), rng)];
  const order: Exercise['kind'][] = ['complete', 'order', 'meaning'];

  return lesson.examples.map((example, i) => {
    const kinds = [...order.slice(i % order.length), ...order.slice(0, i % order.length)];
    for (const kind of kinds) {
      const exercise = buildOne(kind, example, lesson, spanishPool, markPool, rng);
      if (exercise) return exercise;
    }
    // A lesson with a single one-word example and nothing else: show its meaning alone.
    return { kind: 'meaning', example, options: [example.spanish], answer: example.spanish };
  });
}

function buildOne(
  kind: Exercise['kind'],
  example: CourseExample,
  lesson: CourseLesson,
  spanishPool: string[],
  markPool: string[],
  rng: Rng,
): Exercise | null {
  if (kind === 'complete') {
    if (!example.mark) return null;
    const split = splitMark(example.damana, example.mark);
    if (!split) return null;
    const variants = variantsOf(example.mark, lesson);
    const sameKind = markPool.filter(
      (m) => markKind(m) === markKind(example.mark!) && !variants.has(`${markKind(m)}:${markCore(m)}`),
    );
    const options = withDistractors(example.mark, sameKind, rng, markCore);
    if (options.length < 2) return null;
    return { kind, example, before: split.before, after: split.after, options, answer: example.mark };
  }
  if (kind === 'order') {
    const answer = sentenceWords(example.damana);
    if (answer.length < 2 || answer.length > MAX_ORDER_WORDS) return null;
    let words = shuffle(answer, rng);
    for (let tries = 0; tries < 10 && sameWords(words, answer); tries++) words = shuffle(answer, rng);
    return { kind, example, words, answer };
  }
  const options = withDistractors(example.spanish, spanishPool, rng, (s) => normalize(s));
  if (options.length < 2) return null;
  return { kind: 'meaning', example, options, answer: example.spanish };
}
