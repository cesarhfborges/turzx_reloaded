import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAP, NAME, rowsAt, shelfHeight, shelfWidth } from '../src/app/features/dashboard/shelf.ts';

const P = 320 / 480, L = 480 / 320, many = (n: number, r = P) => Array<number>(n).fill(r);
test('a estante mostra as telas o maior possível, sem rolar', () => {
  for (const [w, h] of [[1080, 690], [690, 560], [480, 320]]) for (const list of [many(1), many(3), many(4), many(7), [P, L, P], many(5, L)]) {
    const t = shelfHeight(list, w, h), rows = rowsAt(list, t, w);
    if (t > 150) assert.ok(rows * (t + NAME) + (rows - 1) * GAP <= h, `${list.length} telas em ${w}x${h}: ${t}`);
  }
  assert.equal(shelfHeight(many(1), 1080, 690), 420);
  assert.equal(rowsAt(many(4), shelfHeight(many(4), 690, 560), 690), 1, 'não deixa uma sozinha embaixo por pouco ganho');
});
test('a largura da estante é a da linha mais comprida', () => {
  assert.equal(shelfWidth(many(4), 300, 1300), 4 * 200 + 3 * GAP);
  assert.equal(shelfWidth(many(4), 300, 700), 3 * 200 + 2 * GAP);
  assert.equal(shelfWidth([L], 420, 480), 480, 'a larga demais encolhe');
});
test('telas demais ficam na menor altura e a estante rola', () => {
  assert.equal(shelfHeight(many(80), 690, 560), 150);
  assert.equal(shelfHeight([], 690, 560), 150);
  assert.equal(shelfHeight(many(3), 0, 0), 150);
});
