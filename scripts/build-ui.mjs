/**
 * Monta a interface uma vez e termina. Dois pedidos ao mesmo tempo esperam um pelo outro,
 * e quem chega com tudo já montado não monta de novo.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, rmdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const LOCK = 'dist/ui-lock', STAMP = 'dist/ui.stamp', OUT = 'dist/ui/browser/index.html';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const newest = (p) => {
  const s = statSync(p);
  return s.isDirectory() ? readdirSync(p).reduce((m, f) => Math.max(m, newest(join(p, f))), s.mtimeMs) : s.mtimeMs;
};

mkdirSync('dist', { recursive: true });
for (;;) {
  try { mkdirSync(LOCK); break; } catch {
    // Uma trava velha é de uma montagem interrompida.
    if (existsSync(LOCK) && Date.now() - statSync(LOCK).mtimeMs > 120_000) { try { rmdirSync(LOCK); } catch { /* outro já tirou */ } }
    await sleep(150);
  }
}
let code = 0;
try {
  const last = existsSync(STAMP) && existsSync(OUT) ? Number(readFileSync(STAMP, 'utf8')) : 0;
  const changed = Math.max(...['src', 'shared', 'angular.json', 'tsconfig.app.json', 'package.json'].map(newest));
  if (changed < last) console.log('A interface já está em dia.');
  else {
    const started = Date.now();
    code = spawnSync(process.execPath, ['node_modules/@angular/cli/bin/ng.js', 'build'], { stdio: 'inherit', env: { ...process.env, NG_CLI_ANALYTICS: 'false' } }).status ?? 1;
    if (!code) writeFileSync(STAMP, String(started));
  }
} finally { rmdirSync(LOCK); }
process.exit(code);
