import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { parseYaml, yamlDelete, yamlSet } from '../shared/yaml-edit.ts';
import { addElement, addGroup, changeSource, defaultProps, moveElements, moveToGroup, newThemeText, readTheme, removeElements, replaceBackground, setVisible } from '../shared/theme.ts';

const dir = join(import.meta.dirname, '../res_ap/themes');
const themes = readdirSync(dir).filter((n) => existsSync(join(dir, n, 'theme.yaml')));
const read = (n: string) => readFileSync(join(dir, n, 'theme.yaml'), 'utf8');
const comments = (t: string) => (t.match(/#/g) ?? []).length;

test('todos os temas são lidos', () => {
  assert.ok(themes.length > 70);
  for (const n of themes) { const m = readTheme(read(n)); assert.equal(m.error, null, n); assert.ok(m.elements.length, n); }
});
test('mover tudo altera só as posições e mantém comentários', () => {
  for (const n of themes) {
    const t = read(n), m = readTheme(t), els = m.elements.filter((e) => e.props['X'] !== undefined && e.props['Y'] !== undefined);
    const out = moveElements(t, els, 10, -1);
    assert.equal(out.split('\n').length, t.split('\n').length, n);
    assert.equal(comments(out), comments(t), n);
    const m2 = readTheme(out);
    els.forEach((e) => assert.equal(m2.elements.find((x) => x.id === e.id)!.props['X'], Number(e.props['X']) + 10, `${n} ${e.id}`));
  }
});
test('acrescentar e remover em todos os temas', () => {
  for (const n of themes) {
    const t = read(n), m = readTheme(t);
    const a = addElement(t, { type: 'LINE_GRAPH', sensor: 'GPU.TEMPERATURE', props: defaultProps('LINE_GRAPH', m, 'GPU.TEMPERATURE') });
    const b = addElement(a.text, { type: 'GIF', name: 'gatinho', props: { PATH: 'a.gif', ...defaultProps('GIF', m) } });
    const m2 = readTheme(b.text);
    assert.equal(m2.elements.length, m.elements.length + 2, n);
    assert.ok(m2.elements.find((e) => e.id === a.id)!.interval > 0, n);
    assert.ok(comments(b.text) >= comments(t), n);
    const m3 = readTheme(removeElements(b.text, m2.elements.filter((e) => e.id === a.id || e.id === b.id)));
    assert.equal(m3.elements.length, m.elements.length, n);
  }
});
test('HtopBash: grupos, segundo gráfico e troca de fonte de dados', () => {
  let t = read('HtopBash');
  const m = readTheme(t);
  assert.deepEqual([m.width, m.height, m.led], [320, 480, '80, 250, 123']);
  assert.ok(m.groups.find((g) => g.id === 'gpu')!.elements.some((e) => e.id === 'static_text/GPU_LABEL'));
  const again = addElement(t, { type: 'GRAPH', sensor: 'GPU.PERCENTAGE', props: defaultProps('GRAPH', m) });
  assert.match(again.id, /^items\//);
  const g = addGroup(again.text, 'Minha GPU');
  t = moveToGroup(g.text, [again.id, 'STATS/GPU/PERCENTAGE/TEXT'], g.id);
  const mine = readTheme(t).groups.find((x) => x.id === g.id)!;
  assert.equal(mine.name, 'Minha GPU');
  assert.equal(mine.elements.length, 2);
  const el = readTheme(t).elements.find((e) => e.id === 'STATS/CPU/TEMPERATURE/TEXT')!;
  const c = changeSource(t, el, 'GPU.FAN_SPEED');
  assert.equal(c.id, 'STATS/GPU/FAN_SPEED/TEXT');
  assert.ok(!readTheme(c.text).elements.some((e) => e.id === el.id));
  assert.equal(readTheme(setVisible(t, [el], false)).elements.find((e) => e.id === el.id)!.visible, false);
  assert.ok(!replaceBackground(t, 'novo.png').includes('background.png'));
});
test('valores: textos perigosos, cores e tela nova', () => {
  const t = read('HtopBash');
  for (const v of ['a: b # c', 'yes', '12:30', "it's \"ok\"", ' espaço', '50%', '100', '- x'])
    assert.equal(parseYaml(yamlSet(t, ['static_text', 'CPU_LABEL', 'TEXT'], v)).data.static_text.CPU_LABEL.TEXT, v);
  const n = newThemeText({ author: 'Eu', size: '5"', orientation: 'landscape', led: '1, 2, 3', background: 'b.png' });
  const m = readTheme(n);
  assert.deepEqual([m.width, m.height], [800, 480]);
  const a = addElement(n, { type: 'TEXT', sensor: 'DATE.HOUR', props: defaultProps('TEXT', m) });
  assert.equal(a.id, 'STATS/DATE/HOUR/TEXT');
  assert.equal(parseYaml(yamlDelete(a.text, ['STATS', 'DATE', 'HOUR'])).error, null);
});
