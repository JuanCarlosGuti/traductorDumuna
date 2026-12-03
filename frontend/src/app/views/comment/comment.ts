import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { CommentResponse, TranslatorStatus } from '../../core/models';
import { UPlusDirective } from '../../shared/u-plus.directive';

/**
 * Help with a meeting comment: the person writes an idea in Spanish and gets
 * real corpus sentences that say it or something close, plus a short sentence
 * built only from their pieces.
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

  /** Two Claude calls (rewording the idea, then choosing and building): without a notice it looks frozen. */
  protected readonly waitMessage = computed(() =>
    this.status()?.provider === 'anthropic'
      ? 'Buscando en el corpus y armando la frase con Claude… suele tardar entre 10 y 20 s.'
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

  protected percent(confidence: number): number {
    return Math.round(confidence * 100);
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
