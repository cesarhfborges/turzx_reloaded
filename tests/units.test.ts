import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import { SENSORS } from '../shared/catalog.ts';
import { changeSource, readTheme } from '../shared/theme.ts';
import { MEASURES, measureOf } from '../shared/units.ts';

const shared = new URL('../shared/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export const resolve = (s, c, n) => n(s.startsWith('@shared/') ? '${shared}' + s.slice(8) + '.ts' : s, c);`));
const f = await import('../src/app/engine/format.ts');
const show = (id: string, v: number | string, props = {}, more = {}) => f.readSensor(id, { [id]: v, ...more }, { MIN_SIZE: 0, ...props }, 'pt-BR', false).text;
const ids = (id: string) => measureOf(id).units.map((u) => u.id);

test('todo dado do catálogo tem as unidades mapeadas', () => {
  assert.deepEqual(SENSORS.map((s) => s.id).filter((id) => !MEASURES[id]), []);
  assert.deepEqual(Object.keys(MEASURES).filter((id) => !SENSORS.some((s) => s.id === id)), []);
  for (const [id, m] of Object.entries(MEASURES)) assert.ok(m.units.some((u) => u.id === m.def), id);
});
test('cada tipo só oferece a própria métrica', () => {
  assert.deepEqual(ids('CPU.FAN_SPEED'), ['%', 'RPM']);
  assert.deepEqual(ids('GPU.FAN_SPEED'), ['']);
  assert.deepEqual(ids('CPU.FREQUENCY'), ['MHz', 'GHz']);
  assert.deepEqual(ids('MEMORY.USED'), ['auto', 'M', 'G', 'T']);
  assert.deepEqual(ids('CPU.TEMPERATURE'), ['C', 'F']);
  assert.deepEqual(ids('MEMORY.VIRTUAL'), ['']);
});
test('uma unidade de outro tipo escrita no tema é ignorada', () => {
  assert.equal(show('CPU.FAN_SPEED', 45, { UNIT: 'G' }), '45%');
  assert.equal(show('CPU.FREQUENCY', 2.4, { UNIT: 'M' }), '2.40 GHz');
});
test('sem escolha nada muda', () => {
  assert.equal(f.readSensor('MEMORY.USED', { 'MEMORY.USED': 7564.9 }, {}, 'pt-BR', false).text, ' 7564 M');
  assert.equal(show('MEMORY.USED', 7564.9, { UNIT: 'M' }), '7564 M');
  assert.equal(show('NET.ETH.UPLOAD', 1536), '1.5 K/s');
});
test('memória, disco e rede', () => {
  assert.equal(show('MEMORY.USED', 7564, { UNIT: 'G' }), '7.4 G');
  assert.equal(show('MEMORY.USED', 7564, { UNIT: 'G', DECIMALS: 2 }), '7.39 G');
  assert.equal(show('MEMORY.USED', 7564, { UNIT: 'auto' }), '7.4 G');
  assert.equal(show('MEMORY.USED', 512, { UNIT: 'auto' }), '512 M');
  assert.equal(show('MEMORY.TOTAL', 32768, { UNIT: 'T' }), '0.03 T');
  assert.equal(show('GPU.MEMORY_TOTAL', 6144, { UNIT: 'G', DECIMALS: 0 }), '6 G');
  assert.equal(show('DISK.USED', 210.1, { UNIT: 'T' }), '0.21 T');
  assert.equal(show('DISK.USED', 210.1, { UNIT: 'M' }), '210100 M');
  assert.equal(show('DISK.TOTAL', 2000, { UNIT: 'auto' }), '2.00 T');
  assert.equal(show('NET.ETH.DOWNLOAD', 12_500_000, { UNIT: 'Mb' }), '100.0 Mb/s');
  assert.equal(show('NET.ETH.DOWNLOAD', 1048576, { UNIT: 'K' }), '1024.0 K/s');
  assert.equal(show('NET.ETH.DOWNLOADED', 5 * 1024 ** 3, { UNIT: 'G', DECIMALS: 0 }), '5 G');
});
test('processador, ventoinha, temperatura e tempo', () => {
  assert.equal(show('CPU.FREQUENCY', 2.4, { UNIT: 'MHz' }), '2400 MHz');
  assert.equal(show('CPU.FREQUENCY', 2.44, { DECIMALS: 1 }), '2.4 GHz');
  assert.equal(show('CPU.FAN_SPEED', 45, { UNIT: 'RPM' }, { 'CPU.FAN_SPEED#rpm': 992 }), '992 RPM');
  assert.equal(show('CPU.FAN_SPEED', 45, { UNIT: 'RPM' }), '45%', 'sem rotação informada, fica a porcentagem');
  assert.equal(show('CPU.TEMPERATURE', 50, { UNIT: 'F' }), '122°F');
  assert.equal(show('CPU.PERCENTAGE', 12.3, { DECIMALS: 1 }), '12.3%');
  assert.equal(show('UPTIME.SECONDS', 7200, { UNIT: 'h' }), '2.0 h');
  assert.equal(show('UPTIME.SECONDS', 7200), '7200');
});
test('clima por item', () => {
  const more = { 'WEATHER.TEMPERATURE#celsius': 20, 'WEATHER.TEMPERATURE#suffix': '°C', 'WEATHER.TEMPERATURE_FELT#celsius': 10, 'WEATHER.TEMPERATURE_FELT#suffix': '°C', 'WEATHER.HUMIDITY#suffix': '%' };
  assert.equal(show('WEATHER.TEMPERATURE', '20.0°C', { UNIT: 'F' }, more), '68.0°F');
  assert.equal(show('WEATHER.TEMPERATURE_FELT', '(10.0°C)', { UNIT: 'F', DECIMALS: 0 }, more), '(50°F)');
  assert.equal(show('WEATHER.TEMPERATURE', '20.0°C', { DECIMALS: 0 }, more), '20°C');
  assert.equal(show('WEATHER.TEMPERATURE_FELT', '(10.0°C)', { SHOW_UNIT: false }, more), '(10.0)');
  assert.equal(show('WEATHER.HUMIDITY', '45%', { SHOW_UNIT: false }, more), '45');
});
test('esconder o sufixo vale para todos', () => {
  const off = { SHOW_UNIT: false };
  assert.equal(show('MEMORY.USED', 7564, off), '7564');
  assert.equal(show('MEMORY.USED', 7564, { ...off, UNIT: 'G' }), '7.4');
  assert.equal(show('NET.ETH.UPLOAD', 1536, off), '1.5');
  assert.equal(show('NET.ETH.UPLOADED', 1536, off), '1.5');
  assert.equal(show('CUSTOM.X', 12, off, { 'CUSTOM.X#text': '12 W', 'CUSTOM.X#suffix': ' W' }), '12');
  assert.equal(show('CUSTOM.X', 12.34, { DECIMALS: 1 }, { 'CUSTOM.X#text': '12.34 W', 'CUSTOM.X#suffix': ' W' }), '12.3 W');
});
test('trocar a origem tira a unidade que não serve', () => {
  const text = 'display:\n  DISPLAY_SIZE: 3.5"\nSTATS:\n  MEMORY:\n    INTERVAL: 1\n    VIRTUAL:\n      USED:\n        SHOW: true\n        UNIT: G\n        DECIMALS: 2\n        X: 1\n        Y: 1\n';
  const e = readTheme(text).elements.find((x) => x.sensor === 'MEMORY.USED')!;
  const at = (sensor: string) => { const r = changeSource(text, e, sensor); return readTheme(r.text).elements.find((x) => x.id === r.id)!.props; };
  assert.equal(at('CPU.FAN_SPEED')['UNIT'], undefined);
  assert.equal(at('CPU.FAN_SPEED')['DECIMALS'], undefined);
  assert.equal(at('DISK.USED')['UNIT'], 'G');
});
test('porcentagens e temperaturas aceitam casas em todos os itens', () => {
  for (const id of ['CPU.PERCENTAGE', 'GPU.PERCENTAGE', 'GPU.MEMORY_PERCENT', 'MEMORY.VIRTUAL', 'MEMORY.SWAP', 'DISK.PERCENT', 'CPU.TEMPERATURE', 'GPU.TEMPERATURE', 'CPU.FAN_SPEED', 'GPU.FAN_SPEED', 'WEATHER.HUMIDITY'])
    assert.equal(measureOf(id).decimals, 1, id);
  assert.equal(show('GPU.PERCENTAGE', 7, { DECIMALS: 1 }), '7.0%');
  assert.equal(show('GPU.TEMPERATURE', 50.75, { DECIMALS: 1 }), '50.8°C');
  assert.equal(show('GPU.PERCENTAGE', 7), '7%');
  assert.equal(show('CPU.FAN_SPEED', 45, { UNIT: 'RPM', DECIMALS: 1 }, { 'CPU.FAN_SPEED#rpm': 992 }), '992 RPM');
});
test('a caixa do mínimo de caracteres não muda com o valor', () => {
  const read = (id: string, v: number, props = {}) => f.readSensor(id, { [id]: v }, props, 'pt-BR', false);
  for (const props of [{ MIN_SIZE: 3 }, { MIN_SIZE: 3, DECIMALS: 1 }, {}, { MIN_SIZE: 6, SHOW_UNIT: false }]) {
    const all = [3, 21.4, 93, 100].map((v) => read('GPU.PERCENTAGE', v, props));
    assert.equal(new Set(all.map((r) => r.cell)).size, 1, JSON.stringify(props));
    assert.equal(new Set(all.map((r) => r.text!.length)).size, 1);
  }
  assert.equal(read('GPU.PERCENTAGE', 3, { MIN_SIZE: 3 }).cell, '000%');
  assert.equal(read('GPU.PERCENTAGE', 3, { MIN_SIZE: 3, DECIMALS: 1 }).text, '  3.0%');
  assert.equal(read('MEMORY.USED', 7564, { UNIT: 'G', DECIMALS: 2 }).text, '  7.39 G');
  assert.equal(read('GPU.PERCENTAGE', 3, { MIN_SIZE: 0 }).cell, undefined);
});
