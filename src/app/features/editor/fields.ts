import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ColorPicker } from 'primeng/colorpicker';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { parseSteps, STEP_COLORS, type Step, stepsText, suggestSteps } from '@shared/steps';
import { css } from '../../engine/draw';

const probe = new OffscreenCanvas(1, 1).getContext('2d', { willReadFrequently: true })!;
/** Qualquer cor aceita nas telas ("255, 0, 0", "red", "#f00") em hexadecimal. */
export function toHex(value: unknown): string {
  probe.fillStyle = '#000';
  probe.fillStyle = css(value);
  probe.fillRect(0, 0, 1, 1);
  return [...probe.getImageData(0, 0, 1, 1).data.slice(0, 3)].map((n) => n.toString(16).padStart(2, '0')).join('');
}
export const fromHex = (hex: string): string => { const n = parseInt(hex.replace('#', ''), 16); return `${n >> 16}, ${(n >> 8) & 255}, ${n & 255}`; };

@Component({
  selector: 'app-color-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ColorPicker, FormsModule, InputText],
  template: `
    <p-colorpicker appendTo="body" [ngModel]="hex()" (ngModelChange)="$event && $event !== hex() && changed.emit(rgb($event))" />
    <input pInputText class="grow" [attr.aria-label]="label()" [placeholder]="mixed() ? 'vários' : ''" [ngModel]="shown()" (change)="typed($event)" />
  `,
  styles: `:host { display: flex; gap: 8px; align-items: center } input { min-width: 0 }`,
})
export class ColorField {
  readonly value = input<unknown>();
  readonly label = input('Cor');
  /** Vários itens escolhidos, com cores diferentes. */
  readonly mixed = input(false);
  readonly changed = output<string>();
  protected readonly hex = computed(() => toHex(this.value()));
  protected readonly shown = computed(() => { if (this.mixed()) return ''; const v = this.value(); return Array.isArray(v) ? v.join(', ') : String(v ?? fromHex(this.hex())); });
  protected readonly rgb = fromHex;
  protected typed(e: Event): void {
    const el = e.target as HTMLInputElement, v = el.value.trim(), parts = v.split(',').map((x) => x.trim());
    const ok = parts.length === 3 ? parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) < 256) : CSS.supports('color', v);
    if (ok) this.changed.emit(v.startsWith('#') ? fromHex(toHex(v)) : v); else el.value = this.shown();
  }
}

/** Faixas de cor: cada uma vale do número dela para cima. */
@Component({
  selector: 'app-steps-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ColorField, FormsModule, InputNumber],
  template: `
    @if (mixed()) { <p class="muted">Os itens escolhidos têm faixas diferentes. <button type="button" class="link" (click)="suggest()">Usar as mesmas em todos</button></p> }
    @else {
      @for (s of list(); track $index; let i = $index) {
        <div class="row">
          <span class="muted">A partir de</span>
          <p-inputnumber [ariaLabel]="'Início da faixa ' + (i + 1)" [useGrouping]="false" [maxFractionDigits]="2" [suffix]="unit() ? ' ' + unit() : undefined" [ngModel]="s.from" (onBlur)="settle()" (ngModelChange)="edit(i, { from: $event ?? 0 })" />
          <app-color-field class="grow" [label]="'Cor da faixa ' + (i + 1)" [value]="s.color" (changed)="edit(i, { color: $event })" />
          <button type="button" class="tool" title="Tirar esta faixa" [attr.aria-label]="'Tirar a faixa ' + (i + 1)" (click)="put(list().toSpliced(i, 1))"><i class="pi pi-times"></i></button>
        </div>
      } @empty { <p class="muted">A cor é sempre a mesma. Crie faixas para ela mudar com o valor.</p> }
      <div class="row">
        @if (list().length) { <button type="button" class="link" (click)="more()">Mais uma faixa</button> <button type="button" class="link" (click)="put([])">Tirar todas</button> }
        @else { <button type="button" class="link" (click)="suggest()">Usar verde, amarelo e vermelho</button> }
      </div>
    }
  `,
  styles: `
    :host { display: grid; gap: 6px; font-size: 13px } .row { gap: 6px } .row:last-child { gap: 16px; margin-top: 2px } span { white-space: nowrap; font-size: 12px } p { font-size: 12px } p-inputnumber { width: 74px; flex: none } app-color-field { min-width: 0 }
    :host ::ng-deep p-inputnumber input { width: 100%; padding-inline: 8px } .tool { width: 22px }
  `,
})
export class StepsField {
  readonly value = input<unknown>();
  readonly sensor = input('');
  readonly unit = input('');
  readonly mixed = input(false);
  readonly changed = output<string | undefined>();
  /** Enquanto a pessoa digita, a ordem das linhas não muda; ela se acerta ao sair do campo. */
  protected readonly list = linkedSignal<unknown, Step[]>({ source: this.value, computation: (v, prev) => (prev && stepsText(prev.value) === stepsText(parseSteps(v)) ? prev.value : parseSteps(v)) });
  protected put(l: Step[]): void { this.list.set(l); this.changed.emit(stepsText(l)); }
  protected edit(i: number, p: Partial<Step>): void { this.put(this.list().map((s, k) => (k === i ? { ...s, ...p } : s))); }
  protected settle(): void { this.list.update((l) => [...l].sort((a, b) => a.from - b.from)); }
  protected suggest(): void { this.put(suggestSteps(this.sensor())); }
  protected more(): void { const l = this.list(), last = l[l.length - 1].from; this.put([...l, { from: last + (last > 20 || l.length < 2 ? 10 : 1), color: STEP_COLORS[l.length % 3] }]); }
}

/** Quatro setas que movem um passo fixo. Segurar o botão repete. */
@Component({
  selector: 'app-dpad',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (d of ways; track d.icon) {
      <button type="button" [style.grid-area]="d.area" [disabled]="disabled()" [attr.aria-label]="d.name + ' ' + step()" [title]="d.name + ' ' + step()"
        (pointerdown)="press(d)" (pointerup)="release()" (pointerleave)="release()" (click)="$event.detail === 0 && send(d)"><i class="pi" [class]="d.icon"></i></button>
    }
    <span>{{ step() }}</span>
  `,
  styles: `
    :host { display: grid; grid-template: '. up .' 32px 'left n right' 32px '. down .' 32px / 32px 32px 32px; gap: 3px }
    button { border: 1px solid var(--line); border-radius: 5px; background: var(--control); color: inherit; cursor: pointer; padding: 0 } button:hover:enabled { border-color: var(--accent); color: var(--accent) } button:active:enabled { background: light-dark(#e3effa, #17394b) } button:disabled { opacity: .4 }
    span { grid-area: n; display: grid; place-items: center; font-weight: 600; color: var(--muted) }
  `,
})
export class Dpad {
  readonly step = input(1);
  readonly disabled = input(false);
  readonly moved = output<{ dx: number; dy: number }>();
  protected readonly ways = [
    { area: 'up', icon: 'pi-arrow-up', name: 'Para cima', x: 0, y: -1 }, { area: 'left', icon: 'pi-arrow-left', name: 'Para a esquerda', x: -1, y: 0 },
    { area: 'right', icon: 'pi-arrow-right', name: 'Para a direita', x: 1, y: 0 }, { area: 'down', icon: 'pi-arrow-down', name: 'Para baixo', x: 0, y: 1 },
  ];
  private timer: ReturnType<typeof setTimeout> | undefined;
  constructor() { inject(DestroyRef).onDestroy(() => this.release()); }
  protected send(d: { x: number; y: number }): void { this.moved.emit({ dx: d.x * this.step(), dy: d.y * this.step() }); }
  protected press(d: { x: number; y: number }): void {
    this.release();
    this.send(d);
    const again = () => { this.send(d); this.timer = setTimeout(again, 60); };
    this.timer = setTimeout(again, 380);
  }
  protected release(): void { clearTimeout(this.timer); }
}
