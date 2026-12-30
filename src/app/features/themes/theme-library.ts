import { ChangeDetectionStrategy, Component, computed, inject, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import type { MenuItem } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { Menu } from 'primeng/menu';
import { Select } from 'primeng/select';
import type { ThemeImport } from '@shared/types';
import { AppState } from '../../core/app-state';
import { invoke } from '../../core/desktop';
import { Groups } from '../../core/groups';
import { ThemeActions } from '../../shared/theme-actions';
import { Thumb } from '../../shared/thumb';

const COMMUNITY = 'https://github.com/mathoudebine/turing-smart-screen-python/discussions/categories/themes';

/** Todos os temas guardados, estejam ou não em um grupo: editar, importar os da comunidade e exportar. */
@Component({
  selector: 'app-theme-library',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Dialog, FormsModule, InputText, Menu, RouterLink, Select, ThemeActions, Thumb],
  template: `
    <div class="bar"><div class="grow"><h2>Temas</h2><p class="muted">Os temas originais e os que você importou. Clique em um para editar.</p></div>
      <p-button label="Temas da comunidade" icon="pi pi-external-link" [text]="true" severity="secondary" title="Abre a página do GitHub onde as pessoas compartilham temas" (onClick)="community()" />
      <p-button label="Importar" icon="pi pi-download" [loading]="busy()" (onClick)="ways.toggle($event)" />
      <p-menu #ways [model]="importWays" [popup]="true" appendTo="body" /></div>
    <div class="bar filters">
      <input pInputText type="search" placeholder="Buscar por nome ou autor" aria-label="Buscar tema" [ngModel]="query()" (ngModelChange)="query.set($event)" />
      <p-select [options]="sizes()" optionLabel="label" optionValue="value" ariaLabel="Tamanho" [ngModel]="size()" (ngModelChange)="size.set($event)" appendTo="body" />
      <p-select [options]="orients" optionLabel="label" optionValue="value" ariaLabel="Orientação" [ngModel]="orient()" (ngModelChange)="orient.set($event)" appendTo="body" />
      <span class="muted" role="status">{{ shown().length }} {{ shown().length === 1 ? 'tema' : 'temas' }}</span>
    </div>
    <div class="grid scroll">
      @for (t of shown(); track t.name) {
        <article [class.new]="fresh().has(t.name)">
          <a class="pic" [routerLink]="['/temas', t.name]" [attr.aria-label]="'Editar ' + t.name"><app-thumb [theme]="t" /></a>
          <div class="row"><a class="name grow ellipsis" [routerLink]="['/temas', t.name]" [title]="t.name">{{ t.name }}</a>@if (fresh().has(t.name)) { <span class="on-air">Novo</span> }</div>
          <p class="muted ellipsis" [class.bad]="t.error">{{ t.error ? 'Com erro no código' : t.size + ' · ' + t.author }}</p>
          <div class="tools">
            <a class="tool" [routerLink]="['/temas', t.name]" title="Editar" aria-label="Editar"><i class="pi pi-pencil"></i></a>
            <button type="button" class="tool" title="Exportar" aria-label="Exportar" (click)="acts().export(t.name)"><i class="pi pi-upload"></i></button>
            <button type="button" class="tool" title="Mais opções" aria-label="Mais opções" (click)="more(t.name); menu.toggle($event)"><i class="pi pi-ellipsis-v"></i></button>
          </div>
        </article>
      } @empty { <p class="muted">Nenhum tema com esse filtro.</p> }
    </div>
    <p-menu #menu [model]="actions()" [popup]="true" appendTo="body" />
    <app-theme-actions (copied)="open($event)" />
    <p-dialog [header]="report()?.added?.length ? 'Temas importados' : 'Nada foi importado'" [visible]="!!report()" (visibleChange)="report.set(null)" [modal]="true" [draggable]="false" [dismissableMask]="true" [style]="{ width: '560px', maxWidth: '96vw' }">
      @if (report(); as r) {
        @if (r.added.length) { <p>{{ r.added.length === 1 ? 'Um tema novo:' : r.added.length + ' temas novos:' }} <b>{{ r.added.join(', ') }}</b>{{ r.fonts ? ' (com ' + r.fonts + (r.fonts === 1 ? ' fonte)' : ' fontes)') : '' }}.</p> }
        @if (r.missing.length) { <h3>Arquivos que o tema usa e não vieram junto</h3><ul>@for (m of r.missing; track m) { <li>{{ m }}</li> }</ul><p class="muted">Sem eles, o texto ou a imagem não aparece. Você pode trocar a fonte ou a imagem no editor.</p> }
        @if (r.problems.length) { <h3>Atenção</h3><ul>@for (m of r.problems; track m) { <li>{{ m }}</li> }</ul> }
      }
      <ng-template #footer>
        @if (report()?.added?.length === 1) { <p-button label="Editar agora" icon="pi pi-pencil" severity="secondary" (onClick)="open(report()!.added[0])" /> }
        <p-button label="Pronto" (onClick)="report.set(null)" />
      </ng-template>
    </p-dialog>
  `,
  styles: `
    :host { display: flex; flex-direction: column; padding: 20px 20px 0 } .bar { display: flex; align-items: center; gap: 12px } .filters { margin-top: 14px; flex-wrap: wrap } .filters input { width: 260px } h2 { margin: 0; font-size: 20px }
    .grid { flex: 1; min-height: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(186px, 1fr)); gap: 16px; align-content: start; padding: 16px 8px 20px 2px }
    article { min-width: 0; padding: 10px; border: 1px solid var(--line); border-radius: 14px; background: var(--panel); display: flex; flex-direction: column; gap: 5px } article:hover { border-color: light-dark(#b0b0b0, #555) } article.new { border-color: var(--accent) } article p { font-size: 12px }
    .pic { display: grid; height: 200px; padding: 8px; border-radius: 9px; background: light-dark(#f1f1f1, #1a1a1a) } .pic app-thumb { min-height: 0; min-width: 0 } .name { font-weight: 500; color: inherit; text-decoration: none } .tools { display: flex; justify-content: space-between }
    h3 { margin: 16px 0 4px } ul { margin: 0 0 8px; padding-left: 20px; overflow-wrap: anywhere; max-height: 180px; overflow: auto }
  `,
})
export class ThemeLibrary {
  private readonly state = inject(AppState);
  private readonly groups = inject(Groups);
  private readonly router = inject(Router);
  protected readonly acts = viewChild.required(ThemeActions);
  protected readonly query = signal('');
  protected readonly size = signal('');
  protected readonly orient = signal('');
  protected readonly busy = signal(false);
  protected readonly report = signal<ThemeImport | null>(null);
  protected readonly fresh = signal(new Set<string>());
  protected readonly actions = signal<MenuItem[]>([]);
  protected readonly importWays: MenuItem[] = [
    { label: 'Arquivo compactado (.zip)', icon: 'pi pi-file-import', command: () => void this.bring('zip') },
    { label: 'Pasta do tema', icon: 'pi pi-folder-open', command: () => void this.bring('folder') },
  ];
  protected readonly orients = [{ value: '', label: 'Em pé e deitados' }, { value: 'portrait', label: 'Em pé' }, { value: 'landscape', label: 'Deitados' }];
  protected readonly sizes = computed(() => [{ value: '', label: 'Todos os tamanhos' }, { value: 'fit', label: `Do meu display (${this.state.displaySizes().join(', ')})` },
    ...[...new Set(this.state.themes().map((t) => t.size))].sort((a, b) => parseFloat(a) - parseFloat(b)).map((v) => ({ value: v, label: v }))]);
  protected readonly shown = computed(() => {
    const q = this.query().trim().toLowerCase(), size = this.size(), way = this.orient(), fit = this.state.displaySizes(), fresh = this.fresh();
    const list = this.state.themes().filter((t) => (!size || (size === 'fit' ? fit.includes(t.size) : t.size === size)) && (!way || t.orientation === way) && (!q || `${t.name} ${t.author}`.toLowerCase().includes(q)));
    // Os recém-importados vêm primeiro, para não se perderem entre dezenas.
    return fresh.size ? [...list.filter((t) => fresh.has(t.name)), ...list.filter((t) => !fresh.has(t.name))] : list;
  });
  protected community(): void { void invoke('system:openExternal', COMMUNITY); }
  protected open(name: string): void { this.report.set(null); void this.router.navigate(['/temas', name]); }
  protected more(t: string): void {
    const homes = this.groups.all().filter((g) => g.kind === 'panels');
    this.actions.set([
      ...this.acts().items(t), { separator: true },
      ...homes.map((g) => { const has = g.items.some((i) => i.theme === t); return { label: has ? `Já está em ${g.name}` : `Pôr no grupo ${g.name}`, icon: has ? 'pi pi-check' : 'pi pi-plus', disabled: has, command: () => void this.groups.addThemes(g.id, [t]).then(() => this.state.notify(`${t} foi para ${g.name}`)) }; }),
      { separator: true }, this.acts().removeItem(t),
    ]);
  }
  protected async bring(from: 'zip' | 'folder'): Promise<void> {
    this.busy.set(true);
    const r = await this.state.attempt(() => invoke('themes:import', from));
    this.busy.set(false);
    if (!r) return;
    if (r.added.length) { this.fresh.set(new Set(r.added)); this.query.set(''); this.size.set(''); this.orient.set(''); }
    this.report.set(r);
  }
}
