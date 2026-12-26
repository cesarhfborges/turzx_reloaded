import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import { readTheme } from '../shared/theme.ts';
import { parseYaml, yamlSet } from '../shared/yaml-edit.ts';

test('a posição Y é lida como número em todos os temas', () => {
  const dir = 'res_ap/themes';
  let checked = 0;
  for (const name of readdirSync(dir)) {
    const file = `${dir}/${name}/theme.yaml`;
    if (!existsSync(file)) continue;
    for (const e of readTheme(readFileSync(file, 'utf8')).elements) {
      assert.ok(!('true' in e.props), `${name}: ${e.id}`);
      if ('X' in e.props) { assert.equal(typeof e.props['Y'], 'number', `${name}: ${e.id}`); checked++; }
    }
  }
  assert.ok(checked > 500);
});
test('Y é gravado sem aspas, e sim/não seguem as regras do Python', () => {
  const next = yamlSet('display:\n  SIZE: 1\nstatic_text:\n  A:\n    TEXT: oi\n    X: 1\n', ['static_text', 'A', 'Y'], 7);
  assert.match(next, /^ {4}Y: 7$/m);
  assert.deepEqual(parseYaml('a: yes\nb: Off\nc: y\nd: N\ne: True').data, { a: true, b: false, c: 'y', d: 'N', e: true });
});
