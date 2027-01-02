/** Windows: música, volume e avisos, lidos por assets/windows/multimedia.ps1 (o PowerShell já vem com o sistema). Uma linha de JSON por mensagem. */
import { type ChildProcess, spawn } from 'node:child_process';
import { join } from 'node:path';
import { app } from 'electron';
import { type Notice, plainText } from '../../shared/multimedia.ts';

export interface WinSession {
  id: string; name: string; status: string; title: string; artist: string; album: string;
  /** Segundos; `at` é o instante (ms) em que o programa informou a posição, ou 0. */
  length: number; position: number; at: number; next: boolean; previous: boolean; seek: boolean;
}
export type WinMessage =
  | { type: 'state'; ok: boolean; why: string } | { type: 'sessions'; list: WinSession[] } | { type: 'volume'; volume: number | null; muted: boolean }
  | { type: 'cover'; key: string; data: string } | { type: 'notice'; id: string; app: string; title: string; body: string };

/** Sem nome no menu Iniciar, sobra o identificador: "Spotify.exe" ou "Empresa.Programa_abc!App". */
export function programName(s: { id: string; name: string }): string {
  if (s.name) return s.name;
  const [pack, part] = s.id.split('!');
  return part && part !== 'App' ? part : (pack.split('\\').at(-1)!.replace(/\.exe$/i, '').split('_')[0].split('.').at(-1) || s.id);
}
export function winNotice(m: Extract<WinMessage, { type: 'notice' }>): Notice | null {
  const title = plainText(m.title).slice(0, 200), body = plainText(m.body).slice(0, 600);
  return title || body ? { id: m.id, app: plainText(m.app), title, body, at: Date.now() } : null;
}
export const deniedText = (why: string): string => (/denied|negado|0x80070005/i.test(why)
  ? 'O Windows não permite. Libere em Configurações do Windows > Privacidade e segurança > Notificações.' : `O sistema não deixou ler: ${why}`);

/** Volta sozinho se cair, e termina junto com o app: o script sai quando a entrada dele fecha. */
export class WindowsMedia {
  private child: ChildProcess | null = null;
  private again: NodeJS.Timeout | undefined;
  private on = false;
  private readonly mode: 'music' | 'notices';
  private readonly got: (m: WinMessage) => void;
  constructor(mode: 'music' | 'notices', got: (m: WinMessage) => void) { this.mode = mode; this.got = got; }

  start(): void { if (!this.on) { this.on = true; this.open(); } }
  stop(): void {
    this.on = false;
    clearTimeout(this.again);
    this.child?.stdin?.end();
    this.child?.kill();
    this.child = null;
  }
  send(o: object): void { if (this.child?.stdin?.writable) this.child.stdin.write(`${JSON.stringify(o)}\n`); }
  private open(): void {
    const exe = join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
    const p = spawn(exe, ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', join(app.getAppPath(), 'assets', 'windows', 'multimedia.ps1'), '-Mode', this.mode], { windowsHide: true });
    this.child = p;
    let text = '', errors = '';
    p.stdin.on('error', () => undefined);
    p.stdout.setEncoding('utf8').on('data', (d: string) => {
      if (this.child !== p) return;
      const lines = (text += d).split('\n');
      text = lines.pop()!;
      for (const l of lines) {
        let m: WinMessage;
        try { m = JSON.parse(l); } catch { continue; }
        this.got(m);
      }
    });
    p.stderr.setEncoding('utf8').on('data', (d: string) => { errors = (errors + d).slice(-300); });
    p.on('error', (e) => { errors = e.message; });
    p.on('close', () => {
      if (!this.on || this.child !== p) return;
      if (errors.trim()) this.got({ type: 'state', ok: false, why: errors.trim() });
      this.again = setTimeout(() => this.open(), 5000);
    });
  }
}
