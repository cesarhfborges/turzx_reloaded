import { parseMarket, sensorDef } from '@shared/catalog';
import { fixed } from '@shared/pynum';
import type { SensorSnapshot, SensorValue } from '@shared/types';
import type { Props } from '@shared/theme';

/** Instante fixo usado pelo original quando os dados são falsos: 06/09/2023, 15:36:49 UTC. */
export const DEMO_TIME = new Date(1694014609 * 1000);
const DEMO_UPTIME = 4294036;

export function humanBytes(n: number): [string, string] {
  const units = ['B', 'K', 'M', 'G', 'T', 'P', 'E'];
  let i = 0;
  while (Math.abs(n) >= 1024 && i < units.length - 1) { n /= 1024; i++; }
  return [fixed(n, 1), units[i]];
}
/** Dias e horas como o Python escreve: "2 days, 3:04:05". */
export function uptimeText(sec: number): string {
  const d = Math.floor(sec / 86400), h = Math.floor(sec / 3600) % 24, two = (n: number) => String(n).padStart(2, '0');
  const time = `${h}:${two(Math.floor(sec / 60) % 60)}:${two(sec % 60)}`;
  return d ? `${d} day${d === 1 ? '' : 's'}, ${time}` : time;
}
const STYLES = ['short', 'medium', 'long', 'full'] as const;
type Style = (typeof STYLES)[number];
function part(date: Date, locale: string, o: Intl.DateTimeFormatOptions, type: string): string {
  return new Intl.DateTimeFormat(locale, o).formatToParts(date).find((p) => p.type === type)?.value ?? '';
}
/** Formatos prontos (short, medium, long, full) ou um padrão próprio, como "dd/MM/yyyy" e "HH:mm". */
export function formatDate(date: Date, format: string, kind: 'date' | 'time', locale: string): string {
  if (STYLES.includes(format as Style)) {
    const style = format as Style;
    return new Intl.DateTimeFormat(locale, kind === 'date' ? { dateStyle: style } : { timeStyle: style }).format(date);
  }
  const pad = (n: number, len: number) => String(n).padStart(len, '0');
  const width = (n: number) => (n >= 5 ? 'narrow' : n === 4 ? 'long' : 'short');
  return format.replace(/'([^']*)'|([a-zA-Z])\2*/g, (all, quoted: string | undefined) => {
    if (quoted !== undefined) return quoted || "'";
    const n = all.length;
    switch (all[0]) {
      case 'y': return n === 2 ? pad(date.getFullYear() % 100, 2) : pad(date.getFullYear(), n);
      case 'M': case 'L': return n <= 2 ? pad(date.getMonth() + 1, n) : part(date, locale, { month: width(n), day: 'numeric' }, 'month');
      case 'd': return pad(date.getDate(), n);
      // Dentro de uma data o dia da semana pode mudar de forma ("Di." em alemão); sozinho (letra c), não.
      case 'E': case 'e': return part(date, locale, { weekday: width(n), day: 'numeric' }, 'weekday');
      case 'c': return part(date, locale, { weekday: width(n) }, 'weekday');
      case 'H': return pad(date.getHours(), n);
      case 'h': return pad(date.getHours() % 12 || 12, n);
      case 'm': return pad(date.getMinutes(), n);
      case 's': return pad(date.getSeconds(), n);
      case 'a': return date.getHours() < 12 ? 'AM' : 'PM';
      case 'z': return part(date, locale, { timeZoneName: n >= 4 ? 'long' : 'short' }, 'timeZoneName');
      default: return all;
    }
  });
}

export interface Reading { value: number | null; text: string | null; history: number[] | null }
const NONE: Reading = { value: null, text: null, history: null };

function money(v: number, currency: string, props: Props, locale: string): string {
  const auto = Math.abs(v) >= 10000 ? 0 : Math.abs(v) >= 1 ? 2 : 6;
  const digits = Number(props['DECIMALS'] ?? auto);
  const o: Intl.NumberFormatOptions = { minimumFractionDigits: Math.min(digits, 2), maximumFractionDigits: digits };
  try {
    if (props['SHOW_UNIT'] !== false && /^[A-Z]{3}$/.test(currency)) return new Intl.NumberFormat(locale, { ...o, style: 'currency', currency }).format(v).replace(/\u00a0/g, ' ');
  } catch { /* moeda sem símbolo conhecido */ }
  return new Intl.NumberFormat(locale, o).format(v);
}
/** Transforma o valor lido em número (para barras e gráficos) e em texto, já com tamanho mínimo e unidade. */
export function readSensor(id: string, snap: SensorSnapshot, props: Props, locale: string, demo: boolean): Reading {
  const def = sensorDef(id);
  if (id === 'DATE.DAY' || id === 'DATE.HOUR') {
    const kind = id === 'DATE.DAY' ? 'date' : 'time';
    return { ...NONE, text: formatDate(demo ? DEMO_TIME : new Date(), String(props['FORMAT'] ?? 'medium'), kind, locale) };
  }
  if (id.startsWith('UPTIME.')) {
    const sec = demo ? DEMO_UPTIME : Number(snap['UPTIME.SECONDS'] ?? NaN);
    if (!Number.isFinite(sec)) return NONE;
    return { value: sec, text: id.endsWith('FORMATTED') ? uptimeText(sec) : String(sec), history: null };
  }
  const raw: SensorValue = snap[id] ?? null;
  const ready = snap[`${id}#text`];
  const history = Array.isArray(snap[`${id}#history`]) ? (snap[`${id}#history`] as number[]) : null;
  if (raw === null || Array.isArray(raw)) return { ...NONE, text: typeof ready === 'string' ? ready : null };
  if (typeof raw === 'string') return { ...NONE, text: raw };

  const min = Number(props['MIN_SIZE'] ?? def.minSize);
  const unit = props['SHOW_UNIT'] !== false;
  let value = raw, text: string;
  switch (def.format) {
    case 'int': value = Math.trunc(raw); text = String(value).padStart(min) + (unit ? def.unit : ''); break;
    case 'fixed2': text = fixed(raw, 2).padStart(min) + (unit ? def.unit : ''); break;
    case 'bytes': text = humanBytes(raw).join('').padStart(min); break;
    case 'rate': { const [n, u] = humanBytes(raw); text = `${n} ${u}/s`.padStart(min); break; }
    case 'money': text = money(raw, String(snap[`${parseMarket(id)?.key}#currency`] ?? ''), props, locale).padStart(min); break;
    case 'change': {
      const digits = Number(props['DECIMALS'] ?? 2);
      text = (new Intl.NumberFormat(locale, { signDisplay: 'exceptZero', minimumFractionDigits: digits, maximumFractionDigits: digits }).format(raw) + (unit ? '%' : '')).padStart(min);
      break;
    }
    default: text = String(raw).padStart(min);
  }
  return { value, text: typeof ready === 'string' ? ready : text, history };
}
/** Sobe ou desce? Usado para colorir cotações. */
export function trend(id: string, snap: SensorSnapshot): number {
  const m = parseMarket(id);
  return m ? Math.sign(Number(snap[`${m.key}:CHANGE`] ?? 0)) : 0;
}
