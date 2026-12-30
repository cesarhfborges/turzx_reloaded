/** Espaço entre as telas, e o nome embaixo de cada uma. */
export const GAP = 18, NAME = 28;
/** Altura das telas; com poucas, a que elas têm quando não dá para encher a linha. */
const MIN = 150, FEW = 420;
/** Até aqui o espaço entre as telas pode abrir para a linha ir de ponta a ponta. */
const LOOSE = 42;

export interface Shelf { tall: number; gap: number }

/** Quebra as telas em linhas. Uma mais larga que a estante encolhe para caber. */
export function pack(ratios: number[], tall: number, width: number, gap = GAP): { rows: number; widest: number; count: number } {
  let rows = 1, x = 0, n = 0, widest = 0, count = 0;
  for (const r of ratios) {
    const w = Math.min(r * tall, width);
    if (n && x + gap + w > width) { rows++; x = w; n = 1; } else { x += (n ? gap : 0) + w; n++; }
    if (x > widest) { widest = x; count = n; }
  }
  return { rows, widest, count };
}
const heightOf = (rows: number, tall: number): number => rows * (tall + NAME) + (rows - 1) * GAP;

/** Nesta altura, a linha mais comprida vai de uma ponta à outra? Se sim, com que espaço entre as telas. */
function spread(ratios: number[], tall: number, width: number): number | null {
  const p = pack(ratios, tall, width), left = width - p.widest;
  if (p.count < 2) return left <= LOOSE ? GAP : null;
  const gap = Math.floor(GAP + left / (p.count - 1));
  return gap <= LOOSE && pack(ratios, tall, width, gap).rows === p.rows ? gap : null;
}
/**
 * As maiores telas que enchem a largura e aparecem todas sem rolar. Com poucas para encher a linha, ficam grandes e
 * encostadas à esquerda; com muitas, a estante rola, mas a largura continua cheia.
 */
export function shelfLayout(ratios: number[], width: number, height: number): Shelf {
  if (!ratios.length || width <= 0 || height <= 0) return { tall: MIN, gap: GAP };
  const fits = (tall: number) => heightOf(pack(ratios, tall, width).rows, tall) <= height;
  for (let tall = Math.floor(height - NAME); tall >= MIN; tall--) if (fits(tall)) { const gap = spread(ratios, tall, width); if (gap !== null) return { tall, gap }; }
  if (fits(MIN)) { let tall = Math.max(MIN, Math.min(FEW, Math.floor(height - NAME))); while (tall > MIN && !fits(tall)) tall--; return { tall, gap: GAP }; }
  for (let tall = MIN; tall < MIN * 2; tall++) { const gap = spread(ratios, tall, width); if (gap !== null) return { tall, gap }; }
  return { tall: MIN, gap: GAP };
}
