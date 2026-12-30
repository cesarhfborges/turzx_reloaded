import { app } from 'electron';
import type { AppUpdater } from 'electron-updater';
import { hoursOf, isDue, NO_UPDATE, REPO, updateProblem, type UpdateState } from '../../shared/updates.ts';
import type { AppModule } from '../core/context.ts';
import { KIND } from '../core/install-kind.ts';
import { log } from '../core/log.ts';

const PART = 'Atualização';
let timer: NodeJS.Timeout | undefined;

/** Procura uma versão nova ao abrir e de tempos em tempos, baixa e instala ao sair ou quando a pessoa pedir. */
export const updatesModule: AppModule = {
  id: 'updates',
  setup(ctx) {
    let state: UpdateState = { ...NO_UPDATE, kind: KIND }, updater: AppUpdater | null = null;
    let tried = 0, failed = false, busy: Promise<UpdateState> | null = null;
    const set = (p: Partial<UpdateState>) => { state = { ...state, ...p }; ctx.emit('updates:changed', state); return state; };
    const on = () => ctx.settings.get().autoUpdate;
    /** No .deb instalar pede a senha: só quando a pessoa clicar, nunca no meio do desligamento do computador. */
    const onQuit = () => on() && KIND !== 'deb';

    const fail = (e: Error) => {
      failed = true;
      const message = updateProblem(e);
      if (state.step !== 'error' || state.message !== message) log.warn(PART, message, e.stack ?? String(e));
      set({ step: 'error', message });
    };
    const load = async (): Promise<AppUpdater> => {
      if (updater) return updater;
      const u = (await import('electron-updater')).autoUpdater;
      const quiet = (m?: unknown) => log.debug(PART, String(m));
      // Os erros chegam pelo evento `error`: aqui sairiam repetidos.
      u.logger = { info: quiet, debug: quiet, warn: quiet, error: quiet };
      // A versão portátil não tem instalador: só avisa.
      u.autoDownload = KIND !== 'portable';
      // O endereço das versões só é gravado nos pacotes que têm instalador.
      if (KIND === 'portable') u.setFeedURL({ provider: 'github', ...REPO });
      u.autoInstallOnAppQuit = onQuit();
      u.on('update-available', (i) => { log.info(PART, `Versão ${i.version} encontrada`); set({ step: u.autoDownload ? 'downloading' : 'available', version: i.version, percent: 0, checkedAt: Date.now() }); });
      u.on('update-not-available', () => { log.info(PART, `Nenhuma versão mais nova que a ${app.getVersion()}`); set({ step: 'latest', version: '', checkedAt: Date.now() }); });
      u.on('download-progress', (p) => { const percent = Math.floor(p.percent); if (percent !== state.percent) set({ percent }); });
      u.on('update-downloaded', (i) => { log.info(PART, `Versão ${i.version} pronta para instalar`); set({ step: 'ready', version: i.version, percent: 100 }); });
      u.on('error', (e) => {
        const installing = state.step === 'installing';
        fail(e);
        // O display e as leituras já foram desligados para instalar: volta a abrir a versão atual.
        if (installing) { app.relaunch(); app.exit(0); }
      });
      return (updater = u);
    };
    const check = (): Promise<UpdateState> => {
      if (KIND === 'none' || state.step === 'downloading' || state.step === 'installing') return Promise.resolve(state);
      return (busy ??= (async () => {
        tried = Date.now();
        failed = false;
        set({ step: 'checking', message: '' });
        // O evento `error` já contou o que houve.
        try { const r = await (await load()).checkForUpdates(); r?.downloadPromise?.catch(() => undefined); } catch (e) { if (!failed) fail(e as Error); }
        return state;
      })().finally(() => { busy = null; }));
    };
    const tick = () => { if (isDue(Date.now(), { on: on(), hours: hoursOf(ctx.settings.get().updateHours), tried, failed })) void check(); };

    ctx.handle('updates:state', () => state);
    ctx.handle('updates:check', check);
    ctx.handle('updates:install', async () => {
      if (state.step !== 'ready' || !updater) return;
      log.info(PART, `Instalando a versão ${state.version}`);
      set({ step: 'installing' });
      await ctx.release();
      updater.quitAndInstall(true, true);
    });
    if (KIND === 'none') return;
    ctx.bus.on('config:changed', () => { if (updater) updater.autoInstallOnAppQuit = onQuit(); tick(); });
    // Um relógio curto, e não um de 6 horas: assim o tempo com o computador dormindo também conta.
    timer = setInterval(tick, 60_000);
    tick();
  },
  dispose() { clearInterval(timer); },
};
