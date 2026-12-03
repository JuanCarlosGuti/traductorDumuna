import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { CorpusSource } from '../../query/query.enums';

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

  @ApiProperty({
    nullable: true,
    description: 'How it relates to the idea, in Spanish; null when the engine did not pick it',
  })
  why!: string | null;
}

export class CommentPieceDto {
  @ApiProperty({ description: 'Piece of the proposal' })
  text!: string;

  @ApiProperty({ description: 'Corpus sentence it was copied from' })
  reference!: string;

  @ApiProperty({ description: 'Whether the piece really appears in that sentence' })
  found!: boolean;
}

export class CommentProposalDto {
  @ApiProperty({ description: 'Short Damana sentence built from corpus pieces' })
  damana!: string;

  @ApiProperty({ description: 'What it really says, in Spanish' })
  meaning!: string;

  @ApiProperty({ type: [CommentPieceDto] })
  pieces!: CommentPieceDto[];

  @ApiProperty({
    type: [String],
    description: 'Words of the proposal found in no corpus text or dictionary entry (ʉ ≠ u, ñ ≠ n)',
  })
  unknownWords!: string[];

  @ApiProperty({ description: 'What was changed or joined, and what is uncertain' })
  note!: string;

  @ApiProperty({ minimum: 0, maximum: 1 })
  confidence!: number;
}

export class CommentResponseDto {
  @ApiProperty()
  idea!: string;

  @ApiProperty({ description: 'false: no AI engine, only the word search over the corpus' })
  engine!: boolean;

  @ApiProperty({ type: [String], description: 'Spanish queries searched: the idea and the engine’s rewordings' })
  searches!: string[];

  @ApiProperty({ type: [CommentSentenceDto], description: 'Real sentences that say the idea or a close one' })
  sentences!: CommentSentenceDto[];

  @ApiProperty({ type: [CommentSentenceDto], description: 'Other sentences the search found' })
  alsoFound!: CommentSentenceDto[];

  @ApiProperty({ type: CommentProposalDto, nullable: true })
  proposal!: CommentProposalDto | null;
}
