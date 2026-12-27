/**
 * Catálogo de fontes de dados e das posições ("slots") que elas ocupam num theme.yaml clássico.
 * Para acrescentar um dado novo ao app, inclua-o em SENSORS e faça o módulo de sensores publicar o valor.
 */
export type ItemType = 'TEXT' | 'GRAPH' | 'RADIAL' | 'LINE_GRAPH' | 'STATIC_TEXT' | 'IMAGE' | 'GIF' | 'VIDEO' | 'SHAPE' | 'COVER';
export const DATA_TYPES: ItemType[] = ['TEXT', 'GRAPH', 'RADIAL', 'LINE_GRAPH'];

export type Format = 'int' | 'fixed2' | 'bytes' | 'rate' | 'text' | 'money' | 'change';
export interface SensorDef {
  id: string; label: string; category: string; format: Format; unit: string; minSize: number;
  max: number; textOnly?: boolean; minInterval?: number;
}
const s = (id: string, label: string, category: string, format: Format, unit: string, minSize: number, max = 100, textOnly = false): SensorDef =>
  ({ id, label, category, format, unit, minSize, max, textOnly });

export const CATEGORIES: Record<string, { label: string; icon: string }> = {
  background: { label: 'Fundo e imagens', icon: 'pi-image' },
  cpu: { label: 'CPU', icon: 'pi-microchip' },
  gpu: { label: 'GPU', icon: 'pi-desktop' },
  memory: { label: 'Memória', icon: 'pi-server' },
  disk: { label: 'Disco', icon: 'pi-database' },
  net: { label: 'Rede', icon: 'pi-wifi' },
  date: { label: 'Data e hora', icon: 'pi-clock' },
  uptime: { label: 'Tempo ligado', icon: 'pi-stopwatch' },
  weather: { label: 'Clima', icon: 'pi-cloud' },
  ping: { label: 'Ping', icon: 'pi-arrow-right-arrow-left' },
  market: { label: 'Cripto e ações', icon: 'pi-bitcoin' },
  music: { label: 'Música e volume', icon: 'pi-headphones' },
  custom: { label: 'Personalizados', icon: 'pi-sliders-h' },
  texts: { label: 'Textos fixos', icon: 'pi-align-left' },
  media: { label: 'Mídia e formas', icon: 'pi-images' },
};

export const SENSORS: SensorDef[] = [
  s('CPU.PERCENTAGE', 'Uso da CPU', 'cpu', 'int', '%', 3),
  s('CPU.FREQUENCY', 'Frequência da CPU', 'cpu', 'fixed2', ' GHz', 4, 6),
  s('CPU.LOAD.ONE', 'Carga média 1 min', 'cpu', 'int', '%', 3),
  s('CPU.LOAD.FIVE', 'Carga média 5 min', 'cpu', 'int', '%', 3),
  s('CPU.LOAD.FIFTEEN', 'Carga média 15 min', 'cpu', 'int', '%', 3),
  s('CPU.TEMPERATURE', 'Temperatura da CPU', 'cpu', 'int', '°C', 3),
  s('CPU.FAN_SPEED', 'Ventoinha da CPU', 'cpu', 'int', '%', 3),
  s('GPU.PERCENTAGE', 'Uso da GPU', 'gpu', 'int', '%', 3),
  s('GPU.MEMORY_PERCENT', 'Memória da GPU (%)', 'gpu', 'int', '%', 3),
  s('GPU.MEMORY_USED', 'Memória da GPU usada', 'gpu', 'int', ' M', 5, 16000),
  s('GPU.MEMORY_TOTAL', 'Memória da GPU total', 'gpu', 'int', ' M', 5, 16000),
  s('GPU.TEMPERATURE', 'Temperatura da GPU', 'gpu', 'int', '°C', 3),
  s('GPU.FPS', 'Quadros por segundo', 'gpu', 'int', ' FPS', 4, 240),
  s('GPU.FAN_SPEED', 'Ventoinha da GPU', 'gpu', 'int', '%', 3),
  s('GPU.FREQUENCY', 'Frequência da GPU', 'gpu', 'fixed2', ' GHz', 4, 4),
  s('MEMORY.VIRTUAL', 'Uso da memória (%)', 'memory', 'int', '%', 3),
  s('MEMORY.USED', 'Memória usada', 'memory', 'int', ' M', 5, 64000),
  s('MEMORY.FREE', 'Memória livre', 'memory', 'int', ' M', 5, 64000),
  s('MEMORY.TOTAL', 'Memória total', 'memory', 'int', ' M', 5, 64000),
  s('MEMORY.SWAP', 'Uso do swap (%)', 'memory', 'int', '%', 3),
  s('DISK.PERCENT', 'Uso do disco (%)', 'disk', 'int', '%', 3),
  s('DISK.USED', 'Disco usado', 'disk', 'int', ' G', 5, 2000),
  s('DISK.TOTAL', 'Disco total', 'disk', 'int', ' G', 5, 2000),
  s('DISK.FREE', 'Disco livre', 'disk', 'int', ' G', 5, 2000),
  s('NET.ETH.UPLOAD', 'Ethernet: envio', 'net', 'rate', '', 10, 125000000),
  s('NET.ETH.DOWNLOAD', 'Ethernet: recebimento', 'net', 'rate', '', 10, 125000000),
  s('NET.ETH.UPLOADED', 'Ethernet: total enviado', 'net', 'bytes', '', 6),
  s('NET.ETH.DOWNLOADED', 'Ethernet: total recebido', 'net', 'bytes', '', 6),
  s('NET.WLO.UPLOAD', 'Wi-Fi: envio', 'net', 'rate', '', 10, 125000000),
  s('NET.WLO.DOWNLOAD', 'Wi-Fi: recebimento', 'net', 'rate', '', 10, 125000000),
  s('NET.WLO.UPLOADED', 'Wi-Fi: total enviado', 'net', 'bytes', '', 6),
  s('NET.WLO.DOWNLOADED', 'Wi-Fi: total recebido', 'net', 'bytes', '', 6),
  s('DATE.DAY', 'Data', 'date', 'text', '', 0, 100, true),
  s('DATE.HOUR', 'Hora', 'date', 'text', '', 0, 100, true),
  s('UPTIME.SECONDS', 'Tempo ligado (s)', 'uptime', 'int', '', 0, 86400),
  s('UPTIME.FORMATTED', 'Tempo ligado', 'uptime', 'text', '', 0, 100, true),
  s('WEATHER.TEMPERATURE', 'Temperatura externa', 'weather', 'text', '', 0, 100, true),
  s('WEATHER.TEMPERATURE_FELT', 'Sensação térmica', 'weather', 'text', '', 0, 100, true),
  s('WEATHER.HUMIDITY', 'Umidade', 'weather', 'text', '', 0, 100, true),
  s('WEATHER.UPDATE_TIME', 'Hora da atualização', 'weather', 'text', '', 0, 100, true),
  s('WEATHER.WEATHER_DESCRIPTION', 'Descrição do clima', 'weather', 'text', '', 0, 100, true),
  s('PING', 'Ping', 'ping', 'int', 'ms', 6, 200),
  s('MUSIC.TITLE', 'Título da música', 'music', 'text', '', 0, 100, true),
  s('MUSIC.ARTIST', 'Artista', 'music', 'text', '', 0, 100, true),
  s('MUSIC.ALBUM', 'Álbum', 'music', 'text', '', 0, 100, true),
  s('MUSIC.STATUS', 'Tocando ou em pausa', 'music', 'text', '', 0, 100, true),
  s('MUSIC.TIME', 'Tempo da música', 'music', 'text', '', 0, 100, true),
  s('MUSIC.PROGRESS', 'Progresso da música', 'music', 'int', '%', 3),
  s('MUSIC.VOLUME', 'Volume do computador', 'music', 'int', '%', 3),
];
const SENSOR_MAP = new Map(SENSORS.map((d) => [d.id, d]));

/**
 * Cripto e ações: a própria fonte diz o que ler, no formato MARKET:tipo:símbolo:moeda:medida,
 * por exemplo MARKET:crypto:bitcoin:brl:PRICE. Assim a tela funciona em outro computador sem configurar nada.
 */
export const MARKET_METRICS: { id: string; label: string; format: Format; unit: string; numeric: boolean }[] = [
  { id: 'PRICE', label: 'Preço', format: 'money', unit: '', numeric: true },
  { id: 'CHANGE', label: 'Variação do dia (%)', format: 'change', unit: '%', numeric: true },
  { id: 'RANGE', label: 'Posição entre mínima e máxima do dia (%)', format: 'int', unit: '%', numeric: true },
  { id: 'HIGH', label: 'Máxima do dia', format: 'money', unit: '', numeric: true },
  { id: 'LOW', label: 'Mínima do dia', format: 'money', unit: '', numeric: true },
  { id: 'NAME', label: 'Nome', format: 'text', unit: '', numeric: false },
];
export interface MarketRef { kind: 'crypto' | 'stock'; symbol: string; currency: string; metric: string; key: string }
export const marketSource = (kind: string, symbol: string, currency: string, metric: string) =>
  `MARKET:${kind}:${symbol}:${currency.toLowerCase()}:${metric}`;
export function parseMarket(id: string): MarketRef | null {
  const p = id.split(':');
  if (p[0] !== 'MARKET' || p.length !== 5 || (p[1] !== 'crypto' && p[1] !== 'stock')) return null;
  return { kind: p[1], symbol: p[2], currency: p[3], metric: p[4], key: p.slice(0, 4).join(':') };
}
/** Nome curto de cada ativo ou sensor personalizado, preenchido pelas configurações. */
const NAMES = new Map<string, Partial<SensorDef>>();
export function describeSensor(id: string, info: Partial<SensorDef>): void { NAMES.set(id, info); }

export function sensorDef(id: string): SensorDef {
  const known = SENSOR_MAP.get(id);
  if (known) return known;
  const m = parseMarket(id);
  if (m) {
    const metric = MARKET_METRICS.find((x) => x.id === m.metric) ?? MARKET_METRICS[0];
    const ticker = NAMES.get(m.key)?.label ?? m.symbol.toUpperCase();
    return { id, label: `${ticker}: ${metric.label}`, category: 'market', format: metric.format, unit: metric.unit, minSize: 0, max: 100, textOnly: !metric.numeric };
  }
  return { id, label: id.replace(/^CUSTOM\./, ''), category: 'custom', format: 'text', unit: '', minSize: 0, max: 100, ...NAMES.get(id) };
}

/** Um lugar do theme.yaml clássico: caminho, tipo de desenho, dado mostrado e onde fica o INTERVAL. */
export interface SlotDef { path: string[]; type: ItemType; sensor: string; interval: string[] }
const slots: SlotDef[] = [];
const add = (path: string, type: ItemType, sensor: string, interval: string) =>
  slots.push({ path: ['STATS', ...path.split('.')], type, sensor, interval: ['STATS', ...interval.split('.'), 'INTERVAL'] });
const all = (path: string, sensor: string, interval: string, order: ItemType[]) => order.forEach((t) => add(`${path}.${t}`, t, sensor, interval));

all('CPU.PERCENTAGE', 'CPU.PERCENTAGE', 'CPU.PERCENTAGE', ['GRAPH', 'RADIAL', 'TEXT', 'LINE_GRAPH']);
all('CPU.FREQUENCY', 'CPU.FREQUENCY', 'CPU.FREQUENCY', ['TEXT', 'GRAPH', 'RADIAL', 'LINE_GRAPH']);
for (const n of ['ONE', 'FIVE', 'FIFTEEN']) add(`CPU.LOAD.${n}.TEXT`, 'TEXT', `CPU.LOAD.${n}`, 'CPU.LOAD');
all('CPU.TEMPERATURE', 'CPU.TEMPERATURE', 'CPU.TEMPERATURE', ['TEXT', 'GRAPH', 'RADIAL', 'LINE_GRAPH']);
all('CPU.FAN_SPEED', 'CPU.FAN_SPEED', 'CPU.FAN_SPEED', ['TEXT', 'GRAPH', 'RADIAL', 'LINE_GRAPH']);
add('GPU.MEMORY.GRAPH', 'GRAPH', 'GPU.MEMORY_PERCENT', 'GPU');
add('GPU.MEMORY.RADIAL', 'RADIAL', 'GPU.MEMORY_PERCENT', 'GPU');
add('GPU.MEMORY.TEXT', 'TEXT', 'GPU.MEMORY_USED', 'GPU');
all('GPU.PERCENTAGE', 'GPU.PERCENTAGE', 'GPU', ['GRAPH', 'RADIAL', 'TEXT', 'LINE_GRAPH']);
all('GPU.MEMORY_PERCENT', 'GPU.MEMORY_PERCENT', 'GPU', ['GRAPH', 'RADIAL', 'TEXT', 'LINE_GRAPH']);
add('GPU.MEMORY_USED.TEXT', 'TEXT', 'GPU.MEMORY_USED', 'GPU');
add('GPU.MEMORY_TOTAL.TEXT', 'TEXT', 'GPU.MEMORY_TOTAL', 'GPU');
all('GPU.TEMPERATURE', 'GPU.TEMPERATURE', 'GPU', ['TEXT', 'GRAPH', 'RADIAL', 'LINE_GRAPH']);
all('GPU.FPS', 'GPU.FPS', 'GPU', ['GRAPH', 'TEXT', 'RADIAL', 'LINE_GRAPH']);
all('GPU.FAN_SPEED', 'GPU.FAN_SPEED', 'GPU', ['TEXT', 'GRAPH', 'RADIAL', 'LINE_GRAPH']);
all('GPU.FREQUENCY', 'GPU.FREQUENCY', 'GPU', ['TEXT', 'GRAPH', 'RADIAL', 'LINE_GRAPH']);
all('MEMORY.SWAP', 'MEMORY.SWAP', 'MEMORY', ['GRAPH', 'RADIAL', 'LINE_GRAPH']);
all('MEMORY.VIRTUAL', 'MEMORY.VIRTUAL', 'MEMORY', ['GRAPH', 'RADIAL']);
add('MEMORY.VIRTUAL.PERCENT_TEXT', 'TEXT', 'MEMORY.VIRTUAL', 'MEMORY');
add('MEMORY.VIRTUAL.LINE_GRAPH', 'LINE_GRAPH', 'MEMORY.VIRTUAL', 'MEMORY');
for (const n of ['USED', 'FREE', 'TOTAL']) add(`MEMORY.VIRTUAL.${n}`, 'TEXT', `MEMORY.${n}`, 'MEMORY');
all('DISK.USED', 'DISK.PERCENT', 'DISK', ['GRAPH', 'RADIAL']);
add('DISK.USED.PERCENT_TEXT', 'TEXT', 'DISK.PERCENT', 'DISK');
add('DISK.USED.LINE_GRAPH', 'LINE_GRAPH', 'DISK.PERCENT', 'DISK');
for (const n of ['USED', 'TOTAL', 'FREE']) add(`DISK.${n}.TEXT`, 'TEXT', `DISK.${n}`, 'DISK');
for (const c of ['WLO', 'ETH']) for (const d of ['UPLOAD', 'DOWNLOAD']) {
  add(`NET.${c}.${d}.TEXT`, 'TEXT', `NET.${c}.${d}`, 'NET');
  add(`NET.${c}.${d}ED.TEXT`, 'TEXT', `NET.${c}.${d}ED`, 'NET');
  add(`NET.${c}.${d}.LINE_GRAPH`, 'LINE_GRAPH', `NET.${c}.${d}`, 'NET');
}
add('DATE.DAY.TEXT', 'TEXT', 'DATE.DAY', 'DATE');
add('DATE.HOUR.TEXT', 'TEXT', 'DATE.HOUR', 'DATE');
add('UPTIME.SECONDS.TEXT', 'TEXT', 'UPTIME.SECONDS', 'UPTIME');
add('UPTIME.FORMATTED.TEXT', 'TEXT', 'UPTIME.FORMATTED', 'UPTIME');
for (const n of ['TEMPERATURE', 'TEMPERATURE_FELT', 'UPDATE_TIME', 'HUMIDITY', 'WEATHER_DESCRIPTION'])
  add(`WEATHER.${n}.TEXT`, 'TEXT', `WEATHER.${n}`, 'WEATHER');
all('PING', 'PING', 'PING', ['GRAPH', 'RADIAL', 'TEXT', 'LINE_GRAPH']);
export const SLOTS: readonly SlotDef[] = slots;

export const SIZES: Record<string, [number, number]> = {
  '0.96"': [80, 160], '2.1"': [480, 480], '2.8"': [480, 480], '3.5"': [320, 480], '4.6"': [320, 960], '5"': [480, 800],
  '5.2"': [720, 1280], '8"': [800, 1280], '8.8"': [480, 1920], '9.2"': [480, 1920], '12.3"': [720, 1920],
};
export function screenSize(size: string | undefined, orientation: string | undefined): [number, number] {
  const [w, h] = SIZES[size ?? '3.5"'] ?? SIZES['3.5"'];
  return orientation === 'landscape' ? [h, w] : [w, h];
}
