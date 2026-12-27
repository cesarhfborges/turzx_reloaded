/** Abrir junto com o computador, já na bandeja. */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { app } from 'electron';
import type { StartupInfo } from '../../shared/types.ts';
import type { AppModule } from '../core/context.ts';
import { writeAtomic } from '../core/stores.ts';

/** Com este argumento a janela não aparece: o app fica só na bandeja. */
export const HIDDEN = '--hidden';
const NAME = 'turzx-studio.desktop';
const dir = () => join(process.env['XDG_CONFIG_HOME'] || join(homedir(), '.config'), 'autostart');
const program = () => process.env['APPIMAGE'] || process.execPath;
const args = () => (app.isPackaged ? [HIDDEN] : [app.getAppPath(), HIDDEN]);

/** Regras do arquivo .desktop: entre aspas, com \ antes de aspas, crase, cifrão e barra; % dobrado. */
export const quoted = (s: string): string => `"${s.replace(/[\\"`$]/g, '\\$&').replace(/\\/g, '\\\\').replace(/%/g, '%%')}"`;
const entry = (icon: string) => `[Desktop Entry]
Type=Application
Name=TURZX Studio
Comment=Telas do display USB
Exec=${[program(), ...args()].map(quoted).join(' ')}
Icon=${icon}
Terminal=false
X-GNOME-Autostart-enabled=true
X-GNOME-Autostart-Delay=5
`;
/** Outro programa de display que também abre com o computador: os dois brigariam pela mesma porta. */
function rival(): string | null {
  try {
    for (const f of readdirSync(dir())) {
      if (f === NAME || !f.endsWith('.desktop')) continue;
      const t = readFileSync(join(dir(), f), 'utf8'), get = (k: string) => t.match(new RegExp(`^${k}(?:\\[\\w+\\])?=(.*)$`, 'm'))?.[1].trim() ?? '';
      if (/turzx|turing.?smart|smart.?screen/i.test(get('Exec')) && get('Hidden') !== 'true' && get('X-GNOME-Autostart-enabled') !== 'false') return get('Name') || f;
    }
  } catch { /* sem pasta de início automático */ }
  return null;
}
function info(): StartupInfo {
  if (process.platform !== 'linux') return { on: app.getLoginItemSettings({ path: program(), args: args() }).openAtLogin, rival: null };
  return { on: existsSync(join(dir(), NAME)), rival: rival() };
}
export const startupModule: AppModule = {
  id: 'startup',
  setup(ctx) {
    const file = join(dir(), NAME);
    /** Um AppImage só existe montado enquanto está aberto: o ícone precisa ficar em um lugar fixo. */
    const icon = (): string => {
      const own = join(app.getAppPath(), 'assets', 'icon.png');
      if (!app.isPackaged) return own;
      const fixed = join(ctx.paths.data, 'icon.png');
      if (!existsSync(fixed)) copyFileSync(own, fixed);
      return fixed;
    };
    // O AppImage pode ter mudado de pasta ou de versão: o início automático aponta sempre para o que foi aberto por último.
    if (process.env['APPIMAGE'] && process.platform === 'linux' && !process.argv.some((a) => a.startsWith('--screenshot')) && existsSync(file)) writeAtomic(file, entry(icon()));
    ctx.handle('startup:get', info);
    ctx.handle('startup:set', (on) => {
      if (process.platform !== 'linux') app.setLoginItemSettings({ openAtLogin: on, path: program(), args: args() });
      else if (on) { mkdirSync(dir(), { recursive: true }); writeAtomic(file, entry(icon())); }
      else rmSync(file, { force: true });
      return info();
    });
  },
};
