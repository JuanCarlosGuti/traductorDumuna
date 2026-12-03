import { Module } from '@nestjs/common';
import { QueryModule } from '../query/query.module';
import { TranslationModule } from '../translation/translation.module';
import { CommentController } from './comment.controller';
import { CommentService } from './comment.service';

@Module({
  imports: [QueryModule, TranslationModule],
  controllers: [CommentController],
  providers: [CommentService],
})
export class CommentModule {}
