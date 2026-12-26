import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ColorPicker } from 'primeng/colorpicker';
import { InputText } from 'primeng/inputtext';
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
    <input pInputText class="grow" [attr.aria-label]="label()" [ngModel]="shown()" (change)="typed($event)" />
  `,
  styles: `:host { display: flex; gap: 8px; align-items: center } input { min-width: 0 }`,
})
export class ColorField {
  readonly value = input<unknown>();
  readonly label = input('Cor');
  readonly changed = output<string>();
  protected readonly hex = computed(() => toHex(this.value()));
  protected readonly shown = computed(() => { const v = this.value(); return Array.isArray(v) ? v.join(', ') : String(v ?? fromHex(this.hex())); });
  protected readonly rgb = fromHex;
  protected typed(e: Event): void {
    const el = e.target as HTMLInputElement, v = el.value.trim(), parts = v.split(',').map((x) => x.trim());
    const ok = parts.length === 3 ? parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) < 256) : CSS.supports('color', v);
    if (ok) this.changed.emit(v.startsWith('#') ? fromHex(toHex(v)) : v); else el.value = this.shown();
  }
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
