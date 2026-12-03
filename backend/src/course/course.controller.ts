import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CourseService } from './course.service';
import { CourseLessonDto } from './dto/course.dto';

@ApiTags('course')
@Controller('course')
export class CourseController {
  constructor(private readonly course: CourseService) {}

  @Get()
  @ApiOperation({
    summary: 'The course «Frases sencillas»: lessons with real corpus sentences and their word-by-word gloss',
    description: 'Empty list when the corpus has no curso_frases_sencillas.json.',
  })
  @ApiOkResponse({ type: [CourseLessonDto] })
  lessons(): CourseLessonDto[] {
    return this.course.lessons();
  }
}
