import { afterNextRender, afterRenderEffect, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, signal, untracked } from '@angular/core';
import { Button } from 'primeng/button';
import type { ThemeElement } from '@shared/theme';
import type { Box } from '../../engine/draw';
import { LiveCanvas } from '../../shared/live-canvas';
import { AidButtons, EditorAids, Ruler } from './aids';
import { EditorStore } from './editor-store';
import { around, extent, type Guide, guidesFor, linePlace, onScreen, snapTo } from './guides';

interface Drag { kind: 'move' | 'zone' | 'size'; x: number; y: number; key: string; w: number; h: number; moved: boolean; start?: Box | null }
const LED = 12, SCREEN = '#tela';

/** A tela em edição: clicar escolhe, arrastar move, o canto redimensiona e desenhar no vazio mede uma área. */
@Component({
  selector: 'app-stage',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AidButtons, Button, LiveCanvas, Ruler],
  host: { '(wheel)': 'wheel($event)' },
  template: `
    <div class="view" [class.ruled]="aids().ruler" (pointerdown)="outside($event)">
    @if (aids().ruler) {
      <i class="corner" title="Medidas em pontos da tela">px</i>
      <app-ruler [length]="st.model().width" [zoom]="zoom()" [origin]="origin().x" [step]="aids().step" [middle]="aids().middle" [band]="span()?.x ?? null" [mark]="hover()?.x ?? null" />
      <app-ruler [side]="true" [length]="st.model().height" [zoom]="zoom()" [origin]="origin().y" [step]="aids().step" [middle]="aids().middle" [band]="span()?.y ?? null" [mark]="hover()?.y ?? null" />
    }
    <div class="scroll area" (scroll)="place()">
      <div class="led" [style.background]="'rgb(' + st.model().led + ')'" [style.padding.px]="led">
        <div class="screen" [style.width.px]="st.model().width * zoom()" [style.height.px]="st.model().height * zoom()"
          (pointerdown)="down($event)" (pointermove)="drag($event)" (pointerup)="up()" (pointercancel)="up()" (pointerleave)="hover.set(null)">
          <app-live-canvas [style.clip-path]="round() ? 'circle(50%)' : null" [renderer]="st.renderer" label="Tela em edição" />
          @for (b of frames(); track b.id) {
            <div class="frame" [style.left.px]="b.px.x" [style.top.px]="b.px.y" [style.width.px]="b.px.w" [style.height.px]="b.px.h">
              @if (b.size) { <i class="handle" (pointerdown)="downSize($event)"></i> }
            </div>
          }
          @if (guides(); as g) {
            <div class="guides" [style.--guide]="aids().color">
              @for (b of g.matched; track $index) { <div class="match" [style.left.px]="b.x" [style.top.px]="b.y" [style.width.px]="b.w" [style.height.px]="b.h"></div> }
              <!-- Cada linha são dois pedaços, antes e depois do item: por dentro dele não passa nada. -->
              @for (l of g.vertical; track l.side) {
                <i class="v" [class.hit]="l.hit" [style.left.px]="l.at" [style.top.px]="-12" [style.height.px]="g.box.y + 11"></i>
                <i class="v" [class.hit]="l.hit" [style.left.px]="l.at" [style.top.px]="g.box.y + g.box.h + 1" [style.bottom.px]="-12"></i>
              }
              @for (l of g.horizontal; track l.side) {
                <i class="h" [class.hit]="l.hit" [style.top.px]="l.at" [style.left.px]="-12" [style.width.px]="g.box.x + 11"></i>
                <i class="h" [class.hit]="l.hit" [style.top.px]="l.at" [style.left.px]="g.box.x + g.box.w + 1" [style.right.px]="-12"></i>
              }
            </div>
          }
          @if (zone(); as z) { <div class="zone" [style.left.px]="z.x * zoom()" [style.top.px]="z.y * zoom()" [style.width.px]="z.w * zoom()" [style.height.px]="z.h * zoom()"></div> }
        </div>
      </div>
    </div>
    </div>
    <div class="foot">
      <p-button icon="pi pi-minus" size="small" severity="secondary" ariaLabel="Diminuir zoom" (onClick)="setZoom(zoom() - 0.2)" />
      <button type="button" class="pct" title="Ajustar à janela" (click)="fit()">{{ pct() }}%</button>
      <p-button icon="pi pi-plus" size="small" severity="secondary" ariaLabel="Aumentar zoom" (onClick)="setZoom(zoom() + 0.2)" />
      <span class="muted ellipsis grow" role="status">{{ coords() }}</span>
      <app-aid-buttons />
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-width: 0; min-height: 0 } .area { min-width: 0; min-height: 0; display: flex; padding: 14px }
    .view { flex: 1; min-height: 0; display: grid; grid-template: minmax(0, 1fr) / minmax(0, 1fr) } .view.ruled { grid-template: 22px minmax(0, 1fr) / 22px minmax(0, 1fr) } .corner { display: grid; place-items: center; font: 9px system-ui; color: var(--muted); background: var(--panel) }
    .guides { position: absolute; inset: 0; pointer-events: none } .guides i { position: absolute; filter: drop-shadow(0 0 1px #000) } .guides .v { border-left: 1px dashed var(--guide) } .guides .h { border-top: 1px dashed var(--guide) }
    .guides .v.hit { border-left-style: solid } .guides .h.hit { border-top-style: solid } .match { position: absolute; outline: 1px solid var(--guide); box-shadow: 0 0 0 2px #0006 }
    .led { margin: auto; border-radius: 3px; flex: none }
    .screen { position: relative; cursor: default; touch-action: none; user-select: none } .screen ::ng-deep canvas { width: 100%; height: 100%; max-width: none; max-height: none; image-rendering: auto; pointer-events: none }
    .frame { position: absolute; outline: 1px solid #57c8ff; box-shadow: 0 0 0 2px #0007; pointer-events: none } .handle { position: absolute; right: -6px; bottom: -6px; width: 12px; height: 12px; background: #57c8ff; border: 2px solid #111; border-radius: 3px; cursor: nwse-resize; pointer-events: auto }
    .zone { position: absolute; border: 1px dashed #fff; background: #57c8ff33; outline: 1px dashed #000; pointer-events: none }
    .foot { container: pe / inline-size; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 12px; border-top: 1px solid var(--line) } .pct { width: 56px; border: 0; background: none; color: inherit; cursor: pointer }
  `,
})
export class Stage {
  protected readonly st = inject(EditorStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly aids = inject(EditorAids).now;
  protected readonly led = LED;
  protected readonly hover = signal<{ x: number; y: number } | null>(null);
  /** Onde o ponto 0, 0 da tela aparece dentro da área com rolagem. */
  protected readonly origin = signal({ x: 0, y: 0 }, { equal: (a, b) => a.x === b.x && a.y === b.y });
  protected readonly zoom = signal(1);
  /** Displays redondos: a prévia mostra só o que cabe no círculo. */
  protected readonly round = computed(() => ['2.1"', '2.8"'].includes(this.st.model().size));
  protected readonly pct = computed(() => Math.round(this.zoom() * 100));
  protected readonly zone = signal<Box | null>(null);
  private readonly spot = signal<{ x: number; y: number } | null>(null);
  private act: Drag | null = null;
  private readonly dragging = signal(false);
  private auto = true;
  /** Contorno, réguas, linhas guia e ímã usam a mesma medida: a de um item não muda quando a seleção muda. */
  protected readonly frames = computed(() => {
    this.st.drawn();
    const one = this.st.one();
    return this.st.selected().flatMap((e) => { const full = this.st.renderer.boxes.get(e.id), b = full && extent(full); return b ? [{ ...b, px: onScreen(b, this.zoom()), id: e.id, size: e === one && this.sizable(e) }] : []; });
  });
  private readonly bounds = computed(() => around(this.frames()));
  /** A faixa que a seleção ocupa em cada régua. */
  protected readonly span = computed(() => { const b = this.bounds(); return b && { x: { from: b.x, size: b.w }, y: { from: b.y, size: b.h } }; });
  /** Só existem com a opção ligada e algo selecionado. */
  protected readonly guides = computed(() => {
    const b = this.bounds(), m = this.st.model(), on = this.aids(), mine = new Set(this.st.selection());
    const pulling = this.dragging() && on.magnet;
    if (!b || !(on.guides || pulling)) return null;
    const others = [...this.neighbors(mine), { id: SCREEN, box: { x: 0, y: 0, w: m.width, h: m.height } }];
    const g = guidesFor(b, others, on.guides ? on.lines : 'all'), z = this.zoom(), box = onScreen(b, z);
    const place = (l: Guide, start: number, size: number) => ({ side: l.side, hit: l.matches.length > 0, at: linePlace(l.side, start, size) });
    // Só com o ímã ligado, aparecem apenas as linhas em que o item grudou.
    const shown = (l: Guide) => on.guides || l.matches.length > 0;
    return {
      box, vertical: g.vertical.filter(shown).map((l) => place(l, box.x, box.w)), horizontal: g.horizontal.filter(shown).map((l) => place(l, box.y, box.h)),
      matched: g.matched.filter((x) => x !== others[others.length - 1].box).map((x) => onScreen(x, z)),
    };
  });
  /** O fundo ocupa a tela toda e fica de fora. */
  private neighbors(mine: ReadonlySet<string>): { id: string; box: Box }[] {
    const m = this.st.model();
    return [...this.st.renderer.boxes].filter(([id, o]) => !mine.has(id) && o.w * o.h < m.width * m.height * 0.9).map(([id, box]) => ({ id, box: extent(box) }));
  }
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
    // Ligar a régua muda o espaço livre.
    afterRenderEffect(() => { this.aids().ruler; this.size(); untracked(() => { if (this.auto) this.fit(); }); });
    // Medir pelo tamanho já aplicado: no meio de um ajuste de zoom, a tela ainda está no lugar antigo.
    const lay = new ResizeObserver(() => this.place());
    afterNextRender(() => { for (const c of ['.area', '.screen']) lay.observe(this.host.nativeElement.querySelector(c)!); });
    inject(DestroyRef).onDestroy(() => lay.disconnect());
  }
  private readonly size = computed(() => { const m = this.st.model(); return `${m.width}x${m.height}`; });
  protected place(): void {
    const el = this.host.nativeElement, a = el.querySelector('.area')!.getBoundingClientRect(), s = el.querySelector('.screen')!.getBoundingClientRect();
    this.origin.set({ x: s.left - a.left, y: s.top - a.top });
  }
  protected fit(): void {
    const a = this.host.nativeElement.querySelector('.area')!, m = this.st.model();
    const k = Math.min((a.clientWidth - 28 - LED * 2) / m.width, (a.clientHeight - 28 - LED * 2) / m.height);
    this.auto = true;
    this.zoom.set(Math.max(0.1, Math.min(3, Math.floor(k * 100) / 100)));
  }
  protected setZoom(z: number): void { this.auto = false; this.zoom.set(Math.max(0.1, Math.min(5, Math.round(z * 100) / 100))); }
  protected wheel(e: WheelEvent): void { if (e.ctrlKey) { e.preventDefault(); this.setZoom(this.zoom() * (e.deltaY < 0 ? 1.1 : 0.9)); } }
  private sizable(e: ThemeElement): boolean { return !e.locked && e.type !== 'RADIAL' && (Number(e.props['WIDTH']) > 0 || !['TEXT', 'STATIC_TEXT'].includes(e.type)); }
  private point(e: PointerEvent): { x: number; y: number } {
    const r = this.host.nativeElement.querySelector('.screen')!.getBoundingClientRect(), m = this.st.model();
    const lim = (v: number, max: number) => Math.max(0, Math.min(max - 1, Math.floor(v / this.zoom())));
    return { x: lim(e.clientX - r.left, m.width), y: lim(e.clientY - r.top, m.height) };
  }
  private hit(x: number, y: number): ThemeElement | undefined {
    const m = this.st.model(), area = m.width * m.height;
    // O fundo inteiro não atrapalha o clique: ele é escolhido pela lista.
    return [...m.elements].reverse().find((e) => { const b = this.st.renderer.boxes.get(e.id); return b && !e.locked && b.w * b.h < area * 0.9 && x >= b.x - 2 && y >= b.y - 2 && x < b.x + b.w + 2 && y < b.y + b.h + 2; });
  }
  /** Clicar fora da tela tira a seleção. Barra de rolagem não conta, e com Shift ou Ctrl a pessoa está juntando itens. */
  protected outside(e: PointerEvent): void {
    const t = e.target as HTMLElement;
    if (e.button !== 0 || e.shiftKey || e.ctrlKey || t.closest('.screen')) return;
    if (t.matches('.area') && (e.offsetX >= t.clientWidth || e.offsetY >= t.clientHeight)) return;
    (document.activeElement as HTMLElement | null)?.blur();
    this.zone.set(null);
    this.spot.set(null);
    this.st.select([]);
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
    const a = this.act, p = this.point(e);
    this.hover.set(p);
    if (!a) return;
    const dx = p.x - a.x, dy = p.y - a.y;
    if (!a.moved && Math.abs(dx) + Math.abs(dy) < 2) return;
    if (!a.moved) { a.moved = true; a.start = a.kind === 'move' ? around(this.st.selected().filter((x) => !x.locked).flatMap((x) => this.frames().filter((f) => f.id === x.id))) : null; this.dragging.set(a.kind === 'move'); }
    if (a.kind === 'zone') this.zone.set({ x: Math.min(p.x, a.x), y: Math.min(p.y, a.y), w: Math.abs(dx) + 1, h: Math.abs(dy) + 1 });
    else if (a.kind === 'move') {
      const on = this.aids(), m = this.st.model(), pull = { dx: 0, dy: 0 };
      // Ctrl solta o ímã enquanto estiver apertado.
      if (on.magnet && a.start && !e.ctrlKey) Object.assign(pull, snapTo({ ...a.start, x: a.start.x + dx, y: a.start.y + dy }, [...this.neighbors(new Set(this.st.selection())).map((o) => o.box), { x: 0, y: 0, w: m.width, h: m.height }], on.reach / this.zoom()));
      this.st.renderer.shift = { ids: new Set(this.st.selected().filter((x) => !x.locked).map((x) => x.id)), dx: dx + pull.dx, dy: dy + pull.dy };
      this.st.renderer.invalidate();
    }
    else { const one = this.st.one(); if (one) this.st.props(one, { WIDTH: Math.max(1, a.w + dx), HEIGHT: Math.max(1, a.h + dy) }, a.key); }
  }
  protected up(): void {
    const a = this.act, s = this.st.renderer.shift, z = this.zone();
    this.act = null;
    this.dragging.set(false);
    this.st.renderer.shift = null;
    if (a?.kind === 'move' && a.moved && s) this.st.move(s.dx, s.dy);
    if (a?.kind === 'zone' && a.moved && z) {
      const inside = this.st.model().elements.filter((e) => { const b = this.st.renderer.boxes.get(e.id); return b && !e.locked && b.x >= z.x && b.y >= z.y && b.x + b.w <= z.x + z.w && b.y + b.h <= z.y + z.h; });
      if (inside.length) this.st.select(inside.map((e) => e.id));
    }
  }
}
