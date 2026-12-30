import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Dialog } from 'primeng/dialog';
import { Toast } from 'primeng/toast';
import { Tooltip } from 'primeng/tooltip';
import { AppState } from './core/app-state';
import { invoke } from './core/desktop';
import { Logs } from './core/logs';
import { Unsaved } from './core/unsaved';
import { FEATURES } from './features/registry';
import { SettingsPanel } from './features/settings/settings-panel';
import { LogPanel } from './shared/log-panel';
import { Logo } from './shared/logo';
import { StatusBar } from './shared/status-bar';
import { UnsavedDialog } from './shared/unsaved-dialog';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ConfirmDialog, Dialog, LogPanel, Logo, RouterLink, RouterLinkActive, RouterOutlet, SettingsPanel, StatusBar, Toast, Tooltip, UnsavedDialog],
  host: { '(document:keydown.f12)': '$event.preventDefault(); standalone || logs.toggle()', '[style.--dock]': "logs.open() && !standalone ? logs.height() + 'px' : '0px'" },
  template: `
    @if (!standalone) {
      <header>
        <strong class="brand"><app-logo />TURZX Studio</strong>
        <nav aria-label="Menu principal">
          @for (f of menu; track f.path) {
            <a [routerLink]="'/' + f.path" routerLinkActive="on" ariaCurrentWhenActive="page"><i class="pi" [class]="f.icon" aria-hidden="true"></i> {{ f.label }}</a>
          }
        </nav>
        <span class="grow"></span>
        <button type="button" class="cog" [class.on]="state.settingsOpen()" aria-label="Configurações" aria-haspopup="dialog" pTooltip="Configurações" tooltipPosition="left" (click)="state.openSettings()"><i class="pi pi-cog" aria-hidden="true"></i></button>
      </header>
    }
    <main><router-outlet /></main>
    @if (!standalone) {
      @if (logs.open()) { <app-log-panel /> }
      <app-status-bar />
    }
    <p-dialog header="Configurações" [visible]="state.settingsOpen()" (visibleChange)="$event || closeSettings()" [modal]="true" [dismissableMask]="true"
      [draggable]="false" [style]="{ width: '1000px', height: '86vh', maxWidth: '96vw' }" [contentStyle]="{ flex: '1', display: 'flex', minHeight: '0', padding: '0' }">
      @if (state.settingsOpen()) { <app-settings-panel (closed)="state.settingsOpen.set(false)" (detach)="detach()" /> }
    </p-dialog>
    <app-unsaved-dialog />
    <p-toast position="bottom-right" />
    <p-confirmdialog [style]="{ width: '460px' }" />
  `,
  styles: `
    header { display: flex; align-items: center; gap: 14px; height: 48px; padding: 0 14px; border-bottom: 1px solid var(--line); background: var(--panel); flex: none; }
    .brand { display: flex; align-items: center; gap: 9px; line-height: 1; font-weight: 600; white-space: nowrap; } .brand app-logo { height: 22px; }
    nav { display: flex; gap: 2px; }
    nav a { display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 12px; border: 0; border-radius: 6px; background: none; color: var(--text); text-decoration: none; cursor: pointer; white-space: nowrap; }
    nav a:hover, .cog:hover { background: light-dark(#eee, #333); }
    .cog { display: grid; place-items: center; width: 34px; height: 34px; padding: 0; border: 0; border-radius: 6px; background: none; color: var(--text); cursor: pointer; } .cog i { font-size: 17px; }
    nav a.on, .cog.on { background: light-dark(#e3effa, #17394b); color: var(--accent); }
    main { flex: 1; min-height: 0; display: flex; }
  `,
})
export class App {
  protected readonly state = inject(AppState);
  protected readonly logs = inject(Logs);
  private readonly unsaved = inject(Unsaved);
  protected readonly menu = FEATURES.filter((f) => f.menu);
  protected readonly standalone = location.hash.includes('configuracoes');
  /** Fecha a janela de configurações; se a pessoa preferir continuar, ela volta na mesma aba. */
  protected async closeSettings(): Promise<boolean> {
    this.state.settingsOpen.set(false);
    const ok = await this.unsaved.settle(this.unsaved.settings);
    if (!ok) this.state.settingsOpen.set(true);
    return ok;
  }
  protected async detach(): Promise<void> { if (await this.closeSettings()) void invoke('window:settings'); }
}
