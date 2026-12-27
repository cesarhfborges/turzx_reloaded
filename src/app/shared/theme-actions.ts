import { ChangeDetectionStrategy, Component, inject, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService, type MenuItem } from 'primeng/api';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { InputText } from 'primeng/inputtext';
import { AppState } from '../core/app-state';
import { invoke } from '../core/desktop';

/** O que se faz com o arquivo de uma tela, igual em Grupos e em Temas: duplicar, renomear, exportar, abrir a pasta e excluir. */
@Component({
  selector: 'app-theme-actions',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Dialog, FormsModule, InputText],
  template: `
    <p-dialog [header]="ask() === 'copy' ? 'Duplicar tela' : 'Renomear tela'" [visible]="!!ask()" (visibleChange)="ask.set('')" [modal]="true" [draggable]="false" [dismissableMask]="true" [style]="{ width: '420px' }">
      <div class="form"><label for="t-name">Nome</label><input pInputText id="t-name" autocomplete="off" [ngModel]="name()" (ngModelChange)="name.set($event)" (keydown.enter)="confirm()" /></div>
      <ng-template #footer><p-button label="Confirmar" [disabled]="!name().trim()" (onClick)="confirm()" /></ng-template>
    </p-dialog>
  `,
})
export class ThemeActions {
  private readonly state = inject(AppState);
  private readonly confirmer = inject(ConfirmationService);
  /** Nome da cópia que acabou de ser criada. */
  readonly copied = output<string>();
  protected readonly ask = signal<'' | 'copy' | 'rename'>('');
  protected readonly name = signal('');
  private theme = '';

  items(theme: string): MenuItem[] {
    return [
      { label: 'Duplicar', icon: 'pi pi-clone', command: () => this.start('copy', theme) }, { label: 'Renomear', icon: 'pi pi-tag', command: () => this.start('rename', theme) },
      { label: 'Exportar', icon: 'pi pi-upload', command: () => void this.export(theme) },
      { label: 'Abrir a pasta', icon: 'pi pi-folder-open', command: () => void invoke('themes:openFolder', theme) },
    ];
  }
  trashItem(theme: string): MenuItem { return { label: 'Mover para a lixeira', icon: 'pi pi-trash', disabled: theme === this.state.config().config.THEME, command: () => this.trash(theme) }; }
  async export(theme: string): Promise<void> {
    const r = await this.state.attempt(() => invoke('themes:export', theme));
    if (r) this.state.notify(`Exportado: ${r.file}${r.extras ? '. O programa original abre este tema, mas ignora os itens e unidades que só existem aqui.' : ''}`, r.extras ? 'info' : 'success');
  }
  private start(kind: 'copy' | 'rename', theme: string): void { this.theme = theme; this.name.set(kind === 'copy' ? `${theme} (cópia)` : theme); this.ask.set(kind); }
  protected async confirm(): Promise<void> {
    const name = this.name().trim(), kind = this.ask();
    if (!name || !kind) return;
    const made = await this.state.attempt(() => invoke(kind === 'copy' ? 'themes:duplicate' : 'themes:rename', this.theme, name));
    if (!made) return;
    this.ask.set('');
    if (kind === 'copy') this.copied.emit(made);
  }
  private trash(t: string): void {
    this.confirmer.confirm({
      header: 'Mover para a lixeira?', icon: 'pi pi-trash', message: `A tela "${t}" sai de todos os grupos e vai para a lixeira do sistema. Dá para recuperá-la por lá.`,
      accept: () => void this.state.attempt(() => invoke('themes:remove', t)),
    });
  }
}
