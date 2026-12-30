/** Confere os pacotes antes de publicar: formatos presentes e a lista que o app lê para se atualizar batendo com os arquivos. */
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { parse } from 'yaml';

const DIR = process.argv[3] ?? 'release', { version } = JSON.parse(readFileSync('package.json', 'utf8'));
const WANT = {
  linux: { list: 'latest-linux.yml', files: ['TURZX-Studio-linux-x64.AppImage', `TURZX-Studio-${version}-linux-x64.deb`], updates: 2 },
  windows: { list: 'latest.yml', files: [`TURZX-Studio-${version}-windows-x64-setup.exe`, `TURZX-Studio-${version}-windows-x64-portable.zip`], updates: 1 },
};
const want = WANT[process.argv[2]], problems = [];
if (!want) { console.error('Use: node scripts/check-release.mjs linux|windows'); process.exit(2); }
for (const f of want.files) if (!existsSync(join(DIR, f))) problems.push(`Falta ${f}. Há: ${readdirSync(DIR).join(', ')}`);
const list = parse(readFileSync(join(DIR, want.list), 'utf8'));
if (list.version !== version) problems.push(`${want.list} é da versão ${list.version}, e não da ${version}`);
for (const f of want.files.slice(0, want.updates)) if (!list.files.some((x) => x.url === f)) problems.push(`${want.list} não cita ${f}`);
await Promise.all(list.files.map(async (f) => {
  const path = join(DIR, f.url), hash = createHash('sha512');
  if (!existsSync(path)) { problems.push(`${want.list} cita ${f.url}, que não existe`); return; }
  await pipeline(createReadStream(path), hash);
  if (hash.digest('base64') !== f.sha512) problems.push(`${f.url}: a soma não bate`);
  // O GitHub não aceita arquivos de 2 GB ou mais.
  if (statSync(path).size >= 2 ** 31) problems.push(`${f.url} passa de 2 GB`);
}));
// O pacote é público: só entra o que está nesta lista, para nada da pasta do projeto (como as configurações da pessoa) ir junto.
const inside = join(DIR, `${process.argv[2] === 'linux' ? 'linux' : 'win'}-unpacked`, 'resources');
for (const f of readdirSync(join(inside, 'app'))) if (!['assets', 'dist', 'node_modules', 'package.json'].includes(f)) problems.push(`Não deveria estar no pacote: ${f}`);
if (existsSync(join(inside, 'settings.json')) || !readFileSync(join(inside, 'config.yaml')).equals(readFileSync('defaults/config.yaml'))) problems.push('As configurações do pacote não são as de defaults/');
if (!existsSync(join(inside, 'LICENSE.txt'))) problems.push('Falta a licença no pacote');
if (!readdirSync(join(inside, 'app', 'node_modules', '@serialport', 'bindings-cpp', 'prebuilds')).includes(process.argv[2] === 'linux' ? 'linux-x64' : 'win32-x64')) problems.push('Falta o módulo da porta serial');
if (problems.length) { console.error(problems.join('\n')); process.exit(1); }
console.log(`Pacotes de ${process.argv[2]} ${version} conferidos: ${want.files.join(', ')}`);
