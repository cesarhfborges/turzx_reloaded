import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sensorDef } from '../shared/catalog.ts';
import { barOf, drawable, scaleOf, tidy, trailPath } from '../src/app/features/sensors/trail.ts';

test('sensores: textos do jeito que se escreve aqui', () => {
  assert.deepEqual([tidy(' 6.2 G', true), tidy('1011.8M', true), tidy('3.5 M/s', true), tidy('477.0 B/s', true), tidy('0.0B', true), tidy('2.40 GHz', false), tidy('41°C', false)], ['6,2 GB', '1011,8 MB', '3,5 MB/s', '477,0 B/s', '0,0 B', '2,40 GHz', '41°C']);
});
test('sensores: a escala e o gráfico', () => {
  assert.deepEqual(scaleOf(sensorDef('CPU.PERCENTAGE'), [3, 5]), { low: 0, high: 100 });
  assert.deepEqual(scaleOf(sensorDef('NET.ETH.DOWNLOAD'), [0, 0]), { low: 0, high: 1 });
  assert.ok(scaleOf(sensorDef('NET.ETH.DOWNLOAD'), [100, 200]).high > 200);
  assert.deepEqual(['CPU.PERCENTAGE', 'NET.ETH.DOWNLOADED', 'MEMORY.TOTAL', 'DATE.HOUR', 'UPTIME.SECONDS'].map((i) => drawable(sensorDef(i))), [true, false, false, false, false]);
  assert.equal(drawable(sensorDef('MARKET:crypto:bitcoin:brl:PRICE')), false);
  assert.equal(trailPath([1, 2, 3], 0, 100, 2)!.from, 0, 'o histórico do dia ocupa a largura toda');
  assert.deepEqual(['MUSIC.VOLUME', 'MUSIC.PROGRESS', 'DISK.PERCENT', 'DISK.USED', 'DISK.FREE'].filter((i) => drawable(sensorDef(i))), [], 'nível e progresso não viram gráfico');
  assert.equal(barOf('CPU.PERCENTAGE'), undefined);
  assert.equal(trailPath([1], 0, 100), null);
  const t = trailPath([0, 100], 0, 100)!;
  assert.ok(t.line.endsWith('L100.00 0.00') && t.from > 98 && t.span === 60);
  assert.equal(trailPath(Array(300).fill(5), 0, 100)!.from, 0);
});
