import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, signal, untracked } from '@angular/core';
import type { ThemeInfo } from '@shared/types';
import { invoke } from '../core/desktop';
import { themeUrl } from '../engine/assets';
import { queuedPreview } from '../engine/preview';

/** Miniatura de uma tela. Quando a tela não traz foto pronta, desenha uma com dados de exemplo. */
@Component({
  selector: 'app-thumb',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@if (src(); as s) { <img [src]="s" alt="" loading="lazy" (error)="failed.set(true)" /> } @else { <i class="pi pi-image" aria-hidden="true"></i> }`,
  styles: `:host { display: grid; place-items: center; overflow: hidden; color: var(--muted) } img { width: 100%; height: 100%; object-fit: contain; min-height: 0; min-width: 0 }`,
})
export class Thumb {
  readonly theme = input.required<ThemeInfo>();
  protected readonly failed = signal(false);
  private readonly made = signal('');
  protected readonly src = computed(() => {
    const t = this.theme();
    return t.hasPreview && !this.failed() ? `${themeUrl(t.name, 'preview.png')}?${t.mtime}` : this.made();
  });
  private alive = true;
  constructor() {
    effect(() => {
      const t = this.theme();
      if ((t.hasPreview && !this.failed()) || t.error) return;
      void queuedPreview(t.name, () => (this.alive ? invoke('themes:read', t.name) : Promise.reject(new Error('fechada')))).then((png) => {
        if (png && this.alive) untracked(() => { this.free(); this.made.set(URL.createObjectURL(new Blob([png as Uint8Array<ArrayBuffer>], { type: 'image/png' }))); });
      }).catch(() => undefined);
    });
    inject(DestroyRef).onDestroy(() => { this.alive = false; this.free(); });
  }
  private free(): void { if (this.made()) URL.revokeObjectURL(this.made()); }
}
