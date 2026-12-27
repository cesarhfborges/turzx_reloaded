import { computed, inject, Injectable, signal } from '@angular/core';
import { type Access, type Multimedia, type MusicState, type Notice, SILENCE } from '@shared/multimedia';
import { AppState } from './app-state';
import { invoke, listen } from './desktop';

export type Allowed = 'music' | 'notices';

/** Música, volume e avisos do computador, já com as permissões. */
@Injectable({ providedIn: 'root' })
export class MultimediaState {
  private readonly state = inject(AppState);
  readonly config = computed(() => this.state.settings().multimedia);
  readonly music = signal<MusicState>(SILENCE);
  readonly noticesAccess = signal<Access>({ state: 'off', message: '' });
  /** Os mais novos primeiro. Só na memória. */
  readonly recent = signal<Notice[]>([]);
  constructor() {
    listen('music:changed', (s) => this.music.set(s));
    listen('notices:access', (a) => { this.noticesAccess.set(a); if (a.state === 'off') this.recent.set([]); });
    listen('notice', (n) => this.recent.update((l) => [n, ...l.filter((x) => x.id !== n.id)].slice(0, 20)));
    void invoke('music:state').then((s) => this.music.set(s));
    void invoke('notices:state').then((s) => { this.noticesAccess.set(s.access); this.recent.set(s.recent); });
  }
  access(what: Allowed): Access { return what === 'music' ? this.music().access : this.noticesAccess(); }
  save(p: Partial<Multimedia>): Promise<void> { return this.state.saveSettings({ multimedia: { ...this.config(), ...p } }); }
  allow(what: Allowed, on: boolean): Promise<void> { return this.save({ [what]: on }); }
  ignored(app: string): boolean { return this.config().ignore.some((a) => a.toLowerCase() === app.toLowerCase()); }
  ignore(app: string, on: boolean): Promise<void> { const rest = this.config().ignore.filter((a) => a.toLowerCase() !== app.toLowerCase()); return this.save({ ignore: on ? [...rest, app] : rest }); }
  async command(...a: Parameters<typeof this.send>): Promise<void> { await this.state.attempt(() => this.send(...a)); }
  private send(what: 'toggle' | 'next' | 'previous' | 'seek' | 'player', value?: number | string) { return invoke('music:command', what, value); }
  async volume(v: number | 'mute'): Promise<void> { await this.state.attempt(() => invoke('music:volume', v)); }
}
