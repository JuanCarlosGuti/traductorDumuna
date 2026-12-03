import { normalize } from '../common/text/normalizer';
import { fixDamanaSpelling } from '../common/text/spelling';
import { tokenizeDamana } from '../common/text/tokenizer';
import { CorpusSource } from '../query/query.enums';

/**
 * The course «Frases sencillas» (Dec 2026): lessons that teach how to build
 * simple Damana sentences ONLY with sentences that already exist in the
 * corpus. The file is a data file shared in Spanish (curso_frases_sencillas.json
 * in the private data repo): its keys and status values stay in Spanish and are
 * mapped to English here, like the CSV headers.
 */
export const COURSE_FILE = 'curso_frases_sencillas.json';

/**
 * set_phrases: fixed expressions (greetings) with no rule behind them.
 * rule: a rule recorded in reglas_damana.xlsx, still to be confirmed.
 * hypothesis: a pattern seen in what the speakers wrote, still to be confirmed.
 */
export type LessonStatus = 'set_phrases' | 'rule' | 'hypothesis';

const STATUS: Record<string, LessonStatus> = {
  frases: 'set_phrases',
  regla: 'rule',
  hipotesis: 'hypothesis',
};

export interface CourseExampleInput {
  damana: string;
  spanish: string;
  /** What the exercises practise: «-mba» (suffix), «ransh-» (prefix) or «nʉnka» (word). */
  mark: string | null;
}

export interface CourseLessonInput {
  slug: string;
  title: string;
  status: LessonStatus;
  explanation: string;
  pattern: string | null;
  /** Marks that are written variants of the same thing (-mba / -nba). */
  variants: string[][];
  /** Section of the course the lesson belongs to («Predicar»…); null = none. */
  section: string | null;
  examples: CourseExampleInput[];
}

export interface AttestedExample extends CourseExampleInput {
  source: CorpusSource;
  ref: string;
}

export interface PlannedLesson extends Omit<CourseLessonInput, 'examples'> {
  examples: AttestedExample[];
}

export interface CourseRejection {
  lesson: string;
  damana: string;
  reason: string;
}

export interface CoursePlan {
  lessons: PlannedLesson[];
  rejected: CourseRejection[];
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

/**
 * Reads the course file as written by hand. A malformed file throws: the
 * import (and with it the deploy) must stop rather than publish a broken
 * course.
 */
export function parseCourseFile(json: unknown): CourseLessonInput[] {
  const root = json as { lecciones?: unknown };
  if (!root || !Array.isArray(root.lecciones)) {
    throw new Error(`${COURSE_FILE}: it must be an object with a «lecciones» list.`);
  }
  const seen = new Set<string>();
  return root.lecciones.map((raw, i) => {
    const lesson = raw as Record<string, unknown>;
    const slug = text(lesson.id);
    const where = `${COURSE_FILE}, lesson ${i + 1}${slug ? ` (${slug})` : ''}`;
    if (!/^[a-z0-9-]+$/.test(slug)) throw new Error(`${where}: «id» must use only a-z, 0-9 and hyphens.`);
    if (seen.has(slug)) throw new Error(`${where}: the id is repeated.`);
    seen.add(slug);
    const status = STATUS[normalize(text(lesson.estado))];
    if (!status) throw new Error(`${where}: «estado» must be frases, regla or hipotesis.`);
    const title = text(lesson.titulo);
    const explanation = text(lesson.explicacion);
    if (!title || !explanation) throw new Error(`${where}: «titulo» and «explicacion» are required.`);
    if (!Array.isArray(lesson.ejemplos)) throw new Error(`${where}: «ejemplos» must be a list.`);
    const examples = lesson.ejemplos.map((rawExample) => {
      const e = rawExample as Record<string, unknown>;
      return {
        damana: fixDamanaSpelling(text(e.damana)),
        spanish: text(e.espanol),
        mark: fixDamanaSpelling(text(e.marca)) || null,
      };
    });
    const rawVariants = lesson.variantes ?? [];
    if (!Array.isArray(rawVariants) || rawVariants.some((g) => !Array.isArray(g))) {
      throw new Error(`${where}: «variantes» must be a list of lists, e.g. [["-mba", "-nba"]].`);
    }
    const variants = (rawVariants as unknown[][])
      .map((group) => group.map((m) => fixDamanaSpelling(text(m))).filter(Boolean))
      .filter((group) => group.length >= 2);
    return {
      slug,
      title,
      status,
      explanation,
      pattern: text(lesson.patron) || null,
      variants,
      section: text(lesson.seccion) || null,
      examples: examples.filter((e) => e.damana && e.spanish),
    };
  });
}

/** Comparable Damana: normalized, no punctuation, spaces collapsed (ʉ and ñ kept). */
export function comparableDamana(value: string): string {
  return normalize(value)
    .replace(/[^\p{L}ʉ'\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export type MarkKind = 'suffix' | 'prefix' | 'word';

export function markKind(mark: string): MarkKind {
  if (mark.startsWith('-')) return 'suffix';
  if (mark.endsWith('-')) return 'prefix';
  return 'word';
}

/** Whether the mark appears in the sentence as a suffix, a prefix or a whole word. */
export function markFits(damana: string, mark: string): boolean {
  const core = normalize(mark.replace(/^-+|-+$/g, '').trim());
  if (!core) return false;
  const tokens = tokenizeDamana(damana).map((t) => t.normalized);
  switch (markKind(mark)) {
    case 'suffix':
      return tokens.some((t) => t.length > core.length && t.endsWith(core));
    case 'prefix':
      return tokens.some((t) => t.length > core.length && t.startsWith(core));
    default:
      return tokens.includes(core);
  }
}

export interface CorpusText {
  source: CorpusSource;
  ref: string;
  damana: string;
}

/** Where each corpus sentence lives, by its comparable Damana text. */
export class CorpusAttestation {
  private readonly byText = new Map<string, { source: CorpusSource; ref: string }>();

  constructor(texts: CorpusText[]) {
    for (const t of texts) {
      const key = comparableDamana(t.damana);
      if (key && !this.byText.has(key)) this.byText.set(key, { source: t.source, ref: t.ref });
    }
  }

  find(damana: string): { source: CorpusSource; ref: string } | null {
    return this.byText.get(comparableDamana(damana)) ?? null;
  }
}

/**
 * Keeps only examples that exist in the corpus (same Damana once accents,
 * capitals and punctuation are set aside; ʉ ≠ u, ñ ≠ n). A mark that does not
 * appear in its sentence is dropped, but the example stays.
 */
export function planCourse(lessons: CourseLessonInput[], attestation: CorpusAttestation): CoursePlan {
  const rejected: CourseRejection[] = [];
  const planned = lessons.map((lesson) => {
    const examples: AttestedExample[] = [];
    for (const example of lesson.examples) {
      const found = attestation.find(example.damana);
      if (!found) {
        rejected.push({ lesson: lesson.slug, damana: example.damana, reason: 'not in the corpus' });
        continue;
      }
      let mark = example.mark;
      if (mark && !markFits(example.damana, mark)) {
        rejected.push({ lesson: lesson.slug, damana: example.damana, reason: `mark «${mark}» not in the sentence (dropped)` });
        mark = null;
      }
      examples.push({ ...example, mark, source: found.source, ref: found.ref });
    }
    return { ...lesson, examples };
  });
  return { lessons: planned, rejected };
}
