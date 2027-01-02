import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { app, dialog, nativeTheme, shell } from 'electron';
import type { AppModule } from '../core/context.ts';
import { log } from '../core/log.ts';
import { fans, isCpuFan } from './linux-sensors.ts';
import { isLhmCpuFan, lastFans } from './lhm.ts';
import { interfaceNames } from './sensors.ts';

let timer: NodeJS.Timeout | undefined;
/** Configurações, informações do computador e aparência. */
export const systemModule: AppModule = {
  id: 'system',
  setup(ctx) {
    const applyLook = () => { const a = ctx.settings.get().appearance; nativeTheme.themeSource = a === 'auto' ? 'system' : a; };
    applyLook();

    ctx.handle('config:get', () => ctx.config.get());
    ctx.handle('config:save', (patch) => {
      const c = ctx.config.save(patch);
      log.info('Configurações', 'Configurações do display e do monitor salvas');
      ctx.emit('config:changed', c);
      ctx.bus.emit('config:changed');
      return c;
    });
    // O programa original também relê o config.yaml quando ele muda por fora.
    timer = setInterval(() => {
      if (!ctx.config.changedOutside()) return;
      log.info('Configurações', 'O config.yaml mudou por fora do app e foi relido');
      ctx.emit('config:changed', ctx.config.get());
      ctx.bus.emit('config:changed');
    }, 1000);

    ctx.handle('settings:get', () => ctx.settings.get());
    ctx.handle('settings:save', (patch) => {
      if (patch.resDir && !existsSync(join(patch.resDir, 'themes'))) throw new Error('A pasta escolhida não tem uma subpasta "themes".');
      const before = ctx.settings.get().resDir;
      const s = ctx.settings.save(patch);
      log.debug('Configurações', `Preferências salvas: ${Object.keys(patch).join(', ')}`);
      applyLook();
      if (s.resDir !== before) { ctx.bus.emit('resdir:changed'); ctx.emit('themes:changed', ''); }
      ctx.emit('settings:changed', s);
      ctx.bus.emit('config:changed');
      return s;
    });

    ctx.handle('system:info', async () => {
      const list = process.platform === 'linux' ? fans() : process.platform === 'win32' ? lastFans() : [];
      const { SerialPort } = await import('serialport');
      const ports = await SerialPort.list().catch(() => []);
      return {
        platform: process.platform, version: app.getVersion(),
        locale: (['LC_TIME', 'LANGUAGE', 'LC_ALL', 'LC_CTYPE', 'LANG'].map((k) => process.env[k]?.split(':')[0]).find(Boolean) || app.getLocale()).split('.')[0].replace('_', '-'),
        ports: ports.filter((p) => p.vendorId || !/ttyS\d+$/.test(p.path)).map((p) => ({ path: p.path, label: p.manufacturer ? `${p.path} (${p.manufacturer})` : p.path })),
        interfaces: interfaceNames(), fans: list, autoFan: list.find((f) => (process.platform === 'win32' ? isLhmCpuFan(f.id) : isCpuFan(f.id)))?.id ?? null,
      };
    });
    ctx.handle('system:openExternal', async (url) => { if (/^https:\/\//.test(url)) await shell.openExternal(url); });
    ctx.handle('system:chooseFolder', async () => (await dialog.showOpenDialog({ properties: ['openDirectory'] })).filePaths[0] ?? null);
  },
  dispose() { clearInterval(timer); },
};
