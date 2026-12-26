import { CdkDrag, CdkDragHandle, CdkDropList, type CdkDragDrop } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ConfirmationService, type MenuItem } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Menu } from 'primeng/menu';
import { Select } from 'primeng/select';
import { itemName } from '@shared/groups';
import type { GroupItem } from '@shared/types';
import { AppState } from '../../core/app-state';
import { invoke } from '../../core/desktop';
import { Groups } from '../../core/groups';
import { Player } from '../../core/player';
import { ItemThumb } from '../../shared/item-thumb';
import { PlayMode } from '../../shared/play-mode';
import { AddScreens } from './add-screens';

/** Segundo passo: as telas de um grupo. Arrastar ordena, clicar em um painel abre o editor. */
@Component({
  selector: 'app-group-detail',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AddScreens, Button, CdkDrag, CdkDragHandle, CdkDropList, Dialog, FormsModule, InputNumber, InputText, ItemThumb, Menu, PlayMode, RouterLink, Select],
  template: `
    @if (group(); as g) {
      <div class="bar">
        <nav aria-label="Onde estou"><a class="link" routerLink="/grupos">Grupos</a> <i class="pi pi-angle-right muted" aria-hidden="true"></i></nav>
        <h2 class="grow ellipsis">{{ g.name }}</h2>
        @if (g.id === groups.active().id) { <span class="on-air">No ar</span> } @else { <p-button label="Pôr no ar" icon="pi pi-play" severity="secondary" (onClick)="groups.activate(g.id)" /> }
        <p-button [label]="g.kind === 'media' ? 'Adicionar fotos, GIFs e vídeos' : 'Adicionar tela'" icon="pi pi-plus" (onClick)="add()" />
      </div>
      <div class="bar opts"><app-play-mode [group]="g" />
        @if (g.kind === 'media') { <label for="g-or">Posição do display</label><p-select inputId="g-or" [options]="orients" optionLabel="label" optionValue="value" [ngModel]="g.orientation" (ngModelChange)="groups.update(g.id, { orientation: $event })" /> }
      </div>
      <div class="grid scroll" cdkDropList cdkDropListOrientation="mixed" (cdkDropListDropped)="drop($event)">
        @for (i of items(); track i.id; let n = $index) {
          <article cdkDrag [class.on]="player.current()?.id === i.id" [class.off]="g.play === 'rotate' && !i.enabled">
            <button type="button" class="pic" cdkDragHandle (click)="enter(i)" [attr.aria-label]="(g.kind === 'media' ? 'Mostrar ' : 'Editar ') + title(i)" [title]="g.kind === 'media' ? 'Clique para mostrar, arraste para ordenar' : 'Clique para editar, arraste para ordenar'"><app-item-thumb [item]="i" /></button>
            <div class="row"><b class="grow ellipsis" [title]="title(i)">{{ title(i) }}</b>@if (player.current()?.id === i.id && g.id === groups.active().id) { <span class="on-air">No ar</span> }</div>
            @if (g.kind === 'media') { <p-select size="small" [fluid]="true" ariaLabel="Encaixe" [options]="fits" optionLabel="label" optionValue="value" [ngModel]="i.fit ?? 'cover'" (ngModelChange)="groups.edit(g, i.id, { fit: $event })" appendTo="body" /> }
            @if (g.play === 'rotate') {
              @if (i.whole) { <button type="button" class="link small" (click)="groups.edit(g, i.id, { whole: false })">Toca até o fim (trocar por segundos)</button> }
              @else { <p-inputnumber size="small" [fluid]="true" [min]="1" [max]="86400" suffix=" s" [useGrouping]="false" [placeholder]="'Tempo do grupo (' + g.seconds + ' s)'" [ariaLabel]="'Segundos de ' + title(i)" [ngModel]="i.seconds" (ngModelChange)="groups.edit(g, i.id, { seconds: $event || null })" />
                @if (i.type === 'video') { <button type="button" class="link small" (click)="groups.edit(g, i.id, { whole: true })">Tocar até o fim do vídeo</button> } }
            }
            <div class="tools">
              @if (i.theme) { <a class="tool" [routerLink]="['/grupos', g.id, 'tela', i.theme]" title="Editar" aria-label="Editar"><i class="pi pi-pencil"></i></a> }
              <button type="button" class="tool" title="Mostrar agora" aria-label="Mostrar agora" (click)="show(i)"><i class="pi pi-eye"></i></button>
              <button type="button" class="tool" title="Mover para trás" aria-label="Mover para trás" [disabled]="$first" (click)="groups.reorder(g, n, n - 1)"><i class="pi pi-arrow-left"></i></button>
              <button type="button" class="tool" title="Mover para a frente" aria-label="Mover para a frente" [disabled]="$last" (click)="groups.reorder(g, n, n + 1)"><i class="pi pi-arrow-right"></i></button>
              <button type="button" class="tool" title="Mais opções" aria-label="Mais opções" (click)="more(i); menu.toggle($event)"><i class="pi pi-ellipsis-v"></i></button>
            </div>
          </article>
        }
        <button type="button" class="add" (click)="add()"><i class="pi pi-plus" aria-hidden="true"></i>{{ items().length ? 'Adicionar' : g.kind === 'media' ? 'Escolha as primeiras fotos, GIFs ou vídeos' : 'Adicione a primeira tela' }}</button>
      </div>
      <p-menu #menu [model]="actions()" [popup]="true" appendTo="body" />
      <app-add-screens [(open)]="adding" [group]="g" />
      <p-dialog [header]="ask() === 'copy' ? 'Duplicar tela' : 'Renomear tela'" [visible]="!!ask()" (visibleChange)="ask.set('')" [modal]="true" [draggable]="false" [dismissableMask]="true" [style]="{ width: '420px' }">
        <div class="form"><label for="t-name">Nome</label><input pInputText id="t-name" autocomplete="off" [ngModel]="name()" (ngModelChange)="name.set($event)" (keydown.enter)="confirm()" /></div>
        <ng-template #footer><p-button label="Confirmar" [disabled]="!name().trim()" (onClick)="confirm()" /></ng-template>
      </p-dialog>
    } @else { <p class="muted">Este grupo não existe mais. <a class="link" routerLink="/grupos">Ver todos os grupos</a></p> }
  `,
  styles: `
    :host { display: flex; flex-direction: column; padding: 20px 20px 0 } .bar { display: flex; align-items: center; gap: 12px } .opts { margin-top: 12px; flex-wrap: wrap } nav { display: flex; align-items: center; gap: 5px; white-space: nowrap } h2 { margin: 0; font-size: 20px } .small { font-size: 12px }
    .grid { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(196px, 1fr)); gap: 16px; align-content: start; padding: 16px 8px 20px 2px }
    article { min-width: 0; padding: 10px; border: 1px solid var(--line); border-radius: 14px; background: var(--panel); display: flex; flex-direction: column; gap: 7px } article.on { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) } article.off .pic, article.off b { opacity: .4 } b { font-weight: 500 }
    .pic { height: 220px; padding: 8px; border: 0; border-radius: 9px; background: light-dark(#f1f1f1, #1a1a1a); cursor: pointer } .pic app-item-thumb { width: 100%; height: 100%; pointer-events: none } .tools { display: flex; justify-content: space-between }
    .add { min-height: 260px; padding: 16px; display: flex; flex-direction: column; gap: 10px; align-items: center; justify-content: center; border: 1.5px dashed var(--line); border-radius: 14px; background: none; color: var(--muted); cursor: pointer } .add i { font-size: 22px } .add:hover { color: var(--accent); border-color: var(--accent) }
    .cdk-drag-preview { box-shadow: 0 10px 30px #0008 } .cdk-drag-placeholder { opacity: .25 } .cdk-drag-animating, .cdk-drop-list-dragging article:not(.cdk-drag-placeholder) { transition: transform .18s }
  `,
})
export class GroupDetail {
  protected readonly state = inject(AppState);
  protected readonly groups = inject(Groups);
  protected readonly player = inject(Player);
  private readonly router = inject(Router);
  private readonly confirmer = inject(ConfirmationService);
  /** Vem do endereço: /grupos/:id. */
  readonly id = input.required<string>();
  protected readonly group = computed(() => this.groups.byId(this.id()));
  protected readonly items = computed(() => { const g = this.group(); return g ? this.groups.items(g) : []; });
  protected readonly orients = [{ value: 'portrait', label: 'Em pé' }, { value: 'landscape', label: 'Deitado' }];
  protected readonly fits = [{ value: 'cover', label: 'Preencher a tela' }, { value: 'contain', label: 'Caber inteira' }, { value: 'fill', label: 'Esticar' }];
  protected readonly title = itemName;
  protected readonly adding = signal(false);
  protected readonly ask = signal<'' | 'copy' | 'rename'>('');
  protected readonly name = signal('');
  protected readonly actions = signal<MenuItem[]>([]);
  private theme = '';

  protected add(): void { const g = this.group()!; if (g.kind === 'media') void this.groups.addMedia(g.id); else this.adding.set(true); }
  protected show(i: GroupItem): void {
    const g = this.group()!;
    if (g.id === this.groups.active().id) this.player.jump(i);
    else void this.groups.pick(g, i).then(() => { if (g.play === 'rotate') this.player.show(i); });
  }
  protected enter(i: GroupItem): void { if (i.theme) void this.router.navigate(['/grupos', this.id(), 'tela', i.theme]); else this.show(i); }
  protected drop(e: CdkDragDrop<unknown>): void { this.groups.reorder(this.group()!, e.previousIndex, e.currentIndex); }
  protected more(i: GroupItem): void {
    const g = this.group()!, t = i.theme;
    this.actions.set([
      ...(g.play === 'rotate' ? [{ label: i.enabled ? 'Pular na sequência' : 'Incluir na sequência', icon: i.enabled ? 'pi pi-eye-slash' : 'pi pi-eye', command: () => this.groups.edit(g, i.id, { enabled: !i.enabled }) }] : []),
      ...(t ? [
        { label: 'Duplicar', icon: 'pi pi-clone', command: () => this.start('copy', t) }, { label: 'Renomear', icon: 'pi pi-tag', command: () => this.start('rename', t) },
        { label: 'Abrir a pasta', icon: 'pi pi-folder-open', command: () => void invoke('themes:openFolder', t) },
      ] : []),
      { label: 'Tirar do grupo', icon: 'pi pi-times', command: () => void this.groups.take(g, i) },
      ...(t ? [{ separator: true }, { label: 'Mover para a lixeira', icon: 'pi pi-trash', disabled: t === this.state.config().config.THEME, command: () => this.trash(t) }] : []),
    ]);
  }
  private start(kind: 'copy' | 'rename', theme: string): void { this.theme = theme; this.name.set(kind === 'copy' ? `${theme} (cópia)` : theme); this.ask.set(kind); }
  protected async confirm(): Promise<void> {
    const name = this.name().trim(), kind = this.ask();
    if (!name || !kind) return;
    const made = await this.state.attempt(() => invoke(kind === 'copy' ? 'themes:duplicate' : 'themes:rename', this.theme, name));
    if (!made) return;
    this.ask.set('');
    if (kind === 'copy') void this.groups.addThemes(this.id(), [made]);
  }
  private trash(t: string): void {
    this.confirmer.confirm({
      header: 'Mover para a lixeira?', icon: 'pi pi-trash', message: `A tela "${t}" sai de todos os grupos e vai para a lixeira do sistema. Dá para recuperá-la por lá.`,
      accept: () => void this.state.attempt(() => invoke('themes:remove', t)),
    });
  }
}
