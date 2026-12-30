import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bumpOf, decide, notesOf, raise, readCommit } from '../scripts/next-version.mjs';

const c = (subject: string, body = '') => readCommit({ hash: 'abcdef1234', subject, body });
test('cada tipo de commit pede a sua versão', () => {
  const want: Record<string, string> = {
    'fix: a': 'patch', 'fix(editor): a': 'patch', 'perf: a': 'patch', 'feat: a': 'minor', 'feature: a': 'minor', 'Feat(logs): a': 'minor', 'feat!: a': 'major', 'refactor(x)!: a': 'major',
    'docs: a': '', 'doc: a': '', 'chore(release): 0.2.0': '', 'ci: a': '', 'Painel de logs': '', 'fixar o menu': '',
  };
  for (const [s, b] of Object.entries(want)) assert.equal(c(s).bump, b, s);
  assert.equal(c('fix: a', 'texto\n\nBREAKING CHANGE: b').bump, 'major');
});
test('vale a maior mudança, e sem mudança não há versão', () => {
  assert.equal(bumpOf([c('fix: a'), c('feat: b'), c('docs: c')]), 'minor');
  assert.deepEqual(['patch', 'minor', 'major'].map((b) => raise('0.1.9', b)), ['0.1.10', '0.2.0', '1.0.0']);
  assert.deepEqual(decide('v0.1.0', '0.1.0', [c('docs: a')]), { release: false, version: '0.1.0' });
  assert.deepEqual(decide('v0.1.0', '0.1.0', [c('fix: a')]), { release: true, version: '0.1.1' });
  assert.deepEqual(decide('', '0.1.0', [c('qualquer')]), { release: true, version: '0.1.0' });
});
test('as notas separam por assunto e deixam de fora o que não interessa a quem usa', () => {
  const n = notesOf([c('fix: b'), c('feat(logs): a'), c('chore: z')], false);
  assert.ok(n.indexOf('Novidades') < n.indexOf('Correções') && n.includes('- **logs:** a (abcdef1)') && !n.includes('z'));
});
