import { Body, Controller, Post } from '@nestjs/common';
import { ApiBadGatewayResponse, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CommentService } from './comment.service';
import { CommentDto, CommentResponseDto } from './dto/comment.dto';

@ApiTags('comment')
@Controller('comment')
export class CommentController {
  constructor(private readonly comment: CommentService) {}

  @Post()
  @ApiOperation({
    summary: 'Help with a meeting comment: several short ways to say an idea, or a close message, built from corpus pieces',
    description:
      'The engine rewords the idea into simpler Spanish and searches, the corpus is searched by words with each one, and the engine builds up to four suggestions from the sentences and dictionary words found, each with its meaning, how close it is to the idea and the real sentences it comes from. Words found nowhere in the corpus are flagged. Without an engine it answers with the word search alone (engine=false).',
  })
  @ApiOkResponse({ type: CommentResponseDto })
  @ApiBadGatewayResponse({ description: 'Provider error or unparseable response' })
  suggest(@Body() dto: CommentDto): Promise<CommentResponseDto> {
    return this.comment.suggest(dto.idea);
  }
}
