import { copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, watch, type FSWatcher } from 'node:fs';
import { basename, extname, join, resolve, sep } from 'node:path';
import { dialog, shell } from 'electron';
import { colorText, readTheme } from '../../shared/theme.ts';
import type { ThemeInfo } from '../../shared/types.ts';
import type { AppModule } from '../core/context.ts';
import { log } from '../core/log.ts';
import { removeInside } from '../core/remove.ts';
import { writeAtomic } from '../core/stores.ts';

/** Garante que o caminho pedido fica dentro da pasta: nomes com ".." são recusados. */
export function inside(root: string, ...parts: string[]): string {
  const full = resolve(root, ...parts);
  if (full !== resolve(root) && !full.startsWith(resolve(root) + sep)) throw new Error('Nome inválido.');
  return full;
}
const cleanName = (n: string) => {
  const name = n.trim();
  if (!name || name.length > 80 || /[\\/:*?"<>|]/.test(name) || name.startsWith('.') || name.startsWith('--')) throw new Error('Use um nome sem os símbolos \\ / : * ? " < > |');
  return name;
};
const themesDir = (res: string) => join(res, 'themes');
export const readThemeText = (res: string, name: string) => readFileSync(inside(themesDir(res), name, 'theme.yaml'), 'utf8');

const FILTERS = {
  image: { name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] },
  gif: { name: 'Imagens animadas', extensions: ['gif', 'webp', 'png', 'apng'] },
  video: { name: 'Vídeos', extensions: ['mp4', 'webm', 'mkv', 'mov'] },
};
let watcher: FSWatcher | undefined;

export const themesModule: AppModule = {
  id: 'themes',
  setup(ctx) {
    const dir = () => themesDir(ctx.resDir());
    const own = new Map<string, number>();
    const cache = new Map<string, ThemeInfo>();
    const file = (name: string) => inside(dir(), name, 'theme.yaml');

    const info = (name: string): ThemeInfo | null => {
      const f = join(dir(), name, 'theme.yaml');
      if (!existsSync(f)) return null;
      const mtime = statSync(f).mtimeMs, preview = join(dir(), name, 'preview.png');
      const stamp = Math.max(mtime, existsSync(preview) ? statSync(preview).mtimeMs : 0);
      const old = cache.get(f);
      if (old?.mtime === stamp) return old;
      const m = readTheme(readFileSync(f, 'utf8'));
      const out: ThemeInfo = {
        name, author: m.author, size: m.size, orientation: m.orientation, led: colorText(m.led), hasPreview: existsSync(preview), mtime: stamp,
        ...(m.error ? { error: m.error } : {}),
      };
      cache.set(f, out);
      return out;
    };
    const freeName = (name: string) => { if (existsSync(inside(dir(), name))) throw new Error(`Já existe uma tela chamada "${name}".`); return name; };

    ctx.handle('themes:list', () => readdirSync(dir()).map(info).filter((t): t is ThemeInfo => !!t)
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR', { sensitivity: 'base' })));
    ctx.handle('themes:read', (name) => readThemeText(ctx.resDir(), name));
    ctx.handle('themes:save', (name, text, png) => {
      if (!existsSync(file(name))) throw new Error('Esta tela não existe mais.');
      writeAtomic(file(name), text);
      own.set(name, statSync(file(name)).mtimeMs);
      if (png) writeAtomic(inside(dir(), name, 'preview.png'), png);
      log.info('Temas', `Tela "${name}" salva`);
      ctx.emit('themes:changed', name);
    });
    ctx.handle('themes:create', (raw, text, files) => {
      const name = freeName(cleanName(raw));
      mkdirSync(inside(dir(), name));
      for (const f of files) writeAtomic(inside(dir(), name, basename(f.name)), f.data);
      writeAtomic(file(name), text);
      log.info('Temas', `Tela "${name}" criada`);
      ctx.emit('themes:changed', name);
      return name;
    });
    ctx.handle('themes:duplicate', (from, raw) => {
      const name = freeName(cleanName(raw));
      cpSync(inside(dir(), from), inside(dir(), name), { recursive: true });
      log.info('Temas', `Tela "${from}" duplicada como "${name}"`);
      ctx.emit('themes:changed', name);
      return name;
    });
    ctx.handle('themes:rename', (from, raw) => {
      const name = freeName(cleanName(raw));
      renameSync(inside(dir(), from), inside(dir(), name));
      log.info('Temas', `Tela "${from}" renomeada para "${name}"`);
      ctx.emit('themes:changed', name);
      const groups = ctx.settings.get().groups.map((g) => ({ ...g, items: g.items.map((i) => (i.theme === from ? { ...i, theme: name } : i)) }));
      ctx.emit('settings:changed', ctx.settings.save({ groups }));
      if (ctx.config.get().config.THEME === from) { ctx.config.save({ config: { THEME: name } }); ctx.emit('config:changed', ctx.config.get()); }
      return name;
    });
    // Apaga de vez, sem lixeira: a janela pede a confirmação antes.
    ctx.handle('themes:remove', async (name) => {
      if (!existsSync(file(name))) throw new Error('Esta tela não existe mais.');
      await removeInside(dir(), name);
      log.info('Temas', `Tela "${name}" excluída`);
      ctx.emit('settings:changed', ctx.settings.save({ groups: ctx.settings.get().groups.map((g) => ({ ...g, items: g.items.filter((i) => i.theme !== name) })) }));
      ctx.emit('themes:changed', name);
    });
    ctx.handle('themes:assets', (name) => readdirSync(inside(dir(), name)).filter((f) => /\.(png|jpe?g|webp|bmp|gif|apng|mp4|webm|mkv|mov)$/i.test(f) && f !== 'preview.png'));
    ctx.handle('themes:importAsset', async (name, kind) => {
      const r = await dialog.showOpenDialog({ title: 'Escolher arquivo', properties: ['openFile'], filters: [FILTERS[kind]] });
      const src = r.filePaths[0];
      if (r.canceled || !src) return null;
      const ext = extname(src).toLowerCase(), base = basename(src, extname(src)).replace(/[^\p{L}\p{N}_-]+/gu, '_') || 'arquivo';
      let target = `${base}${ext}`;
      for (let i = 2; existsSync(inside(dir(), name, target)); i++) target = `${base}_${i}${ext}`;
      copyFileSync(src, inside(dir(), name, target));
      return target;
    });
    ctx.handle('themes:writeAsset', (name, f, data) => {
      const ext = extname(f), base = basename(f, ext);
      let target = `${base}${ext}`;
      for (let i = 2; existsSync(inside(dir(), name, target)); i++) target = `${base}_${i}${ext}`;
      writeAtomic(inside(dir(), name, target), data);
      return target;
    });
    ctx.handle('themes:openFolder', async (name) => { await shell.openPath(name ? inside(dir(), name) : dir()); });

    const fontsDir = () => join(ctx.resDir(), 'fonts');
    const fonts = () => readdirSync(fontsDir(), { recursive: true, encoding: 'utf8' })
      .filter((f) => /\.(ttf|otf)$/i.test(f)).map((f) => f.split(sep).join('/')).sort((a, b) => a.localeCompare(b));
    ctx.handle('fonts:list', fonts);
    ctx.handle('fonts:import', async () => {
      const r = await dialog.showOpenDialog({ title: 'Anexar fontes', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Fontes', extensions: ['ttf', 'otf'] }] });
      mkdirSync(join(fontsDir(), 'custom'), { recursive: true });
      return r.filePaths.map((p) => { copyFileSync(p, join(fontsDir(), 'custom', basename(p))); return `custom/${basename(p)}`; });
    });

    // Avisa quando um theme.yaml é alterado por fora (VS Code, por exemplo).
    const start = () => {
      watcher?.close();
      const timers = new Map<string, NodeJS.Timeout>();
      try {
        watcher = watch(dir(), { recursive: true }, (_e, f) => {
          const name = f?.split(sep)[0];
          if (!name || !f?.endsWith('theme.yaml')) return;
          clearTimeout(timers.get(name));
          timers.set(name, setTimeout(() => {
            const p = join(dir(), name, 'theme.yaml');
            if (existsSync(p) && own.get(name) !== statSync(p).mtimeMs) { log.info('Temas', `Tela "${name}" mudou por fora do app`); ctx.emit('themes:changed', name); }
          }, 200));
        });
        watcher.on('error', () => undefined);
      } catch { /* sem vigilância neste sistema de arquivos */ }
    };
    start();
    ctx.bus.on('resdir:changed', start);
  },
  dispose() { watcher?.close(); },
};
