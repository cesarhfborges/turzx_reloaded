/** Imagens RGBA e as conversões que cada display espera. */
export interface Bitmap { w: number; h: number; data: Uint8Array }

export const blank = (w: number, h: number, rgb: [number, number, number] = [255, 255, 255]): Bitmap => {
  const data = new Uint8Array(w * h * 4);
  for (let i = 0; i < data.length; i += 4) { data[i] = rgb[0]; data[i + 1] = rgb[1]; data[i + 2] = rgb[2]; data[i + 3] = 255; }
  return { w, h, data };
};
/** Gira em múltiplos de 90 graus no sentido anti-horário. */
export function rotate(b: Bitmap, deg: 0 | 90 | 180 | 270): Bitmap {
  if (deg === 0) return b;
  const src = new Uint32Array(b.data.slice().buffer);
  const [w, h] = deg === 180 ? [b.w, b.h] : [b.h, b.w];
  const out = new Uint32Array(w * h);
  for (let y = 0; y < b.h; y++) for (let x = 0; x < b.w; x++) {
    const v = src[y * b.w + x];
    if (deg === 180) out[(b.h - 1 - y) * w + (b.w - 1 - x)] = v;
    else if (deg === 90) out[(b.w - 1 - x) * w + y] = v;
    else out[x * w + (b.h - 1 - y)] = v;
  }
  return { w, h, data: new Uint8Array(out.buffer) };
}
export function paste(dst: Bitmap, src: Bitmap, x: number, y: number): void {
  const w = Math.min(src.w, dst.w - x);
  for (let r = 0; r < src.h && y + r < dst.h; r++)
    dst.data.set(src.data.subarray(r * src.w * 4, (r * src.w + w) * 4), ((y + r) * dst.w + x) * 4);
}
export function toRgb565(b: Bitmap, endian: 'big' | 'little'): Uint8Array {
  const n = b.w * b.h, out = new Uint8Array(n * 2), hi = endian === 'big' ? 0 : 1;
  for (let i = 0; i < n; i++) {
    const v = ((b.data[i * 4] >> 3) << 11) | ((b.data[i * 4 + 1] >> 2) << 5) | (b.data[i * 4 + 2] >> 3);
    out[i * 2 + hi] = v >> 8;
    out[i * 2 + 1 - hi] = v & 255;
  }
  return out;
}
export function toBgr(b: Bitmap, alpha: boolean): Uint8Array {
  const n = b.w * b.h, k = alpha ? 4 : 3, out = new Uint8Array(n * k);
  for (let i = 0; i < n; i++) {
    out[i * k] = b.data[i * 4 + 2];
    out[i * k + 1] = b.data[i * 4 + 1];
    out[i * k + 2] = b.data[i * 4];
    if (alpha) out[i * k + 3] = b.data[i * 4 + 3];
  }
  return out;
}
export function chunks(d: Uint8Array, size: number): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (let i = 0; i < d.length; i += size) out.push(d.subarray(i, i + size));
  return out;
}
/** Junta os blocos com um byte zero entre eles. */
export function joinZero(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((a, p) => a + p.length, 0) + Math.max(0, parts.length - 1));
  let i = 0;
  for (const p of parts) { out.set(p, i); i += p.length + 1; }
  return out;
}
export const be = (v: number, bytes: number): number[] => Array.from({ length: bytes }, (_, i) => Math.floor(v / 256 ** (bytes - 1 - i)) & 255);
