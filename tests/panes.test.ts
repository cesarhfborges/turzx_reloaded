import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fitPanes, LEAST, PANES, resizePane, type View } from '../src/app/features/editor/panes.ts';

const VIEWS: View[] = ['visual', 'split', 'code'];
const sum = (view: View, f: ReturnType<typeof fitPanes>) => f.tree + f.side + f.code + f.stage + (view === 'visual' ? 2 : view === 'split' ? 3 : 1);

test('os painéis sempre preenchem a janela e nenhum passa do mínimo', () => {
  for (const view of VIEWS) for (const total of [900, 1240, 1912, 3440]) for (const p of [PANES[view], { tree: 9999, side: 9999, code: 1 }, { tree: 0, side: 0, code: 0 }]) {
    const f = fitPanes(view, p, total);
    assert.equal(sum(view, f), total, `${view} ${total}`);
    assert.ok(f.stage >= LEAST.stage, `${view} ${total}: prévia com ${f.stage}`);
    if (view !== 'code') assert.ok(f.tree >= LEAST.tree && f.side >= LEAST.side);
    if (view !== 'visual') assert.ok(f.code >= LEAST.code);
  }
});
test('arrastar muda só o painel escolhido', () => {
  assert.deepEqual(resizePane('visual', PANES.visual, 1240, 'tree', 60), { ...PANES.visual, tree: 320 });
  assert.deepEqual(resizePane('visual', PANES.visual, 1240, 'side', -40), { ...PANES.visual, side: 290 });
  assert.equal(resizePane('visual', PANES.visual, 1240, 'tree', -999).tree, LEAST.tree);
  assert.equal(fitPanes('visual', resizePane('visual', PANES.visual, 1240, 'side', 5000), 1240).tree, 260);
  const before = fitPanes('split', PANES.split, 1500), after = fitPanes('split', resizePane('split', PANES.split, 1500, 'code', 80), 1500);
  assert.equal(after.code, before.code + 80);
  assert.equal(after.tree, before.tree);
});
test('a largura escolhida volta quando a janela cresce de novo', () => {
  const wide = { tree: 500, side: 500, code: 0 };
  assert.ok(fitPanes('visual', wide, 900).tree < 500);
  assert.equal(fitPanes('visual', wide, 1600).tree, 500);
});
