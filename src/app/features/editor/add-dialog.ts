import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal, model, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { describeSensor, MARKET_METRICS, marketSource, sensorDef, type ItemType } from '@shared/catalog';
import { addGroup, defaultProps, TYPE_ICON, TYPE_LABEL, type NewElement, type Props } from '@shared/theme';
import type { MarketAsset } from '@shared/types';
import { AppState } from '../../core/app-state';
import { themeUrl } from '../../engine/assets';
import { MarketSearch, sameAsset } from '../settings/market-form';
import { EditorStore } from './editor-store';

type What = 'data' | 'market' | 'STATIC_TEXT' | 'IMAGE' | 'GIF' | 'VIDEO' | 'SHAPE' | 'COVER';
const NEW = '+novo';

/** Adicionar itens: um dado pode entrar de várias formas de uma vez (texto, barra, medidor, gráfico), já em um grupo. */
@Component({
  selector: 'app-add-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Dialog, FormsModule, InputText, MarketSearch, Select],
  template: `
    <p-dialog header="Adicionar à tela" [visible]="open()" (visibleChange)="open.set($event)" [modal]="true" [draggable]="false" [dismissableMask]="true" [style]="{ width: '680px', maxWidth: '96vw' }">
      <div class="tiles" role="radiogroup" aria-label="O que adicionar">
        @for (k of kinds; track k.id) { <button type="button" role="radio" [attr.aria-checked]="what() === k.id" [class.on]="what() === k.id" (click)="what.set(k.id)"><i class="pi" [class]="k.icon"></i>{{ k.label }}</button> }
      </div>
      @if (what() === 'market') {
        @if (asset(); as a) { <p><b>{{ a.ticker }}</b> {{ a.name }} <button type="button" class="link" (click)="asset.set(null)">trocar</button></p> }
        @else {
          <app-market-search action="Escolher" (picked)="asset.set($event)" />
          @if (state.settings().market.length) { <div class="mine"><span class="muted">Meus ativos:</span> @for (a of state.settings().market; track a.symbol + a.currency) { <button type="button" class="chip" (click)="asset.set(a)">{{ a.ticker }}</button> }</div> }
        }
      }
      <div class="form">
        @if (what() === 'data') {
          <label for="a-src">Origem dos dados</label>
          <p-select inputId="a-src" [options]="st.sources()" [group]="true" optionLabel="label" optionValue="value" optionGroupLabel="label" optionGroupChildren="items" [filter]="true" filterBy="label" [ngModel]="source()" (ngModelChange)="source.set($event)" appendTo="body" />
        }
        @if (what() === 'market' && asset()) {
          <label for="a-met">O que mostrar</label><p-select inputId="a-met" [options]="metrics" optionLabel="label" optionValue="id" [ngModel]="metric()" (ngModelChange)="metric.set($event)" appendTo="body" />
        }
        @if (isData()) {
          <span>Como exibir</span>
          <div class="ways">@for (t of ways(); track t) { <button type="button" [attr.aria-pressed]="types().includes(t)" [class.on]="types().includes(t)" (click)="toggle(t)"><i class="pi" [class]="icon[t]"></i>{{ label[t] }}</button> }</div>
          @if (rangeNote()) { <p class="wide muted note">Barra e medidor mostram a posição do preço entre a mínima e a máxima do dia.</p> }
        }
        @if (what() === 'STATIC_TEXT') { <label for="a-txt">Texto</label><input pInputText id="a-txt" [ngModel]="text()" (ngModelChange)="text.set($event)" /> }
        <label for="a-grp">Grupo</label>
        <p-select inputId="a-grp" [options]="groups()" optionLabel="label" optionValue="value" [ngModel]="group()" (ngModelChange)="group.set($event)" appendTo="body" />
        @if (group() === isNew) { <label for="a-new">Nome do grupo</label><input pInputText id="a-new" placeholder="Ex.: Minha GPU" [ngModel]="groupName()" (ngModelChange)="groupName.set($event)" /> }
      </div>
      <ng-template #footer><p-button [label]="isFile() ? 'Escolher arquivo' : 'Adicionar'" [disabled]="!ready()" (onClick)="confirm()" /></ng-template>
    </p-dialog>
  `,
  styles: `
    .tiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 16px } .tiles button { display: flex; flex-direction: column; align-items: center; gap: 7px; padding: 11px 2px; font-size: 12px }
    .tiles button, .ways button, .chip { border: 1px solid var(--line); border-radius: 6px; background: var(--control); color: inherit; cursor: pointer } .tiles button:hover, .ways button:hover, .chip:hover { border-color: var(--accent) } .tiles .on, .ways .on { border-color: var(--accent); background: light-dark(#e3effa, #17394b) }
    .ways { display: flex; flex-wrap: wrap; gap: 6px } .ways button { display: flex; align-items: center; gap: 6px; padding: 7px 10px; font-size: 13px } .form { margin-top: 12px } .mine { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-top: 10px } .chip { padding: 3px 10px } .note { font-size: 12px }
  `,
})
export class AddDialog {
  protected readonly st = inject(EditorStore);
  protected readonly state = inject(AppState);
  readonly open = model(false);
  readonly into = input('');
  protected readonly isNew = NEW;
  protected readonly icon = TYPE_ICON;
  protected readonly label = TYPE_LABEL;
  protected readonly metrics = MARKET_METRICS;
  protected readonly kinds: { id: What; label: string; icon: string }[] = [
    { id: 'data', label: 'Dado ou música', icon: 'pi-microchip' }, { id: 'market', label: 'Cripto / ação', icon: 'pi-bitcoin' }, { id: 'STATIC_TEXT', label: 'Texto fixo', icon: 'pi-align-left' },
    { id: 'IMAGE', label: 'Imagem', icon: 'pi-image' }, { id: 'GIF', label: 'GIF', icon: 'pi-images' }, { id: 'VIDEO', label: 'Vídeo', icon: 'pi-video' }, { id: 'SHAPE', label: 'Forma', icon: 'pi-stop' }, { id: 'COVER', label: 'Capa da música', icon: 'pi-headphones' },
  ];
  protected readonly what = signal<What>('data');
  protected readonly source = signal('CPU.PERCENTAGE');
  protected readonly metric = signal('PRICE');
  protected readonly asset = signal<MarketAsset | null>(null);
  protected readonly text = signal('Texto');
  protected readonly groupName = signal('');
  protected readonly group = linkedSignal(() => (this.open() ? this.into() : ''));
  protected readonly isData = computed(() => this.what() === 'data' || (this.what() === 'market' && !!this.asset()));
  protected readonly isFile = computed(() => ['IMAGE', 'GIF', 'VIDEO'].includes(this.what()));
  protected readonly sensor = computed(() => {
    const a = this.asset();
    return this.what() === 'market' ? (a ? marketSource(a.kind, a.symbol, a.currency, this.metric()) : '') : this.source();
  });
  protected readonly ways = computed<ItemType[]>(() => (this.sensor() && sensorDef(this.sensor()).textOnly ? ['TEXT'] : ['TEXT', 'GRAPH', 'RADIAL', 'LINE_GRAPH']));
  protected readonly types = linkedSignal<ItemType[], ItemType[]>({
    source: this.ways, computation: (w, prev) => { const keep = prev?.value.filter((t) => w.includes(t)) ?? []; return keep.length ? keep : ['TEXT']; },
  });
  protected readonly rangeNote = computed(() => this.what() === 'market' && ['PRICE', 'HIGH', 'LOW'].includes(this.metric()) && this.types().some((t) => t === 'GRAPH' || t === 'RADIAL'));
  protected readonly groups = computed(() => [{ value: '', label: 'Automático (pelo tipo)' }, ...this.st.model().groups.map((g) => ({ value: g.id, label: g.name })), { value: NEW, label: 'Criar um grupo novo…' }]);
  protected readonly ready = computed(() => (this.what() !== 'market' || !!this.asset()) && (!this.isData() || this.types().length > 0) && (this.group() !== NEW || !!this.groupName().trim()));
  protected toggle(t: ItemType): void { this.types.update((l) => (l.includes(t) ? l.filter((x) => x !== t) : [...l, t])); }

  protected async confirm(): Promise<void> {
    const m = this.st.model(), what = this.what();
    let list: NewElement[];
    if (this.isData()) list = await this.dataItems();
    else if (this.isFile()) {
      const type = what as 'IMAGE' | 'GIF' | 'VIDEO', file = await this.st.pick(type === 'IMAGE' ? 'image' : type === 'GIF' ? 'gif' : 'video');
      if (!file) return;
      list = [{ type, name: file.replace(/\.\w+$/, ''), props: { PATH: file, ...(await this.fit(type, file)) } }];
    } else {
      const type = what as 'STATIC_TEXT' | 'SHAPE' | 'COVER', props = defaultProps(type, m);
      if (type === 'STATIC_TEXT') props['TEXT'] = this.text() || 'Texto';
      list = [{ type, name: type === 'SHAPE' ? 'FORMA' : type === 'COVER' ? 'CAPA' : this.text(), props }];
    }
    let start = this.st.text(), group: string | undefined = this.group() || undefined;
    if (group === NEW) { const r = addGroup(start, this.groupName().trim()); start = r.text; group = r.id; }
    this.st.add(list.map((n) => ({ ...n, group })), start);
    this.open.set(false);
    this.groupName.set('');
  }
  private async dataItems(): Promise<NewElement[]> {
    const m = this.st.model(), a = this.what() === 'market' ? this.asset() : null;
    if (a) {
      describeSensor(marketSource(a.kind, a.symbol, a.currency, '').slice(0, -1), { label: a.ticker.toUpperCase() });
      const have = this.state.settings().market;
      if (!have.some((x) => sameAsset(x, a))) await this.state.saveSettings({ market: [...have, a] });
    }
    const of = (metric: string) => marketSource(a!.kind, a!.symbol, a!.currency, metric);
    let y = Math.round(m.height * 0.1);
    return this.ways().filter((t) => this.types().includes(t)).map((type) => {
      let sensor = this.sensor();
      if (a && type === 'LINE_GRAPH') sensor = of('PRICE');
      else if (a && type !== 'TEXT' && ['PRICE', 'HIGH', 'LOW'].includes(this.metric())) sensor = of('RANGE');
      const props = defaultProps(type, m, sensor), round = type === 'RADIAL', r = Number(props['RADIUS'] ?? 0);
      if (a && (type === 'LINE_GRAPH' || this.metric() === 'CHANGE')) Object.assign(props, { UP_COLOR: '80, 250, 123', DOWN_COLOR: '255, 92, 92' });
      const top = round ? y + r : y;
      y += Math.round(round ? 2 * r : Number(props['HEIGHT'] ?? Number(props['FONT_SIZE']) * 1.2)) + 8;
      return { type, sensor, props: { ...props, Y: top } };
    });
  }
  /** Coloca a mídia no centro, no tamanho dela ou no maior que couber. */
  private async fit(type: string, file: string): Promise<Props> {
    const m = this.st.model(), url = themeUrl(this.st.name(), file);
    let w = m.width, h = Math.round((m.width * 9) / 16);
    try {
      if (type === 'VIDEO') {
        const v = document.createElement('video');
        v.preload = 'metadata';
        v.src = url;
        await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = no; });
        [w, h] = [v.videoWidth, v.videoHeight];
      } else { const i = await createImageBitmap(await (await fetch(url)).blob()); [w, h] = [i.width, i.height]; i.close(); }
    } catch { /* fica com o tamanho padrão */ }
    const k = Math.min(1, m.width / w, m.height / h);
    [w, h] = [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
    return { X: Math.round((m.width - w) / 2), Y: Math.round((m.height - h) / 2), WIDTH: w, HEIGHT: h };
  }
}
