import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { register } from 'node:module';
import { test } from 'node:test';

const fake = 'data:text/javascript,' + encodeURIComponent("export const app = { getAppPath: () => '/app' }, net = {};");
register('data:text/javascript,' + encodeURIComponent(`export const resolve = (s, c, n) => s === 'electron' ? { url: ${JSON.stringify(fake)}, shortCircuit: true } : n(s, c);`));

test('ligar o servidor do LibreHardwareMonitor não perde o que a pessoa escolheu', async () => {
  const { withServer } = await import('../electron/modules/lhm.ts');
  const fresh = withServer('');
  for (const k of ['runWebServerMenuItem" value="true"', 'listenerPort" value="8085"', 'startMinMenuItem" value="true"']) assert.ok(fresh.includes(k), k);
  const mine = withServer('<?xml version="1.0"?><configuration><appSettings><add key="runWebServerMenuItem" value="false" /><add key="startMinMenuItem" value="false" /><add key="hddMenuItem" value="false" /></appSettings></configuration>');
  assert.match(mine, /runWebServerMenuItem" value="true"/);
  assert.match(mine, /startMinMenuItem" value="false"/);
  assert.match(mine, /hddMenuItem" value="false"/);
  assert.equal(mine.match(/runWebServerMenuItem/g)?.length, 1);
  assert.equal(withServer(mine), mine);
});
test('a leitura do LibreHardwareMonitor prefere a temperatura do processador inteiro e acha as ventoinhas', async () => {
  const { lhmFans, mapLhm } = await import('../electron/modules/lhm.ts');
  const n = (SensorId: string, Text: string, Value: string) => ({ SensorId, Text, Value });
  const root = { Children: [
    n('/lpc/nct6798d/0/fan/0', 'Fan #1', '828 RPM'), n('/lpc/nct6798d/0/fan/1', 'Fan #2', '0 RPM'), n('/lpc/nct6798d/0/control/0', 'Fan #1', '46,3 %'), n('/lpc/nct6798d/0/control/1', 'Fan #2', '20,0 %'),
    n('/intelcpu/0/temperature/1', 'Core Average', '49,3 °C'), n('/intelcpu/0/temperature/14', 'CPU Package', '57,0 °C'), n('/gpu-nvidia/0/fan/1', 'GPU Fan', '1056 RPM'), n('/gpu-nvidia/0/control/1', 'GPU Fan', '30,0 %'),
  ] };
  assert.deepEqual(lhmFans(root), [{ id: 'nct6798d/Fan #1', percent: 46, rpm: 828 }]);
  assert.equal(mapLhm(root)['CPU.TEMPERATURE'], 57);
  assert.equal(mapLhm(root)['CPU.FAN_SPEED'], undefined);
  assert.equal(mapLhm(root, 'nct6798d/Fan #1')['CPU.FAN_SPEED'], 46);
});
test('o programa de música do Windows: escolha e nome', async () => {
  const { pickSession } = await import('../electron/modules/music.ts');
  const { programName } = await import('../electron/core/windows-media.ts');
  const s = (id: string, status: string) => ({ id, name: '', status, title: '', artist: '', album: '', length: 0, position: 0, at: 0, next: false, previous: false, seek: false });
  const list = [s('a', 'Paused'), s('b', 'Playing'), s('c', 'Stopped')];
  assert.deepEqual([pickSession(list, '', '')?.id, pickSession(list, 'c', '')?.id, pickSession([list[0], list[2]], '', 'c')?.id, pickSession([], '', '')], ['b', 'c', 'c', undefined]);
  assert.deepEqual(['Spotify.exe', 'SpotifyAB.SpotifyMusic_zpd!Spotify', 'Microsoft.ZuneMusic_8we!App'].map((id) => programName({ id, name: '' })), ['Spotify', 'Spotify', 'ZuneMusic']);
});
test('um aviso do Windows vira aviso, e um vazio é ignorado', async () => {
  const { winNotice } = await import('../electron/core/windows-media.ts');
  const n = winNotice({ type: 'notice', id: '1:2', app: 'Correio', title: 'Nova', body: 'Olá\ntchau' });
  assert.deepEqual([n?.id, n?.app, n?.title, n?.body], ['1:2', 'Correio', 'Nova', 'Olá\ntchau']);
  assert.equal(winNotice({ type: 'notice', id: '1', app: 'x', title: '', body: '' }), null);
});
test('os scripts do Windows só têm ASCII: o PowerShell 5.1 estraga o resto', () => {
  for (const f of ['multimedia', 'lhm']) assert.ok(!/[^\x00-\x7f]/.test(readFileSync(new URL(`../assets/windows/${f}.ps1`, import.meta.url), 'utf8')), f);
});
