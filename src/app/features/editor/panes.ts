/** Contas das divisórias do editor: larguras pedidas pela pessoa, ajustadas ao que cabe na janela. */
export type View = 'visual' | 'split' | 'code';
export type Pane = 'tree' | 'side' | 'code';
/** Lista e propriedades em pontos; o código é a parte (de 0 a 1) do espaço que sobra entre os dois. */
export interface Panes { tree: number; side: number; code: number }
export const PANES: Record<View, Panes> = {
  visual: { tree: 260, side: 330, code: 0 }, split: { tree: 210, side: 310, code: 0.55 }, code: { tree: 0, side: 0, code: 0.62 },
};
export const LEAST = { tree: 200, side: 290, code: 200, stage: 200 };
/** Largura de cada linha divisória. */
export const LINE = 1;

const clamp = (v: number, min: number, max: number) => Math.round(Math.max(min, Math.min(max, v)));
const middle = (view: View) => LEAST.stage + (view === 'visual' ? 0 : LEAST.code + LINE);

/** Larguras que valem agora. Se a janela encolhe, os lados cedem até o mínimo; o que a pessoa escolheu volta quando couber. */
export function fitPanes(view: View, p: Panes, total: number): { tree: number; side: number; code: number; stage: number } {
  let tree = 0, side = 0, left = total;
  if (view !== 'code') {
    tree = Math.max(LEAST.tree, p.tree); side = Math.max(LEAST.side, p.side);
    const spare = tree - LEAST.tree + side - LEAST.side, over = Math.min(spare, Math.max(0, tree + side + 2 * LINE + middle(view) - total));
    if (over) { const cut = Math.round((over * (tree - LEAST.tree)) / spare); tree -= cut; side -= over - cut; }
    left = total - tree - side - 2 * LINE;
  }
  if (view === 'visual') return { tree, side, code: 0, stage: left };
  left -= LINE;
  const code = clamp(left * p.code, LEAST.code, Math.max(LEAST.code, left - LEAST.stage));
  return { tree, side, code, stage: left - code };
}
/** Arrasta uma divisória. `by` positivo aumenta o painel. */
export function resizePane(view: View, p: Panes, total: number, which: Pane, by: number): Panes {
  const now = fitPanes(view, p, total);
  if (which === 'code') {
    const left = now.code + now.stage;
    return { ...p, code: clamp(now.code + by, LEAST.code, Math.max(LEAST.code, left - LEAST.stage)) / left };
  }
  const other = which === 'tree' ? now.side : now.tree, max = total - other - 2 * LINE - middle(view);
  return { ...p, tree: now.tree, side: now.side, [which]: clamp(now[which] + by, LEAST[which], Math.max(LEAST[which], max)) };
}
