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
    summary: 'Help with a meeting comment: real sentences close to an idea and a short proposal',
    description:
      'The engine rewords the idea into Spanish searches, the corpus is searched by words with each one, and the engine picks the real sentences that say the idea or a close one and builds a short proposal only from their pieces. Unknown words and pieces that do not appear in their sentence are flagged. Without an engine it answers with the word search alone (engine=false).',
  })
  @ApiOkResponse({ type: CommentResponseDto })
  @ApiBadGatewayResponse({ description: 'Provider error or unparseable response' })
  suggest(@Body() dto: CommentDto): Promise<CommentResponseDto> {
    return this.comment.suggest(dto.idea);
  }
}
