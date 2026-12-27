import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { firstRun } from '../electron/core/first-run.ts';

test('a primeira abertura copia tudo, e as seguintes não mexem no que é da pessoa', async () => {
  const base = mkdtempSync(join(tmpdir(), 'turzx-teste-')), from = join(base, 'a'), to = join(base, 'b', 'dados');
  try {
    mkdirSync(join(from, 'res_ap', 'themes', 'T'), { recursive: true });
    writeFileSync(join(from, 'res_ap', 'themes', 'T', 'theme.yaml'), 'x');
    writeFileSync(join(from, 'config.yaml'), 'novo');
    // Restos de uma cópia interrompida são refeitos.
    mkdirSync(join(to, 'res_ap.parte'), { recursive: true });
    writeFileSync(join(to, 'res_ap.parte', 'resto'), '');
    await firstRun(from, to);
    assert.equal(readFileSync(join(to, 'res_ap', 'themes', 'T', 'theme.yaml'), 'utf8'), 'x');
    assert.ok(!existsSync(join(to, 'res_ap', 'resto')) && !existsSync(join(to, 'res_ap.parte')) && !existsSync(join(to, 'settings.json')));
    writeFileSync(join(to, 'config.yaml'), 'meu');
    rmSync(join(to, 'res_ap', 'themes', 'T'), { recursive: true });
    await firstRun(from, to);
    assert.equal(readFileSync(join(to, 'config.yaml'), 'utf8'), 'meu');
    assert.ok(!existsSync(join(to, 'res_ap', 'themes', 'T')));
  } finally { rmSync(base, { recursive: true, force: true }); }
});
