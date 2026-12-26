import { ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, input, viewChild } from '@angular/core';
import type { ThemeRenderer } from '../engine/theme-renderer';

/** Mostra na janela o que o motor está desenhando, ponto por ponto. */
@Component({
  selector: 'app-live-canvas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #c role="img" [attr.aria-label]="label()"></canvas>`,
  styles: `:host { display: contents } canvas { display: block; max-width: 100%; max-height: 100%; }`,
})
export class LiveCanvas {
  readonly renderer = input.required<ThemeRenderer>();
  readonly label = input('Prévia ao vivo da tela');
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');
  constructor() {
    let off: (() => void) | undefined;
    effect(() => {
      const r = this.renderer(), el = this.canvas().nativeElement, ctx = el.getContext('2d')!;
      off?.();
      off = r.onDraw(() => {
        if (el.width !== r.canvas.width || el.height !== r.canvas.height) { el.width = r.canvas.width; el.height = r.canvas.height; }
        ctx.drawImage(r.canvas, 0, 0);
      });
    });
    inject(DestroyRef).onDestroy(() => off?.());
  }
}
