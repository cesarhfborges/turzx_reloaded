/** Imagens, animações, vídeos e fontes de uma tela. Cada arquivo é lido uma vez; o que faltar vira aviso, não erro. */
import { MEDIA } from '@shared/groups';

export interface Animation { frames: ImageBitmap[]; ends: number[]; total: number }
type Media = ImageBitmap | Animation | HTMLVideoElement;
interface Entry { value: Media | null; error: boolean }

const MAX_FRAMES = 240;
const enc = (p: string) => p.split('/').map(encodeURIComponent).join('/');
export const mediaUrl = (file: string) => `app://ui/midia/${enc(file)}`;
/** Telas de mídia não têm pasta própria: os arquivos ficam na pasta de mídia do app. */
export const themeUrl = (theme: string, file: string) => theme.startsWith(MEDIA) ? mediaUrl(file) : `app://ui/res/themes/${enc(theme)}/${enc(file)}`;

const fonts = new Map<string, { family: string; ready: boolean; error: boolean }>();
/** Nome da família para usar no canvas, ou null enquanto a fonte carrega. */
export function fontFamily(path: string, changed: () => void): { family: string | null; error: boolean } {
  let f = fonts.get(path);
  if (!f) {
    f = { family: `turzx-${fonts.size}`, ready: false, error: false };
    fonts.set(path, f);
    const entry = f;
    const face = new FontFace(f.family, `url("app://ui/res/fonts/${enc(path)}")`);
    face.load().then((x) => { document.fonts.add(x); entry.ready = true; }).catch(() => { entry.error = true; }).finally(() => {
      changed();
      listeners.forEach((l) => l());
    });
  }
  return { family: f.ready ? f.family : null, error: f.error };
}
export const fontsPending = () => [...fonts.values()].some((f) => !f.ready && !f.error);
const listeners = new Set<() => void>();

async function decodeAnimation(blob: Blob, w: number, h: number): Promise<Animation> {
  const decoder = new ImageDecoder({ data: await blob.arrayBuffer(), type: blob.type || 'image/gif', preferAnimation: true });
  await decoder.tracks.ready;
  await decoder.completed;
  const count = Math.min(decoder.tracks.selectedTrack?.frameCount ?? 1, MAX_FRAMES);
  const frames: ImageBitmap[] = [], ends: number[] = [];
  let total = 0;
  for (let i = 0; i < count; i++) {
    const { image } = await decoder.decode({ frameIndex: i });
    // Reduz os quadros ao tamanho da tela para não gastar memória à toa.
    const k = Math.min(1, Math.max(w / image.displayWidth, h / image.displayHeight));
    frames.push(await createImageBitmap(image, { resizeWidth: Math.max(1, Math.round(image.displayWidth * k)), resizeHeight: Math.max(1, Math.round(image.displayHeight * k)), resizeQuality: 'high' }));
    // Quadros sem duração (ou curtos demais) duram 100 ms, como nos navegadores.
    const ms = (image.duration ?? 0) / 1000;
    total += ms > 10 ? ms : 100;
    ends.push(total);
    image.close();
  }
  decoder.close();
  return { frames, ends, total };
}

/** Vídeos gravados ao vivo não dizem quanto duram; ir até o fim faz o navegador descobrir. */
async function knownLength(v: HTMLVideoElement): Promise<void> {
  if (!v.readyState) await new Promise<void>((ok, fail) => { v.onloadedmetadata = () => ok(); v.onerror = () => fail(new Error('vídeo')); });
  if (Number.isFinite(v.duration)) return;
  await new Promise<void>((ok) => {
    const done = () => { if (Number.isFinite(v.duration)) { v.ondurationchange = null; clearTimeout(limit); ok(); } };
    const limit = setTimeout(ok, 3000);
    v.ondurationchange = done;
    v.currentTime = 1e7;
  });
  v.currentTime = 0;
}

export class AssetStore {
  private readonly items = new Map<string, Entry>();
  private theme = '';
  private readonly changed: () => void;
  constructor(changed: () => void) { this.changed = changed; listeners.add(changed); }

  open(theme: string): void { if (theme !== this.theme) { this.clear(); this.theme = theme; } }
  clear(): void {
    for (const e of this.items.values()) {
      if (e.value instanceof HTMLVideoElement) { e.value.pause(); URL.revokeObjectURL(e.value.src); e.value.removeAttribute('src'); }
      else if (e.value instanceof ImageBitmap) e.value.close();
      else e.value?.frames.forEach((f) => f.close());
    }
    this.items.clear();
  }
  destroy(): void { this.clear(); listeners.delete(this.changed); }

  private load<T extends Media>(kind: string, file: string, read: (b: Blob) => Promise<T>): { value: T | null; error: boolean } {
    const key = `${kind}|${file}`;
    let e = this.items.get(key);
    if (!e) {
      e = { value: null, error: false };
      this.items.set(key, e);
      const entry = e;
      fetch(themeUrl(this.theme, file)).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(file)))).then(read)
        .then((v) => { entry.value = v; }).catch(() => { entry.error = true; }).finally(this.changed);
    }
    return e as { value: T | null; error: boolean };
  }
  /** Capa da música: guarda só a atual. */
  cover(url: string): ImageBitmap | null {
    if (url !== this.coverUrl) {
      this.coverUrl = url;
      if (url) fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(url)))).then((b) => createImageBitmap(b)).catch(() => null)
        .then((i) => { if (this.coverUrl !== url) { i?.close(); return; } this.coverImage?.close(); this.coverImage = i; this.changed(); });
      else { this.coverImage?.close(); this.coverImage = null; }
    }
    return this.coverImage;
  }
  private coverUrl = '';
  private coverImage: ImageBitmap | null = null;
  get pending(): boolean { return [...this.items.values()].some((e) => !e.value && !e.error); }
  image(file: string) { return this.load('image', file, (b) => createImageBitmap(b)); }
  animation(file: string, w: number, h: number) { return this.load('gif', file, (b) => decodeAnimation(b, w, h)); }
  video(file: string) {
    return this.load('video', file, async (b) => {
      const v = document.createElement('video');
      Object.assign(v, { muted: true, loop: true, playsInline: true, src: URL.createObjectURL(b) });
      await knownLength(v);
      await v.play();
      return v;
    });
  }
}
