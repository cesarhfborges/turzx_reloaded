import type { EventEmitter } from 'node:events';
import type { AppSettings, IpcApi, IpcEvents } from '../../shared/types.ts';
import { MULTIMEDIA } from '../../shared/multimedia.ts';
import type { ConfigStore, SettingsStore } from './stores.ts';

export interface Paths { root: string; data: string }
type Handler<K extends keyof IpcApi> = (...args: Parameters<IpcApi[K]>) => ReturnType<IpcApi[K]> | Promise<ReturnType<IpcApi[K]>>;

/** Tudo que um módulo recebe para trabalhar. Módulos conversam entre si pelo `bus`. */
export interface AppContext {
  paths: Paths;
  config: ConfigStore;
  settings: SettingsStore;
  bus: EventEmitter;
  resDir(): string;
  /** Desliga tudo e libera a trava de cópia única, para a versão nova poder abrir. */
  release(): Promise<void>;
  handle<K extends keyof IpcApi>(channel: K, fn: Handler<K>): void;
  emit<K extends keyof IpcEvents>(channel: K, payload: IpcEvents[K]): void;
}
/** Um recurso do app. Para criar outro: implemente esta interface e inclua-o em modules/index.ts. */
export interface AppModule {
  id: string;
  setup(ctx: AppContext): void | Promise<void>;
  dispose?(): void | Promise<void>;
}
export const DEFAULT_SETTINGS: AppSettings = {
  appearance: 'auto', mock: true, autostart: false, closeToTray: false, autoUpdate: true, updateHours: 6, resDir: '',
  groups: [], activeGroup: '', customSensors: [], market: [], multimedia: MULTIMEDIA,
};
