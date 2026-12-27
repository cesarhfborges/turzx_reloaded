import { existsSync } from 'node:fs';
import { cp, mkdir, rename, rm } from 'node:fs/promises';
import { join } from 'node:path';

/** O programa empacotado não pode ser gravado: telas, mídia e configurações vão para a pasta da pessoa. O que já está lá nunca é trocado. */
export async function firstRun(from: string, to: string): Promise<void> {
  await mkdir(to, { recursive: true });
  // As telas ficam por último: enquanto elas faltarem, a cópia ainda não terminou.
  for (const name of ['config.yaml', 'settings.json', 'media', 'res_ap']) {
    const source = join(from, name), target = join(to, name), part = `${target}.parte`;
    if (existsSync(target) || !existsSync(source)) continue;
    // Copia ao lado e troca o nome no fim: fechar no meio não deixa uma pasta pela metade.
    await rm(part, { recursive: true, force: true });
    await cp(source, part, { recursive: true });
    await rename(part, target);
  }
}
