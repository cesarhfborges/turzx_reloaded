import { LogBook, type LogLevel } from '../../shared/logs.ts';

/** Registros do app inteiro. Aparecem no painel Logs; avisos e erros também saem no terminal. */
export const book = new LogBook();
const say = (level: LogLevel) => (source: string, message: string, detail = ''): void => {
  book.add(level, source, message, detail);
  if (level === 'error') console.error(`${source}: ${message}`); else if (level === 'warn') console.warn(`${source}: ${message}`);
};
export const log = { error: say('error'), warn: say('warn'), info: say('info'), debug: say('debug') };

const PARTS: Record<string, string> = {
  config: 'Configurações', settings: 'Configurações', themes: 'Temas', media: 'Mídia', fonts: 'Fontes', sensors: 'Sensores', display: 'Display',
  system: 'Sistema', hwlibs: 'Bibliotecas', weather: 'Clima', market: 'Cotações', startup: 'Sistema', updates: 'Atualização', logs: 'Logs', music: 'Multimídia', notices: 'Multimídia', window: 'Janela',
};
/** Nome da parte do app que atende um canal, como `themes:save`. */
export const partOf = (channel: string): string => PARTS[channel.split(':')[0]] ?? 'App';

const LEVEL: Record<string, LogLevel> = { error: 'error', warning: 'warn', info: 'info', debug: 'debug' };
/** Mensagem do console de uma janela. `[Parte] texto` diz de onde ela veio. */
export function fromWindow(level: string, message: string, where = ''): void {
  const m = /^\[([^\]\n]{1,30})\] ([\s\S]+)$/.exec(message), l = LEVEL[level] ?? 'info';
  book.add(l, m?.[1] ?? 'Janela', m?.[2] ?? message, !m && (l === 'error' || l === 'warn') ? where : '');
}
