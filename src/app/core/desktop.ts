import type { IpcApi, IpcEvents } from '@shared/types';

interface Bridge { invoke(channel: string, ...args: unknown[]): Promise<unknown>; on(channel: string, fn: (p: unknown) => void): () => void }
const bridge = (globalThis as unknown as { desktop: Bridge }).desktop;

/** Conversa com o processo principal, com os tipos conferidos dos dois lados. */
export async function invoke<K extends keyof IpcApi>(channel: K, ...args: Parameters<IpcApi[K]>): Promise<ReturnType<IpcApi[K]>> {
  try { return (await bridge.invoke(channel, ...args)) as ReturnType<IpcApi[K]>; }
  catch (e) { throw new Error(String((e as Error).message).replace(/^Error invoking remote method '[^']*': (\w*Error: )?/, '')); }
}
export const listen = <K extends keyof IpcEvents>(channel: K, fn: (p: IpcEvents[K]) => void): (() => void) => bridge.on(channel, (p) => fn(p as IpcEvents[K]));
