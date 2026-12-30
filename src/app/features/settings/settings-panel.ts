import { ChangeDetectionStrategy, Component, ElementRef, inject, input, linkedSignal, output } from '@angular/core';
import { Button } from 'primeng/button';
import { AppState } from '../../core/app-state';
import { AboutForm } from './about-form';
import { DisplayForm, GeneralForm, MonitorForm, WeatherForm } from './config-forms';
import { MarketForm } from './market-form';
import { MultimediaForm } from './multimedia-form';
import { SensorsForm } from './sensors-form';

/** Assuntos à esquerda, conteúdo à direita. */
@Component({
  selector: 'app-settings-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AboutForm, Button, DisplayForm, GeneralForm, MarketForm, MonitorForm, MultimediaForm, SensorsForm, WeatherForm],
  template: `
    <div class="body">
      <div class="tabs" role="tablist" aria-label="Assuntos" aria-orientation="vertical" (keydown)="move($event)">
        @for (t of tabs; track t.id) {
          <button type="button" role="tab" [id]="'tab-' + t.id" [class.on]="t.id === state.settingsTab()" [attr.aria-selected]="t.id === state.settingsTab()" [attr.aria-controls]="'panel-' + t.id" [attr.tabindex]="t.id === state.settingsTab() ? 0 : -1" (click)="state.settingsTab.set(t.id)"><i class="pi" [class]="t.icon" aria-hidden="true"></i>{{ t.label }}</button>
        }
      </div>
      @for (id of seen(); track id) {
        <div class="panel scroll" role="tabpanel" [id]="'panel-' + id" [attr.aria-labelledby]="'tab-' + id" [hidden]="id !== state.settingsTab()">
          @switch (id) {
            @case ('geral') { <app-general-form /> }
            @case ('display') { <app-display-form /> }
            @case ('monitor') { <app-monitor-form /> }
            @case ('sensores') { <app-sensors-form /> }
            @case ('multimidia') { <app-multimedia-form /> }
            @case ('mercado') { <app-market-form /> }
            @case ('clima') { <app-weather-form /> }
            @case ('sobre') { <app-about-form /> }
          }
        </div>
      }
    </div>
    <footer>
      @if (!page()) { <p-button label="Abrir em outra janela" icon="pi pi-external-link" [text]="true" severity="secondary" (onClick)="detach.emit()" /> }
      <span class="grow"></span>
      @if (state.changed()) { <span class="muted">Há mudanças não salvas</span> <p-button label="Descartar" icon="pi pi-times" severity="secondary" [outlined]="true" (onClick)="state.discardDraft()" /> }
      <p-button label="Salvar configurações" [disabled]="!state.changed()" (onClick)="save()" />
    </footer>
  `,
  styles: `
    :host { flex: 1; min-height: 0; min-width: 0; display: flex; flex-direction: column; }
    .body { flex: 1; min-height: 0; display: flex; border-top: 1px solid var(--line); }
    .tabs { flex: none; width: 208px; display: flex; flex-direction: column; gap: 2px; padding: 12px 10px; overflow: auto; border-right: 1px solid var(--line); }
    .tabs button { display: flex; align-items: center; gap: 12px; flex: none; height: 38px; padding: 0 12px; border: 0; border-radius: 8px; background: none; color: inherit; text-align: left; white-space: nowrap; cursor: pointer; }
    .tabs button:hover { background: light-dark(#eee, #333); } .tabs button.on { background: light-dark(#e3effa, #17394b); color: var(--accent); font-weight: 600; } .tabs i { color: var(--muted); } .tabs .on i { color: inherit; }
    .panel { flex: 1; min-width: 0; padding: 18px 22px; } .panel[hidden] { display: none; }
    footer { display: flex; align-items: center; gap: 12px; padding: 12px 18px; border-top: 1px solid var(--line); }
  `,
})
export class SettingsPanel {
  protected readonly state = inject(AppState);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly page = input(false);
  readonly closed = output<void>();
  readonly detach = output<void>();
  protected readonly tabs = [
    { id: 'geral', label: 'Geral', icon: 'pi-sliders-h' }, { id: 'display', label: 'Display', icon: 'pi-desktop' },
    { id: 'monitor', label: 'Monitor do sistema', icon: 'pi-chart-bar' }, { id: 'sensores', label: 'Sensores', icon: 'pi-microchip' },
    { id: 'multimidia', label: 'Multimídia', icon: 'pi-headphones' }, { id: 'mercado', label: 'Cripto e ações', icon: 'pi-bitcoin' }, { id: 'clima', label: 'Clima e ping', icon: 'pi-cloud' },
    { id: 'sobre', label: 'Sobre', icon: 'pi-info-circle' },
  ];
  /** Um assunto só é montado quando a pessoa abre, e daí em diante guarda onde ela parou. */
  protected readonly seen = linkedSignal<string, string[]>({ source: () => this.state.settingsTab(), computation: (id, old) => (old?.value.includes(id) ? old.value : [...(old?.value ?? []), id]) });
  protected move(e: KeyboardEvent): void {
    const n = this.tabs.length, at = this.tabs.findIndex((t) => t.id === this.state.settingsTab());
    const to = { ArrowDown: (at + 1) % n, ArrowUp: (at - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    this.state.settingsTab.set(this.tabs[to].id);
    this.host.nativeElement.querySelector<HTMLElement>(`#tab-${this.tabs[to].id}`)?.focus();
  }
  protected async save(): Promise<void> { if (await this.state.saveDraft()) this.closed.emit(); }
}
