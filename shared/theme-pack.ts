/**
 * Pacotes de temas no formato que a comunidade do turing-smart-screen-python compartilha.
 * Não há um jeito só: o tema vem numa pasta, solto na raiz, vários juntos, dentro de res/themes, ou com um .yaml de nome livre.
 * As fontes vêm em res/fonts, ao lado do tema ou soltas; quem diz onde cada uma deve ficar é o próprio tema.
 */
import { hasEffects } from './effects.ts';
import { readTheme } from './theme.ts';

export interface PackFile { path: string; data(): Uint8Array }
export interface PackTheme { name: string; text: string; files: { path: string; from: PackFile }[]; error?: string; extras: boolean }
export interface Pack { themes: PackTheme[]; fonts: { path: string; from: PackFile }[]; missing: string[]; vendor: boolean }

export const PICTURE = /\.(png|jpe?g|webp|bmp|gif|apng|mp4|webm|mkv|mov)$/i;
const FONT = /\.(ttf|otf)$/i, NOTE = /\.(md|txt)$/i, YAML = /\.ya?ml$/i;
/** Formatos do programa do fabricante (Windows): dados binários de outro programa, sem relação com o theme.yaml. */
const VENDOR = /\.(turtheme|data|dat)$/i;
/** O que vale a pena tirar de um pacote. Programas e projetos de edição de imagem ficam de fora. */
export const wanted = (path: string): boolean => !/(^|\/)(__MACOSX|\.)/.test(path) && [PICTURE, FONT, NOTE, YAML, VENDOR].some((r) => r.test(path));
/** Pastas de fontes que já vêm com o programa original: não precisam ir junto ao exportar. */
export const STOCK_FONTS = ['BoutiqueBitmap9x9', 'Cubic_11', 'digital', 'fusion-pixel', 'geforce', 'generale-mono', 'GlowSansSC-Compressed', 'jetbrains-mono', 'misaki', 'NotoColorEmoji', 'racespace', 'roboto', 'roboto-mono', 'SourceHanSansCN'];

const dirOf = (p: string) => (p.includes('/') ? p.slice(0, p.lastIndexOf('/')) : '');
const baseOf = (p: string) => p.slice(p.lastIndexOf('/') + 1);
const isSafe = (p: string) => !!p && !p.startsWith('/') && !/^[a-z]:/i.test(p) && !p.split('/').includes('..');
/** Um nome de pasta que vale em qualquer sistema. */
export function safeName(raw: string): string {
  return raw.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[.\-\s]+|[.\s]+$/g, '').slice(0, 70).trim() || 'Tema importado';
}
/** Arquivos que o tema cita: imagens e fontes. */
export function references(data: unknown): { pictures: string[]; fonts: string[] } {
  const pictures = new Set<string>(), fonts = new Set<string>();
  const walk = (v: unknown) => {
    if (!v || typeof v !== 'object') return;
    for (const [k, x] of Object.entries(v)) {
      if (typeof x !== 'string') walk(x);
      else if (k === 'PATH' || k === 'BACKGROUND_IMAGE') pictures.add(x.replaceAll('\\', '/'));
      else if (k === 'FONT' || k === 'AXIS_FONT') fonts.add(x.replaceAll('\\', '/'));
    }
  };
  walk(data);
  return { pictures: [...pictures], fonts: [...fonts] };
}

/** Acha os temas de um pacote. `hasFont` diz se a fonte já existe no app. */
export function openPack(list: PackFile[], packName: string, hasFont: (path: string) => boolean): Pack {
  const files = list.map((f) => ({ ...f, data: f.data, path: f.path.replaceAll('\\', '/').replace(/^\.\//, '') })).filter((f) => isSafe(f.path) && wanted(f.path));
  const read = (f: PackFile) => new TextDecoder().decode(f.data()).replace(/^\ufeff/, '');
  const main = files.filter((f) => /^theme\.ya?ml$/i.test(baseOf(f.path)));
  const homes = new Set(main.map((f) => dirOf(f.path)));
  const out: Pack = { themes: [], fonts: [], missing: [], vendor: files.some((f) => VENDOR.test(f.path)) };
  const fonts = new Map<string, PackFile>(), missing = new Set<string>();

  const add = (f: PackFile, loose: boolean): void => {
    const text = read(f), m = readTheme(text), home = dirOf(f.path);
    // Um .yaml qualquer só é tema se desenhar alguma coisa: o config.yaml do programa também tem "display".
    if (loose && !(m.ok && (m.data['STATS'] || m.data['static_images'] || m.data['static_text']))) return;
    const near = files.filter((x) => x !== f && (home ? x.path.startsWith(`${home}/`) : true) && ![...homes].some((h) => h !== home && h.length > home.length && x.path.startsWith(`${h}/`)));
    const rel = (x: PackFile) => (home ? x.path.slice(home.length + 1) : x.path);
    const refs = references(m.data);
    const mine = new Map<string, PackFile>();
    if (!loose) for (const x of near) if (PICTURE.test(x.path) || NOTE.test(x.path)) mine.set(rel(x), x);
    for (const p of refs.pictures) {
      if (mine.has(p) || !isSafe(p)) continue;
      // Quem monta no Windows nem sempre acerta maiúsculas e minúsculas.
      const x = near.find((n) => PICTURE.test(n.path) && rel(n) === p) ?? near.find((n) => PICTURE.test(n.path) && rel(n).toLowerCase() === p.toLowerCase());
      if (x) mine.set(p, x); else missing.add(p);
    }
    for (const p of refs.fonts) {
      if (!isSafe(p)) {
        // "../themes/Tema/fonte.ttf": a fonte mora na pasta do próprio tema.
        const x = near.find((n) => FONT.test(n.path) && p.toLowerCase().endsWith(`/${rel(n).toLowerCase()}`));
        if (x) mine.set(rel(x), x); else missing.add(p);
        continue;
      }
      if (hasFont(p) || fonts.has(p)) continue;
      const low = p.toLowerCase(), all = files.filter((x) => FONT.test(x.path));
      const x = all.find((n) => `/${n.path.toLowerCase()}`.endsWith(`/${low}`)) ?? all.find((n) => baseOf(n.path).toLowerCase() === baseOf(low));
      if (x) fonts.set(p, x); else missing.add(p);
    }
    const name = safeName(loose ? baseOf(f.path).replace(YAML, '') : baseOf(home) || packName);
    out.themes.push({ name, text, files: [...mine].map(([path, from]) => ({ path, from })), extras: usesExtras(m.data), ...(m.error ? { error: `linha ${m.line}: ${m.error}` } : {}) });
  };
  for (const f of main) add(f, false);
  for (const f of files) if (YAML.test(f.path) && !main.includes(f) && ![...homes].some((h) => !h || f.path.startsWith(`${h}/`))) add(f, true);
  out.fonts = [...fonts].map(([path, from]) => ({ path, from }));
  out.missing = [...missing];
  return out;
}
/** Usa algo que só este app desenha? O programa original abre o tema do mesmo jeito, sem essas partes. */
export function usesExtras(data: any): boolean {
  if (data?.order || (data?.items && Object.keys(data.items).length)) return true;
  const walk = (v: any): boolean => !!v && typeof v === 'object' && ('UNIT' in v || 'DECIMALS' in v || 'COLOR_STEPS' in v || hasEffects(v) || Object.values(v).some(walk));
  return walk(data?.STATS) || walk(data?.static_text);
}
/** Onde cada arquivo vai no pacote exportado: só a pasta do tema ou, com fontes próprias, a árvore res/ do programa original. */
export function packLayout(name: string, files: string[], fonts: string[]): { theme: (p: string) => string; own: string[]; font: (p: string) => string } {
  const own = fonts.filter((f) => isSafe(f) && !STOCK_FONTS.includes(f.split('/')[0]));
  return { own, theme: (p) => `${own.length ? 'res/themes/' : ''}${name}/${p}`, font: (p) => `res/fonts/${p}` };
}
