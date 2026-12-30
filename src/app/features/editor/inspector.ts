import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { Slider } from 'primeng/slider';
import { Textarea } from 'primeng/textarea';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { sensorDef, SIZES } from '@shared/catalog';
import { hasEffects } from '@shared/effects';
import { backgroundOf, changeSource, moveToGroup, setProp, TYPE_LABEL, type ThemeElement } from '@shared/theme';
import { measureOf, unitOf } from '@shared/units';
import { yamlDelete, yamlSet } from '@shared/yaml-edit';
import { solidBackground } from '../../engine/preview';
import { EditorStore } from './editor-store';
import { ColorField, Dpad, fromHex, StepsField, toHex } from './fields';
import { commonSections, hasBackdrop, type Field } from './schema';

/** Painel da direita: propriedades do item escolhido ou, sem escolha, da tela inteira. */
@Component({
  selector: 'app-inspector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, ColorField, Dpad, FormsModule, InputNumber, InputText, Select, Slider, StepsField, Textarea, ToggleSwitch],
  template: `
    @if (st.selected().length) {
      <div class="head"><h3 class="ellipsis grow" [title]="title()">{{ title() }}</h3>
        <p-button icon="pi pi-clone" [text]="true" size="small" severity="secondary" ariaLabel="Duplicar" title="Duplicar" (onClick)="st.duplicate()" />
        <p-button icon="pi pi-trash" [text]="true" size="small" severity="danger" ariaLabel="Excluir" title="Excluir (Delete)" (onClick)="st.remove()" /></div>
      <p class="muted kind">{{ kind() }}</p>
      @if (held().length) { <p class="lock"><i class="pi pi-lock" aria-hidden="true"></i> <span class="grow">{{ held().length === sel().length ? 'Travado no lugar.' : held().length + ' travados no lugar.' }}</span> <button type="button" class="link" (click)="st.lock(held(), false)">Destravar</button></p> }
      <h4>Posição</h4>
      <div class="pads"><app-dpad [step]="1" [disabled]="stuck()" (moved)="st.move($event.dx, $event.dy)" /><app-dpad [step]="10" [disabled]="stuck()" (moved)="st.move($event.dx, $event.dy)" /></div>
      <p class="muted tip">Também com as setas do teclado; com Shift, de 10 em 10.</p>
      <h4>Ordem</h4>
      <div class="order" role="group" aria-label="Ordem de desenho">
        <p-button icon="pi pi-angle-double-up" severity="secondary" [fluid]="true" ariaLabel="Atrás de tudo" title="Atrás de tudo (primeiro da lista)" (onClick)="st.order(-1, true)" />
        <p-button icon="pi pi-angle-up" severity="secondary" [fluid]="true" ariaLabel="Um passo para trás" title="Um passo para trás (Alt + ↑)" (onClick)="st.order(-1)" />
        <p-button icon="pi pi-angle-down" severity="secondary" [fluid]="true" ariaLabel="Um passo para a frente" title="Um passo para a frente (Alt + ↓)" (onClick)="st.order(1)" />
        <p-button icon="pi pi-angle-double-down" severity="secondary" [fluid]="true" ariaLabel="Na frente de tudo" title="Na frente de tudo (último da lista)" (onClick)="st.order(1, true)" />
      </div>
      <p class="muted tip">Em cima na lista fica atrás; embaixo, na frente. Dá para arrastar na própria lista.</p>
      @if (many()) { <p class="muted tip">Aparece aqui só o que os itens escolhidos têm em comum. O que você mudar vale para todos.</p> }
        <div class="form">
          @for (a of axes; track a.key) {
            <label [for]="'f-' + a.key">{{ a.label }}</label><p-inputnumber [inputId]="'f-' + a.key" [showButtons]="true" [useGrouping]="false" [disabled]="stuck()" [placeholder]="blank" [ngModel]="number(a)" (ngModelChange)="$event !== null && place(a.key, $event)" />
          }
          @if (one(); as e) { <label for="f-name">Nome na lista</label><input pInputText id="f-name" [placeholder]="e.label" [ngModel]="e.props['NAME'] ?? ''" (change)="name(e, $event)" /> }
          <label for="f-group">Grupo</label><p-select inputId="f-group" [options]="groups()" optionLabel="label" optionValue="value" [placeholder]="blank" [ngModel]="same(groupOf)" (ngModelChange)="group($event)" appendTo="body" />
          @if (one(); as e) { @if (e.sensor) {
            <label for="f-src">Origem dos dados</label>
            <p-select inputId="f-src" [options]="sources()" [group]="true" optionLabel="label" optionValue="value" optionGroupChildren="items" optionGroupLabel="label" [filter]="true" filterBy="label" [ngModel]="e.sensor" (ngModelChange)="source(e, $event)" appendTo="body" />
          } }
          @if (timed()) { <label for="f-int">Atualizar a cada</label><p-inputnumber inputId="f-int" suffix=" s" [min]="0" [showButtons]="true" [maxFractionDigits]="1" [placeholder]="blank" [ngModel]="same(intervalOf) ?? null" (ngModelChange)="interval($event ?? 1)" /> }
        </div>
        @if (timed() && same(intervalOf) === 0) { <p class="warn tip">Com 0 segundo, {{ many() ? 'estes itens ficam desligados' : 'este item fica desligado' }}.</p> }
        @if (!effects() && glowing()) { <p class="lock off"><i class="pi pi-eye-slash" aria-hidden="true"></i> <span class="grow">Os efeitos desta tela estão desligados.</span> <button type="button" class="link" (click)="useEffects(true)">Ligar</button></p> }
        @for (s of sections(); track s.title) {
          <h4>{{ s.title }}</h4>
          <div class="form">
            @for (f of s.fields; track f.key) {
              @if (f.kind === 'steps') { <app-steps-field class="wide" [value]="value(f)" [mixed]="mixed(f)" [sensor]="sel()[0].sensor" [unit]="f.unit ?? ''" (changed)="set(f.key, $event)" /> }
              @else { <label [for]="'p-' + f.key">{{ f.label }}</label> }
              @switch (f.kind) {
                @case ('number') { <p-inputnumber [inputId]="'p-' + f.key" [showButtons]="true" [useGrouping]="false" [min]="f.min" [max]="f.max" [maxFractionDigits]="f.decimals" [placeholder]="mixed(f) ? blank : '' + (f.def ?? 'automático')" [ngModel]="number(f)" (ngModelChange)="set(f.key, $event ?? undefined)" /> }
                @case ('slider') { <div class="row"><p-slider class="grow" [ariaLabel]="f.label" [min]="f.min!" [max]="f.max!" [ngModel]="number(f) ?? f.def" (ngModelChange)="set(f.key, $event)" /><span class="amount">{{ mixed(f) ? 'vários' : (number(f) ?? f.def) + f.unit! }}</span></div> }
                @case ('color') { <app-color-field [mixed]="mixed(f)" [value]="value(f) ?? f.def" [label]="f.label" (changed)="set(f.key, $event)" /> }
                @case ('bool') { <div class="row"><p-toggleswitch [inputId]="'p-' + f.key" [ngModel]="!mixed(f) && (value(f) ?? f.def)" (ngModelChange)="set(f.key, $event)" />@if (mixed(f)) { <small class="muted">{{ blank }}</small> }</div> }
                @case ('lines') { <textarea pTextarea rows="2" [id]="'p-' + f.key" [placeholder]="mixed(f) ? blank : ''" [ngModel]="'' + (value(f) ?? '')" (ngModelChange)="set(f.key, $event)"></textarea> }
                @case ('text') { <input pInputText [id]="'p-' + f.key" list="formats" [placeholder]="mixed(f) ? blank : ''" [ngModel]="mixed(f) ? '' : value(f) ?? f.def" (change)="text(f.key, $event)" /> }
                @case ('select') { <p-select [inputId]="'p-' + f.key" [options]="choices(f)" optionLabel="label" optionValue="value" [placeholder]="blank" [ngModel]="picked(f)" (ngModelChange)="choose(f, $event)" appendTo="body" /> }
                @case ('font') {
                  <div class="row"><p-select class="grow" [inputId]="'p-' + f.key" [options]="fonts(f)" [filter]="true" [virtualScroll]="true" [virtualScrollItemSize]="36" [placeholder]="blank" [ngModel]="picked(f)" (ngModelChange)="set(f.key, $event)" appendTo="body" />
                    <p-button icon="pi pi-paperclip" severity="secondary" ariaLabel="Anexar fonte" title="Anexar uma fonte do computador" (onClick)="attachFont(f.key)" /></div>
                }
                @case ('file') {
                  <div class="row"><p-select class="grow" [inputId]="'p-' + f.key" [options]="files(f)" [placeholder]="mixed(f) ? blank : ''" [ngModel]="value(f)" (ngModelChange)="set(f.key, $event)" appendTo="body" />
                    <p-button icon="pi pi-folder-open" severity="secondary" ariaLabel="Escolher arquivo" title="Trazer outro arquivo" (onClick)="attachFile(f)" /></div>
                }
              }
            }
          </div>
        }
        <datalist id="formats"><option value="short"></option><option value="medium"></option><option value="long"></option><option value="full"></option><option value="dd/MM/yyyy"></option><option value="EEE, d MMM"></option><option value="HH:mm"></option><option value="HH:mm:ss"></option></datalist>
        @if (backdrop()) {
          <h4>Fundo do item</h4>
          <div class="form">
            <label for="f-bg">Tipo</label><p-select inputId="f-bg" [options]="backdrops" optionLabel="label" optionValue="value" [placeholder]="blank" [ngModel]="same(backMode)" (ngModelChange)="setBack($event)" appendTo="body" />
            @if (same(backMode) === 'color') { <span>Cor de fundo</span><app-color-field [mixed]="mixed(backColor)" [value]="value(backColor) ?? '0, 0, 0'" (changed)="set('BACKGROUND_COLOR', $event)" /> }
          </div>
        }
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
      <h4>Efeitos</h4>
      <div class="form"><label for="s-fx">Mostrar efeitos</label><p-toggleswitch inputId="s-fx" [ngModel]="effects()" (ngModelChange)="useEffects($event)" /></div>
      <p class="muted tip">Degradê, brilho, sombra e contorno são ajustados em cada item. Aqui você liga ou desliga todos de uma vez, sem perder os ajustes.</p>
      <p class="muted tip">Clique em um item na tela ou na lista para editá-lo.</p>
    }
  `,
  styles: `
    :host { display: block; overflow: auto; padding: 12px 14px 30px } .head { display: flex; align-items: center; gap: 2px } h4 { margin: 18px 0 8px; font-weight: 500; color: var(--accent) } .kind { margin-top: -2px; font-size: 12px } .lock { display: flex; align-items: center; gap: 7px; margin-top: 10px; padding: 7px 10px; border: 1px solid var(--line); border-radius: 6px; font-size: 12px } .lock i { color: var(--accent) }
    .pads { display: flex; justify-content: space-around } .tip { font-size: 12px; margin: 8px 0 } .form { grid-template-columns: 112px minmax(0, 1fr); font-size: 13px } h3 + .form { margin-top: 12px } .order { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px } .order ::ng-deep button { width: 100% } .bgs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin-bottom: 10px }
    .amount { min-width: 46px; text-align: right; font-size: 12px; color: var(--muted) } p-slider { margin: 0 8px } .off { margin-top: 14px } textarea { width: 100%; resize: vertical } .row p-select { min-width: 0 }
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
  protected readonly blank = 'vários valores';
  protected readonly axes: Field[] = [{ key: 'X', label: 'Horizontal (X)', kind: 'number', def: 0 }, { key: 'Y', label: 'Vertical (Y)', kind: 'number', def: 0 }];
  protected readonly backColor: Field = { key: 'BACKGROUND_COLOR', label: 'Cor de fundo', kind: 'color' };
  /** Um ou vários itens passam pelo mesmo caminho: o valor mostrado é o comum a todos, e mudar vale para todos. */
  protected readonly sel = this.st.selected;
  protected readonly many = computed(() => this.sel().length > 1);
  protected readonly held = computed(() => this.sel().filter((e) => e.locked));
  protected readonly stuck = computed(() => this.held().length === this.sel().length);
  protected readonly timed = computed(() => this.sel().every((e) => e.sensor));
  protected readonly backdrop = computed(() => this.sel().every(hasBackdrop));
  protected readonly title = computed(() => this.one()?.label ?? `${this.sel().length} itens`);
  protected readonly kind = computed(() => { const n = new Map<string, number>(); for (const e of this.sel()) n.set(TYPE_LABEL[e.type], (n.get(TYPE_LABEL[e.type]) ?? 0) + 1); return [...n].map(([t, c]) => (this.many() ? `${c} × ${t}` : t)).join(', '); });
  protected readonly sections = computed(() => commonSections(this.sel()));
  protected readonly groupOf = (e: ThemeElement) => e.group;
  protected readonly intervalOf = (e: ThemeElement) => e.interval;
  /** O valor que todos têm igual, ou undefined. */
  protected same<T>(of: (e: ThemeElement) => T): T | undefined { const [a, ...l] = this.sel().map(of); return l.every((v) => String(v) === String(a)) ? a : undefined; }
  protected mixed(f: Field): boolean { const [a, ...l] = this.sel().map((e) => String(this.of(e, f))); return l.some((v) => v !== a); }
  protected value(f: Field): any { return this.mixed(f) ? undefined : this.sel()[0].props[f.key]; }
  /** Uma unidade que não serve para o dado não vale, e por isso também não aparece. */
  private of(e: ThemeElement, f: Field): unknown { return f.key === 'UNIT' ? unitOf(e.sensor, e.props).id : e.props[f.key] ?? f.def; }
  protected readonly groups = computed(() => this.m().groups.map((g) => ({ value: g.id, label: g.name })));
  protected readonly sources = computed(() => {
    const e = this.one(), text = e?.type === 'TEXT', all = this.st.sources();
    const list = text ? all : all.map((g) => ({ ...g, items: g.items.filter((i) => !sensorDef(i.value).textOnly) })).filter((g) => g.items.length);
    return !e || list.some((g) => g.items.some((i) => i.value === e.sensor)) ? list : [{ label: 'Em uso', items: [{ label: sensorDef(e.sensor).label, value: e.sensor }] }, ...list];
  });
  protected readonly effects = computed(() => this.m().data['display']?.['EFFECTS'] !== false);
  protected readonly glowing = computed(() => this.sel().some((e) => hasEffects(e.props)));
  protected useEffects(on: boolean): void { const t = this.st.text(), at = ['display', 'EFFECTS']; this.st.commit(on ? yamlDelete(t, at) : yamlSet(t, at, false)); }
  protected set(key: string, value: unknown): void { this.st.propAll(this.sel(), key, () => value); }
  protected place(key: string, value: number): void { this.st.propAll(this.sel().filter((e) => !e.locked), key, () => value); }
  /** A unidade de sempre não precisa ficar escrita no tema. */
  protected choose(f: Field, v: unknown): void { this.st.propAll(this.sel(), f.key, (e) => (f.key === 'UNIT' && v === measureOf(e.sensor).def ? undefined : v || undefined)); }
  protected number(f: Field): number | null { const v = this.value(f) ?? (f.key === 'X' || f.key === 'Y' ? (this.mixed(f) ? null : 0) : null); return v === null || !Number.isFinite(Number(v)) ? null : Number(v); }
  protected text(key: string, ev: Event): void { this.set(key, (ev.target as HTMLInputElement).value || undefined); }
  protected name(e: ThemeElement, ev: Event): void { this.st.prop(e, 'NAME', (ev.target as HTMLInputElement).value.trim() || undefined); }
  protected author(ev: Event): void { this.st.commit(yamlSet(this.st.text(), ['author'], (ev.target as HTMLInputElement).value)); }
  protected group(id: string): void { const ids = this.sel().filter((e) => e.group !== id).map((e) => e.id); if (ids.length) this.st.commit(moveToGroup(this.st.text(), ids, id)); }
  protected source(e: ThemeElement, id: string): void {
    if (id === e.sensor) return;
    const r = changeSource(this.st.text(), e, id);
    this.st.commit(r.text);
    this.st.selection.set([r.id]);
  }
  protected interval(v: number): void {
    const l = this.sel().filter((e) => e.intervalPath && v !== e.interval);
    this.st.commit(l.reduce((t, e) => yamlSet(t, e.intervalPath!, v), this.st.text()), `${l.map((e) => e.id).join()}:interval`);
  }
  private withCurrent<T>(list: T[], v: unknown, make: (s: string) => T, same: (t: T) => boolean): T[] { return v === undefined || v === null || list.some(same) ? list : [make(String(v)), ...list]; }
  protected picked(f: Field): unknown { return this.mixed(f) ? undefined : this.of(this.sel()[0], f); }
  protected choices(f: Field) { const v = this.picked(f); return this.withCurrent(f.options ?? [], v, (s) => ({ value: s, label: s }), (o) => o.value === v); }
  protected fonts(f: Field) { const v = this.picked(f); return this.withCurrent(this.st.fonts(), v, (s) => s, (o) => o === v); }
  protected files(f: Field) { const v = this.value(f); return this.withCurrent(this.st.files().filter((x) => f.files!.test(x)), v, (s) => s, (o) => o === v); }
  protected async attachFont(key: string): Promise<void> { const f = await this.st.importFonts(); if (f) this.set(key, f); }
  protected async attachFile(f: Field): Promise<void> { const file = await this.st.pick(f.pick!); if (file) this.set(f.key, file); }
  protected readonly backMode = (e: ThemeElement): string => (e.props['TRANSPARENT'] ? 'none' : e.props['BACKGROUND_IMAGE'] ? 'image' : 'color');
  protected setBack(mode: string): void {
    const bg = backgroundOf(this.m());
    if (mode === 'image' && !bg) { this.st.state.notify('Esta tela ainda não tem imagem de fundo', 'warn'); return; }
    let t = this.st.text();
    for (const e of this.sel()) {
      const want: Record<string, unknown> = mode === 'none' ? { TRANSPARENT: true } : mode === 'image' ? { BACKGROUND_IMAGE: bg, BACKGROUND_COLOR: undefined, TRANSPARENT: undefined }
        : { BACKGROUND_COLOR: e.props['BACKGROUND_COLOR'] ?? '0, 0, 0', BACKGROUND_IMAGE: undefined, TRANSPARENT: undefined };
      for (const [k, v] of Object.entries(want)) if (v !== e.props[k]) t = setProp(t, e, k, v);
    }
    this.st.commit(t);
  }
  protected async solidColor(color: string): Promise<void> {
    this.solid = fromHex(toHex(color));
    clearTimeout(this.wait);
    // Espera a pessoa parar de arrastar a cor antes de gravar a imagem do fundo.
    this.wait = setTimeout(async () => this.st.useBackground(await solidBackground(this.m().size, this.m().orientation, `#${toHex(this.solid)}`)), 350);
  }
  private wait: ReturnType<typeof setTimeout> | undefined;
}
