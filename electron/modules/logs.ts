import { basename, join } from 'node:path';
import { app, dialog } from 'electron';
import { logDay, type LogEntry, logText } from '../../shared/logs.ts';
import type { AppModule } from '../core/context.ts';
import { book } from '../core/log.ts';
import { writeAtomic } from '../core/stores.ts';

let timer: NodeJS.Timeout | undefined;
/** Leva os registros até o painel Logs, em lotes, para uma enxurrada de mensagens não travar a janela. */
export const logsModule: AppModule = {
  id: 'logs',
  setup(ctx) {
    const waiting = new Map<number, LogEntry>();
    book.onAdd = (e) => {
      waiting.set(e.id, e);
      timer ??= setTimeout(() => { timer = undefined; const list = [...waiting.values()]; waiting.clear(); ctx.emit('logs:added', list); }, 100);
    };
    ctx.handle('logs:list', () => book.all());
    ctx.handle('logs:clear', () => { book.clear(); waiting.clear(); ctx.emit('logs:cleared', null); });
    ctx.handle('logs:save', async () => {
      // O texto é o do momento do clique, não o de quando a janela de salvar fechar.
      const text = logText(book.all());
      const r = await dialog.showSaveDialog({ title: 'Salvar logs', defaultPath: join(app.getPath('downloads'), `turzx-logs-${logDay(Date.now())}.txt`), filters: [{ name: 'Texto', extensions: ['txt'] }] });
      if (r.canceled || !r.filePath) return null;
      writeAtomic(r.filePath, text);
      return basename(r.filePath);
    });
  },
  dispose() { clearTimeout(timer); book.onAdd = () => undefined; },
};
