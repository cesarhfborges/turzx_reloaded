/**
 * Leitura e edição de telas (temas).
 * Uma tela é um theme.yaml comum. O que o formato clássico não comporta (GIF, vídeo, formas, um segundo gráfico
 * do mesmo dado, grupos com nome) fica nas seções extras `items:` e `groups:`, que o programa original ignora.
 */
import { CATEGORIES, DATA_TYPES, SLOTS, screenSize, sensorDef, type ItemType } from './catalog.ts';
import { fitUnits } from './units.ts';
import { parseYaml, yamlDelete, yamlSet, yamlSetMany, type YamlPath } from './yaml-edit.ts';

export type Props = Record<string, any>;
export interface ThemeElement {
  id: string; path: YamlPath; type: ItemType; sensor: string; label: string; visible: boolean;
  interval: number; intervalPath: YamlPath | null; props: Props; extra: boolean; back: boolean; group: string;
  /** Travado no editor: não anda, não muda de tamanho e não é excluído. Fica no tema como LOCKED, que o original ignora. */
  locked: boolean;
}
export interface ThemeGroup { id: string; name: string; icon: string; custom: boolean; elements: ThemeElement[] }
export interface ThemeModel {
  ok: boolean; error: string | null; line: number; data: any; width: number; height: number; size: string;
  orientation: 'portrait' | 'landscape'; led: string; author: string; elements: ThemeElement[]; groups: ThemeGroup[];
}

export const TYPE_LABEL: Record<ItemType, string> = {
  TEXT: 'Texto do dado', GRAPH: 'Barra', RADIAL: 'Medidor circular', LINE_GRAPH: 'Gráfico de linha', STATIC_TEXT: 'Texto fixo',
  IMAGE: 'Imagem', GIF: 'GIF animado', VIDEO: 'Vídeo', SHAPE: 'Forma', COVER: 'Capa da música',
};
export const TYPE_ICON: Record<ItemType, string> = {
  TEXT: 'pi-percentage', GRAPH: 'pi-minus', RADIAL: 'pi-chart-pie', LINE_GRAPH: 'pi-chart-line', STATIC_TEXT: 'pi-align-left',
  IMAGE: 'pi-image', GIF: 'pi-images', VIDEO: 'pi-video', SHAPE: 'pi-stop', COVER: 'pi-headphones',
};
const isObj = (v: any): v is Props => !!v && typeof v === 'object' && !Array.isArray(v);
const at = (root: any, path: string[]) => path.reduce((n, k) => (isObj(n) ? n[k] : undefined), root);
const configured = (n: Props) => Object.keys(n).some((k) => k !== 'SHOW');
const EMPTY: ThemeModel = {
  ok: false, error: null, line: 0, data: {}, width: 320, height: 480, size: '3.5"', orientation: 'portrait', led: '255, 255, 255',
  author: '', elements: [], groups: [],
};

function guessTextGroup(name: string): string {
  const n = name.toUpperCase();
  if (/^(CPU|PROC)/.test(n)) return 'cpu';
  if (/^GPU/.test(n)) return 'gpu';
  if (/^(RAM|MEM)/.test(n)) return 'memory';
  if (/^DISK/.test(n)) return 'disk';
  if (/^(ETH|WLO|WL|NET|UPLOAD|DOWNLOAD)/.test(n)) return 'net';
  return 'texts';
}
export const colorText = (c: any, fallback = '0, 0, 0'): string =>
  Array.isArray(c) ? c.join(', ') : c === undefined || c === null ? fallback : String(c);

export function readTheme(text: string): ThemeModel {
  const { data, error, line } = parseYaml(text);
  if (error || !isObj(data)) return { ...EMPTY, error: error ?? 'O arquivo da tela está vazio.', line };
  if (!isObj(data['display'])) return { ...EMPTY, error: 'Falta a seção "display".', line: 1 };
  const display = data['display'];
  const size = String(display['DISPLAY_SIZE'] ?? '3.5"');
  const orientation = display['DISPLAY_ORIENTATION'] === 'landscape' ? 'landscape' : 'portrait';
  const [width, height] = screenSize(size, orientation);
  const elements: ThemeElement[] = [];
  const push = (path: string[], type: ItemType, props: Props, o: Partial<ThemeElement> & { group: string; label: string }) =>
    elements.push({
      id: path.join('/'), path, type, sensor: '', visible: props['SHOW'] !== false, interval: 0, intervalPath: null, props, extra: false,
      back: false, locked: props['LOCKED'] === true, ...o, label: props['NAME'] ? String(props['NAME']) : o.label,
    });

  const items = isObj(data['items']) ? Object.entries(data['items']).filter(([, v]) => isObj(v)) as [string, Props][] : [];
  const pushItems = (back: boolean) => {
    for (const [name, p] of items) {
      if ((p['LAYER'] === 'back') !== back) continue;
      const type = String(p['TYPE'] ?? 'SHAPE') as ItemType;
      const sensor = DATA_TYPES.includes(type) ? String(p['SOURCE'] ?? 'CPU.PERCENTAGE') : '';
      push(['items', name], type, p, {
        sensor, extra: true, back, interval: Number(p['INTERVAL'] ?? 1), intervalPath: ['items', name, 'INTERVAL'],
        group: sensor ? sensorDef(sensor).category : type === 'COVER' ? 'music' : 'media',
        label: sensor ? `${sensorDef(sensor).label} · ${TYPE_LABEL[type]}` : type === 'COVER' ? TYPE_LABEL.COVER : name,
      });
    }
  };
  for (const [name, p] of Object.entries(isObj(data['static_images']) ? data['static_images'] : {}))
    if (isObj(p)) push(['static_images', name], 'IMAGE', p, { group: 'background', label: name });
  pushItems(true);
  for (const [name, p] of Object.entries(isObj(data['static_text']) ? data['static_text'] : {}))
    if (isObj(p)) push(['static_text', name], 'STATIC_TEXT', p, { group: guessTextGroup(name), label: String(p['TEXT'] ?? name) });

  const addSlot = (path: string[], type: ItemType, sensor: string, intervalPath: string[]) => {
    const p = at(data, path);
    if (!isObj(p) || !configured(p)) return;
    const def = sensorDef(sensor);
    push(path, type, p, {
      sensor, intervalPath, interval: Number(at(data, intervalPath) ?? 0), visible: !!p['SHOW'], group: def.category,
      label: `${def.label} · ${TYPE_LABEL[type]}`,
    });
  };
  for (const slot of SLOTS) {
    // O programa original mostra os personalizados antes de clima e ping.
    if (slot.path[1] === 'WEATHER' && slot.path[2] === 'TEMPERATURE') {
      const custom = at(data, ['STATS', 'CUSTOM']);
      if (isObj(custom)) for (const [name, p] of Object.entries(custom)) if (isObj(p))
        for (const t of DATA_TYPES) addSlot(['STATS', 'CUSTOM', name, t], t, `CUSTOM.${name}`, ['STATS', 'CUSTOM', 'INTERVAL']);
    }
    addSlot(slot.path, slot.type, slot.sensor, slot.interval);
  }
  pushItems(false);

  return {
    ok: true, error: null, line: 0, data, width, height, size, orientation, led: colorText(display['DISPLAY_RGB_LED'], '255, 255, 255'),
    author: String(data['author'] ?? 'desconhecido'), elements, groups: buildGroups(data, elements),
  };
}

function buildGroups(data: any, elements: ThemeElement[]): ThemeGroup[] {
  const groups = new Map<string, ThemeGroup>();
  const saved = isObj(data['groups']) ? data['groups'] : {};
  const make = (id: string, name?: string, custom = false) => {
    if (!groups.has(id)) groups.set(id, { id, name: name ?? CATEGORIES[id]?.label ?? id, icon: CATEGORIES[id]?.icon ?? 'pi-folder', custom, elements: [] });
    return groups.get(id)!;
  };
  for (const [id, g] of Object.entries(saved)) if (isObj(g)) {
    make(id, g['NAME'] ? String(g['NAME']) : undefined, true);
    for (const item of Array.isArray(g['ITEMS']) ? g['ITEMS'] : []) {
      const e = elements.find((x) => x.id === String(item));
      if (e) e.group = id;
    }
  }
  for (const id of Object.keys(CATEGORIES)) if (elements.some((e) => e.group === id)) make(id);
  for (const e of elements) make(e.group).elements.push(e);
  return [...groups.values()];
}

/** O fundo usado pela tela: preferido para que textos novos fiquem "transparentes" também no programa original. */
export function backgroundOf(m: ThemeModel): string | null {
  const bg = m.elements.find((e) => e.type === 'IMAGE' && e.path[0] === 'static_images' && !Number(e.props['X'] ?? 0) && !Number(e.props['Y'] ?? 0));
  return bg ? String(bg.props['PATH']) : null;
}

export function uniqueName(data: any, section: string, base: string): string {
  const clean = base.toUpperCase().normalize('NFD').replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'ITEM';
  const taken = isObj(data?.[section]) ? data[section] : {};
  let name = clean;
  for (let i = 2; name in taken; i++) name = `${clean}_${i}`;
  return name;
}

export interface NewElement { type: ItemType; sensor?: string; name?: string; props: Props; group?: string }
export function defaultProps(type: ItemType, m: ThemeModel, sensor = 'CPU.PERCENTAGE'): Props {
  const { width: w, height: h } = m;
  const u = Math.min(w, h);
  const bg = backgroundOf(m);
  const back: Props = bg ? { BACKGROUND_IMAGE: bg } : { BACKGROUND_COLOR: '0, 0, 0' };
  const font = m.elements.find((e) => e.props['FONT'])?.props['FONT'] ?? 'roboto-mono/RobotoMono-Regular.ttf';
  const x = Math.round(w * 0.1), y = Math.round(h * 0.1);
  const text = { FONT: font, FONT_SIZE: Math.max(9, Math.round(u / 16)), FONT_COLOR: '255, 255, 255' };
  const def = sensorDef(sensor);
  switch (type) {
    case 'STATIC_TEXT': return { TEXT: 'Texto', X: x, Y: y, ...text, ...back };
    // Um título comprido precisa saber onde parar.
    case 'TEXT': return { SHOW: true, SHOW_UNIT: true, X: x, Y: y, ...text, ...(sensor.startsWith('MUSIC.') && def.textOnly ? { WIDTH: Math.round(w * 0.8), HEIGHT: Math.round(text.FONT_SIZE * 1.3) } : {}), ...back };
    case 'COVER': return { X: x, Y: y, WIDTH: Math.round(u * 0.4), HEIGHT: Math.round(u * 0.4), FIT: 'cover', RADIUS: 8 };
    case 'GRAPH': return { SHOW: true, X: x, Y: y, WIDTH: Math.round(w * 0.5), HEIGHT: Math.max(6, Math.round(u / 28)), MIN_VALUE: 0, MAX_VALUE: def.max, BAR_COLOR: '87, 200, 255', BAR_OUTLINE: true, ...back };
    case 'RADIAL': {
      const r = Math.max(12, Math.round(u / 7));
      return { SHOW: true, X: x + r, Y: y + r, RADIUS: r, WIDTH: Math.max(3, Math.round(r / 5)), MIN_VALUE: 0, MAX_VALUE: def.max, ANGLE_START: 135, ANGLE_END: 45, ANGLE_STEPS: 1, ANGLE_SEP: 0, CLOCKWISE: true, BAR_COLOR: '87, 200, 255', DRAW_BAR_BACKGROUND: true, BAR_BACKGROUND_COLOR: '60, 60, 60', SHOW_TEXT: true, SHOW_UNIT: true, ...text, FONT_SIZE: Math.max(8, Math.round(r / 2.4)), ...back };
    }
    case 'LINE_GRAPH': return { SHOW: true, X: x, Y: y, WIDTH: Math.round(w * 0.5), HEIGHT: Math.round(h * 0.12), MIN_VALUE: 0, MAX_VALUE: def.max, HISTORY_SIZE: 30, AUTOSCALE: false, LINE_COLOR: '87, 200, 255', LINE_WIDTH: 2, AXIS: false, ...back };
    case 'SHAPE': return { X: x, Y: y, WIDTH: Math.round(w * 0.4), HEIGHT: Math.round(h * 0.1), COLOR: '87, 200, 255', OPACITY: 100, RADIUS: 8 };
    default: return { X: 0, Y: 0, WIDTH: w, HEIGHT: h };
  }
}

export function addElement(text: string, n: NewElement): { text: string; id: string } {
  const m = readTheme(text);
  let path: string[];
  let props: Props = { ...n.props };
  let interval: { path: string[]; value: number } | null = null;
  if (n.type === 'STATIC_TEXT') path = ['static_text', uniqueName(m.data, 'static_text', n.name ?? 'TEXTO')];
  else if (n.type === 'IMAGE') path = ['static_images', uniqueName(m.data, 'static_images', n.name ?? 'IMAGEM')];
  else {
    const slot = DATA_TYPES.includes(n.type)
      ? SLOTS.find((x) => x.type === n.type && x.sensor === n.sensor && !(x.path[1] === 'GPU' && x.path[2] === 'MEMORY') && !configured(at(m.data, x.path) ?? {}))
      : undefined;
    if (slot) {
      path = slot.path;
      const cur = Number(at(m.data, slot.interval) ?? 0);
      if (!(cur > 0)) interval = { path: slot.interval, value: slot.path[1] === 'WEATHER' ? 300 : slot.path[1] === 'DISK' ? 10 : 1 };
    } else {
      path = ['items', uniqueName(m.data, 'items', n.name ?? `${n.sensor ?? n.type}_${n.type}`)];
      props = { TYPE: n.type, ...(n.sensor ? { SOURCE: n.sensor, INTERVAL: 1 } : {}), ...props };
    }
  }
  if (interval) text = yamlSet(text, interval.path, interval.value);
  text = yamlSet(text, path, props);
  const id = path.join('/');
  if (n.group) text = moveToGroup(text, [id], n.group);
  return { text, id };
}

export function removeElements(text: string, els: ThemeElement[]): string {
  for (const e of els) text = yamlDelete(text, e.path);
  return dropFromGroups(text, els.map((e) => e.id));
}
function dropFromGroups(text: string, ids: string[], except?: string): string {
  const groups = parseYaml(text).data?.groups;
  if (!isObj(groups)) return text;
  for (const [g, v] of Object.entries(groups)) {
    if (g === except || !Array.isArray(v?.ITEMS)) continue;
    const left = v.ITEMS.filter((i: any) => !ids.includes(String(i)));
    if (left.length !== v.ITEMS.length) text = yamlSet(text, ['groups', g, 'ITEMS'], left);
  }
  return text;
}
export function moveToGroup(text: string, ids: string[], group: string): string {
  text = dropFromGroups(text, ids, group);
  const cur = parseYaml(text).data?.groups?.[group]?.ITEMS;
  const list = [...new Set([...(Array.isArray(cur) ? cur.map(String) : []), ...ids])];
  return yamlSet(text, ['groups', group, 'ITEMS'], list);
}
export function addGroup(text: string, name: string): { text: string; id: string } {
  let id = uniqueName(parseYaml(text).data, 'groups', name).toLowerCase();
  if (id in CATEGORIES || at(parseYaml(text).data, ['groups', id])) id = `${id}_${Date.now().toString(36)}`;
  return { text: yamlSet(text, ['groups', id], { NAME: name, ITEMS: [] }), id };
}
export const renameGroup = (text: string, id: string, name: string) => yamlSet(text, ['groups', id, 'NAME'], name);
export const removeGroup = (text: string, id: string) => yamlDelete(text, ['groups', id]);

export const setProp = (text: string, e: ThemeElement, key: string, value: unknown) =>
  value === undefined ? yamlDelete(text, [...e.path, key]) : yamlSet(text, [...e.path, key], value);

export function moveElements(text: string, els: ThemeElement[], dx: number, dy: number): string {
  return yamlSetMany(text, els.flatMap((e) => [
    { path: [...e.path, 'X'], value: Math.round(Number(e.props['X'] ?? 0) + dx) },
    { path: [...e.path, 'Y'], value: Math.round(Number(e.props['Y'] ?? 0) + dy) },
  ]));
}
export function setLocked(text: string, els: ThemeElement[], on: boolean): string {
  for (const e of els) if (e.locked !== on) text = on ? yamlSet(text, [...e.path, 'LOCKED'], true) : yamlDelete(text, [...e.path, 'LOCKED']);
  return text;
}
/** Mostra ou esconde. Imagens e textos fixos clássicos não têm SHOW no programa original: lá continuam aparecendo. */
export function setVisible(text: string, els: ThemeElement[], on: boolean): string {
  for (const e of els) {
    text = yamlSet(text, [...e.path, 'SHOW'], on);
    if (on && e.intervalPath && !e.extra && !(e.interval > 0)) text = yamlSet(text, e.intervalPath, 1);
  }
  return text;
}
export function changeSource(text: string, e: ThemeElement, sensor: string): { text: string; id: string } {
  const fits = fitUnits(sensor, e.props);
  if (e.extra) {
    for (const k of ['UNIT', 'DECIMALS']) if (k in e.props && !(k in fits)) text = yamlDelete(text, [...e.path, k]);
    return { text: yamlSet(text, [...e.path, 'SOURCE'], sensor), id: e.id };
  }
  const { NAME: _name, ...props } = fits;
  const group = e.group === sensorDef(e.sensor).category ? undefined : e.group;
  return addElement(removeElements(text, [e]), { type: e.type, sensor, props: { ...props, SHOW: true }, group });
}
/** Troca o fundo da tela e todas as referências a ele, para os textos continuarem casando com o fundo. */
export function replaceBackground(text: string, file: string): string {
  const m = readTheme(text);
  const old = backgroundOf(m);
  if (!old) {
    const all = { BACKGROUND: { PATH: file, X: 0, Y: 0, WIDTH: m.width, HEIGHT: m.height }, ...(m.data['static_images'] ?? {}) };
    return yamlSet(text, ['static_images'], all);
  }
  const changes = m.elements.flatMap((e) => (['PATH', 'BACKGROUND_IMAGE'] as const)
    .filter((k) => e.props[k] === old && (k !== 'PATH' || e.path[0] === 'static_images'))
    .map((k) => ({ path: [...e.path, k], value: file })));
  return yamlSetMany(text, changes);
}
export function newThemeText(o: { author: string; size: string; orientation: string; led: string; background: string }): string {
  const [w, h] = screenSize(o.size, o.orientation);
  return `author: ${JSON.stringify(o.author)}

display:
  DISPLAY_SIZE: ${o.size}
  DISPLAY_ORIENTATION: ${o.orientation}
  DISPLAY_RGB_LED: ${o.led}

static_images:
  BACKGROUND:
    PATH: ${o.background}
    X: 0
    Y: 0
    WIDTH: ${w}
    HEIGHT: ${h}
`;
}
