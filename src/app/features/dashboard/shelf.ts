/** Espaço entre as telas, e o nome embaixo de cada uma. */
export const GAP = 18, NAME = 28;
const MIN = 150, MAX = 420;

/** Largura que cada tela ocupa: uma muito larga encolhe para caber na estante. */
const wide = (ratio: number, tall: number, width: number): number => Math.min(ratio * tall, width);
function pack(ratios: number[], tall: number, width: number): { rows: number; widest: number } {
  let rows = 1, x = 0, widest = 0;
  for (const r of ratios) {
    const w = wide(r, tall, width);
    if (x && x + GAP + w > width) { rows++; x = w; } else x += (x ? GAP : 0) + w;
    widest = Math.max(widest, x);
  }
  return { rows, widest };
}
export const rowsAt = (ratios: number[], tall: number, width: number): number => pack(ratios, tall, width).rows;
/** Largura da linha mais comprida: a estante ocupa só isso e o conjunto fica centralizado na janela. */
export const shelfWidth = (ratios: number[], tall: number, width: number): number => Math.ceil(pack(ratios, tall, width).widest);
/**
 * A maior altura em que todas as telas aparecem sem rolar. Uma linha a mais só vale se elas crescerem bastante,
 * para não sobrar uma sozinha embaixo. Se são telas demais, ficam na menor altura e a estante rola.
 */
export function shelfHeight(ratios: number[], width: number, height: number): number {
  if (!ratios.length || width <= 0 || height <= 0) return MIN;
  let best = 0;
  for (let rows = 1; rows <= ratios.length; rows++) {
    let tall = Math.min(MAX, Math.floor((height - (rows - 1) * GAP) / rows - NAME));
    if (tall < MIN) break;
    while (tall >= MIN && rowsAt(ratios, tall, width) > rows) tall--;
    if (tall >= MIN && tall > best * 1.2) best = tall;
  }
  return best || MIN;
}
