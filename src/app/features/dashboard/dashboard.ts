import { CdkDrag, CdkDropList } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { itemName } from '@shared/groups';
import { AppState } from '../../core/app-state';
import { Groups } from '../../core/groups';
import { Player } from '../../core/player';
import { GroupCover, ItemThumb } from '../../shared/item-thumb';
import { LiveCanvas } from '../../shared/live-canvas';
import { PlayMode } from '../../shared/play-mode';

/** Uso do dia a dia: qual grupo está no ar, se ele toca em sequência ou fica em uma tela, e o liga e desliga. */
@Component({
  selector: 'app-dashboard',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDrag, CdkDropList, GroupCover, ItemThumb, LiveCanvas, PlayMode, RouterLink],
  template: `
    <section class="now" aria-label="Tela atual, ao vivo">
      <div class="view"><div class="glass" [class.round]="round()" [style.--led]="'rgb(' + led() + ')'" [style.filter]="dim()"><app-live-canvas [renderer]="player.renderer" /></div></div>
      <div class="about">
        <h2 class="ellipsis" [title]="player.title()">{{ player.title() || 'Grupo vazio' }}</h2>
        @if (player.error(); as e) { <p class="bad">Esta tela tem um erro: {{ e }}</p> }
        @else if (player.problems().length) { <p class="muted ellipsis" [title]="player.problems().join('\\n')">{{ player.problems()[0] }}@if (player.problems().length > 1) { e mais {{ player.problems().length - 1 }} }</p> }
        @else { <p class="muted ellipsis">{{ group().name }}@if (theme(); as t) { · por {{ t.author }} }</p> }
      </div>
      <div class="ctl" role="group" aria-label="Controles">
        <button type="button" class="side" [disabled]="!player.rotating()" title="Tela anterior" aria-label="Tela anterior" (click)="player.step(-1)"><i class="pi pi-step-backward"></i></button>
        <button type="button" class="side" [disabled]="!player.rotating()" [title]="player.paused() ? 'Continuar a sequência' : 'Pausar a sequência'" [attr.aria-label]="player.paused() ? 'Continuar a sequência' : 'Pausar a sequência'" (click)="player.paused.set(!player.paused())"><i class="pi" [class]="player.paused() ? 'pi-play' : 'pi-pause'"></i></button>
        <button type="button" class="side" [disabled]="!player.rotating()" title="Próxima tela" aria-label="Próxima tela" (click)="player.step(1)"><i class="pi pi-step-forward"></i></button>
        <button type="button" class="power" [class.stop]="on()" (click)="on() ? state.stopDisplay() : state.startDisplay()"><i class="pi pi-power-off" aria-hidden="true"></i>{{ on() ? 'Desligar display' : 'Ligar display' }}</button>
      </div>
      <p class="muted small">{{ player.rotating() ? (player.paused() ? 'Sequência em pausa' : 'Próxima tela em ' + player.remaining() + ' s') : 'Mostrando só esta tela' }}</p>
    </section>

    <section class="scroll pick">
      <div class="row"><h2 class="grow">Escolha o grupo</h2><a class="link" routerLink="/grupos">Gerenciar grupos</a></div>
      <div class="groups" role="radiogroup" aria-label="Grupo no ar" cdkDropList cdkDropListOrientation="mixed" (cdkDropListDropped)="groups.reorderGroups($event.previousIndex, $event.currentIndex)">
        @for (g of groups.all(); track g.id) {
          <button type="button" role="radio" cdkDrag title="Clique para pôr no ar, arraste para ordenar" class="group" [class.on]="g.id === group().id" [attr.aria-checked]="g.id === group().id" (click)="groups.activate(g.id)">
            <app-group-cover [group]="g" /><b class="ellipsis">{{ g.name }}</b><small class="muted ellipsis">{{ groups.summary(g) }}</small>
          </button>
        }
      </div>
      <h2>Como o grupo aparece</h2>
      <app-play-mode [group]="group()" />
      <p class="muted tip">{{ group().play === 'rotate' ? (player.sequence().length < 2 ? 'Adicione pelo menos duas telas para a sequência tocar.' : 'As telas trocam sozinhas. Clique em uma para ir direto a ela.') : 'Clique na tela que deve ficar no display.' }}</p>
      <div class="screens" cdkDropList cdkDropListOrientation="mixed" (cdkDropListDropped)="groups.reorder(group(), $event.previousIndex, $event.currentIndex)">
        @for (i of items(); track i.id) {
          <button type="button" cdkDrag title="Clique para mostrar, arraste para ordenar" class="screen" [class.on]="i.id === player.current()?.id" [class.off]="group().play === 'rotate' && !i.enabled" [attr.aria-pressed]="i.id === player.current()?.id" (click)="player.jump(i)"><app-item-thumb [item]="i" /><span class="ellipsis">{{ name(i) }}</span></button>
        }
        <a class="screen add" [routerLink]="['/grupos', group().id]"><i class="pi" [class]="items().length ? 'pi-pencil' : 'pi-plus'" aria-hidden="true"></i><span>{{ items().length ? 'Editar telas' : 'Adicionar telas' }}</span></a>
      </div>
    </section>
  `,
  styles: `
    :host { display: grid; grid-template: minmax(0, 1fr) / minmax(320px, 2fr) minmax(0, 3fr); gap: 28px; padding: 20px 14px 0 20px }
    .now { display: flex; flex-direction: column; align-items: center; gap: 12px; min-height: 0; min-width: 0; margin-bottom: 20px; padding: 16px; border-radius: 18px; background: var(--panel); border: 1px solid var(--line) }
    .view { flex: 1; min-height: 0; width: 100%; display: grid; place-items: center; container-type: size }
    .glass { display: flex; border-radius: 6px; overflow: hidden; box-shadow: 0 0 0 1px var(--line), 0 0 34px -6px var(--led); transition: filter .2s } .glass.round { border-radius: 50% } .glass ::ng-deep canvas { max-width: calc(100cqw - 32px); max-height: calc(100cqh - 32px) }
    .about { max-width: 100%; text-align: center } h2 { margin: 0; font-size: 18px } .small { font-size: 12px } .ctl { display: flex; align-items: center; gap: 4px }
    .side { width: 40px; height: 40px; display: grid; place-items: center; border: 0; border-radius: 50%; background: none; color: inherit; cursor: pointer } .side:hover:not(:disabled) { background: light-dark(#eee, #333) } .side:disabled { opacity: .25; cursor: default }
    .power { display: flex; align-items: center; gap: 9px; height: 42px; margin-left: 10px; padding: 0 20px; border: 0; border-radius: 21px; background: var(--accent); color: light-dark(#fff, #000); font-weight: 600; cursor: pointer; white-space: nowrap } .power:hover { filter: brightness(1.1) } .power.stop { background: light-dark(#e2e2e2, #3a3a3a); color: inherit }
    .pick { padding: 0 8px 20px 2px; min-height: 0 } .pick > h2 { margin: 26px 0 12px } .tip { margin: 12px 0 }
    .groups { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 12px; margin-top: 12px } .screens { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 12px }
    .group, .screen { min-width: 0; border: 1px solid var(--line); border-radius: 12px; background: var(--panel); color: inherit; cursor: pointer; text-align: left; padding: 10px; display: flex; flex-direction: column; gap: 3px; transition: border-color .15s } .group:hover, .screen:hover { border-color: var(--accent) } .on { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) } .off { opacity: .4 }
    app-group-cover, app-item-thumb { pointer-events: none } app-group-cover { height: 104px; margin-bottom: 6px } b { font-weight: 600 } .screen { padding: 8px; gap: 6px; text-align: center; font-size: 12px } .screen app-item-thumb { height: 136px }
    .add { align-items: center; justify-content: center; min-height: 172px; border-style: dashed; background: none; color: var(--muted); text-decoration: none } .add i { font-size: 18px }
  `,
})
export class Dashboard {
  protected readonly state = inject(AppState);
  protected readonly player = inject(Player);
  protected readonly groups = inject(Groups);
  protected readonly name = itemName;
  protected readonly group = this.groups.active;
  protected readonly items = computed(() => this.groups.items(this.group()));
  protected readonly theme = computed(() => this.state.themes().find((t) => t.name === this.player.current()?.theme));
  protected readonly led = computed(() => this.theme()?.led ?? '87, 200, 255');
  protected readonly round = computed(() => ['2.1"', '2.8"'].includes(this.theme()?.size ?? this.state.displaySizes()[0]));
  protected readonly on = computed(() => ['running', 'connecting'].includes(this.state.status().state));
  /** Com o display simulado ligado, a prévia escurece junto com o brilho. */
  protected readonly dim = computed(() => (this.on() && this.state.status().mock ? `brightness(${0.35 + (this.state.config().display.BRIGHTNESS / 100) * 0.65})` : null));
}
