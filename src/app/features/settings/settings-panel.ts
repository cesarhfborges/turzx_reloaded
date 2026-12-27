import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { Button } from 'primeng/button';
import { Tab, TabList, TabPanel, TabPanels, Tabs } from 'primeng/tabs';
import { AppState } from '../../core/app-state';
import { DisplayForm, GeneralForm, MonitorForm, WeatherForm } from './config-forms';
import { MarketForm } from './market-form';
import { MultimediaForm } from './multimedia-form';
import { SensorsForm } from './sensors-form';

@Component({
  selector: 'app-settings-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, DisplayForm, GeneralForm, MarketForm, MonitorForm, MultimediaForm, SensorsForm, Tab, TabList, TabPanel, TabPanels, Tabs, WeatherForm],
  template: `
    <p-tabs [value]="state.settingsTab()" (valueChange)="state.settingsTab.set('' + $event)" [lazy]="true" [scrollable]="true">
      <p-tablist>
        @for (t of tabs; track t.id) { <p-tab [value]="t.id"><i class="pi" [class]="t.icon" aria-hidden="true"></i> {{ t.label }}</p-tab> }
      </p-tablist>
      <p-tabpanels>
        <p-tabpanel value="display"><app-display-form /></p-tabpanel>
        <p-tabpanel value="monitor"><app-monitor-form /></p-tabpanel>
        <p-tabpanel value="sensores"><app-sensors-form /></p-tabpanel>
        <p-tabpanel value="multimidia"><app-multimedia-form /></p-tabpanel>
        <p-tabpanel value="mercado"><app-market-form /></p-tabpanel>
        <p-tabpanel value="clima"><app-weather-form /></p-tabpanel>
        <p-tabpanel value="geral"><app-general-form /></p-tabpanel>
      </p-tabpanels>
    </p-tabs>
    <footer>
      @if (!page()) { <p-button label="Abrir em outra janela" icon="pi pi-external-link" [text]="true" severity="secondary" (onClick)="detach.emit()" /> }
      <span class="grow"></span>
      @if (state.changed()) { <span class="muted">Há mudanças não salvas</span> <p-button label="Descartar" icon="pi pi-times" severity="secondary" [outlined]="true" (onClick)="state.discardDraft()" /> }
      <p-button label="Salvar configurações" [disabled]="!state.changed()" (onClick)="save()" />
    </footer>
  `,
  styles: `
    :host { flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; }
    p-tabs { flex: 1; min-height: 0; display: flex; flex-direction: column; } p-tabpanels { flex: 1; overflow: auto; min-height: 0; }
    footer { display: flex; align-items: center; gap: 12px; padding: 12px 18px; border-top: 1px solid var(--line); }
  `,
})
export class SettingsPanel {
  protected readonly state = inject(AppState);
  readonly page = input(false);
  readonly closed = output<void>();
  readonly detach = output<void>();
  protected readonly tabs = [
    { id: 'geral', label: 'Geral', icon: 'pi-sliders-h' }, { id: 'display', label: 'Display', icon: 'pi-desktop' },
    { id: 'monitor', label: 'Monitor do sistema', icon: 'pi-chart-bar' }, { id: 'sensores', label: 'Sensores', icon: 'pi-microchip' },
    { id: 'multimidia', label: 'Multimídia', icon: 'pi-headphones' }, { id: 'mercado', label: 'Cripto e ações', icon: 'pi-bitcoin' }, { id: 'clima', label: 'Clima e ping', icon: 'pi-cloud' },
  ];
  protected async save(): Promise<void> { if (await this.state.saveDraft()) this.closed.emit(); }
}
