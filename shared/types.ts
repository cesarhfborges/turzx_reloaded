/** Tipos comuns à janela (Angular) e ao processo principal (Electron). */
import type { LogEntry } from './logs.ts';
import type { UpdateState } from './updates.ts';
import type { Access, Multimedia, MusicState, Notice } from './multimedia.ts';

export type SensorValue = number | string | number[] | null;
export type SensorSnapshot = Record<string, SensorValue>;

export interface ConfigData {
  config: {
    COM_PORT: string; THEME: string; HW_SENSORS: string; ETH: string; WLO: string; CPU_FAN: string; PING: string;
    WEATHER_API_KEY: string; WEATHER_LATITUDE: number | string; WEATHER_LONGITUDE: number | string;
    WEATHER_UNITS: string; WEATHER_LANGUAGE: string;
    /** Só deste app: de onde vem o clima e o nome da cidade escolhida na busca. */
    WEATHER_PROVIDER: string; WEATHER_CITY: string;
    /** De quantos em quantos minutos consultar o clima. */
    WEATHER_MINUTES: number;
  };
  display: { REVISION: string; BRIGHTNESS: number; DISPLAY_REVERSE: boolean; RESET_ON_STARTUP: boolean };
}
export type ConfigPatch = { config?: Partial<ConfigData['config']>; display?: Partial<ConfigData['display']> };

export type Appearance = 'auto' | 'light' | 'dark';
/** Uma tela dentro de um grupo: um painel (theme) ou um arquivo de mídia (file). `seconds: null` usa o tempo do grupo. */
export interface GroupItem {
  id: string; enabled: boolean; seconds: number | null; theme?: string;
  file?: string; type?: 'image' | 'gif' | 'video'; fit?: 'cover' | 'contain' | 'fill';
  /** Só vídeo: espera chegar ao fim em vez de contar os segundos. */
  whole?: boolean;
}
export interface ScreenGroup {
  id: string; name: string; kind: 'panels' | 'media';
  /** rotate = toca em sequência; fixed = mostra só a tela `current`. */
  play: 'rotate' | 'fixed'; seconds: number; current: string;
  /** Usada pelos grupos de mídia; cada painel já traz a sua. */
  orientation: 'portrait' | 'landscape'; items: GroupItem[];
}
export interface CustomSensor { id: string; label: string; command: string; interval: number; unit: string; min: number; max: number }
/** Ativo acompanhado: criptomoeda (CoinGecko) ou ação/fundo/índice (Yahoo Finance). */
export interface MarketAsset { kind: 'crypto' | 'stock'; symbol: string; ticker: string; name: string; currency: string }
export interface AppSettings {
  appearance: Appearance;
  /** true = nada é enviado ao aparelho: as telas vão para o display simulado. */
  mock: boolean;
  autostart: boolean;
  closeToTray: boolean;
  /** Procurar, baixar e instalar versões novas sozinho, e de quantas em quantas horas. */
  autoUpdate: boolean;
  updateHours: number;
  resDir: string;
  groups: ScreenGroup[];
  activeGroup: string;
  customSensors: CustomSensor[];
  market: MarketAsset[];
  /** Permissões e balão de avisos. */
  multimedia: Multimedia;
}
/** Abrir com o computador. `rival`: outro programa de display que também abre sozinho. */
export interface StartupInfo { on: boolean; rival: string | null }

export interface ThemeInfo {
  name: string; author: string; size: string; orientation: 'portrait' | 'landscape'; led: string;
  hasPreview: boolean; mtime: number; error?: string;
}
/** Resultado de uma importação: o que entrou e o que a pessoa precisa saber. */
export interface ThemeImport { added: string[]; fonts: number; missing: string[]; problems: string[] }
export interface PortInfo { path: string; label: string }
export interface FanInfo { id: string; percent: number; rpm: number }
export interface SystemInfo {
  platform: string; locale: string; version: string; ports: PortInfo[]; interfaces: string[]; fans: FanInfo[]; autoFan: string | null;
}
export type DisplayState = 'stopped' | 'connecting' | 'running' | 'error';
export interface DisplayStatus {
  state: DisplayState; message: string; mock: boolean; revision: string; width: number; height: number;
  frames: number; bytes: number; lastMs: number;
}
export interface FrameRect { x: number; y: number; w: number; h: number; data: Uint8Array }
export interface Frame { width: number; height: number; landscape: boolean; led: string; rects: FrameRect[] }

export interface HwLib {
  id: string; name: string; purpose: string; installed: boolean; detail: string; canInstall: boolean;
  command: string; needsAdmin: boolean; optional: boolean;
  /** Nome do botão quando não é "Instalar". */
  action?: string;
}
export interface GeoPlace { name: string; lat: number; lon: number }

export interface IpcApi {
  'config:get': () => ConfigData;
  'config:save': (patch: ConfigPatch) => ConfigData;
  'settings:get': () => AppSettings;
  'settings:save': (patch: Partial<AppSettings>) => AppSettings;
  'themes:list': () => ThemeInfo[];
  'themes:read': (name: string) => string;
  'themes:save': (name: string, text: string, previewPng?: Uint8Array) => void;
  'themes:create': (name: string, text: string, files: { name: string; data: Uint8Array }[]) => string;
  'themes:duplicate': (name: string, newName: string) => string;
  'themes:rename': (name: string, newName: string) => string;
  'themes:remove': (name: string) => void;
  'themes:assets': (name: string) => string[];
  'themes:importAsset': (name: string, kind: 'image' | 'gif' | 'video') => string | null;
  'themes:writeAsset': (name: string, file: string, data: Uint8Array) => string;
  'themes:openFolder': (name?: string) => void;
  'themes:import': (from: 'zip' | 'folder') => ThemeImport | null;
  'themes:export': (name: string) => { file: string; extras: boolean } | null;
  'media:import': () => string[];
  'media:release': (files: string[]) => void;
  'fonts:list': () => string[];
  'fonts:import': () => string[];
  'sensors:need': (owner: string, sensors: string[]) => void;
  'sensors:latest': () => SensorSnapshot;
  'display:status': () => DisplayStatus;
  'display:start': () => DisplayStatus;
  'display:stop': () => DisplayStatus;
  'display:frame': (frame: Frame) => boolean;
  'system:info': () => SystemInfo;
  'system:openExternal': (url: string) => void;
  'system:chooseFolder': () => string | null;
  'hwlibs:list': () => HwLib[];
  'hwlibs:install': (id: string) => { ok: boolean; message: string };
  'weather:search': (city: string, config: ConfigData['config']) => GeoPlace[];
  /** O tempo agora, em uma frase, com a configuração ainda não salva. */
  'weather:now': (config: ConfigData['config']) => string;
  'market:search': (kind: 'crypto' | 'stock', query: string) => MarketAsset[];
  'startup:get': () => StartupInfo;
  'startup:set': (on: boolean) => StartupInfo;
  'music:state': () => MusicState;
  'music:command': (what: 'toggle' | 'next' | 'previous' | 'seek' | 'player', value?: number | string) => void;
  'music:volume': (percent: number | 'mute') => void;
  'notices:state': () => { access: Access; recent: Notice[] };
  'updates:state': () => UpdateState;
  'updates:check': () => UpdateState;
  /** Fecha o app, instala a versão baixada e abre de novo. */
  'updates:install': () => void;
  'logs:list': () => LogEntry[];
  'logs:clear': () => void;
  /** Pergunta onde salvar e devolve o nome do arquivo. */
  'logs:save': () => string | null;
  'window:settings': () => void;
  /** A janela avisa se tem mudanças não salvas. */
  'window:unsaved': (on: boolean) => void;
  /** Resposta a `window:closing`: pode fechar ou não. */
  'window:close': (ok: boolean) => void;
}
export interface IpcEvents {
  'config:changed': ConfigData;
  'settings:changed': AppSettings;
  'themes:changed': string;
  'sensors:data': SensorSnapshot;
  'display:changed': DisplayStatus;
  'music:changed': MusicState;
  'notices:access': Access;
  notice: Notice;
  'hwlibs:log': string;
  /** Registros novos, ou antigos que se repetiram. */
  'logs:added': LogEntry[];
  'logs:cleared': null;
  'updates:changed': UpdateState;
  'menu:command': string;
  'window:closing': null;
}
