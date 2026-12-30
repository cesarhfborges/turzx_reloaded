/** Importa temas compartilhados pela comunidade e exporta os da pessoa no mesmo formato. */
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { basename, dirname, extname, join, relative, sep } from 'node:path';
import { app, dialog } from 'electron';
import { unzipSync, zipSync, type Zippable } from 'fflate';
import { openPack, packLayout, PICTURE, references, usesExtras, wanted, type PackFile } from '../../shared/theme-pack.ts';
import { readTheme } from '../../shared/theme.ts';
import type { ThemeImport } from '../../shared/types.ts';
import type { AppContext, AppModule } from '../core/context.ts';
import { log } from '../core/log.ts';
import { writeAtomic } from '../core/stores.ts';
import { inside } from './themes.ts';

const MAX_BYTES = 800_000_000, MAX_FILES = 8000;
class Limit {
  private bytes = 0; private files = 0;
  add(size: number): void { this.bytes += size; if (this.bytes > MAX_BYTES || ++this.files > MAX_FILES) throw new Error('O pacote é grande demais para ser um tema.'); }
}
function fromZip(file: string): PackFile[] {
  const buf = readFileSync(file), head = buf.subarray(0, 4).toString('latin1');
  if (head.startsWith('Rar!') || head.startsWith('7z')) throw new Error('é um arquivo RAR ou 7z. Extraia-o e use "Pasta do tema".');
  if (!head.startsWith('PK')) throw new Error('não é um arquivo ZIP válido.');
  const limit = new Limit();
  const all = unzipSync(buf, { filter: (f) => {
    if (f.name.endsWith('/') || !wanted(f.name.replaceAll('\\', '/'))) return false;
    if (f.compression !== 0 && f.compression !== 8) throw new Error('usa um tipo de compactação raro. Extraia-o e use "Pasta do tema".');
    limit.add(f.originalSize);
    return true;
  } });
  return Object.entries(all).map(([path, data]) => ({ path, data: () => data }));
}
function fromFolder(root: string): PackFile[] {
  const out: PackFile[] = [], limit = new Limit();
  const walk = (d: string, depth: number) => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      const p = join(d, e.name), rel = relative(root, p).split(sep).join('/');
      // Atalhos não são seguidos: poderiam apontar para fora da pasta escolhida.
      if (e.isDirectory() && depth < 8 && !e.name.startsWith('.') && e.name !== 'node_modules') walk(p, depth + 1);
      else if (e.isFile() && wanted(rel)) { limit.add(statSync(p).size); out.push({ path: rel, data: () => readFileSync(p) }); }
    }
  };
  walk(root, 0);
  return out;
}

export function importPacks(ctx: AppContext, paths: string[]): ThemeImport {
  const out: ThemeImport = { added: [], fonts: 0, missing: [], problems: [] };
  const themes = join(ctx.resDir(), 'themes'), fonts = join(ctx.resDir(), 'fonts');
  const free = (name: string) => { let n = name; for (let i = 2; existsSync(inside(themes, n)); i++) n = `${name} (${i})`; return n; };
  const put = (file: string, data: Uint8Array) => { mkdirSync(dirname(file), { recursive: true }); writeAtomic(file, Buffer.from(data)); };
  for (const p of paths) {
    const label = basename(p);
    try {
      const folder = statSync(p).isDirectory();
      const pack = openPack(folder ? fromFolder(p) : fromZip(p), folder ? label : label.replace(/\.zip$/i, ''), (f) => existsSync(join(fonts, f)));
      if (!pack.themes.length) {
        out.problems.push(pack.vendor ? `${label}: é do programa do fabricante (.data ou .turtheme), que usa outro formato e não pode ser convertido.` : `${label}: nenhum theme.yaml encontrado.`);
        continue;
      }
      for (const t of pack.themes) {
        const name = free(t.name), dir = inside(themes, name);
        for (const f of t.files) put(inside(dir, f.path), f.from.data());
        // O theme.yaml vai por último: é ele que faz o tema aparecer na lista.
        put(join(dir, 'theme.yaml'), new TextEncoder().encode(t.text));
        out.added.push(name);
        if (t.error) out.problems.push(`${name}: importado com erro no código, ${t.error}`);
      }
      for (const f of pack.fonts) { const to = inside(fonts, f.path); if (!existsSync(to)) { put(to, f.from.data()); out.fonts++; } }
      const mine = (readdirSync(fonts, { recursive: true, encoding: 'utf8' })).map((f) => f.split(sep).join('/'));
      for (const m of pack.missing) {
        // A fonte já está no app, só que com maiúsculas diferentes: no Linux isso basta para não ser achada.
        const same = mine.find((f) => f.toLowerCase() === m.toLowerCase());
        if (same) put(inside(fonts, m), readFileSync(join(fonts, same)));
        else if (!out.missing.includes(m)) out.missing.push(m);
      }
    } catch (e) { out.problems.push(`${label}: ${(e as Error).message}`); }
  }
  return out;
}
export function exportPack(ctx: AppContext, name: string): { zip: Uint8Array; extras: boolean } {
  const dir = inside(join(ctx.resDir(), 'themes'), name), fonts = join(ctx.resDir(), 'fonts');
  const { data } = readTheme(readFileSync(join(dir, 'theme.yaml'), 'utf8'));
  const files = fromFolder(dir), plan = packLayout(name, files.map((f) => f.path), references(data).fonts), out: Zippable = {};
  // Imagens já são comprimidas: guardar direto é bem mais rápido e quase do mesmo tamanho.
  for (const f of files) out[plan.theme(f.path)] = [f.data(), { level: PICTURE.test(f.path) ? 0 : 6 }];
  for (const f of plan.own) if (existsSync(join(fonts, f))) out[plan.font(f)] = [readFileSync(inside(fonts, f)), { level: 6 }];
  return { zip: zipSync(out), extras: usesExtras(data) };
}

export const themeShareModule: AppModule = {
  id: 'theme-share',
  setup(ctx) {
    ctx.handle('themes:import', async (from) => {
      const r = await dialog.showOpenDialog(from === 'folder'
        ? { title: 'Escolher a pasta do tema', properties: ['openDirectory', 'multiSelections'] }
        : { title: 'Escolher temas compactados', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Temas compactados', extensions: ['zip'] }, { name: 'Todos os arquivos', extensions: ['*'] }] });
      if (r.canceled || !r.filePaths.length) return null;
      const out = importPacks(ctx, r.filePaths);
      log[out.problems.length ? 'warn' : 'info']('Temas', `Importação: ${out.added.length} tela(s) e ${out.fonts} fonte(s)`, [...out.added, ...out.problems, ...out.missing.map((f) => `Fonte não encontrada: ${f}`)].join('\n'));
      if (out.added.length) ctx.emit('themes:changed', out.added[0]);
      return out;
    });
    ctx.handle('themes:export', async (name) => {
      const r = await dialog.showSaveDialog({ title: 'Exportar tema', defaultPath: join(app.getPath('downloads'), `${name}.zip`), filters: [{ name: 'Tema compactado', extensions: ['zip'] }] });
      if (r.canceled || !r.filePath) return null;
      const { zip, extras } = exportPack(ctx, name);
      const to = extname(r.filePath) ? r.filePath : `${r.filePath}.zip`;
      writeAtomic(to, Buffer.from(zip));
      log.info('Temas', `Tela "${name}" exportada`);
      return { file: basename(to), extras };
    });
  },
};
