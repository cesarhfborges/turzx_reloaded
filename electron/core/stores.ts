import { existsSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { ensureGroups } from '../../shared/groups.ts';
import { multimediaOf } from '../../shared/multimedia.ts';
import { parseYaml, yamlSetMany } from '../../shared/yaml-edit.ts';
import type { AppSettings, ConfigData, ConfigPatch } from '../../shared/types.ts';
import { DEFAULT_SETTINGS } from './context.ts';

/** Grava por completo ou não grava: nunca deixa o arquivo pela metade. */
export function writeAtomic(file: string, data: string | Uint8Array): void {
  const tmp = `${file}.tmp`;
  writeFileSync(tmp, data);
  renameSync(tmp, file);
}
const CONFIG_DEFAULT: ConfigData = {
  config: {
    COM_PORT: 'AUTO', THEME: '', HW_SENSORS: 'AUTO', ETH: '', WLO: '', CPU_FAN: 'AUTO', PING: '8.8.8.8', WEATHER_API_KEY: '',
    WEATHER_LATITUDE: 45.75, WEATHER_LONGITUDE: 4.85, WEATHER_UNITS: 'metric', WEATHER_LANGUAGE: 'en', WEATHER_PROVIDER: '', WEATHER_CITY: '', WEATHER_MINUTES: 60,
  },
  display: { REVISION: 'A', BRIGHTNESS: 50, DISPLAY_REVERSE: false, RESET_ON_STARTUP: true },
};

/** config.yaml: o mesmo arquivo do programa original, com os comentários preservados ao gravar. */
export class ConfigStore {
  private cache: ConfigData | null = null;
  private mtime = 0;
  readonly file: string;
  constructor(file: string) { this.file = file; }

  get(): ConfigData {
    const m = existsSync(this.file) ? statSync(this.file).mtimeMs : 0;
    if (this.cache && (m === this.mtime || Date.now() - m < 1000)) return this.cache;
    const data = m ? parseYaml(readFileSync(this.file, 'utf8')).data : null;
    // Como no original, uma configuração incompleta é ignorada e vale a anterior.
    if (this.cache && (!data?.display?.REVISION || !data?.config?.THEME)) { this.mtime = m; return this.cache; }
    this.mtime = m;
    this.cache = { config: { ...CONFIG_DEFAULT.config, ...data?.config }, display: { ...CONFIG_DEFAULT.display, ...data?.display } };
    return this.cache;
  }
  /** Diz se o arquivo mudou por fora desde a última leitura. Espera 1 s parado, pois ainda pode estar sendo escrito. */
  changedOutside(): boolean {
    const m = existsSync(this.file) ? statSync(this.file).mtimeMs : this.mtime;
    return m !== this.mtime && Date.now() - m >= 1000;
  }
  save(patch: ConfigPatch): ConfigData {
    const text = existsSync(this.file) ? readFileSync(this.file, 'utf8') : 'config:\n  COM_PORT: AUTO\ndisplay:\n  REVISION: A\n';
    const changes = (['config', 'display'] as const).flatMap((s) =>
      Object.entries(patch[s] ?? {}).map(([k, value]) => ({ path: [s, k], value })));
    writeAtomic(this.file, yamlSetMany(text, changes));
    this.cache = null;
    return this.get();
  }
}

export class SettingsStore {
  private data: AppSettings;
  readonly file: string;
  constructor(file: string, theme: string) {
    this.file = file;
    let saved: Partial<AppSettings> & { screens?: object } = {};
    try { saved = JSON.parse(readFileSync(file, 'utf8')); } catch { /* primeira vez */ }
    const { screens: _old, ...rest } = saved, first = !saved.groups?.length;
    this.data = { ...DEFAULT_SETTINGS, ...rest, ...ensureGroups(saved, theme), multimedia: multimediaOf(saved.multimedia) };
    if (first) this.save({});
  }
  get(): AppSettings { return this.data; }
  save(patch: Partial<AppSettings>): AppSettings {
    this.data = { ...this.data, ...patch };
    writeAtomic(this.file, JSON.stringify(this.data, null, 2));
    return this.data;
  }
}
