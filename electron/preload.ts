import { contextBridge, ipcRenderer } from 'electron';

/** Única ponte entre a janela e o sistema. O processo principal só atende os canais que registrou. */
contextBridge.exposeInMainWorld('desktop', {
  invoke: (channel: string, ...args: unknown[]) => ipcRenderer.invoke(channel, ...args),
  on: (channel: string, fn: (payload: unknown) => void) => {
    const h = (_: unknown, payload: unknown) => fn(payload);
    ipcRenderer.on(channel, h);
    return () => { ipcRenderer.off(channel, h); };
  },
});
