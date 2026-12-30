/** Registros do app: o que aconteceu, quando e em qual parte. Ficam só na memória, até a pessoa salvar em arquivo. */
export type LogLevel = 'error' | 'warn' | 'info' | 'debug';
export interface LogEntry {
  id: number; level: LogLevel; source: string; text: string;
  /** Linhas que só aparecem ao abrir o registro: pilha de um erro, saída de um comando. */
  detail: string;
  at: number;
  /** Quantas vezes se repetiu e quando foi a última. */
  count: number; last: number;
}
export const LEVELS: { id: LogLevel; label: string; icon: string }[] = [
  { id: 'error', label: 'Erros', icon: 'pi-times-circle' }, { id: 'warn', label: 'Avisos', icon: 'pi-exclamation-triangle' },
  { id: 'info', label: 'Informações', icon: 'pi-info-circle' }, { id: 'debug', label: 'Detalhes', icon: 'pi-code' },
];
/** Quantos registros ficam guardados; os mais antigos saem primeiro. */
export const LOG_LIMIT = 1000;
/** Um erro que se repete a cada segundo vira um contador, mesmo com outros poucos registros no meio. */
const NEAR = 8, DETAIL = 20_000;

/** Chaves em endereços nunca entram nos registros, que a pessoa pode copiar e enviar a alguém. */
export const redact = (t: string): string => t.replace(/([?&](?:appid|api_?key|key|token|password)=)[^&\s"']+/gi, '$1•••');

/** Junta registros novos ou atualizados aos que já existem, em ordem e sem passar do limite. */
export function mergeLogs(old: LogEntry[], fresh: LogEntry[]): LogEntry[] {
  const all = new Map(old.map((e) => [e.id, e]));
  for (const e of fresh) all.set(e.id, e);
  return [...all.values()].sort((a, b) => a.id - b.id).slice(-LOG_LIMIT);
}

export class LogBook {
  private list: LogEntry[] = [];
  private next = 1;
  /** Chamada a cada registro novo ou repetido. */
  onAdd: (e: LogEntry) => void = () => undefined;

  add(level: LogLevel, source: string, message: string, detail = '', at = Date.now()): LogEntry {
    const [first, ...rest] = redact(message).trim().split('\n');
    const text = first.slice(0, 2000), more = [rest.join('\n'), redact(detail)].filter((t) => t.trim()).join('\n').slice(0, DETAIL);
    const i = this.list.findLastIndex((e, n) => n >= this.list.length - NEAR && e.level === level && e.source === source && e.text === text && e.detail === more);
    let e: LogEntry;
    if (i >= 0) { e = { ...this.list[i], count: this.list[i].count + 1, last: at }; this.list[i] = e; }
    else {
      e = { id: this.next++, level, source, text, detail: more, at, count: 1, last: at };
      this.list.push(e);
      if (this.list.length > LOG_LIMIT) this.list.shift();
    }
    this.onAdd(e);
    return e;
  }
  all(): LogEntry[] { return [...this.list]; }
  clear(): void { this.list = []; }
}

const plain = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
export interface LogFilter { levels: LogLevel[]; source: string; text: string }
/** Todas as palavras precisam aparecer. Com "-" na frente, a palavra não pode aparecer, como no navegador. */
export function filterLogs(list: LogEntry[], f: LogFilter): LogEntry[] {
  const words = plain(f.text).split(/\s+/).filter((w) => w && w !== '-');
  return list.filter((e) => {
    if (!f.levels.includes(e.level) || (f.source && e.source !== f.source)) return false;
    if (!words.length) return true;
    const t = plain(`${e.source} ${e.text} ${e.detail}`);
    return words.every((w) => (w.startsWith('-') ? !t.includes(w.slice(1)) : t.includes(w)));
  });
}

const pad = (n: number, size = 2) => String(n).padStart(size, '0');
export const logTime = (at: number): string => { const d = new Date(at); return `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}.${pad(d.getMilliseconds(), 3)}`; };
export const logDay = (at: number): string => { const d = new Date(at); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const NAMES: Record<LogLevel, string> = { error: 'ERRO', warn: 'AVISO', info: 'INFO', debug: 'DETALHE' };
/** Texto para copiar ou salvar. */
export const logText = (list: LogEntry[]): string => list.map((e) =>
  `${logDay(e.at)} ${logTime(e.at)} ${NAMES[e.level].padEnd(7)} [${e.source}] ${e.text}${e.count > 1 ? ` (${e.count} vezes, última às ${logTime(e.last)})` : ''}${e.detail ? `\n${e.detail.trimEnd().replace(/^/gm, '    ')}` : ''}\n`).join('');
