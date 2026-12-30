import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { removeInside } from '../electron/core/remove.ts';

test('remover apaga só o item pedido, nunca a pasta toda nem o que está fora', async () => {
  const base = mkdtempSync(join(tmpdir(), 'turzx-remove-')), root = join(base, 'themes');
  try {
    for (const d of ['A tela', 'Outra', '..parecido']) { mkdirSync(join(root, d), { recursive: true }); writeFileSync(join(root, d, 'theme.yaml'), 'x'); }
    mkdirSync(join(base, 'fora')); writeFileSync(join(base, 'fora', 'importante'), 'x');
    for (const n of ['', '.', '..', '../fora', 'A tela/..', '/etc', 'A tela/theme.yaml', '..\\fora']) await assert.rejects(removeInside(root, n), /Nome inválido/, n);
    await removeInside(root, 'A tela');
    await removeInside(root, '..parecido');
    assert.deepEqual([existsSync(join(root, 'A tela')), existsSync(join(root, 'Outra')), existsSync(join(base, 'fora', 'importante'))], [false, true, true]);
    if (process.platform !== 'win32') {
      symlinkSync(join(base, 'fora'), join(root, 'atalho'));
      await removeInside(root, 'atalho');
      assert.deepEqual([existsSync(join(root, 'atalho')), existsSync(join(base, 'fora', 'importante'))], [false, true], 'de um atalho sai só o atalho');
    }
  } finally { rmSync(base, { recursive: true, force: true }); }
});
