import { afterNextRender, afterRenderEffect, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputNumber } from 'primeng/inputnumber';
import { Select } from 'primeng/select';
import { Slider } from 'primeng/slider';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { type Balloon, type Kind, KINDS, type Layout, LAYOUTS, layoutOf, layoutSet, MULTIMEDIA, type Place, type Setting, type Skin, SKINS } from '@shared/multimedia';
import { AppState } from '../../core/app-state';
import { Balloons, example } from '../../core/balloons';
import { invoke } from '../../core/desktop';
import { MultimediaState } from '../../core/multimedia';
import { Player } from '../../core/player';
import { fontFamily } from '../../engine/assets';
import { drawBalloon } from '../../engine/balloon';
import { css } from '../../engine/draw';
import { ColorField } from '../editor/fields';
import { LayoutTile } from './layout-tile';

/** Layout, lugar, tamanho e cores de cada tipo de notificação, com a prévia por cima da tela que está no ar. */
@Component({
  selector: 'app-balloon-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, ColorField, FormsModule, InputNumber, LayoutTile, Select, Slider, ToggleSwitch],
  template: `
    <div class="row head"><h2 class="grow">Notificações no display</h2>
      <p-button size="small" severity="secondary" icon="pi pi-forward" label="Testar todas" title="Mostra um aviso, uma música e o volume, um depois do outro" (onClick)="test(all)" /></div>
    <div class="kinds" role="tablist" aria-label="Tipo de notificação">
      @for (k of kinds; track k.id) {
        <button type="button" role="tab" [attr.aria-selected]="kind() === k.id" (click)="kind.set(k.id)"><i class="pi" [class]="k.icon" aria-hidden="true"></i><span>{{ k.name }}</span>@if (!list()[k.id].on) { <small>desligado</small> }</button>
      }
    </div>
    <div class="cols" role="tabpanel">
      <div>
        @if (missing()) { <p class="row lock"><i class="pi pi-lock" aria-hidden="true"></i><span class="grow">{{ about().missing }}</span><button type="button" class="link" (click)="state.openSettings('multimidia')">Configurar</button></p> }
        <div class="form">
          <span>{{ about().when }}</span><p-toggleswitch [ariaLabel]="about().when" [ngModel]="b().on" (ngModelChange)="set({ on: $event })" />
        </div>
        <h3>Layout</h3>
        <div class="tiles" role="radiogroup" aria-label="Layout">
          @for (l of layouts(); track kind() + l.id) {
            <button type="button" role="radio" [attr.aria-checked]="layout().id === l.id" (click)="choose(l)"><app-layout-tile [layout]="l" [balloon]="b()" [popup]="sample()" [cover]="cover()" /><span>{{ l.name }}</span></button>
          }
        </div>
        <h3>Tema de cores</h3>
        <div class="skins" role="radiogroup" aria-label="Tema de cores">
          @for (s of skins; track s.id) {
            <button type="button" role="radio" [attr.aria-checked]="wears(s)" (click)="dress(s)"><i [style.background]="css(s.background)"><b [style.background]="css(s.accent)"></b><b [style.background]="css(s.color)"></b></i>{{ s.name }}</button>
          }
        </div>
        <button type="button" class="link same" (click)="spread()">Usar estas cores e esta fonte nos três tipos</button>

        <div class="form more">
          <h3 class="wide">Tempo e lugar</h3>
          <label for="b-sec">Tempo na tela</label><p-inputnumber inputId="b-sec" [showButtons]="true" [min]="1" [max]="60" suffix=" s" [ngModel]="b().seconds" (ngModelChange)="num('seconds', $event)" />
          @if (uses('place')) {
            <span id="b-place">Onde aparece</span>
            <div class="grid" role="radiogroup" aria-labelledby="b-place">
              @for (p of places; track p.id) { <button type="button" role="radio" [attr.aria-checked]="b().place === p.id" [title]="p.name" [attr.aria-label]="p.name" (click)="set({ place: p.id })"></button> }
            </div>
          }
          @if (uses('margin')) { <label for="b-margin">Distância da borda</label><p-inputnumber inputId="b-margin" [showButtons]="true" [min]="0" [max]="400" suffix=" px" [ngModel]="b().margin" (ngModelChange)="num('margin', $event)" /> }
          @if (uses('width')) { <span>{{ kind() === 'volume' && ['ring', 'mac'].includes(layout().id) ? 'Tamanho' : 'Largura' }}</span><div class="row"><p-slider class="grow" ariaLabel="Largura" [min]="10" [max]="100" [ngModel]="b().width" (ngModelChange)="set({ width: $event })" /><span class="pct">{{ b().width }}%</span></div> }
          @if (uses('radius')) { <label for="b-radius">Cantos arredondados</label><p-inputnumber inputId="b-radius" [showButtons]="true" [min]="0" [max]="100" suffix=" px" [ngModel]="b().radius" (ngModelChange)="num('radius', $event)" /> }

          @if (uses('font')) { <h3 class="wide">Texto</h3>
            <label for="b-font">Fonte</label><p-select inputId="b-font" [options]="fonts()" [filter]="true" [virtualScroll]="true" [virtualScrollItemSize]="36" [ngModel]="b().font" (ngModelChange)="set({ font: $event })" appendTo="body" /> }
          @if (uses('titleSize')) { <label for="b-title">{{ kind() === 'volume' ? 'Tamanho do número' : 'Tamanho do título' }}</label><p-inputnumber inputId="b-title" [showButtons]="true" [min]="8" [max]="300" suffix=" px" [ngModel]="b().titleSize" (ngModelChange)="num('titleSize', $event)" /> }
          @if (uses('textSize')) { <label for="b-text">Tamanho do texto</label><p-inputnumber inputId="b-text" [showButtons]="true" [min]="8" [max]="100" suffix=" px" [ngModel]="b().textSize" (ngModelChange)="num('textSize', $event)" /> }
          @if (uses('showBody')) { <span>{{ kind() === 'music' ? 'Mostrar o artista' : 'Mostrar o texto do aviso' }}</span><p-toggleswitch [ariaLabel]="kind() === 'music' ? 'Mostrar o artista' : 'Mostrar o texto do aviso'" [ngModel]="b().showBody" (ngModelChange)="set({ showBody: $event })" /> }
          @if (uses('lines')) { <label for="b-lines">Máximo de linhas</label><p-inputnumber inputId="b-lines" [showButtons]="true" [disabled]="!b().showBody" [min]="1" [max]="10" [ngModel]="b().lines" (ngModelChange)="num('lines', $event)" /> }
          @if (uses('showApp')) { <span>{{ kind() === 'music' ? 'Mostrar "Tocando agora"' : 'Mostrar o nome do programa' }}</span><p-toggleswitch [ariaLabel]="kind() === 'music' ? 'Mostrar Tocando agora' : 'Mostrar o nome do programa'" [ngModel]="b().showApp" (ngModelChange)="set({ showApp: $event })" /> }

          <h3 class="wide">Cores próprias</h3>
          <span>{{ layout().id === 'text' ? 'Contorno' : 'Fundo' }}</span><app-color-field label="Cor do fundo" [value]="b().background" (changed)="set({ background: $event })" />
          <span>Texto</span><app-color-field label="Cor do texto" [value]="b().color" (changed)="set({ color: $event })" />
          <span>Destaque</span><app-color-field label="Cor de destaque" [value]="b().accent" (changed)="set({ accent: $event })" />
          @if (uses('opacity')) { <span>Opacidade do fundo</span><div class="row"><p-slider class="grow" ariaLabel="Opacidade do fundo" [min]="0" [max]="100" [ngModel]="b().opacity" (ngModelChange)="set({ opacity: $event })" /><span class="pct">{{ b().opacity }}%</span></div> }

          @if (kind() === 'notice' && media.config().ignore.length) {
            <h3 class="wide">Programas que não aparecem</h3>
            <div class="wide row chips">@for (a of media.config().ignore; track a) { <button type="button" [title]="'Voltar a mostrar avisos de ' + a" (click)="media.ignore(a, false)">{{ a }} <i class="pi pi-times" aria-hidden="true"></i></button> }</div>
          }
        </div>
        <button type="button" class="link same" (click)="reset()">Voltar este tipo ao padrão</button>
      </div>
      <div class="preview"><canvas #c role="img" [attr.aria-label]="'Prévia por cima da tela no ar: ' + about().name + ', layout ' + layout().name"></canvas>
        <p-button size="small" icon="pi pi-play" [label]="about().test" (onClick)="test([kind()])" />
        @if (kind() === 'volume') { <div class="row try"><span class="muted">Prévia em</span><p-slider class="grow" ariaLabel="Volume da prévia" [min]="0" [max]="100" [ngModel]="level()" (ngModelChange)="level.set($event)" /><span class="pct">{{ level() }}%</span></div>
          <button type="button" class="link" [attr.aria-pressed]="mute()" (click)="mute.set(!mute())">{{ mute() ? 'Ver com som' : 'Ver no mudo' }}</button> }
        @if (off()) { <small class="muted">O display está desligado: o teste aparece na prévia do Painel.</small> }
      </div>
    </div>
  `,
  styles: `
    :host { display: block; container: balao / inline-size } .head { margin-bottom: 12px } h2 { margin: 0 } h3 { margin: 20px 0 8px; font-size: 14px; font-weight: 600 } .form h3 { margin: 16px 0 2px }
    .kinds { display: flex; gap: 4px; border-bottom: 1px solid var(--line); margin-bottom: 16px } .kinds button { display: flex; align-items: center; gap: 8px; padding: 9px 14px; border: 0; border-bottom: 2px solid transparent; margin-bottom: -1px; background: none; color: var(--muted); cursor: pointer } .kinds button:hover { color: var(--text) } .kinds [aria-selected='true'] { color: var(--accent); border-color: var(--accent) } .kinds small { font-size: 11px; color: var(--muted) }
    .cols { display: grid; grid-template-columns: minmax(300px, 1fr) minmax(150px, 240px); gap: 24px; align-items: start } .pct { width: 42px; text-align: right; color: var(--muted) } .form > .row { height: 34px }
    .form { grid-template-columns: minmax(130px, 190px) minmax(0, 1fr); gap: 8px 14px } .same { margin-top: 12px; font-size: 13px } .lock { margin-bottom: 14px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 8px; font-size: 13px } .lock i { color: var(--warn) }
    .tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(116px, 1fr)); gap: 10px } .tiles button { padding: 5px 5px 7px; display: grid; gap: 6px; border: 1px solid var(--line); border-radius: 10px; background: var(--panel); color: inherit; font-size: 13px; cursor: pointer; text-align: center }
    .skins { display: flex; flex-wrap: wrap; gap: 8px } .skins button { display: flex; align-items: center; gap: 8px; padding: 4px 12px 4px 4px; border: 1px solid var(--line); border-radius: 18px; background: var(--panel); color: inherit; font-size: 13px; cursor: pointer } .skins i { display: flex; align-items: center; justify-content: center; gap: 3px; width: 36px; height: 24px; border-radius: 14px; border: 1px solid var(--line) } .skins b { width: 9px; height: 9px; border-radius: 50% }
    .tiles button:hover, .skins button:hover { border-color: var(--accent) } .tiles [aria-checked='true'], .skins [aria-checked='true'] { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) }
    .grid { display: grid; grid-template: repeat(3, 22px) / repeat(3, 30px); gap: 4px; justify-self: start; padding: 6px; border: 1px solid var(--line); border-radius: 6px; background: var(--control) } .grid button { border: 1px solid var(--line); border-radius: 3px; background: none; padding: 0; cursor: pointer } .grid button:hover { border-color: var(--accent) } .grid [aria-checked='true'] { background: var(--accent); border-color: var(--accent) }
    .preview { position: sticky; top: 0; display: grid; justify-items: center; gap: 10px; text-align: center } .preview canvas { max-width: 100%; max-height: 58vh; border-radius: 6px; box-shadow: 0 0 0 1px var(--line); background: #000 } .try { width: 100%; font-size: 12px; gap: 12px }
    .chips { flex-wrap: wrap } .chips button { border: 1px solid var(--line); border-radius: 14px; background: var(--control); color: inherit; padding: 3px 11px; cursor: pointer; font-size: 13px } .chips i { font-size: 10px }
    @container balao (max-width: 640px) { .cols { grid-template-columns: minmax(0, 1fr) } .preview { position: static; order: -1 } .preview canvas { max-height: 280px } }
  `,
})
export class BalloonForm {
  protected readonly media = inject(MultimediaState);
  protected readonly state = inject(AppState);
  private readonly player = inject(Player);
  private readonly balloons = inject(Balloons);
  private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('c');
  private timer: ReturnType<typeof setTimeout> | undefined;
  protected readonly css = css;
  protected readonly all = KINDS;
  protected readonly skins = SKINS;
  protected readonly kinds: { id: Kind; name: string; icon: string; when: string; test: string; missing: string }[] = [
    { id: 'notice', name: 'Avisos', icon: 'pi-bell', when: 'Mostrar os avisos do computador', test: 'Testar aviso', missing: 'Falta permitir a leitura dos avisos do computador.' },
    { id: 'music', name: 'Música', icon: 'pi-headphones', when: 'Mostrar quando a música troca', test: 'Testar música', missing: 'Falta permitir a leitura da música e do volume.' },
    { id: 'volume', name: 'Volume', icon: 'pi-volume-up', when: 'Mostrar quando o volume muda', test: 'Testar volume', missing: 'Falta permitir a leitura da música e do volume.' },
  ];
  protected readonly kind = signal<Kind>('notice');
  protected readonly about = computed(() => this.kinds.find((k) => k.id === this.kind())!);
  protected readonly missing = computed(() => this.media.access(this.kind() === 'notice' ? 'notices' : 'music').state !== 'ok');
  protected readonly off = computed(() => this.state.status().state !== 'running');
  /** Enquanto há algo por gravar, vale o que está na tela; depois, o que está guardado. */
  protected readonly list = linkedSignal<Record<Kind, Balloon>, Record<Kind, Balloon>>({ source: () => this.media.config().balloons, computation: (saved, prev) => (this.timer && prev ? prev.value : saved) });
  protected readonly b = computed(() => this.list()[this.kind()]);
  protected readonly layouts = computed(() => LAYOUTS[this.kind()]);
  protected readonly layout = computed(() => layoutOf(this.kind(), this.b().layout));
  protected readonly fonts = signal<string[]>([]);
  protected readonly level = signal(65);
  protected readonly mute = signal(false);
  protected readonly cover = signal<ImageBitmap | null>(null);
  protected readonly sample = computed(() => {
    const e = example(this.kind(), this.media.music());
    return e.kind === 'volume' ? { ...e, level: this.level(), muted: this.mute() } : e;
  });
  protected readonly places: { id: Place; name: string }[] = [
    { id: 'tl', name: 'Em cima, à esquerda' }, { id: 'tc', name: 'Em cima, no meio' }, { id: 'tr', name: 'Em cima, à direita' },
    { id: 'ml', name: 'No meio, à esquerda' }, { id: 'mc', name: 'No centro da tela' }, { id: 'mr', name: 'No meio, à direita' },
    { id: 'bl', name: 'Embaixo, à esquerda' }, { id: 'bc', name: 'Embaixo, no meio' }, { id: 'br', name: 'Embaixo, à direita' },
  ];
  /** A tela no ar sem balão nenhum: com um balão de verdade aparecendo, a prévia fica com a última limpa. */
  private readonly clean = new OffscreenCanvas(1, 1);
  private readonly coverUrl = computed(() => this.media.music().cover);

  constructor() {
    void invoke('fonts:list').then((f) => this.fonts.set(f));
    afterRenderEffect(() => { this.b(); this.sample(); this.cover(); this.draw(); });
    effect((undo) => {
      const url = this.coverUrl();
      let gone = false;
      undo(() => { gone = true; });
      if (!url) { this.cover.set(null); return; }
      fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(url)))).then((b) => createImageBitmap(b)).catch(() => null).then((i) => { if (!gone) this.cover.set(i); });
    });
    // O que se mexe no display também se mexe na prévia.
    effect((undo) => { const l = this.layout(), live = l.live; if (live && this.sample().music?.status === 'playing') { const t = setInterval(() => this.draw(), live); undo(() => clearInterval(t)); } });
    let off = () => {};
    // A primeira cópia vem na hora do pedido, e a prévia precisa já existir.
    afterNextRender(() => { off = this.player.renderer.onDraw(() => {
      const from = this.player.renderer.canvas;
      if (this.balloons.current() && this.clean.width > 1) return;
      this.clean.width = from.width;
      this.clean.height = from.height;
      this.clean.getContext('2d')!.drawImage(from, 0, 0);
      this.draw();
    }); });
    inject(DestroyRef).onDestroy(() => { off(); if (this.timer) this.flush(); });
  }
  private draw(): void {
    const el = this.canvas().nativeElement, { width, height } = this.clean.width > 1 ? this.clean : this.player.renderer.canvas, b = this.b();
    if (el.width !== width || el.height !== height) { el.width = width; el.height = height; }
    const ctx = el.getContext('2d')!;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, width, height);
    if (this.clean.width > 1) ctx.drawImage(this.clean, 0, 0);
    drawBalloon(ctx, width, height, b, this.sample(), fontFamily(b.font, () => this.draw()).family ?? 'Noto Sans', this.cover());
  }
  protected uses(s: Setting): boolean { return this.layout().uses.includes(s); }
  protected set(p: Partial<Balloon>): void { this.put({ ...this.list(), [this.kind()]: { ...this.b(), ...p } }); }
  private put(l: Record<Kind, Balloon>): void {
    this.list.set(l);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush(), 250);
  }
  private flush(): Promise<void> { clearTimeout(this.timer); this.timer = undefined; return this.media.save({ balloons: this.list() }); }
  /** Lado menor do display, para os tamanhos saírem na proporção dele. */
  private short(): number { const { width, height } = this.player.renderer.canvas; return Math.min(width, height); }
  /** Cores da pessoa antes de um layout que traz as próprias: voltam quando ela sai dele sem ter mexido nas cores. */
  private readonly before: Partial<Record<Kind, Partial<Balloon>>> = {};
  protected choose(l: Layout): void {
    const now = this.layout(), b = this.b(), k = this.kind();
    if (l.id === now.id) return;
    const { background, color, accent, opacity } = b, untouched = !!now.set.background && background === now.set.background && color === now.set.color && accent === now.set.accent;
    if (!untouched) this.before[k] = { background, color, accent, opacity };
    this.set({ ...(untouched ? this.before[k] : {}), ...layoutSet(l, this.short()), layout: l.id });
  }
  protected wears(s: Skin): boolean { const b = this.b(); return b.background === s.background && b.color === s.color && b.accent === s.accent; }
  protected dress({ background, color, accent, opacity }: Skin): void { this.set({ background, color, accent, opacity }); }
  protected spread(): void {
    const { background, color, accent, opacity, font } = this.b(), l = this.list(), look = { background, color, accent, opacity, font };
    this.put({ notice: { ...l.notice, ...look }, music: { ...l.music, ...look }, volume: { ...l.volume, ...look } });
    this.state.notify('Avisos, música e volume agora usam as mesmas cores e fonte.');
  }
  /** Campo apagado no meio da digitação não vira zero. */
  protected num(key: 'seconds' | 'margin' | 'radius' | 'titleSize' | 'textSize' | 'lines', v: number | null): void { if (v !== null) this.set({ [key]: v }); }
  protected reset(): void { const k = this.kind(); this.set({ ...MULTIMEDIA.balloons[k], ...layoutSet(LAYOUTS[k][0], this.short()) }); }
  /** Grava antes, para o teste já sair com o último ajuste. */
  protected async test(kinds: Kind[]): Promise<void> { if (this.timer) await this.flush(); this.balloons.test(kinds); }
}
