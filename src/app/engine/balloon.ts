/** Os balões desenhados por cima da tela que estiver no display. Um desenho por layout; a lista deles está em shared/multimedia.ts. */
import { clock, type Balloon, type Kind, layoutOf, type Popup, positionAt } from '@shared/multimedia';
import { css, type Ctx } from './draw.ts';
import { wrapText } from './wrap.ts';

export interface BalloonBox { x: number; y: number; w: number; h: number }
type Brush = Omit<Ctx, 'canvas'> & { canvas: CanvasImageSource };
type Row = { t: string; size: number; bold?: boolean; color?: string; dim?: boolean };
type Align = 'left' | 'center' | 'right';

/** Onde o balão fica: encostado no canto, na borda ou no meio, sem sair da tela. */
export function balloonPlace(place: Balloon['place'], margin: number, w: number, h: number, sw: number, sh: number): BalloonBox {
  const m = Math.max(0, Math.min(margin, (sw - w) / 2)), n = Math.max(0, Math.min(margin, (sh - h) / 2));
  return {
    x: Math.round(place[1] === 'l' ? m : place[1] === 'r' ? sw - w - m : (sw - w) / 2),
    y: Math.round(place[0] === 't' ? n : place[0] === 'b' ? sh - h - n : (sh - h) / 2), w, h,
  };
}

/** O que os desenhos têm em comum. */
class Pen {
  readonly bg: string; readonly fg: string; readonly hi: string;
  /** Largura pedida e folga de dentro. */
  readonly w: number; readonly pad: number;
  readonly ctx: Brush; readonly sw: number; readonly sh: number; readonly o: Balloon; readonly n: Popup;
  private readonly family: string;
  readonly cover: ImageBitmap | null;
  readonly now: number;
  constructor(ctx: Brush, sw: number, sh: number, o: Balloon, n: Popup, family: string, cover: ImageBitmap | null, now: number) {
    this.ctx = ctx; this.sw = sw; this.sh = sh; this.o = o; this.n = n; this.family = family; this.cover = cover; this.now = now;
    this.bg = css(o.background); this.fg = css(o.color); this.hi = css(o.accent);
    this.w = Math.round(sw * Math.max(10, Math.min(100, o.width)) / 100);
    this.pad = Math.max(6, Math.round(o.titleSize * 0.6));
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
  }
  font(size: number, bold = false): void { this.ctx.font = `${bold ? '600 ' : ''}${size}px "${this.family}", "Noto Sans", sans-serif`; }
  measure(t: string, size: number, bold = false): number { this.font(size, bold); return this.ctx.measureText(t).width; }
  wrap(t: string, size: number, bold: boolean, w: number, lines: number): string[] { this.font(size, bold); return wrapText(t, w, lines, (x) => this.ctx.measureText(x).width); }
  /** Um texto quebrado em linhas prontas para `rows`. */
  block(t: string, size: number, w: number, lines: number, more: Partial<Row> = {}): Row[] { return t ? this.wrap(t, size, !!more.bold, w, lines).map((x) => ({ t: x, size, ...more })) : []; }
  high(rows: Row[]): number { return rows.reduce((a, r) => a + Math.round(r.size * 1.3), 0); }
  rows(rows: Row[], x: number, top: number, align: Align = 'left', stroke = false): void {
    let y = top;
    for (const r of rows) { const step = Math.round(r.size * 1.3); this.text(r, x, y + step / 2, align, stroke); y += step; }
  }
  text(r: Row, x: number, y: number, align: Align = 'left', stroke = false): void {
    const { ctx } = this;
    this.font(r.size, r.bold);
    ctx.textAlign = align;
    if (stroke) { ctx.strokeStyle = this.bg; ctx.lineWidth = Math.max(3, r.size / 5); ctx.strokeText(r.t, Math.round(x), Math.round(y)); }
    ctx.fillStyle = r.color ?? this.fg;
    ctx.globalAlpha = r.dim ? 0.7 : 1;
    ctx.fillText(r.t, Math.round(x), Math.round(y));
    ctx.globalAlpha = 1;
  }
  place(w: number, h: number, margin = this.o.margin): BalloonBox { return balloonPlace(this.o.place, margin, Math.min(this.sw, Math.round(w)), Math.min(this.sh, Math.round(h)), this.sw, this.sh); }
  path(x: number, y: number, w: number, h: number, r: number): void { this.ctx.beginPath(); this.ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2))); }
  /** O fundo. O resto do desenho fica preso dentro dele. */
  panel(b: BalloonBox, radius = this.o.radius): BalloonBox {
    this.path(b.x, b.y, b.w, b.h, radius);
    this.veil();
    this.ctx.clip();
    return b;
  }
  veil(): void { const { ctx } = this; ctx.globalAlpha = Math.max(0, Math.min(1, this.o.opacity / 100)); ctx.fillStyle = this.bg; ctx.fill(); ctx.globalAlpha = 1; }
  /** Fundo de janela do sistema: o que está atrás aparece desfocado, com um fio claro em volta. */
  glass(b: BalloonBox): BalloonBox {
    const { ctx } = this, r = this.o.radius, m = Math.max(4, Math.round(Math.min(this.sw, this.sh) / 32));
    if (this.o.opacity < 100) {
      ctx.save();
      this.path(b.x, b.y, b.w, b.h, r);
      ctx.clip();
      ctx.filter = `blur(${m}px)`;
      const x = Math.max(0, b.x - 2 * m), y = Math.max(0, b.y - 2 * m), w = Math.min(this.sw, b.x + b.w + 2 * m) - x, h = Math.min(this.sh, b.y + b.h + 2 * m) - y;
      ctx.drawImage(ctx.canvas, x, y, w, h, x, y, w, h);
      ctx.restore();
    }
    this.panel(b);
    this.path(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, r);
    ctx.globalAlpha = 0.18; ctx.strokeStyle = this.fg; ctx.lineWidth = 1; ctx.stroke(); ctx.globalAlpha = 1;
    return b;
  }
  /** Ícone do programa: um quadrado com a primeira letra do nome. */
  badge(x: number, y: number, s: number, r: number, name: string): void {
    this.path(x, y, s, s, r);
    this.ctx.fillStyle = this.hi;
    this.ctx.fill();
    this.text({ t: [...name.trim()][0]?.toUpperCase() ?? '!', size: Math.round(s * 0.58), bold: true, color: this.bg }, x + s / 2, y + s / 2 + s * 0.03, 'center');
  }
  /** Voltar, tocar ou pausar, avançar. `s` é a altura dos botões. */
  controls(cx: number, cy: number, s: number): void {
    const { ctx } = this, h = s / 2, far = s * 2.6;
    const arrow = (x: number, d: number, k: number) => { ctx.beginPath(); ctx.moveTo(x - d * h * k, cy - h * k); ctx.lineTo(x + d * h * k, cy); ctx.lineTo(x - d * h * k, cy + h * k); ctx.fill(); };
    ctx.fillStyle = this.fg;
    if (this.n.music?.status === 'playing') { ctx.fillRect(Math.round(cx - s * 0.36), Math.round(cy - h), Math.round(s * 0.26), Math.round(s)); ctx.fillRect(Math.round(cx + s * 0.1), Math.round(cy - h), Math.round(s * 0.26), Math.round(s)); }
    else arrow(cx + s * 0.06, 1, 1);
    for (const d of [-1, 1]) { arrow(cx + d * far, d, 0.72); ctx.fillRect(Math.round(cx + d * (far + h * 0.9) - s * 0.06), Math.round(cy - h * 0.72), Math.max(2, Math.round(s * 0.12)), Math.round(s * 0.72)); }
  }
  /** Barra de progresso ou de volume. */
  bar(x: number, y: number, w: number, h: number, k: number, color = this.hi): void {
    const { ctx } = this;
    this.path(x, y, w, h, h / 2);
    ctx.globalAlpha = 0.22; ctx.fillStyle = this.fg; ctx.fill(); ctx.globalAlpha = 1;
    if (k <= 0) return;
    this.path(x, y, Math.max(h, w * Math.min(1, k)), h, h / 2);
    ctx.fillStyle = color; ctx.fill();
  }
  fill(img: ImageBitmap, x: number, y: number, w: number, h: number): void {
    const k = Math.max(w / img.width, h / img.height);
    this.ctx.drawImage(img, x + (w - img.width * k) / 2, y + (h - img.height * k) / 2, img.width * k, img.height * k);
  }
  /** A capa da música ou, sem ela, uma nota sobre as cores do tema. */
  art(x: number, y: number, s: number, r: number): void {
    const { ctx } = this;
    ctx.save();
    this.path(x, y, s, s, r);
    ctx.clip();
    if (this.cover) this.fill(this.cover, x, y, s, s);
    else {
      ctx.fillStyle = this.hi; ctx.fillRect(x, y, s, s);
      ctx.globalAlpha = 0.45; ctx.fillStyle = this.bg; ctx.beginPath(); ctx.moveTo(x + s, y); ctx.lineTo(x + s, y + s); ctx.lineTo(x, y + s); ctx.fill(); ctx.globalAlpha = 1;
      const u = s / 11, cx = x + s / 2 - u * 0.3, cy = y + s / 2;
      ctx.fillStyle = this.fg;
      ctx.beginPath();
      ctx.ellipse(cx - u * 1.1, cy + u * 2.1, u * 1.15, u * 0.85, -0.3, 0, 7);
      ctx.ellipse(cx + u * 2, cy + u * 1.4, u * 1.15, u * 0.85, -0.3, 0, 7);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - u * 0.5, cy + u * 2); ctx.lineTo(cx - u * 0.5, cy - u * 2.1); ctx.lineTo(cx + u * 3.1, cy - u * 2.9); ctx.lineTo(cx + u * 3.1, cy + u * 1.4);
      ctx.lineTo(cx + u * 2.5, cy + u * 1.4); ctx.lineTo(cx + u * 2.5, cy - u * 1.5); ctx.lineTo(cx + u * 0.1, cy - u * 0.95); ctx.lineTo(cx + u * 0.1, cy + u * 2);
      ctx.fill();
    }
    ctx.restore();
  }
  /** Tempo, barra e duração. Nada quando o programa não informa a duração. */
  progress(x: number, y: number, w: number, color = this.hi): void {
    const m = this.n.music, size = this.small;
    if (!m?.length) return;
    const at = positionAt(m, this.now), side = this.measure(clock(m.length), size) + size * 0.7, h = Math.max(4, Math.round(size / 3)), mid = y + size * 0.65;
    this.text({ t: clock(at), size, dim: true }, x, mid);
    this.text({ t: clock(m.length), size, dim: true }, x + w, mid, 'right');
    this.bar(x + side, mid - h / 2, Math.max(10, w - 2 * side), h, at / m.length, color);
  }
  get small(): number { return Math.max(8, Math.round(this.o.textSize * 0.82)); }
  get timed(): boolean { return !!this.n.music?.length; }
  /** Alto-falante com até três ondas, ou um X quando está mudo. `s` é o lado do quadrado que ele ocupa. */
  speaker(cx: number, cy: number, s: number, color: string): void {
    const { ctx } = this, u = s / 10, x = cx - s / 2, k = this.level;
    ctx.fillStyle = ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.moveTo(x + u * 0.4, cy - u * 1.6); ctx.lineTo(x + u * 2.2, cy - u * 1.6); ctx.lineTo(x + u * 4.8, cy - u * 3.9);
    ctx.lineTo(x + u * 4.8, cy + u * 3.9); ctx.lineTo(x + u * 2.2, cy + u * 1.6); ctx.lineTo(x + u * 0.4, cy + u * 1.6);
    ctx.closePath(); ctx.fill();
    ctx.lineWidth = Math.max(1.5, u * 0.95);
    ctx.lineCap = 'round';
    if (this.n.muted) { ctx.beginPath(); ctx.moveTo(x + u * 6.3, cy - u * 1.6); ctx.lineTo(x + u * 9.5, cy + u * 1.6); ctx.moveTo(x + u * 9.5, cy - u * 1.6); ctx.lineTo(x + u * 6.3, cy + u * 1.6); ctx.stroke(); }
    else [0.01, 0.34, 0.67].forEach((from, i) => { if (k >= from) { ctx.beginPath(); ctx.arc(x + u * 4.6, cy, u * (1.7 + i * 1.65), -0.8, 0.8); ctx.stroke(); } });
    ctx.lineCap = 'butt';
  }
  get level(): number { return this.n.muted ? 0 : Math.max(0, Math.min(100, this.n.level ?? 0)) / 100; }
  get percent(): string { return this.n.muted ? 'Mudo' : `${Math.round(this.n.level ?? 0)}%`; }
  /** Barrinhas que dançam enquanto toca. */
  dance(x: number, y: number, s: number): void {
    const t = this.n.music?.status === 'playing' ? this.now / 260 : 0, n = 4, w = s / (n * 1.6);
    this.ctx.fillStyle = this.hi;
    for (let i = 0; i < n; i++) { const h = s * (0.35 + 0.6 * Math.abs(Math.sin(t * (1 + i * 0.27) + i * 1.9))); this.ctx.fillRect(Math.round(x + i * w * 1.6), Math.round(y + s - h), Math.max(2, Math.round(w)), Math.round(h)); }
  }
}

/** Avisos e cartão da música: nome do programa, título e texto. */
function words(p: Pen, w: number, titles: number, lines: number): Row[] {
  const { o, n } = p;
  return [
    ...(o.showApp && n.app && n.title ? p.block(n.app, p.small, w, 1, { color: p.hi }) : []),
    ...p.block(n.title || n.app, o.titleSize, w, titles, { bold: true }), ...(o.showBody ? p.block(n.body, o.textSize, w, Math.max(1, lines)) : []),
  ];
}
function card(p: Pen): BalloonBox {
  const { o, pad, w } = p, art = p.n.kind === 'music' ? Math.round(Math.min(w * 0.28, o.titleSize * 1.25 + o.textSize * 1.3 * o.lines + p.small)) : 0, left = art ? art + pad : 0;
  const rows = words(p, w - 2 * pad - left, 2, o.lines), text = p.high(rows), b = p.panel(p.place(w, Math.max(text, art) + 2 * pad));
  p.ctx.fillStyle = p.hi;
  p.ctx.fillRect(b.x, b.y, Math.max(3, Math.round(p.sw / 100)), b.h);
  if (art) p.art(b.x + pad, b.y + Math.round((b.h - art) / 2), art, Math.min(o.radius, art / 6));
  p.rows(rows, b.x + pad + left, b.y + (b.h - text) / 2);
  return b;
}
function strip(p: Pen): BalloonBox {
  const { o, n, ctx } = p, h = Math.round(o.titleSize * 2.1), b = p.panel(p.place(p.w, h)), mid = b.y + b.h / 2;
  if (n.kind === 'music') p.dance(b.x + h * 0.28, b.y + h * 0.27, h * 0.46);
  else { ctx.fillStyle = p.hi; ctx.fillRect(b.x, b.y, h, h); p.text({ t: initial(n), size: o.titleSize, bold: true, color: p.bg }, b.x + h / 2, mid, 'center'); }
  const x = b.x + h * 1.3, room = b.w - h * 1.3 - p.pad, title = p.wrap(n.title || n.app, o.titleSize, true, room, 1)[0] ?? '', used = p.measure(title, o.titleSize, true) + o.textSize * 0.8;
  p.text({ t: title, size: o.titleSize, bold: true }, x, mid);
  if (o.showBody && n.body && room - used > o.textSize * 3) p.text({ t: p.wrap(n.body.replace(/\n/g, ' '), o.textSize, false, room - used, 1)[0] ?? '', size: o.textSize, dim: true }, x + used, mid);
  return b;
}
const initial = (n: Popup): string => [...(n.app || n.title || '!').trim()][0]?.toUpperCase() ?? '!';
function chat(p: Pen): BalloonBox {
  const { o, pad, w, ctx } = p, d = Math.round(o.titleSize * 2.4), gap = Math.round(d * 0.3), room = w - d - gap - 2 * pad;
  const rows = words(p, room, 2, o.lines), text = p.high(rows), wide = Math.min(w - d - gap, Math.max(...rows.map((r) => p.measure(r.t, r.size, r.bold))) + 2 * pad);
  const b = p.place(d + gap + wide, Math.max(d, text + 2 * pad)), x = b.x + d + gap, r = Math.min(o.radius, d / 2), y = b.y + d / 2;
  ctx.beginPath();
  ctx.roundRect(x, b.y, b.w - d - gap, b.h, r);
  ctx.moveTo(x + 1, y - gap * 0.7); ctx.lineTo(x - gap * 0.8, y); ctx.lineTo(x + 1, y + gap * 0.7);
  p.veil();
  ctx.fillStyle = p.hi;
  ctx.beginPath(); ctx.arc(b.x + d / 2, y, d / 2, 0, 7); ctx.fill();
  p.text({ t: initial(p.n), size: Math.round(d * 0.5), bold: true, color: p.bg }, b.x + d / 2, y + 1, 'center');
  p.rows(rows, x + pad, b.y + (b.h - text) / 2);
  return b;
}
const side = (o: Balloon): Align => (o.place[1] === 'l' ? 'left' : o.place[1] === 'r' ? 'right' : 'center');
const edge = (b: BalloonBox, a: Align): number => (a === 'left' ? b.x : a === 'right' ? b.x + b.w : b.x + b.w / 2);
/** Sem fundo: as letras ganham um contorno da cor de fundo, para serem lidas em cima de qualquer coisa. */
function text(p: Pen): BalloonBox {
  const rows = words(p, p.w - p.o.titleSize / 3, 3, p.o.lines), b = p.place(p.w, p.high(rows)), a = side(p.o);
  p.rows(rows, edge(b, a), b.y, a, true);
  return b;
}
function screen(p: Pen): BalloonBox {
  const { o, pad } = p, b = p.panel({ x: 0, y: 0, w: p.sw, h: p.sh }, 0), room = p.sw - 3 * pad;
  let lines = o.showBody ? o.lines : 0, rows = words(p, room, 3, lines);
  while (lines > 1 && p.high(rows) > p.sh - 2 * pad) rows = words(p, room, 3, --lines);
  const h = p.high(rows), y = (p.sh - h) / 2, line = Math.max(3, Math.round(o.titleSize / 8));
  p.ctx.fillStyle = p.hi;
  p.ctx.fillRect(p.sw / 2 - o.titleSize, Math.max(0, y - pad), o.titleSize * 2, line);
  p.rows(rows, p.sw / 2, y, 'center');
  return b;
}

function player(p: Pen): BalloonBox {
  const { o, n, pad, w } = p, s = Math.round(Math.min(w * 0.3, p.sh * 0.5, (o.titleSize + o.textSize) * 2)), room = w - 3 * pad - s, line = p.timed ? Math.round(p.small * 1.3) + pad : 0;
  const rows = [...p.block(n.title, o.titleSize, room, 2, { bold: true }), ...p.block(n.body, o.textSize, room, 1, { dim: true })], text = p.high(rows), top = Math.max(s, text);
  const b = p.panel(p.place(w, top + line + 2 * pad));
  p.art(b.x + pad, b.y + pad + (top - s) / 2, s, Math.min(o.radius * 0.6, s / 5));
  p.rows(rows, b.x + 2 * pad + s, b.y + pad + (top - text) / 2);
  p.progress(b.x + pad, b.y + 2 * pad + top, b.w - 2 * pad);
  return b;
}
function poster(p: Pen): BalloonBox {
  const { o, n, pad } = p, most = p.w - 2 * pad, rows = [...p.block(n.title, o.titleSize, most, 2, { bold: true }), ...p.block(n.body, o.textSize, most, 1, { dim: true })], text = p.high(rows);
  const s = Math.max(20, Math.round(Math.min(most, p.sh - 2 * o.margin - text - 3 * pad))), b = p.panel(p.place(p.w, s + text + 3 * pad));
  p.art(b.x + (b.w - s) / 2, b.y + pad, s, Math.min(o.radius * 0.7, s / 6));
  p.rows(rows, b.x + b.w / 2, b.y + 2 * pad + s, 'center');
  return b;
}
function vinyl(p: Pen): BalloonBox {
  const { o, n, pad, w, ctx } = p, d = Math.round(Math.min(w * 0.42, p.sh * 0.6)), room = w - 3 * pad - d, b = p.panel(p.place(w, d + 2 * pad)), r = d / 2, cx = b.x + pad + r, cy = b.y + pad + r;
  ctx.fillStyle = '#0b0b0d';
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = 'rgba(255,255,255,.13)';
  for (let q = r * 0.5; q < r - 1; q += Math.max(3, r / 11)) { ctx.beginPath(); ctx.arc(cx, cy, q, 0, 7); ctx.stroke(); }
  ctx.save();
  ctx.translate(cx, cy);
  // Uma volta a cada 6 segundos de música; em pausa, o disco para.
  ctx.rotate(((n.music ? positionAt(n.music, p.now) : 0) % 6) / 6 * Math.PI * 2);
  ctx.fillStyle = 'rgba(255,255,255,.1)';
  for (const a of [0, Math.PI]) { ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r - 1, a, a + 0.5); ctx.fill(); }
  const c = r * 0.88;
  p.art(-c / 2, -c / 2, c, c / 2);
  ctx.fillStyle = p.bg;
  ctx.beginPath(); ctx.arc(0, 0, Math.max(2, r * 0.05), 0, 7); ctx.fill();
  ctx.restore();
  const rows = [...p.block('Tocando agora', p.small, room, 1, { color: p.hi }), ...p.block(n.title, o.titleSize, room, 3, { bold: true }), ...p.block(n.body, o.textSize, room, 2, { dim: true })];
  p.rows(rows, b.x + 2 * pad + d, cy - p.high(rows) / 2);
  return b;
}
function stage(p: Pen): BalloonBox {
  const { o, n, pad, sw, sh, ctx } = p, b = p.panel({ x: 0, y: 0, w: sw, h: sh }, 0), wide = sw > sh * 1.2, line = p.timed ? Math.round(p.small * 1.3) + pad : 0;
  if (p.cover) { ctx.globalAlpha = 0.28 * o.opacity / 100; p.fill(p.cover, 0, 0, sw, sh); ctx.globalAlpha = 1; }
  const s = Math.round(wide ? Math.min(sh * 0.66, sw * 0.38) : Math.min(sw * 0.66, sh * 0.5)), room = wide ? sw - s - 4 * pad : sw - 3 * pad;
  const rows = [...p.block(n.title, o.titleSize, room, 2, { bold: true }), ...p.block(n.body, o.textSize, room, 1, { dim: true })], text = p.high(rows);
  if (wide) {
    const x = 1.5 * pad, tx = x + s + pad, y = (sh - text - line) / 2;
    p.art(x, (sh - s) / 2, s, s / 14);
    p.rows(rows, tx, y);
    p.progress(tx, y + text + pad, sw - tx - 1.5 * pad);
  } else {
    const y = Math.max(0, (sh - s - pad - text - line) / 2);
    p.art((sw - s) / 2, y, s, s / 14);
    p.rows(rows, sw / 2, y + s + pad, 'center');
    p.progress(1.5 * pad, y + s + 2 * pad + text, sw - 3 * pad);
  }
  return b;
}

function volBar(p: Pen): BalloonBox {
  const { o } = p, h = Math.round(o.titleSize * 2.2), b = p.panel(p.place(p.w, h)), mid = b.y + b.h / 2, icon = o.titleSize * 1.35, gap = o.titleSize * 0.6, num = Math.max(p.measure('100%', o.titleSize, true), p.measure('Mudo', o.titleSize, true));
  p.speaker(b.x + gap * 1.2 + icon / 2, mid, icon, p.n.muted ? p.fg : p.hi);
  const x = b.x + gap * 2.1 + icon, end = b.x + b.w - gap * 1.4, t = Math.max(6, Math.round(o.titleSize * 0.42));
  p.bar(x, mid - t / 2, Math.max(10, end - num - gap - x), t, p.level);
  p.text({ t: p.percent, size: o.titleSize, bold: true }, end, mid, 'right');
  return b;
}
function column(p: Pen): BalloonBox {
  const { o, ctx } = p, w = Math.max(p.w, p.measure('100%', o.titleSize, true) + 8), h = Math.min(p.sh - 2 * Math.min(o.margin, p.sh / 10), Math.max(w * 3, p.sh * 0.42)), b = p.panel(p.place(w, h)), icon = Math.min(w * 0.5, h * 0.2), level = p.level;
  ctx.fillStyle = p.hi;
  ctx.fillRect(b.x, b.y + b.h * (1 - level), b.w, b.h * level);
  const over = (y: number) => (y > b.y + b.h * (1 - level) ? p.bg : p.fg), top = b.y + o.titleSize * 1.1, foot = b.y + b.h - icon * 0.95;
  p.text({ t: p.percent, size: o.titleSize, bold: true, color: over(top) }, b.x + b.w / 2, top, 'center');
  p.speaker(b.x + b.w / 2, foot, icon, over(foot));
  return b;
}
function ring(p: Pen): BalloonBox {
  const { o, ctx } = p, s = Math.min(p.w, p.sh * 0.9), b = p.panel(p.place(s, s)), cx = b.x + b.w / 2, cy = b.y + b.h / 2 + s * 0.03, t = s * 0.085, r = s * 0.4 - t / 2, from = Math.PI * 0.75, all = Math.PI * 1.5;
  ctx.lineCap = 'round';
  ctx.lineWidth = t;
  ctx.strokeStyle = p.fg; ctx.globalAlpha = 0.2; ctx.beginPath(); ctx.arc(cx, cy, r, from, from + all); ctx.stroke(); ctx.globalAlpha = 1;
  if (p.level > 0) { ctx.strokeStyle = p.hi; ctx.beginPath(); ctx.arc(cx, cy, r, from, from + all * p.level); ctx.stroke(); }
  ctx.lineCap = 'butt';
  // O número nunca encosta no anel, mesmo com uma letra grande.
  const size = Math.min(o.titleSize, Math.round(o.titleSize * (r * 2 - t * 2.2) / p.measure(p.percent, o.titleSize, true)));
  p.text({ t: p.percent, size, bold: true }, cx, cy, 'center');
  p.speaker(cx, cy + r * 0.86, s * 0.15, p.n.muted ? p.fg : p.hi);
  return b;
}
function steps(p: Pen): BalloonBox {
  const { o, ctx, pad } = p, h = Math.round(o.titleSize * 2.7), b = p.panel(p.place(p.w, h)), icon = o.titleSize * 1.3, num = Math.max(p.measure('100%', o.titleSize, true), p.measure('Mudo', o.titleSize, true)), mid = b.y + b.h / 2;
  p.speaker(b.x + pad + icon / 2, mid, icon, p.n.muted ? p.fg : p.hi);
  const x = b.x + pad * 1.8 + icon, w = b.w - pad * 3.6 - icon - num, n = 10, step = w / n, tall = h - 1.6 * pad, on = Math.ceil(p.level * n - 0.001);
  for (let i = 0; i < n; i++) {
    const k = tall * (0.3 + 0.7 * (i + 1) / n);
    ctx.globalAlpha = i < on ? 1 : 0.2;
    ctx.fillStyle = i < on ? p.hi : p.fg;
    p.path(x + i * step, mid + tall / 2 - k, Math.max(2, step * 0.66), k, step * 0.2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  p.text({ t: p.percent, size: o.titleSize, bold: true }, b.x + b.w - pad, mid, 'right');
  return b;
}
function number(p: Pen): BalloonBox {
  const { o } = p, pad = Math.round(o.titleSize * 0.22), icon = o.titleSize * 0.62, full = p.measure('100%', o.titleSize, true) + icon + 3.4 * pad, k = Math.min(1, (p.sw - 4) / full), size = Math.floor(o.titleSize * k);
  const b = p.panel(p.place(full * k, size * 1.35)), mid = b.y + b.h / 2;
  p.speaker(b.x + (pad * 1.2 + icon / 2) * k, mid, icon * k, p.n.muted ? p.fg : p.hi);
  const from = b.x + (pad * 1.8 + icon) * k, to = b.x + b.w - pad * k;
  p.text({ t: p.percent, size: p.n.muted ? Math.round(size * 0.8) : size, bold: true }, (from + to) / 2, mid + size * 0.04, 'center');
  return b;
}
/** Uma linha fina de ponta a ponta: em cima, embaixo ou, com o lugar no meio, em um dos lados. */
function thin(p: Pen): BalloonBox {
  const { o, ctx } = p, t = Math.max(5, Math.round(Math.min(p.sw, p.sh) * 0.022)), up = o.place[0] === 'm' && o.place[1] !== 'c', size = o.titleSize, m = Math.min(o.margin, 60);
  const b: BalloonBox = up ? { x: o.place[1] === 'l' ? m : p.sw - t - m, y: 0, w: t, h: p.sh } : { x: 0, y: o.place[0] === 't' ? m : o.place[0] === 'm' ? (p.sh - t) / 2 : p.sh - t - m, w: p.sw, h: t };
  ctx.fillStyle = p.bg; ctx.fillRect(b.x, b.y, b.w, b.h);
  ctx.fillStyle = p.hi;
  if (up) ctx.fillRect(b.x, b.h * (1 - p.level), b.w, b.h * p.level); else ctx.fillRect(b.x, b.y, b.w * p.level, b.h);
  const wide = p.measure(p.percent, size, true) + size * 2.6, h = size * 1.7, at = up ? Math.max(0, Math.min(p.sh - h, p.sh * (1 - p.level) - h / 2)) : 0;
  const x = up ? (o.place[1] === 'l' ? b.x + t + 6 : b.x - wide - 6) : p.sw - wide - 6, y = up ? at : o.place[0] === 't' ? b.y + t + 6 : b.y - h - 6;
  p.path(x, y, wide, h, h / 2); p.veil();
  p.speaker(x + size * 1.1, y + h / 2, size * 1.1, p.n.muted ? p.fg : p.hi);
  p.text({ t: p.percent, size, bold: true }, x + wide - size * 0.6, y + h / 2, 'right');
  return b;
}

/** Lembra os avisos do macOS: ícone grande à esquerda e a hora no canto. */
function macNotice(p: Pen): BalloonBox {
  const { o, n, w } = p, pad = Math.round(o.titleSize * 0.8), s = Math.round(o.titleSize * 2.5), x = s + 2 * pad, room = w - x - pad, when = p.measure('agora', p.small) + p.small;
  const rows = [
    ...(o.showApp && n.app && n.title ? p.block(n.app, p.small, room - when, 1, { dim: true }) : []),
    ...p.block(n.title || n.app, o.titleSize, room - (o.showApp && n.app && n.title ? 0 : when), 1, { bold: true }), ...(o.showBody ? p.block(n.body, o.textSize, room, Math.max(1, o.lines)) : []),
  ], text = p.high(rows), b = p.glass(p.place(w, Math.max(text, s) + 2 * pad)), top = b.y + (b.h - text) / 2;
  p.badge(b.x + pad, b.y + (b.h - s) / 2, s, s * 0.24, n.app || n.title);
  p.rows(rows, b.x + x, top);
  p.text({ t: 'agora', size: p.small, dim: true }, b.x + b.w - pad, top + Math.round((rows[0]?.size ?? p.small) * 1.3) / 2, 'right');
  return b;
}
/** Lembra os avisos do Windows: linha do programa em cima, com os botões da janelinha, e o texto embaixo. */
function winNotice(p: Pen): BalloonBox {
  const { o, n, w } = p, pad = Math.round(o.titleSize * 0.85), room = w - 2 * pad, head = Math.round(p.small * 1.5);
  const rows = [...p.block(n.title || n.app, o.titleSize, room, 2, { bold: true }), ...(o.showBody ? p.block(n.body, o.textSize, room, Math.max(1, o.lines), { dim: true }) : [])];
  const b = p.glass(p.place(w, p.high(rows) + head + 2.6 * pad));
  winHead(p, b, pad, head, o.showApp ? n.app : '');
  p.rows(rows, b.x + pad, b.y + 1.6 * pad + head);
  return b;
}
function winHead(p: Pen, b: BalloonBox, pad: number, h: number, app: string): void {
  const { ctx } = p, y = b.y + pad + h / 2, u = h * 0.2, end = b.x + b.w - pad - u;
  if (app) { p.badge(b.x + pad, b.y + pad, h, h * 0.2, app); p.text({ t: p.wrap(app, p.small, false, b.w - 2 * pad - h * 5, 1)[0] ?? '', size: p.small, dim: true }, b.x + pad + h * 1.45, y); }
  ctx.fillStyle = ctx.strokeStyle = p.fg;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = Math.max(1, h / 14);
  ctx.beginPath(); ctx.moveTo(end - u, y - u); ctx.lineTo(end + u, y + u); ctx.moveTo(end + u, y - u); ctx.lineTo(end - u, y + u); ctx.stroke();
  for (const i of [-1, 0, 1]) { ctx.beginPath(); ctx.arc(end - h * 1.5 + i * h * 0.26, y, Math.max(1, h / 16), 0, 7); ctx.fill(); }
  ctx.globalAlpha = 1;
}
const playerName = (n: Popup): string => n.music?.players.find((x) => x.id === n.music?.player)?.name || n.app;
/** Lembra o "Tocando agora" do macOS. */
function macMusic(p: Pen): BalloonBox {
  const { o, n, w } = p, pad = Math.round(o.titleSize * 0.9), s = Math.round(Math.min(w * 0.3, o.titleSize * 3.6)), room = w - 3 * pad - s, btn = Math.round(o.titleSize * 1.15), line = p.timed ? Math.round(p.small * 1.3) + pad * 0.8 : 0;
  const rows = [...p.block(n.title, o.titleSize, room, 2, { bold: true }), ...p.block(n.body, o.textSize, room, 1, { dim: true })], text = p.high(rows), top = Math.max(s, text);
  const b = p.glass(p.place(w, top + line + btn + 3 * pad));
  p.art(b.x + pad, b.y + pad + (top - s) / 2, s, s * 0.14);
  p.rows(rows, b.x + 2 * pad + s, b.y + pad + (top - text) / 2);
  p.progress(b.x + pad, b.y + 1.8 * pad + top, b.w - 2 * pad, p.fg);
  p.controls(b.x + b.w / 2, b.y + b.h - pad - btn / 2, btn);
  return b;
}
/** Lembra o cartão de mídia do Windows: programa em cima, capa à direita e botões no pé. */
function winMusic(p: Pen): BalloonBox {
  const { o, n, w } = p, pad = Math.round(o.titleSize * 0.8), head = Math.round(p.small * 1.5), s = Math.round(Math.min(w * 0.3, o.titleSize * 3.8)), room = w - 3 * pad - s, btn = Math.round(o.titleSize * 0.95), line = p.timed ? Math.round(p.small * 1.3) + pad : 0;
  const app = o.showApp ? playerName(n) : '', up = app ? head + pad * 0.6 : 0;
  const rows = [...p.block(n.title, o.titleSize, room, 2, { bold: true }), ...p.block(n.body, o.textSize, room, 1, { dim: true })], text = p.high(rows), top = Math.max(s, up + text), b = p.glass(p.place(w, top + line + btn + 3 * pad));
  if (app) { p.badge(b.x + pad, b.y + pad, head, head * 0.2, app); p.text({ t: p.wrap(app, p.small, false, room - head * 1.45, 1)[0] ?? '', size: p.small, dim: true }, b.x + pad + head * 1.45, b.y + pad + head / 2); }
  p.rows(rows, b.x + pad, b.y + pad + up + (top - up - text) / 2);
  p.art(b.x + b.w - pad - s, b.y + pad + (top - s) / 2, s, Math.min(o.radius * 0.5, s / 8));
  p.progress(b.x + pad, b.y + 2 * pad + top, b.w - 2 * pad);
  p.controls(b.x + b.w / 2, b.y + b.h - pad - btn / 2, btn);
  return b;
}
/** Lembra o quadro de volume do macOS: alto-falante grande e 16 pontinhos. */
function macVolume(p: Pen): BalloonBox {
  const { ctx } = p, s = Math.min(p.w, p.sh * 0.9), b = p.glass(p.place(s, s)), n = 16, pad = b.w * 0.1, step = (b.w - 2 * pad) / n, h = Math.max(4, b.w * 0.045), y = b.y + b.h - pad - h, on = Math.ceil(p.level * n - 0.001);
  p.speaker(b.x + b.w / 2, b.y + b.h * 0.42, b.w * 0.46, p.fg);
  for (let i = 0; i < n; i++) { ctx.globalAlpha = i < on ? 1 : 0.18; ctx.fillStyle = p.fg; ctx.fillRect(b.x + pad + i * step, y, Math.max(1, step * 0.8), h); }
  ctx.globalAlpha = 1;
  return b;
}
/** Lembra o volume do Windows 11: uma pastilha baixa com linha fina e o número sem o sinal de porcentagem. */
function winVolume(p: Pen): BalloonBox {
  const { o, n } = p, size = o.titleSize, h = Math.round(size * 2.9), b = p.glass(p.place(p.w, h)), mid = b.y + b.h / 2, pad = size, icon = size * 1.3, num = p.measure('100', size), t = Math.max(3, Math.round(size * 0.27));
  p.speaker(b.x + pad + icon / 2, mid, icon, p.fg);
  const x = b.x + pad * 1.8 + icon, end = b.x + b.w - pad;
  p.bar(x, mid - t / 2, Math.max(10, end - num - pad * 0.8 - x), t, p.level);
  p.text({ t: String(n.muted ? 0 : Math.round(n.level ?? 0)), size }, end - num / 2, mid, 'center');
  return b;
}

type Drawing = (p: Pen) => BalloonBox;
/** Um desenho para cada layout de shared/multimedia.ts (há teste). */
export const DRAWINGS: Record<Kind, Record<string, Drawing>> = {
  notice: { card, strip, chat, text, screen, mac: macNotice, windows: winNotice },
  music: { player, poster, vinyl, strip, card, screen: stage, mac: macMusic, windows: winMusic },
  volume: { bar: volBar, column, ring, steps, number, edge: thin, mac: macVolume, windows: winVolume },
};
export function drawBalloon(ctx: Brush, sw: number, sh: number, o: Balloon, n: Popup, family: string, cover: ImageBitmap | null, now = Date.now()): BalloonBox {
  ctx.save();
  try { return DRAWINGS[n.kind][layoutOf(n.kind, o.layout).id](new Pen(ctx, sw, sh, o, n, family, cover, now)); } finally { ctx.restore(); }
}
