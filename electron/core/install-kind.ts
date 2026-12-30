import { accessSync, constants, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { app } from 'electron';
import { type InstallKind, installKind } from '../../shared/updates.ts';

const here = dirname(process.execPath);
const packageType = (): string => { try { return readFileSync(join(process.resourcesPath, 'package-type'), 'utf8').trim(); } catch { return ''; } };
export const KIND: InstallKind = installKind({
  packaged: app.isPackaged, platform: process.platform, appImage: !!process.env['APPIMAGE'],
  packageType: packageType(), uninstaller: existsSync(join(here, `Uninstall ${app.getName()}.exe`)),
});
/** O app portátil leva os dados junto, na pasta `dados`. Em um lugar protegido, usa a pasta comum da pessoa. */
export function portableData(): string | null {
  if (KIND !== 'portable') return null;
  const dir = join(here, 'dados');
  try { mkdirSync(dir, { recursive: true }); accessSync(dir, constants.W_OK); return dir; } catch { return null; }
}
