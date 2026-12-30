import { afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, linkedSignal, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Button } from 'primeng/button';
import { Select } from 'primeng/select';
import { SelectButton } from 'primeng/selectbutton';
import { AppState } from '../../core/app-state';
import { Groups } from '../../core/groups';
import { Player } from '../../core/player';
import { Unsaved } from '../../core/unsaved';
import { Divider } from '../../shared/divider';
import { AddDialog } from './add-dialog';
import { CodePane } from './code-pane';
import { EditorStore } from './editor-store';
import { Inspector } from './inspector';
import { fitPanes, type Pane, type Panes, PANES, resizePane, type View } from './panes';
import { Stage } from './stage';
import { Tree } from './tree';

const WIDTHS = 'editor:larguras';
const ARROWS: Record<string, [number, number]> = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };

/** Terceiro passo: editar uma tela do grupo ou um tema da lista, com o mouse, pelos campos ou pelo código. */
@Component({
  selector: 'app-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AddDialog, Button, CodePane, Divider, FormsModule, Inspector, RouterLink, Select, SelectButton, Stage, Tree],
  providers: [EditorStore],
  host: { '(document:keydown)': 'key($event)' },
  template: `
    <div class="bar">
      <nav aria-label="Onde estou">
        @if (id()) { <a class="link" routerLink="/grupos">Grupos</a> <i class="pi pi-angle-right muted"></i> <a class="link" [routerLink]="['/grupos', id()]">{{ group()?.name }}</a> } @else { <a class="link" routerLink="/temas">Temas</a> }
        <i class="pi pi-angle-right muted"></i></nav>
      <p-select class="which" ariaLabel="Tela em edição" [options]="names()" [filter]="names().length > 8" [ngModel]="chosen()" (ngModelChange)="go($event)" appendTo="body" />
      <span class="grow"></span>
      <p-button icon="pi pi-undo" [text]="true" severity="secondary" ariaLabel="Desfazer" title="Desfazer (Ctrl+Z)" [disabled]="!st.canUndo()" (onClick)="st.undo()" />
      <p-button icon="pi pi-refresh" [text]="true" severity="secondary" ariaLabel="Refazer" title="Refazer (Ctrl+Shift+Z)" [disabled]="!st.canRedo()" (onClick)="st.redo()" />
      <p-selectbutton [options]="views" optionLabel="label" optionValue="value" [allowEmpty]="false" [ngModel]="view()" (ngModelChange)="show($event)" ariaLabel="Modo do editor" />
      <p-select ariaLabel="Dados da prévia" [options]="modes" optionLabel="label" optionValue="value" [ngModel]="st.mode()" (ngModelChange)="st.mode.set($event)" appendTo="body" />
      @if (item() && player.current()?.theme !== st.name()) { <p-button icon="pi pi-eye" severity="secondary" ariaLabel="Mostrar no display" title="Mostrar no display" (onClick)="onAir()" /> }
      @if (st.dirty()) { <p-button label="Descartar" icon="pi pi-times" severity="secondary" [outlined]="true" title="Voltar para a versão salva" (onClick)="discard()" /> }
      <p-button [label]="st.dirty() ? 'Salvar' : 'Salvo'" icon="pi pi-save" [disabled]="!st.dirty()" [loading]="st.saving()" (onClick)="st.save()" />
    </div>
    @if (st.parsed().error; as e) { @if (st.name()) { <p class="alert" role="alert"><i class="pi pi-exclamation-triangle"></i> <span class="copy">Linha {{ st.parsed().line }}: {{ e }}</span> A prévia mostra a última versão sem erro.</p> } }
    @else if (st.problems().length) { <p class="alert soft ellipsis" [title]="st.problems().join('\\n')"><i class="pi pi-info-circle"></i> {{ st.problems().join(' · ') }}</p> }
    <div class="body" [style.grid-template-columns]="columns()">
      @if (view() !== 'code') {
        <app-tree (add)="ask($event)" />
        <app-divider label="Largura da lista de itens" [value]="fit().tree" (begin)="hold()" (moved)="pull('tree', $event)" (back)="reset('tree')" />
      }
      @if (view() !== 'visual') {
        @if (st.name()) { <app-code-pane /> } @else { <span></span> }
        <app-divider label="Largura do código" [value]="fit().code" (begin)="hold()" (moved)="pull('code', $event)" (back)="reset('code')" />
      }
      <app-stage />
      @if (view() !== 'code') {
        <app-divider label="Largura das propriedades" [value]="fit().side" (begin)="hold()" (moved)="pull('side', -$event)" (back)="reset('side')" />
        <app-inspector />
      }
    </div>
    <app-add-dialog [(open)]="adding" [into]="into()" />
  `,
  styles: `
    :host { display: flex; flex-direction: column } .bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 12px 8px 20px; border-bottom: 1px solid var(--line) } nav { display: flex; align-items: center; gap: 5px; white-space: nowrap } .which { width: 200px }
    .alert { padding: 7px 14px; background: light-dark(#fde7e9, #442726); color: var(--bad) } .alert.soft { background: var(--panel); color: var(--muted); font-size: 12px }
    .body { flex: 1; min-height: 0; display: grid; grid-template-rows: minmax(0, 1fr) }
  `,
})
export class Editor {
  protected readonly st = inject(EditorStore);
  protected readonly state = inject(AppState);
  protected readonly player = inject(Player);
  private readonly groups = inject(Groups);
  private readonly router = inject(Router);
  private readonly unsaved = inject(Unsaved);
  /** Vêm do endereço: /grupos/:id/tela/:theme ou, direto da lista de temas, /temas/:theme. */
  readonly id = input<string>();
  readonly theme = input.required<string>();
  protected readonly group = computed(() => this.groups.byId(this.id()));
  protected readonly item = computed(() => this.group()?.items.find((i) => i.theme === this.theme()));
  protected readonly names = computed(() => { const g = this.group(), l = g ? this.groups.items(g).map((i) => i.theme!) : this.id() ? [] : this.state.themes().map((t) => t.name); return l.includes(this.theme()) ? l : [this.theme(), ...l]; });
  protected readonly views = [{ value: 'visual', label: 'Visual' }, { value: 'split', label: 'Dividido' }, { value: 'code', label: 'Código' }];
  protected readonly modes = [{ value: 'live', label: 'Dados reais' }, { value: 'static', label: 'Dados de exemplo' }, { value: 'random', label: 'Dados aleatórios' }];
  protected readonly view = signal<View>((localStorage.getItem('editor:modo') as View | null) ?? 'visual');
  protected readonly adding = signal(false);
  protected readonly into = signal('');
  /** Larguras escolhidas em cada modo. Ficam guardadas neste computador e nunca vão para o tema. */
  private readonly widths = signal<Record<View, Panes>>(this.saved());
  private readonly total = signal(innerWidth);
  private held = PANES.visual;
  protected readonly fit = computed(() => fitPanes(this.view(), this.widths()[this.view()], this.total()));
  protected readonly columns = computed(() => {
    const f = this.fit(), stage = 'minmax(0, 1fr)';
    return this.view() === 'visual' ? `${f.tree}px 1px ${stage} 1px ${f.side}px` : this.view() === 'split' ? `${f.tree}px 1px ${f.code}px 1px ${stage} 1px ${f.side}px` : `${f.code}px 1px ${stage}`;
  });
  private saved(): Record<View, Panes> {
    try {
      const v = JSON.parse(localStorage.getItem(WIDTHS) ?? '{}');
      return { visual: { ...PANES.visual, ...v.visual }, split: { ...PANES.split, ...v.split }, code: { ...PANES.code, ...v.code } };
    } catch { return PANES; }
  }
  private setWidths(p: Panes): void { this.widths.update((w) => ({ ...w, [this.view()]: p })); }
  protected hold(): void { this.held = this.widths()[this.view()]; }
  protected pull(which: Pane, by: number): void { this.setWidths(resizePane(this.view(), this.held, this.total(), which, by)); }
  protected reset(which: Pane): void { const v = this.view(); this.setWidths({ ...this.widths()[v], [which]: PANES[v][which] }); }
  constructor() {
    effect(() => localStorage.setItem(WIDTHS, JSON.stringify(this.widths())));
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement, o = new ResizeObserver(() => this.total.set(host.clientWidth || innerWidth));
    afterNextRender(() => o.observe(host));
    inject(DestroyRef).onDestroy(() => o.disconnect());
    effect(() => { const name = this.theme(); untracked(() => { if (name !== this.st.name()) void this.st.open(name); }); });
  }
  /** A tela mostrada na lista; volta atrás se a pessoa decidir continuar editando. */
  protected readonly chosen = linkedSignal(() => this.st.name());
  protected async go(name: string): Promise<void> {
    this.chosen.set(name);
    if ((await this.router.navigate(this.id() ? ['/grupos', this.id(), 'tela', name] : ['/temas', name])) === false) this.chosen.set(this.st.name());
  }
  protected discard(): void { this.st.discard(); this.state.notify('Alterações descartadas. Desfazer (Ctrl+Z) traz de volta.', 'info'); }
  protected show(v: View): void { this.view.set(v); localStorage.setItem('editor:modo', v); }
  protected ask(group: string): void { this.into.set(group); this.adding.set(true); }
  protected onAir(): void { const g = this.group(), i = this.item(); if (g && i) void this.groups.pick(g, i).then(() => this.player.show(i)); }
  protected key(e: KeyboardEvent): void {
    if (this.adding() || this.state.settingsOpen() || this.unsaved.question()) return;
    const t = e.target as HTMLElement, code = !!t.closest('.cm-content'), ctrl = e.ctrlKey || e.metaKey, k = e.key.toLowerCase();
    const run = (fn: () => void) => { e.preventDefault(); fn(); };
    if (ctrl && k === 's') return run(() => void this.st.save());
    // Um campo comum tem o próprio desfazer; o código usa o do editor.
    const typing = !code && !!t.closest('input, textarea, [contenteditable="true"]');
    if (!typing && ctrl && k === 'z') return run(() => (e.shiftKey ? this.st.redo() : this.st.undo()));
    if (!typing && ctrl && k === 'y') return run(() => this.st.redo());
    if (typing || code || t.closest('[role="listbox"], [role="combobox"], [role="dialog"], .p-select-overlay, .p-selectbutton')) return;
    const way = ARROWS[e.key];
    if (way?.[1] && e.altKey && this.st.selected().length) return run(() => this.st.order(way[1] < 0 ? -1 : 1));
    if (way && this.st.selected().length) return run(() => this.st.move(way[0] * (e.shiftKey ? 10 : 1), way[1] * (e.shiftKey ? 10 : 1)));
    if (e.key === 'Delete' || e.key === 'Backspace') return run(() => this.st.remove());
    if (ctrl && k === 'd') return run(() => this.st.duplicate());
    if (e.key === 'Escape') this.st.select([]);
  }
}
