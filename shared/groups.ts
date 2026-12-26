/**
 * Grupos de telas. Um grupo é uma lista de painéis (temas) ou um player de fotos, GIFs e vídeos.
 * O Painel escolhe o grupo no ar e se ele toca em sequência ou fica parado em uma tela só.
 */
import { screenSize } from './catalog.ts';
import type { GroupItem, ScreenGroup } from './types.ts';

export const MEDIA = '@midia';
export const newId = (): string => Math.random().toString(36).slice(2, 10);
export const newGroup = (name: string, kind: ScreenGroup['kind']): ScreenGroup =>
  ({ id: newId(), name, kind, play: kind === 'media' ? 'rotate' : 'fixed', seconds: 10, current: '', orientation: 'portrait', items: [] });
export const themeItem = (theme: string): GroupItem => ({ id: newId(), enabled: true, seconds: null, theme });

const EXT: Record<string, NonNullable<GroupItem['type']>> = {
  png: 'image', jpg: 'image', jpeg: 'image', webp: 'image', bmp: 'image', gif: 'gif', apng: 'gif', mp4: 'video', webm: 'video', mkv: 'video', mov: 'video', m4v: 'video',
};
export const MEDIA_EXTENSIONS = Object.keys(EXT);
export const mediaType = (file: string): GroupItem['type'] => EXT[file.split('.').pop()!.toLowerCase()];
export const mediaItem = (file: string): GroupItem => ({ id: newId(), enabled: true, seconds: null, file, type: mediaType(file), fit: 'cover' });

export const itemName = (i: GroupItem): string => i.theme ?? i.file?.replace(/\.\w+$/, '') ?? '';
/** Tempo desta tela: o próprio, se tiver, ou o do grupo. */
export const secondsOf = (g: ScreenGroup, i: GroupItem): number => Math.max(1, i.seconds ?? g.seconds);
/** Telas que existem de verdade; `onlyEnabled` tira as que a pessoa pulou. */
export const available = (g: ScreenGroup, themes: ReadonlySet<string>, onlyEnabled = false): GroupItem[] =>
  g.items.filter((i) => (!onlyEnabled || i.enabled) && (g.kind === 'media' ? !!i.file : !!i.theme && themes.has(i.theme)));
export function neighbor(list: GroupItem[], id: string | undefined, by: 1 | -1): GroupItem | undefined {
  const at = list.findIndex((i) => i.id === id);
  return at < 0 ? list[0] : list[(at + by + list.length) % list.length];
}

/** Primeira abertura, ou configurações de uma versão sem grupos: cria o grupo inicial com o que já estava em uso. */
export function ensureGroups(saved: { groups?: ScreenGroup[]; activeGroup?: string; screens?: { mode?: string; items?: { theme: string; seconds: number; enabled: boolean }[] } }, theme: string): { groups: ScreenGroup[]; activeGroup: string } {
  if (saved.groups?.length) return { groups: saved.groups, activeGroup: saved.groups.some((g) => g.id === saved.activeGroup) ? saved.activeGroup! : saved.groups[0].id };
  const old = saved.screens?.items ?? [], items: GroupItem[] = old.map((i) => ({ ...themeItem(i.theme), seconds: i.seconds, enabled: i.enabled }));
  if (theme && !items.some((i) => i.theme === theme)) items.unshift(themeItem(theme));
  const g: ScreenGroup = { ...newGroup('Meus painéis', 'panels'), play: saved.screens?.mode === 'rotate' ? 'rotate' : 'fixed', items, current: items.find((i) => i.theme === theme)?.id ?? '' };
  return { groups: [g], activeGroup: g.id };
}

/** Uma foto, GIF ou vídeo vira uma tela de verdade, com fundo preto, para passar pelo mesmo motor dos painéis. */
export function mediaTheme(i: GroupItem | null, size: string, orientation: string): string {
  const [w, h] = screenSize(size, orientation), box = `X: 0, Y: 0, WIDTH: ${w}, HEIGHT: ${h}`;
  const type = { image: 'IMAGE', gif: 'GIF', video: 'VIDEO' }[i?.type ?? 'image'];
  return `display:
  DISPLAY_SIZE: ${size}
  DISPLAY_ORIENTATION: ${orientation}
  DISPLAY_RGB_LED: 0, 0, 0
items:
  BASE: { TYPE: SHAPE, ${box}, COLOR: "0, 0, 0" }
${i?.file ? `  MIDIA: { TYPE: ${type}, ${box}, FIT: ${i.fit ?? 'cover'}, PATH: ${JSON.stringify(i.file)} }\n` : ''}`;
}
