import assert from 'node:assert/strict';
import { test } from 'node:test';
import { marketModule } from '../electron/modules/market.ts';

test('cotação: uma consulta a cada 10 minutos, ou em 1 minuto depois de uma falha', async (t) => {
  t.mock.timers.enable({ apis: ['setInterval', 'Date'] });
  let calls = 0, fail = false;
  t.mock.method(globalThis, 'fetch', async () => { calls++; return { ok: !fail, status: fail ? 500 : 200, json: async () => [{ id: 'bitcoin', current_price: 5, name: 'Bitcoin' }] }; });
  const on: Record<string, (ids: string[]) => void> = {};
  marketModule.setup({ handle: () => undefined, bus: { on: (k: string, f: (ids: string[]) => void) => { on[k] = f; }, emit: () => true } } as never);
  /** Passa o tempo de 3 em 3 segundos, como o relógio do módulo, deixando cada consulta terminar. */
  const pass = async (secs: number) => { for (let s = 0; s < secs; s += 3) { t.mock.timers.tick(3000); await new Promise((r) => setImmediate(r)); } };
  try {
    on['sensors:need'](['MARKET:crypto:bitcoin:brl:PRICE', 'MARKET:crypto:bitcoin:brl:HIGH']);
    await pass(594);
    assert.equal(calls, 1, 'logo ao abrir, e nada mais em quase 10 minutos');
    fail = true;
    await pass(9);
    assert.equal(calls, 2);
    await pass(54);
    assert.equal(calls, 2);
    fail = false;
    await pass(9);
    assert.equal(calls, 3, 'tentou de novo um minuto depois da falha');
    await pass(570);
    assert.equal(calls, 3);
  } finally { marketModule.dispose?.(); }
});
