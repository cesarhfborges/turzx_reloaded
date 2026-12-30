import { EventEmitter } from 'node:events';
import { copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { app, BrowserWindow, ipcMain, Menu, nativeImage, nativeTheme, net, protocol, screen, Tray } from 'electron';
import type { AppContext } from './core/context.ts';
import { CloseGuard } from './core/close-guard.ts';
import { book, fromWindow, log, partOf } from './core/log.ts';
import { portableData } from './core/install-kind.ts';
import { hotReload } from './core/hot-reload.ts';
import { isInstalling } from './modules/hwlibs.ts';
import { firstRun } from './core/first-run.ts';
import { ConfigStore, SettingsStore } from './core/stores.ts';
import { MODULES } from './modules/index.ts';
import { mediaDir } from './modules/media.ts';
import { coverFile } from './modules/music.ts';
import { HIDDEN } from './modules/startup.ts';
import { inside } from './modules/themes.ts';

const arg = (name: string): string | undefined => {
  const i = process.argv.findIndex((a) => a === `--${name}` || a.startsWith(`--${name}=`));
  if (i < 0) return undefined;
  const a = process.argv[i];
  return a.includes('=') ? a.slice(a.indexOf('=') + 1) : process.argv[i + 1];
};
const shot = arg('screenshot');
const page = arg('page') ?? '';
/** Aberto junto com o computador: fica na bandeja até a pessoa chamar. */
let quiet = !shot && process.argv.includes(HIDDEN);
const root = app.getAppPath();
const ui = join(root, 'dist', 'ui', 'browser');

const beside = portableData();
if (beside) app.setPath('userData', beside);
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);
if (shot) {
  // A foto não divide perfil nem trava com a janela que a pessoa já tem aberta.
  app.setPath('userData', join(app.getPath('temp'), `turzx-studio-shot-${process.pid}`));
} else if (!app.requestSingleInstanceLock()) {
  app.quit();
  process.exit(0);
}

let win: BrowserWindow | null = null;
let settingsWin: BrowserWindow | null = null;
let tray: Tray | null = null;
let quitting = false;
const guard = new CloseGuard();
const icon = join(root, 'assets', 'icon.png');
/** A bandeja do Linux estica a imagem até a borda: esta já traz a margem que os ícones vizinhos têm. */
const trayIcon = () => (process.platform === 'linux' ? nativeImage.createFromPath(join(root, 'assets', 'tray.png')) : nativeImage.createFromPath(icon).resize({ width: 22, height: 22 }));

/** Tamanho pedido, centralizado no monitor principal do sistema e sem passar da área livre dele. */
function onMainScreen(width: number, height: number): Electron.Rectangle {
  const a = screen.getPrimaryDisplay().workArea, w = Math.min(width, a.width), h = Math.min(height, a.height);
  return { x: Math.round(a.x + (a.width - w) / 2), y: Math.round(a.y + (a.height - h) / 2), width: w, height: h };
}
/** Alguns gerenciadores de janelas escolhem outro monitor na hora de mostrar: confere por um instante e traz de volta. */
function keepOnMainScreen(w: BrowserWindow, want: Electron.Rectangle): void {
  for (const ms of [0, 80, 250, 600]) setTimeout(() => {
    if (w.isDestroyed() || screen.getDisplayMatching(w.getBounds()).id === screen.getPrimaryDisplay().id) return;
    w.setBounds({ x: want.x, y: want.y, width: want.width, height: want.height });
  }, ms);
}
function openWindow(route: string, o: Electron.BrowserWindowConstructorOptions): BrowserWindow {
  const w = new BrowserWindow({
    show: false, icon, title: 'TURZX Studio', autoHideMenuBar: true, backgroundColor: nativeTheme.shouldUseDarkColors ? '#1c1c1c' : '#fafafa',
    webPreferences: { preload: join(root, 'dist', 'main', 'preload.js'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false },
    ...o,
  });
  w.removeMenu();
  w.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  w.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('app://ui/')) e.preventDefault(); });
  w.webContents.on('console-message', (e) => {
    fromWindow(e.level, e.message, e.sourceId ? `${e.sourceId}:${e.lineNumber}` : '');
    if (e.level === 'error' || shot) console.log(`[janela] ${e.message}`);
  });
  w.webContents.on('render-process-gone', (_e, d) => { if (d.reason !== 'clean-exit') log.error('Janela', `A janela parou de funcionar (${d.reason}, código ${d.exitCode}).`); });
  w.on('unresponsive', () => log.warn('Janela', 'A janela não está respondendo.'));
  w.on('responsive', () => log.info('Janela', 'A janela voltou a responder.'));
  // A janela da foto nunca aparece na tela da pessoa.
  if (!shot && !quiet) w.once('ready-to-show', () => { w.show(); keepOnMainScreen(w, o as Electron.Rectangle); });
  void w.loadURL(`app://ui/index.html#/${route}`);
  return w;
}

async function takeShot(w: BrowserWindow, file: string): Promise<void> {
  const frames = 'new Promise(r=>{let n=0;const f=()=>++n<120?requestAnimationFrame(f):r(n);f();setTimeout(()=>r(n),9000)}).then(()=>new Promise(r=>setTimeout(r,2500)))';
  await new Promise<void>((ok) => w.webContents.once('did-finish-load', () => ok()));
  // Em janela oculta as transições quase não andam e a foto sairia no meio delas.
  await w.webContents.insertCSS('*, *::before, *::after { transition: none !important }');
  await w.webContents.executeJavaScript(frames);
  const extra = arg('run');
  if (extra) { console.log('[run]', JSON.stringify(await w.webContents.executeJavaScript(extra))); await w.webContents.executeJavaScript('new Promise(r=>setTimeout(r,700))'); }
  const out = resolve(file);
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, (await w.webContents.capturePage()).toPNG());
}

/** Fecha e abre de novo na mesma página, para trocar o processo principal. */
function reopen(): void {
  const route = win?.webContents.getURL().split('#/')[1] ?? '';
  // O Chromium muda a ordem dos argumentos: a página vai grudada no nome.
  app.relaunch({ args: [...(quiet ? [HIDDEN] : []), ...process.argv.slice(1).filter((a) => a !== route && !a.startsWith('--page') && a !== HIDDEN), `--page=${route}`] });
  quitting = true;
  app.quit();
}

async function start(): Promise<void> {
  const data = app.isPackaged ? app.getPath('userData') : root;
  // Sem pacote, só o config.yaml de fábrica: uma cópia nova do código já abre.
  await firstRun(app.isPackaged ? process.resourcesPath : join(root, 'defaults'), data);
  // A foto trabalha em cópias, para os testes nunca mexerem nas configurações da pessoa.
  const prefs = shot ? app.getPath('userData') : data;
  if (shot) {
    mkdirSync(prefs, { recursive: true });
    for (const f of ['settings.json', 'config.yaml']) if (existsSync(join(data, f))) copyFileSync(join(data, f), join(prefs, f));
  }
  const config = new ConfigStore(join(prefs, 'config.yaml'));
  const settings = new SettingsStore(join(prefs, 'settings.json'), config.get().config.THEME);
  const ctx: AppContext = {
    paths: { root, data }, settings, config, bus: new EventEmitter(),
    resDir: () => (settings.get().resDir && existsSync(join(settings.get().resDir, 'themes')) ? settings.get().resDir : join(data, 'res_ap')),
    release: async () => { await shutdown(); app.releaseSingleInstanceLock(); },
    handle: (channel, fn) => ipcMain.handle(channel, async (_e, ...args) => {
      try { return await (fn as (...a: unknown[]) => unknown)(...args); }
      catch (e) { log.error(partOf(channel), (e as Error)?.message || String(e), `Pedido: ${channel}\n${(e as Error)?.stack ?? ''}`); throw e; }
    }),
    emit: (channel, payload) => BrowserWindow.getAllWindows().forEach((w) => { if (!w.webContents.isDestroyed()) w.webContents.send(channel, payload); }),
  };
  protocol.handle('app', async (req) => {
    // Depois de navegar, o endereço vira app://ui/#/rota: recarregar pede a raiz, que é a página inicial.
    const u = new URL(req.url), path = decodeURIComponent(u.pathname).slice(1) || 'index.html';
    if (path.startsWith('capa/')) return coverFile(path.slice(5));
    try {
      // Durante uma montagem a página some por um instante: espera ela voltar em vez de mostrar uma janela vazia.
      if (path === 'index.html') for (let i = 0; i < 100 && !existsSync(join(ui, path)); i++) await new Promise((r) => setTimeout(r, 100));
      const f = path.startsWith('res/') ? inside(ctx.resDir(), path.slice(4)) : path.startsWith('midia/') ? inside(mediaDir(ctx), path.slice(6)) : inside(ui, path);
      return net.fetch(pathToFileURL(f).toString(), { headers: req.headers }).catch(() => new Response('', { status: 404 }));
    } catch { return new Response('', { status: 404 }); }
  });

  log.info('App', `TURZX Studio ${app.getVersion()} iniciado`, `Sistema: ${process.platform} ${process.arch}\nElectron ${process.versions.electron}, Node ${process.versions.node}\nDados: ${data}\nTemas: ${ctx.resDir()}`);
  for (const m of MODULES) await m.setup(ctx);
  ctx.handle('window:settings', () => {
    if (settingsWin && !settingsWin.isDestroyed()) { settingsWin.focus(); return; }
    quiet = false;
    settingsWin = openWindow('configuracoes', { ...onMainScreen(980, 760), title: 'Configurações' });
    guard.watch(settingsWin);
  });

  win = openWindow(page, { ...(shot ? { width: Number(arg('width') ?? 1240), height: Number(arg('height') ?? 860) } : onMainScreen(1240, 860)), minWidth: 900, minHeight: 640 });
  if (shot) {
    let code = 0;
    try { await takeShot(win, shot); } catch (e) { console.error(e); code = 1; }
    app.exit(code);
    return;
  }
  const hides = () => !quitting && settings.get().closeToTray && !!tray;
  win.on('close', (e) => { if (hides()) { e.preventDefault(); win?.hide(); } });
  guard.watch(win, hides);
  win.on('closed', () => { win = null; settingsWin?.close(); });
  const show = () => {
    if (quiet && win) keepOnMainScreen(win, onMainScreen(1240, 860));
    quiet = false;
    win?.show();
    win?.focus();
  };
  app.on('second-instance', (_e, argv) => { if (!argv.includes(HIDDEN)) show(); });
  try {
    tray = new Tray(trayIcon());
    tray.setToolTip('TURZX Studio');
    tray.setContextMenu(Menu.buildFromTemplate([
      { label: 'Abrir', click: show },
      { label: 'Configurações', click: () => { show(); ctx.emit('menu:command', 'settings'); } },
      { type: 'separator' },
      { label: 'Sair', click: () => { quitting = true; app.quit(); } },
    ]));
    tray.on('click', show);
  } catch { tray = null; }
  // Sem bandeja não haveria como chamar a janela de volta.
  if (quiet && !tray) show();
  if (!app.isPackaged) hotReload(root, reopen, (part) => isInstalling() || (part === 'main' && guard.pending));
}

// Só observa: o que o Electron faz com cada erro continua igual.
process.on('uncaughtExceptionMonitor', (e) => book.add('error', 'App', e?.message || String(e), e?.stack));
process.on('unhandledRejection', (e) => log.error('App', (e as Error)?.message || String(e), (e as Error)?.stack));
process.on('warning', (w) => book.add('warn', 'App', w.message, w.stack));
app.on('window-all-closed', () => app.quit());
let disposed = false;
/** Apaga o display e encerra os módulos, uma vez só. */
const shutdown = async (): Promise<void> => { if (!disposed) await Promise.allSettled(MODULES.map(async (m) => m.dispose?.())); disposed = true; };
app.on('before-quit', (e) => {
  if (!shot && !disposed && guard.holdQuit()) { quitting = false; e.preventDefault(); return; }
  quitting = true;
  if (disposed || shot) return;
  // Apaga o display antes de sair, como o original.
  e.preventDefault();
  void shutdown().then(() => app.quit());
});
for (const s of ['SIGINT', 'SIGTERM'] as const) process.on(s, () => { guard.off = true; app.quit(); });
app.whenReady().then(start).catch((e) => { console.error(e); app.exit(1); });
