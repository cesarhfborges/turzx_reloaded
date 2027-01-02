import { cpus, freemem, loadavg, networkInterfaces, totalmem, uptime } from 'node:os';
import { statfsSync } from 'node:fs';
import { round1 } from '../../shared/pynum.ts';
import type { SensorSnapshot } from '../../shared/types.ts';
import type { AppContext, AppModule } from '../core/context.ts';
import { log } from '../core/log.ts';
import { run } from '../core/run.ts';
import * as linux from './linux-sensors.ts';
import { readLhm } from './lhm.ts';

const isLinux = process.platform === 'linux';
/** Uma leitura: quais dados ela atende, intervalo em segundos e a função que devolve os valores. */
interface Collector { needs: RegExp; every: number; read(ctx: AppContext): Promise<SensorSnapshot> | SensorSnapshot }

let osBefore: { idle: number; total: number } | null = null;
function genericCpu(): number {
  let idle = 0, total = 0;
  for (const c of cpus()) { idle += c.times.idle; total += Object.values(c.times).reduce((a, b) => a + b, 0); }
  const p = osBefore && total > osBefore.total ? 100 - ((idle - osBefore.idle) / (total - osBefore.total)) * 100 : NaN;
  osBefore = { idle, total };
  return round1(p);
}
let netBefore: { at: number; c: ReturnType<typeof linux.netCounters> } | null = null;
let gpuKind: 'nvidia' | 'amd' | 'none' | null = null;

const gpuValues = (g: Record<string, number>): SensorSnapshot => ({
  'GPU.PERCENTAGE': g['load'], 'GPU.MEMORY_USED': g['used'], 'GPU.MEMORY_TOTAL': g['total'], 'GPU.MEMORY_PERCENT': (g['used'] / g['total']) * 100,
  'GPU.TEMPERATURE': g['temp'], 'GPU.FAN_SPEED': g['fan'], 'GPU.FREQUENCY': g['mhz'] / 1000, 'GPU.FPS': NaN,
});
async function nvidia(): Promise<SensorSnapshot> {
  const out = await run('nvidia-smi', ['--query-gpu=utilization.gpu,memory.used,memory.total,temperature.gpu,fan.speed,clocks.gr', '--format=csv,noheader,nounits']);
  const rows = out.trim().split('\n').map((l) => l.split(',').map((v) => parseFloat(v)));
  const avg = (i: number) => rows.reduce((a, r) => a + r[i], 0) / rows.length;
  return gpuValues({ load: avg(0), used: avg(1), total: avg(2), temp: avg(3), fan: avg(4), mhz: avg(5) });
}
function diskUsage() {
  if (isLinux) return linux.disk('/');
  const s = statfsSync(process.platform === 'win32' ? 'C:\\' : '/');
  const used = (s.blocks - s.bfree) * s.bsize, free = s.bavail * s.bsize;
  return { used, free, percent: round1((used / (used + free)) * 100) };
}

export const COLLECTORS: Collector[] = [
  {
    needs: /^CPU\./, every: 1, read: (ctx) => {
      const load = isLinux ? linux.loadAverage() : loadavg();
      const chosen = ctx.config.get().config.CPU_FAN;
      const fans = isLinux ? linux.fans() : [];
      const fan = fans.find((f) => f.id === chosen) ?? fans.find((f) => linux.isCpuFan(f.id));
      return {
        'CPU.PERCENTAGE': isLinux ? linux.cpuPercent() : genericCpu(),
        'CPU.FREQUENCY': (isLinux ? linux.cpuFrequencyMhz() : cpus()[0]?.speed ?? NaN) / 1000,
        'CPU.LOAD.ONE': load[0], 'CPU.LOAD.FIVE': load[1], 'CPU.LOAD.FIFTEEN': load[2],
        'CPU.TEMPERATURE': isLinux ? linux.cpuTemperature() : NaN, 'CPU.FAN_SPEED': fan?.percent ?? NaN, 'CPU.FAN_SPEED#rpm': fan?.rpm ?? NaN,
      };
    },
  },
  {
    needs: /^GPU\./, every: 1, read: async () => {
      if (gpuKind === null || gpuKind === 'nvidia') {
        try { const v = await nvidia(); gpuKind = 'nvidia'; return v; } catch { gpuKind = isLinux && linux.amdGpu() ? 'amd' : 'none'; }
      }
      const amd = gpuKind === 'amd' ? linux.amdGpu() : null;
      return gpuValues(amd ?? { load: NaN, used: NaN, total: NaN, temp: NaN, fan: NaN, mhz: NaN });
    },
  },
  {
    needs: /^MEMORY\./, every: 1, read: () => {
      const m = isLinux ? linux.memory() : { total: totalmem(), available: freemem(), swap: NaN };
      const used = m.total - m.available;
      return {
        'MEMORY.VIRTUAL': round1((used / m.total) * 100), 'MEMORY.SWAP': m.swap, 'MEMORY.USED': used / 1048576,
        'MEMORY.FREE': m.available / 1048576, 'MEMORY.TOTAL': m.total / 1048576,
      };
    },
  },
  {
    needs: /^DISK\./, every: 1, read: () => {
      const d = diskUsage();
      return { 'DISK.PERCENT': d.percent, 'DISK.USED': d.used / 1e9, 'DISK.FREE': d.free / 1e9, 'DISK.TOTAL': (d.used + d.free) / 1e9 };
    },
  },
  {
    needs: /^NET\./, every: 1, read: (ctx) => {
      const out: SensorSnapshot = {};
      const now = { at: Date.now(), c: isLinux ? linux.netCounters() : {} };
      const { ETH, WLO } = ctx.config.get().config;
      for (const [card, name] of [['ETH', ETH], ['WLO', WLO]] as const) {
        const a = name ? now.c[name] : undefined, b = name ? netBefore?.c[name] : undefined;
        const secs = netBefore ? Math.max(0.2, (now.at - netBefore.at) / 1000) : 1;
        out[`NET.${card}.UPLOAD`] = a && b ? Math.max(0, (a.tx - b.tx) / secs) : 0;
        out[`NET.${card}.DOWNLOAD`] = a && b ? Math.max(0, (a.rx - b.rx) / secs) : 0;
        out[`NET.${card}.UPLOADED`] = a?.tx ?? 0;
        out[`NET.${card}.DOWNLOADED`] = a?.rx ?? 0;
      }
      netBefore = now;
      return out;
    },
  },
  { needs: /^UPTIME\./, every: 1, read: () => ({ 'UPTIME.SECONDS': Math.trunc(uptime()) }) },
  {
    needs: /^PING$/, every: 1, read: async (ctx) => {
      const host = String(ctx.config.get().config.PING ?? '');
      if (!/^[\w.:][\w.:-]*$/.test(host)) return { PING: NaN };
      const args = process.platform === 'win32' ? ['-n', '1', '-w', '2000', host] : ['-n', '-c', '1', '-W', '2', host];
      try {
        const ms = (await run('ping', args)).match(/(?:time|tempo)[=<]\s*([\d.,]+)/i)?.[1];
        return { PING: ms ? parseFloat(ms.replace(',', '.')) : NaN };
      } catch { return { PING: NaN }; }
    },
  },
];

const latest: SensorSnapshot = {};
const needs = new Map<string, string[]>();
const last = new Map<Collector, number>();
const busy = new Set<Collector>();
let timer: NodeJS.Timeout | undefined;

/** Um número que não pôde ser lido vira null e o item some da tela, como no original. */
export function publish(values: SensorSnapshot): void {
  for (const [k, v] of Object.entries(values)) latest[k] = typeof v === 'number' && !Number.isFinite(v) ? null : v;
}
export const needed = (): string[] => [...new Set([...needs.values()].flat())];

export const sensorsModule: AppModule = {
  id: 'sensors',
  setup(ctx) {
    // O uso da CPU compara duas leituras: a primeira é feita já, para a tela não abrir sem o número.
    if (isLinux) linux.cpuPercent();
    ctx.handle('sensors:latest', () => latest);
    ctx.handle('sensors:need', (owner, list) => { needs.set(owner, list); ctx.bus.emit('sensors:need', needed()); });
    ctx.bus.on('sensors:publish', publish);
    timer = setInterval(() => {
      const want = needed(), now = Date.now();
      for (const c of COLLECTORS) {
        if (busy.has(c) || now - (last.get(c) ?? 0) < c.every * 1000 - 100 || !want.some((w) => c.needs.test(w))) continue;
        last.set(c, now);
        busy.add(c);
        Promise.resolve().then(() => c.read(ctx)).then(publish).catch((e) => log.warn('Sensores', e.message)).finally(() => busy.delete(c));
      }
      if (process.platform === 'win32' && ['AUTO', 'LHM'].includes(ctx.config.get().config.HW_SENSORS))
        readLhm(ctx.config.get().config.CPU_FAN).then((v) => v && publish(v)).catch(() => undefined);
      ctx.emit('sensors:data', latest);
    }, 1000);
  },
  dispose() { clearInterval(timer); },
};
export const interfaceNames = () => (isLinux ? Object.keys(linux.netCounters()) : Object.keys(networkInterfaces()));
