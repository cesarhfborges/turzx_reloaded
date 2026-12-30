import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

/** Linha entre dois painéis, que se arrasta para mudar as larguras (ou, com `flat`, as alturas). Dois cliques voltam ao tamanho padrão. */
@Component({
  selector: 'app-divider',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'separator', tabindex: '0', '[attr.aria-orientation]': "flat() ? 'horizontal' : 'vertical'", '[title]': "'Arraste para mudar a ' + (flat() ? 'altura' : 'largura') + '. Dois cliques voltam ao padrão.'", '[class.flat]': 'flat()',
    '[attr.aria-label]': 'label()', '[attr.aria-valuenow]': 'value()', '[class.on]': 'from() !== null',
    '(pointerdown)': 'down($event)', '(pointermove)': 'move($event)', '(pointerup)': 'from.set(null)', '(lostpointercapture)': 'from.set(null)',
    '(dblclick)': 'back.emit()', '(keydown)': 'key($event)',
  },
  template: '',
  styles: `
    :host { position: relative; z-index: 3; background: var(--line); cursor: col-resize; touch-action: none; user-select: none; outline: none }
    /* A linha tem 1 ponto; a área que se pega é maior. */
    :host::before { content: ''; position: absolute; inset: 0 -4px }
    :host(.flat) { cursor: row-resize } :host(.flat)::before { inset: -4px 0 } :host(.flat)::after { inset: -1px 0 }
    :host::after { content: ''; position: absolute; inset: 0 -1px; background: var(--accent); opacity: 0; transition: opacity .12s }
    :host(:hover)::after, :host(.on)::after, :host(:focus-visible)::after { opacity: 1 }
  `,
})
export class Divider {
  readonly label = input.required<string>();
  readonly value = input<number>(0);
  /** Linha deitada, entre um painel em cima e outro embaixo. */
  readonly flat = input(false);
  /** Começou a arrastar: hora de guardar as larguras de partida. */
  readonly begin = output<void>();
  /** Pontos andados desde o começo; positivo é para a direita ou para baixo. */
  readonly moved = output<number>();
  readonly back = output<void>();
  protected readonly from = signal<number | null>(null);
  protected down(e: PointerEvent): void {
    if (e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this.from.set(this.at(e));
    this.begin.emit();
  }
  protected move(e: PointerEvent): void { const x = this.from(); if (x !== null) this.moved.emit(this.at(e) - x); }
  private at(e: PointerEvent): number { return this.flat() ? e.clientY : e.clientX; }
  protected key(e: KeyboardEvent): void {
    const [less, more] = this.flat() ? ['ArrowUp', 'ArrowDown'] : ['ArrowLeft', 'ArrowRight'];
    const way = e.key === less ? -1 : e.key === more ? 1 : 0;
    if (!way && e.key !== 'Enter') return;
    // No editor, as setas também movem o item selecionado.
    e.preventDefault();
    e.stopPropagation();
    if (!way) { this.back.emit(); return; }
    this.begin.emit();
    this.moved.emit(way * (e.shiftKey ? 50 : 10));
  }
}
