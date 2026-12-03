import { Module } from '@nestjs/common';
import { QueryModule } from '../query/query.module';
import { CourseController } from './course.controller';
import { CourseRepository } from './course.repository';
import { CourseService } from './course.service';

@Module({
  imports: [QueryModule],
  controllers: [CourseController],
  providers: [CourseRepository, CourseService],
})
export class CourseModule {}
