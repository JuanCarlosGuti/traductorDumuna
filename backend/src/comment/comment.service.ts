import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { tokenizeDamana } from '../common/text/tokenizer';
import { FoundSense } from '../query/dictionary';
import { Language } from '../query/query.enums';
import { isAlmostEqual, RetrievalService, RetrievedFragment } from '../query/retrieval.service';
import { TranslationService } from '../translation/translation.service';
import {
  buildComposeSystemPrompt,
  buildComposeUserPrompt,
  buildSearchSystemPrompt,
  buildSearchUserPrompt,
  COMPOSE_SCHEMA,
  MAX_CANDIDATES,
  MAX_WORDS,
  parseCompose,
  parseSearchStep,
  SEARCH_SCHEMA,
} from './comment.prompt';
import { CommentResponseDto, CommentSentenceDto } from './dto/comment.dto';

/** Sentences taken from each search before merging them. */
const PER_SEARCH = 10;
/** Without an engine only the word search is left: its best sentences. */
const WITHOUT_ENGINE = 8;

/**
 * Comment assistant: from an idea in Spanish, several short ways to say it,
 * or a close message, built only from corpus pieces. Two engine calls: the
 * first rewords the idea into simpler Spanish and searches (the corpus is
 * searched by words, not by meaning); the second builds the suggestions from
 * the sentences and dictionary words those searches found.
 */
@Injectable()
export class CommentService {
  private readonly logger = new Logger(CommentService.name);

  constructor(
    private readonly translation: TranslationService,
    private readonly retrieval: RetrievalService,
  ) {}

  async suggest(rawIdea: string): Promise<CommentResponseDto> {
    const idea = rawIdea.replace(/\s+/g, ' ').trim();
    if (!idea) throw new BadRequestException('Escribe la idea que quieres decir.');

    if (!this.translation.available()) {
      return {
        idea,
        engine: false,
        simpler: [],
        searches: [idea],
        suggestions: [],
        sentences: this.search([idea]).slice(0, WITHOUT_ENGINE).map(sentenceOf),
      };
    }

    const first = await this.translation.complete(
      buildSearchSystemPrompt(),
      buildSearchUserPrompt(idea),
      SEARCH_SCHEMA,
    );
    this.logger.log(this.translation.usageSummary('Comment search', first.usage, first.durationMs));
    const { simpler, searches } = parseSearchStep(first.json, idea);
    const queries = [idea, ...simpler, ...searches];
    const candidates = this.search(queries);
    const words = this.words([idea, ...simpler]);
    const empty = { idea, engine: true, simpler, searches: queries, suggestions: [], sentences: [] };
    if (candidates.length === 0) return empty;

    const second = await this.translation.complete(
      buildComposeSystemPrompt(),
      buildComposeUserPrompt(idea, simpler, candidates, words),
      COMPOSE_SCHEMA,
    );
    this.logger.log(this.translation.usageSummary('Comment suggestions', second.usage, second.durationMs));
    return {
      ...empty,
      suggestions: parseCompose(second.json, candidates.length).map((s) => ({
        damana: s.damana,
        meaning: s.meaning,
        closeness: s.closeness,
        note: s.note,
        unknownWords: this.unknownWords(s.damana),
        // The sources come from the corpus, never from the model.
        sources: s.sources.map((i) => sentenceOf(candidates[i])),
      })),
    };
  }

  /**
   * Union of the searches: each sentence keeps its best score, near-duplicates
   * out, at most MAX_CANDIDATES.
   */
  private search(queries: string[]): RetrievedFragment[] {
    const best = new Map<string, RetrievedFragment>();
    for (const query of queries) {
      for (const fragment of this.retrieval.similar(query, Language.spanish, PER_SEARCH)) {
        const key = `${fragment.source}:${fragment.id}`;
        const seen = best.get(key);
        if (!seen || fragment.score > seen.score) best.set(key, fragment);
      }
    }
    const unique: RetrievedFragment[] = [];
    for (const fragment of [...best.values()].sort((a, b) => b.score - a.score)) {
      if (unique.some((u) => isAlmostEqual(u, fragment))) continue;
      unique.push(fragment);
      if (unique.length === MAX_CANDIDATES) break;
    }
    return unique;
  }

  /** Dictionary words for the idea and its simpler versions; prefix guesses left out. */
  private words(texts: string[]): FoundSense[] {
    const words: FoundSense[] = [];
    for (const text of texts) {
      for (const sense of this.retrieval.lookUp(text, Language.spanish)) {
        if (sense.match === 'possible') continue;
        if (words.some((w) => w.spanish === sense.spanish && w.damana === sense.damana)) continue;
        words.push(sense);
      }
    }
    return words.slice(0, MAX_WORDS);
  }

  /** Words of a suggestion found in no corpus text or dictionary entry. */
  private unknownWords(damana: string): string[] {
    const unknown: string[] = [];
    for (const token of tokenizeDamana(damana)) {
      if (this.retrieval.isAttestedWord(token.normalized)) continue;
      if (!unknown.some((w) => w.toLowerCase() === token.original.toLowerCase())) unknown.push(token.original);
    }
    return unknown;
  }
}

function sentenceOf(fragment: RetrievedFragment): CommentSentenceDto {
  return {
    source: fragment.source,
    reference: fragment.reference,
    damana: fragment.damana,
    spanish: fragment.spanish,
  };
}
