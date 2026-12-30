import assert from 'node:assert/strict';
import { test } from 'node:test';
import { GAP, NAME, pack, shelfLayout } from '../src/app/features/dashboard/shelf.ts';

const P = 320 / 480, L = 480 / 320, many = (n: number, r = P) => Array<number>(n).fill(r);
const left = (list: number[], w: number, h: number) => { const s = shelfLayout(list, w, h), p = pack(list, s.tall, w, s.gap); return { ...s, rows: p.rows, left: w - p.widest, high: p.rows * (s.tall + NAME) + (p.rows - 1) * GAP }; };

test('as telas vão de ponta a ponta, sem sobra dos lados e sem rolar', () => {
  for (const w of [640, 720, 900, 1120, 1150, 1400]) for (const n of [4, 5, 6, 7, 8, 10]) {
    const s = left(many(n), w, 690);
    assert.ok(s.left < 10, `${n} telas em ${w}: sobram ${s.left}`);
    assert.ok(s.high <= 690, `${n} telas em ${w}: ${s.high}`);
    assert.ok(s.gap >= GAP && s.gap <= 42);
  }
});
test('com telas de proporções diferentes, a linha mais comprida enche a largura', () => {
  const s = left([P, L, P, 4, P, L, 1, 1], 1100, 690);
  assert.ok(s.left < 10 && s.high <= 690, JSON.stringify(s));
});
test('poucas telas ficam grandes, sem passar da altura', () => {
  assert.equal(shelfLayout(many(1), 1100, 690).tall, 420);
  assert.ok(left(many(2), 1100, 690).high <= 690);
  assert.ok(left(many(3), 500, 300).high <= 300);
});
test('telas demais rolam, mas a largura continua cheia', () => {
  for (const w of [480, 690, 1120]) { const s = left(many(80), w, 560); assert.ok(s.left < 10 && s.high > 560 && s.tall < 300, JSON.stringify(s)); }
  assert.deepEqual([shelfLayout([], 690, 560).tall, shelfLayout(many(3), 0, 0).tall], [150, 150]);
});
