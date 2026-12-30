import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Tooltip } from 'primeng/tooltip';
import type { Appearance } from '@shared/types';
import { AppState } from '../core/app-state';
import { Balloons } from '../core/balloons';
import { Groups } from '../core/groups';
import { invoke } from '../core/desktop';
import { Logs } from '../core/logs';
import { Player } from '../core/player';
import { Unsaved } from '../core/unsaved';

const LOOKS: Record<Appearance, { label: string; icon: string; next: Appearance; tip: string }> = {
  auto: { label: 'Auto', icon: 'pi-sparkles', next: 'light', tip: 'Aparência: segue o sistema. Clique para clara.' },
  light: { label: 'Claro', icon: 'pi-sun', next: 'dark', tip: 'Aparência: clara. Clique para escura.' },
  dark: { label: 'Escuro', icon: 'pi-moon', next: 'auto', tip: 'Aparência: escura. Clique para seguir o sistema.' },
};
const SOURCES = { live: 'Dados reais', static: 'Dados de exemplo', random: 'Dados aleatórios' };
const SYSTEMS: Record<string, string> = { linux: 'Linux', win32: 'Windows', darwin: 'macOS' };

/** Rodapé do app. À esquerda, o display e o que está no ar; à direita, o resto. O que tem ajuste próprio leva até ele. */
@Component({
  selector: 'app-status-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, Tooltip],
  host: { role: 'contentinfo', 'aria-label': 'Barra de status' },
  template: `
    <div class="bar">
      <button type="button" class="display" [class]="state.status().state" (click)="state.openSettings('display')" pTooltip="Ajustes do display" tooltipPosition="top">
        <i class="dot"></i><span class="ellipsis" role="status">{{ display() }}</span>@if (state.settings().mock) { <em>simulado</em> }
      </button>
      <span class="low" pTooltip="Tamanho do display escolhido" tooltipPosition="top">{{ size() }}</span>
      @if (state.status().state === 'running') { <span class="low" pTooltip="Tempo do último envio ao display" tooltipPosition="top">{{ state.status().lastMs }} ms</span> }
      <a class="air" routerLink="/painel" pTooltip="No ar agora. Clique para ver no Painel" tooltipPosition="top"><i class="pi pi-play-circle" aria-hidden="true"></i><span class="ellipsis">{{ air() }}</span></a>
      @if (player.rotating()) { <span class="low">{{ player.paused() ? 'em pausa' : 'troca em ' + player.remaining() + ' s' }}</span> }
      @if (warnings().length) {
        <a class="alert" routerLink="/painel" [pTooltip]="warnings().join('. ')" tooltipPosition="top"><i class="pi pi-exclamation-triangle" aria-hidden="true"></i>{{ warnings().length === 1 ? '1 aviso' : warnings().length + ' avisos' }}</a>
      }
      <span class="grow"></span>
      @if (unsaved.pending().length) { <span class="alert" role="status"><i class="pi pi-pencil" aria-hidden="true"></i>Não salvo</span> }
      <button type="button" class="low" (click)="state.openSettings('monitor')" pTooltip="De onde vêm os números das telas" tooltipPosition="top"><i class="pi pi-chart-line" aria-hidden="true"></i>{{ source() }}</button>
      <a class="low" routerLink="/temas"><i class="pi pi-palette" aria-hidden="true"></i>{{ state.themes().length }} temas</a>
      <button type="button" class="logs" [class.on]="logs.open()" [attr.aria-expanded]="logs.open()" aria-controls="logs" (click)="logs.toggle()" pTooltip="Logs do app (F12)" tooltipPosition="top"><i class="pi pi-code" aria-hidden="true"></i>Logs
        @if (logs.counts().error; as n) { <b [attr.aria-label]="n === 1 ? '1 erro' : n + ' erros'">{{ n > 99 ? '99+' : n }}</b> }</button>
      <button type="button" (click)="nextLook()" [pTooltip]="look().tip" tooltipPosition="top" [attr.aria-label]="look().tip"><i class="pi" [class]="look().icon" aria-hidden="true"></i>{{ look().label }}</button>
      @if (state.update().step === 'ready') { <button type="button" class="new" (click)="install()" [pTooltip]="'Fechar, instalar a versão ' + state.update().version + ' e abrir de novo'" tooltipPosition="left"><i class="pi pi-refresh" aria-hidden="true"></i>Atualizar</button> }
      @if (state.update().step === 'available') { <button type="button" class="new" (click)="state.openReleases()" [pTooltip]="'Versão ' + state.update().version + ' disponível. Clique para baixar'" tooltipPosition="left"><i class="pi pi-download" aria-hidden="true"></i>Nova versão</button> }
      @if (state.update().step === 'downloading') { <span class="low" role="status"><i class="pi pi-download" aria-hidden="true"></i>{{ state.update().percent }}%</span> }
      <button type="button" (click)="state.openSettings('sobre')" [pTooltip]="'TURZX Studio ' + state.info().version + ' no ' + system() + '. Clique para ver as atualizações'" tooltipPosition="left">v{{ state.info().version }}</button>
    </div>
  `,
  styles: `
    :host { container: bar / inline-size; flex: none; }
    .bar { display: flex; align-items: center; gap: 2px; height: 28px; padding: 0 8px; border-top: 1px solid var(--line); background: var(--panel); color: var(--muted); font-size: 12px; white-space: nowrap; }
    .bar > :not(.grow) { display: inline-flex; align-items: center; gap: 6px; height: 22px; padding: 0 8px; border: 0; border-radius: 4px; background: none; color: inherit; font-size: inherit; text-decoration: none; font-variant-numeric: tabular-nums; }
    .bar > button { cursor: pointer; } .bar > button:hover, .bar > a:hover { background: light-dark(#eee, #333); color: var(--text); }
    .bar > .alert { color: var(--warn); } .pi { font-size: 12px; }
    .bar > .logs.on { background: light-dark(#e3effa, #17394b); color: var(--accent); } .bar > .new { color: var(--accent); font-weight: 600; } b { padding: 0 6px; border-radius: 8px; background: var(--bad); color: light-dark(#fff, #000); font-size: 11px; line-height: 15px; font-weight: 600; }
    .display { min-width: 0; max-width: 380px; } .air { min-width: 0; max-width: 300px; }
    em { font-style: normal; font-size: 11px; line-height: 15px; padding: 0 7px; border-radius: 10px; border: 1px solid var(--line); }
    .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--muted); flex: none; }
    .running .dot { background: var(--good); } .connecting .dot { background: var(--warn); } .error .dot { background: var(--bad); }
    @container bar (max-width: 1000px) { .bar > .low { display: none; } }
  `,
})
export class StatusBar {
  protected readonly state = inject(AppState);
  protected readonly logs = inject(Logs);
  protected readonly player = inject(Player);
  protected readonly unsaved = inject(Unsaved);
  private readonly groups = inject(Groups);
  /** O rodapé existe em todas as páginas: é ele que mantém os avisos chegando ao display. */
  protected readonly balloons = inject(Balloons);
  protected readonly display = computed(() => { const s = this.state.status(); return s.state === 'stopped' ? 'Display desligado' : s.message; });
  protected readonly size = computed(() => this.state.displaySizes().join(' / '));
  protected readonly air = computed(() => { const t = this.player.title(), g = this.groups.active().name; return t ? `${g} › ${t}` : `${g}, sem telas`; });
  protected readonly warnings = computed(() => { const e = this.player.error(); return e ? [e, ...this.player.problems()] : this.player.problems(); });
  protected readonly source = computed(() => SOURCES[this.player.mode()]);
  protected readonly system = computed(() => SYSTEMS[this.state.info().platform] ?? this.state.info().platform);
  protected readonly look = computed(() => LOOKS[this.state.settings().appearance]);
  protected async install(): Promise<void> { if (await this.unsaved.settle()) await this.state.attempt(() => invoke('updates:install')); }
  protected nextLook(): void { void this.state.saveSettings({ appearance: this.look().next }); }
}
