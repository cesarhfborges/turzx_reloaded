import { computed, inject, Injectable, signal } from '@angular/core';
import { LEVELS, type LogEntry, type LogLevel, mergeLogs } from '@shared/logs';
import { AppState } from './app-state';
import { invoke, listen } from './desktop';

const HEIGHT = 'logs:altura', SHOWN = 'logs:niveis', NORMAL = 260;
export const LEAST_HEIGHT = 140;

/** Registros do app e o painel que os mostra. Altura e níveis ficam guardados neste computador. */
@Injectable({ providedIn: 'root' })
export class Logs {
  private readonly state = inject(AppState);
  readonly entries = signal<LogEntry[]>([]);
  readonly open = signal(false);
  readonly height = signal(Number(localStorage.getItem(HEIGHT)) || NORMAL);
  /** "Detalhes" começa escondido, como no navegador. */
  readonly levels = signal<LogLevel[]>(this.saved());
  readonly counts = computed(() => {
    const n: Record<LogLevel, number> = { error: 0, warn: 0, info: 0, debug: 0 };
    for (const e of this.entries()) n[e.level] += e.count;
    return n;
  });

  constructor() {
    listen('logs:added', (l) => this.entries.update((old) => mergeLogs(old, l)));
    listen('logs:cleared', () => this.entries.set([]));
    void invoke('logs:list').then((l) => this.entries.update((now) => mergeLogs(l, now)));
  }
  private saved(): LogLevel[] {
    try { const v = JSON.parse(localStorage.getItem(SHOWN) ?? ''); if (Array.isArray(v)) return LEVELS.map((l) => l.id).filter((l) => v.includes(l)); } catch { /* primeira vez */ }
    return ['error', 'warn', 'info'];
  }
  toggle(): void { this.open.update((o) => !o); }
  toggleLevel(l: LogLevel): void {
    this.levels.update((now) => (now.includes(l) ? now.filter((x) => x !== l) : [...now, l]));
    localStorage.setItem(SHOWN, JSON.stringify(this.levels()));
  }
  /** Sem valor, volta à altura padrão. */
  resize(to = NORMAL): void {
    this.height.set(Math.round(Math.max(LEAST_HEIGHT, Math.min(innerHeight * 0.65, to))));
    localStorage.setItem(HEIGHT, String(this.height()));
  }
  async clear(): Promise<void> { await this.state.attempt(() => invoke('logs:clear')); }
  async save(): Promise<void> {
    const file = await this.state.attempt(() => invoke('logs:save'));
    if (file) this.state.notify(`Logs salvos em ${file}`);
  }
}
