import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

/** Linha entre dois painéis, que se arrasta para mudar as larguras. Dois cliques voltam ao tamanho padrão. */
@Component({
  selector: 'app-divider',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'separator', tabindex: '0', 'aria-orientation': 'vertical', title: 'Arraste para mudar a largura. Dois cliques voltam ao padrão.',
    '[attr.aria-label]': 'label()', '[attr.aria-valuenow]': 'value()', '[class.on]': 'from() !== null',
    '(pointerdown)': 'down($event)', '(pointermove)': 'move($event)', '(pointerup)': 'from.set(null)', '(lostpointercapture)': 'from.set(null)',
    '(dblclick)': 'back.emit()', '(keydown)': 'key($event)',
  },
  template: '',
  styles: `
    :host { position: relative; z-index: 3; background: var(--line); cursor: col-resize; touch-action: none; user-select: none; outline: none }
    /* A linha tem 1 ponto; a área que se pega é maior. */
    :host::before { content: ''; position: absolute; inset: 0 -4px }
    :host::after { content: ''; position: absolute; inset: 0 -1px; background: var(--accent); opacity: 0; transition: opacity .12s }
    :host(:hover)::after, :host(.on)::after, :host(:focus-visible)::after { opacity: 1 }
  `,
})
export class Divider {
  readonly label = input.required<string>();
  readonly value = input<number>(0);
  /** Começou a arrastar: hora de guardar as larguras de partida. */
  readonly begin = output<void>();
  /** Pontos andados desde o começo; positivo é para a direita. */
  readonly moved = output<number>();
  readonly back = output<void>();
  protected readonly from = signal<number | null>(null);
  protected down(e: PointerEvent): void {
    if (e.button !== 0) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this.from.set(e.clientX);
    this.begin.emit();
  }
  protected move(e: PointerEvent): void { const x = this.from(); if (x !== null) this.moved.emit(e.clientX - x); }
  protected key(e: KeyboardEvent): void {
    const way = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!way && e.key !== 'Enter') return;
    // No editor, as setas também movem o item selecionado.
    e.preventDefault();
    e.stopPropagation();
    if (!way) { this.back.emit(); return; }
    this.begin.emit();
    this.moved.emit(way * (e.shiftKey ? 50 : 10));
  }
}
