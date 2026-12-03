import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { CorpusSource } from '../../query/query.enums';
import { Closeness } from '../comment.prompt';

export class CommentDto {
  @ApiProperty({
    description: 'What the person wants to say, in Spanish',
    example: 'Jehová nos ayuda a superar las dificultades',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(300)
  idea!: string;
}

export class CommentSentenceDto {
  @ApiProperty({ enum: CorpusSource })
  source!: CorpusSource;

  @ApiProperty({ example: 'frase 26 (Frases para comentar)' })
  reference!: string;

  @ApiProperty({ description: 'Exactly as it is in the corpus' })
  damana!: string;

  @ApiProperty()
  spanish!: string;
}

export class CommentSuggestionDto {
  @ApiProperty({ description: 'One to three short Damana sentences built from corpus pieces' })
  damana!: string;

  @ApiProperty({ description: 'What it really says, in Spanish' })
  meaning!: string;

  @ApiProperty({
    enum: ['same', 'close', 'part'],
    description: 'same: says the idea · close: a simpler or close message · part: only part of it',
  })
  closeness!: Closeness;

  @ApiProperty({ description: 'How it was built and what is uncertain' })
  note!: string;

  @ApiProperty({
    type: [String],
    description: 'Words found in no corpus text or dictionary entry (ʉ ≠ u, ñ ≠ n)',
  })
  unknownWords!: string[];

  @ApiProperty({ type: [CommentSentenceDto], description: 'Real corpus sentences it was built from' })
  sources!: CommentSentenceDto[];
}

export class CommentResponseDto {
  @ApiProperty()
  idea!: string;

  @ApiProperty({ description: 'false: no AI engine, only the word search over the corpus' })
  engine!: boolean;

  @ApiProperty({ type: [String], description: 'Simpler ways to say the idea, in Spanish (engine only)' })
  simpler!: string[];

  @ApiProperty({ type: [String], description: 'Every Spanish query searched in the corpus' })
  searches!: string[];

  @ApiProperty({ type: [CommentSuggestionDto], description: 'Ways to say the message (engine only)' })
  suggestions!: CommentSuggestionDto[];

  @ApiProperty({
    type: [CommentSentenceDto],
    description: 'Without an engine: the corpus sentences that share the most words with the idea',
  })
  sentences!: CommentSentenceDto[];
}
