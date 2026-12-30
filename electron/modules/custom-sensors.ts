/** Sensores do usuário: um comando cujo resultado vira texto e, se houver um número nele, também gráfico. */
import { exec } from 'node:child_process';
import type { AppModule } from '../core/context.ts';
import { log } from '../core/log.ts';

let timer: NodeJS.Timeout | undefined;
export const customSensorsModule: AppModule = {
  id: 'custom-sensors',
  setup(ctx) {
    const last = new Map<string, number>();
    let wanted: string[] = [];
    // Os dois exemplos do programa original, usados pelo tema CustomDataExample.
    ctx.bus.emit('sensors:publish', {
      'CUSTOM.ExampleCustomNumericData': 75.845, 'CUSTOM.ExampleCustomNumericData#text': ' 75.8%', 'CUSTOM.ExampleCustomNumericData#suffix': '%',
      'CUSTOM.ExampleCustomTextOnlyData': `Node: ${process.versions.node}`,
    });
    ctx.bus.on('sensors:need', (ids: string[]) => { wanted = ids; });
    timer = setInterval(() => {
      for (const c of ctx.settings.get().customSensors) {
        const id = `CUSTOM.${c.id}`;
        if (!c.command || !wanted.includes(id) || Date.now() - (last.get(id) ?? 0) < Math.max(1, c.interval) * 1000 - 100) continue;
        last.set(id, Date.now());
        exec(c.command, { timeout: 10_000, windowsHide: true }, (err, out, why) => {
          // O comando em si fica de fora: pode ter uma senha dentro.
          if (err) log.warn('Sensores', `Sensor personalizado "${c.label}" falhou${err.killed ? ': demorou mais de 10 s' : ` (código ${err.code ?? '?'})`}`, String(why));
          const text = String(out).trim().split('\n')[0] ?? '';
          const n = parseFloat(text.replace(',', '.').match(/-?\d+(\.\d+)?/)?.[0] ?? 'NaN');
          ctx.bus.emit('sensors:publish', { [id]: err ? null : Number.isNaN(n) ? text : n, [`${id}#text`]: err ? null : text + c.unit, [`${id}#suffix`]: c.unit });
        });
      }
    }, 1000);
  },
  dispose() { clearInterval(timer); },
};
