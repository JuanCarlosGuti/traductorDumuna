import { Injectable } from '@nestjs/common';
import { normalize } from '../common/text/normalizer';
import { isSpanishStopword } from '../common/text/stopwords-es';
import { tokenizeDamana } from '../common/text/tokenizer';
import { markKind } from '../importer/course';
import { CorpusRepository } from '../query/corpus.repository';
import { DictionaryIndex, SYNONYMS_ES, singularCandidates, spanishAlternatives } from '../query/dictionary';
import { Language } from '../query/query.enums';
import { CourseRepository } from './course.repository';
import { CourseLessonDto, GlossWordDto } from './dto/course.dto';

/** Words of the Spanish translation, with singulars and colloquial synonyms (mamá → madre). */
function translationWords(spanish: string): Set<string> {
  const words = new Set<string>();
  for (const token of tokenizeDamana(spanish)) {
    const w = token.normalized;
    for (const form of [w, ...singularCandidates(w)]) {
      words.add(form);
      for (const synonym of SYNONYMS_ES[form] ?? []) words.add(normalize(synonym));
    }
  }
  return words;
}

/**
 * A dictionary meaning fits the sentence when all its content words are in
 * the translation. A meaning made only of small words («cómo», «tu», «aquí»)
 * is compared whole: those are exactly the question words and pronouns the
 * lessons teach.
 */
function fitsTranslation(meaning: string, words: Set<string>): boolean {
  const all = tokenizeDamana(meaning).map((t) => t.normalized);
  const content = all.filter((w) => !isSpanishStopword(w));
  const required = content.length > 0 ? content : all;
  return required.length > 0 && required.every((w) => words.has(w) || singularCandidates(w).some((s) => words.has(s)));
}

/** The token without the lesson's affix: urragamba - «-mba» → urraga; ranshade - «ransh-» → ade. */
function baseWithoutMark(token: string, mark: string | null): string | null {
  if (!mark) return null;
  const kind = markKind(mark);
  if (kind === 'word') return null;
  const core = normalize(mark.replace(/^-+|-+$/g, ''));
  const normalized = normalize(token);
  if (normalized.length <= core.length) return null;
  if (kind === 'suffix' && normalized.endsWith(core)) return token.slice(0, token.length - core.length);
  if (kind === 'prefix' && normalized.startsWith(core)) return token.slice(core.length);
  return null;
}

/**
 * Word-by-word gloss of a course sentence. Only what can be trusted is shown:
 * a dictionary meaning appears when the dictionary has that exact word (or its
 * base without the lesson's affix) AND the meaning is in the sentence's own
 * translation. Guesses by similar spelling were tried and were mostly wrong
 * (ranshe «mi» came out as «hermano»), so a word without a trustworthy meaning
 * gets null. The base is given for the word that carries the lesson's affix.
 */
export function glossOf(
  damana: string,
  spanish: string,
  mark: string | null,
  dictionary: DictionaryIndex,
): GlossWordDto[] {
  const words = translationWords(spanish);
  return tokenizeDamana(damana).map((token) => {
    const base = baseWithoutMark(token.original, mark);
    let meaning: string | null = null;
    for (const form of base ? [token.original, base] : [token.original]) {
      const senses = dictionary.search(form, Language.damana).filter((s) => s.match === 'exact');
      const fitting = senses
        .flatMap((s) => spanishAlternatives(s.spanish))
        .find((alternative) => fitsTranslation(alternative, words));
      if (fitting) {
        meaning = fitting.charAt(0).toLowerCase() + fitting.slice(1);
        break;
      }
    }
    return { word: token.original, meaning, base };
  });
}

@Injectable()
export class CourseService {
  private dictionary?: DictionaryIndex;

  constructor(
    private readonly course: CourseRepository,
    private readonly corpus: CorpusRepository,
  ) {}

  /** The whole course: few lessons and examples, so it travels in one response. */
  lessons(): CourseLessonDto[] {
    const examples = this.course.listExamples();
    const dictionary = this.getDictionary();
    return this.course.listLessons().map((lesson) => ({
      ...lesson,
      examples: examples
        .filter((e) => e.lessonSlug === lesson.slug)
        .map(({ lessonSlug: _slug, ...e }) => ({ ...e, gloss: glossOf(e.damana, e.spanish, e.mark, dictionary) })),
    }));
  }

  private getDictionary(): DictionaryIndex {
    if (!this.dictionary) this.dictionary = new DictionaryIndex(this.corpus.listVocabulary());
    return this.dictionary;
  }
}
