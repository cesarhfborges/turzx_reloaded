/**
 * Que unidades servem para cada dado. Só o que está aqui aparece no editor e vale no tema:
 * uma ventoinha nunca oferece gigabytes, e uma unidade que não é do dado é ignorada.
 * No tema ficam as chaves UNIT e DECIMALS, que o programa original desconhece e ignora.
 */
import { parseMarket, sensorDef } from './catalog.ts';
import { fixed } from './pynum.ts';
import type { SensorSnapshot } from './types.ts';

export interface Unit {
  id: string; label: string; suffix: string;
  /** Casas decimais quando a pessoa não escolhe. */
  digits: number;
  of(v: number): number;
  /** Leitura que acompanha a principal no mesmo pacote, quando a unidade não sai de uma conta (rotação, por exemplo). */
  from?: string;
  /** Conta coisas inteiras: não tem casas decimais. */
  whole?: boolean;
}
export interface Measure {
  units: Unit[];
  /** A unidade do programa original: sem escolha, tudo continua como sempre foi. */
  def: string;
  /** Máximo de casas que dá para pedir; 0 esconde a opção. Porcentagens e temperaturas aceitam todas a mesma quantidade. */
  decimals: number;
  /** Unidade em que o dado chega, usada em mínimo e máximo de barras e gráficos. */
  native: string;
  /** O dado tem um texto depois do número que dá para esconder. */
  suffix: boolean;
}
export const AUTO = 'auto';
const u = (id: string, label: string, suffix: string, digits: number, of: (v: number) => number = (v) => v, from?: string, whole?: boolean): Unit => ({ id, label, suffix, digits, of, from, whole });
const auto = u(AUTO, 'Automático', '', 1);
const one = (suffix: string, decimals: number, native = suffix.trim()): Measure => ({ units: [u('', '', suffix, 0)], def: '', decimals, native, suffix: suffix !== '' });
const several = (def: string, native: string, decimals: number, units: Unit[]): Measure => ({ units, def, decimals, native, suffix: true });

// Memória conta de 1024 em 1024 e disco de 1000 em 1000, cada um como no original.
const M = u('M', 'Megabytes (M)', ' M', 0), G = u('G', 'Gigabytes (G)', ' G', 1, (v) => v / 1024), T = u('T', 'Terabytes (T)', ' T', 2, (v) => v / 1024 ** 2);
const memory = several('M', 'M', 2, [auto, M, G, T]), gpuMemory = several('M', 'M', 2, [auto, M, G]);
const disk = several('G', 'G', 2, [auto, u('M', 'Megabytes (M)', ' M', 0, (v) => v * 1000), u('G', 'Gigabytes (G)', ' G', 0), u('T', 'Terabytes (T)', ' T', 2, (v) => v / 1000)]);
const bytes = (per: string): Unit[] => [['K', 'Kilobytes'], ['M', 'Megabytes'], ['G', 'Gigabytes'], ['T', 'Terabytes']].slice(0, per ? 3 : 4)
  .map(([k, name], i) => u(k, `${name}${per && ' por segundo'} (${k}${per})`, ` ${k}${per}`, 1, (v) => v / 1024 ** (i + 1)));
const bits = [['Kb', 'Kilobits'], ['Mb', 'Megabits'], ['Gb', 'Gigabits']].map(([k, name], i) => u(k, `${name} por segundo (${k}/s)`, ` ${k}/s`, 1, (v) => (v * 8) / 1000 ** (i + 1)));
const total = several(AUTO, 'B', 2, [auto, ...bytes('')]), rate = several(AUTO, 'B/s', 2, [auto, ...bytes('/s'), ...bits]);
const clock = several('GHz', 'GHz', 2, [u('MHz', 'Mega-hertz (MHz)', ' MHz', 0, (v) => v * 1000), u('GHz', 'Giga-hertz (GHz)', ' GHz', 2)]);
const heat = (decimals: number) => several('C', '°C', decimals, [u('C', 'Celsius (°C)', '°C', 0), u('F', 'Fahrenheit (°F)', '°F', 0, (v) => v * 1.8 + 32)]);
const outside = several('config', '', 1, [
  u('config', 'A das Configurações', '', 1), u('C', 'Celsius (°C)', '°C', 1, (v) => v, '#celsius'),
  u('F', 'Fahrenheit (°F)', '°F', 1, (v) => v * 1.8 + 32, '#celsius'), u('K', 'Kelvin (K)', ' K', 1, (v) => v + 273.15, '#celsius'),
]);
const fan = several('%', '%', 1, [u('%', 'Porcentagem (%)', '%', 0), u('RPM', 'Rotações por minuto (RPM)', ' RPM', 0, (v) => v, '#rpm', true)]);
const uptime = several('n', 's', 2, [
  u('n', 'Segundos, só o número', '', 0), u('s', 'Segundos (s)', ' s', 0), u('min', 'Minutos (min)', ' min', 0, (v) => v / 60),
  u('h', 'Horas (h)', ' h', 1, (v) => v / 3600), u('d', 'Dias (d)', ' d', 1, (v) => v / 86400),
]);
const none = one('', 0);

export const MEASURES: Record<string, Measure> = {
  'CPU.PERCENTAGE': one('%', 1), 'CPU.FREQUENCY': clock, 'CPU.LOAD.ONE': one('%', 2), 'CPU.LOAD.FIVE': one('%', 2), 'CPU.LOAD.FIFTEEN': one('%', 2),
  'CPU.TEMPERATURE': heat(1), 'CPU.FAN_SPEED': fan,
  // A placa de vídeo costuma informar uso e ventoinha já inteiros: com uma casa, aparece 7.0%. A ventoinha dela só vem em porcentagem.
  'GPU.PERCENTAGE': one('%', 1), 'GPU.MEMORY_PERCENT': one('%', 1), 'GPU.MEMORY_USED': gpuMemory, 'GPU.MEMORY_TOTAL': gpuMemory,
  'GPU.TEMPERATURE': heat(1), 'GPU.FPS': one(' FPS', 1), 'GPU.FAN_SPEED': one('%', 1), 'GPU.FREQUENCY': clock,
  'MEMORY.VIRTUAL': one('%', 1), 'MEMORY.SWAP': one('%', 1), 'MEMORY.USED': memory, 'MEMORY.FREE': memory, 'MEMORY.TOTAL': memory,
  'DISK.PERCENT': one('%', 1), 'DISK.USED': disk, 'DISK.TOTAL': disk, 'DISK.FREE': disk,
  ...Object.fromEntries(['ETH', 'WLO'].flatMap((c) => ['UPLOAD', 'DOWNLOAD'].flatMap((d) => [[`NET.${c}.${d}`, rate], [`NET.${c}.${d}ED`, total]]))),
  'DATE.DAY': none, 'DATE.HOUR': none, 'UPTIME.SECONDS': uptime, 'UPTIME.FORMATTED': none,
  'WEATHER.TEMPERATURE': outside, 'WEATHER.TEMPERATURE_FELT': outside, 'WEATHER.HUMIDITY': one('%', 1), 'WEATHER.UPDATE_TIME': none, 'WEATHER.WEATHER_DESCRIPTION': none,
  PING: one('ms', 2),
  ...Object.fromEntries(['TITLE', 'ARTIST', 'ALBUM', 'STATUS', 'TIME'].map((k) => [`MUSIC.${k}`, none])), 'MUSIC.PROGRESS': one('%', 1), 'MUSIC.VOLUME': one('%', 0),
};
export function measureOf(sensor: string): Measure {
  const m = parseMarket(sensor);
  if (m) return m.metric === 'NAME' ? none : m.metric === 'RANGE' ? one('%', 2) : { ...one(m.metric === 'CHANGE' ? '%' : '', 8), suffix: true };
  // O sufixo de um sensor personalizado é o que a pessoa escreveu em Configurações.
  return MEASURES[sensor] ?? { ...one(sensorDef(sensor).unit, 3), suffix: true };
}
type Props = Record<string, unknown>;
/** A unidade escolhida para o item, ou a de sempre se não houver escolha ou ela não servir para o dado. */
export function unitOf(sensor: string, props: Props): Unit {
  const m = measureOf(sensor);
  return m.units.find((x) => x.id === props['UNIT']) ?? m.units.find((x) => x.id === m.def)!;
}
/** Quantas casas dá para pedir na unidade escolhida. */
export const maxDecimals = (sensor: string, props: Props): number => (unitOf(sensor, props).whole ? 0 : measureOf(sensor).decimals);
/** Casas decimais pedidas, dentro do que a leitura tem; undefined quando a pessoa não escolheu. */
export function decimalsOf(sensor: string, props: Props): number | undefined {
  const v = props['DECIMALS'], max = maxDecimals(sensor, props);
  return v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) || !max ? undefined : Math.min(max, Math.max(0, Math.trunc(Number(v))));
}
/** Tira do item a unidade e as casas que não servem para o novo dado. */
export function fitUnits(sensor: string, props: Props): Props {
  const { UNIT, DECIMALS, ...rest } = props, m = measureOf(sensor);
  return { ...rest, ...(UNIT !== undefined && m.units.some((x) => x.id && x.id === UNIT) ? { UNIT } : {}), ...(DECIMALS !== undefined && m.decimals && Number(DECIMALS) <= m.decimals ? { DECIMALS } : {}) };
}
/** Número e sufixo na unidade escolhida, ou null quando o item usa a forma de sempre. */
export function inUnit(sensor: string, raw: number | null, snap: SensorSnapshot, props: Props): { number: string; suffix: string } | null {
  const m = measureOf(sensor), chosen = unitOf(sensor, props), digits = decimalsOf(sensor, props);
  if (chosen.id === m.def) return null;
  // Automático: a maior unidade em que o valor ainda chega a 1.
  const family = m.units.filter((x) => x.id !== AUTO);
  const unit = chosen.id !== AUTO ? chosen : [...family].reverse().find((x) => raw !== null && Math.abs(x.of(raw)) >= 1) ?? family[0];
  const v = unit.from ? snap[`${sensor}${unit.from}`] : raw;
  // Este computador não informa a leitura nesta unidade: fica a de sempre, com o sufixo dela.
  if (typeof v !== 'number') return null;
  const n = digits ?? unit.digits, x = unit.of(v);
  // Sem casas, os inteiros são cortados e não arredondados, como o original faz com todos eles.
  return { number: n === 0 && sensorDef(sensor).format === 'int' ? String(Math.trunc(x)) : fixed(x, n), suffix: unit.suffix };
}
