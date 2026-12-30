import { rm } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';

/**
 * Apaga de vez um item que está direto dentro de `root`, sem passar pela lixeira.
 * Só aceita um nome simples: vazio, "." ou um caminho poderiam levar a pasta inteira ou algo de fora.
 */
export async function removeInside(root: string, name: string): Promise<void> {
  if (!name || name === '.' || name === '..' || /[\\/]/.test(name) || basename(resolve(root, name)) !== name) throw new Error('Nome inválido.');
  await rm(join(root, name), { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
}
