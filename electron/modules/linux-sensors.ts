/** Leituras diretas do Linux (/proc e /sys), com as mesmas contas que o programa original faz pelas bibliotecas Python. */
import { round1 } from '../../shared/pynum.ts';
import { readFileSync, readdirSync, readlinkSync, statfsSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { FanInfo } from '../../shared/types.ts';

const text = (f: string): string | null => { try { return readFileSync(f, 'utf8').trim(); } catch { return null; } };
const num = (f: string): number => { const t = text(f); return t === null || t === '' ? NaN : Number(t); };
const ls = (d: string): string[] => { try { return readdirSync(d); } catch { return []; } };
const HWMON = '/sys/class/hwmon';
const byNumber = (a: string, b: string) => a.localeCompare(b, 'en', { numeric: true });
const chips = () => ls(HWMON).sort(byNumber).map((d) => ({ dir: join(HWMON, d), name: text(join(HWMON, d, 'name')) ?? d }));

let before: { total: number; busy: number } | null = null;
let lastPercent = NaN;
export function cpuPercent(): number {
  const f = (text('/proc/stat') ?? '').split('\n')[0].trim().split(/\s+/).slice(1).map(Number);
  // guest (8) e guest_nice (9) já estão somados em user e nice; iowait (4) conta como ocioso.
  const total = f.slice(0, 8).reduce((a, b) => a + b, 0);
  const now = { total, busy: total - f[3] - f[4] };
  if (before && now.total > before.total) lastPercent = round1(Math.min(100, Math.max(0, ((now.busy - before.busy) / (now.total - before.total)) * 100)));
  before = now;
  return lastPercent;
}
export function cpuFrequencyMhz(): number {
  const base = '/sys/devices/system/cpu/cpufreq';
  const v = ls(base).filter((d) => d.startsWith('policy')).map((d) => num(join(base, d, 'scaling_cur_freq')) / 1000).filter((n) => n > 0);
  if (v.length) return v.reduce((a, b) => a + b, 0) / v.length;
  const m = [...(text('/proc/cpuinfo') ?? '').matchAll(/^cpu MHz\s*:\s*([\d.]+)/gm)].map((x) => Number(x[1]));
  return m.length ? m.reduce((a, b) => a + b, 0) / m.length : NaN;
}
export const loadAverage = (): number[] => (text('/proc/loadavg') ?? '').split(' ').slice(0, 3).map(Number);
export function cpuTemperature(): number {
  const all = chips();
  for (const want of ['coretemp', 'k10temp', 'cpu_thermal', 'zenpower']) {
    const c = all.find((x) => x.name === want);
    const first = c && ls(c.dir).filter((f) => /^temp\d+_input$/.test(f)).sort(byNumber)[0];
    if (c && first) return num(join(c.dir, first)) / 1000;
  }
  return NaN;
}
export function fans(): FanInfo[] {
  const out: FanInfo[] = [];
  for (const c of chips()) for (const f of ls(c.dir).filter((x) => /^fan\d+_input$/.test(x)).sort(byNumber)) {
    const base = join(c.dir, f.replace('_input', ''));
    const rpm = num(`${base}_input`);
    if (Number.isNaN(rpm)) continue;
    // Sem o máximo informado pela placa, o original aproxima pela faixa de rotação.
    const max = num(`${base}_max`) || (rpm > 2200 ? 3000 : rpm > 1500 ? 2200 : 1500);
    const min = num(`${base}_min`) || 0;
    out.push({ id: `${c.name}/${text(`${base}_label`) ?? basename(base)}`, rpm, percent: Math.trunc(((rpm - min) / (max - min)) * 100) });
  }
  return out;
}
export const isCpuFan = (id: string) => /cpu|proc/i.test(id);
export function memory(): { total: number; available: number; swap: number } {
  const t = text('/proc/meminfo') ?? '';
  const kb = (k: string) => Number(t.match(new RegExp(`^${k}:\\s+(\\d+)`, 'm'))?.[1] ?? NaN) * 1024;
  const st = kb('SwapTotal');
  return { total: kb('MemTotal'), available: kb('MemAvailable'), swap: st ? round1(((st - kb('SwapFree')) / st) * 100) : 0 };
}
export function disk(path = '/'): { used: number; free: number; percent: number } {
  const s = statfsSync(path);
  const used = (s.blocks - s.bfree) * s.bsize, free = s.bavail * s.bsize;
  return { used, free, percent: round1((used / (used + free)) * 100) };
}
export function netCounters(): Record<string, { rx: number; tx: number }> {
  const out: Record<string, { rx: number; tx: number }> = {};
  for (const l of (text('/proc/net/dev') ?? '').split('\n').slice(2)) {
    const i = l.lastIndexOf(':');
    const f = l.slice(i + 1).trim().split(/\s+/).map(Number);
    if (i > 0 && f.length > 8) out[l.slice(0, i).trim()] = { rx: f[0], tx: f[8] };
  }
  return out;
}
export function amdGpu(): Record<string, number> | null {
  for (const c of ls('/sys/class/drm').filter((x) => /^card\d+$/.test(x)).sort(byNumber)) {
    const d = join('/sys/class/drm', c, 'device');
    if (text(join(d, 'vendor')) !== '0x1002') continue;
    const h = ls(join(d, 'hwmon'))[0];
    const hw = h ? join(d, 'hwmon', h) : '';
    const used = num(join(d, 'mem_info_vram_used')), total = num(join(d, 'mem_info_vram_total'));
    return {
      load: num(join(d, 'gpu_busy_percent')), used: used / 1048576, total: total / 1048576, temp: num(join(hw, 'temp1_input')) / 1000,
      mhz: num(join(hw, 'freq1_input')) / 1e6, fan: (num(join(hw, 'pwm1')) / 255) * 100,
    };
  }
  return null;
}
const PCI = '/sys/bus/pci/devices';
/** Há uma placa de vídeo deste fabricante? (classe PCI 0x03 = vídeo) */
export const hasGpuFrom = (vendor: string): boolean =>
  ls(PCI).some((d) => text(join(PCI, d, 'vendor')) === vendor && (text(join(PCI, d, 'class')) ?? '').startsWith('0x03'));

/** Programa que já está com a porta aberta (o original rodando ao mesmo tempo, por exemplo). */
export function whoUses(port: string): string | null {
  for (const pid of ls('/proc').filter((p) => /^\d+$/.test(p) && Number(p) !== process.pid)) {
    for (const fd of ls(`/proc/${pid}/fd`)) {
      try {
        if (readlinkSync(`/proc/${pid}/fd/${fd}`) === port) return (text(`/proc/${pid}/cmdline`) ?? pid).replaceAll('\0', ' ').trim();
      } catch { /* processo acabou */ }
    }
  }
  return null;
}
