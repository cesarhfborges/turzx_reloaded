import { screenSize } from '@shared/catalog';
import { ThemeRenderer } from './theme-renderer';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const png = async (c: OffscreenCanvas) => new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer());

/** Foto da tela com dados de exemplo: vira o preview.png, como no editor original. */
export async function renderPreview(theme: string, text: string): Promise<Uint8Array | null> {
  const r = new ThemeRenderer();
  try {
    r.setMode('static');
    if (!r.setText(theme, text).ok) return null;
    // Espera as imagens e fontes chegarem: termina quando o desenho para de mudar.
    for (let quiet = 0, i = 0; quiet < 6 && i < 60; i++) { quiet = r.update() ? 0 : quiet + 1; await wait(40); }
    return await png(r.canvas);
  } finally { r.destroy(); }
}
let queue: Promise<unknown> = Promise.resolve();
/** Uma foto por vez, para abrir a galeria sem travar a janela. */
export function queuedPreview(theme: string, read: () => Promise<string>): Promise<Uint8Array | null> {
  const job = queue.then(async () => renderPreview(theme, await read()));
  queue = job.catch(() => null);
  return job;
}
export async function solidBackground(size: string, orientation: string, color: string): Promise<Uint8Array> {
  const c = new OffscreenCanvas(...screenSize(size, orientation)), x = c.getContext('2d')!;
  x.fillStyle = color;
  x.fillRect(0, 0, c.width, c.height);
  return png(c);
}
/** Ajusta a foto escolhida ao tamanho exato da tela, cortando as sobras. */
export async function fitBackground(url: string, w: number, h: number): Promise<Uint8Array> {
  const img = await createImageBitmap(await (await fetch(url)).blob());
  const c = new OffscreenCanvas(w, h), x = c.getContext('2d')!, k = Math.max(w / img.width, h / img.height);
  x.imageSmoothingQuality = 'high';
  x.drawImage(img, (w - img.width * k) / 2, (h - img.height * k) / 2, img.width * k, img.height * k);
  img.close();
  return png(c);
}
