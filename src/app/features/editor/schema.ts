import { parseMarket, sensorDef } from '@shared/catalog';
import { FX_DEFAULTS as FX, FX_MAX } from '@shared/effects';
import type { ThemeElement } from '@shared/theme';
import { maxDecimals, measureOf, unitOf } from '@shared/units';

/** Campos que cada tipo de item mostra no painel da direita. Para um campo novo, basta acrescentar uma linha. */
export interface Field {
  key: string; label: string; kind: 'number' | 'text' | 'lines' | 'color' | 'bool' | 'select' | 'font' | 'file' | 'steps' | 'slider';
  /** Unidade escrita ao lado do valor. */
  unit?: string;
  options?: { value: string; label: string }[]; def?: unknown; min?: number; max?: number; decimals?: number; files?: RegExp; pick?: 'image' | 'gif' | 'video';
}
export interface Section { title: string; fields: Field[] }
const n = (key: string, label: string, def?: number, min?: number, max?: number, decimals = 0): Field => ({ key, label, kind: 'number', def, min, max, decimals });
const c = (key: string, label: string, def = '0, 0, 0'): Field => ({ key, label, kind: 'color', def });
const b = (key: string, label: string, def = false): Field => ({ key, label, kind: 'bool', def });
const slide = (key: string, label: string, def: number, max: number, unit: string, min = 0): Field => ({ key, label, kind: 'slider', def, min, max, unit });
const sel = (key: string, label: string, def: string, o: Record<string, string>): Field => ({ key, label, kind: 'select', def, options: Object.entries(o).map(([value, l]) => ({ value, label: l })) });

const SIZE = [n('WIDTH', 'Largura', undefined, 1), n('HEIGHT', 'Altura', undefined, 1)];
/** Limites na unidade em que o dado chega: a unidade escolhida muda só o texto. */
const range = (native: string): Field[] => { const u = native ? ` (${native})` : ''; return [n('MIN_VALUE', `Valor mínimo${u}`, 0, undefined, undefined, 2), n('MAX_VALUE', `Valor máximo${u}`, 100, undefined, undefined, 2)]; };
/** Unidade, casas e sufixo: só o que serve para o dado deste item. */
function valueFields(e: ThemeElement): Field[] {
  const m = measureOf(e.sensor), now = unitOf(e.sensor, e.props), places = maxDecimals(e.sensor, e.props), f: Field[] = [];
  if (m.units.length > 1) f.push(sel('UNIT', 'Unidade', m.def, Object.fromEntries(m.units.map((u) => [u.id, u.label]))));
  if (places) f.push(n('DECIMALS', 'Casas decimais', undefined, 0, places));
  if (m.suffix && now.id !== 'n') f.push(b('SHOW_UNIT', `Mostrar sufixo${now.suffix ? ` (${now.suffix.trim()})` : ''}`, true));
  return f;
}
const FONT: Field[] = [{ key: 'FONT', label: 'Fonte', kind: 'font', def: 'roboto-mono/RobotoMono-Regular.ttf' }, n('FONT_SIZE', 'Tamanho da fonte', 10, 1, 999), c('FONT_COLOR', 'Cor do texto')];
const ALIGN: Field[] = [
  sel('ALIGN', 'Alinhamento', 'left', { left: 'Esquerda', center: 'Centro', right: 'Direita' }),
  sel('ANCHOR', 'Ponto de apoio', 'lt', {
    lt: 'Topo à esquerda', mt: 'Topo ao centro', rt: 'Topo à direita', lm: 'Meio à esquerda', mm: 'Meio ao centro', rm: 'Meio à direita',
    lb: 'Base à esquerda', mb: 'Base ao centro', rb: 'Base à direita', la: 'Linha alta, à esquerda', ls: 'Linha do texto, à esquerda',
  }),
  n('WIDTH', 'Largura reservada', undefined, 0), n('HEIGHT', 'Altura reservada', undefined, 0),
];
const TREND = [c('UP_COLOR', 'Cor quando sobe', '80, 250, 123'), c('DOWN_COLOR', 'Cor quando cai', '255, 92, 92')];
/** Só para números: a cor muda quando o valor passa de cada marca. */
function stepSection(e: ThemeElement): Section[] {
  if (sensorDef(e.sensor).textOnly) return [];
  const unit = measureOf(e.sensor).native;
  return [{ title: 'Cor conforme o valor', fields: [{ key: 'COLOR_STEPS', label: `Faixas (${unit})`, kind: 'steps', unit }] }];
}
const LOOK = [
  sel('FIT', 'Encaixe', 'cover', { cover: 'Preencher (corta sobras)', contain: 'Caber inteira', fill: 'Esticar' }),
  n('OPACITY', 'Opacidade (%)', 100, 0, 100), n('RADIUS', 'Cantos arredondados', 0, 0), n('ROTATION', 'Rotação (graus)', 0, -360, 360),
];

/** Cada efeito tem a própria chave de ligar; as quantidades só aparecem com ele ligado. */
function paintEffects(e: ThemeElement): Section[] {
  const on = (k: string) => e.props[k] === true, line = e.type === 'LINE_GRAPH';
  return [
    { title: 'Degradê', fields: [b('GRADIENT', 'Usar degradê'), ...(on('GRADIENT') ? [
      slide('GRADIENT_AMOUNT', 'Quantidade', FX.GRADIENT_AMOUNT, FX_MAX.amount, '%'), c('GRADIENT_COLOR', 'Segunda cor', FX.GRADIENT_COLOR),
      sel('GRADIENT_DIRECTION', 'Direção', FX.GRADIENT_DIRECTION, line ? { along: 'Da esquerda para a direita', across: 'De baixo para cima' } : { along: 'Ao longo da barra', across: 'De lado a lado' }),
      ...((e.props['GRADIENT_DIRECTION'] ?? FX.GRADIENT_DIRECTION) === 'along' && !line ? [sel('GRADIENT_END', 'Termina', FX.GRADIENT_END, { bar: 'No fim da barra', fill: 'No valor atual' })] : []),
    ] : [])] },
    { title: 'Brilho', fields: [b('GLOW', 'Usar brilho'), ...(on('GLOW') ? [
      slide('GLOW_AMOUNT', 'Quantidade', FX.GLOW_AMOUNT, FX_MAX.amount, '%'), slide('GLOW_SIZE', 'Alcance', FX.GLOW_SIZE, FX_MAX.glow, ' px', 1),
      b('GLOW_SAME_COLOR', line ? 'Mesma cor da linha' : 'Mesma cor da barra', FX.GLOW_SAME_COLOR), ...(e.props['GLOW_SAME_COLOR'] === false ? [c('GLOW_COLOR', 'Cor do brilho', FX.GLOW_COLOR)] : []),
    ] : [])] },
  ];
}
function textEffects(e: ThemeElement): Section[] {
  return [
    { title: 'Sombra do texto', fields: [b('SHADOW', 'Usar sombra'), ...(e.props['SHADOW'] === true ? [
      slide('SHADOW_AMOUNT', 'Quantidade', FX.SHADOW_AMOUNT, FX_MAX.amount, '%'), slide('SHADOW_BLUR', 'Suavidade', FX.SHADOW_BLUR, FX_MAX.blur, ' px'),
      slide('SHADOW_X', 'Para o lado', FX.SHADOW_X, FX_MAX.offset, ' px', -FX_MAX.offset), slide('SHADOW_Y', 'Para baixo', FX.SHADOW_Y, FX_MAX.offset, ' px', -FX_MAX.offset), c('SHADOW_COLOR', 'Cor da sombra', FX.SHADOW_COLOR),
    ] : [])] },
    { title: 'Contorno do texto', fields: [b('TEXT_OUTLINE', 'Usar contorno'), ...(e.props['TEXT_OUTLINE'] === true ? [
      slide('TEXT_OUTLINE_WIDTH', 'Espessura', FX.TEXT_OUTLINE_WIDTH, FX_MAX.outline, ' px', 1), c('TEXT_OUTLINE_COLOR', 'Cor do contorno', FX.TEXT_OUTLINE_COLOR),
    ] : [])] },
  ];
}

export function sectionsOf(e: ThemeElement): Section[] {
  const market = !!parseMarket(e.sensor), trend = market ? TREND : [];
  const out: Section[] = [], RANGE = range(measureOf(e.sensor).native);
  switch (e.type) {
    case 'STATIC_TEXT': out.push({ title: 'Texto', fields: [{ key: 'TEXT', label: 'Conteúdo', kind: 'lines' }, ...FONT] }, { title: 'Alinhamento', fields: ALIGN }); break;
    case 'TEXT': {
      const f: Field[] = [...FONT];
      if (e.sensor.startsWith('DATE.')) f.push({ key: 'FORMAT', label: 'Formato', kind: 'text', def: 'medium' });
      const v = valueFields(e);
      if (!sensorDef(e.sensor).textOnly) v.push(n('MIN_SIZE', 'Mínimo de caracteres', sensorDef(e.sensor).minSize, 0, 40));
      if (v.length) out.push({ title: 'Valor', fields: v });
      out.push({ title: 'Texto', fields: [...f, ...trend] }, ...stepSection(e), { title: 'Alinhamento', fields: ALIGN });
      break;
    }
    case 'GRAPH': out.push({ title: 'Barra', fields: [...SIZE, c('BAR_COLOR', 'Cor da barra'), b('BAR_OUTLINE', 'Contorno'), b('REVERSE_DIRECTION', 'Sentido contrário'), ...RANGE, ...trend] }, ...stepSection(e)); break;
    case 'RADIAL': out.push(
      { title: 'Medidor', fields: [n('RADIUS', 'Raio', undefined, 1), n('WIDTH', 'Espessura', undefined, 1), c('BAR_COLOR', 'Cor da barra'), b('DRAW_BAR_BACKGROUND', 'Mostrar trilho'), c('BAR_BACKGROUND_COLOR', 'Cor do trilho'), ...RANGE, ...trend] },
      ...stepSection(e),
      { title: 'Arco', fields: [n('ANGLE_START', 'Ângulo inicial', 0, 0, 360), n('ANGLE_END', 'Ângulo final', 360, 0, 360), n('ANGLE_STEPS', 'Divisões', 1, 1, 360), n('ANGLE_SEP', 'Espaço entre divisões', 0, 0, 90), b('CLOCKWISE', 'Sentido horário'), sel('BAR_DECORATION', 'Pontas', '', { '': 'Retas', Ellipse: 'Arredondadas' })] },
      { title: 'Texto no centro', fields: [b('SHOW_TEXT', 'Mostrar texto'), ...valueFields(e), ...FONT] }); break;
    case 'LINE_GRAPH': out.push(
      { title: 'Gráfico', fields: [...SIZE, c('LINE_COLOR', 'Cor da linha'), n('LINE_WIDTH', 'Espessura', 2, 1, 40), n('HISTORY_SIZE', 'Leituras guardadas', 10, 2, 1000), b('AUTOSCALE', 'Escala automática'), ...RANGE, ...trend] },
      ...stepSection(e),
      { title: 'Eixos', fields: [b('AXIS', 'Mostrar eixos'), c('AXIS_COLOR', 'Cor dos eixos'), { key: 'AXIS_FONT', label: 'Fonte', kind: 'font', def: 'roboto/Roboto-Black.ttf' }, n('AXIS_FONT_SIZE', 'Tamanho da fonte', 10, 1, 200)] }); break;
    case 'IMAGE': out.push({ title: 'Imagem', fields: [{ key: 'PATH', label: 'Arquivo', kind: 'file', files: /\.(png|jpe?g|webp|bmp)$/i, pick: 'image' }, ...SIZE, ...LOOK.map((f) => (f.key === 'FIT' ? { ...f, def: 'fill' } : f))] }); break;
    case 'GIF': out.push({ title: 'GIF', fields: [{ key: 'PATH', label: 'Arquivo', kind: 'file', files: /\.(gif|webp|a?png)$/i, pick: 'gif' }, ...SIZE, n('SPEED', 'Velocidade (%)', 100, 5, 500), ...LOOK] }); break;
    case 'VIDEO': out.push({ title: 'Vídeo', fields: [{ key: 'PATH', label: 'Arquivo', kind: 'file', files: /\.(mp4|webm|mkv|mov)$/i, pick: 'video' }, ...SIZE, ...LOOK] }); break;
    case 'COVER': out.push({ title: 'Capa da música', fields: [...SIZE, ...LOOK] }); break;
    case 'SHAPE': out.push({ title: 'Forma', fields: [sel('KIND', 'Forma', 'rect', { rect: 'Retângulo', ellipse: 'Elipse' }), ...SIZE, c('COLOR', 'Cor', '255, 255, 255'), n('OPACITY', 'Opacidade (%)', 100, 0, 100), n('RADIUS', 'Cantos arredondados', 0, 0), n('BORDER_WIDTH', 'Borda', 0, 0, 100), c('BORDER_COLOR', 'Cor da borda')] }); break;
  }
  if (['GRAPH', 'RADIAL', 'LINE_GRAPH'].includes(e.type)) out.push(...paintEffects(e));
  if (['TEXT', 'STATIC_TEXT'].includes(e.type) || (e.type === 'RADIAL' && e.props['SHOW_TEXT'])) out.push(...textEffects(e));
  return out;
}
/** "Mostrar sufixo (%)" e "Mostrar sufixo (°C)" são a mesma opção; já um mínimo em % e outro em °C, não. */
const plain = (f: Field) => (f.key === 'SHOW_UNIT' ? f.label.replace(/ \(.*\)$/, '') : f.label);
const least = (l: (number | undefined)[], pick: (...n: number[]) => number) => { const n = l.filter((x) => x !== undefined); return n.length ? pick(...n) : undefined; };
/** Só as opções que todos os itens escolhidos têm, com os limites que servem para todos. */
export function commonSections(els: ThemeElement[]): Section[] {
  if (els.length < 2) return els.flatMap(sectionsOf);
  const [first, ...rest] = els, others = rest.map((e) => sectionsOf(e).flatMap((s) => s.fields));
  return sectionsOf(first).map((s) => ({
    title: s.title,
    fields: s.fields.flatMap((f): Field[] => {
      const twins = others.map((l) => l.find((x) => x.key === f.key && x.kind === f.kind && plain(x) === plain(f)));
      if (twins.some((t) => !t)) return [];
      const all = [f, ...(twins as Field[])], options = f.options?.filter((o) => all.every((t) => t.options!.some((x) => x.value === o.value)));
      if (options && options.length < 2) return [];
      return [{
        ...f, options, label: all.every((t) => t.label === f.label) ? f.label : plain(f), def: all.every((t) => t.def === f.def) ? f.def : undefined,
        min: least(all.map((t) => t.min), Math.max), max: least(all.map((t) => t.max), Math.min),
      }];
    }),
  })).filter((s) => s.fields.length);
}
/** Itens que repõem o fundo antes de se desenhar. */
export const hasBackdrop = (e: ThemeElement) => ['TEXT', 'STATIC_TEXT', 'GRAPH', 'RADIAL', 'LINE_GRAPH'].includes(e.type);
