/** Os arranjos destes pacotes são os que aparecem nos temas publicados pela comunidade no GitHub. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { openPack, packLayout, safeName, usesExtras } from '../shared/theme-pack.ts';

const theme = (font = 'roboto/Roboto-Black.ttf', image = 'background.png') =>
  `display:\n  DISPLAY_SIZE: 3.5"\nstatic_images:\n  BG:\n    PATH: ${image}\n    X: 0\n    Y: 0\nstatic_text:\n  A:\n    TEXT: oi\n    FONT: ${font}\n`;
const files = (o: Record<string, string>) => Object.entries(o).map(([path, text]) => ({ path, data: () => new TextEncoder().encode(text) }));
const stock = (f: string) => f.startsWith('roboto/');
const open = (o: Record<string, string>, name = 'pacote') => openPack(files(o), name, stock);

test('pasta do tema, com a prévia', () => {
  const p = open({ 'Fallout/theme.yaml': theme(), 'Fallout/background.png': 'x', 'Fallout/preview.png': 'p', 'Fallout/projeto.psd': '-', '__MACOSX/Fallout/._theme.yaml': '-' });
  assert.deepEqual(p.themes.map((t) => [t.name, t.files.map((f) => f.path)]), [['Fallout', ['background.png', 'preview.png']]]);
  assert.deepEqual(p.missing, []);
});
test('tema solto na raiz usa o nome do pacote', () => {
  assert.equal(open({ 'theme.yaml': theme(), 'background.png': 'x' }, 'Ryzen.Green').themes[0].name, 'Ryzen.Green');
});
test('vários temas e uma fonte solta, com maiúsculas trocadas', () => {
  const p = open({ 'Classic/theme.yaml': theme('MOREPERFECT.ttf'), 'Classic/background.png': 'x', 'Classic black/theme.yaml': theme('MOREPERFECT.ttf'), 'Classic black/background.png': 'x', 'MorePerfect.ttf': 'f' });
  assert.deepEqual(p.themes.map((t) => t.name), ['Classic', 'Classic black']);
  assert.deepEqual(p.fonts.map((f) => f.path), ['MOREPERFECT.ttf']);
});
test('árvore res/ do programa original', () => {
  const p = open({ 'Meu/res/themes/BTF/theme.yaml': theme('calc/Calc.ttf'), 'Meu/res/themes/BTF/background.png': 'x', 'Meu/res/fonts/calc/Calc.ttf': 'f', 'Meu/library/x.py': '-' });
  assert.deepEqual([p.themes[0].name, p.fonts[0].path], ['BTF', 'calc/Calc.ttf']);
});
test('arquivos .yaml de nome livre viram um tema cada, só com o que usam', () => {
  const p = open({ 'Astra/h.yaml': theme(undefined, 'h.jpg'), 'Astra/h.jpg': '1', 'Astra/v.yaml': theme(undefined, 'v.jpg'), 'Astra/v.jpg': '2', 'config.yaml': 'config:\n  THEME: x\ndisplay:\n  REVISION: A\n' });
  assert.deepEqual(p.themes.map((t) => [t.name, t.files.map((f) => f.path)]), [['h', ['h.jpg']], ['v', ['v.jpg']]]);
});
test('avisa do que falta e do formato do fabricante', () => {
  assert.deepEqual(open({ 'A/theme.yaml': theme('nova/Nova.ttf') }).missing, ['background.png', 'nova/Nova.ttf']);
  const v = open({ 'OP 1.turtheme': '-', 'fundo.gif': '-' });
  assert.deepEqual([v.themes.length, v.vendor], [0, true]);
});
test('nada escapa da pasta dos temas', () => {
  const p = open({ '../../fora/theme.yaml': theme(), '/etc/theme.yaml': theme(), 'A/theme.yaml': theme('../../x.ttf', '../../../segredo.png'), 'A/x.txt': '-' });
  assert.deepEqual(p.themes.map((t) => t.name), ['A']);
  assert.deepEqual(p.themes[0].files.map((f) => f.path), ['x.txt']);
  assert.equal(safeName('..\\..//a:b*?'), 'a b');
  assert.equal(safeName('...'), 'Tema importado');
});
test('exportar leva as fontes que não são do programa original', () => {
  const plain = packLayout('T', [], ['roboto/Roboto-Black.ttf']), own = packLayout('T', [], ['roboto/a.ttf', 'custom/b.ttf']);
  assert.deepEqual([plain.own, plain.theme('theme.yaml')], [[], 'T/theme.yaml']);
  assert.deepEqual([own.own, own.theme('theme.yaml'), own.font('custom/b.ttf')], [['custom/b.ttf'], 'res/themes/T/theme.yaml', 'res/fonts/custom/b.ttf']);
  assert.equal(usesExtras({ items: { A: {} } }), true);
  assert.equal(usesExtras({ STATS: { CPU: { TEXT: { UNIT: 'F' } } } }), true);
  assert.equal(usesExtras({ STATS: { CPU: { TEXT: { X: 1 } } } }), false);
});
