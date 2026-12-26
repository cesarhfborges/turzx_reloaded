import assert from 'node:assert/strict';
import { test } from 'node:test';
import { available, ensureGroups, mediaItem, mediaTheme, mediaType, neighbor, newGroup, secondsOf, themeItem } from '../shared/groups.ts';
import { readTheme } from '../shared/theme.ts';

test('a primeira abertura cria um grupo com a tela em uso', () => {
  const { groups, activeGroup } = ensureGroups({}, 'HtopBash');
  assert.equal(groups.length, 1);
  assert.equal(groups[0].id, activeGroup);
  assert.equal(groups[0].items[0].theme, 'HtopBash');
  assert.equal(groups[0].current, groups[0].items[0].id);
});
test('a lista antiga de telas vira grupo sem perder tempo, ordem e modo', () => {
  const { groups } = ensureGroups({ screens: { mode: 'rotate', items: [{ theme: 'A', seconds: 5, enabled: true }, { theme: 'B', seconds: 7, enabled: false }] } }, 'A');
  assert.equal(groups[0].play, 'rotate');
  assert.deepEqual(groups[0].items.map((i) => [i.theme, i.seconds, i.enabled]), [['A', 5, true], ['B', 7, false]]);
});
test('grupos salvos ficam como estão; um grupo ativo que sumiu cai no primeiro', () => {
  const g = newGroup('X', 'media');
  assert.deepEqual(ensureGroups({ groups: [g], activeGroup: 'sumiu' }, 'A'), { groups: [g], activeGroup: g.id });
});
test('a sequência dá a volta, pula as desligadas e as que não existem', () => {
  const g = newGroup('X', 'panels');
  g.items = ['A', 'B', 'C', 'D'].map(themeItem);
  g.items[1].enabled = false;
  const list = available(g, new Set(['A', 'B', 'D']), true);
  assert.deepEqual(list.map((i) => i.theme), ['A', 'D']);
  assert.equal(neighbor(list, list[1].id, 1), list[0]);
  assert.equal(neighbor(list, list[0].id, -1), list[1]);
  assert.equal(neighbor(list, undefined, 1), list[0]);
  assert.equal(neighbor([], undefined, 1), undefined);
});
test('o tempo próprio da tela vale mais que o do grupo', () => {
  const g = { ...newGroup('X', 'panels'), seconds: 15 };
  assert.equal(secondsOf(g, themeItem('A')), 15);
  assert.equal(secondsOf(g, { ...themeItem('A'), seconds: 3 }), 3);
});
test('mídia vira uma tela legível, inclusive com nome cheio de símbolos', () => {
  assert.deepEqual(['a.PNG', 'b.gif', 'c.mp4', 'd.txt'].map(mediaType), ['image', 'gif', 'video', undefined]);
  const m = readTheme(mediaTheme(mediaItem('praia "verão": 1.mp4'), '3.5"', 'landscape'));
  assert.equal(m.error, null);
  assert.deepEqual([m.width, m.height], [480, 320]);
  assert.deepEqual(m.elements.map((e) => e.type), ['SHAPE', 'VIDEO']);
  assert.equal(m.elements[1].props['PATH'], 'praia "verão": 1.mp4');
  assert.equal(readTheme(mediaTheme(null, '5"', 'portrait')).elements.length, 1);
});
