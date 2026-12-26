import { execFile, spawn } from 'node:child_process';
import { accessSync, constants } from 'node:fs';
import { delimiter, join } from 'node:path';

export const run = (cmd: string, args: string[], timeout = 4000): Promise<string> =>
  new Promise((ok, fail) => execFile(cmd, args, { timeout, windowsHide: true, maxBuffer: 1 << 20 }, (e, out) => (e ? fail(e) : ok(out))));

export function which(cmd: string): string | null {
  const names = process.platform === 'win32' ? [`${cmd}.exe`, `${cmd}.cmd`] : [cmd];
  for (const dir of [...(process.env['PATH'] ?? '').split(delimiter), '/usr/sbin', '/sbin'])
    for (const n of names) {
      try { accessSync(join(dir, n), constants.X_OK); return join(dir, n); } catch { /* próximo */ }
    }
  return null;
}
export function stream(cmd: string, args: string[], onText: (t: string) => void): Promise<number> {
  return new Promise((ok) => {
    const p = spawn(cmd, args, { windowsHide: true });
    p.stdout.on('data', (d) => onText(String(d)));
    p.stderr.on('data', (d) => onText(String(d)));
    p.on('error', (e) => { onText(`${e.message}\n`); ok(-1); });
    p.on('close', (c) => ok(c ?? -1));
  });
}
