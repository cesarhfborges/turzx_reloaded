import { afterRenderEffect, ChangeDetectionStrategy, Component, ElementRef, input, viewChild } from '@angular/core';
import { type Balloon, type Layout, type Popup } from '@shared/multimedia';
import { fontFamily } from '../../engine/assets';
import { drawBalloon } from '../../engine/balloon';

const W = 320, H = 230;
/** Miniatura de um layout, desenhada com o mesmo código do display e as cores escolhidas. */
@Component({
  selector: 'app-layout-tile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<canvas #c [width]="w" [height]="h" aria-hidden="true"></canvas>`,
  styles: `:host { display: block } canvas { display: block; width: 100%; border-radius: 6px }`,
})
export class LayoutTile {
  readonly layout = input.required<Layout>();
  readonly balloon = input.required<Balloon>();
  readonly popup = input.required<Popup>();
  readonly cover = input<ImageBitmap | null>(null);
  protected readonly w = W;
  protected readonly h = H;
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');
  constructor() { afterRenderEffect(() => this.draw(this.layout(), this.balloon(), this.popup(), this.cover())); }
  private draw(l: Layout, b: Balloon, n: Popup, cover: ImageBitmap | null): void {
    const ctx = this.canvas().nativeElement.getContext('2d')!, g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#3d4658');
    g.addColorStop(1, '#5b6a86');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    drawBalloon(ctx, W, H, { ...b, ...l.set, layout: l.id }, n, fontFamily(b.font, () => this.draw(this.layout(), this.balloon(), this.popup(), this.cover())).family ?? 'Noto Sans', cover, n.music?.at || n.at);
  }
}
