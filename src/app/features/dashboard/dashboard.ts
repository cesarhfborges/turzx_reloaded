import { CdkDrag, CdkDropList } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { InputNumber } from 'primeng/inputnumber';
import { Slider } from 'primeng/slider';
import { screenSize } from '@shared/catalog';
import { itemName, secondsOf } from '@shared/groups';
import { MODELS, modelOf, sizeFromTheme } from '@shared/models';
import type { GroupItem } from '@shared/types';
import { AppState } from '../../core/app-state';
import { invoke } from '../../core/desktop';
import { Groups } from '../../core/groups';
import { Player } from '../../core/player';
import { AmbientLight } from '../../shared/ambient-light';
import { GroupCover, ItemThumb } from '../../shared/item-thumb';
import { LiveCanvas } from '../../shared/live-canvas';
import { shelfHeight, shelfWidth } from './shelf';
import { Vitals } from './vitals';

const ROUND = ['2.1"', '2.8"'], MARGIN = 22, BEZEL = 6, GUTTER = 56;

/**
 * Uso do dia a dia: o display ao vivo, iluminando a página, e ao lado as telas do grupo, todas paradas no lugar.
 * Embaixo, os controles de um player e como está o computador.
 */
@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AmbientLight, CdkDrag, CdkDropList, FormsModule, GroupCover, InputNumber, ItemThumb, LiveCanvas, RouterLink, Slider, Vitals],
  host: { '[class.lit]': 'on()', '[style.--led]': "'rgb(' + led() + ')'" },
  template: `
    <app-ambient-light class="light" [renderer]="player.renderer" />
    <div class="top">
      <div class="groups" role="radiogroup" aria-label="Grupo no ar" cdkDropList cdkDropListOrientation="horizontal" (cdkDropListDropped)="groups.reorderGroups($event.previousIndex, $event.currentIndex)">
        @for (g of groups.all(); track g.id) {
          <button type="button" role="radio" cdkDrag [title]="g.name + ': ' + groups.summary(g) + '. Clique para pôr no ar, arraste para ordenar'" class="group" [class.on]="g.id === group().id" [attr.aria-checked]="g.id === group().id" (click)="groups.activate(g.id)"><app-group-cover [group]="g" /><span class="ellipsis">{{ g.name }}</span></button>
        }
        <a class="round-button" routerLink="/grupos" title="Gerenciar grupos" aria-label="Gerenciar grupos"><i class="pi pi-cog" aria-hidden="true"></i></a>
      </div>
      <button type="button" class="chip" [class.on]="group().play === 'rotate'" [attr.aria-pressed]="group().play === 'rotate'" [title]="group().play === 'rotate' ? 'As telas trocam sozinhas. Clique para ficar em uma só' : 'Fica em uma tela só. Clique para trocar sozinho'" (click)="groups.update(group().id, { play: group().play === 'rotate' ? 'fixed' : 'rotate' })"><i class="pi pi-sync" aria-hidden="true"></i>Trocar sozinho</button>
      @if (group().play === 'rotate') {
        <p-inputnumber class="secs" ariaLabel="Segundos em cada tela" [min]="1" [max]="86400" [useGrouping]="false" prefix="a cada " suffix=" s" [ngModel]="group().seconds" (ngModelChange)="$event && groups.update(group().id, { seconds: $event })" />
      }
      <a class="chip" [routerLink]="['/grupos', group().id]"><i class="pi pi-plus" aria-hidden="true"></i>Telas</a>
    </div>

    <section class="room" #room [attr.aria-label]="'Telas de ' + group().name">
      @if (items().length) {
        <div class="stage" [style.width.px]="stage().w"><div class="device" [class.disc]="disc(drawn())" [style.width.px]="size().w" [style.height.px]="size().h"><span class="glass" [class.swap]="player.shown() !== current()" [style.filter]="dim()"><app-live-canvas [renderer]="player.renderer" /></span></div></div>
        <div class="shelf scroll"><div class="screens" [style.--tall]="tall()" [style.width.px]="wide()" cdkDropList cdkDropListOrientation="mixed" (cdkDropListDropped)="groups.reorder(group(), $event.previousIndex, $event.currentIndex)">
          @for (i of items(); track i.id) {
            <button type="button" cdkDrag title="Clique para mostrar, arraste para ordenar" class="screen" [class.on]="i.id === current()" [class.off]="skipped(i)" [attr.aria-pressed]="i.id === current()" [style.--ratio]="ratio(i)" (click)="player.jump(i)"><span class="pic"><app-item-thumb [item]="i" /></span><span class="ellipsis">{{ name(i) }}</span></button>
          }
        </div></div>
      } @else {
        <a class="empty" [routerLink]="['/grupos', group().id]"><i class="pi pi-plus" aria-hidden="true"></i>Adicione a primeira tela deste grupo</a>
      }
    </section>

    <section class="bar" aria-label="Tela atual">
      @if (player.rotating()) { <span class="progress" aria-hidden="true"><span [style.transform]="'scaleX(' + progress() + ')'"></span></span> }
      <div class="about">
        <div class="name"><h1 class="ellipsis" [title]="player.title()">{{ player.title() || 'Grupo vazio' }}</h1>
          @if (theme(); as t) { <a class="tool" [routerLink]="['/grupos', group().id, 'tela', t.name]" title="Editar esta tela" aria-label="Editar esta tela"><i class="pi pi-pencil" aria-hidden="true"></i></a> }</div>
        @if (player.error(); as e) { <p class="bad ellipsis" [title]="e">Esta tela tem um erro: {{ e }}</p> }
        @else if (player.problems().length) { <p class="warn ellipsis" [title]="player.problems().join('\\n')">{{ player.problems()[0] }}@if (player.problems().length > 1) { e mais {{ player.problems().length - 1 }} }</p> }
        @else if (player.rotating()) { <p class="muted ellipsis">{{ player.paused() ? 'Sequência em pausa' : 'Próxima tela em ' + player.remaining() + ' s' }}</p> }
        @else if (theme(); as t) { <p class="muted ellipsis">Criada por {{ t.author }}</p> }
      </div>
      <div class="ctl" role="group" aria-label="Controles">
        <button type="button" class="round-button" [disabled]="player.stops().length < 2" title="Tela anterior" aria-label="Tela anterior" (click)="player.step(-1)"><i class="pi pi-step-backward" aria-hidden="true"></i></button>
        <button type="button" class="power" [class.stop]="on()" (click)="on() ? state.stopDisplay() : state.startDisplay()"><i class="pi pi-power-off" aria-hidden="true"></i>{{ on() ? 'Desligar display' : 'Ligar display' }}</button>
        @if (player.rotating()) { <button type="button" class="round-button" [title]="player.paused() ? 'Continuar a sequência' : 'Pausar a sequência'" [attr.aria-label]="player.paused() ? 'Continuar a sequência' : 'Pausar a sequência'" (click)="player.paused.set(!player.paused())"><i class="pi" [class]="player.paused() ? 'pi-play' : 'pi-pause'" aria-hidden="true"></i></button> }
        <button type="button" class="round-button" [disabled]="player.stops().length < 2" title="Próxima tela" aria-label="Próxima tela" (click)="player.step(1)"><i class="pi pi-step-forward" aria-hidden="true"></i></button>
      </div>
      <div class="bright" [title]="hot() ? 'Displays Turing 3.5&quot; podem esquentar com brilho acima de 50%' : 'Brilho do display'">
        <i class="pi pi-sun" aria-hidden="true"></i><p-slider ariaLabel="Brilho do display" [min]="0" [max]="100" [disabled]="simulated()" [ngModel]="bright()" (ngModelChange)="setBright($event)" /><span [class.warn]="hot()">{{ bright() }}%</span>
      </div>
    </section>
    <app-vitals class="vitals" />
  `,
  styles: `
    :host { --tint: light-dark(color-mix(in oklab, var(--led) 45%, #004a90), color-mix(in oklab, var(--led) 65%, #cfe6ff)); --glass: light-dark(#ffffffb8, #16161694); --edge: light-dark(#00000018, #ffffff17); position: relative; isolation: isolate; overflow: hidden; container-type: size; display: flex; flex-direction: column }
    :host::before { content: ''; position: absolute; z-index: -2; inset: 0; background: radial-gradient(90% 75% at 50% 48%, color-mix(in oklab, var(--led) 42%, transparent), transparent); opacity: .12; transition: opacity .8s } :host(.lit)::before { opacity: .55 }
    .light { position: absolute; z-index: -1; inset: -14% -6% 4%; opacity: .1; transition: opacity .8s; mask: radial-gradient(closest-side, #000 25%, #0000) } :host(.lit) .light { opacity: .7 }

    .top { display: flex; align-items: center; gap: 8px; flex: none; padding: 14px 18px 0 }
    .groups { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; overflow: auto hidden; scrollbar-width: none; padding: 2px }
    .group, .chip { display: flex; align-items: center; gap: 9px; flex: none; height: 44px; border: 1px solid transparent; border-radius: 12px; background: none; color: inherit; text-decoration: none; white-space: nowrap; cursor: pointer } .group { max-width: 250px; padding: 0 14px 0 7px; font-weight: 600; color: var(--muted) } .group:hover, .chip:hover { background: var(--edge); color: var(--text) } .group.on { background: var(--glass); border-color: var(--edge); color: var(--text) }
    app-group-cover, app-item-thumb { pointer-events: none } app-group-cover { flex: none; height: 32px; gap: 2px } app-group-cover ::ng-deep app-item-thumb { flex: none; width: 21px } app-group-cover ::ng-deep app-item-thumb:nth-child(n + 4) { display: none }
    .chip { height: 36px; padding: 0 13px; border-color: var(--edge); background: var(--glass) } .chip.on { background: var(--accent); border-color: transparent; color: light-dark(#fff, #000); font-weight: 600 }
    .secs ::ng-deep input { width: 122px; height: 36px; text-align: center; border-radius: 12px; border-color: var(--edge); background: var(--glass) }

    /* Nada anda: o display fica parado de um lado e as telas do outro. */
    .room { position: relative; flex: 1; min-height: 0; display: flex; justify-content: center; gap: ${GUTTER}px; padding: ${MARGIN}px 18px }
    .stage { flex: none; display: grid; place-items: center }
    .device { padding: ${BEZEL}px; border-radius: 16px; background: #0d0d0e; box-shadow: 0 0 0 1px light-dark(#0003, #ffffff24), 0 18px 40px -18px #000a } .glass { display: block; width: 100%; height: 100%; border-radius: 10px; overflow: hidden; background: #000; transition: filter .4s } .glass app-live-canvas { display: block; height: 100%; transition: opacity .18s } .swap app-live-canvas { opacity: .15 } .device.disc, .disc .glass { border-radius: 50% } .glass ::ng-deep canvas { width: 100%; height: 100%; max-width: none; max-height: none }
    .empty { position: absolute; inset: 24px; display: grid; place-items: center; align-content: center; gap: 12px; border: 1.5px dashed var(--line); border-radius: 16px; color: var(--muted); text-decoration: none } .empty:hover { color: var(--accent); border-color: var(--accent) } .empty i { font-size: 22px }

    /* Todas as telas, cada uma na proporção real dela e com a mesma altura. */
    .shelf { flex: 0 1 auto; min-width: 0; display: flex } .screens { margin: auto; display: flex; flex-wrap: wrap; gap: 18px; padding: 4px }
    .screen { display: grid; grid-template-rows: auto 20px; gap: 8px; width: min(var(--tall) * var(--ratio) * 1px, 100%); padding: 0; border: 0; background: none; color: inherit; font-size: 13px; text-align: center; cursor: pointer }
    .pic { display: block; aspect-ratio: var(--ratio); border-radius: 9px; overflow: hidden; background: #000; box-shadow: 0 0 0 1px var(--edge), 0 10px 22px -12px #000b } .pic app-item-thumb { width: 100%; height: 100% }
    .screen:hover .pic { box-shadow: 0 0 0 2px var(--tint) } .screen.on { font-weight: 600 } .screen.on .pic { box-shadow: 0 0 0 3px var(--accent) } .screen.off { opacity: .4 } .screen:focus-visible { outline-offset: 5px; border-radius: 6px }

    .bar { position: relative; flex: none; display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: center; gap: 20px; height: 82px; margin: 0 18px; padding: 0 22px; border: 1px solid var(--edge); border-radius: 18px; background: var(--glass); backdrop-filter: blur(22px); overflow: hidden }
    .progress { position: absolute; inset: 0 0 auto; height: 3px } .progress span { display: block; height: 100%; background: var(--tint); transform-origin: 0 50%; transition: transform 1s linear }
    .name { display: flex; align-items: center; gap: 4px } h1 { margin: 0; min-width: 0; font-size: 21px; line-height: 1.3; font-weight: 600; letter-spacing: -.01em }
    .ctl { display: flex; align-items: center; gap: 8px }
    .round-button { flex: none; width: 42px; height: 42px; display: grid; place-items: center; border: 0; border-radius: 50%; background: none; color: inherit; text-decoration: none; cursor: pointer } .round-button:hover:not(:disabled) { background: var(--edge) } .round-button:disabled { opacity: .3; cursor: default } .groups .round-button { color: var(--muted) }
    .power { display: flex; align-items: center; justify-content: center; gap: 9px; min-width: 176px; height: 46px; padding: 0 22px; border: 0; border-radius: 23px; background: var(--accent); color: light-dark(#fff, #000); font-weight: 600; cursor: pointer; white-space: nowrap } .power:hover { filter: brightness(1.1) } .power.stop { background: light-dark(#0000001c, #ffffff26); color: inherit }
    .bright { justify-self: end; display: flex; align-items: center; gap: 14px; width: min(100%, 270px); font-variant-numeric: tabular-nums } .bright p-slider { flex: 1 } .bright > span { width: 40px; text-align: right }
    .vitals { flex: none; margin: 10px 18px 14px; border: 1px solid var(--edge); border-radius: 18px; background: var(--glass); overflow: hidden }
    @container (max-height: 640px) { .vitals { display: none } .bar { margin-bottom: 14px } }
    @media (prefers-reduced-motion: reduce) { .light, :host::before, .glass, .glass app-live-canvas, .progress span { transition: none } }
  `,
})
export class Dashboard {
  protected readonly state = inject(AppState);
  protected readonly player = inject(Player);
  protected readonly groups = inject(Groups);
  protected readonly name = itemName;
  protected readonly group = this.groups.active;
  protected readonly items = computed(() => this.groups.items(this.group()));
  protected readonly current = computed(() => this.player.current()?.id);
  protected readonly theme = computed(() => this.themeOf(this.player.current()));
  /** Cor do LED da tela. Branco, cinza e preto não dão clima nenhum: entra o azul do app. */
  protected readonly led = computed(() => {
    const c = (this.theme()?.led ?? '').split(',').map(Number);
    return c.length === 3 && Math.max(...c) - Math.min(...c) >= 50 ? c.join(', ') : '87, 200, 255';
  });
  protected readonly on = computed(() => ['running', 'connecting'].includes(this.state.status().state));
  protected readonly progress = computed(() => { const i = this.player.current(); return i ? Math.min(1, Math.max(0, 1 - this.player.remaining() / secondsOf(this.group(), i))) : 0; });

  private readonly room = viewChild.required<ElementRef<HTMLElement>>('room');
  private readonly space = signal({ w: 0, h: 0 });
  private readonly ratios = computed(() => this.items().map((i) => this.ratio(i)));
  /** A tela que o display mostra neste instante: na troca, a anterior fica até a nova estar desenhada. */
  protected readonly drawn = computed(() => this.items().find((i) => i.id === this.player.shown()) ?? this.player.current());
  /** O display na proporção da tela que está nele. */
  protected readonly size = computed(() => { const i = this.drawn(); return this.fit(i ? this.ratio(i) : 1); });
  /** O lugar do display cabe a mais larga do grupo: ao trocar de tela, a grade ao lado não sai do lugar. */
  protected readonly stage = computed(() => this.ratios().map((r) => this.fit(r)).reduce((a, b) => (b.w > a.w ? b : a), { w: 0, h: 0 }));
  /** As telas da grade crescem ou encolhem para ocupar o espaço livre da janela. */
  private readonly free = computed(() => this.space().w - this.stage().w - GUTTER - 19);
  protected readonly tall = computed(() => shelfHeight(this.ratios(), this.free(), this.space().h - 9));
  /** Com a folga dos dois lados (4 px cada) e 1 px para o arredondamento não derrubar a última tela. */
  protected readonly wide = computed(() => shelfWidth(this.ratios(), this.tall(), this.free()) + 9);
  private fit(ratio: number): { w: number; h: number } {
    const h = Math.max(80, Math.min(this.space().h, (this.space().w * 0.45) / ratio));
    return { w: Math.round((h - 2 * BEZEL) * ratio) + 2 * BEZEL, h: Math.round(h) };
  }

  private readonly device = computed(() => sizeFromTheme(this.state.currentTheme()?.size ?? '3.5"', this.state.config().display.REVISION));
  protected readonly simulated = computed(() => this.state.config().display.REVISION === 'SIMU');
  protected readonly bright = linkedSignal(() => this.state.config().display.BRIGHTNESS);
  protected readonly hot = computed(() => this.bright() > 50 && this.device() === '3.5"' && modelOf(this.state.config().display.REVISION, this.device()) === MODELS[0]);
  /** Desligado, a tela perde a luz; com o display simulado ligado, ela segue o brilho escolhido. */
  protected readonly dim = computed(() => (!this.on() ? 'brightness(.6)' : this.state.status().mock ? `brightness(${0.6 + (this.bright() / 100) * 0.4})` : null));
  private saving: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    const watch = new ResizeObserver(([e]) => this.space.set({ w: e.contentRect.width, h: e.contentRect.height }));
    effect(() => watch.observe(this.room().nativeElement));
    inject(DestroyRef).onDestroy(() => { watch.disconnect(); if (this.saving) { clearTimeout(this.saving); this.saveBright(); } });
  }

  /** Grava quando a pessoa para de mexer, e não a cada passo do controle. */
  protected setBright(v: number): void {
    this.bright.set(v);
    clearTimeout(this.saving);
    this.saving = setTimeout(() => this.saveBright(), 250);
  }
  private saveBright(): void {
    this.saving = undefined;
    void this.state.attempt(() => invoke('config:save', { display: { BRIGHTNESS: this.bright() } }));
  }
  private themeOf(i: GroupItem | null) { return i?.theme ? this.state.themes().find((t) => t.name === i.theme) : undefined; }
  protected skipped(i: GroupItem): boolean { return this.group().play === 'rotate' && !i.enabled; }
  protected disc(i: GroupItem | null): boolean { return ROUND.includes(this.themeOf(i)?.size ?? this.state.displaySizes()[0]); }
  protected ratio(i: GroupItem): number {
    const t = this.themeOf(i), [w, h] = t ? screenSize(t.size, t.orientation) : screenSize(this.state.displaySizes()[0], this.group().orientation);
    return w / h;
  }
}
