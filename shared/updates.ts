/** Atualização do próprio app, pela página de versões do GitHub. */
export const REPO = { owner: 'cesarhfborges', repo: 'turzx_reloaded' };
export const RELEASES = `https://github.com/${REPO.owner}/${REPO.repo}/releases/latest`;
export const PROJECT = `https://github.com/${REPO.owner}/${REPO.repo}`;
export const UPDATE_HOURS = [1, 3, 6, 12, 24];
export const DEFAULT_HOURS = 6;
/** Uma falha, como estar sem rede, não espera o intervalo inteiro. */
export const RETRY_MINUTES = 15;

/** Como o app foi instalado. `none`: código aberto na pasta de desenvolvimento ou formato que não se atualiza. */
export type InstallKind = 'appimage' | 'deb' | 'nsis' | 'portable' | 'none';
export interface UpdateState {
  kind: InstallKind;
  step: 'idle' | 'checking' | 'latest' | 'available' | 'downloading' | 'ready' | 'installing' | 'error';
  /** Versão encontrada. */
  version: string; percent: number; message: string;
  /** Última consulta que deu certo. */
  checkedAt: number;
}
export const NO_UPDATE: UpdateState = { kind: 'none', step: 'idle', version: '', percent: 0, message: '', checkedAt: 0 };

export function installKind(o: { packaged: boolean; platform: string; appImage: boolean; packageType: string; uninstaller: boolean }): InstallKind {
  if (!o.packaged) return 'none';
  if (o.platform === 'win32') return o.uninstaller ? 'nsis' : 'portable';
  if (o.platform !== 'linux') return 'none';
  return o.packageType === 'deb' ? 'deb' : o.appImage ? 'appimage' : 'none';
}
export const hoursOf = (v: unknown): number => (UPDATE_HOURS.includes(v as number) ? (v as number) : DEFAULT_HOURS);

/** Hora de consultar? Ao abrir o app (`tried` = 0) sim; depois, a cada intervalo. */
export function isDue(now: number, o: { on: boolean; hours: number; tried: number; failed: boolean }): boolean {
  if (!o.on) return false;
  // Relógio atrasado pela pessoa ou pelo sistema: não deixa a próxima consulta presa no futuro.
  if (!o.tried || o.tried > now) return true;
  return now - o.tried >= (o.failed ? Math.min(RETRY_MINUTES, o.hours * 60) : o.hours * 60) * 60_000;
}
export function updateProblem(e: { code?: string; message?: string }): string {
  const t = `${e.code ?? ''} ${e.message ?? ''}`;
  if (/LATEST_VERSION_NOT_FOUND|NO_PUBLISHED_VERSIONS|No published versions/i.test(t)) return 'Ainda não há versões publicadas.';
  if (/CHANNEL_FILE_NOT_FOUND/i.test(t)) return 'A versão nova ainda está sendo publicada. Tente mais tarde.';
  if (/net::|ENOTFOUND|ECONN|ETIMEDOUT|EAI_AGAIN/i.test(t)) return 'Não consegui falar com o GitHub. Confira a internet.';
  if (/sha512|checksum/i.test(t)) return 'O arquivo baixado veio com defeito e foi descartado.';
  if (/EACCES|EPERM|EROFS|permission/i.test(t)) return 'Sem permissão para trocar os arquivos do app.';
  return 'A atualização não deu certo. Os detalhes estão em Logs.';
}
