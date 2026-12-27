import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import { around, guidesFor, linePlace, onScreen, rulerTicks } from '../src/app/features/editor/guides.ts';

const shared = new URL('../shared/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export const resolve = (s, c, n) => n(s.startsWith('@shared/') ? '${shared}' + s.slice(8) + '.ts' : s, c);`));
const { trimmed } = await import('../src/app/engine/draw.ts');

const sel = { x: 10, y: 20, w: 40, h: 10 };

test('as linhas guia ficam nas bordas e no centro do item', () => {
  const g = guidesFor(sel, [], 'all');
  assert.deepEqual(g.vertical.map((l) => l.at), [10, 30, 50]);
  assert.deepEqual(g.horizontal.map((l) => l.at), [20, 25, 30]);
  assert.deepEqual(guidesFor(sel, [], 'edges').vertical.map((l) => l.at), [10, 50]);
  assert.deepEqual(guidesFor(sel, [], 'center').horizontal.map((l) => l.at), [25]);
  assert.deepEqual(guidesFor(null, [], 'all'), { vertical: [], horizontal: [], matched: [] });
});
test('só acusa alinhamento quando é exato', () => {
  const same = { id: 'a', box: { x: 10, y: 100, w: 7, h: 9 } }, near = { id: 'b', box: { x: 11, y: 200, w: 7, h: 9 } };
  const g = guidesFor(sel, [same, near], 'all');
  assert.deepEqual(g.vertical.map((l) => l.matches), [['a'], [], []]);
  assert.deepEqual(g.matched, [same.box]);
});
test('compara só o mesmo lado: a esquerda de um com o centro ou a direita de outro não é alinhamento', () => {
  const ends = { id: 'a', box: { x: 0, y: 100, w: 10, h: 9 } }, middle = { id: 'b', box: { x: 5, y: 200, w: 10, h: 9 } };
  assert.deepEqual(guidesFor(sel, [ends, middle], 'all').matched, []);
});
test('as linhas encostam por fora do item, no contorno dele, em qualquer zoom', () => {
  for (const zoom of [0.75, 1, 1.31, 1.35, 2.2]) {
    const b = onScreen(sel, zoom), twin = onScreen({ ...sel, y: 200 }, zoom);
    assert.equal(linePlace('start', b.x, b.w), b.x - 1);
    assert.equal(linePlace('end', b.x, b.w), b.x + b.w);
    const c = linePlace('center', b.x, b.w);
    assert.ok(Math.abs((c - b.x) - (b.x + b.w - 1 - c)) <= 1, 'sobra igual dos dois lados');
    assert.deepEqual([twin.x, twin.w], [b.x, b.w]);
  }
});
test('o centro tolera meio ponto entre tamanhos pares e ímpares', () => {
  const odd = { id: 'a', box: { x: 27, y: 90, w: 7, h: 7 } };
  assert.deepEqual(guidesFor(sel, [odd], 'center').vertical[0].matches, ['a']);
});
test('vários itens escolhidos contam como um só', () => {
  assert.deepEqual(around([{ x: 5, y: 5, w: 10, h: 10 }, { x: 30, y: 0, w: 5, h: 5 }]), { x: 5, y: 0, w: 30, h: 15 });
  assert.equal(around([]), null);
});
test('a régua numera no intervalo pedido e não amontoa números', () => {
  assert.deepEqual(rulerTicks(100, 2, 50).filter((t) => t.label).map((t) => t.label), ['0', '50', '100']);
  for (const zoom of [0.1, 0.35, 1, 1.35, 3, 5]) for (const step of [0, 10, 20, 50, 100]) {
    const all = rulerTicks(480, zoom, step), n = all.filter((t) => t.label);
    assert.ok(n.every((t, i) => !i || (t.at - n[i - 1].at) * zoom >= 27.9), `números juntos: zoom ${zoom}, passo ${step}`);
    assert.ok((n.length > 1 || zoom < 0.35) && all.length < 1000);
  }
});

test('a sobra vazia de um texto com largura reservada não conta como alinhamento', () => {
  const slot = { x: 14, y: 438, w: 200, h: 12 };
  // A letra começa 1 ponto depois da área (folga da fonte): o lado esquerdo continua valendo.
  const seen = trimmed(slot, { x: 15, y: 438, w: 140, h: 10 });
  assert.deepEqual(seen, { x: 14, y: 438, w: 141, h: 12 });
  const edge = guidesFor({ x: 154, y: 100, w: 60, h: 10 }, [{ id: 'data', box: seen }], 'edges');
  assert.deepEqual(edge.matched, []);
  // Alinhado à direita, quem sobra é o lado esquerdo.
  assert.deepEqual(trimmed(slot, { x: 74, y: 438, w: 140, h: 12 }), { x: 74, y: 438, w: 140, h: 12 });
  // Um texto maior que a área é cortado por ela.
  assert.deepEqual(trimmed(slot, { x: 10, y: 430, w: 300, h: 30 }), slot);
  assert.deepEqual(trimmed(slot, undefined), slot);
});
