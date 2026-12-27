import { parseMarket } from '@shared/catalog';
import type { SensorSnapshot } from '@shared/types';

export type DataMode = 'live' | 'static' | 'random';
const MB = 1048576, NET = 1061000000;
const CARDS = ['ETH', 'WLO'], WAYS = ['UPLOAD', 'UPLOADED', 'DOWNLOAD', 'DOWNLOADED'];
const WEATHER = {
  'WEATHER.TEMPERATURE': '17.5°C', 'WEATHER.TEMPERATURE_FELT': '(17.2°C)', 'WEATHER.WEATHER_DESCRIPTION': 'Cloudy',
  'WEATHER.UPDATE_TIME': '@15:33', 'WEATHER.HUMIDITY': '45%', 'WEATHER.HUMIDITY#suffix': '%',
  'WEATHER.TEMPERATURE#celsius': 17.5, 'WEATHER.TEMPERATURE#suffix': '°C', 'WEATHER.TEMPERATURE_FELT#celsius': 17.2, 'WEATHER.TEMPERATURE_FELT#suffix': '°C',
};
const MUSIC = { 'MUSIC.TITLE': 'Título da música', 'MUSIC.ARTIST': 'Artista', 'MUSIC.ALBUM': 'Álbum', 'MUSIC.STATUS': 'Tocando', 'MUSIC.TIME': '1:23 / 3:45', 'MUSIC.PROGRESS': 37, 'MUSIC.VOLUME': 50 };
const EXAMPLES = { 'CUSTOM.ExampleCustomNumericData': 75.845, 'CUSTOM.ExampleCustomNumericData#text': ' 75.8%', 'CUSTOM.ExampleCustomNumericData#suffix': '%', 'CUSTOM.ExampleCustomTextOnlyData': 'Texto' };

/** Os mesmos dados fixos do original: tudo em 50%, 67,3 °C, CPU a 2,40 GHz... */
const STATIC: SensorSnapshot = {
  'CPU.PERCENTAGE': 50, 'CPU.FREQUENCY': 2.4, 'CPU.LOAD.ONE': 50, 'CPU.LOAD.FIVE': 50, 'CPU.LOAD.FIFTEEN': 50, 'CPU.TEMPERATURE': 67.3, 'CPU.FAN_SPEED': 50, 'CPU.FAN_SPEED#rpm': 1100,
  'GPU.PERCENTAGE': 50, 'GPU.MEMORY_PERCENT': 50, 'GPU.MEMORY_USED': 16384, 'GPU.MEMORY_TOTAL': 32768, 'GPU.TEMPERATURE': 67.3, 'GPU.FPS': 120, 'GPU.FAN_SPEED': 50, 'GPU.FREQUENCY': 1.5,
  'MEMORY.SWAP': 50, 'MEMORY.VIRTUAL': 50, 'MEMORY.USED': 32e9 / MB, 'MEMORY.FREE': 32e9 / MB, 'MEMORY.TOTAL': 64e9 / MB,
  'DISK.PERCENT': 50, 'DISK.USED': 500, 'DISK.FREE': 500, 'DISK.TOTAL': 1000, PING: 50, ...WEATHER, ...MUSIC, ...EXAMPLES,
  ...Object.fromEntries(CARDS.flatMap((c) => WAYS.map((w) => [`NET.${c}.${w}`, NET]))),
};
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
function randomSnapshot(): SensorSnapshot {
  const p = () => rnd(0, 100), fan = p(), memUsed = rnd(3e8, 16e9), memFree = rnd(3e8, 16e9), used = rnd(1, 2000), free = rnd(1, 2000);
  return {
    'CPU.PERCENTAGE': p(), 'CPU.FREQUENCY': rnd(0.8, 3.4), 'CPU.LOAD.ONE': p(), 'CPU.LOAD.FIVE': p(), 'CPU.LOAD.FIFTEEN': p(), 'CPU.TEMPERATURE': rnd(30, 90), 'CPU.FAN_SPEED': fan, 'CPU.FAN_SPEED#rpm': fan * 22,
    'GPU.PERCENTAGE': p(), 'GPU.MEMORY_PERCENT': p(), 'GPU.MEMORY_USED': rnd(300, 16000), 'GPU.MEMORY_TOTAL': 16000, 'GPU.TEMPERATURE': rnd(30, 90), 'GPU.FPS': rnd(20, 121), 'GPU.FAN_SPEED': p(), 'GPU.FREQUENCY': rnd(0.8, 3.4),
    'MEMORY.SWAP': p(), 'MEMORY.VIRTUAL': p(), 'MEMORY.USED': memUsed / MB, 'MEMORY.FREE': memFree / MB, 'MEMORY.TOTAL': (memUsed + memFree) / MB,
    'DISK.PERCENT': p(), 'DISK.USED': used, 'DISK.FREE': free, 'DISK.TOTAL': used + free, PING: rnd(5, 121), ...WEATHER, ...MUSIC, 'MUSIC.PROGRESS': p(), 'MUSIC.VOLUME': p(), ...EXAMPLES,
    ...Object.fromEntries(CARDS.flatMap((c) => WAYS.map((w) => [`NET.${c}.${w}`, rnd(1e6, 999e6)]))),
  };
}
/** Valores para mostrar no modo pedido. Cotações usam o dado real quando ele já chegou, e um exemplo até lá. */
export function snapshotFor(mode: DataMode, live: SensorSnapshot, sensors: Iterable<string>): SensorSnapshot {
  if (mode === 'live') return live;
  const out: SensorSnapshot = { ...(mode === 'static' ? STATIC : randomSnapshot()) };
  for (const id of sensors) {
    const m = parseMarket(id);
    if (m) {
      const real = Object.entries(live).filter(([k]) => k.startsWith(m.key));
      if (real.length) { Object.assign(out, Object.fromEntries(real)); continue; }
      const history = Array.from({ length: 30 }, (_, i) => 1200 + Math.sin(i / 3) * 25 + i * 1.5);
      Object.assign(out, {
        [`${m.key}:PRICE`]: 1234.56, [`${m.key}:CHANGE`]: 1.5, [`${m.key}:HIGH`]: 1250, [`${m.key}:LOW`]: 1200, [`${m.key}:RANGE`]: 69,
        [`${m.key}:NAME`]: m.symbol, [`${m.key}:PRICE#history`]: history, [`${m.key}#currency`]: (m.currency || 'brl').toUpperCase(),
      });
    } else if (id.startsWith('CUSTOM.') && !(id in out)) Object.assign(out, live[id] !== undefined ? { [id]: live[id], [`${id}#text`]: live[`${id}#text`] ?? null, [`${id}#suffix`]: live[`${id}#suffix`] ?? null } : { [id]: 50 });
  }
  return out;
}
