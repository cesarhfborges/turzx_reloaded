import { ChangeDetectionStrategy, Component, computed, effect, inject, Injectable, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Popover } from 'primeng/popover';
import { SelectButton } from 'primeng/selectbutton';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { type GuideLines, rulerTicks } from './guides';

interface Aids { ruler: boolean; step: number; middle: boolean; guides: boolean; lines: GuideLines; color: string; magnet: boolean; /** Alcance do ímã, em pontos da janela. */ reach: number }
const KEY = 'editor:auxilios', DEFAULTS: Aids = { ruler: false, step: 0, middle: true, guides: false, lines: 'all', color: '#ff4fd8', magnet: false, reach: 9 };

/** Régua, linhas guia e ímã: valem para todas as telas e ficam guardadas neste computador. Nunca vão para o tema. */
@Injectable({ providedIn: 'root' })
export class EditorAids {
  readonly now = signal<Aids>(this.read());
  constructor() { effect(() => localStorage.setItem(KEY, JSON.stringify(this.now()))); }
  set(patch: Partial<Aids>): void { this.now.update((a) => ({ ...a, ...patch })); }
  private read(): Aids { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') }; } catch { return DEFAULTS; } }
}

/** Um botão só: régua, linhas guia e ímã se ligam e se ajustam dentro dele. */
@Component({
  selector: 'app-aid-buttons',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, FormsModule, Popover, SelectButton, ToggleSwitch],
  template: `
    <p-button icon="pi pi-sliders-h" size="small" severity="secondary" ariaLabel="Régua, linhas guia e ímã" title="Régua, linhas guia e ímã" (onClick)="menu.toggle($event)" />
    <p-popover #menu appendTo="body" ariaLabel="Opções da régua, das linhas guia e do ímã">
      <div class="options">
        <h3>Régua</h3><p-toggleswitch ariaLabel="Mostrar a régua" [ngModel]="a().ruler" (ngModelChange)="aids.set({ ruler: $event })" />
        <span [class.dim]="!a().ruler">Números a cada</span>
        <p-selectbutton size="small" [disabled]="!a().ruler" [options]="steps" optionLabel="label" optionValue="value" [allowEmpty]="false" ariaLabel="Intervalo dos números da régua" [ngModel]="a().step" (ngModelChange)="aids.set({ step: $event })" />
        <span [class.dim]="!a().ruler">Meio da tela</span>
        <p-selectbutton size="small" [disabled]="!a().ruler" [options]="yesNo" optionLabel="label" optionValue="value" [allowEmpty]="false" ariaLabel="Marcar o meio da tela na régua" [ngModel]="a().middle" (ngModelChange)="aids.set({ middle: $event })" />
        <h3>Linhas guia</h3><p-toggleswitch ariaLabel="Mostrar as linhas guia do item selecionado" [ngModel]="a().guides" (ngModelChange)="aids.set({ guides: $event })" />
        <span [class.dim]="!a().guides">Mostrar</span>
        <p-selectbutton size="small" [disabled]="!a().guides" [options]="lines" optionLabel="label" optionValue="value" [allowEmpty]="false" ariaLabel="Quais linhas guia mostrar" [ngModel]="a().lines" (ngModelChange)="aids.set({ lines: $event })" />
        <span [class.dim]="!a().guides && !a().magnet">Cor</span>
        <div class="row">@for (c of colors; track c.value) { <button type="button" class="color" [disabled]="!a().guides && !a().magnet" [style.background]="c.value" [attr.aria-label]="c.name" [title]="c.name" [attr.aria-pressed]="a().color === c.value" (click)="aids.set({ color: c.value })"></button> }</div>
        <p class="muted">A linha fica cheia quando está alinhada com outro item ou com a tela, e tracejada quando não está. O item alinhado ganha um contorno.</p>
        <h3>Ímã ao arrastar</h3><p-toggleswitch ariaLabel="Ligar o ímã ao arrastar" [ngModel]="a().magnet" (ngModelChange)="aids.set({ magnet: $event })" />
        <span [class.dim]="!a().magnet">Força</span>
        <p-selectbutton size="small" [disabled]="!a().magnet" [options]="reaches" optionLabel="label" optionValue="value" [allowEmpty]="false" ariaLabel="Força do ímã" [ngModel]="a().reach" (ngModelChange)="aids.set({ reach: $event })" />
        <p class="muted">O item gruda ao chegar perto do lado ou do meio de outro item, ou da tela. Segure Ctrl para soltar.</p>
      </div>
    </p-popover>
  `,
  styles: `
    :host { display: flex; align-items: center; gap: 4px; flex: none }
    .dim { opacity: .45 }
    .options { display: grid; grid-template-columns: auto auto; align-items: center; gap: 10px 14px; white-space: nowrap } .options h3 + p-toggleswitch { justify-self: end } .options p { grid-column: 1 / -1 } .options p:not(:last-child) { border-bottom: 1px solid var(--line); padding-bottom: 12px } .options p-selectbutton:has(+ h3) { margin-bottom: 4px } .color:disabled { opacity: .35; cursor: default } .options p { font-size: 12px; white-space: normal; width: 0; min-width: 100% }
    .color { width: 28px; height: 28px; border-radius: 50%; border: 1px solid var(--line); cursor: pointer; padding: 0 } .color[aria-pressed='true'] { outline: 2px solid var(--accent); outline-offset: 2px }
  `,
})
export class AidButtons {
  protected readonly aids = inject(EditorAids);
  protected readonly a = this.aids.now;
  protected readonly steps = [{ value: 0, label: 'Automático' }, ...[10, 20, 50, 100].map((n) => ({ value: n, label: String(n) }))];
  protected readonly reaches = [{ value: 5, label: 'Leve' }, { value: 9, label: 'Média' }, { value: 16, label: 'Forte' }];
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
