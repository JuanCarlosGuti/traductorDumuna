// Mirror of the backend DTOs (backend/src/query, srs, translation and pending_items).

export type Language = 'damana' | 'spanish';
export type CorpusSource = 'sentences' | 'phrases' | 'vocabulary' | 'conjugations';
export type CorpusDomain = 'biblical' | 'everyday' | 'grammar';

export interface Concordance {
  source: CorpusSource;
  id: number;
  reference: string;
  fragment: string;
  parallelText: string;
  score: number | null;
}

export interface SearchResponse {
  query: string;
  language: Language;
  mode: 'concordance' | 'similarity';
  total: number;
  results: Concordance[];
}

export interface SourceFrequency {
  source: CorpusSource;
  frequency: number;
}

export interface CandidateTranslation {
  word: string;
  cooccurrences: number;
}

export interface WordCardVocabularyEntry {
  spanish: string;
  category: string | null;
  notes: string | null;
  source: string | null;
}

export interface VerbForm {
  damana: string;
  spanish: string;
  lemma: string;
}

export interface WordCard {
  word: string;
  vocabularyEntries: WordCardVocabularyEntry[];
  verbForms: VerbForm[];
  totalFrequency: number;
  frequencyBySource: SourceFrequency[];
  concordances: Concordance[];
  candidateTranslations: CandidateTranslation[];
}

export interface Frequency {
  word: string;
  frequency: number;
  translation: string | null;
  category: string | null;
}

export interface Lemma {
  lemma: string;
  forms: number;
}

export interface Conjugation {
  id: number;
  damana: string;
  spanish: string;
  lemma: string;
  source: string | null;
  notes: string | null;
}

export interface ConjugationTable {
  lemma: string;
  conjugations: Conjugation[];
}

export type Grade = 'again' | 'hard' | 'good' | 'easy';

export interface SrsCard {
  word: string;
  type: 'vocabulary' | 'frequency';
  translation: string;
  repetitions: number;
}

export interface SrsStatus {
  card: SrsCard | null;
  pendingCards: number;
  newCards: number;
}

export interface UpdatedProgress {
  word: string;
  repetitions: number;
  intervalDays: number;
  nextReview: string;
}

export type TranslationDirection = 'damana_to_spanish' | 'spanish_to_damana';

export interface ExampleFragment {
  source: CorpusSource;
  domain: CorpusDomain;
  reference: string;
  damana: string;
  spanish: string;
  score: number;
}

export type SupportLevel = 'good' | 'partial' | 'review';

export interface Support {
  level: SupportLevel;
  reasons: string[];
}

export interface GlossPair {
  origin: string;
  target: string;
}

export type MatchKind = 'exact' | 'no_accents' | 'synonym' | 'singular' | 'phrase' | 'possible';

export interface Sense {
  word: string;
  spanish: string;
  damana: string;
  category: string | null;
  match: MatchKind;
}

export interface UsedProperName {
  inText: string;
  spanish: string;
  damana: string;
}

export interface UsedRule {
  form: string;
  meaning: string | null;
  example: string | null;
  trigger: string | null;
}

export interface TranslationResponse {
  translation: string;
  gloss: GlossPair[];
  wordsWithoutEquivalent: string[];
  appliedRules: string[];
  confidence: number;
  briefExplanation: string;
  support: Support;
  examples: ExampleFragment[];
  dictionary: Sense[];
  properNames: UsedProperName[];
  rules: UsedRule[];
  triggers: string[];
}

export interface TranslatorStatus {
  available: boolean;
  provider: 'anthropic' | 'compatible' | null;
  model: string | null;
}

export type ValidationOrigin = 'confirmed' | 'corrected';

export interface ValidateTranslation {
  text: string;
  direction: TranslationDirection;
  translation: string;
  origin: ValidationOrigin;
  modelTranslation?: string;
}

export interface SavedValidation {
  saved: boolean;
  total: number;
}

export interface PendingItem {
  id: number;
  word: string;
  language: Language;
  context: string | null;
  timesRequested: number;
  status: 'pending' | 'exported' | 'resolved';
  origin: 'translator' | 'elicitation';
  createdAt: string;
  updatedAt: string;
}

export interface VocabularyEntry {
  id: number;
  spanish: string;
  damana: string;
  category: string | null;
  notes: string | null;
  source: string | null;
}

export interface Phrase {
  id: number;
  source: string | null;
  damana: string;
  spanish: string | null;
  notes: string | null;
  domain: CorpusDomain;
}

/** Course «Frases sencillas» (GET /api/course). */
export type LessonStatus = 'set_phrases' | 'rule' | 'hypothesis';

export interface GlossWord {
  word: string;
  /** Dictionary meaning confirmed by the sentence translation; null if none. */
  meaning: string | null;
  /** The word without the lesson affix (urragamba → urraga), when it carries it. */
  base: string | null;
}

export interface CourseExample {
  damana: string;
  spanish: string;
  /** «-mba» suffix, «ransh-» prefix or a whole word such as «nʉnka». */
  mark: string | null;
  attestedSource: CorpusSource;
  attestedRef: string;
  gloss: GlossWord[];
}

export interface CourseLesson {
  slug: string;
  position: number;
  title: string;
  status: LessonStatus;
  explanation: string;
  pattern: string | null;
  /** Marks that are written variants of the same thing (-mba / -nba). */
  variants: string[][];
  /** Section of the course («Predicar»…); null = none. */
  section: string | null;
  examples: CourseExample[];
}

/** A real corpus sentence offered by the comment assistant. */
export interface CommentSentence {
  source: CorpusSource;
  reference: string;
  damana: string;
  spanish: string;
  /** How it relates to the idea; null when the engine did not pick it. */
  why: string | null;
}

export interface CommentPiece {
  text: string;
  reference: string;
  /** Whether the piece really appears in that sentence. */
  found: boolean;
}

export interface CommentProposal {
  damana: string;
  meaning: string;
  pieces: CommentPiece[];
  /** Words in no corpus text or dictionary entry. */
  unknownWords: string[];
  note: string;
  confidence: number;
}

export interface CommentResponse {
  idea: string;
  /** false: no AI engine, only the word search. */
  engine: boolean;
  searches: string[];
  sentences: CommentSentence[];
  alsoFound: CommentSentence[];
  proposal: CommentProposal | null;
}
