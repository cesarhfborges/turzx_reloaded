import { ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, signal } from '@angular/core';
import { Button } from 'primeng/button';
import type { ThemeElement } from '@shared/theme';
import type { Box } from '../../engine/draw';
import { LiveCanvas } from '../../shared/live-canvas';
import { EditorStore } from './editor-store';

interface Drag { kind: 'move' | 'zone' | 'size'; x: number; y: number; key: string; w: number; h: number; moved: boolean }
const LED = 12;

/** A tela em edição: clicar escolhe, arrastar move, o canto redimensiona e desenhar no vazio mede uma área. */
@Component({
  selector: 'app-stage',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, LiveCanvas],
  host: { '(wheel)': 'wheel($event)' },
  template: `
    <div class="scroll area">
      <div class="led" [style.background]="'rgb(' + st.model().led + ')'" [style.padding.px]="led">
        <div class="screen" [style.width.px]="st.model().width * zoom()" [style.height.px]="st.model().height * zoom()"
          (pointerdown)="down($event)" (pointermove)="drag($event)" (pointerup)="up()" (pointercancel)="up()">
          <app-live-canvas [style.clip-path]="round() ? 'circle(50%)' : null" [renderer]="st.renderer" label="Tela em edição" />
          @for (b of frames(); track b.id) {
            <div class="frame" [style.left.px]="b.x * zoom()" [style.top.px]="b.y * zoom()" [style.width.px]="b.w * zoom()" [style.height.px]="b.h * zoom()">
              @if (b.size) { <i class="handle" (pointerdown)="downSize($event)"></i> }
            </div>
          }
          @if (zone(); as z) { <div class="zone" [style.left.px]="z.x * zoom()" [style.top.px]="z.y * zoom()" [style.width.px]="z.w * zoom()" [style.height.px]="z.h * zoom()"></div> }
        </div>
      </div>
    </div>
    <div class="foot">
      <p-button icon="pi pi-minus" size="small" severity="secondary" ariaLabel="Diminuir zoom" (onClick)="setZoom(zoom() - 0.2)" />
      <button type="button" class="pct" title="Ajustar à janela" (click)="fit()">{{ pct() }}%</button>
      <p-button icon="pi pi-plus" size="small" severity="secondary" ariaLabel="Aumentar zoom" (onClick)="setZoom(zoom() + 0.2)" />
      <span class="muted ellipsis" role="status">{{ coords() }}</span>
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0 } .area { flex: 1; min-height: 0; display: flex; padding: 14px } .led { margin: auto; border-radius: 3px; flex: none }
    .screen { position: relative; cursor: default; touch-action: none; user-select: none } .screen ::ng-deep canvas { width: 100%; height: 100%; max-width: none; max-height: none; image-rendering: auto; pointer-events: none }
    .frame { position: absolute; outline: 1.5px solid #57c8ff; box-shadow: 0 0 0 2.5px #0007; pointer-events: none } .handle { position: absolute; right: -6px; bottom: -6px; width: 12px; height: 12px; background: #57c8ff; border: 2px solid #111; border-radius: 3px; cursor: nwse-resize; pointer-events: auto }
    .zone { position: absolute; border: 1px dashed #fff; background: #57c8ff33; outline: 1px dashed #000; pointer-events: none }
    .foot { display: flex; align-items: center; gap: 8px; padding: 8px 12px; border-top: 1px solid var(--line) } .pct { width: 56px; border: 0; background: none; color: inherit; cursor: pointer }
  `,
})
export class Stage {
  protected readonly st = inject(EditorStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly led = LED;
  protected readonly zoom = signal(1);
  /** Displays redondos: a prévia mostra só o que cabe no círculo. */
  protected readonly round = computed(() => ['2.1"', '2.8"'].includes(this.st.model().size));
  protected readonly pct = computed(() => Math.round(this.zoom() * 100));
  protected readonly zone = signal<Box | null>(null);
  private readonly spot = signal<{ x: number; y: number } | null>(null);
  private act: Drag | null = null;
  private auto = true;
  protected readonly frames = computed(() => {
    this.st.drawn();
    const one = this.st.one();
    return this.st.selected().flatMap((e) => { const b = this.st.renderer.boxes.get(e.id); return b ? [{ ...b, id: e.id, size: e === one && this.sizable(e) }] : []; });
  });
  protected readonly coords = computed(() => {
    const z = this.zone(), s = this.spot(), one = this.st.one();
    if (z) return `Área: X ${z.x}, Y ${z.y}, largura ${z.w}, altura ${z.h}`;
    if (one) return `X ${one.props['X'] ?? 0}, Y ${one.props['Y'] ?? 0}${this.sizable(one) ? `, ${one.props['WIDTH'] ?? '-'} × ${one.props['HEIGHT'] ?? '-'}` : ''}`;
    return s ? `Ponto: X ${s.x}, Y ${s.y}` : 'Clique ou desenhe uma área para ver as coordenadas';
  });
  constructor() {
    const o = new ResizeObserver(() => { if (this.auto) this.fit(); });
    o.observe(this.host.nativeElement);
    inject(DestroyRef).onDestroy(() => o.disconnect());
  }
  protected fit(): void {
    const a = this.host.nativeElement.querySelector('.area')!, m = this.st.model();
    const k = Math.min((a.clientWidth - 28 - LED * 2) / m.width, (a.clientHeight - 28 - LED * 2) / m.height);
    this.auto = true;
    this.zoom.set(Math.max(0.1, Math.min(3, Math.floor(k * 100) / 100)));
  }
  protected setZoom(z: number): void { this.auto = false; this.zoom.set(Math.max(0.1, Math.min(5, Math.round(z * 100) / 100))); }
  protected wheel(e: WheelEvent): void { if (e.ctrlKey) { e.preventDefault(); this.setZoom(this.zoom() * (e.deltaY < 0 ? 1.1 : 0.9)); } }
  private sizable(e: ThemeElement): boolean { return e.type !== 'RADIAL' && (Number(e.props['WIDTH']) > 0 || !['TEXT', 'STATIC_TEXT'].includes(e.type)); }
  private point(e: PointerEvent): { x: number; y: number } {
    const r = this.host.nativeElement.querySelector('.screen')!.getBoundingClientRect(), m = this.st.model();
    const lim = (v: number, max: number) => Math.max(0, Math.min(max - 1, Math.floor(v / this.zoom())));
    return { x: lim(e.clientX - r.left, m.width), y: lim(e.clientY - r.top, m.height) };
  }
  private hit(x: number, y: number): ThemeElement | undefined {
    const m = this.st.model(), area = m.width * m.height;
    // O fundo inteiro não atrapalha o clique: ele é escolhido pela lista.
    return [...m.elements].reverse().find((e) => { const b = this.st.renderer.boxes.get(e.id); return b && b.w * b.h < area * 0.9 && x >= b.x - 2 && y >= b.y - 2 && x < b.x + b.w + 2 && y < b.y + b.h + 2; });
  }
  protected down(e: PointerEvent): void {
    if (e.button !== 0) return;
    (document.activeElement as HTMLElement | null)?.blur();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const p = this.point(e), found = this.hit(p.x, p.y), many = e.shiftKey || e.ctrlKey;
    this.zone.set(null);
    this.spot.set(p);
    if (found) {
      if (many) this.st.select([found.id], true);
      else if (!this.st.selection().includes(found.id)) this.st.select([found.id]);
    } else if (!many) this.st.select([]);
    this.act = { kind: found ? 'move' : 'zone', ...p, key: '', w: 0, h: 0, moved: false };
  }
  protected downSize(e: PointerEvent): void {
    const one = this.st.one(), b = one && this.st.renderer.boxes.get(one.id);
    if (!b) return;
    e.stopPropagation();
    (this.host.nativeElement.querySelector('.screen') as HTMLElement).setPointerCapture(e.pointerId);
    this.act = { kind: 'size', ...this.point(e), key: `#size${Date.now()}`, w: b.w, h: b.h, moved: false };
  }
  protected drag(e: PointerEvent): void {
    const a = this.act;
    if (!a) return;
    const p = this.point(e), dx = p.x - a.x, dy = p.y - a.y;
    if (!a.moved && Math.abs(dx) + Math.abs(dy) < 2) return;
    a.moved = true;
    if (a.kind === 'zone') this.zone.set({ x: Math.min(p.x, a.x), y: Math.min(p.y, a.y), w: Math.abs(dx) + 1, h: Math.abs(dy) + 1 });
    else if (a.kind === 'move') { this.st.renderer.shift = { ids: new Set(this.st.selection()), dx, dy }; this.st.renderer.invalidate(); }
    else { const one = this.st.one(); if (one) this.st.props(one, { WIDTH: Math.max(1, a.w + dx), HEIGHT: Math.max(1, a.h + dy) }, a.key); }
  }
  protected up(): void {
    const a = this.act, s = this.st.renderer.shift, z = this.zone();
    this.act = null;
    this.st.renderer.shift = null;
    if (a?.kind === 'move' && a.moved && s) this.st.move(s.dx, s.dy);
    if (a?.kind === 'zone' && a.moved && z) {
      const inside = this.st.model().elements.filter((e) => { const b = this.st.renderer.boxes.get(e.id); return b && b.x >= z.x && b.y >= z.y && b.x + b.w <= z.x + z.w && b.y + b.h <= z.y + z.h; });
      if (inside.length) this.st.select(inside.map((e) => e.id));
    }
  }
}
