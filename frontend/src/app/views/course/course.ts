import { Component, computed, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { CourseExample, CourseLesson, GlossWord } from '../../core/models';
import { label } from '../../shared/labels';
import {
  buildExercises,
  CompleteExercise,
  Exercise,
  MarkSplit,
  markKind,
  MeaningExercise,
  OrderExercise,
  sameWords,
  splitMark,
} from './exercises';

/** Non-breaking hyphen: «-mba» must not be split across two lines. */
const NB_HYPHEN = String.fromCharCode(0x2011);

/** Best score per lesson. Kept only in this browser: it is a convenience, not data. */
export const PROGRESS_KEY = 'curso-frases-sencillas';

export interface LessonScore {
  best: number;
  total: number;
}

function readProgress(): Record<string, LessonScore> {
  try {
    const stored = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '{}');
    return stored && typeof stored === 'object' ? stored : {};
  } catch {
    return {};
  }
}

function writeProgress(progress: Record<string, LessonScore>): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Private mode or storage blocked: the course works the same without it.
  }
}

@Component({
  selector: 'app-course',
  templateUrl: './course.html',
  styleUrl: './course.css',
})
export class CourseView {
  private readonly api = inject(ApiService);
  protected readonly label = label;

  protected readonly lessons = signal<CourseLesson[]>([]);
  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly selectedSlug = signal<string | null>(null);
  protected readonly lesson = computed(() => this.lessons().find((l) => l.slug === this.selectedSlug()) ?? null);
  protected readonly openGloss = signal<ReadonlySet<number>>(new Set());
  protected readonly progress = signal<Record<string, LessonScore>>(readProgress());

  /** Lessons grouped by section, in the order the course file gives them. */
  protected readonly sections = computed(() => {
    const groups: { title: string | null; lessons: CourseLesson[] }[] = [];
    for (const lesson of this.lessons()) {
      const group = groups.find((g) => g.title === lesson.section);
      if (group) group.lessons.push(lesson);
      else groups.push({ title: lesson.section, lessons: [lesson] });
    }
    return groups;
  });

  // Practice
  protected readonly exercises = signal<Exercise[] | null>(null);
  protected readonly index = signal(0);
  protected readonly picked = signal<string | null>(null);
  protected readonly ordered = signal<number[]>([]);
  protected readonly checked = signal(false);
  protected readonly lastCorrect = signal(false);
  protected readonly correct = signal(0);
  protected readonly finished = signal(false);

  protected readonly current = computed(() => this.exercises()?.[this.index()] ?? null);
  protected readonly meaning = computed(() => this.narrow<MeaningExercise>('meaning'));
  protected readonly complete = computed(() => this.narrow<CompleteExercise>('complete'));
  protected readonly order = computed(() => this.narrow<OrderExercise>('order'));
  protected readonly orderedWords = computed(() => {
    const ex = this.order();
    return ex ? this.ordered().map((i) => ex.words[i]) : [];
  });

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      this.lessons.set(await this.api.course());
    } catch {
      this.error.set('No se pudo cargar el curso. ¿Está corriendo el backend?');
    } finally {
      this.loading.set(false);
    }
  }

  private narrow<T extends Exercise>(kind: Exercise['kind']): T | null {
    const ex = this.current();
    return ex && ex.kind === kind ? (ex as T) : null;
  }

  protected open(slug: string): void {
    this.selectedSlug.set(slug);
    this.openGloss.set(new Set());
    this.stopPractice();
  }

  protected backToList(): void {
    this.selectedSlug.set(null);
    this.stopPractice();
  }

  protected toggleGloss(i: number): void {
    const next = new Set(this.openGloss());
    if (next.has(i)) next.delete(i);
    else next.add(i);
    this.openGloss.set(next);
  }

  /** Lesson text with the affixes («-mba», «ransh-») kept on one line. */
  protected keepAffixes(text: string): string {
    return text
      .replace(/(^|[\s(«/])-(?=\p{L})/gu, `$1${NB_HYPHEN}`)
      .replace(/(\p{L})-(?=[\s,.)»]|$)/gu, `$1${NB_HYPHEN}`);
  }

  protected split(example: CourseExample): MarkSplit | null {
    return example.mark ? splitMark(example.damana, example.mark) : null;
  }

  /** «urraga + -mba», «ransh- + ade», or the word itself. */
  protected parts(g: GlossWord, mark: string | null): string {
    if (!g.base || !mark) return g.word;
    return markKind(mark) === 'prefix' ? `${mark} + ${g.base}` : `${g.base} + ${mark}`;
  }

  protected startPractice(): void {
    const l = this.lesson();
    if (!l) return;
    this.exercises.set(buildExercises(l, this.lessons()));
    this.index.set(0);
    this.correct.set(0);
    this.finished.set(false);
    this.resetAnswer();
  }

  protected stopPractice(): void {
    this.exercises.set(null);
    this.finished.set(false);
    this.resetAnswer();
  }

  private resetAnswer(): void {
    this.picked.set(null);
    this.ordered.set([]);
    this.checked.set(false);
    this.lastCorrect.set(false);
  }

  protected choose(option: string): void {
    const ex = this.current();
    if (!ex || ex.kind === 'order' || this.checked()) return;
    this.picked.set(option);
    this.grade(option === ex.answer);
  }

  protected pickWord(i: number): void {
    if (this.checked() || this.ordered().includes(i)) return;
    this.ordered.set([...this.ordered(), i]);
  }

  protected unpickWord(position: number): void {
    if (this.checked()) return;
    this.ordered.set(this.ordered().filter((_, p) => p !== position));
  }

  protected checkOrder(): void {
    const ex = this.order();
    if (!ex || this.checked()) return;
    this.grade(sameWords(this.orderedWords(), ex.answer));
  }

  private grade(ok: boolean): void {
    this.checked.set(true);
    this.lastCorrect.set(ok);
    if (ok) this.correct.update((n) => n + 1);
  }

  protected answerText(ex: Exercise): string {
    return ex.kind === 'order' ? ex.answer.join(' ') : ex.answer;
  }

  protected next(): void {
    const list = this.exercises();
    if (!list) return;
    if (this.index() + 1 < list.length) {
      this.index.update((i) => i + 1);
      this.resetAnswer();
      return;
    }
    this.finished.set(true);
    const l = this.lesson();
    if (!l) return;
    const previous = this.progress()[l.slug];
    if (!previous || this.correct() >= previous.best) {
      const progress = { ...this.progress(), [l.slug]: { best: this.correct(), total: list.length } };
      this.progress.set(progress);
      writeProgress(progress);
    }
  }
}
