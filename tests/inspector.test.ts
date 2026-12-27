import assert from 'node:assert/strict';
import { register } from 'node:module';
import { test } from 'node:test';
import { colorAt, parseSteps, stepsText, suggestSteps } from '../shared/steps.ts';
import { readTheme, setLocked } from '../shared/theme.ts';

const shared = new URL('../shared/', import.meta.url).href;
register('data:text/javascript,' + encodeURIComponent(`export const resolve = (s, c, n) => n(s.startsWith('@shared/') ? '${shared}' + s.slice(8) + '.ts' : s, c);`));
const { commonSections } = await import('../src/app/features/editor/schema.ts');

const text = `display:
  DISPLAY_SIZE: 3.5"
static_text:
  A: { TEXT: a, X: 1, Y: 2, FONT_SIZE: 10 }
  B:
    TEXT: b
    X: 5
    Y: 9
    FONT_SIZE: 20
items:
  F: { TYPE: SHAPE, X: 0, Y: 0, WIDTH: 10, HEIGHT: 10 }
`;
const pick = (names: string[]) => { const m = readTheme(text).elements; return names.map((n) => m.find((e) => e.path.at(-1) === n)!); };
const keys = (names: string[]) => commonSections(pick(names)).flatMap((s) => s.fields.map((f) => f.key));

test('vários itens mostram só as opções que todos têm', () => {
  const both = keys(['A', 'B']), mix = keys(['A', 'F']);
  for (const k of ['FONT', 'FONT_SIZE', 'FONT_COLOR']) { assert.ok(both.includes(k), k); assert.ok(!mix.includes(k), k); }
  assert.deepEqual(mix, []);
  assert.ok(both.every((k) => keys(['A']).includes(k)));
});
test('travar marca o item no tema e destravar deixa o arquivo como era', () => {
  const on = setLocked(text, pick(['B']), true), m = readTheme(on).elements;
  assert.ok(m.find((e) => e.path.at(-1) === 'B')!.locked);
  assert.ok(!m.find((e) => e.path.at(-1) === 'A')!.locked);
  assert.equal(setLocked(on, m.filter((e) => e.locked), false), text);
});
test('a cor segue a faixa do valor', () => {
  const v = stepsText([{ from: 80, color: '255, 0, 0' }, { from: 0, color: '0, 255, 0' }]);
  assert.equal(v, '0 = 0, 255, 0 | 80 = 255, 0, 0');
  assert.deepEqual([colorAt(v, -1), colorAt(v, 0), colorAt(v, 79.9), colorAt(v, 80)], [undefined, '0, 255, 0', '0, 255, 0', '255, 0, 0']);
  assert.deepEqual(parseSteps('lixo | = red | 5 = '), []);
  assert.deepEqual(suggestSteps('CPU.TEMPERATURE').map((s) => s.from), [0, 60, 80]);
});
