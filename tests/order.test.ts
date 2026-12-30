import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { moveGroup, moveItems, placeBehind, stepItems } from '../shared/order.ts';
import { addElement, addGroup, backgroundOf, changeSource, defaultProps, moveToGroup, readTheme, removeElements } from '../shared/theme.ts';
import { usesExtras } from '../shared/theme-pack.ts';
import { yamlSet } from '../shared/yaml-edit.ts';

const dir = join(import.meta.dirname, '..', 'res_ap', 'themes');
const themes = readdirSync(dir).filter((n) => existsSync(join(dir, n, 'theme.yaml')));
const read = (n: string) => readFileSync(join(dir, n, 'theme.yaml'), 'utf8');
const list = (t: string) => readTheme(t).groups.map((g) => `${g.id}: ${g.elements.map((e) => e.id.split('/').slice(1).join('/')).join(' ')}`);
const ids = (t: string) => readTheme(t).elements.map((e) => e.id);
const comments = (t: string) => t.split('#').length;

const SMALL = `# Minha tela
display:
  DISPLAY_SIZE: 3.5"
static_images:
  A: { PATH: a.png, X: 0, Y: 0, WIDTH: 320, HEIGHT: 480 } # fundo
  B: { PATH: b.png, X: 5, Y: 5 }
static_text:
  CPU_NOME: { TEXT: CPU, X: 1, Y: 1 }
  GPU_NOME: { TEXT: GPU, X: 1, Y: 1 }
STATS:
  CPU:
    PERCENTAGE:
      INTERVAL: 1
      TEXT: { SHOW: True, X: 9, Y: 9 } # uso
`;

test('ordem: arrumar a lista muda quem é desenhado na frente', () => {
  assert.deepEqual(list(SMALL), ['background: A B', 'cpu: CPU_NOME CPU/PERCENTAGE/TEXT', 'gpu: GPU_NOME']);
  assert.equal(readTheme(SMALL).ordered, false);
  // Soltar no mesmo lugar não escreve nada.
  assert.equal(moveGroup(SMALL, 'cpu', 1), SMALL);
  assert.equal(moveItems(SMALL, ['static_images/A'], 'background', 'static_images/B'), SMALL);

  const front = moveGroup(SMALL, 'background', 9);
  assert.deepEqual(list(front), ['cpu: CPU_NOME CPU/PERCENTAGE/TEXT', 'gpu: GPU_NOME', 'background: A B']);
  assert.equal(ids(front).at(-1), 'static_images/B');
  assert.ok(front.startsWith(SMALL.trimEnd()), 'o resto do arquivo fica como estava');
  const back = moveGroup(front, 'background', 0);
  assert.deepEqual(ids(back), ['static_images/A', 'static_images/B', 'static_text/CPU_NOME', 'STATS/CPU/PERCENTAGE/TEXT', 'static_text/GPU_NOME']);
  assert.ok(back.startsWith(SMALL.trimEnd()));
  assert.equal(usesExtras(readTheme(back).data), true);
});

test('ordem: item muda de grupo e de posição de uma vez', () => {
  const t = moveItems(SMALL, ['static_text/GPU_NOME', 'static_images/B'], 'cpu', 'STATS/CPU/PERCENTAGE/TEXT');
  assert.deepEqual(list(t), ['background: A', 'cpu: CPU_NOME B GPU_NOME CPU/PERCENTAGE/TEXT']);
  // De volta para casa: o grupo reaparece onde estava, sem deixar lista vazia para trás.
  const home = moveItems(t, ['static_images/B'], 'background');
  assert.deepEqual(list(home), ['background: A B', 'cpu: CPU_NOME GPU_NOME CPU/PERCENTAGE/TEXT']);
  const g = addGroup(home, 'Vazio'), into = moveItems(g.text, ['static_text/GPU_NOME'], g.id);
  assert.deepEqual(list(g.text).at(-1), `${g.id}: `);
  assert.deepEqual(list(into).at(-1), `${g.id}: GPU_NOME`);
  // Pelo seletor de grupo, quem chega fica na frente dos que já estavam.
  assert.deepEqual(list(moveToGroup(into, ['static_images/A'], 'cpu'))[1], 'cpu: CPU_NOME CPU/PERCENTAGE/TEXT A');
});

test('ordem: passos pelo teclado', () => {
  const cpu = 'static_text/CPU_NOME', use = 'STATS/CPU/PERCENTAGE/TEXT';
  assert.deepEqual(list(stepItems(SMALL, [cpu], 1))[1], 'cpu: CPU/PERCENTAGE/TEXT CPU_NOME');
  assert.deepEqual(list(stepItems(SMALL, [use], -1))[1], 'cpu: CPU/PERCENTAGE/TEXT CPU_NOME');
  assert.deepEqual(list(stepItems(SMALL, [cpu], -1)).slice(0, 2), ['background: A B CPU_NOME', 'cpu: CPU/PERCENTAGE/TEXT']);
  assert.deepEqual(list(stepItems(SMALL, [use], 1)).slice(1), ['cpu: CPU_NOME', 'gpu: CPU/PERCENTAGE/TEXT GPU_NOME']);
  assert.deepEqual(list(stepItems(SMALL, [cpu, use], 1)).map((x) => x.split(':')[0]), ['background', 'gpu', 'cpu']);
  assert.equal(ids(stepItems(SMALL, [cpu], -1, true))[0], cpu);
  assert.equal(ids(stepItems(SMALL, ['static_images/A'], 1, true)).at(-1), 'static_images/A');
  assert.equal(stepItems(SMALL, ['static_images/A'], -1), SMALL);
  assert.equal(stepItems(SMALL, ['static_text/GPU_NOME'], 1), SMALL);
});

test('ordem: novos, excluídos e trocados ficam no lugar esperado', () => {
  const t = moveGroup(SMALL, 'cpu', 9), m = readTheme(t);
  const added = addElement(t, { type: 'GRAPH', sensor: 'CPU.PERCENTAGE', props: defaultProps('GRAPH', m) });
  assert.equal(ids(added.text).at(-1), added.id);
  const e = m.elements.find((x) => x.id === 'static_text/CPU_NOME')!;
  assert.ok(!removeElements(t, [e]).includes('CPU_NOME'));
  const use = m.elements.find((x) => x.sensor === 'CPU.PERCENTAGE')!;
  const kept = changeSource(moveItems(t, [use.id], 'background', 'static_images/B'), { ...use, group: 'background' }, 'GPU.TEMPERATURE');
  assert.deepEqual(ids(kept.text).slice(0, 3), ['static_images/A', kept.id, 'static_images/B']);
  // A imagem de fundo é a mesma, mesmo quando deixa de ser a primeira da lista.
  assert.equal(backgroundOf(readTheme(moveItems(t, ['static_images/A'], 'cpu'))), 'a.png');
  const moving = placeBehind(yamlSet(t, ['items', 'FUNDO'], { TYPE: 'GIF', PATH: 'a.gif', LAYER: 'back' }), 'items/FUNDO');
  assert.deepEqual(ids(moving).slice(0, 3), ['static_images/A', 'items/FUNDO', 'static_images/B']);
});

test('ordem: em todos os temas, arrumar preserva itens, comentários e desenho', () => {
  let swapped = 0;
  for (const n of themes) {
    const t = read(n), m = readTheme(t), last = m.groups.at(-1)!;
    if (m.groups.length < 2) continue;
    const moved = moveGroup(t, last.id, 0), back = readTheme(moveGroup(moved, last.id, 99));
    assert.equal(readTheme(moved).groups[0].id, last.id, n);
    assert.ok(comments(moved) >= comments(t), n);
    assert.deepEqual(back.groups.map((g) => [g.id, g.elements.map((e) => e.id)]), m.groups.map((g) => [g.id, g.elements.map((e) => e.id)]), n);
    assert.equal(back.elements.length, m.elements.length, n);
    assert.equal(backgroundOf(back), backgroundOf(m), n);
    if (back.elements.map((e) => e.id).join() !== m.elements.map((e) => e.id).join()) swapped++;
  }
  assert.ok(swapped < themes.length);
});
