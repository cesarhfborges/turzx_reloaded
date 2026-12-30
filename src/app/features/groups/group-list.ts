import { CdkDrag, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { SelectButton } from 'primeng/selectbutton';
import type { ScreenGroup } from '@shared/types';
import { Groups } from '../../core/groups';
import { GroupCover } from '../../shared/item-thumb';

/** Primeiro passo: escolher o grupo. Dentro dele ficam as telas, e dentro da tela, o editor. */
@Component({
  selector: 'app-group-list',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, CdkDrag, CdkDragHandle, CdkDropList, Dialog, FormsModule, GroupCover, InputText, RouterLink, SelectButton],
  template: `
    <div class="bar"><div class="grow"><h2>Grupos</h2><p class="muted">Abra um grupo para ver e editar as telas dele. Arraste para mudar a ordem.</p></div>
      <p-button label="Novo grupo" icon="pi pi-plus" (onClick)="ask()" /></div>
    <div class="grid scroll" cdkDropList cdkDropListOrientation="mixed" (cdkDropListDropped)="groups.reorderGroups($event.previousIndex, $event.currentIndex)">
      @for (g of groups.all(); track g.id; let n = $index) {
        <article cdkDrag [class.on]="g.id === groups.active().id">
          <a class="pic" cdkDragHandle [routerLink]="['/grupos', g.id]" [attr.aria-label]="'Abrir ' + g.name" title="Clique para abrir, arraste para ordenar (ou Alt + ← →)" (keydown.alt.arrowleft)="$event.preventDefault(); groups.reorderGroups(n, n - 1)" (keydown.alt.arrowright)="$event.preventDefault(); groups.reorderGroups(n, n + 1)"><app-group-cover [group]="g" /></a>
          <div class="row"><a class="grow ellipsis name" [routerLink]="['/grupos', g.id]">{{ g.name }}</a>@if (g.id === groups.active().id) { <span class="on-air">No ar</span> }</div>
          <p class="muted ellipsis"><i class="pi" [class]="g.kind === 'media' ? 'pi-images' : 'pi-th-large'" aria-hidden="true"></i> {{ groups.summary(g) }}</p>
          <div class="tools">
            <a class="tool" [routerLink]="['/grupos', g.id]" title="Abrir" aria-label="Abrir"><i class="pi pi-folder-open"></i></a>
            <button type="button" class="tool" title="Pôr no ar" aria-label="Pôr no ar" [disabled]="g.id === groups.active().id" (click)="groups.activate(g.id)"><i class="pi pi-play"></i></button>
            <button type="button" class="tool" title="Renomear" aria-label="Renomear" (click)="ask(g)"><i class="pi pi-pencil"></i></button>
            <button type="button" class="tool" title="Duplicar" aria-label="Duplicar" (click)="groups.duplicate(g)"><i class="pi pi-clone"></i></button>
            <button type="button" class="tool" title="Excluir" aria-label="Excluir" [disabled]="groups.all().length < 2" (click)="remove(g)"><i class="pi pi-trash"></i></button>
          </div>
        </article>
      }
      <button type="button" class="add" (click)="ask()"><i class="pi pi-plus" aria-hidden="true"></i> Novo grupo</button>
    </div>
    <p-dialog [header]="editing() ? 'Renomear grupo' : 'Novo grupo'" [visible]="open()" (visibleChange)="open.set($event)" [modal]="true" [draggable]="false" [dismissableMask]="true" [style]="{ width: '520px' }">
      @if (!editing()) {
        <div class="kinds" role="radiogroup" aria-label="Tipo de grupo">
          <button type="button" role="radio" [attr.aria-checked]="kind() === 'panels'" [class.on]="kind() === 'panels'" (click)="kind.set('panels')"><i class="pi pi-th-large"></i><b>Painéis</b><span class="muted">Telas com dados do computador, cotações, textos e gráficos</span></button>
          <button type="button" role="radio" [attr.aria-checked]="kind() === 'media'" [class.on]="kind() === 'media'" (click)="kind.set('media')"><i class="pi pi-images"></i><b>Player de mídia</b><span class="muted">Fotos, GIFs e vídeos ocupando a tela toda</span></button>
        </div>
      }
      <div class="form">
        <label for="g-name">Nome</label><input pInputText id="g-name" autocomplete="off" [placeholder]="kind() === 'media' ? 'Ex.: Fotos da viagem' : 'Ex.: Trabalho'" [ngModel]="name()" (ngModelChange)="name.set($event)" (keydown.enter)="confirm()" />
        @if (!editing() && kind() === 'media') { <span>Posição do display</span><p-selectbutton [options]="orients" optionLabel="label" optionValue="value" [allowEmpty]="false" [ngModel]="orient()" (ngModelChange)="orient.set($event)" ariaLabel="Posição do display" /> }
      </div>
      <ng-template #footer><p-button [label]="editing() ? 'Renomear' : 'Criar grupo'" [disabled]="!name().trim()" (onClick)="confirm()" /></ng-template>
    </p-dialog>
  `,
  styles: `
    :host { display: flex; flex-direction: column; padding: 20px 20px 0 } .bar { display: flex; align-items: center; gap: 12px } h2 { margin: 0; font-size: 20px }
    .grid { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(290px, 1fr)); gap: 16px; align-content: start; padding: 18px 8px 20px 2px }
    article { min-width: 0; padding: 12px; border: 1px solid var(--line); border-radius: 14px; background: var(--panel); display: flex; flex-direction: column; gap: 6px } article:hover { border-color: light-dark(#b0b0b0, #555) } article.on { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) }
    .pic { display: flex; height: 150px; padding: 10px; border-radius: 9px; background: light-dark(#f1f1f1, #1a1a1a); text-decoration: none; margin-bottom: 4px } app-group-cover { width: 100%; pointer-events: none } .name { font-size: 15px; font-weight: 600; color: inherit; text-decoration: none } article p i { font-size: 12px }
    .tools { display: flex; justify-content: space-between; margin-top: 2px } .add { min-height: 262px; border: 1.5px dashed var(--line); border-radius: 14px; background: none; color: var(--muted); cursor: pointer } .add:hover { color: var(--accent); border-color: var(--accent) }
    .kinds { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 18px } .kinds button { display: flex; flex-direction: column; align-items: center; gap: 6px; padding: 18px 14px; text-align: center; border: 1px solid var(--line); border-radius: 10px; background: var(--control); color: inherit; cursor: pointer } .kinds i { font-size: 26px; color: var(--accent) } .kinds span { font-size: 12px } .kinds .on { border-color: var(--accent); box-shadow: 0 0 0 1px var(--accent) }
  `,
})
export class GroupList {
  protected readonly groups = inject(Groups);
  private readonly router = inject(Router);
  private readonly confirmer = inject(ConfirmationService);
  protected readonly orients = [{ value: 'portrait', label: 'Em pé' }, { value: 'landscape', label: 'Deitado' }];
  protected readonly open = signal(false);
  protected readonly editing = signal('');
  protected readonly name = signal('');
  protected readonly kind = signal<ScreenGroup['kind']>('panels');
  protected readonly orient = signal<ScreenGroup['orientation']>('portrait');
  protected ask(g?: ScreenGroup): void { this.editing.set(g?.id ?? ''); this.name.set(g?.name ?? ''); this.open.set(true); }
  protected confirm(): void {
    const name = this.name().trim();
    if (!name) return;
    this.open.set(false);
    if (this.editing()) void this.groups.update(this.editing(), { name });
    else void this.router.navigate(['/grupos', this.groups.create(name, this.kind(), this.orient())]);
  }
  protected remove(g: ScreenGroup): void {
    this.confirmer.confirm({
      header: `Excluir o grupo "${g.name}"?`, icon: 'pi pi-trash',
      message: g.kind === 'media' ? 'Seus arquivos originais não são tocados. As cópias guardadas no app são apagadas, sem como desfazer.' : 'Só o grupo é excluído: as telas continuam disponíveis para outros grupos.',
      accept: () => void this.groups.remove(g),
    });
  }
}
