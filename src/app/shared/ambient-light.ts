import { ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, input, viewChild } from '@angular/core';
import type { ThemeRenderer } from '../engine/theme-renderer';

const SIDE = 24, EVERY = 250;

/** A luz que a tela joga em volta, como a de uma TV com LEDs atrás: as cores são as que estão no display agora. */
@Component({
  selector: 'app-ambient-light',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #c width="${SIDE}" height="${SIDE}"></canvas>`,
  host: { 'aria-hidden': 'true' },
  styles: `:host { display: block; pointer-events: none } canvas { display: block; width: 100%; height: 100%; filter: blur(64px) saturate(2.6) }`,
})
export class AmbientLight {
  readonly renderer = input.required<ThemeRenderer>();
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');
  constructor() {
    let off: (() => void) | undefined, timer: ReturnType<typeof setTimeout> | undefined;
    const stop = () => { off?.(); clearTimeout(timer); timer = undefined; };
    effect(() => {
      const r = this.renderer(), ctx = this.canvas().nativeElement.getContext('2d', { willReadFrequently: true })!;
      stop();
      const paint = () => {
        ctx.imageSmoothingQuality = 'high';
        ctx.clearRect(0, 0, SIDE, SIDE);
        ctx.drawImage(r.canvas, 0, 0, SIDE, SIDE);
        // Preto não ilumina: o escuro vira transparente e a cor que sobra fica cheia.
        const img = ctx.getImageData(0, 0, SIDE, SIDE), d = img.data;
        for (let i = 0; i < d.length; i += 4) {
          const top = Math.max(d[i], d[i + 1], d[i + 2]);
          if (top) for (let c = 0; c < 3; c++) d[i + c] = (d[i + c] * 255) / top;
          d[i + 3] = Math.min(255, Math.max(0, top - 24) * 2.6);
        }
        ctx.putImageData(img, 0, 0);
      };
      paint();
      // Vídeo desenha dezenas de vezes por segundo; para uma luz borrada, quatro bastam.
      off = r.onDraw(() => { timer ??= setTimeout(() => { timer = undefined; paint(); }, EVERY); });
    });
    inject(DestroyRef).onDestroy(stop);
  }
}
