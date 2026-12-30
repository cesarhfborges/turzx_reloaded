import { CdkDrag, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { marketSource } from '@shared/catalog';
import type { MarketAsset, SensorSnapshot } from '@shared/types';
import { AppState } from '../../core/app-state';
import { invoke, listen } from '../../core/desktop';
import { readSensor } from '../../engine/format';

export const sameAsset = (a: MarketAsset, b: MarketAsset) => a.kind === b.kind && a.symbol === b.symbol && a.currency === b.currency;

/** Busca de criptomoeda ou ação. Usada nas configurações e ao criar um item no editor. */
@Component({
  selector: 'app-market-search',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, FormsModule, InputText, Select, SelectButton],
  template: `
    <div class="row">
      <p-selectbutton [options]="kinds" optionLabel="label" optionValue="value" [allowEmpty]="false" [ngModel]="kind()" (ngModelChange)="kind.set($event); found.set([])" ariaLabel="Tipo de ativo" />
      <input pInputText class="grow" [placeholder]="kind() === 'crypto' ? 'Bitcoin, ETH, Solana…' : 'PETR4, Apple, IVVB11, ^BVSP…'" aria-label="Buscar ativo" [ngModel]="query()" (ngModelChange)="query.set($event)" (keydown.enter)="search()" />
      @if (kind() === 'crypto') { <p-select [options]="currencies" [ngModel]="currency()" (ngModelChange)="currency.set($event)" ariaLabel="Moeda" appendTo="body" /> }
      <p-button label="Buscar" icon="pi pi-search" [loading]="busy()" (onClick)="search()" />
    </div>
    @if (found().length) {
      <ul class="scroll">@for (a of found(); track a.symbol) {
        <li><button type="button" (click)="choose(a)"><b>{{ a.ticker }}</b> <span class="ellipsis grow">{{ a.name }}</span> <span class="muted">{{ action() }}</span></button></li>
      }</ul>
    }
  `,
  styles: `
    ul { list-style: none; margin: 8px 0 0; padding: 4px; max-height: 210px; border: 1px solid var(--line); border-radius: 6px }
    li button { width: 100%; display: flex; gap: 10px; padding: 7px 10px; border: 0; border-radius: 4px; background: none; color: inherit; cursor: pointer; text-align: left } li button:hover { background: var(--control) } li b { min-width: 74px }
  `,
})
export class MarketSearch {
  private readonly state = inject(AppState);
  readonly action = input('Adicionar');
  readonly picked = output<MarketAsset>();
  protected readonly kinds = [{ value: 'crypto', label: 'Cripto' }, { value: 'stock', label: 'Ações e índices' }];
  protected readonly currencies = ['BRL', 'USD', 'EUR'];
  protected readonly kind = signal<'crypto' | 'stock'>('crypto');
  protected readonly currency = signal('BRL');
  protected readonly query = signal('');
  protected readonly busy = signal(false);
  protected readonly found = signal<MarketAsset[]>([]);
  protected async search(): Promise<void> {
    if (!this.query().trim()) return;
    this.busy.set(true);
    const r = await this.state.attempt(() => invoke('market:search', this.kind(), this.query()));
    this.busy.set(false);
    this.found.set(r ?? []);
    if (r && !r.length) this.state.notify('Nada encontrado com esse nome', 'warn');
  }
  protected choose(a: MarketAsset): void { this.picked.emit({ ...a, currency: a.kind === 'crypto' ? this.currency().toLowerCase() : '' }); this.found.set([]); this.query.set(''); }
}

@Component({
  selector: 'app-market-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, CdkDrag, CdkDragHandle, CdkDropList, MarketSearch],
  template: `
    <h2>Criptomoedas e ações</h2>
    <p class="muted intro">Escolha o que quer acompanhar. Depois, no editor, cada ativo aparece como origem de dados para texto, barra, medidor ou gráfico.</p>
    <app-market-search (picked)="add($event)" />
    <div class="list" cdkDropList cdkDropListLockAxis="y" (cdkDropListDropped)="order($event.previousIndex, $event.currentIndex)">
      @for (r of rows(); track r.key) {
        <div class="asset" cdkDrag><button type="button" class="grab" cdkDragHandle title="Arraste para ordenar (ou Alt + ↑ ↓)" [attr.aria-label]="'Mudar a posição de ' + r.asset.ticker" (keydown.alt.arrowup)="$event.preventDefault(); order($index, $index - 1)" (keydown.alt.arrowdown)="$event.preventDefault(); order($index, $index + 1)"><i class="pi pi-bars"></i></button><b>{{ r.asset.ticker }}</b><span class="grow ellipsis muted">{{ r.asset.name }}</span><span>{{ r.price ?? 'consultando…' }}</span>
          <span class="chg" [class.up]="r.dir > 0" [class.bad]="r.dir < 0">{{ r.change }}</span>
          <p-button icon="pi pi-trash" severity="secondary" [text]="true" [ariaLabel]="'Remover ' + r.asset.ticker" (onClick)="drop(r.asset)" /></div>
      } @empty { <p class="muted">Nenhum ativo ainda. Busque um acima.</p> }
    </div>
    <p class="muted"><small>Cotações da CoinGecko (cripto) e do Yahoo Finance (ações), atualizadas a cada 10 minutos e possivelmente com atraso. Só o código do ativo é enviado.</small></p>
  `,
  styles: `.intro { margin-bottom: 12px } .list { margin: 16px 0 } .asset { display: flex; align-items: center; gap: 12px; border-bottom: 1px solid var(--line); padding: 3px 0 } .asset b { min-width: 74px } .chg { min-width: 74px; text-align: right } .up { color: var(--good) }`,
})
export class MarketForm {
  private readonly state = inject(AppState);
  private readonly snap = signal<SensorSnapshot>({});
  protected readonly rows = computed(() => this.state.settings().market.map((asset) => {
    const id = (m: string) => marketSource(asset.kind, asset.symbol, asset.currency, m), s = this.snap(), l = this.state.info().locale;
    return { key: id(''), asset, price: readSensor(id('PRICE'), s, {}, l, false).text, change: readSensor(id('CHANGE'), s, {}, l, false).text ?? '', dir: Math.sign(Number(s[id('CHANGE')] ?? 0)) };
  }));
  constructor() {
    effect(() => { const ids = this.state.settings().market.map((a) => marketSource(a.kind, a.symbol, a.currency, 'PRICE')); untracked(() => void invoke('sensors:need', 'market', ids)); });
    const off = listen('sensors:data', (s) => this.snap.set(s));
    inject(DestroyRef).onDestroy(() => { off(); void invoke('sensors:need', 'market', []); });
  }
  protected add(a: MarketAsset): void {
    const list = this.state.settings().market;
    if (!list.some((x) => sameAsset(x, a))) void this.state.saveSettings({ market: [...list, a] });
  }
  protected order(from: number, to: number): void {
    const market = [...this.state.settings().market];
    if (from === to || !market[from] || !market[to]) return;
    moveItemInArray(market, from, to);
    void this.state.saveSettings({ market });
  }
  protected drop(a: MarketAsset): void { void this.state.saveSettings({ market: this.state.settings().market.filter((x) => !sameAsset(x, a)) }); }
}
