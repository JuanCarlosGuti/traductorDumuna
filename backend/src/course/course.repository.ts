import { Inject, Injectable } from '@nestjs/common';
import type { Database } from 'better-sqlite3';
import { DB_CONNECTION } from '../database/database.constants';
import { CorpusSource } from '../query/query.enums';

export interface CourseLessonRow {
  slug: string;
  position: number;
  title: string;
  status: 'set_phrases' | 'rule' | 'hypothesis';
  explanation: string;
  pattern: string | null;
  variants: string[][];
  section: string | null;
}

export interface CourseExampleRow {
  lessonSlug: string;
  damana: string;
  spanish: string;
  mark: string | null;
  attestedSource: CorpusSource;
  attestedRef: string;
}

/** Read-only access to the course tables (filled by the importer). */
@Injectable()
export class CourseRepository {
  constructor(@Inject(DB_CONNECTION) private readonly db: Database) {}

  listLessons(): CourseLessonRow[] {
    const rows = this.db
      .prepare('SELECT slug, position, title, status, explanation, pattern, variants, section FROM course_lessons ORDER BY position')
      .all() as (Omit<CourseLessonRow, 'variants'> & { variants: string | null })[];
    return rows.map((r) => ({ ...r, variants: r.variants ? (JSON.parse(r.variants) as string[][]) : [] }));
  }

  listExamples(): CourseExampleRow[] {
    return this.db
      .prepare(
        `SELECT lesson_slug AS lessonSlug, damana, spanish, mark,
                attested_source AS attestedSource, attested_ref AS attestedRef
         FROM course_examples ORDER BY lesson_slug, position`,
      )
      .all() as CourseExampleRow[];
  }
}
