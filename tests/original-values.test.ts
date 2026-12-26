/** Textos e arredondamentos iguais aos do programa original. Os valores em original-values.json foram gravados rodando as funções dele. */
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

process.env['TZ'] = 'America/Sao_Paulo';
const shared = new URL('../shared/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export const resolve = (s, c, n) => n(s.startsWith('@shared/') ? '${shared}' + s.slice(8) + '.ts' : s, c);`));
const f = await import('../src/app/engine/format.ts');
const { fixed, round1 } = await import('../shared/pynum.ts');

const read = (id: string) => (v: number) => f.readSensor(id, { [id]: v }, {}, 'pt-BR', false).text;
const date = (kind: 'date' | 'time') => (ms: number, locale: string, format: string) => f.formatDate(new Date(ms), format, kind, locale.replace('_', '-'));
const rules: Record<string, (...a: any[]) => unknown> = {
  percent: read('CPU.PERCENTAGE'), temp: read('CPU.TEMPERATURE'), ghz: read('CPU.FREQUENCY'), mega: read('MEMORY.USED'), giga: read('DISK.USED'),
  fps: read('GPU.FPS'), ping: read('PING'), bytes: read('NET.ETH.UPLOADED'), rate: read('NET.ETH.UPLOAD'),
  uptime: f.uptimeText, round1, fixed0: (v) => fixed(v, 0), fixed1: (v) => fixed(v, 1), date: date('date'), time: date('time'),
};
const saved: Record<string, any[][]> = JSON.parse(readFileSync(new URL('./original-values.json', import.meta.url), 'utf8'));
for (const [name, rows] of Object.entries(saved)) test(`valor original: ${name}`, () => {
  for (const r of rows) assert.equal(rules[name](...r.slice(0, -1)), r.at(-1), JSON.stringify(r));
});
