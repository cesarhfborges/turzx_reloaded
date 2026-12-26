import { ChangeDetectionStrategy, Component } from '@angular/core';
import { SettingsPanel } from './settings-panel';

/** As mesmas configurações, em janela própria. */
@Component({
  selector: 'app-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SettingsPanel],
  template: `<app-settings-panel [page]="true" />`,
  styles: `:host { display: flex; min-height: 0 }`,
})
export class SettingsPage {}
