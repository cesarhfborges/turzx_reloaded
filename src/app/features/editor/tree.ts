import { CdkDrag, CdkDragHandle, CdkDragPreview, CdkDropList, type CdkDragDrop, type CdkDragStart } from '@angular/cdk/drag-drop';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, output, signal, viewChild } from '@angular/core';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { moveGroup, moveItems } from '@shared/order';
import { addGroup, removeGroup, renameGroup, TYPE_ICON, type ThemeElement, type ThemeGroup } from '@shared/theme';
import { EditorStore } from './editor-store';

/**
 * Lista de itens da tela, separada em grupos com o nome que a pessoa quiser. É também a ordem do desenho: em cima
 * fica atrás, embaixo fica na frente. Arrastar troca a posição, o grupo de um item ou o lugar de um grupo inteiro.
 */
@Component({
  selector: 'app-tree',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, CdkDrag, CdkDragHandle, CdkDragPreview, CdkDropList, CdkScrollable, InputText],
  template: `
    <div class="head"><h3 class="grow">Itens</h3>
      <p-button icon="pi pi-folder-plus" [text]="true" size="small" severity="secondary" ariaLabel="Novo grupo" title="Novo grupo" (onClick)="create()" />
      <p-button icon="pi pi-plus" label="Adicionar" size="small" (onClick)="add.emit('')" /></div>
    <div #box class="scroll list" cdkDropList cdkScrollable (cdkDropListDropped)="dropGroup($event)">
      <p class="end muted" title="Quem está em cima na lista é desenhado primeiro"><i class="pi pi-angle-double-up" aria-hidden="true"></i> Atrás de tudo</p>
      @for (g of st.model().groups; track g.id) {
        <section cdkDrag [cdkDragData]="g" (cdkDragStarted)="grab('groups', $event)" (cdkDragEnded)="release()">
          <div class="ghost" *cdkDragPreview><i class="pi" [class]="g.icon"></i> {{ g.name }} <span>{{ g.elements.length }}</span></div>
          <div class="group" cdkDragHandle [cdkDragHandleDisabled]="naming() === g.id">
            <button type="button" class="tool" [attr.aria-expanded]="!closed().has(g.id)" [attr.aria-label]="'Abrir ou fechar ' + g.name" (click)="fold(g.id)"><i class="pi" [class]="closed().has(g.id) ? 'pi-chevron-right' : 'pi-chevron-down'"></i></button>
            @if (naming() === g.id) {
              <input pInputText class="grow" aria-label="Nome do grupo" #n [value]="g.name" (keydown.enter)="n.blur()" (keydown.escape)="naming.set('')" (blur)="rename(g, n.value)" />
            } @else {
              <button type="button" class="name grow ellipsis" title="Clique escolhe o grupo todo, duplo clique renomeia, arrastar muda a posição" (click)="pick(g, $event)" (dblclick)="edit(g)"><i class="pi" [class]="g.icon"></i> {{ g.name }} <span class="muted">{{ g.elements.length }}</span></button>
              <button type="button" class="tool more" title="Adicionar a este grupo" aria-label="Adicionar a este grupo" (click)="add.emit(g.id)"><i class="pi pi-plus"></i></button>
              <button type="button" class="tool more" title="Renomear" aria-label="Renomear grupo" (click)="edit(g)"><i class="pi pi-pencil"></i></button>
              @if (g.custom) { <button type="button" class="tool more" title="Desfazer o grupo (os itens ficam)" aria-label="Desfazer o grupo" (click)="drop(g)"><i class="pi pi-times"></i></button> }
              @if (g.elements.length) {
                <button type="button" class="tool" [class.held]="held(g)" [title]="held(g) ? 'Destravar grupo' : 'Travar grupo'" [attr.aria-label]="(held(g) ? 'Destravar grupo ' : 'Travar grupo ') + g.name" [attr.aria-pressed]="held(g)" (click)="st.lock(g.elements, !held(g))"><i class="pi" [class]="held(g) ? 'pi-lock' : 'pi-lock-open'"></i></button>
                <button type="button" class="tool" [title]="shown(g) ? 'Esconder grupo' : 'Mostrar grupo'" [attr.aria-label]="shown(g) ? 'Esconder grupo' : 'Mostrar grupo'" (click)="st.visible(g.elements, !shown(g))"><i class="pi" [class]="shown(g) ? 'pi-eye' : 'pi-eye-slash'"></i></button>
              }
            }
          </div>
          <div class="items" [class.shut]="closed().has(g.id)" cdkDropList [id]="slot(g.id)" [cdkDropListConnectedTo]="slots()" [cdkDropListData]="g" (cdkDropListDropped)="dropItem($event)">
          @if (!closed().has(g.id)) {
            @for (e of g.elements; track e.id) {
              <div class="item" cdkDrag [cdkDragData]="e" (cdkDragStarted)="grab('items', $event)" (cdkDragEnded)="release()" [class.on]="st.selection().includes(e.id)" [class.off]="!e.visible">
                <div class="ghost" *cdkDragPreview><i class="pi" [class]="icon[e.type]"></i> {{ e.label }} @if (carried(e.id).length > 1) { <span>+ {{ carried(e.id).length - 1 }}</span> }</div>
                <i class="grip pi pi-arrows-v" aria-hidden="true"></i>
                <button type="button" class="name grow ellipsis" [title]="e.label" (click)="st.select([e.id], $event.ctrlKey || $event.shiftKey)"><i class="pi" [class]="icon[e.type]"></i> {{ e.label }}</button>
                <button type="button" class="tool" [class.held]="e.locked" [title]="e.locked ? 'Destravar' : 'Travar no lugar'" [attr.aria-label]="(e.locked ? 'Destravar ' : 'Travar ') + e.label" [attr.aria-pressed]="e.locked" (click)="st.lock([e], !e.locked)"><i class="pi" [class]="e.locked ? 'pi-lock' : 'pi-lock-open'"></i></button>
                <button type="button" class="tool" [title]="e.visible ? 'Esconder' : 'Mostrar'" [attr.aria-label]="(e.visible ? 'Esconder ' : 'Mostrar ') + e.label" (click)="toggle(e)"><i class="pi" [class]="e.visible ? 'pi-eye' : 'pi-eye-slash'"></i></button>
              </div>
            } @empty { <p class="muted empty">Vazio. Use o + ou arraste itens para cá.</p> }
          }
          </div>
        </section>
      }
      <p class="end muted" title="Quem está embaixo na lista é desenhado por último"><i class="pi pi-angle-double-down" aria-hidden="true"></i> Na frente de tudo</p>
    </div>
  `,
  styles: `
    :host { display: flex; flex-direction: column; min-height: 0 } .head { display: flex; align-items: center; gap: 4px; padding: 10px 10px 8px 14px } .list { flex: 1; padding: 0 6px 20px }
    .group, .item { display: flex; align-items: center; border-radius: 5px; min-height: 30px } .group { font-weight: 500 } .group:hover { cursor: grab } .item { position: relative; padding-left: 22px; font-size: 13px } .item:hover, .group:hover { background: light-dark(#f0f0f0, #2c2c2c) }
    .item.on { background: light-dark(#d9ebfb, #17394b) } .item.off .name { opacity: .45 } .name { border: 0; background: none; color: inherit; text-align: left; cursor: pointer; padding: 5px 4px; font-weight: inherit } .name i { color: var(--muted); font-size: 12px; margin-right: 5px }
    .tool { border: 0; background: none; color: var(--muted); cursor: pointer; padding: 5px } .tool:hover { color: var(--text) } .tool i { font-size: 12px } .tool.held { color: var(--accent) } .item .tool:has(.pi-lock-open), .group .tool:has(.pi-lock-open) { opacity: .45 } .item:hover .tool, .group:hover .tool, .tool:focus-visible { opacity: 1 !important } .more { display: none } .group:hover .more, .group:focus-within .more { display: block } .empty { padding: 4px 26px; font-size: 12px } input { padding: 3px 6px; min-width: 0 }
    .end { display: flex; align-items: center; gap: 6px; padding: 2px 8px; font-size: 11px } .end i { font-size: 10px } /* A folga no fim de cada grupo também é onde se solta para ficar por último. */ .items { padding-bottom: 8px } .grip { position: absolute; left: 7px; font-size: 10px; color: var(--muted); opacity: 0 } .item:hover .grip { opacity: .8 }
    .ghost { display: flex; align-items: center; gap: 7px; width: max-content; max-width: 260px; padding: 7px 12px; border: 1px solid var(--accent); border-radius: 7px; background: var(--panel); color: var(--text); font-size: 13px; white-space: nowrap; box-shadow: 0 8px 22px #0007 } .ghost span { color: var(--accent); font-weight: 600 }
    section.cdk-drag-placeholder { opacity: 1 } .item.cdk-drag-placeholder, section.cdk-drag-placeholder .group { opacity: 1; background: none; outline: 1.5px dashed var(--accent); outline-offset: -2px } .item.cdk-drag-placeholder > *, section.cdk-drag-placeholder .group > * { opacity: .35 }
    /* Durante o arraste: um grupo viaja fechado, e grupos fechados ou vazios abrem um lugar para soltar. */
    .list.groups .items { display: none } .list.items .items.shut { min-height: 26px; padding: 0; margin: 2px 4px 2px 22px; border: 1px dashed var(--line); border-radius: 5px }
  `,
})
export class Tree {
  protected readonly st = inject(EditorStore);
  /** Pede a janela de adicionar, já com o grupo escolhido. */
  readonly add = output<string>();
  protected readonly icon = TYPE_ICON;
  private readonly box = viewChild.required<ElementRef<HTMLElement>>('box');
  protected readonly slot = (group: string) => `itens-${group}`;
  protected readonly slots = computed(() => this.st.model().groups.map((g) => this.slot(g.id)));
  protected readonly closed = signal<ReadonlySet<string>>(new Set());
  protected readonly naming = signal('');
  protected fold(id: string): void { this.closed.update((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; }); }
  protected shown(g: ThemeGroup): boolean { return g.elements.some((e) => e.visible); }
  protected held(g: ThemeGroup): boolean { return g.elements.every((e) => e.locked); }
  protected toggle(e: ThemeElement): void { this.st.visible([e], !e.visible); }
  protected pick(g: ThemeGroup, e: MouseEvent): void { this.st.select(g.elements.map((x) => x.id), e.ctrlKey || e.shiftKey); }
  protected edit(g: ThemeGroup): void { this.focusName(g.id); }
  protected create(): void {
    const r = addGroup(this.st.text(), 'Novo grupo');
    this.st.commit(r.text);
    this.focusName(r.id);
  }
  private focusName(id: string): void { this.naming.set(id); setTimeout(() => document.querySelector<HTMLInputElement>('app-tree input')?.select(), 30); }
  protected rename(g: ThemeGroup, name: string): void {
    if (this.naming() !== g.id) return;
    this.naming.set('');
    if (name.trim() && name.trim() !== g.name) this.st.commit(renameGroup(this.st.text(), g.id, name.trim()));
  }
  /** Arrastar um dos escolhidos leva todos. */
  protected carried(id: string): string[] { const s = this.st.selection(); return s.includes(id) ? s : [id]; }
  /** Direto no elemento: a biblioteca mede as posições logo depois deste aviso, antes de a tela ser redesenhada. */
  protected grab(what: 'groups' | 'items', e: CdkDragStart): void {
    const list = this.box().nativeElement, row = e.source.getPlaceholderElement(), top = row.getBoundingClientRect().top;
    list.classList.add(what);
    // O que está sendo arrastado continua embaixo do ponteiro.
    const off = row.getBoundingClientRect().top - top;
    if (off > 0) list.scrollTop += off; else if (off < 0) list.style.paddingTop = `${-off}px`;
  }
  protected release(): void { const list = this.box().nativeElement; list.classList.remove('groups', 'items'); list.style.paddingTop = ''; }
  protected dropGroup(e: CdkDragDrop<unknown, unknown, ThemeGroup>): void {
    this.st.commit(moveGroup(this.st.text(), e.item.data.id, e.currentIndex));
    setTimeout(() => (e.item.element.nativeElement as HTMLElement).scrollIntoView({ block: 'nearest' }));
  }
  protected dropItem(e: CdkDragDrop<ThemeGroup, ThemeGroup, ThemeElement>): void {
    const g = e.container.data, ids = this.carried(e.item.data.id);
    // Em um grupo fechado não se vê a posição: o item entra na frente dos outros.
    const after = this.closed().has(g.id) ? [] : g.elements.filter((x) => x.id !== e.item.data.id).slice(e.currentIndex);
    this.st.commit(moveItems(this.st.text(), ids, g.id, after.find((x) => !ids.includes(x.id))?.id));
    this.st.select(ids);
  }
  protected drop(g: ThemeGroup): void { this.st.commit(removeGroup(this.st.text(), g.id)); }
}
