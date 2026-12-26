import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputNumber } from 'primeng/inputnumber';
import { SelectButton } from 'primeng/selectbutton';
import type { ScreenGroup } from '@shared/types';
import { Groups } from '../core/groups';

/** Como o grupo aparece: tocando em sequência, com X segundos por tela, ou uma tela só. */
@Component({
  selector: 'app-play-mode',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, InputNumber, SelectButton],
  template: `
    <p-selectbutton [options]="modes" optionLabel="label" optionValue="value" [allowEmpty]="false" [ngModel]="group().play" (ngModelChange)="groups.update(group().id, { play: $event })" ariaLabel="Como o grupo aparece">
      <ng-template #item let-o><i class="pi" [class]="o.icon" aria-hidden="true"></i> {{ o.label }}</ng-template>
    </p-selectbutton>
    @if (group().play === 'rotate') {
      <label [for]="'sec-' + group().id">Trocar a cada</label>
      <p-inputnumber [inputId]="'sec-' + group().id" [showButtons]="true" buttonLayout="horizontal" [min]="1" [max]="86400" [useGrouping]="false" suffix=" s" [ngModel]="group().seconds" (ngModelChange)="$event && groups.update(group().id, { seconds: $event })">
        <ng-template #incrementbuttonicon><i class="pi pi-plus"></i></ng-template><ng-template #decrementbuttonicon><i class="pi pi-minus"></i></ng-template>
      </p-inputnumber>
    }
  `,
  styles: `:host { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px } :host ::ng-deep p-inputnumber input { width: 78px; text-align: center }`,
})
export class PlayMode {
  protected readonly groups = inject(Groups);
  readonly group = input.required<ScreenGroup>();
  protected readonly modes = [{ value: 'rotate', label: 'Tocar em sequência', icon: 'pi-play' }, { value: 'fixed', label: 'Individual', icon: 'pi-stop' }];
}
