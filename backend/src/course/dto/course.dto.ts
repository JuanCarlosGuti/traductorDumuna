import { ApiProperty } from '@nestjs/swagger';
import { CorpusSource } from '../../query/query.enums';

export class GlossWordDto {
  @ApiProperty({ example: 'urragamba' })
  word!: string;

  @ApiProperty({
    nullable: true,
    example: 'casa',
    description:
      'Dictionary meaning of the word (or of its base) that also appears in the sentence translation; null when there is none to trust',
  })
  meaning!: string | null;

  @ApiProperty({
    nullable: true,
    example: 'urraga',
    description: 'The word without the lesson affix, when it carries it: urragamba → urraga (+ -mba)',
  })
  base!: string | null;
}

export class CourseExampleDto {
  @ApiProperty({ example: 'nʉnka shkua gontka' })
  damana!: string;

  @ApiProperty({ example: 'el agua es una' })
  spanish!: string;

  @ApiProperty({
    nullable: true,
    example: '-mba',
    description: 'What the exercises practise: «-mba» suffix, «ransh-» prefix or a whole word such as «nʉnka»',
  })
  mark!: string | null;

  @ApiProperty({ enum: CorpusSource, description: 'Corpus source where this exact sentence was found' })
  attestedSource!: CorpusSource;

  @ApiProperty({ example: 'o2', description: 'Id of the sentence (external id) or rowid of the phrase / conjugation' })
  attestedRef!: string;

  @ApiProperty({ type: [GlossWordDto], description: 'Word-by-word gloss from the dictionary' })
  gloss!: GlossWordDto[];
}

export class CourseLessonDto {
  @ApiProperty({ example: 'donde' })
  slug!: string;

  @ApiProperty()
  position!: number;

  @ApiProperty({ example: 'Dónde: -mba y -rga' })
  title!: string;

  @ApiProperty({
    enum: ['set_phrases', 'rule', 'hypothesis'],
    description:
      'set_phrases: fixed expressions; rule: a rule recorded in the app, to be confirmed; hypothesis: a pattern seen in what the speakers wrote, to be confirmed',
  })
  status!: 'set_phrases' | 'rule' | 'hypothesis';

  @ApiProperty({ description: 'Plain-Spanish explanation for the learner' })
  explanation!: string;

  @ApiProperty({ nullable: true, example: 'lugar + -mba = en el lugar' })
  pattern!: string | null;

  @ApiProperty({
    type: 'array',
    items: { type: 'array', items: { type: 'string' } },
    example: [['-mba', '-nba']],
    description: 'Marks that are written variants of the same thing: never offered as a wrong answer for each other',
  })
  variants!: string[][];

  @ApiProperty({ nullable: true, example: 'Predicar', description: 'Section of the course the lesson belongs to; null = none' })
  section!: string | null;

  @ApiProperty({ type: [CourseExampleDto] })
  examples!: CourseExampleDto[];
}
