import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { tokenizeDamana } from '../common/text/tokenizer';
import { comparableDamana } from '../importer/course';
import { Language } from '../query/query.enums';
import { isAlmostEqual, RetrievalService, RetrievedFragment } from '../query/retrieval.service';
import { TranslationService } from '../translation/translation.service';
import {
  buildComposeSystemPrompt,
  buildComposeUserPrompt,
  buildSearchSystemPrompt,
  buildSearchUserPrompt,
  ComposeAnswer,
  COMPOSE_SCHEMA,
  MAX_CANDIDATES,
  parseCompose,
  parseSearches,
  SEARCH_SCHEMA,
} from './comment.prompt';
import { CommentProposalDto, CommentResponseDto, CommentSentenceDto } from './dto/comment.dto';

/** Sentences taken from each search before merging them. */
const PER_SEARCH = 12;
/** Without an engine only the word search is left: its best sentences. */
const WITHOUT_ENGINE = 8;
/** Sentences the search found that the engine did not pick, shown apart. */
const ALSO_FOUND = 8;

/**
 * Comment assistant: from an idea in Spanish, real corpus sentences that say
 * it or something close, and a short proposal built only with their pieces.
 * Two engine calls: one rewords the idea into searches (the corpus is searched
 * by words, not by meaning), the other picks and builds from what they found.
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
        searches: [idea],
        sentences: this.search([idea]).slice(0, WITHOUT_ENGINE).map((f) => sentenceOf(f, null)),
        alsoFound: [],
        proposal: null,
      };
    }

    const first = await this.translation.complete(
      buildSearchSystemPrompt(),
      buildSearchUserPrompt(idea),
      SEARCH_SCHEMA,
    );
    this.logger.log(this.translation.usageSummary('Comment search', first.usage, first.durationMs));
    const searches = [idea, ...parseSearches(first.json, idea)];
    const candidates = this.search(searches);
    if (candidates.length === 0) {
      return { idea, engine: true, searches, sentences: [], alsoFound: [], proposal: null };
    }

    const second = await this.translation.complete(
      buildComposeSystemPrompt(),
      buildComposeUserPrompt(idea, candidates),
      COMPOSE_SCHEMA,
    );
    this.logger.log(this.translation.usageSummary('Comment proposal', second.usage, second.durationMs));
    const answer = parseCompose(second.json, candidates.length);
    const picked = new Set(answer.chosen.map((c) => c.index));
    return {
      idea,
      engine: true,
      searches,
      // Damana and Spanish come from the corpus, never from the model.
      sentences: answer.chosen.map((c) => sentenceOf(candidates[c.index], c.why || null)),
      alsoFound: candidates
        .filter((_, i) => !picked.has(i))
        .slice(0, ALSO_FOUND)
        .map((f) => sentenceOf(f, null)),
      proposal: this.proposalOf(answer, candidates),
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

  /** The proposal with what the corpus backs: where each piece comes from and which words it lacks. */
  private proposalOf(answer: ComposeAnswer, candidates: RetrievedFragment[]): CommentProposalDto | null {
    if (!answer.proposal) return null;
    const unknownWords: string[] = [];
    for (const token of tokenizeDamana(answer.proposal)) {
      if (this.retrieval.isAttestedWord(token.normalized)) continue;
      if (!unknownWords.some((w) => w.toLowerCase() === token.original.toLowerCase())) {
        unknownWords.push(token.original);
      }
    }
    return {
      damana: answer.proposal,
      meaning: answer.meaning,
      pieces: answer.pieces.map((p) => {
        const from = candidates[p.index];
        return {
          text: p.text,
          reference: from.reference,
          found: ` ${comparableDamana(from.damana)} `.includes(` ${comparableDamana(p.text)} `),
        };
      }),
      unknownWords,
      note: answer.note,
      confidence: answer.confidence,
    };
  }
}

function sentenceOf(fragment: RetrievedFragment, why: string | null): CommentSentenceDto {
  return {
    source: fragment.source,
    reference: fragment.reference,
    damana: fragment.damana,
    spanish: fragment.spanish,
    why,
  };
}
