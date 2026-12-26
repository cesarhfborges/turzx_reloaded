import type { FrameRect } from '@shared/types';

const BAND = 16;
/** Partes que mudaram entre dois quadros, em faixas de 16 linhas unidas quando são vizinhas. */
export function changedRects(prev: Uint32Array | null, next: Uint32Array, w: number, h: number): Omit<FrameRect, 'data'>[] {
  if (!prev || prev.length !== next.length) return [{ x: 0, y: 0, w, h }];
  const out: Omit<FrameRect, 'data'>[] = [];
  for (let y0 = 0; y0 < h; y0 += BAND) {
    const y1 = Math.min(h, y0 + BAND);
    let left = w, right = -1, top = -1, bottom = -1;
    for (let y = y0; y < y1; y++) {
      const row = y * w;
      let a = 0;
      while (a < w && prev[row + a] === next[row + a]) a++;
      if (a === w) continue;
      let b = w - 1;
      while (prev[row + b] === next[row + b]) b--;
      left = Math.min(left, a); right = Math.max(right, b);
      if (top < 0) top = y;
      bottom = y;
    }
    if (right < 0) continue;
    const last = out[out.length - 1];
    const close = last && last.y + last.h >= top - 2;
    const x = close ? Math.min(last.x, left) : left, x2 = close ? Math.max(last.x + last.w, right + 1) : right + 1;
    // Une só quando não obriga a mandar muito ponto repetido.
    if (close && (x2 - x) * (bottom + 1 - last.y) <= (last.w * last.h + (right + 1 - left) * (bottom + 1 - top)) * 1.4)
      Object.assign(last, { x, w: x2 - x, h: bottom + 1 - last.y });
    else out.push({ x: left, y: top, w: right + 1 - left, h: bottom + 1 - top });
  }
  return out;
}
export function cut(src: Uint32Array, w: number, r: Omit<FrameRect, 'data'>): FrameRect {
  const data = new Uint32Array(r.w * r.h);
  for (let y = 0; y < r.h; y++) data.set(src.subarray((r.y + y) * w + r.x, (r.y + y) * w + r.x + r.w), y * r.w);
  return { ...r, data: new Uint8Array(data.buffer) };
}
