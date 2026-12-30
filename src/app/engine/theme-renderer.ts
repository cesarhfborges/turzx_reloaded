import { parseMarket, sensorDef } from '@shared/catalog';
import { hasEffects } from '@shared/effects';
import { colorAt } from '@shared/steps';
import { backgroundOf, readTheme, type ThemeElement, type ThemeModel } from '@shared/theme';
import type { SensorSnapshot } from '@shared/types';
import { AssetStore, fontFamily, fontsPending } from './assets';
import { css, drawBar, drawLine, drawNoCover, drawPicture, drawRadial, drawShape, drawText, num, type Box, type Ctx, type Scene } from './draw';
import { readSensor, trend, type Reading } from './format';
import { snapshotFor, type DataMode } from './sim';

interface State { at: number; reading: Reading | null; raw: number | null; color?: string; history: number[] }

/** Desenha uma tela inteira em memória. O painel, o editor e o envio ao display usam esta mesma classe. */
export class ThemeRenderer {
  readonly canvas = new OffscreenCanvas(320, 480);
  private readonly ctx = this.canvas.getContext('2d', { willReadFrequently: true })! as Ctx;
  private readonly assets = new AssetStore(() => { this.dirty = true; });
  private readonly states = new Map<string, State>();
  private readonly watchers = new Set<() => void>();
  private dirty = true;
  private frameKey = '';
  private snapshot: SensorSnapshot = {};
  private simulated: SensorSnapshot = {};
  private simulatedAt = 0;
  model: ThemeModel | null = null;
  theme = '';
  locale = 'pt-BR';
  mode: DataMode = 'live';
  /** Onde cada item foi desenhado, para a seleção no editor. */
  readonly boxes = new Map<string, Box>();
  /** Deslocamento provisório enquanto a pessoa arrasta. */
  shift: { ids: Set<string>; dx: number; dy: number } | null = null;
  /** Aumenta a cada quadro que vale a pena mostrar. */
  version = 0;
  /** Uma tela nova só aparece quando imagens, fontes e primeiras leituras chegaram (ou após 2 s), sem piscar. */
  private holdUntil = 0;
  get holding(): boolean { return this.holdUntil > 0; }
  /** Arquivos que faltam e sensores sem leitura. */
  problems: string[] = [];

  onDraw(fn: () => void): () => void { this.watchers.add(fn); fn(); return () => { this.watchers.delete(fn); }; }
  destroy(): void { this.assets.destroy(); this.watchers.clear(); }
  invalidate(): void { this.dirty = true; }
  /** Algo por cima da tela inteira, como o balão de avisos. Não faz parte do tema. */
  private overlay: ((ctx: Ctx, w: number, h: number) => void) | null = null;
  setOverlay(fn: ((ctx: Ctx, w: number, h: number) => void) | null): void { if (fn !== this.overlay) { this.overlay = fn; this.dirty = true; } }

  setText(theme: string, text: string): ThemeModel { const m = readTheme(text); if (m.ok) this.setModel(theme, m); return m; }
  setModel(theme: string, model: ThemeModel): void {
    if (theme !== this.theme) { this.states.clear(); this.holdUntil = performance.now() + 2000; }
    this.assets.open(theme);
    this.theme = theme;
    this.model = model;
    if (this.canvas.width !== model.width || this.canvas.height !== model.height) { this.canvas.width = model.width; this.canvas.height = model.height; }
    for (const s of this.states.values()) s.at = 0;
    this.dirty = true;
  }
  setMode(mode: DataMode): void { if (mode !== this.mode) { this.mode = mode; this.states.clear(); this.simulatedAt = 0; this.dirty = true; } }
  setSnapshot(s: SensorSnapshot): void { this.snapshot = s; }
  sensors(): string[] {
    const ids = new Set<string>();
    for (const e of this.model?.elements ?? []) if (e.sensor && this.active(e)) { ids.add(e.sensor); const m = parseMarket(e.sensor); if (m) ids.add(`${m.key}:CHANGE`); }
    if (this.model?.elements.some((e) => e.type === 'COVER' && e.visible)) ids.add('MUSIC.COVER');
    return [...ids];
  }
  /** Intervalo 0 desliga o item, menos o clima: o original nunca o consulta em menos de 300 s, mas também nunca o desliga. */
  private active(e: ThemeElement): boolean { return e.visible && (e.extra || !e.intervalPath || e.interval > 0 || (this.mode === 'live' && e.sensor.startsWith('WEATHER.'))); }

  /** Atualiza os valores vencidos e redesenha se algo mudou. */
  update(now = performance.now()): boolean {
    const m = this.model;
    if (!m) return false;
    if (this.mode !== 'live' && (!this.simulatedAt || (this.mode === 'random' && now - this.simulatedAt >= 1000))) {
      this.simulated = snapshotFor(this.mode, this.snapshot, this.sensors());
      this.simulatedAt = now;
    }
    const snap = this.mode === 'live' ? this.snapshot : this.simulated;
    for (const e of m.elements) if (e.sensor && this.active(e)) this.sample(e, snap, now);
    const key = this.animationKey(m, now);
    if (key !== this.frameKey) { this.frameKey = key; this.dirty = true; }
    if (!this.dirty && !this.holdUntil) return false;
    this.dirty = false;
    this.paint(m, now);
    if (this.holdUntil && now < this.holdUntil && this.waiting()) return false;
    this.holdUntil = 0;
    this.version++;
    this.watchers.forEach((w) => w());
    return true;
  }
  private waiting(): boolean { return this.assets.pending || fontsPending() || (this.mode === 'live' && this.sensors().some((s) => !s.startsWith('DATE.') && !s.startsWith('MARKET:') && !(s in this.snapshot))); }
  /** Duração do vídeo que ocupa a tela, em segundos. */
  videoLength(): number { const e = this.model?.elements.find((x) => x.type === 'VIDEO'), v = e && this.assets.video(String(e.props['PATH'])).value; return v && Number.isFinite(v.duration) ? v.duration : 0; }
  private sample(e: ThemeElement, snap: SensorSnapshot, now: number): void {
    let s = this.states.get(e.id);
    if (!s) { s = { at: 0, reading: null, raw: null, history: [] }; this.states.set(e.id, s); }
    // Quem espaça as consultas do clima é a configuração; o que chega aparece logo.
    const every = this.mode === 'live' && e.sensor.startsWith('WEATHER.') ? 1000 : Math.max(0.2, e.interval) * 1000;
    // Sem valor ainda: tenta de novo já no próximo ciclo, em vez de esperar o intervalo todo.
    if (s.at && now - s.at < every - 40 && s.reading && (s.reading.text !== null || s.reading.value !== null)) return;
    const reading = readSensor(e.sensor, snap, e.props, this.locale, this.mode !== 'live');
    const v = snap[e.sensor], raw = typeof v === 'number' ? v : reading.value;
    const dir = trend(e.sensor, snap);
    const step = raw === null || !e.props['COLOR_STEPS'] ? undefined : colorAt(e.props['COLOR_STEPS'], raw);
    const color = step ? css(step) : dir > 0 && e.props['UP_COLOR'] ? css(e.props['UP_COLOR']) : dir < 0 && e.props['DOWN_COLOR'] ? css(e.props['DOWN_COLOR']) : undefined;
    if (e.type === 'LINE_GRAPH' && raw !== null) {
      const size = Math.max(2, Math.trunc(num(e.props['HISTORY_SIZE'], 10)));
      if (this.mode === 'static') {
        const top = num(e.props['MAX_VALUE'], 100);
        s.history = Array.from({ length: size }, (_, i) => raw + Math.sin(i * 0.9) * top * 0.12 + Math.sin(i * 2.3) * top * 0.06);
      } else {
        if (s.history.length !== size) s.history = [...Array(Math.max(0, size - s.history.length)).fill(NaN), ...s.history.slice(-size)];
        s.history.push(raw);
        s.history.shift();
      }
      this.dirty = true;
    }
    if (s.reading?.text !== reading.text || s.raw !== raw || s.color !== color || reading.history !== s.reading?.history) this.dirty = true;
    Object.assign(s, { at: now, reading, raw, color });
  }
  private animationKey(m: ThemeModel, now: number): string {
    let key = '';
    for (const e of m.elements) if (e.visible) {
      if (e.type === 'COVER') key += `${this.snapshot['MUSIC.COVER'] ?? ''},`;
      else if (e.type === 'GIF') key += `${this.gifFrame(e, now).index},`;
      else if (e.type === 'VIDEO') { const v = this.assets.video(String(e.props['PATH'] ?? '')).value; key += v ? `${Math.floor(v.currentTime * 25)},` : '-'; }
    }
    return key;
  }
  private gifFrame(e: ThemeElement, now: number): { index: number; image: ImageBitmap | null; error?: boolean } {
    const found = this.assets.animation(String(e.props['PATH'] ?? ''), num(e.props['WIDTH'], 0) || this.canvas.width, num(e.props['HEIGHT'], 0) || this.canvas.height);
    const a = found.value;
    if (!a) return { index: -1, image: null, error: found.error };
    const t = (now * Math.max(0.05, num(e.props['SPEED'], 100) / 100)) % a.total;
    const index = Math.max(0, a.ends.findIndex((x) => t < x));
    return { index, image: a.frames[index] };
  }

  private paint(m: ThemeModel, now: number): void {
    const { ctx } = this;
    const problems = new Set<string>();
    ctx.reset();
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, m.width, m.height);
    this.boxes.clear();
    // O brilho e a sombra passam da caixa do item: o recorte de fundo do vizinho não pode cortá-los.
    const effects = m.data['display']?.['EFFECTS'] !== false, spill = effects && m.elements.some((e) => e.visible && hasEffects(e.props));
    const scene: Scene = {
      ctx, width: m.width, height: m.height, transparent: m.data['display']?.['TRANSPARENT_ITEMS'] === true, under: m.ordered || spill ? backgroundOf(m) : null, effects,
      font: (path) => { const f = fontFamily(path, () => { this.dirty = true; }); if (f.error) problems.add(`Fonte não encontrada: ${path}`); return f.family; },
      image: (file) => { const i = this.assets.image(file); if (i.error) problems.add(`Imagem não encontrada: ${file}`); return i.value; },
    };
    for (const e of m.elements) {
      if (!this.active(e)) continue;
      const drag = this.shift?.ids.has(e.id) ? this.shift : null;
      const p = drag ? { ...e.props, X: num(e.props['X'], 0) + drag.dx, Y: num(e.props['Y'], 0) + drag.dy } : e.props;
      const box = this.paintElement(scene, e, p, now, problems);
      if (box) this.boxes.set(e.id, box);
    }
    if (this.overlay) { ctx.save(); this.overlay(ctx, m.width, m.height); ctx.restore(); }
    this.problems = [...problems];
  }
  private paintElement(s: Scene, e: ThemeElement, p: ThemeElement['props'], now: number, problems: Set<string>): Box | null {
    const file = String(p['PATH'] ?? '');
    switch (e.type) {
      case 'IMAGE': { const i = s.image(file); return i ? drawPicture(s, p, i, i.width, i.height) : null; }
      case 'GIF': {
        const { image, error } = this.gifFrame(e, now);
        if (error) problems.add(`Animação não encontrada: ${file}`);
        return image ? drawPicture(s, { FIT: 'cover', ...p }, image, image.width, image.height) : null;
      }
      case 'VIDEO': {
        const v = this.assets.video(file);
        if (v.error) problems.add(`Vídeo não pôde ser aberto: ${file}`);
        return v.value?.videoWidth ? drawPicture(s, { FIT: 'cover', ...p }, v.value, v.value.videoWidth, v.value.videoHeight) : null;
      }
      case 'SHAPE': return drawShape(s, p);
      case 'COVER': {
        const url = this.mode === 'live' ? String(this.snapshot['MUSIC.COVER'] ?? '') : '', i = this.assets.cover(url);
        return i ? drawPicture(s, { FIT: 'cover', ...p }, i, i.width, i.height) : drawNoCover(s, p);
      }
      case 'STATIC_TEXT': return drawText(s, p, String(p['TEXT'] ?? ''));
      default: {
        const st = this.states.get(e.id), r = st?.reading;
        if (!st || !r || (r.text === null && r.value === null && !r.history)) {
          if (Object.keys(this.snapshot).length > 8 && e.sensor in this.snapshot) problems.add(`Sem leitura: ${sensorDef(e.sensor).label}`);
          return null;
        }
        const market = !!parseMarket(e.sensor);
        if (e.type === 'TEXT') return r.text === null ? null : drawText(s, p, r.text, st.color, r.cell, e.sensor.startsWith('MUSIC.'));
        if (e.type === 'LINE_GRAPH') return drawLine(s, p, r.history ?? st.history, { color: st.color, fit: market && p['AUTOSCALE'] !== false });
        if (r.value === null) return null;
        if (e.type === 'GRAPH') return drawBar(s, p, market ? r.value : Math.trunc(r.value), st.color);
        return drawRadial(s, p, r.value, p['SHOW_TEXT'] ? r.text ?? '' : '', { bar: st.color });
      }
    }
  }
}
