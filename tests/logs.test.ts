import assert from 'node:assert/strict';
import { test } from 'node:test';
import { book, fromWindow, partOf } from '../electron/core/log.ts';
import { filterLogs, LOG_LIMIT, LogBook, logText, mergeLogs, redact } from '../shared/logs.ts';

const ALL = { levels: ['error', 'warn', 'info', 'debug'] as const, source: '', text: '' };
const every = { ...ALL, levels: [...ALL.levels] };

test('mensagem repetida vira contador e guarda a última hora', () => {
  const b = new LogBook();
  b.add('warn', 'Sensores', 'falhou', '', 1000);
  b.add('info', 'Temas', 'salvo', '', 1500);
  b.add('warn', 'Sensores', 'falhou', '', 2000);
  b.add('error', 'Sensores', 'falhou', '', 2500);
  assert.deepEqual(b.all().map((e) => [e.level, e.count, e.at, e.last]), [['warn', 2, 1000, 2000], ['info', 1, 1500, 1500], ['error', 1, 2500, 2500]]);
});
test('guarda só os últimos registros, dos dois lados', () => {
  const b = new LogBook();
  for (let i = 0; i < LOG_LIMIT + 5; i++) b.add('info', 'App', `n${i}`);
  assert.equal(b.all().length, LOG_LIMIT);
  assert.equal(b.all()[0].text, 'n5');
  const more = b.add('info', 'App', 'novo');
  const merged = mergeLogs(b.all().slice(0, -1), [more, { ...more, count: 2 }]);
  assert.equal(merged.length, LOG_LIMIT);
  assert.equal(merged.at(-1)!.count, 2);
});
test('as linhas seguintes viram detalhe, e chaves somem', () => {
  const e = new LogBook().add('error', 'Clima', 'Falhou em https://x.io/?q=a&appid=segredo&b=1\n  at f()');
  assert.equal(e.text, 'Falhou em https://x.io/?q=a&appid=•••&b=1');
  assert.equal(e.detail, '  at f()');
  assert.ok(!redact('?api_key=segredo').includes('segredo'));
});
test('filtro por nível, parte e palavras, sem ligar para acentos', () => {
  const b = new LogBook();
  b.add('error', 'Cotações', 'Serviço fora do ar');
  b.add('info', 'Temas', 'Tela salva');
  const find = (o: object) => filterLogs(b.all(), { ...every, ...o }).map((e) => e.source);
  assert.deepEqual(find({ levels: ['error'] }), ['Cotações']);
  assert.deepEqual(find({ source: 'Temas' }), ['Temas']);
  assert.deepEqual(find({ text: 'SERVICO ar' }), ['Cotações']);
  assert.deepEqual(find({ text: '-servico' }), ['Temas']);
  assert.equal(find({ text: ' - ' }).length, 2);
});
test('texto para copiar traz repetição e detalhe', () => {
  const b = new LogBook();
  b.add('error', 'App', 'ops', 'linha 1\nlinha 2');
  b.add('error', 'App', 'ops', 'linha 1\nlinha 2');
  assert.match(logText(b.all()), /ERRO {4}\[App\] ops \(2 vezes, última às .*\)\n {4}linha 1\n {4}linha 2\n$/);
});
test('mensagens da janela dizem de que parte vieram', () => {
  book.clear();
  fromWindow('warning', '[Tela] imagem não encontrada', 'main.js:1');
  fromWindow('error', 'Error: x\n at y', 'main.js:2');
  assert.deepEqual(book.all().map((e) => [e.level, e.source, e.text, e.detail]), [['warn', 'Tela', 'imagem não encontrada', ''], ['error', 'Janela', 'Error: x', ' at y\nmain.js:2']]);
  assert.equal(partOf('themes:save'), 'Temas');
});
