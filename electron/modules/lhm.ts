/** Windows: lê o LibreHardwareMonitor pelo servidor web dele (Options > Remote Web Server, porta 8085), e o abre já com o servidor ligado. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { userInfo } from 'node:os';
import { join } from 'node:path';
import { app } from 'electron';
import type { FanInfo, SensorSnapshot } from '../../shared/types.ts';
import { stream, which } from '../core/run.ts';
import { writeAtomic } from '../core/stores.ts';

const EXE = 'LibreHardwareMonitor.exe', URL = 'http://127.0.0.1:8085/data.json';

interface Node { Text?: string; Value?: string; SensorId?: string; Children?: Node[] }
const value = (n?: Node) => parseFloat((n?.Value ?? '').replace(/[^\d.,-]/g, '').replace(',', '.'));

function sensors(root: Node): Node[] {
  const all: Node[] = [];
  const walk = (n: Node) => { if (n.SensorId) all.push(n); n.Children?.forEach(walk); };
  walk(root);
  return all;
}
/** As ventoinhas da placa-mãe que têm rotação e porcentagem. Muitas placas não dizem qual é a da CPU: a pessoa escolhe em Configurações. */
export function lhmFans(root: Node): FanInfo[] {
  const all = sensors(root);
  return all.flatMap((n) => {
    const m = n.SensorId!.match(/^(?!\/gpu)\/(?:.+\/)?([^/]+)\/\d+\/fan\/\d+$/), percent = value(all.find((c) => c.SensorId === n.SensorId!.replace('/fan/', '/control/')));
    return m && value(n) > 0 && Number.isFinite(percent) ? [{ id: `${m[1]}/${n.Text}`, percent: Math.round(percent), rpm: Math.round(value(n)) }] : [];
  });
}
export const isLhmCpuFan = (id: string): boolean => /\/.*cpu/i.test(id);
let fans: FanInfo[] = [];
/** Como estavam na última leitura. */
export const lastFans = (): FanInfo[] => fans;

export function mapLhm(root: Node, chosenFan = ''): SensorSnapshot {
  const all = sensors(root), list = lhmFans(root), fan = list.find((f) => f.id === chosenFan) ?? list.find((f) => isLhmCpuFan(f.id));
  const find = (id: RegExp, text: RegExp) => all.find((n) => id.test(n.SensorId!) && text.test(n.Text ?? ''));
  const out: SensorSnapshot = {
    'CPU.PERCENTAGE': value(find(/cpu.*\/load\//, /^CPU Total/)),
    'CPU.TEMPERATURE': value([/Package/, /Tctl/, /Core Average/].map((t) => find(/cpu.*\/temperature\//, t)).find((n) => !!n)),
    'CPU.FAN_SPEED': fan?.percent ?? NaN,
    'CPU.FAN_SPEED#rpm': fan?.rpm ?? NaN,
    'GPU.PERCENTAGE': value(find(/gpu.*\/load\//, /GPU Core/)),
    'GPU.TEMPERATURE': value(find(/gpu.*\/temperature\//, /GPU Core/)),
    'GPU.MEMORY_USED': value(find(/gpu.*\/smalldata\//, /Memory Used/)),
    'GPU.MEMORY_TOTAL': value(find(/gpu.*\/smalldata\//, /Memory Total/)),
    'GPU.FAN_SPEED': value(find(/gpu.*\/control\//, /./)),
    'GPU.FREQUENCY': value(find(/gpu.*\/clock\//, /GPU Core/)) / 1000,
    'GPU.FPS': value(find(/gpu.*\/factor\//, /FPS/)),
  };
  out['GPU.MEMORY_PERCENT'] = (Number(out['GPU.MEMORY_USED']) / Number(out['GPU.MEMORY_TOTAL'])) * 100;
  return Object.fromEntries(Object.entries(out).filter(([, v]) => Number.isFinite(v as number)));
}
export async function readLhm(chosenFan = ''): Promise<SensorSnapshot | null> {
  const r = await fetch(URL, { signal: AbortSignal.timeout(900) });
  if (!r.ok) return null;
  const root = (await r.json()) as Node;
  fans = lhmFans(root);
  return mapLhm(root, chosenFan);
}

export const lhmAnswers = (): Promise<boolean> => fetch(URL, { signal: AbortSignal.timeout(900) }).then((r) => r.ok).catch(() => false);
/** Onde ele está. O PATH do app pode ser de antes da instalação: procura também na pasta do winget. */
export function findLhm(): string | null {
  const packs = join(process.env['LOCALAPPDATA'] ?? '', 'Microsoft', 'WinGet', 'Packages');
  let dirs: string[] = [];
  try { dirs = readdirSync(packs).filter((d) => d.startsWith('LibreHardwareMonitor.')).map((d) => join(packs, d)); } catch { /* sem winget */ }
  dirs.push(...[process.env['ProgramFiles'], process.env['ProgramFiles(x86)']].filter((d) => !!d).map((d) => join(d!, 'LibreHardwareMonitor')));
  return dirs.map((d) => join(d, EXE)).find((f) => existsSync(f)) ?? which('LibreHardwareMonitor');
}

/** As configurações dele com o servidor web ligado. O resto do que a pessoa escolheu fica como está. */
export function withServer(xml: string): string {
  const base = /<appSettings\s*>[\s\S]*<\/appSettings>/.test(xml) ? xml : '<?xml version="1.0" encoding="utf-8"?>\n<configuration>\n  <appSettings>\n  </appSettings>\n</configuration>\n';
  const put = (s: string, key: string, value: string, force: boolean) => {
    const old = new RegExp(`<add\\s+key="${key}"\\s+value="[^"]*"\\s*/>`), line = `<add key="${key}" value="${value}" />`;
    if (old.test(s)) return force ? s.replace(old, line) : s;
    return s.replace('</appSettings>', `  ${line}\n  </appSettings>`);
  };
  return put(put(put(base, 'runWebServerMenuItem', 'true', true), 'listenerPort', '8085', true), 'startMinMenuItem', 'true', false);
}
/** Liga o servidor, abre o programa e o deixa abrindo com o Windows, com um só pedido de administrador. Devolve o que deu errado, ou vazio. */
export async function openLhm(exe: string): Promise<string> {
  const file = exe.replace(/\.exe$/i, '.config');
  try { writeAtomic(file, withServer(existsSync(file) ? readFileSync(file, 'utf8').replace(/^\uFEFF/, '') : '')); }
  catch (e) { return `Não consegui gravar as configurações dele: ${(e as Error).message}`; }
  const q = (t: string) => `'${t.replace(/'/g, "''")}'`, user = `${process.env['USERDOMAIN'] ?? '.'}\\${userInfo().username}`;
  const args = `-NoProfile -NonInteractive -ExecutionPolicy Bypass -File "${join(app.getAppPath(), 'assets', 'windows', 'lhm.ps1')}" -Exe "${exe}" -User "${user}"`;
  // O código 1 é a recusa do pedido; os outros vêm do script.
  const code = await stream('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
    `try { $p = Start-Process powershell.exe -Verb RunAs -WindowStyle Hidden -Wait -PassThru -ArgumentList ${q(args)} -ErrorAction Stop; exit $p.ExitCode } catch { exit 1 }`], () => undefined);
  if (code === 1) return 'O pedido de permissão do Windows foi recusado ou fechado.';
  if (code) return `O Windows não deixou abrir o LibreHardwareMonitor (erro ${code}).`;
  for (let i = 0; i < 30; i++) {
    if (await lhmAnswers()) return '';
    await new Promise((ok) => setTimeout(ok, 1000));
  }
  return 'Ele foi aberto, mas não respondeu na porta 8085. Veja se outro programa usa essa porta ou se o servidor dele pede senha.';
}
