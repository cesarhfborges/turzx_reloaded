import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { DEFAULT_SETTINGS } from '../electron/core/context.ts';
import { hoursOf, installKind, isDue, RELEASES, updateProblem } from '../shared/updates.ts';
import { parseYaml } from '../shared/yaml-edit.ts';

const H = 3_600_000, base = { on: true, hours: 6, tried: 0, failed: false }, now = 1000 * H;
test('de fábrica: ligado, ao abrir e a cada 6 horas', () => {
  assert.equal(DEFAULT_SETTINGS.autoUpdate, true);
  assert.equal(DEFAULT_SETTINGS.updateHours, 6);
  assert.ok(isDue(now, base));
  assert.ok(!isDue(now, { ...base, tried: now - 6 * H + 1 }));
  assert.ok(isDue(now, { ...base, tried: now - 6 * H }));
});
test('desligado nunca consulta; falha tenta de novo antes; relógio atrasado não trava', () => {
  assert.ok(!isDue(now, { ...base, on: false }));
  assert.ok(isDue(now, { ...base, failed: true, tried: now - H / 4 }));
  assert.ok(!isDue(now, { ...base, failed: true, tried: now - H / 5 }));
  assert.ok(isDue(now, { ...base, tried: now + H }));
  assert.equal(hoursOf(0), 6);
  assert.equal(hoursOf(12), 12);
});
test('reconhece como o app foi instalado', () => {
  const o = { packaged: true, platform: 'linux', appImage: false, packageType: '', uninstaller: false };
  assert.equal(installKind({ ...o, packaged: false }), 'none');
  assert.equal(installKind(o), 'none');
  assert.equal(installKind({ ...o, appImage: true }), 'appimage');
  assert.equal(installKind({ ...o, packageType: 'deb' }), 'deb');
  assert.equal(installKind({ ...o, platform: 'win32', uninstaller: true }), 'nsis');
  assert.equal(installKind({ ...o, platform: 'win32' }), 'portable');
});
test('o pacote aponta para o mesmo repositório e leva configurações neutras', () => {
  const p = JSON.parse(readFileSync('package.json', 'utf8')).build;
  assert.ok(RELEASES.includes(`/${p.publish.owner}/${p.publish.repo}/`));
  // Com a versão no nome, a atualização trocaria o nome do arquivo e o início automático se perderia.
  assert.ok(!p.appImage.artifactName.includes('version'));
  // Quem baixa reconhece o sistema pelo nome do arquivo.
  for (const n of [p.appImage, p.deb]) assert.ok(n.artifactName.includes('-linux-'));
  for (const n of [p.win, p.nsis]) assert.ok(n.artifactName.includes('-windows-'));
  const c = parseYaml(readFileSync('defaults/config.yaml', 'utf8')).data;
  assert.deepEqual([c.config.COM_PORT, c.config.ETH, c.config.CPU_FAN, c.config.WEATHER_CITY, c.config.WEATHER_API_KEY, c.config.WEATHER_LATITUDE], ['AUTO', '', 'AUTO', '', '', 45.75]);
});
test('nenhuma plataforma troca a lista de arquivos do pacote', () => {
  // Um `files` por plataforma só com exclusões faz o empacotador incluir a pasta inteira do projeto.
  const { build } = JSON.parse(readFileSync('package.json', 'utf8'));
  assert.equal(build.linux.files ?? build.win.files, undefined);
  assert.ok(!build.files.some((f: string) => /settings|config/.test(f)));
});
test('falhas viram frases', () => {
  assert.match(updateProblem({ message: 'net::ERR_INTERNET_DISCONNECTED' }), /internet/);
  assert.match(updateProblem({ code: 'ERR_UPDATER_CHANNEL_FILE_NOT_FOUND' }), /publicada/);
  assert.match(updateProblem({ message: 'x' }), /Logs/);
});
