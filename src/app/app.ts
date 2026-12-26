import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ConfirmDialog } from 'primeng/confirmdialog';
import { Dialog } from 'primeng/dialog';
import { Toast } from 'primeng/toast';
import { Tooltip } from 'primeng/tooltip';
import type { Appearance } from '@shared/types';
import { AppState } from './core/app-state';
import { invoke } from './core/desktop';
import { Unsaved } from './core/unsaved';
import { FEATURES } from './features/registry';
import { SettingsPanel } from './features/settings/settings-panel';
import { UnsavedDialog } from './shared/unsaved-dialog';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ConfirmDialog, Dialog, RouterLink, RouterLinkActive, RouterOutlet, SettingsPanel, Toast, Tooltip, UnsavedDialog],
  template: `
    @if (!standalone) {
      <header>
        <strong class="brand"><i class="pi pi-desktop" aria-hidden="true"></i> TURZX Studio</strong>
        <nav aria-label="Menu principal">
          @for (f of menu; track f.path) {
            <a [routerLink]="'/' + f.path" routerLinkActive="on" ariaCurrentWhenActive="page"><i class="pi" [class]="f.icon" aria-hidden="true"></i> {{ f.label }}</a>
          }
          <button type="button" (click)="state.openSettings()"><i class="pi pi-cog" aria-hidden="true"></i> Configurações</button>
        </nav>
        <span class="grow"></span>
        <button type="button" class="status" [class]="state.status().state" (click)="state.openSettings('display')" pTooltip="Ajustes do display" tooltipPosition="bottom">
          <i></i><span role="status">{{ state.status().state === 'stopped' ? 'Display desligado' : state.status().message }}</span>@if (state.settings().mock) { <em>simulado</em> }
        </button>
        <button type="button" class="look" (click)="nextLook()" [pTooltip]="look().tip" tooltipPosition="bottom" [attr.aria-label]="look().tip">
          <i class="pi" [class]="look().icon" aria-hidden="true"></i> {{ look().label }}
        </button>
      </header>
    }
    <main><router-outlet /></main>
    <p-dialog header="Configurações" [visible]="state.settingsOpen()" (visibleChange)="$event || closeSettings()" [modal]="true" [dismissableMask]="true"
      [draggable]="false" [style]="{ width: '920px', height: '86vh', maxWidth: '96vw' }" [contentStyle]="{ flex: '1', display: 'flex', minHeight: '0', padding: '0' }">
      @if (state.settingsOpen()) { <app-settings-panel (closed)="state.settingsOpen.set(false)" (detach)="detach()" /> }
    </p-dialog>
    <app-unsaved-dialog />
    <p-toast position="bottom-right" />
    <p-confirmdialog [style]="{ width: '460px' }" />
  `,
  styles: `
    header { display: flex; align-items: center; gap: 14px; height: 48px; padding: 0 14px; border-bottom: 1px solid var(--line); background: var(--panel); flex: none; }
    .brand { font-weight: 600; white-space: nowrap; } .brand i { color: var(--accent); margin-right: 4px; }
    nav { display: flex; gap: 2px; }
    nav a, nav button, .look { display: inline-flex; align-items: center; gap: 7px; height: 34px; padding: 0 12px; border: 0; border-radius: 6px; background: none; color: var(--text); text-decoration: none; cursor: pointer; white-space: nowrap; }
    nav a:hover, nav button:hover, .look:hover { background: light-dark(#eee, #333); }
    nav a.on { background: light-dark(#e3effa, #17394b); color: var(--accent); }
    .status em { font-style: normal; font-size: 11px; padding: 1px 8px; border-radius: 10px; border: 1px solid var(--line); }
    .status { border: 0; background: none; cursor: pointer; display: flex; align-items: center; gap: 7px; color: var(--muted); white-space: nowrap; max-width: 380px; overflow: hidden; text-overflow: ellipsis; }
    .status i { width: 9px; height: 9px; border-radius: 50%; background: var(--muted); flex: none; }
    .status.running i { background: var(--good); } .status.connecting i { background: var(--warn); } .status.error i { background: var(--bad); }
    main { flex: 1; min-height: 0; display: flex; }
  `,
})
export class App {
  protected readonly state = inject(AppState);
  private readonly unsaved = inject(Unsaved);
  protected readonly menu = FEATURES.filter((f) => f.menu);
  protected readonly standalone = location.hash.includes('configuracoes');
  private static readonly LOOKS: Record<Appearance, { label: string; icon: string; next: Appearance; tip: string }> = {
    auto: { label: 'Auto', icon: 'pi-sparkles', next: 'light', tip: 'Aparência: segue o sistema. Clique para clara.' },
    light: { label: 'Claro', icon: 'pi-sun', next: 'dark', tip: 'Aparência: clara. Clique para escura.' },
    dark: { label: 'Escuro', icon: 'pi-moon', next: 'auto', tip: 'Aparência: escura. Clique para seguir o sistema.' },
  };
  protected readonly look = computed(() => App.LOOKS[this.state.settings().appearance]);
  protected nextLook(): void { void this.state.saveSettings({ appearance: this.look().next }); }
  /** Fecha a janela de configurações; se a pessoa preferir continuar, ela volta na mesma aba. */
  protected async closeSettings(): Promise<boolean> {
    this.state.settingsOpen.set(false);
    const ok = await this.unsaved.settle(this.unsaved.settings);
    if (!ok) this.state.settingsOpen.set(true);
    return ok;
  }
  protected async detach(): Promise<void> { if (await this.closeSettings()) void invoke('window:settings'); }
}
