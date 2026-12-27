import assert from 'node:assert/strict';
import { test } from 'node:test';
import { around, extent, guidesFor, linePlace, onScreen, rulerTicks, snapTo } from '../src/app/features/editor/guides.ts';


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

test('a medida de um item é a mesma com ele escolhido ou como vizinho', () => {
  const hora = { x: 0, y: 180, w: 320, h: 50 }, data = { x: 0, y: 60, w: 320, h: 34 };
  // Texto com largura definida: vale a área toda, e as duas áreas se alinham dos dois lados.
  assert.deepEqual(extent(data), data);
  const g = guidesFor(extent(hora), [{ id: 'data', box: extent(data) }], 'edges');
  assert.deepEqual(g.matched, [data]);
  assert.deepEqual(g.vertical.map((l) => l.matches), [['data'], ['data']]);
  // Sem largura definida, valem as letras.
  assert.deepEqual(extent({ ...data, ink: { x: 20, y: 65, w: 200, h: 25 } }), { x: 20, y: 65, w: 200, h: 25 });
});
test('o ímã leva ao alinhamento mais próximo e só dentro do alcance', () => {
  const other = { x: 100, y: 100, w: 50, h: 20 };
  assert.deepEqual(snapTo({ x: 104, y: 300, w: 30, h: 10 }, [other], 6), { dx: -4, dy: 0 });
  assert.deepEqual(snapTo({ x: 113, y: 97, w: 30, h: 10 }, [other], 6), { dx: -3, dy: 3 });
  assert.deepEqual(snapTo({ x: 130, y: 300, w: 200, h: 10 }, [other], 6), { dx: 0, dy: 0 });
});
