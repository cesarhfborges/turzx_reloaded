/**
 * Ordem dos itens de uma tela: na lista do editor, quem está em cima é desenhado primeiro e fica atrás.
 * A primeira arrumação grava a seção `order:`; sem ela, a tela continua na ordem do programa original.
 */
import { backgroundOf, moveToGroup, orderOf, readTheme, type ThemeModel } from './theme.ts';
import { yamlSet } from './yaml-edit.ts';

interface Row { id: string; items: string[] }
const rows = (m: ThemeModel): Row[] => m.groups.map((g) => ({ id: g.id, items: g.elements.map((e) => e.id) }));

/** Grava a lista como ela deve ficar. Igual à atual, o texto não muda. */
function write(text: string, m: ThemeModel, next: Row[]): string {
  if (JSON.stringify(rows(m)) === JSON.stringify(next)) return text;
  const was = new Map(m.elements.map((e) => [e.id, e.group]));
  for (const g of next) {
    const come = g.items.filter((i) => was.get(i) !== g.id);
    if (come.length) text = moveToGroup(text, come, g.id);
  }
  const order = { GROUPS: next.map((g) => g.id), ITEMS: next.flatMap((g) => g.items) };
  if (!orderOf(m.data)) return yamlSet(text, ['order'], order);
  return yamlSet(yamlSet(text, ['order', 'GROUPS'], order.GROUPS), ['order', 'ITEMS'], order.ITEMS);
}

/** Leva os itens, juntos e na ordem da lista, para antes de `before` ou, sem ele, para o fim do grupo. */
export function moveItems(text: string, ids: string[], group: string, before?: string): string {
  const m = readTheme(text), moved = rows(m).flatMap((g) => g.items).filter((i) => ids.includes(i));
  const next = rows(m).map((g) => ({ ...g, items: g.items.filter((i) => !moved.includes(i)) })), to = next.find((g) => g.id === group);
  if (!to || !moved.length) return text;
  const at = before ? to.items.indexOf(before) : -1;
  to.items.splice(at < 0 ? to.items.length : at, 0, ...moved);
  return write(text, m, next);
}
export function moveGroup(text: string, id: string, to: number): string {
  const m = readTheme(text), next = rows(m), from = next.findIndex((g) => g.id === id);
  if (from < 0) return text;
  const [g] = next.splice(from, 1);
  next.splice(Math.max(0, Math.min(next.length, to)), 0, g);
  return write(text, m, next);
}

/**
 * Um passo para trás (-1) ou para a frente (1). Na ponta do grupo, o item passa para o grupo vizinho;
 * com um grupo inteiro escolhido, quem anda é o grupo. `far` leva até a ponta da lista toda.
 */
export function stepItems(text: string, ids: string[], dir: -1 | 1, far = false): string {
  const list = rows(readTheme(text)), mine = list.filter((g) => g.items.some((i) => ids.includes(i)));
  if (!mine.length) return text;
  if (mine.length === 1 && mine[0].items.length > 1 && mine[0].items.every((i) => ids.includes(i))) {
    return moveGroup(text, mine[0].id, far ? (dir < 0 ? 0 : list.length) : list.indexOf(mine[0]) + dir);
  }
  if (far) return dir < 0 ? moveItems(text, ids, list[0].id, list[0].items.find((i) => !ids.includes(i))) : moveItems(text, ids, list[list.length - 1].id);
  for (const g of mine) {
    const chosen = g.items.filter((i) => ids.includes(i)), left = g.items.filter((i) => !ids.includes(i)), next = list[list.indexOf(g) + dir];
    const edge = g.items.indexOf(dir < 0 ? chosen[0] : chosen[chosen.length - 1]);
    if (edge === (dir < 0 ? 0 : g.items.length - 1)) {
      if (mine.length === 1 && next) text = moveItems(text, chosen, next.id, dir < 0 ? undefined : next.items[0]);
    } else text = moveItems(text, chosen, g.id, left[left.filter((i) => g.items.indexOf(i) < edge).length + dir]);
  }
  return text;
}

/** Fundo novo em uma tela já arrumada: logo acima da imagem de fundo ou, sem ela, atrás de tudo. */
export function placeBehind(text: string, id: string): string {
  const m = readTheme(text), first = m.groups[0];
  if (!m.ordered || !first) return text;
  const file = backgroundOf(m), bg = m.elements.find((e) => e.path[0] === 'static_images' && e.id !== id && e.props['PATH'] === file);
  if (!bg) return moveItems(text, [id], first.id, first.elements.find((e) => e.id !== id)?.id);
  const l = m.groups.find((g) => g.id === bg.group)!.elements.filter((e) => e.id !== id);
  return moveItems(text, [id], bg.group, l[l.indexOf(bg) + 1]?.id);
}
