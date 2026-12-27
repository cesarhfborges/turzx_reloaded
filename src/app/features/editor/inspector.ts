import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { sensorDef, SIZES } from '@shared/catalog';
import { backgroundOf, changeSource, moveToGroup, TYPE_LABEL, type ThemeElement } from '@shared/theme';
import { unitOf } from '@shared/units';
import { yamlSet } from '@shared/yaml-edit';
import { solidBackground } from '../../engine/preview';
import { EditorStore } from './editor-store';
import { ColorField, Dpad, fromHex, toHex } from './fields';
import { hasBackdrop, sectionsOf, type Field } from './schema';

/** Painel da direita: propriedades do item escolhido ou, sem escolha, da tela inteira. */
@Component({
  selector: 'app-inspector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, ColorField, Dpad, FormsModule, InputNumber, InputText, Select, Textarea, ToggleSwitch],
  template: `
    @if (st.selected().length) {
      <div class="head"><h3 class="ellipsis grow" [title]="title()">{{ title() }}</h3>
        <p-button icon="pi pi-clone" [text]="true" size="small" severity="secondary" ariaLabel="Duplicar" title="Duplicar" (onClick)="st.duplicate()" />
        <p-button icon="pi pi-trash" [text]="true" size="small" severity="danger" ariaLabel="Excluir" title="Excluir (Delete)" (onClick)="st.remove()" /></div>
      @if (one(); as e) { <p class="muted kind">{{ typeLabel(e) }}</p> }
      <h4>Posição</h4>
      <div class="pads"><app-dpad [step]="1" (moved)="st.move($event.dx, $event.dy)" /><app-dpad [step]="10" (moved)="st.move($event.dx, $event.dy)" /></div>
      <p class="muted tip">Também com as setas do teclado; com Shift, de 10 em 10.</p>
      @if (one(); as e) {
        <div class="form">
          <label for="f-x">Horizontal (X)</label><p-inputnumber inputId="f-x" [showButtons]="true" [useGrouping]="false" [ngModel]="+(e.props['X'] ?? 0)" (ngModelChange)="set(e, 'X', $event ?? 0)" />
          <label for="f-y">Vertical (Y)</label><p-inputnumber inputId="f-y" [showButtons]="true" [useGrouping]="false" [ngModel]="+(e.props['Y'] ?? 0)" (ngModelChange)="set(e, 'Y', $event ?? 0)" />
          <label for="f-name">Nome na lista</label><input pInputText id="f-name" [placeholder]="e.label" [ngModel]="e.props['NAME'] ?? ''" (change)="name(e, $event)" />
          <label for="f-group">Grupo</label><p-select inputId="f-group" [options]="groups()" optionLabel="label" optionValue="value" [ngModel]="e.group" (ngModelChange)="group(e, $event)" appendTo="body" />
          @if (e.sensor) {
            <label for="f-src">Origem dos dados</label>
            <p-select inputId="f-src" [options]="sources()" [group]="true" optionLabel="label" optionValue="value" optionGroupChildren="items" optionGroupLabel="label" [filter]="true" filterBy="label" [ngModel]="e.sensor" (ngModelChange)="source(e, $event)" appendTo="body" />
            <label for="f-int">Atualizar a cada</label><p-inputnumber inputId="f-int" suffix=" s" [min]="0" [showButtons]="true" [maxFractionDigits]="1" [ngModel]="e.interval" (ngModelChange)="interval(e, $event ?? 1)" />
          }
        </div>
        @if (e.sensor && e.interval <= 0) { <p class="warn tip">Com 0 segundo, este item fica desligado.</p> }
        @for (s of sections(); track s.title) {
          <h4>{{ s.title }}</h4>
          <div class="form">
            @for (f of s.fields; track f.key) {
              <label [for]="'p-' + f.key">{{ f.label }}</label>
              @switch (f.kind) {
                @case ('number') { <p-inputnumber [inputId]="'p-' + f.key" [showButtons]="true" [useGrouping]="false" [min]="f.min" [max]="f.max" [maxFractionDigits]="f.decimals" [placeholder]="'' + (f.def ?? 'automático')" [ngModel]="number(e, f)" (ngModelChange)="set(e, f.key, $event ?? undefined)" /> }
                @case ('color') { <app-color-field [value]="e.props[f.key] ?? f.def" [label]="f.label" (changed)="set(e, f.key, $event)" /> }
                @case ('bool') { <p-toggleswitch [inputId]="'p-' + f.key" [ngModel]="e.props[f.key] ?? f.def" (ngModelChange)="set(e, f.key, $event)" /> }
                @case ('lines') { <textarea pTextarea rows="2" [id]="'p-' + f.key" [ngModel]="'' + (e.props[f.key] ?? '')" (ngModelChange)="set(e, f.key, $event)"></textarea> }
                @case ('text') { <input pInputText [id]="'p-' + f.key" list="formats" [ngModel]="e.props[f.key] ?? f.def" (change)="text(e, f.key, $event)" /> }
                @case ('select') { <p-select [inputId]="'p-' + f.key" [options]="choices(e, f)" optionLabel="label" optionValue="value" [ngModel]="picked(e, f)" (ngModelChange)="set(e, f.key, f.key === 'UNIT' && $event === f.def ? undefined : $event || undefined)" appendTo="body" /> }
                @case ('font') {
                  <div class="row"><p-select class="grow" [inputId]="'p-' + f.key" [options]="fonts(e, f)" [filter]="true" [virtualScroll]="true" [virtualScrollItemSize]="36" [ngModel]="e.props[f.key] ?? f.def" (ngModelChange)="set(e, f.key, $event)" appendTo="body" />
                    <p-button icon="pi pi-paperclip" severity="secondary" ariaLabel="Anexar fonte" title="Anexar uma fonte do computador" (onClick)="attachFont(e, f.key)" /></div>
                }
                @case ('file') {
                  <div class="row"><p-select class="grow" [inputId]="'p-' + f.key" [options]="files(e, f)" [ngModel]="e.props[f.key]" (ngModelChange)="set(e, f.key, $event)" appendTo="body" />
                    <p-button icon="pi pi-folder-open" severity="secondary" ariaLabel="Escolher arquivo" title="Trazer outro arquivo" (onClick)="attachFile(e, f)" /></div>
                }
              }
            }
          </div>
        }
        <datalist id="formats"><option value="short"></option><option value="medium"></option><option value="long"></option><option value="full"></option><option value="dd/MM/yyyy"></option><option value="EEE, d MMM"></option><option value="HH:mm"></option><option value="HH:mm:ss"></option></datalist>
        @if (backdrop(e)) {
          <h4>Fundo do item</h4>
          <div class="form">
            <label for="f-bg">Tipo</label><p-select inputId="f-bg" [options]="backdrops" optionLabel="label" optionValue="value" [ngModel]="backMode(e)" (ngModelChange)="setBack(e, $event)" appendTo="body" />
            @if (backMode(e) === 'color') { <span>Cor de fundo</span><app-color-field [value]="e.props['BACKGROUND_COLOR'] ?? '0, 0, 0'" (changed)="set(e, 'BACKGROUND_COLOR', $event)" /> }
          </div>
        }
      } @else { <p class="muted">{{ st.selected().length }} itens escolhidos: mova, duplique ou exclua todos juntos.</p> }
    } @else {
      <h3>Propriedades da tela</h3>
      <div class="form">
        <label for="s-author">Autor</label><input pInputText id="s-author" [ngModel]="m().author" (change)="author($event)" />
        <label for="s-size">Tamanho</label><p-select inputId="s-size" [options]="sizes" [ngModel]="m().size" (ngModelChange)="st.resizeScreen($event, m().orientation)" appendTo="body" />
        <label for="s-or">Orientação</label><p-select inputId="s-or" [options]="orients" optionLabel="label" optionValue="value" [ngModel]="m().orientation" (ngModelChange)="st.resizeScreen(m().size, $event)" appendTo="body" />
        <span>Luz traseira (LED)</span><app-color-field [value]="m().led" label="Cor da luz traseira" (changed)="st.display('DISPLAY_RGB_LED', $event)" />
      </div>
      <h4>Fundo</h4>
      <div class="bgs">
        <p-button label="Imagem" icon="pi pi-image" severity="secondary" [fluid]="true" (onClick)="st.backgroundImage()" />
        <p-button label="GIF" icon="pi pi-images" severity="secondary" [fluid]="true" (onClick)="st.backgroundMotion('gif')" />
        <p-button label="Vídeo" icon="pi pi-video" severity="secondary" [fluid]="true" (onClick)="st.backgroundMotion('video')" />
        @if (st.animated()) { <p-button label="Tirar animação" icon="pi pi-times" severity="secondary" [fluid]="true" (onClick)="st.removeMotion()" /> }
      </div>
      <div class="form"><span>Cor lisa</span><app-color-field [value]="solid" label="Cor do fundo" (changed)="solidColor($event)" /></div>
      <p class="muted tip">Clique em um item na tela ou na lista para editá-lo.</p>
    }
  `,
  styles: `
    :host { display: block; overflow: auto; padding: 12px 14px 30px } .head { display: flex; align-items: center; gap: 2px } h4 { margin: 18px 0 8px; font-weight: 500; color: var(--accent) } .kind { margin-top: -2px; font-size: 12px }
    .pads { display: flex; justify-content: space-around } .tip { font-size: 12px; margin: 8px 0 } .form { grid-template-columns: 112px minmax(0, 1fr); font-size: 13px } h3 + .form { margin-top: 12px } .bgs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 10px }
    textarea { width: 100%; resize: vertical } .row p-select { min-width: 0 }
  `,
})
export class Inspector {
  protected readonly st = inject(EditorStore);
  protected readonly m = this.st.model;
  protected readonly one = this.st.one;
  protected readonly sizes = Object.keys(SIZES);
  protected readonly orients = [{ value: 'portrait', label: 'Em pé' }, { value: 'landscape', label: 'Deitada' }];
  protected readonly backdrops = [{ value: 'image', label: 'O fundo da tela' }, { value: 'color', label: 'Cor lisa' }, { value: 'none', label: 'Transparente' }];
  protected solid = '28, 28, 28';
  protected readonly title = computed(() => this.one()?.label ?? `${this.st.selected().length} itens`);
  protected readonly sections = computed(() => { const e = this.one(); return e ? sectionsOf(e) : []; });
  protected readonly groups = computed(() => this.m().groups.map((g) => ({ value: g.id, label: g.name })));
  protected readonly sources = computed(() => {
    const e = this.one(), text = e?.type === 'TEXT', all = this.st.sources();
    const list = text ? all : all.map((g) => ({ ...g, items: g.items.filter((i) => !sensorDef(i.value).textOnly) })).filter((g) => g.items.length);
    return !e || list.some((g) => g.items.some((i) => i.value === e.sensor)) ? list : [{ label: 'Em uso', items: [{ label: sensorDef(e.sensor).label, value: e.sensor }] }, ...list];
  });
  protected typeLabel(e: ThemeElement): string { return TYPE_LABEL[e.type]; }
  protected backdrop(e: ThemeElement): boolean { return hasBackdrop(e); }
  protected set(e: ThemeElement, key: string, value: unknown): void { if (value !== e.props[key]) this.st.prop(e, key, value); }
  protected number(e: ThemeElement, f: Field): number | null { const v = e.props[f.key]; return v === undefined || v === null || !Number.isFinite(Number(v)) ? null : Number(v); }
  protected text(e: ThemeElement, key: string, ev: Event): void { this.set(e, key, (ev.target as HTMLInputElement).value || undefined); }
  protected name(e: ThemeElement, ev: Event): void { this.set(e, 'NAME', (ev.target as HTMLInputElement).value.trim() || undefined); }
  protected author(ev: Event): void { this.st.commit(yamlSet(this.st.text(), ['author'], (ev.target as HTMLInputElement).value)); }
  protected group(e: ThemeElement, id: string): void { if (id !== e.group) this.st.commit(moveToGroup(this.st.text(), [e.id], id)); }
  protected source(e: ThemeElement, id: string): void {
    if (id === e.sensor) return;
    const r = changeSource(this.st.text(), e, id);
    this.st.commit(r.text);
    this.st.selection.set([r.id]);
  }
  protected interval(e: ThemeElement, v: number): void { if (e.intervalPath && v !== e.interval) this.st.commit(yamlSet(this.st.text(), e.intervalPath, v), `${e.id}:interval`); }
  private withCurrent<T>(list: T[], v: unknown, make: (s: string) => T, same: (t: T) => boolean): T[] { return v === undefined || v === null || list.some(same) ? list : [make(String(v)), ...list]; }
  /** Uma unidade que não serve para o dado não vale, e por isso também não aparece. */
  protected picked(e: ThemeElement, f: Field): unknown { return f.key === 'UNIT' ? unitOf(e.sensor, e.props).id : e.props[f.key] ?? f.def; }
  protected choices(e: ThemeElement, f: Field) { const v = this.picked(e, f); return this.withCurrent(f.options ?? [], v, (s) => ({ value: s, label: s }), (o) => o.value === v); }
  protected fonts(e: ThemeElement, f: Field) { const v = e.props[f.key] ?? f.def; return this.withCurrent(this.st.fonts(), v, (s) => s, (o) => o === v); }
  protected files(e: ThemeElement, f: Field) { const v = e.props[f.key]; return this.withCurrent(this.st.files().filter((x) => f.files!.test(x)), v, (s) => s, (o) => o === v); }
  protected async attachFont(e: ThemeElement, key: string): Promise<void> { const f = await this.st.importFonts(); if (f) this.set(e, key, f); }
  protected async attachFile(e: ThemeElement, f: Field): Promise<void> { const file = await this.st.pick(f.pick!); if (file) this.set(e, f.key, file); }
  protected backMode(e: ThemeElement): string { return e.props['TRANSPARENT'] ? 'none' : e.props['BACKGROUND_IMAGE'] ? 'image' : 'color'; }
  protected setBack(e: ThemeElement, mode: string): void {
    const bg = backgroundOf(this.m());
    if (mode === 'image' && !bg) { this.st.state.notify('Esta tela ainda não tem imagem de fundo', 'warn'); return; }
    this.st.props(e, mode === 'none' ? { TRANSPARENT: true } : mode === 'image' ? { BACKGROUND_IMAGE: bg, BACKGROUND_COLOR: undefined, TRANSPARENT: undefined }
      : { BACKGROUND_COLOR: e.props['BACKGROUND_COLOR'] ?? '0, 0, 0', BACKGROUND_IMAGE: undefined, TRANSPARENT: undefined });
  }
  protected async solidColor(color: string): Promise<void> {
    this.solid = fromHex(toHex(color));
    clearTimeout(this.wait);
    // Espera a pessoa parar de arrastar a cor antes de gravar a imagem do fundo.
    this.wait = setTimeout(async () => this.st.useBackground(await solidBackground(this.m().size, this.m().orientation, `#${toHex(this.solid)}`)), 350);
  }
  private wait: ReturnType<typeof setTimeout> | undefined;
}
