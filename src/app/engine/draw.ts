/** Desenho dos itens. As contas seguem o original, que usa a biblioteca Pillow; ver MECHANICS.md. */
import { effectsOf, NO_EFFECTS, textReach, type Effects, type Glow } from '@shared/effects';
import { fixed } from '@shared/pynum';
import type { Props } from '@shared/theme';
import { wrapText } from './wrap.ts';

export type Ctx = OffscreenCanvasRenderingContext2D;
export interface Box {
  x: number; y: number; w: number; h: number;
  /** Só em textos sem largura definida, o que o editor contorna e compara: as letras que se veem ou, com mínimo de caracteres, a caixa inteira desse mínimo. */
  ink?: Box;
}
export interface Scene {
  ctx: Ctx; width: number; height: number;
  font(path: string): string | null;
  image(file: string): ImageBitmap | null;
  /** Fundo dos itens some e eles são desenhados por cima do que já existe. */
  transparent: boolean;
  /** Em telas com ordem própria ou com efeitos, a imagem do fundo. O recorte dela atrás de cada item esconderia o que estiver no meio. */
  under?: string | null;
  /** false: a tela está com os efeitos visuais desligados. */
  effects?: boolean;
}
export const num = (v: unknown, d: number): number => { const n = Number(v ?? d); return Number.isFinite(n) ? n : d; };
export function css(c: unknown, d = '0, 0, 0'): string {
  if (Array.isArray(c)) return `rgb(${c.slice(0, 3).join(',')})`;
  const s = String(c ?? d).trim(), p = s.split(',').map((x) => x.trim());
  return p.length === 3 && p.every((x) => /^\d+$/.test(x)) ? `rgb(${p.join(',')})` : s;
}
const list = (v: unknown, n: number): number[] => {
  const a = Array.isArray(v) ? v : typeof v === 'string' ? v.split(',') : [];
  return Array.from({ length: n }, (_, i) => num(a[i], 0));
};

/** Repõe o fundo do pedaço que será desenhado: recorte da imagem de fundo ou cor lisa. */
function backdrop(s: Scene, p: Props, b: Box, fallback: string): void {
  if (p['TRANSPARENT'] ?? s.transparent) return;
  if (s.under && p['BACKGROUND_IMAGE'] === s.under) return;
  const { ctx } = s;
  if (p['BACKGROUND_IMAGE']) {
    const img = s.image(String(p['BACKGROUND_IMAGE']));
    if (!img) return;
    ctx.fillStyle = '#000';
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.drawImage(img, b.x, b.y, b.w, b.h, b.x, b.y, b.w, b.h);
  } else {
    ctx.fillStyle = css(p['BACKGROUND_COLOR'], fallback);
    ctx.fillRect(b.x, b.y, b.w, b.h);
  }
}
const effects = (s: Scene, p: Props): Effects => (s.effects === false ? NO_EFFECTS : effectsOf(p));
type Style = string | CanvasGradient;
const mix = (a: string, b: string, amount: number) => `color-mix(in srgb, ${b} ${Math.round(amount * 100)}%, ${a})`;
/** Brilho: o próprio desenho desfocado por baixo dele, com as mesmas cores. Acima da metade, uma segunda camada reforça. */
function halo(ctx: Ctx, g: Glow | null, b: Box, style: Style, draw: (style: Style) => void): void {
  if (!g) return;
  const pad = Math.ceil(g.size * 1.3) + 2, color = g.color === null ? style : css(g.color);
  ctx.save();
  // Desfocar só o pedaço que interessa.
  ctx.beginPath(); ctx.rect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2); ctx.clip();
  ctx.filter = `blur(${g.size / 2.5}px)`;
  for (const a of [Math.min(1, g.amount * 2), g.amount * 2 - 1]) if (a > 0) { ctx.globalAlpha = a; draw(color); }
  ctx.restore();
}
/** Letras com sombra e contorno, sempre por baixo do preenchimento para não afinar o texto. */
function lettering(ctx: Ctx, fx: Effects, color: string, draw: (stroke: boolean) => void): void {
  ctx.save();
  if (fx.outline) { ctx.lineWidth = fx.outline.width * 2; ctx.lineJoin = 'round'; ctx.strokeStyle = css(fx.outline.color); }
  if (fx.shadow) {
    // As letras são postas longe da tela e só a sombra delas cai no lugar.
    const far = 10000;
    ctx.save();
    ctx.globalAlpha = fx.shadow.amount;
    ctx.shadowColor = css(fx.shadow.color); ctx.shadowBlur = fx.shadow.blur; ctx.shadowOffsetX = far + fx.shadow.x; ctx.shadowOffsetY = fx.shadow.y;
    ctx.fillStyle = '#000';
    ctx.translate(-far, 0);
    draw(!!fx.outline);
    ctx.restore();
  }
  if (fx.outline) draw(true);
  ctx.fillStyle = color;
  draw(false);
  ctx.restore();
}
interface Ink { left: number; right: number; top: number; bottom: number; advance: number; asc: number; desc: number }
function ink(ctx: Ctx, text: string): Ink {
  const m = ctx.measureText(text);
  return {
    // Como no Pillow, a caixa vai pelo menos do ponto de origem até o fim do avanço: espaços também contam.
    left: Math.min(0, Math.floor(-m.actualBoundingBoxLeft)), right: Math.ceil(Math.max(m.width, m.actualBoundingBoxRight)), top: Math.round(-m.actualBoundingBoxAscent),
    bottom: Math.round(m.actualBoundingBoxDescent), advance: m.width, asc: Math.round(m.fontBoundingBoxAscent), desc: Math.round(m.fontBoundingBoxDescent),
  };
}
/** Retângulo das letras desenhadas. Uma beirada quase transparente (menos de 1/4 de ponto) não conta. */
function visible(ctx: Ctx, lines: { t: string; x: number; y: number }[]): Box | undefined {
  let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity;
  for (const q of lines) {
    const word = q.t.trim();
    if (!word) continue;
    const m = ctx.measureText(word), x = q.x + ctx.measureText(q.t.slice(0, q.t.indexOf(word))).width;
    l = Math.min(l, x - m.actualBoundingBoxLeft); r = Math.max(r, x + m.actualBoundingBoxRight);
    t = Math.min(t, q.y - m.actualBoundingBoxAscent); b = Math.max(b, q.y + m.actualBoundingBoxDescent);
  }
  if (l === Infinity) return undefined;
  const x = Math.floor(l + 0.25), y = Math.floor(t + 0.25);
  return { x, y, w: Math.max(1, Math.ceil(r - 0.25) - x), h: Math.max(1, Math.ceil(b - 0.25) - y) };
}
function setFont(s: Scene, path: string, size: number): boolean {
  const f = s.font(path);
  if (!f) return false;
  s.ctx.font = `${size}px "${f}"`;
  s.ctx.textBaseline = 'alphabetic';
  s.ctx.textAlign = 'left';
  return true;
}

/** Âncora de duas letras. Horizontal: l, m, r. Vertical: a (linha alta), t (topo da tinta), m, s (linha de base), b, d. */
export function drawText(s: Scene, p: Props, text: string, color?: string, cell?: string, cut = false): Box | null {
  const size = num(p['FONT_SIZE'], 10);
  if (!text || !setFont(s, String(p['FONT'] ?? 'roboto-mono/RobotoMono-Regular.ttf'), size)) return null;
  const { ctx } = s;
  const anchor = String(p['ANCHOR'] ?? 'lt'), h0 = anchor[0], v0 = anchor[1] ?? 't';
  let x = num(p['X'], 0), y = num(p['Y'], 0);
  const width = num(p['WIDTH'], 0), height = num(p['HEIGHT'], 0) || (width > 0 ? size : 0);
  if (cut && width > 0) text = wrapText(text, width, 1, (t) => ctx.measureText(t).width)[0] ?? text;
  const lines = text.split('\n').map((t) => ({ t, m: ink(ctx, t) }));
  const first = lines[0].m, lineHeight = first.asc + first.desc;
  const wide = Math.max(...lines.map((l) => l.m.advance));

  const fixed = width > 0 && height > 0;
  const slot: Box = { x, y, w: width, h: height };
  if (fixed) {
    if (h0 === 'm') x = Math.trunc(x + width / 2); else if (h0 === 'r') x += width;
    if (v0 === 'm') y = Math.trunc(y + height / 2); else if (v0 === 'b') y += height;
  }
  const extra = (lines.length - 1) * lineHeight;
  const base = v0 === 't' ? y - first.top : v0 === 'a' ? y + first.asc : v0 === 'm' ? y + Math.round((first.asc - first.desc) / 2) - extra / 2
    : v0 === 'b' ? y - lines[lines.length - 1].m.bottom - extra : v0 === 'd' ? y - first.desc - extra : y;
  const align = String(p['ALIGN'] ?? 'left');
  const x0 = h0 === 'm' ? x - wide / 2 : h0 === 'r' ? x - wide : x;
  const at = lines.map((l) => x0 + (align === 'center' ? (wide - l.m.advance) / 2 : align === 'right' ? wide - l.m.advance : 0));

  let box = slot;
  if (!fixed) {
    const l = Math.floor(Math.min(...lines.map((q, i) => at[i] + q.m.left))), r = Math.ceil(Math.max(...lines.map((q, i) => at[i] + q.m.right)));
    const t = Math.floor(base + first.top), b = Math.ceil(base + extra + lines[lines.length - 1].m.bottom);
    box = { x: l, y: t, w: Math.max(1, r - l), h: Math.max(1, b - t) };
  }
  const put = lines.map((l, i) => ({ t: l.t, x: Math.round(at[i]), y: Math.round(base + i * lineHeight) }));
  const letters = visible(ctx, put);
  let seen = visible(ctx, cell ? [...put, { ...put[0], t: cell }] : put);
  if (cell && seen) {
    // Largura do mínimo de caracteres, presa no ponto de apoio: ela só cresce se o valor passar do mínimo.
    const w = Math.max(wide, ctx.measureText(cell).width), left = Math.round(h0 === 'm' ? x - w / 2 : h0 === 'r' ? x - w : x);
    seen = { ...seen, x: left, w: Math.max(1, Math.round(left + w) - left) };
  }
  // Com largura definida, a área reservada é a medida do item.
  if (!fixed) box.ink = seen;
  const fx = effects(s, p), reach = textReach(fx);
  ctx.save();
  if (!(p['TRANSPARENT'] ?? s.transparent)) { ctx.beginPath(); ctx.rect(box.x - reach, box.y - reach, box.w + reach * 2, box.h + reach * 2); ctx.clip(); }
  // Com casas decimais (que o original não tem) a caixa cresce: a parte vazia dela não pode apagar o vizinho.
  const from = cell && letters && p['DECIMALS'] !== undefined ? Math.max(box.x, letters.x) : box.x;
  backdrop(s, p, { ...box, x: from, w: box.x + box.w - from }, '255, 255, 255');
  lettering(ctx, fx, color ?? css(p['FONT_COLOR']), (stroke) => put.forEach((l) => (stroke ? ctx.strokeText(l.t, l.x, l.y) : ctx.fillText(l.t, l.x, l.y))));
  ctx.restore();
  return box;
}

const outline = (ctx: Ctx, x: number, y: number, w: number, h: number) => {
  ctx.fillRect(x, y, w, 1); ctx.fillRect(x, y + h - 1, w, 1); ctx.fillRect(x, y, 1, h); ctx.fillRect(x + w - 1, y, 1, h);
};
export function drawBar(s: Scene, p: Props, raw: number, color?: string): Box {
  const { ctx } = s;
  const b: Box = { x: num(p['X'], 0), y: num(p['Y'], 0), w: num(p['WIDTH'], 0), h: num(p['HEIGHT'], 0) };
  const min = num(p['MIN_VALUE'], 0), max = num(p['MAX_VALUE'], 100);
  const k = max > min ? (Math.min(max, Math.max(min, raw)) - min) / (max - min) : 0;
  backdrop(s, p, b, '255, 255, 255');
  const fx = effects(s, p), base = color ?? css(p['BAR_COLOR']);
  const wide = b.w > b.h, reverse = p['REVERSE_DIRECTION'] === true;
  const size = wide ? b.w : b.h;
  // O original desenha do ponto 0 até o "preenchido", os dois inclusos: sobra sempre pelo menos 1 ponto.
  const fill = Math.max(0, k * size - 1);
  const from = wide === reverse ? Math.trunc(size - 1 - fill) : 0, to = wide === reverse ? size - 1 : Math.trunc(fill);
  const full: Box = wide ? { x: b.x + from, y: b.y, w: to - from + 1, h: b.h } : { x: b.x, y: b.y + from, w: b.w, h: to - from + 1 };
  let style: Style = base;
  if (fx.gradient) {
    const g = fx.gradient, area = g.fill ? full : b, end = mix(base, css(g.color), g.amount);
    // Ao longo, começa sempre no zero da barra; de lado a lado, em cima ou na esquerda.
    const line = wide === g.across ? [0, 0, 0, 1] : [0, 0, 1, 0], flip = !g.across && wide === reverse;
    const [x0, y0, x1, y1] = flip ? [line[2], line[3], 0, 0] : line;
    style = ctx.createLinearGradient(area.x + x0 * area.w, area.y + y0 * area.h, area.x + x1 * area.w, area.y + y1 * area.h);
    style.addColorStop(0, base); style.addColorStop(1, end);
  }
  const paint = (c: Style) => { ctx.fillStyle = c; ctx.fillRect(full.x, full.y, full.w, full.h); };
  halo(ctx, fx.glow, full, style, paint);
  paint(style);
  ctx.fillStyle = base;
  if (p['BAR_OUTLINE']) outline(ctx, b.x, b.y, b.w, b.h);
  return b;
}

export function drawRadial(s: Scene, p: Props, raw: number, text: string, colors: { bar?: string; text?: string } = {}): Box {
  const { ctx } = s;
  const xc = num(p['X'], 0), yc = num(p['Y'], 0), radius = Math.max(1, num(p['RADIUS'], 1)), thick = Math.min(radius, Math.max(1, num(p['WIDTH'], 1)));
  const min = num(p['MIN_VALUE'], 0), max = num(p['MAX_VALUE'], 100);
  const pct = max > min ? (Math.min(max, Math.max(min, raw)) - min) / (max - min) : 0;
  const clockwise = p['CLOCKWISE'] === true, sep = num(p['ANGLE_SEP'], 0), steps = Math.max(1, Math.trunc(num(p['ANGLE_STEPS'], 1)));
  let a = num(p['ANGLE_START'], 0), e = num(p['ANGLE_END'], 360);
  const mod = (v: number) => ((v % 361) + 361) % 361;
  if (mod(a) === mod(e)) { if (clockwise) a += 0.1; else e += 0.1; }
  a = mod(a); e = mod(e);

  const [bx, by, bx2, by2] = list(p['CUSTOM_BBOX'], 4), custom = !!(bx || by || bx2 || by2);
  const full: Box = { x: xc - radius, y: yc - radius, w: 2 * radius, h: 2 * radius };
  const box = custom ? { x: full.x + bx, y: full.y + by, w: bx2 - bx, h: by2 - by } : full;
  const fx = effects(s, p);
  const inside = () => { ctx.save(); ctx.beginPath(); ctx.rect(box.x, box.y, box.w, box.h); ctx.clip(); };
  inside();
  backdrop(s, p, box, '0, 0, 0');

  const bar = colors.bar ?? css(p['BAR_COLOR']), track = css(p['BAR_BACKGROUND_COLOR']);
  const arc = (from: number, to: number, color: Style) => {
    if (to <= from) return;
    ctx.beginPath();
    ctx.arc(xc, yc, radius - thick / 2, (from * Math.PI) / 180, (Math.min(to, from + 360) * Math.PI) / 180);
    ctx.strokeStyle = color; ctx.lineWidth = thick; ctx.lineCap = 'butt';
    ctx.stroke();
  };
  const cap = (angle: number, color: Style) => {
    // A bolinha do original tem centro em ponto inteiro e é 2 pontos mais baixa do que larga.
    const t = (angle * Math.PI) / 180, at = (v: number) => Math.floor(v * (radius - thick / 2) + radius + 0.5);
    ctx.beginPath();
    ctx.ellipse(xc - radius + at(Math.cos(t)) + 0.5, yc - radius + at(Math.sin(t)) - 0.5, (thick + 1) / 2, Math.max(0.5, (thick - 1) / 2), 0, 0, 7);
    ctx.fillStyle = color;
    ctx.fill();
  };
  const span = clockwise ? (e < a ? 360 - a + e : e - a) : e < a ? a - e : 360 - e + a;
  const dir = clockwise ? 1 : -1;
  const piece = (from: number, to: number, color: Style) => (clockwise ? arc(a + from, a + to, color) : arc(a - to, a - from, color));
  let style: Style = bar, tip: Style = bar;
  if (fx.gradient) {
    const g = fx.gradient, end = mix(bar, css(g.color), g.amount), long = Math.min(360, g.fill ? pct * span : span);
    if (g.across) {
      style = tip = ctx.createRadialGradient(xc, yc, Math.max(0, radius - thick), xc, yc, radius);
      style.addColorStop(0, bar); style.addColorStop(1, end);
    } else if (long > 0) {
      const share = long / 360, first = clockwise ? bar : end, last = clockwise ? end : bar;
      style = ctx.createConicGradient(((clockwise ? a : a - long) * Math.PI) / 180, xc, yc);
      style.addColorStop(0, first); style.addColorStop(share, last);
      // A virada de volta à primeira cor fica escondida no meio do trecho sem barra.
      if (share < 1) { style.addColorStop((1 + share) / 2, last); style.addColorStop((1 + share) / 2, first); style.addColorStop(1, first); }
      tip = mix(bar, css(g.color), g.amount * (g.fill ? 1 : pct));
    }
  }
  const round = p['BAR_DECORATION'] === 'Ellipse';
  const value = (c: Style, start: Style, stop: Style) => {
    if (round) { cap(a, start); cap(a + dir * pct * span, stop); }
    if (sep === 0) piece(0, pct * span, c);
    else {
      const step = span / steps, whole = Math.trunc((a + dir * pct * span - a) / (dir * step));
      for (let i = 0; i < whole; i++) piece(i * step, (i + 1) * step - sep, c);
      piece(whole * step, pct * span, c);
    }
  };
  if (fx.glow) {
    // O brilho passa da caixa do medidor.
    ctx.restore();
    const own = fx.glow.color === null;
    halo(ctx, fx.glow, full, style, (c) => value(c, own ? (fx.gradient?.across ? style : bar) : c, own ? tip : c));
    inside();
  }
  if (p['DRAW_BAR_BACKGROUND']) piece(0, span, track);
  if (round) cap(e, track);
  value(style, fx.gradient?.across ? style : bar, tip);
  if (text && setFont(s, String(p['FONT'] ?? 'roboto-mono/RobotoMono-Regular.ttf'), num(p['FONT_SIZE'], 10))) {
    const [ox, oy] = list(p['TEXT_OFFSET'], 2), m = ink(ctx, text);
    const x = Math.round(xc - (m.right - m.left) / 2 + ox), y = Math.round(yc - m.top - (m.bottom - m.top) / 2 + oy);
    lettering(ctx, fx, colors.text ?? css(p['FONT_COLOR']), (stroke) => (stroke ? ctx.strokeText(text, x, y) : ctx.fillText(text, x, y)));
  }
  ctx.restore();
  return box;
}

export function drawLine(s: Scene, p: Props, values: number[], o: { color?: string; fit?: boolean } = {}): Box {
  const { ctx } = s;
  const b: Box = { x: num(p['X'], 0), y: num(p['Y'], 0), w: num(p['WIDTH'], 1), h: num(p['HEIGHT'], 1) };
  let min = num(p['MIN_VALUE'], 0), max = num(p['MAX_VALUE'], 100);
  const good = values.filter((v) => Number.isFinite(v));
  if (good.length && (o.fit || p['AUTOSCALE'])) {
    const lo = Math.min(...good), hi = Math.max(...good);
    if (o.fit) { const pad = (hi - lo) * 0.08 || Math.abs(hi) * 0.01 || 1; min = lo - pad; max = hi + pad; }
    else if (lo !== max && hi !== min) { min = Math.max(lo - 5, min); max = Math.min(hi + 5, max); }
  }
  const inside = () => { ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip(); };
  inside();
  backdrop(s, p, b, '0, 0, 0');
  const line = o.color ?? css(p['LINE_COLOR']), step = b.w / Math.max(1, values.length), k = max !== min ? b.h / (max - min) : 0;
  // Os pontos válidos começam sempre na esquerda, mesmo quando ainda faltam leituras.
  const path = new Path2D();
  good.forEach((v, i) => {
    const x = b.x + i * step, y = b.y + b.h - (Math.min(max, Math.max(min, v)) - min) * k;
    if (i) path.lineTo(x, y); else path.moveTo(x, y);
  });
  const fx = effects(s, p);
  let style: Style = line;
  if (fx.gradient) {
    const g = fx.gradient;
    style = g.across ? ctx.createLinearGradient(0, b.y + b.h, 0, b.y) : ctx.createLinearGradient(b.x, 0, b.x + (g.fill ? Math.max(1, (good.length - 1) * step) : b.w), 0);
    style.addColorStop(0, line); style.addColorStop(1, mix(line, css(g.color), g.amount));
  }
  const trace = (c: Style) => { ctx.lineWidth = num(p['LINE_WIDTH'], 2); ctx.lineJoin = 'round'; ctx.strokeStyle = c; ctx.stroke(path); };
  if (good.length > 1) {
    // O brilho passa da caixa do gráfico.
    if (fx.glow) { ctx.restore(); halo(ctx, fx.glow, b, style, trace); inside(); }
    trace(style);
  }
  if (p['AXIS']) {
    const axis = p['AXIS_COLOR'] === undefined ? line : css(p['AXIS_COLOR']);
    ctx.fillStyle = axis;
    ctx.fillRect(b.x, b.y + b.h - 1, b.w, 1);
    ctx.fillRect(b.x, b.y, 1, b.h);
    ctx.fillRect(b.x, b.y, 2, 1);
    if (setFont(s, String(p['AXIS_FONT'] ?? 'roboto/Roboto-Black.ttf'), num(p['AXIS_FONT_SIZE'], 10))) {
      const top = fixed(max, 0), low = fixed(min, 0), mt = ink(ctx, top), ml = ink(ctx, low);
      ctx.fillText(top, b.x + 2, b.y - mt.top);
      ctx.fillText(low, b.x + b.w - 1 - ml.right, b.y + b.h - 2 - ml.bottom);
    }
  }
  ctx.restore();
  return b;
}

/** Imagem, quadro de GIF ou vídeo. FIT: fill (estica), contain (cabe inteira) ou cover (preenche cortando). */
export function drawPicture(s: Scene, p: Props, src: CanvasImageSource, sw: number, sh: number): Box {
  const { ctx } = s;
  const w = num(p['WIDTH'], 0), h = num(p['HEIGHT'], 0), sized = w > 0 && h > 0;
  const b: Box = { x: num(p['X'], 0), y: num(p['Y'], 0), w: sized ? w : sw, h: sized ? h : sh };
  const fit = String(p['FIT'] ?? 'fill'), radius = num(p['RADIUS'], 0), turn = num(p['ROTATION'], 0);
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, num(p['OPACITY'], 100) / 100));
  ctx.imageSmoothingQuality = 'high';
  if (turn) { ctx.translate(b.x + b.w / 2, b.y + b.h / 2); ctx.rotate((turn * Math.PI) / 180); ctx.translate(-b.x - b.w / 2, -b.y - b.h / 2); }
  if (radius || fit === 'cover') { ctx.beginPath(); ctx.roundRect(b.x, b.y, b.w, b.h, radius); ctx.clip(); }
  if (fit === 'fill') ctx.drawImage(src, b.x, b.y, b.w, b.h);
  else {
    const k = fit === 'cover' ? Math.max(b.w / sw, b.h / sh) : Math.min(b.w / sw, b.h / sh);
    ctx.drawImage(src, b.x + (b.w - sw * k) / 2, b.y + (b.h - sh * k) / 2, sw * k, sh * k);
  }
  ctx.restore();
  return b;
}
export function drawShape(s: Scene, p: Props): Box {
  const { ctx } = s;
  const b: Box = { x: num(p['X'], 0), y: num(p['Y'], 0), w: num(p['WIDTH'], 10), h: num(p['HEIGHT'], 10) };
  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0, num(p['OPACITY'], 100) / 100));
  ctx.beginPath();
  if (p['KIND'] === 'ellipse') ctx.ellipse(b.x + b.w / 2, b.y + b.h / 2, b.w / 2, b.h / 2, 0, 0, 7);
  else ctx.roundRect(b.x, b.y, b.w, b.h, num(p['RADIUS'], 0));
  ctx.fillStyle = css(p['COLOR'], '255, 255, 255');
  ctx.fill();
  const border = num(p['BORDER_WIDTH'], 0);
  if (border) { ctx.clip(); ctx.strokeStyle = css(p['BORDER_COLOR']); ctx.lineWidth = border * 2; ctx.stroke(); }
  ctx.restore();
  return b;
}
/** Lugar da capa enquanto nada toca: um quadro escuro com uma nota. */
export function drawNoCover(s: Scene, p: Props): Box {
  const { ctx } = s, b = drawShape(s, { ...p, KIND: 'rect', COLOR: '44, 48, 58' }), u = Math.min(b.w, b.h) / 10, x = b.x + b.w / 2, y = b.y + b.h / 2;
  ctx.save();
  ctx.fillStyle = 'rgb(140,148,165)';
  ctx.beginPath();
  ctx.ellipse(x - u, y + u * 1.6, u, u * 0.75, 0, 0, 7);
  ctx.rect(x - u * 0.35, y - u * 2.2, u * 0.35, u * 3.8);
  ctx.rect(x - u * 0.35, y - u * 2.2, u * 1.9, u * 0.8);
  ctx.fill();
  ctx.restore();
  return b;
}
