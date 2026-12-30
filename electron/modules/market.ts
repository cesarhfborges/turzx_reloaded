/** Cotações: criptomoedas pela CoinGecko; ações, fundos e índices pelo Yahoo Finance. Nenhum dos dois pede chave. */
import { parseMarket, type MarketRef } from '../../shared/catalog.ts';
import type { MarketAsset, SensorSnapshot } from '../../shared/types.ts';
import type { AppModule } from '../core/context.ts';
import { log } from '../core/log.ts';

/** De quanto em quanto tempo cada ativo é consultado; se a consulta falhar, tenta de novo antes. */
export const EVERY = 10 * 60_000, RETRY = 60_000;
const COINGECKO = 'https://api.coingecko.com/api/v3';
const YAHOO = 'https://query1.finance.yahoo.com';

async function json(url: string): Promise<any> {
  const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(12_000) });
  if (r.status === 429) throw new Error('O serviço de cotações pediu para aguardar. Tente de novo em um minuto.');
  if (!r.ok) throw new Error(`O serviço de cotações respondeu com erro ${r.status}.`);
  return r.json();
}
export interface Quote { price: number; change: number; high: number; low: number; name: string; currency: string; history: number[] }

export function quoteValues(key: string, q: Quote): SensorSnapshot {
  const range = q.high > q.low ? Math.min(100, Math.max(0, ((q.price - q.low) / (q.high - q.low)) * 100)) : 50;
  return {
    [`${key}:PRICE`]: q.price, [`${key}:CHANGE`]: q.change, [`${key}:HIGH`]: q.high, [`${key}:LOW`]: q.low, [`${key}:RANGE`]: range,
    [`${key}:NAME`]: q.name, [`${key}:PRICE#history`]: q.history, [`${key}#currency`]: q.currency.toUpperCase(),
  };
}
export function parseCoin(c: any, currency: string): Quote {
  // A série vem em dólar: é ajustada para terminar no preço atual, na moeda escolhida. Ficam as últimas 24 horas.
  const spark: number[] = (c.sparkline_in_7d?.price ?? []).slice(-25);
  const k = spark.length ? c.current_price / spark[spark.length - 1] : 1;
  return {
    price: c.current_price, change: c.price_change_percentage_24h ?? 0, high: c.high_24h ?? c.current_price, low: c.low_24h ?? c.current_price,
    name: c.name, currency, history: spark.map((v) => v * k),
  };
}
export function parseStock(d: any): Quote {
  const r = d.chart?.result?.[0];
  if (!r) throw new Error(d.chart?.error?.description ?? 'Ativo não encontrado.');
  const m = r.meta;
  const closes: number[] = (r.indicators?.quote?.[0]?.close ?? []).filter((v: any) => typeof v === 'number');
  const price = m.regularMarketPrice, prev = m.chartPreviousClose ?? m.previousClose ?? price;
  return {
    price, change: prev ? (price / prev - 1) * 100 : 0, high: m.regularMarketDayHigh ?? Math.max(price, ...closes),
    low: m.regularMarketDayLow ?? Math.min(price, ...closes), name: m.longName ?? m.shortName ?? m.symbol, currency: m.currency ?? 'USD', history: closes,
  };
}
export async function fetchQuotes(refs: MarketRef[]): Promise<SensorSnapshot> {
  const out: SensorSnapshot = {};
  const coins = refs.filter((r) => r.kind === 'crypto');
  const jobs = [...new Set(coins.map((r) => r.currency))].map(async (cur) => {
    const list = coins.filter((r) => r.currency === cur);
    const ids = list.map((r) => encodeURIComponent(r.symbol)).join(',');
    for (const c of await json(`${COINGECKO}/coins/markets?vs_currency=${encodeURIComponent(cur || 'usd')}&ids=${ids}&sparkline=true`))
      for (const r of list) if (r.symbol === c.id) Object.assign(out, quoteValues(r.key, parseCoin(c, cur || 'usd')));
  });
  for (const r of refs.filter((x) => x.kind === 'stock'))
    jobs.push(json(`${YAHOO}/v8/finance/chart/${encodeURIComponent(r.symbol)}?range=1d&interval=5m`).then((d) => { Object.assign(out, quoteValues(r.key, parseStock(d))); }));
  for (const j of await Promise.allSettled(jobs)) if (j.status === 'rejected') log.warn('Cotações', j.reason?.message ?? String(j.reason));
  return out;
}
/** O ativo está na hora de ser consultado? `at` é quando foi a última consulta e `ok`, se ela trouxe o preço. */
export const due = (last: { at: number; ok: boolean } | undefined, now: number): boolean => !last || now - last.at >= (last.ok ? EVERY : RETRY);
export async function searchAssets(kind: 'crypto' | 'stock', query: string): Promise<MarketAsset[]> {
  const q = encodeURIComponent(query.trim());
  if (!q) return [];
  if (kind === 'crypto') return ((await json(`${COINGECKO}/search?query=${q}`)).coins ?? []).slice(0, 12)
    .map((c: any) => ({ kind, symbol: c.id, ticker: c.symbol, name: c.name, currency: 'brl' }));
  return ((await json(`${YAHOO}/v1/finance/search?q=${q}&quotesCount=12&newsCount=0`)).quotes ?? [])
    .filter((x: any) => x.symbol && x.quoteType !== 'OPTION')
    .map((x: any) => ({ kind, symbol: x.symbol, ticker: x.symbol.replace(/\.SA$/, ''), name: `${x.longname ?? x.shortname ?? x.symbol} (${x.exchDisp ?? x.exchange})`, currency: '' }));
}

let timer: NodeJS.Timeout | undefined;
export const marketModule: AppModule = {
  id: 'market',
  setup(ctx) {
    const seen = new Map<string, { at: number; ok: boolean }>();
    let running = false;
    let wanted: string[] = [];
    const tick = async () => {
      if (running) return;
      const refs = new Map<string, MarketRef>();
      for (const id of wanted) {
        const r = parseMarket(id);
        if (r && due(seen.get(r.key), Date.now())) refs.set(r.key, r);
      }
      if (!refs.size) return;
      running = true;
      for (const k of refs.keys()) seen.set(k, { at: Date.now(), ok: false });
      try {
        const got = await fetchQuotes([...refs.values()]);
        for (const [k, last] of seen) if (refs.has(k)) last.ok = typeof got[`${k}:PRICE`] === 'number';
        ctx.bus.emit('sensors:publish', got);
      } finally { running = false; }
    };
    ctx.bus.on('sensors:need', (ids: string[]) => { wanted = ids; void tick(); });
    timer = setInterval(() => void tick(), 3000);
    ctx.handle('market:search', searchAssets);
  },
  dispose() { clearInterval(timer); },
};
