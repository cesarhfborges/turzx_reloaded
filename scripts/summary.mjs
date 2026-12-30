/**
 * Resumo do GitHub Actions: cada etapa escreve o seu, que aparece na página da execução assim que ela termina.
 *   node scripts/summary.mjs passo <nome> <comando...>   roda o comando, com a saída normal, e guarda tempo e resultado
 *   node scripts/summary.mjs versao|dependencias|conferir|linux|windows|publicar
 * Só usa o que vem com o Node, porque há etapas sem node_modules. O repositório é público: nada de segredo aqui.
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, createReadStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { cpus, release, tmpdir, totalmem } from 'node:os';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { pathToFileURL } from 'node:url';
import { notesOf, pending } from './next-version.mjs';

const env = process.env, TEMP = join(env.RUNNER_TEMP ?? tmpdir(), 'resumo');
const SERVER = env.GITHUB_SERVER_URL ?? 'https://github.com', REPO = `${SERVER}/${env.GITHUB_REPOSITORY ?? ''}`;
const json = (f) => JSON.parse(readFileSync(f, 'utf8'));

/** Texto de fora (mensagem de commit, saída de teste) nunca vira formatação, tabela, HTML nem menção a alguém. */
export const plain = (t) => String(t).replace(/\x1b\[[0-9;]*m/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/[\\`*_[\]|~#]/g, '\\$&').replace(/@/g, '@\u200b').replace(/\s*\n\s*/g, ' ').trim();
export const size = (b) => (b >= 1e9 ? `${(b / 1e9).toFixed(2)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${(b / 1e3).toFixed(1)} KB`).replace('.', ',');
export const time = (ms) => { const s = Math.round(ms / 1000); return ms < 1000 ? 'menos de 1 s' : s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`; };
export const table = (head, rows) => (rows.length ? `| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}` : '');
const facts = (rows) => table(['', ''], rows.filter((r) => r[1]).map(([k, v]) => [`**${k}**`, v]));
const fold = (title, body) => (body ? `<details><summary>${title}</summary>\n\n${body}\n\n</details>` : '');
const link = (text, url) => `[${text}](${url})`;
const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;

/** Lê o fim da saída dos testes do Node: totais e nomes dos que falharam. */
export function testsOf(log) {
  const text = log.replace(/\x1b\[[0-9;]*m/g, ''), n = (k) => Number(new RegExp(`^(?:ℹ|#) ${k} (\\d+)`, 'm').exec(text)?.[1] ?? NaN);
  const failed = [...text.matchAll(/^\s*(?:✖|not ok \d+ -) (.+?)(?: \([\d.]+ms\))?$/gm)].map((m) => m[1]).filter((t) => t !== 'failing tests:');
  return { total: n('tests'), pass: n('pass'), fail: n('fail'), skipped: n('skipped'), failed: [...new Set(failed)] };
}

const stepFile = (name) => join(TEMP, `${name}.json`);
const step = (name) => (existsSync(stepFile(name)) ? json(stepFile(name)) : null);
/** Uma linha por passo. O que não chegou a rodar, por uma falha antes dele, também aparece. */
export const stepRow = (title, s) => [title, !s ? '⏭️ não chegou a rodar' : s.code === 0 ? '✅ concluído' : `❌ falhou (código ${s.code})`, s ? time(s.ms) : '–'];
const steps = (list) => table(['Passo', 'Resultado', 'Tempo'], list.map(([title, name]) => stepRow(title, step(name))));
/** O fim da saída de quem falhou, para não precisar procurar no log. */
const failures = (list) => list.map(([title, name]) => [title, step(name)]).filter(([, s]) => s && s.code !== 0)
  .map(([title, s]) => `**Fim da saída de "${title}":**\n\n<pre>${s.tail.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '&#10;')}</pre>`).join('\n\n');

async function runStep(name, command) {
  mkdirSync(TEMP, { recursive: true });
  const at = Date.now();
  let log = '';
  const code = await new Promise((ok) => {
    const p = spawn(command.join(' '), { shell: true, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const k of ['stdout', 'stderr']) p[k].setEncoding('utf8').on('data', (d) => { process[k].write(d); log = (log + d).slice(-2e6); });
    p.on('error', (e) => { console.error(e.message); ok(1); });
    p.on('close', (c) => ok(c ?? 1));
  });
  const text = log.replace(/\x1b\[[0-9;]*m/g, '').trimEnd();
  writeFileSync(stepFile(name), JSON.stringify({ code, ms: Date.now() - at, tail: text.split('\n').slice(-25).join('\n').slice(-4000), ...(name === 'testes' ? { tests: testsOf(log) } : {}) }));
  process.exitCode = code;
}

const machine = () => `${env.ImageOS ? `${env.ImageOS} ${env.ImageVersion ?? ''}`.trim() : process.platform} (${release()}, ${process.arch}), ${count(cpus().length, 'núcleo', 'núcleos')}, ${Math.round(totalmem() / 2 ** 30)} GB de memória`;
const installed = (name) => { try { return json(join('node_modules', name, 'package.json')).version; } catch { return ''; } };
function files(dir) { return existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => { const path = join(f.parentPath, f.name); return { path: path.replaceAll('\\', '/'), bytes: statSync(path).size }; }) : []; }
const sum = (l) => l.reduce((a, f) => a + f.bytes, 0);
const folders = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter((d) => d.isDirectory()).length : 0);

const WHY = { major: 'há mudança que quebra o uso anterior', minor: 'há novidade (`feat`)', patch: 'só correções (`fix`, `perf` ou `revert`)' };
function versionPart() {
  const p = pending(), pkg = json('package.json'), head = p.head, manual = env.GITHUB_EVENT_NAME === 'workflow_dispatch', others = p.commits.filter((c) => !c.title);
  const branch = env.GITHUB_REF_NAME ?? 'master', actor = env.GITHUB_ACTOR;
  return [
    `## 🏷️ ${pkg.productName} ${p.version}`, plain(pkg.description) + '.',
    p.release ? '' : '> [!NOTE]\n> **Este envio não gera versão nova:** não há `feat`, `fix` ou `perf` desde a última.' + (manual ? ' Os arquivos são gerados para teste, sem publicar.' : ' A execução para depois da conferência.'),
    facts([
      ['Versão', p.release ? `${p.tag ? `${p.tag.slice(1)} → ` : ''}**${p.version}**` : `${p.version}, sem mudança`], ['Motivo', p.release ? (p.tag ? WHY[p.bump] : 'primeira versão publicada') : ''],
      ['Branch', link(`\`${branch}\``, `${REPO}/tree/${branch}`)], ['Commit', `${link(`\`${head.hash.slice(0, 7)}\``, `${REPO}/commit/${head.hash}`)} ${plain(head.subject)}`], ['Data do commit', head.date],
      ['Iniciado por', actor ? `${link(plain(actor), `${SERVER}/${actor}`)}, ${manual ? 'à mão' : 'ao enviar para a branch'}` : ''], ['Mudanças', `${count(p.commits.length, 'commit', 'commits')} desde ${p.tag ? link(p.tag, `${REPO}/releases/tag/${p.tag}`) : 'o início'}`],
      ['Licença', pkg.license], ['Execução', `nº ${env.GITHUB_RUN_NUMBER ?? '–'}, tentativa ${env.GITHUB_RUN_ATTEMPT ?? '–'}`],
    ]),
    p.release ? `### O que entra nesta versão\n\n${notesOf(p.commits.map((c) => ({ ...c, text: plain(c.text), scope: plain(c.scope) })), !p.tag).replace(/^### /gm, '#### ')}` : '',
    fold(`${count(others.length, 'commit que não aparece', 'commits que não aparecem')} nas notas da versão`, others.map((c) => `- ${link(`\`${c.hash.slice(0, 7)}\``, `${REPO}/commit/${c.hash}`)} ${plain(c.subject)}`).join('\n')),
  ];
}

const MAIN = { electron: 'Base do app', '@angular/core': 'Interface', primeng: 'Componentes da interface', typescript: 'Linguagem', esbuild: 'Compilação', 'electron-builder': 'Geração dos pacotes', 'electron-updater': 'Atualização automática', serialport: 'Displays pela porta serial', usb: 'Displays direto pelo USB' };
function dependenciesPart() {
  const pkg = json('package.json'), lock = existsSync('node_modules/.package-lock.json') ? Object.keys(json('node_modules/.package-lock.json').packages).length : 0;
  const cached = env.CACHE_HIT === 'true', s = step('instalar'), all = Object.entries({ ...pkg.dependencies, ...pkg.devDependencies });
  return [
    `## 📦 Dependências no ${process.platform === 'win32' ? 'Windows' : 'Linux'}`,
    facts([
      ['Resultado', cached ? '✅ reaproveitadas do cache, porque nada mudou desde a última execução' : !s ? '⏭️ a instalação não chegou a rodar' : s.code ? '❌ a instalação falhou' : `✅ instaladas do zero em ${time(s.ms)} e guardadas no cache`],
      ['Pacotes', lock ? `${lock} instalados, ${all.length} pedidos pelo projeto (${count(Object.keys(pkg.dependencies).length, 'vai', 'vão')} no app)` : ''], ['Node', process.version], ['npm', /npm\/(\S+)/.exec(env.npm_config_user_agent ?? '')?.[1] ?? env.NPM_VERSION ?? ''], ['Máquina', machine()],
    ]),
    `### Principais\n\n${table(['Pacote', 'Versão', 'Para que serve'], Object.entries(MAIN).map(([n, use]) => [`\`${n}\``, installed(n) || 'não instalado', use]))}`,
    fold(`Todas as ${all.length} dependências pedidas pelo projeto`, table(['Pacote', 'Pedida', 'Instalada', 'Vai no app'], all.map(([n, v]) => [`\`${n}\``, `\`${v}\``, installed(n) || '–', n in pkg.dependencies ? 'sim' : 'compilada ou só na geração']))),
    failures([['Instalar', 'instalar']]),
  ];
}

const CHECKS = [['Conferir os tipos', 'tipos'], ['Compilar o processo principal', 'principal'], ['Compilar a interface', 'interface'], ['Testes', 'testes']];
function checkPart() {
  const t = step('testes')?.tests, main = files('dist/main'), ui = files('dist/ui/browser'), app = (l) => l.filter((f) => !f.path.endsWith('.map'));
  return [
    '## 🔎 Conferência e compilação', steps(CHECKS),
    t && Number.isFinite(t.total) ? `### Testes\n\n${facts([['Resultado', `${t.fail ? '❌' : '✅'} ${t.pass} de ${t.total} passaram`], ['Falharam', t.fail ? String(t.fail) : ''], ['Pulados', t.skipped ? String(t.skipped) : ''], ['Arquivos de teste', String(files('tests').filter((f) => f.path.endsWith('.test.ts')).length)]])}${t.failed.length ? `\n\n${t.failed.map((n) => `- ❌ ${plain(n)}`).join('\n')}` : ''}` : '',
    main.length || ui.length ? `### Compilado\n\n${facts([['Processo principal', main.length ? size(sum(app(main))) : ''], ['Interface', ui.length ? `${size(sum(app(ui)))} em ${count(app(ui).length, 'arquivo', 'arquivos')}` : '']])}` : '',
    fold('Maiores arquivos', table(['Arquivo', 'Tamanho'], app([...main, ...ui]).sort((a, b) => b.bytes - a.bytes).slice(0, 10).map((f) => [`\`${f.path}\``, size(f.bytes)]))),
    failures(CHECKS),
  ];
}

const USES = [[/\.AppImage$/, 'Roda direto, sem instalar'], [/\.deb$/, 'Instalador para Debian, Ubuntu e Mint'], [/setup\.exe$/, 'Instalador'], [/portable\.zip$/, 'Portátil: extrair e abrir'], [/\.blockmap$/, 'Permite baixar só o que mudou'], [/\.yml$/, 'Lista que o app lê para se atualizar']];
const useOf = (f) => USES.find(([r]) => r.test(f))?.[1] ?? '';
const PACK = [['Gravar a versão', 'numero'], ['Gerar os pacotes', 'pacotes'], ['Conferir os pacotes', 'pacotes-conferidos']];
async function packagePart(system) {
  const names = existsSync('release') ? readdirSync('release').filter((f) => (system === 'linux' ? /\.(AppImage|deb)$|^latest-linux\.yml$/ : /\.(exe|zip|blockmap)$|^latest\.yml$/).test(f)) : [];
  const rows = await Promise.all(names.map(async (f) => { const h = createHash('sha256'); await pipeline(createReadStream(join('release', f)), h); return { f, bytes: statSync(join('release', f)).size, sha: h.digest('hex') }; }));
  rows.sort((a, b) => b.bytes - a.bytes);
  return [
    system === 'linux' ? '## 🐧 Pacotes do Linux' : '## 🪟 Pacotes do Windows', steps(PACK),
    rows.length ? `### Arquivos\n\n${table(['Arquivo', 'Tamanho', 'O que é'], rows.map((r) => [`\`${r.f}\``, size(r.bytes), useOf(r.f)]))}` : '',
    facts([
      ['Versão do app', json('package.json').version], ['Arquitetura', 'x64'], ['Electron', installed('electron')], ['Temas incluídos', String(folders('res_ap/themes'))],
      ['Conferido', step('pacotes-conferidos')?.code === 0 ? 'formatos, somas da lista de atualização, licença e ausência de configurações pessoais' : ''],
      ['Assinatura digital', system === 'windows' ? 'não tem: o SmartScreen avisa na primeira vez' : ''], ['Máquina', machine()],
    ]),
    fold('Códigos SHA-256, para conferir um arquivo baixado', table(['Arquivo', 'SHA-256'], rows.map((r) => [`\`${r.f}\``, `\`${r.sha}\``]))), failures(PACK),
  ];
}

function publishPart() {
  const version = env.VERSAO ?? '', tag = `v${version}`, dir = env.PACOTES ?? '', s = step('publicar'), ok = s?.code === 0, start = Number(env.INICIO);
  const list = files(dir).map((f) => ({ name: f.path.split('/').pop(), bytes: f.bytes })).sort((a, b) => a.name.localeCompare(b.name)), people = list.filter((f) => !/\.(yml|blockmap)$/.test(f.name));
  const url = (f) => `${REPO}/releases/download/${tag}/${encodeURIComponent(f)}`;
  const notes = ok && existsSync('CHANGELOG.md') ? readFileSync('CHANGELOG.md', 'utf8').split(/^## /m).find((p) => p.startsWith(`${version} `))?.split('\n').slice(1).join('\n').trim() : '';
  return [
    ok ? `## 🚀 Versão ${version} publicada` : `## ❌ A versão ${version} não foi publicada`,
    facts([
      ['Página', ok ? link(`TURZX Studio ${version}`, `${REPO}/releases/tag/${tag}`) : ''], ['Tag', ok ? `\`${tag}\`` : ''], ['Gravado na master', ok ? '`package.json`, `package-lock.json` e `CHANGELOG.md`' : ''],
      ['Arquivos', `${list.length}, somando ${size(sum(list))}`], ['Tempo de envio', s ? time(s.ms) : ''], ['Tempo total', start ? time(Date.now() - start * 1000) : ''],
    ]),
    ok ? `### Baixar\n\n${table(['Arquivo', 'Tamanho', 'O que é'], people.map((f) => [link(f.name, url(f.name)), size(f.bytes), useOf(f.name)]))}` : '',
    fold('Notas da versão', notes ? notes.replace(/</g, '&lt;') : ''),
    ok ? 'O app instalado encontra esta versão sozinho. Quem desenvolve precisa rodar `git pull --rebase` antes do próximo envio.' : 'Nada fica pela metade para quem usa: a página só aparece depois do último arquivo. Dá para tentar de novo em **Re-run failed jobs**.',
    failures([['Publicar', 'publicar']]),
  ];
}

const PARTS = { versao: versionPart, dependencias: dependenciesPart, conferir: checkPart, linux: () => packagePart('linux'), windows: () => packagePart('windows'), publicar: publishPart };
async function main() {
  const [what, name, ...command] = process.argv.slice(2);
  if (what === 'passo') return runStep(name, command);
  if (!PARTS[what]) { console.error(`Use: passo <nome> <comando> ou ${Object.keys(PARTS).join('|')}`); process.exitCode = 2; return; }
  const text = `${(await PARTS[what]()).filter(Boolean).join('\n\n')}\n`;
  console.log(text);
  if (env.GITHUB_STEP_SUMMARY) appendFileSync(env.GITHUB_STEP_SUMMARY, text);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
