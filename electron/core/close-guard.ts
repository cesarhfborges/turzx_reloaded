import { app, ipcMain, type BrowserWindow, type WebContents } from 'electron';

/** Nenhuma janela fecha com mudanças não salvas sem a pessoa escolher salvar ou descartar. */
export class CloseGuard {
  /** Ligado quando o sistema manda encerrar: aí não há a quem perguntar. */
  off = false;
  private readonly windows = new Map<WebContents, BrowserWindow>();
  private readonly unsaved = new Set<WebContents>();
  private quitting = false;

  constructor() {
    ipcMain.handle('window:unsaved', (e, on: boolean) => { if (on) this.unsaved.add(e.sender); else this.unsaved.delete(e.sender); });
    ipcMain.handle('window:close', (e, ok: boolean) => {
      const quit = this.quitting;
      this.quitting = false;
      if (!ok) return;
      this.unsaved.delete(e.sender);
      // Fora desta chamada, para a janela receber a resposta antes de sumir.
      setImmediate(() => { if (quit) app.quit(); else this.windows.get(e.sender)?.close(); });
    });
  }
  get pending(): boolean { return !this.off && this.unsaved.size > 0; }

  /** `hides`: fechar esta janela só a esconde, e nada se perde. */
  watch(w: BrowserWindow, hides: () => boolean = () => false): void {
    const c = w.webContents, forget = () => { this.unsaved.delete(c); };
    this.windows.set(c, w);
    w.on('close', (e) => { if (!this.off && !hides() && this.unsaved.has(c)) { e.preventDefault(); this.ask(w); } });
    w.on('closed', () => { forget(); this.windows.delete(c); });
    // Uma página que travou ou recarregou não pode responder: não prende a janela aberta.
    w.on('unresponsive', forget);
    c.on('render-process-gone', forget);
    c.on('did-start-navigation', (e) => { if (e.isMainFrame && !e.isSameDocument) forget(); });
  }
  /** Verdadeiro quando a saída do app tem de esperar a resposta da pessoa. */
  holdQuit(): boolean {
    if (!this.pending) return false;
    const w = this.windows.get([...this.unsaved][0]);
    if (!w) return false;
    this.quitting = true;
    this.ask(w);
    return true;
  }
  private ask(w: BrowserWindow): void {
    if (w.isMinimized()) w.restore();
    w.show();
    w.focus();
    w.webContents.send('window:closing', null);
  }
}
