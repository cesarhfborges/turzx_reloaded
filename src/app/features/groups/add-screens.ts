import { ChangeDetectionStrategy, Component, computed, effect, inject, input, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { SIZES } from '@shared/catalog';
import { newThemeText } from '@shared/theme';
import type { ScreenGroup } from '@shared/types';
import { AppState } from '../../core/app-state';
import { invoke } from '../../core/desktop';
import { Groups } from '../../core/groups';
import { renderPreview, solidBackground } from '../../engine/preview';
import { Thumb } from '../../shared/thumb';
import { ColorField, toHex } from '../editor/fields';

/** Pôr telas em um grupo de painéis: escolher entre os temas que já existem ou criar uma do zero. */
@Component({
  selector: 'app-add-screens',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, ColorField, Dialog, FormsModule, InputText, Select, SelectButton, Thumb],
  template: `
    <p-dialog [header]="'Adicionar a ' + group().name" [visible]="open()" (visibleChange)="open.set($event)" [modal]="true" [draggable]="false" [dismissableMask]="true"
      [style]="{ width: '940px', maxWidth: '96vw', height: way() === 'ready' ? '84vh' : 'auto' }" [contentStyle]="{ display: 'flex', flexDirection: 'column', gap: '12px', minHeight: '0', flex: '1' }">
      <div class="row">
        <p-selectbutton [options]="ways" optionLabel="label" optionValue="value" [allowEmpty]="false" [ngModel]="way()" (ngModelChange)="way.set($event)" ariaLabel="De onde vem a tela" />
        <span class="grow"></span>
        @if (way() === 'ready') {
          <input pInputText type="search" placeholder="Buscar por nome ou autor" aria-label="Buscar tela" [ngModel]="query()" (ngModelChange)="query.set($event)" />
          <p-select [options]="filters()" optionLabel="label" optionValue="value" ariaLabel="Tamanho" [ngModel]="size()" (ngModelChange)="size.set($event)" appendTo="body" />
        }
      </div>
      @if (way() === 'ready') {
        <div class="grid scroll">
          @for (t of shown(); track t.name) {
            <button type="button" class="card" [class.on]="chosen().includes(t.name)" [disabled]="here().has(t.name)" [attr.aria-pressed]="chosen().includes(t.name)" (click)="toggle(t.name)">
              <app-thumb [theme]="t" /><b class="ellipsis">{{ t.name }}</b><small class="muted ellipsis">{{ here().has(t.name) ? 'Já está no grupo' : t.error ? 'Com erro no código' : t.size + ' · ' + t.author }}</small>
              @if (chosen().includes(t.name)) { <i class="pi pi-check" aria-hidden="true"></i> }
            </button>
          } @empty { <p class="muted">Nenhuma tela com esse filtro.</p> }
        </div>
      } @else {
        <div class="form">
          <label for="n-name">Nome</label><input pInputText id="n-name" autocomplete="off" [ngModel]="name()" (ngModelChange)="name.set($event)" (keydown.enter)="create()" />
          <label for="n-size">Tamanho</label><p-select inputId="n-size" [options]="sizes" [ngModel]="newSize()" (ngModelChange)="newSize.set($event)" appendTo="body" />
          <label for="n-or">Orientação</label><p-select inputId="n-or" [options]="orients" optionLabel="label" optionValue="value" [ngModel]="orient()" (ngModelChange)="orient.set($event)" appendTo="body" />
          <span>Cor do fundo</span><app-color-field [value]="color()" label="Cor do fundo" (changed)="color.set($event)" />
        </div>
      }
      <ng-template #footer>
        @if (way() === 'ready') { <p-button [label]="chosen().length > 1 ? 'Adicionar ' + chosen().length + ' telas' : 'Adicionar tela'" [disabled]="!chosen().length" (onClick)="confirm()" /> }
        @else { <p-button label="Criar e editar" [disabled]="!name().trim()" [loading]="busy()" (onClick)="create()" /> }
      </ng-template>
    </p-dialog>
  `,
  styles: `
    .grid { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 12px; align-content: start; padding: 3px 6px 3px 3px }
    .card { position: relative; min-width: 0; display: flex; flex-direction: column; gap: 4px; padding: 9px; text-align: center; border: 1px solid var(--line); border-radius: 10px; background: var(--control); color: inherit; cursor: pointer } .card:hover:enabled { border-color: var(--accent) } .card.on { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) } .card:disabled { opacity: .45; cursor: default }
    app-thumb { height: 170px } b { font-weight: 500; font-size: 13px } .card i { position: absolute; top: 7px; right: 7px; padding: 5px; border-radius: 50%; background: var(--accent); color: light-dark(#fff, #000); font-size: 12px }
  `,
})
export class AddScreens {
  private readonly state = inject(AppState);
  private readonly groups = inject(Groups);
  private readonly router = inject(Router);
  readonly open = model(false);
  readonly group = input.required<ScreenGroup>();
  protected readonly ways = [{ value: 'ready', label: 'Escolher uma pronta' }, { value: 'new', label: 'Criar do zero' }];
  protected readonly way = signal<'ready' | 'new'>('ready');
  protected readonly query = signal('');
  protected readonly size = signal('fit');
  protected readonly chosen = signal<string[]>([]);
  protected readonly here = computed(() => new Set(this.group().items.map((i) => i.theme)));
  protected readonly filters = computed(() => [
    { value: 'fit', label: `Do meu display (${this.state.displaySizes().join(', ')})` }, { value: '', label: 'Todos os tamanhos' },
    ...[...new Set(this.state.themes().map((t) => t.size))].sort((a, b) => parseFloat(a) - parseFloat(b)).map((v) => ({ value: v, label: v })),
  ]);
  protected readonly shown = computed(() => {
    const q = this.query().trim().toLowerCase(), size = this.size(), fit = this.state.displaySizes();
    return this.state.themes().filter((t) => (!size || (size === 'fit' ? fit.includes(t.size) : t.size === size)) && (!q || `${t.name} ${t.author}`.toLowerCase().includes(q)));
  });
  protected readonly sizes = Object.keys(SIZES);
  protected readonly orients = [{ value: 'portrait', label: 'Em pé' }, { value: 'landscape', label: 'Deitada' }];
  protected readonly name = signal('');
  protected readonly newSize = signal('3.5"');
  protected readonly orient = signal('portrait');
  protected readonly color = signal('28, 28, 28');
  protected readonly busy = signal(false);
  constructor() { effect(() => { if (this.open()) { this.chosen.set([]); this.name.set(''); this.newSize.set(this.state.displaySizes()[0] ?? '3.5"'); } }); }

  protected toggle(t: string): void { this.chosen.update((c) => (c.includes(t) ? c.filter((x) => x !== t) : [...c, t])); }
  protected confirm(): void { void this.groups.addThemes(this.group().id, this.chosen()); this.open.set(false); }
  protected async create(): Promise<void> {
    const name = this.name().trim();
    if (!name || this.busy()) return;
    this.busy.set(true);
    const made = await this.state.attempt(async () => {
      const text = newThemeText({ author: '', size: this.newSize(), orientation: this.orient(), led: '87, 200, 255', background: 'fundo.png' });
      const n = await invoke('themes:create', name, text, [{ name: 'fundo.png', data: await solidBackground(this.newSize(), this.orient(), `#${toHex(this.color())}`) }]);
      await invoke('themes:save', n, text, (await renderPreview(n, text)) ?? undefined);
      return n;
    });
    this.busy.set(false);
    if (!made) return;
    this.open.set(false);
    await this.groups.addThemes(this.group().id, [made]);
    void this.router.navigate(['/grupos', this.group().id, 'tela', made]);
  }
}
