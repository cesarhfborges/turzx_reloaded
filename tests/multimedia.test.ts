import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { register } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { KINDS, LAYOUTS, layoutSet, MULTIMEDIA, multimediaOf, plainText, clock, positionAt, SILENCE } from '../shared/multimedia.ts';
import { unwrap } from '../electron/core/user-bus.ts';
import { wrapText } from '../src/app/engine/wrap.ts';

// O Electron só existe dentro do app: aqui basta o que estes módulos usam dele.
const fake = 'data:text/javascript,' + encodeURIComponent("export const app = { isPackaged: false, getAppPath: () => '/pasta com espaço/$app', getPath: () => '/tmp' }, net = {}, nativeTheme = {}, dialog = {}, shell = {}, BrowserWindow = {}, screen = {};");
register('data:text/javascript,' + encodeURIComponent(`export const resolve = (s, c, n) => s === 'electron' ? { url: ${JSON.stringify(fake)}, shortCircuit: true } : n(s.startsWith('@shared/') ? '${new URL('../shared/', import.meta.url).href}' + s.slice(8) + '.ts' : s, c);`));

test('o texto dos avisos chega sem marcação', () => {
  assert.equal(plainText('<b>Olá</b> &amp; tchau<br>a &lt; b &#233;'), 'Olá & tchau\na < b é');
  assert.equal(plainText('2 < 3 e 5 > 4'), '2 < 3 e 5 > 4');
  assert.equal(plainText('ruim &#0;&#99999999; &nada;'), 'ruim &nada;');
});
test('tempo da música', () => {
  assert.deepEqual([clock(0), clock(65.9), clock(3725)], ['0:00', '1:05', '1:02:05']);
  const m = { ...SILENCE, status: 'playing' as const, length: 100, position: 95, at: 1000 };
  assert.equal(positionAt(m, 3000), 97);
  assert.equal(positionAt(m, 60000), 100);
  assert.equal(positionAt({ ...m, status: 'paused' }, 60000), 95);
});
test('o que foi salvo por uma versão anterior ganha o que falta, sempre sem permissão', () => {
  assert.deepEqual(multimediaOf(undefined), MULTIMEDIA);
  assert.equal(MULTIMEDIA.music || MULTIMEDIA.notices, false);
  // O balão único de antes vira o dos avisos; música e volume herdam as cores e ganham layout próprio.
  const m = multimediaOf({ music: true, balloon: { seconds: 9, notices: false, accent: '1, 2, 3', place: 'br', ignore: ['X'] } });
  assert.deepEqual([m.music, m.notices, m.ignore], [true, false, ['X']]);
  assert.deepEqual([m.balloons.notice.on, m.balloons.notice.seconds, m.balloons.notice.place, m.balloons.notice.layout], [false, 9, 'br', 'card']);
  assert.deepEqual([m.balloons.music.on, m.balloons.music.accent, m.balloons.music.layout], [true, '1, 2, 3', 'player']);
  assert.deepEqual([m.balloons.volume.accent, m.balloons.volume.layout, m.balloons.volume.seconds], ['1, 2, 3', 'bar', 2]);
  assert.ok(!('balloon' in m));
  assert.deepEqual(multimediaOf(m), m);
  assert.equal(multimediaOf({ balloons: { ...m.balloons, music: { ...m.balloons.music, layout: 'sumiu' } } }).balloons.music.layout, 'player');
});
test('todo layout tem desenho, e os tamanhos seguem o display', async () => {
  const { balloonPlace, DRAWINGS } = await import('../src/app/engine/balloon.ts');
  for (const k of KINDS) assert.deepEqual(Object.keys(DRAWINGS[k]).sort(), LAYOUTS[k].map((l) => l.id).sort());
  assert.equal(layoutSet(LAYOUTS.volume[0], 640).titleSize, 40);
  assert.equal(layoutSet(LAYOUTS.volume[0], 640).width, 84);
  assert.deepEqual(balloonPlace('br', 10, 100, 50, 320, 480), { x: 210, y: 420, w: 100, h: 50 });
  // Um balão do tamanho da tela não sai dela por causa da margem.
  assert.deepEqual(balloonPlace('tl', 50, 320, 480, 320, 480), { x: 0, y: 0, w: 320, h: 480 });
});
test('os estilos macOS e Windows existem nos três tipos e trazem as próprias cores', () => {
  for (const k of KINDS) for (const id of ['mac', 'windows']) {
    const l = LAYOUTS[k].find((x) => x.id === id);
    assert.ok(l?.set.background && l.set.color && l.set.accent && l.set.opacity, `${k}: ${id}`);
  }
});
test('o texto do balão quebra na largura e avisa quando foi cortado', () => {
  const w = (t: string) => [...t].length;
  assert.deepEqual(wrapText('um dois três quatro', 8, 5, w), ['um dois', 'três', 'quatro']);
  assert.deepEqual(wrapText('um dois três quatro', 8, 2, w), ['um dois', 'três qu…']);
  assert.deepEqual(wrapText('a\nb\nc', 8, 5, w), ['a', 'b', 'c']);
  assert.deepEqual(wrapText('abcdefghij', 4, 3, w), ['abcd', 'efgh', 'ij']);
  assert.deepEqual(wrapText('', 8, 2, w), []);
  assert.equal(wrapText('😀😀😀', 0, 2, w).length, 2);
});
test('as respostas do sistema perdem o invólucro de tipos', () => {
  assert.deepEqual(unwrap([{ PlaybackStatus: { type: 's', data: 'Playing' }, Metadata: { type: 'a{sv}', data: { 'xesam:artist': { type: 'as', data: ['A', 'B'] } } } }]), [{ PlaybackStatus: 'Playing', Metadata: { 'xesam:artist': ['A', 'B'] } }]);
});
test('um pedido de aviso vira aviso, e o resto é ignorado', async () => {
  const { noticeOf } = await import('../electron/modules/multimedia.ts');
  const n = noticeOf({ type: 'method_call', sender: ':1.5', cookie: 7, payload: { data: ['Correio', 0, 'x', 'Nova <i>mensagem</i>', 'Olá', [], {}, -1] } });
  assert.deepEqual([n?.id, n?.app, n?.title, n?.body], [':1.5:7', 'Correio', 'Nova mensagem', 'Olá']);
  assert.equal(noticeOf({ type: 'method_call', payload: { data: ['Correio', 12, 'x', 'a', ''] } })?.id, 'Correio:12');
  assert.equal(noticeOf({ type: 'signal', payload: { data: ['a', 0, '', 'b', ''] } }), null);
  assert.equal(noticeOf({ type: 'method_call', payload: { data: ['a', 0, '', '', ''] } }), null);
});
test('abrir com o computador grava só o próprio arquivo e avisa do programa original', { skip: process.platform !== 'linux' }, async () => {
  const { quoted, startupModule } = await import('../electron/modules/startup.ts');
  assert.equal(quoted('/a b/$c'), '"/a b/\\\\$c"');
  assert.equal(quoted('100%'), '"100%%"');
  const home = mkdtempSync(join(tmpdir(), 'turzx-inicio-')), dir = join(home, 'autostart'), other = join(dir, 'TURZX.desktop'), text = '[Desktop Entry]\nName=TURZX\nExec=/x/turzx/run.sh\n';
  const before = process.env['XDG_CONFIG_HOME'];
  process.env['XDG_CONFIG_HOME'] = home;
  try {
    const on: Record<string, (...a: any[]) => any> = {};
    await startupModule.setup({ handle: (k: string, f: any) => { on[k] = f; } } as never);
    assert.deepEqual(on['startup:get'](), { on: false, rival: null });
    mkdirSync(dir);
    writeFileSync(other, text);
    assert.deepEqual(on['startup:set'](true), { on: true, rival: 'TURZX' });
    assert.match(readFileSync(join(dir, 'turzx-studio.desktop'), 'utf8'), /^Exec=".+" "\/pasta com espaço\/\\\\\$app" "--hidden"$/m);
    assert.deepEqual(on['startup:set'](false), { on: false, rival: 'TURZX' });
    assert.equal(existsSync(join(dir, 'turzx-studio.desktop')), false);
    assert.equal(readFileSync(other, 'utf8'), text);
  } finally {
    if (before === undefined) delete process.env['XDG_CONFIG_HOME']; else process.env['XDG_CONFIG_HOME'] = before;
    rmSync(home, { recursive: true, force: true });
  }
});
test('a capa é reconhecida pelo conteúdo, e um vídeo do YouTube sempre tem de onde tirar uma', async () => {
  const { coverSources, sniff } = await import('../electron/modules/music.ts');
  const head = (t: string) => Uint8Array.from([...t].map((c) => c.charCodeAt(0)));
  assert.equal(sniff(head('\0\0\0\x20ftypavif\0\0\0\0')), 'image/avif');
  assert.equal(sniff(head('RIFF\0\0\0\0WEBPVP8 ')), 'image/webp');
  assert.equal(sniff(head('\xff\xd8\xff')), 'image/jpeg');
  assert.equal(sniff(head('<!doctype html>')), null);
  assert.equal(sniff(new Uint8Array()), null);
  const thumb = 'https://i.ytimg.com/vi/2AIh97PL6-g/mqdefault.jpg';
  assert.deepEqual(coverSources({ 'mpris:artUrl': 'file:///x.png', 'xesam:url': 'https://www.youtube.com/watch?list=a&v=2AIh97PL6-g&t=3' }), ['file:///x.png', thumb]);
  assert.deepEqual(coverSources({ 'xesam:url': 'https://youtu.be/2AIh97PL6-g' }), [thumb]);
  assert.deepEqual(coverSources({ 'xesam:url': 'https://exemplo.com/watch?v=2AIh97PL6-g' }), []);
});
