import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { dialog } from 'electron';
import { MEDIA_EXTENSIONS } from '../../shared/groups.ts';
import type { AppContext, AppModule } from '../core/context.ts';
import { log } from '../core/log.ts';
import { removeInside } from '../core/remove.ts';
import { inside } from './themes.ts';

export const mediaDir = (ctx: AppContext) => join(ctx.paths.data, 'media');

/** Fotos, GIFs e vídeos dos grupos de mídia. O app guarda uma cópia: o arquivo original da pessoa nunca é mexido. */
export const mediaModule: AppModule = {
  id: 'media',
  setup(ctx) {
    const dir = mediaDir(ctx);
    ctx.handle('media:import', async () => {
      const r = await dialog.showOpenDialog({ title: 'Escolher fotos, GIFs e vídeos', properties: ['openFile', 'multiSelections'], filters: [{ name: 'Fotos, GIFs e vídeos', extensions: MEDIA_EXTENSIONS }] });
      mkdirSync(dir, { recursive: true });
      return r.filePaths.map((src) => {
        const ext = extname(src).toLowerCase(), base = basename(src, extname(src)).replace(/[^\p{L}\p{N} _-]+/gu, '_') || 'arquivo';
        let name = `${base}${ext}`;
        for (let i = 2; existsSync(join(dir, name)); i++) name = `${base} ${i}${ext}`;
        copyFileSync(src, join(dir, name));
        return name;
      });
    });
    // A cópia é apagada quando nenhum grupo a usa mais.
    ctx.handle('media:release', async (files) => {
      const used = new Set(ctx.settings.get().groups.flatMap((g) => g.items.map((i) => i.file)));
      for (const f of files) if (!used.has(f) && existsSync(inside(dir, f))) await removeInside(dir, f).catch((e) => log.warn('Mídia', `Não consegui apagar a cópia de "${f}"`, String(e)));
    });
  },
};
