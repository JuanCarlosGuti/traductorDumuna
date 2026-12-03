import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { Closeness, CommentResponse, TranslatorStatus } from '../../core/models';
import { UPlusDirective } from '../../shared/u-plus.directive';

const CLOSENESS_LABELS: Record<Closeness, string> = {
  same: 'dice lo mismo',
  close: 'idea parecida',
  part: 'dice una parte',
};

/**
 * Help with a meeting comment: the person writes an idea in Spanish and gets
 * several short ways to say it, or a close message, built from real corpus
 * sentences, each with the sentences it comes from.
 */
@Component({
  selector: 'app-comment',
  imports: [UPlusDirective],
  templateUrl: './comment.html',
  styleUrl: './comment.css',
})
export class CommentView {
  private readonly api = inject(ApiService);

  protected readonly status = signal<TranslatorStatus | null>(null);
  protected readonly idea = signal('');
  protected readonly result = signal<CommentResponse | null>(null);
  protected readonly error = signal('');
  protected readonly loading = signal(false);

  /** Two Claude calls (simplifying the idea, then building): without a notice it looks frozen. */
  protected readonly waitMessage = computed(() =>
    this.status()?.provider === 'anthropic'
      ? 'Buscando en el corpus y armando sugerencias con Claude… suele tardar unos 10 s.'
      : 'Buscando en el corpus…',
  );

  constructor() {
    void this.loadStatus();
  }

  private async loadStatus(): Promise<void> {
    try {
      this.status.set(await this.api.translatorStatus());
    } catch {
      this.status.set(null);
    }
  }

  protected async ask(event: Event): Promise<void> {
    event.preventDefault();
    const idea = this.idea().trim();
    if (!idea || this.loading()) return;

    this.loading.set(true);
    this.error.set('');
    try {
      this.result.set(await this.api.comment(idea));
    } catch (e) {
      this.result.set(null);
      this.error.set(this.errorMessage(e));
    } finally {
      this.loading.set(false);
    }
  }

  protected closenessLabel(closeness: Closeness): string {
    return CLOSENESS_LABELS[closeness];
  }

  private errorMessage(e: unknown): string {
    if (e instanceof HttpErrorResponse) {
      if (e.status === 0) {
        return 'No se pudo contactar el backend. ¿Está corriendo en el puerto 3000?';
      }
      const message = (e.error as { message?: string | string[] })?.message;
      if (Array.isArray(message)) return message.join('; ');
      if (typeof message === 'string') return message;
    }
    return 'Error inesperado al buscar. Reintenta.';
  }
}
