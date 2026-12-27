/** Windows: lê o LibreHardwareMonitor pelo servidor web dele (Options > Remote Web Server, porta 8085). */
import type { SensorSnapshot } from '../../shared/types.ts';

interface Node { Text?: string; Value?: string; SensorId?: string; Children?: Node[] }
const value = (n?: Node) => parseFloat((n?.Value ?? '').replace(/[^\d.,-]/g, '').replace(',', '.'));

export function mapLhm(root: Node): SensorSnapshot {
  const all: Node[] = [];
  const walk = (n: Node) => { if (n.SensorId) all.push(n); n.Children?.forEach(walk); };
  walk(root);
  const find = (id: RegExp, text: RegExp) => all.find((n) => id.test(n.SensorId!) && text.test(n.Text ?? ''));
  const out: SensorSnapshot = {
    'CPU.PERCENTAGE': value(find(/cpu.*\/load\//, /^CPU Total/)),
    'CPU.TEMPERATURE': value(find(/cpu.*\/temperature\//, /Package|Tctl|Core Average/)),
    'CPU.FAN_SPEED': value(find(/\/control\//, /CPU/i)),
    'CPU.FAN_SPEED#rpm': value(find(/\/fan\//, /CPU/i)),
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
export async function readLhm(): Promise<SensorSnapshot | null> {
  const r = await fetch('http://127.0.0.1:8085/data.json', { signal: AbortSignal.timeout(900) });
  return r.ok ? mapLhm((await r.json()) as Node) : null;
}
