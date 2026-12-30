/**
 * Versão automática pelas mensagens de commit (Conventional Commits), desde a última tag vX.Y.Z.
 *   node scripts/next-version.mjs              mostra a próxima versão; no GitHub, também a entrega às outras etapas
 *   node scripts/next-version.mjs --write F    grava package.json, package-lock.json e CHANGELOG.md, e as notas em F
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

/** Tipos que geram versão. Os demais (docs, chore, test, ci, style, refactor, build) não mudam o app para quem usa. */
const TYPES = {
  feat: { bump: 'minor', title: 'Novidades' }, feature: { bump: 'minor', title: 'Novidades' },
  fix: { bump: 'patch', title: 'Correções' }, bugfix: { bump: 'patch', title: 'Correções' }, hotfix: { bump: 'patch', title: 'Correções' },
  perf: { bump: 'patch', title: 'Desempenho' }, revert: { bump: 'patch', title: 'Desfeito' },
};
const ORDER = ['Mudanças que quebram o uso anterior', 'Novidades', 'Correções', 'Desempenho', 'Desfeito'];
const RANK = { '': 0, patch: 1, minor: 2, major: 3 };

export function readCommit({ hash, subject, body = '' }) {
  const m = /^([a-z]+)(?:\(([^)]*)\))?(!)?:\s*(.+)$/i.exec(subject.trim()), type = TYPES[m?.[1].toLowerCase()];
  const breaking = !!m && (!!m[3] || /^BREAKING[ -]CHANGE:/m.test(body));
  return { hash, subject, scope: m?.[2] ?? '', text: m?.[4] ?? subject, bump: breaking ? 'major' : (type?.bump ?? ''), title: breaking ? ORDER[0] : (type?.title ?? '') };
}
export const bumpOf = (list) => list.reduce((a, c) => (RANK[c.bump] > RANK[a] ? c.bump : a), '');
export function raise(version, bump) {
  const [a, b, c] = version.split('.').map(Number);
  return bump === 'major' ? `${a + 1}.0.0` : bump === 'minor' ? `${a}.${b + 1}.0` : bump === 'patch' ? `${a}.${b}.${c + 1}` : version;
}
/** Sem nenhuma tag, a primeira versão publicada é a que já está no package.json. */
export function decide(tag, current, commits) {
  if (!tag) return { release: true, version: current };
  const bump = bumpOf(commits), last = tag.replace(/^v/, '');
  return { release: !!bump, version: raise(last, bump) };
}
export function notesOf(commits, first) {
  const parts = ORDER.flatMap((title) => {
    const l = commits.filter((c) => c.title === title);
    return l.length ? [`### ${title}\n\n${l.map((c) => `- ${c.scope ? `**${c.scope}:** ` : ''}${c.text} (${c.hash.slice(0, 7)})`).join('\n')}`] : [];
  });
  return [...(first ? ['Primeira versão publicada.'] : []), ...parts].join('\n\n');
}

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'pipe'] }).trim();
function lastTag() { try { return git('describe', '--tags', '--abbrev=0', '--match', 'v[0-9]*.[0-9]*.[0-9]*'); } catch { return ''; } }

/** O que há desde a última versão, e a decisão que sai disso. */
export function pending() {
  const tag = lastTag(), pkg = JSON.parse(readFileSync('package.json', 'utf8'));
  const commits = git('log', '--no-merges', '--format=%H%x1f%s%x1f%b%x1e', ...(tag ? [`${tag}..HEAD`] : [])).split('\x1e').map((t) => t.trim()).filter(Boolean)
    .map((t) => { const [hash, subject, body] = t.split('\x1f'); return readCommit({ hash, subject, body }); });
  const [hash, subject, date] = git('log', '-1', '--date=format:%d/%m/%Y %H:%M', '--format=%H%x1f%s%x1f%ad').split('\x1f');
  return { tag, commits, bump: bumpOf(commits), head: { hash, subject, date }, ...decide(tag, pkg.version, commits) };
}
function main() {
  const { tag, commits, release, version } = pending();
  const i = process.argv.indexOf('--write');
  if (i < 0) {
    console.log(release ? `Próxima versão: ${version} (última: ${tag || 'nenhuma'})` : `Sem versão nova: nenhum feat, fix ou perf desde ${tag}`);
    if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `lancar=${release}\nversao=${version}\n`);
    return;
  }
  const save = (f, change) => { const j = JSON.parse(readFileSync(f, 'utf8')); change(j); writeFileSync(f, `${JSON.stringify(j, null, 2)}\n`); };
  save('package.json', (j) => { j.version = version; });
  save('package-lock.json', (j) => { j.version = version; j.packages[''].version = version; });
  const notes = notesOf(commits, !tag), head = '# Versões\n', old = existsSync('CHANGELOG.md') ? readFileSync('CHANGELOG.md', 'utf8').replace(head, '').trim() : '';
  writeFileSync('CHANGELOG.md', `${head}\n## ${version} (${new Date().toISOString().slice(0, 10)})\n\n${notes}\n${old ? `\n${old}\n` : ''}`);
  writeFileSync(process.argv[i + 1], `${notes}\n`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
