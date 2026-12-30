import { computed, inject, Injectable, linkedSignal, signal } from '@angular/core';
import { MessageService } from 'primeng/api';
import { describeSensor, marketSource } from '@shared/catalog';
import { sizeFromTheme, themeSizesFor } from '@shared/models';
import { NO_UPDATE, RELEASES, type UpdateState } from '@shared/updates';
import type { AppSettings, ConfigData, DisplayStatus, SystemInfo, ThemeInfo } from '@shared/types';
import { invoke, listen } from './desktop';

const STOPPED: DisplayStatus = { state: 'stopped', message: 'Parado', mock: true, revision: 'A', width: 320, height: 480, frames: 0, bytes: 0, lastMs: 0 };

/** Estado comum do app. Tudo em signals: quem lê é atualizado sozinho. */
@Injectable({ providedIn: 'root' })
export class AppState {
  private readonly messages = inject(MessageService);
  readonly config = signal<ConfigData>(null!);
  readonly settings = signal<AppSettings>(null!);
  readonly themes = signal<ThemeInfo[]>([]);
  readonly info = signal<SystemInfo>({ platform: '', locale: 'pt-BR', version: '', ports: [], interfaces: [], fans: [], autoFan: null });
  readonly update = signal<UpdateState>(NO_UPDATE);
  readonly status = signal<DisplayStatus>(STOPPED);
  /** Muda quando uma tela é gravada, para as miniaturas recarregarem. */
  readonly themeChange = signal<{ name: string; n: number }>({ name: '', n: 0 });
  readonly settingsOpen = signal(false);
  readonly settingsTab = signal('geral');

  /** Rascunho do config.yaml: os campos mexem aqui e só vão para o arquivo em "Salvar". */
  readonly draft = linkedSignal<ConfigData>(() => structuredClone(this.config()));
  readonly changed = computed(() => JSON.stringify(this.draft()) !== JSON.stringify(this.config()));
  readonly currentTheme = computed(() => this.themes().find((t) => t.name === this.config().config.THEME));

  /** Tamanhos de tela que servem no display escolhido nas configurações. */
  readonly displaySizes = computed(() => themeSizesFor(sizeFromTheme(this.currentTheme()?.size ?? '3.5"', this.config().display.REVISION)));

  async load(): Promise<void> {
    const [config, settings, themes, status] = await Promise.all([invoke('config:get'), invoke('settings:get'), invoke('themes:list'), invoke('display:status')]);
    this.applySettings(settings);
    this.config.set(config);
    this.themes.set(themes);
    this.status.set(status);
    void this.refreshInfo();
    void invoke('updates:state').then((u) => this.update.set(u));
    listen('updates:changed', (u) => {
      const old = this.update();
      this.update.set(u);
      if (u.step !== old.step && u.step === 'ready') this.notify(`Versão ${u.version} baixada. Use o botão na barra de status para atualizar.`, 'info');
    });
    listen('config:changed', (c) => this.config.set(c));
    listen('settings:changed', (s) => this.applySettings(s));
    listen('display:changed', (s) => this.status.set(s));
    listen('themes:changed', async (name) => { this.themes.set(await invoke('themes:list')); this.themeChange.update((c) => ({ name, n: c.n + 1 })); });
    listen('menu:command', (c) => { if (c === 'settings') this.settingsOpen.set(true); });
  }
  private applySettings(s: AppSettings): void {
    for (const a of s.market) describeSensor(marketSource(a.kind, a.symbol, a.currency, '').slice(0, -1), { label: a.ticker.toUpperCase() });
    for (const c of s.customSensors) describeSensor(`CUSTOM.${c.id}`, { label: c.label, max: c.max, format: 'text' });
    this.settings.set(s);
  }
  async refreshInfo(): Promise<void> { this.info.set(await invoke('system:info')); }
  setDraft<S extends 'config' | 'display', K extends keyof ConfigData[S]>(section: S, key: K, value: ConfigData[S][K]): void {
    this.draft.update((d) => ({ ...d, [section]: { ...d[section], [key]: value } }));
  }
  async saveDraft(): Promise<boolean> {
    const ok = await this.attempt(() => invoke('config:save', this.draft()));
    if (ok) this.notify('Configurações salvas');
    return !!ok;
  }
  discardDraft(): void { this.draft.set(structuredClone(this.config())); }
  async saveSettings(patch: Partial<AppSettings>): Promise<void> { await this.attempt(() => invoke('settings:save', patch)); }
  async useTheme(name: string): Promise<void> { await this.attempt(() => invoke('config:save', { config: { THEME: name } })); }
  async startDisplay(): Promise<void> { await this.attempt(() => invoke('display:start')); }
  async stopDisplay(): Promise<void> { await this.attempt(() => invoke('display:stop')); }
  async checkUpdate(): Promise<void> { await this.attempt(() => invoke('updates:check')); }
  openReleases(): void { void invoke('system:openExternal', RELEASES); }
  openSettings(tab = 'geral'): void { this.settingsTab.set(tab); this.settingsOpen.set(true); }

  notify(text: string, severity: 'success' | 'info' | 'warn' | 'error' = 'success'): void {
    this.messages.add({ severity, summary: text, life: severity === 'error' ? 7000 : 2800 });
  }
  /** Executa e, se falhar, explica em vez de travar. */
  async attempt<T>(fn: () => Promise<T>): Promise<T | null> {
    try { return await fn(); } catch (e) { this.notify((e as Error).message, 'error'); return null; }
  }
}
