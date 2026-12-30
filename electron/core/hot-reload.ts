import { spawn, type ChildProcess } from 'node:child_process';
import { existsSync, watch } from 'node:fs';
import { join } from 'node:path';
import { app, BrowserWindow } from 'electron';
import { log } from './log.ts';

type Part = 'ui' | 'main';
const SCRIPT: Record<Part, string> = { ui: 'scripts/build-ui.mjs', main: 'scripts/build-main.mjs' };

/**
 * Modo de desenvolvimento: vigia o código, monta só a parte que mudou e atualiza a janela no mesmo lugar.
 * Mudança na interface recarrega a página; mudança no processo principal reabre o app na mesma tela.
 */
export function hotReload(root: string, reopen: () => void, busy: (part: Part) => boolean): void {
  const local = join(root, 'node_modules', 'node', 'bin', process.platform === 'win32' ? 'node.exe' : 'node');
  const node = existsSync(local) ? local : 'node';
  const waiting = new Set<Part>(), fresh = new Set<Part>();
  let running: ChildProcess | null = null;
  let buildTimer: NodeJS.Timeout | undefined, showTimer: NodeJS.Timeout | undefined;

  const note = (text: string) => {
    const js = `(() => { let n = document.getElementById('dev-note'); if (!${JSON.stringify(text)}) { n?.remove(); return; }
      if (!n) { n = document.createElement('div'); n.id = 'dev-note'; n.setAttribute('role', 'status'); document.body.append(n);
        Object.assign(n.style, { position: 'fixed', left: '14px', bottom: '14px', zIndex: 99999, padding: '6px 14px', borderRadius: '20px', background: '#111d', color: '#fff', font: '12px system-ui', pointerEvents: 'none' }); }
      n.textContent = ${JSON.stringify(text)}; })()`;
    for (const w of BrowserWindow.getAllWindows()) void w.webContents.executeJavaScript(js).catch(() => undefined);
  };
  const next = () => {
    if (running) return;
    const part = waiting.has('main') ? 'main' : waiting.has('ui') ? 'ui' : null;
    if (!part) { show(); return; }
    waiting.delete(part);
    note('Atualizando…');
    let out = '';
    const child = spawn(node, [SCRIPT[part]], { cwd: root, stdio: ['ignore', 'pipe', 'pipe'], env: { ...process.env, FORCE_COLOR: '0' } });
    running = child;
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { out += d; });
    const end = (code: number | null) => {
      if (running !== child) return;
      running = null;
      if (code) { log.error('Desenvolvimento', `${part}: ainda não monta`, out.slice(-3000)); console.error(out.slice(-3000)); note('Mudança em andamento: continuo mostrando a última versão que funciona'); }
      else if (!waiting.size) note('');
      next();
    };
    child.on('error', () => end(1));
    child.on('exit', end);
  };
  // As marcas em dist/ só mudam quando uma montagem terminou bem, feita por aqui ou por fora.
  const show = () => {
    clearTimeout(showTimer);
    showTimer = setTimeout(() => {
      if (running || waiting.size || !fresh.size) return;
      const main = fresh.has('main');
      if (busy(main ? 'main' : 'ui')) { show(); return; }
      fresh.clear();
      if (main) reopen(); else BrowserWindow.getAllWindows().forEach((w) => w.webContents.reloadIgnoringCache());
    }, 250);
  };
  const changed = (...parts: Part[]) => {
    parts.forEach((p) => waiting.add(p));
    clearTimeout(buildTimer);
    buildTimer = setTimeout(next, 500);
  };
  try {
    const watchers = [
      watch(join(root, 'src'), { recursive: true }, () => changed('ui')),
      watch(join(root, 'electron'), { recursive: true }, () => changed('main')),
      watch(join(root, 'shared'), { recursive: true }, () => changed('main', 'ui')),
      watch(join(root, 'dist'), (_e, f) => { if (f === 'ui.stamp') fresh.add('ui'); else if (f === 'main.stamp') fresh.add('main'); else return; show(); }),
    ];
    watchers.forEach((w) => w.on('error', () => undefined));
    app.on('before-quit', () => { watchers.forEach((w) => w.close()); clearTimeout(buildTimer); running?.kill(); });
  } catch (e) { log.warn('Desenvolvimento', `Sem vigilância de arquivos: ${(e as Error).message}`); }
}
