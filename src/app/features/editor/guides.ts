import type { Box } from '../../engine/draw';

export type GuideLines = 'all' | 'edges' | 'center';
/** Uma linha guia: qual lado do item ela marca, a posição na tela e quais outros itens têm o mesmo lado exatamente nela. */
export interface Guide { side: 'start' | 'center' | 'end'; at: number; matches: string[] }
const SIDES = ['start', 'center', 'end'] as const;
export interface Guides { vertical: Guide[]; horizontal: Guide[]; matched: Box[] }

/** O tamanho de um item no editor: a área inteira que ele reserva ou, em um texto sem largura definida, as letras. */
export const extent = (b: Box): Box => b.ink ?? b;
/** O retângulo que envolve todos. */
export function around(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  const x = Math.min(...boxes.map((b) => b.x)), y = Math.min(...boxes.map((b) => b.y));
  return { x, y, w: Math.max(...boxes.map((b) => b.x + b.w)) - x, h: Math.max(...boxes.map((b) => b.y + b.h)) - y };
}
const stops = (start: number, size: number) => [start, start + size / 2, start + size];

/**
 * As linhas da seleção e os itens alinhados com elas. Só compara o mesmo lado: esquerda com esquerda, centro com centro.
 * O centro aceita meio ponto, por causa de tamanhos ímpares.
 */
export function guidesFor(selected: Box | null, others: { id: string; box: Box }[], lines: GuideLines): Guides {
  if (!selected) return { vertical: [], horizontal: [], matched: [] };
  const keep = lines === 'edges' ? [0, 2] : lines === 'center' ? [1] : [0, 1, 2];
  const hit = new Set<string>();
  const axis = (pick: (b: Box) => number[]): Guide[] => {
    const mine = pick(selected);
    return keep.map((i) => {
      const matches = others.filter((o) => Math.abs(pick(o.box)[i] - mine[i]) <= (i === 1 ? 0.5 : 0)).map((o) => o.id);
      matches.forEach((id) => hit.add(id));
      return { side: SIDES[i], at: mine[i], matches };
    });
  };
  const vertical = axis((b) => stops(b.x, b.w)), horizontal = axis((b) => stops(b.y, b.h));
  return { vertical, horizontal, matched: others.filter((o) => hit.has(o.id)).map((o) => o.box) };
}

/**
 * Ímã: quanto falta andar para encostar no alinhamento mais próximo, ou 0 se nada estiver ao alcance.
 * Vale o mesmo lado de outro item, e também as bordas e o meio da tela.
 */
export function snapTo(moving: Box, targets: Box[], reach: number): { dx: number; dy: number } {
  const axis = (pick: (b: Box) => number[]): number => {
    const mine = pick(moving);
    let best = Infinity;
    for (const t of targets) pick(t).forEach((v, i) => { const d = v - mine[i]; if (Math.abs(d) <= reach && Math.abs(d) < Math.abs(best)) best = d; });
    // Meio ponto do centro de um tamanho ímpar já conta como alinhado.
    return best === Infinity ? 0 : Math.trunc(best) || 0;
  };
  return { dx: axis((b) => stops(b.x, b.w)), dy: axis((b) => stops(b.y, b.h)) };
}

/** Pontos inteiros da janela para um retângulo da tela: contorno, linhas guia e vizinhos caem sempre no mesmo lugar. */
export function onScreen(b: Box, zoom: number): Box {
  const x = Math.round(b.x * zoom), y = Math.round(b.y * zoom);
  return { x, y, w: Math.round((b.x + b.w) * zoom) - x, h: Math.round((b.y + b.h) * zoom) - y };
}
/** Onde a linha de 1 ponto é desenhada: encostada por fora da borda, em cima do contorno do item. */
export function linePlace(side: Guide['side'], start: number, size: number): number {
  return side === 'start' ? start - 1 : side === 'end' ? start + size : start + Math.round((size - 1) / 2);
}

export interface Tick { at: number; size: 'big' | 'mid' | 'small'; label: string }
/** Marcas da régua, de 0 até o tamanho da tela. `step` 0 escolhe o intervalo pelo zoom. */
export function rulerTicks(length: number, zoom: number, step: number): Tick[] {
  const big = step || ([5, 10, 20, 50, 100, 200].find((n) => n * zoom >= 46) ?? 500);
  // Divide só enquanto as marcas não encostam umas nas outras.
  const small = [big / 10, big / 5, big / 2].find((n) => Number.isInteger(n) && n * zoom >= 4) ?? big;
  const every = big * Math.max(1, Math.ceil(28 / (big * zoom)));
  const out: Tick[] = [];
  for (let at = 0; at <= length; at += small) out.push({ at, size: at % big === 0 ? 'big' : (at * 2) % big === 0 ? 'mid' : 'small', label: at % every === 0 ? String(at) : '' });
  return out;
}
