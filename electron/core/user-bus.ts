/** Conversa com os outros programas da pessoa (D-Bus, só no Linux) pelo busctl, que já vem com o systemd. */
import { spawn, type ChildProcess } from 'node:child_process';
import { run, which } from './run.ts';

/** Programa que fica escutando: nunca sobrevive ao app, mesmo que ele feche de repente. */
export function listener(cmd: string, args: string[]): ChildProcess {
  const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] }), stop = () => { p.kill(); };
  process.once('exit', stop);
  p.once('close', () => process.off('exit', stop));
  return p;
}
export const hasBus = (): boolean => process.platform === 'linux' && !!which('busctl');
export const NO_BUS = process.platform === 'linux' ? 'Falta o programa busctl, que faz parte do systemd.' : 'Por enquanto, só funciona no Linux.';

/** O busctl devolve cada valor como { type, data }, em qualquer nível. */
export function unwrap(v: any): any {
  if (Array.isArray(v)) return v.map(unwrap);
  if (!v || typeof v !== 'object') return v;
  if ('type' in v && 'data' in v && Object.keys(v).length === 2) return unwrap(v.data);
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, unwrap(x)]));
}
export async function call(service: string, path: string, iface: string, method: string, types = '', ...args: (string | number)[]): Promise<any[]> {
  const out = await run('busctl', ['--user', '--json=short', 'call', service, path, iface, method, ...(types ? [types, ...args.map(String)] : [])], 3000);
  return out.trim() ? unwrap(JSON.parse(out).data) : [];
}

const MAX = 16 << 20;
/** Escuta mensagens do barramento e volta sozinho se a escuta cair. */
export class BusWatch {
  private child: ChildProcess | null = null;
  private again: NodeJS.Timeout | undefined;
  private on = false;
  private readonly matches: string[];
  private readonly got: (m: any) => void;
  private readonly state: (ok: boolean, why: string) => void;
  constructor(matches: string[], got: (m: any) => void, state: (ok: boolean, why: string) => void) { this.matches = matches; this.got = got; this.state = state; }

  start(): void {
    if (this.on) return;
    this.on = true;
    this.open();
  }
  stop(): void {
    this.on = false;
    clearTimeout(this.again);
    this.child?.kill();
    this.child = null;
  }
  private open(): void {
    const p = listener('busctl', ['--user', '--json=short', 'monitor', ...this.matches.map((m) => `--match=${m}`)]);
    this.child = p;
    let text = '', errors = '';
    // O busctl não diz quando começou: se não reclamou neste tempo, está escutando.
    const ready = setTimeout(() => { if (this.child === p) this.state(true, ''); }, 600);
    p.stdout!.setEncoding('utf8').on('data', (d: string) => {
      text += d;
      const lines = text.split('\n');
      text = lines.pop()!;
      if (text.length > MAX) text = '';
      for (const l of lines) if (l.startsWith('{')) { try { this.got(JSON.parse(l)); } catch { /* mensagem estranha: ignora */ } }
    });
    p.stderr!.setEncoding('utf8').on('data', (d: string) => { errors = (errors + d).slice(-300); });
    p.on('error', (e) => { errors = e.message; });
    p.on('close', () => {
      clearTimeout(ready);
      if (!this.on || this.child !== p) return;
      this.state(false, errors.trim() || 'A escuta foi interrompida.');
      this.again = setTimeout(() => this.open(), 5000);
    });
  }
}
