import { ChangeDetectionStrategy, Component, inject, linkedSignal } from '@angular/core';
import { Button } from 'primeng/button';
import { Dialog } from 'primeng/dialog';
import { Unsaved } from '../core/unsaved';

@Component({
  selector: 'app-unsaved-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Dialog],
  template: `
    <p-dialog header="Salvar as alterações?" role="alertdialog" [visible]="!!unsaved.question()" (visibleChange)="$event || unsaved.answer('stay')" [modal]="true" [draggable]="false" [style]="{ width: '500px', maxWidth: '96vw' }">
      <p><strong>{{ title() }}</strong> tem alterações que ainda não foram salvas. Se você descartar, elas se perdem.</p>
      <ng-template #footer>
        <p-button label="Descartar" icon="pi pi-trash" severity="danger" [outlined]="true" (onClick)="unsaved.answer('discard')" />
        <span class="grow"></span>
        <p-button label="Continuar editando" severity="secondary" [text]="true" (onClick)="unsaved.answer('stay')" />
        <p-button label="Salvar" icon="pi pi-save" [autofocus]="true" (onClick)="unsaved.answer('save')" />
      </ng-template>
    </p-dialog>
  `,
})
export class UnsavedDialog {
  protected readonly unsaved = inject(Unsaved);
  /** Guarda o último nome, para o texto não mudar enquanto o aviso some. */
  protected readonly title = linkedSignal<string, string>({ source: () => this.unsaved.question()?.title() ?? '', computation: (t, prev) => t || (prev?.value ?? '') });
}
