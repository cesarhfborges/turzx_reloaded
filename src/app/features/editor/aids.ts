import { ChangeDetectionStrategy, Component, computed, effect, inject, Injectable, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Popover } from 'primeng/popover';
import { SelectButton } from 'primeng/selectbutton';
import { type GuideLines, rulerTicks } from './guides';

interface Aids { ruler: boolean; step: number; middle: boolean; guides: boolean; lines: GuideLines; color: string }
const KEY = 'editor:auxilios', DEFAULTS: Aids = { ruler: false, step: 0, middle: true, guides: false, lines: 'all', color: '#ff4fd8' };

/** Régua e linhas guia: valem para todas as telas e ficam guardadas neste computador. Nunca vão para o tema. */
@Injectable({ providedIn: 'root' })
export class EditorAids {
  readonly now = signal<Aids>(this.read());
  constructor() { effect(() => localStorage.setItem(KEY, JSON.stringify(this.now()))); }
  set(patch: Partial<Aids>): void { this.now.update((a) => ({ ...a, ...patch })); }
  private read(): Aids { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return DEFAULTS; } }
}

/** Botões para ligar a régua e as linhas guia, e as opções das duas. */
@Component({
  selector: 'app-aid-buttons',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, FormsModule, Popover, SelectButton],
  template: `
    <button type="button" class="on-off" [attr.aria-pressed]="a().ruler" title="Mostrar ou esconder a régua" (click)="aids.set({ ruler: !a().ruler })">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 5h14v6H1zM4 5v3M7 5v2M10 5v3M13 5v2" /></svg><span>Régua</span></button>
    <button type="button" class="on-off" [attr.aria-pressed]="a().guides" title="Mostrar as linhas de alinhamento do item selecionado" (click)="aids.set({ guides: !a().guides })">
      <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M5 1v14M1 11h14" stroke-dasharray="2 1.4" /><path d="M5 4h8v7H5z" /></svg><span>Linhas guia</span></button>
    <p-button icon="pi pi-sliders-h" size="small" [text]="true" severity="secondary" ariaLabel="Opções da régua e das linhas guia" title="Opções da régua e das linhas guia" (onClick)="menu.toggle($event)" />
    <p-popover #menu appendTo="body" ariaLabel="Opções da régua e das linhas guia">
      <div class="options">
        <h3>Régua</h3>
        <span>Números a cada</span>
        <p-selectbutton size="small" [options]="steps" optionLabel="label" optionValue="value" [allowEmpty]="false" ariaLabel="Intervalo dos números da régua" [ngModel]="a().step" (ngModelChange)="aids.set({ step: $event, ruler: true })" />
        <span>Meio da tela</span>
        <p-selectbutton size="small" [options]="yesNo" optionLabel="label" optionValue="value" [allowEmpty]="false" ariaLabel="Marcar o meio da tela na régua" [ngModel]="a().middle" (ngModelChange)="aids.set({ middle: $event, ruler: true })" />
        <h3>Linhas guia</h3>
        <span>Mostrar</span>
        <p-selectbutton size="small" [options]="lines" optionLabel="label" optionValue="value" [allowEmpty]="false" ariaLabel="Quais linhas guia mostrar" [ngModel]="a().lines" (ngModelChange)="aids.set({ lines: $event, guides: true })" />
        <span>Cor</span>
        <div class="row">@for (c of colors; track c.value) { <button type="button" class="color" [style.background]="c.value" [attr.aria-label]="c.name" [title]="c.name" [attr.aria-pressed]="a().color === c.value" (click)="aids.set({ color: c.value, guides: true })"></button> }</div>
        <p class="muted">A linha fica cheia quando está alinhada com outro item, e tracejada quando não está. O item alinhado ganha um contorno.</p>
      </div>
    </p-popover>
  `,
  styles: `
    :host { display: flex; align-items: center; gap: 4px; flex: none }
    .on-off { display: inline-flex; align-items: center; gap: 6px; height: 32px; padding: 0 10px; border: 1px solid transparent; border-radius: 6px; background: none; color: var(--muted); cursor: pointer; white-space: nowrap } .on-off:hover { background: light-dark(#eee, #333) }
    .on-off[aria-pressed='true'] { background: light-dark(#e3effa, #17394b); border-color: var(--accent); color: var(--accent) } svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.2 }
    .options { display: grid; grid-template-columns: auto auto; align-items: center; gap: 10px 14px; white-space: nowrap } .options h3, .options p { grid-column: 1 / -1 } .options h3:not(:first-child) { border-top: 1px solid var(--line); padding-top: 12px } .options p { font-size: 12px; white-space: normal; width: 0; min-width: 100% }
    .color { width: 28px; height: 28px; border-radius: 50%; border: 1px solid var(--line); cursor: pointer; padding: 0 } .color[aria-pressed='true'] { outline: 2px solid var(--accent); outline-offset: 2px }
    @container pe (max-width: 520px) { .on-off span { display: none } }
  `,
})
export class AidButtons {
  protected readonly aids = inject(EditorAids);
  protected readonly a = this.aids.now;
  protected readonly steps = [{ value: 0, label: 'Automático' }, ...[10, 20, 50, 100].map((n) => ({ value: n, label: String(n) }))];
  protected readonly yesNo = [{ value: true, label: 'Marcar' }, { value: false, label: 'Não marcar' }];
  protected readonly lines = [{ value: 'all', label: 'Bordas e centro' }, { value: 'edges', label: 'Só bordas' }, { value: 'center', label: 'Só centro' }];
  protected readonly colors = [{ value: '#ff4fd8', name: 'Rosa' }, { value: '#ff9d2e', name: 'Laranja' }, { value: '#ffe14d', name: 'Amarela' }, { value: '#4dff88', name: 'Verde' }, { value: '#ffffff', name: 'Branca' }];
}

/** Uma das duas réguas. Os números são os mesmos de X e Y dos campos. */
@Component({
  selector: 'app-ruler',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <svg width="100%" height="100%"><g [attr.transform]="shift()">
      @if (band(); as b) { <rect class="band" [attr.x]="b.from * zoom()" y="0" [attr.width]="b.size * zoom()" height="22" /> }
      @for (t of ticks(); track t.at) {
        <line [attr.x1]="t.at * zoom()" [attr.x2]="t.at * zoom()" [attr.y1]="t.size === 'big' ? 11 : t.size === 'mid' ? 15 : 18" y2="22" />
        @if (t.label) { <text [attr.x]="t.at * zoom() * (side() ? -1 : 1) + (side() ? -3 : 3)" y="9" [attr.text-anchor]="side() ? 'end' : 'start'" [attr.transform]="side() ? 'scale(-1 1)' : null">{{ t.label }}</text> }
      }
      @if (middle()) { <path class="middle" [attr.d]="'M' + (length() / 2) * zoom() + ' 22l-4 -7h8z'" /> }
      @if (mark() !== null) { <line class="mark" [attr.x1]="mark()! * zoom()" [attr.x2]="mark()! * zoom()" y1="0" y2="22" /> }
    </g></svg>
  `,
  styles: `
    :host { display: block; overflow: hidden; background: var(--panel); color: var(--muted) } svg { display: block } line { stroke: currentColor; stroke-width: 1; opacity: .7; shape-rendering: crispEdges } text { font-size: 9px; fill: currentColor }
    .band { fill: var(--accent); opacity: .28 } .middle { fill: var(--accent) } .mark { stroke: var(--accent); opacity: 1 }
  `,
})
export class Ruler {
  readonly length = input.required<number>();
  readonly zoom = input.required<number>();
  /** Onde o zero da tela está dentro da régua, em pontos da janela. */
  readonly origin = input.required<number>();
  readonly step = input(0);
  readonly middle = input(false);
  readonly side = input(false);
  readonly band = input<{ from: number; size: number } | null>(null);
  readonly mark = input<number | null>(null);
  protected readonly ticks = computed(() => rulerTicks(this.length(), this.zoom(), this.step()));
  /** A lateral é a mesma régua, deitada: a troca dos eixos põe o comprimento na vertical. */
  protected readonly shift = computed(() => (this.side() ? `matrix(0 1 1 0 0 ${this.origin()})` : `translate(${this.origin()} 0)`));
}
