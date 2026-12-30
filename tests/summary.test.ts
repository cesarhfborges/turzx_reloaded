import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { plain, size, stepRow, table, testsOf, time } from '../scripts/summary.mjs';

test('resumo: texto de commit não vira formatação, HTML nem menção', () => {
  assert.equal(plain('a | <img src=x> **b** `c`\n@fulano'), 'a \\| &lt;img src=x&gt; \\*\\*b\\*\\* \\`c\\` @\u200bfulano');
  assert.deepEqual([size(1_460_000), size(2_500_000_000), time(400), time(59_400), time(135_000)], ['1,5 MB', '2,50 GB', 'menos de 1 s', '59 s', '2 min 15 s']);
  assert.equal(table(['a'], []), '');
});
test('resumo: totais e nomes dos testes que falharam', () => {
  const t = testsOf('✔ um (1.2ms)\n✖ dois (3ms)\nℹ tests 2\nℹ pass 1\nℹ fail 1\nℹ skipped 0\n✖ failing tests:\n✖ dois (3ms)\n');
  assert.deepEqual(t, { total: 2, pass: 1, fail: 1, skipped: 0, failed: ['dois'] });
  assert.match(stepRow('x', null)[1], /não chegou/);
});
test('resumo: um passo que falha continua falhando, e o fim da saída fica guardado', () => {
  const dir = mkdtempSync(join(tmpdir(), 'turzx-resumo-')), env = { ...process.env, RUNNER_TEMP: dir };
  const run = (...a: string[]) => spawnSync(process.execPath, ['scripts/summary.mjs', ...a], { env, encoding: 'utf8' });
  try {
    const bad = run('passo', 'x', 'echo ola && exit 3'), good = run('passo', 'y', 'echo bom');
    assert.deepEqual([bad.status, good.status, good.stdout.trim()], [3, 0, 'bom']);
    const saved = JSON.parse(readFileSync(join(dir, 'resumo', 'x.json'), 'utf8'));
    assert.equal(saved.code, 3);
    assert.match(saved.tail, /ola/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
