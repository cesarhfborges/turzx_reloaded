import { computed, DestroyRef, effect, inject, Injectable, linkedSignal, signal, untracked } from '@angular/core';
import { CATEGORIES, MARKET_METRICS, marketSource, SENSORS, sensorDef } from '@shared/catalog';
import { placeBehind, stepItems } from '@shared/order';
import { addElement, backgroundOf, moveElements, readTheme, removeElements, replaceBackground, setLocked, setProp, setVisible, type NewElement, type ThemeElement, type ThemeModel } from '@shared/theme';
import { yamlDelete, yamlSet, yamlSetMany } from '@shared/yaml-edit';
import { AppState } from '../../core/app-state';
import { invoke, listen } from '../../core/desktop';
import { Unsaved } from '../../core/unsaved';
import { fitBackground, renderPreview } from '../../engine/preview';
import { themeUrl } from '../../engine/assets';
import type { DataMode } from '../../engine/sim';
import { ThemeRenderer } from '../../engine/theme-renderer';

export interface SourceGroup { label: string; items: { label: string; value: string }[] }
const ANIMATED = ['items', 'FUNDO_ANIMADO'];
/** Só sobrevive a uma recarga da janela (atualização ao vivo). Fechar o app nunca deixa rascunho para trás. */
const DRAFT = 'rascunho';

/** Tudo que o editor sabe: o texto da tela é a única verdade; a parte visual e o código só o alteram. */
@Injectable()
export class EditorStore {
  readonly state = inject(AppState);
  readonly renderer = new ThemeRenderer();
  readonly name = signal('');
  readonly text = signal('');
  readonly saved = signal('');
  readonly dirty = computed(() => this.text() !== this.saved());
  readonly parsed = computed(() => readTheme(this.text()));
  /** Enquanto o código está com erro, a parte visual continua com a última versão boa. */
  readonly model = linkedSignal<ThemeModel, ThemeModel>({ source: this.parsed, computation: (p, prev) => (p.ok || !prev ? p : prev.value) });
  readonly selection = signal<string[]>([]);
  readonly selected = computed(() => { const s = new Set(this.selection()); return this.model().elements.filter((e) => s.has(e.id)); });
  readonly one = computed(() => (this.selected().length === 1 ? this.selected()[0] : null));
  readonly mode = signal<DataMode>('live');
  readonly fonts = signal<string[]>([]);
  readonly files = signal<string[]>([]);
  readonly saving = signal(false);
  /** Muda a cada desenho, para as molduras de seleção acompanharem. */
  readonly drawn = signal(0);
  readonly problems = signal<string[]>([]);
  private readonly past = signal<string[]>([]);
  private readonly future = signal<string[]>([]);
  readonly canUndo = computed(() => this.past().length > 0);
  readonly canRedo = computed(() => this.future().length > 0);
  private lastKey = '';
  private lastAt = 0;

  readonly sources = computed<SourceGroup[]>(() => {
    const s = this.state.settings();
    const groups: SourceGroup[] = Object.entries(CATEGORIES)
      .map(([id, c]) => ({ label: c.label, items: SENSORS.filter((d) => d.category === id).map((d) => ({ label: d.label, value: d.id })) })).filter((g) => g.items.length);
    if (s.market.length) groups.push({ label: CATEGORIES['market'].label, items: s.market.flatMap((a) => MARKET_METRICS.map((m) => ({ label: `${a.ticker.toUpperCase()}: ${m.label}`, value: marketSource(a.kind, a.symbol, a.currency, m.id) }))) });
    if (s.customSensors.length) groups.push({ label: CATEGORIES['custom'].label, items: s.customSensors.map((c) => ({ label: c.label, value: `CUSTOM.${c.id}` })) });
    return groups;
  });

  constructor() {
    effect(() => {
      const m = this.model(), mode = this.mode(), name = this.name();
      untracked(() => {
        if (!name || !m.ok) return;
        this.renderer.locale = this.state.info().locale;
        this.renderer.setMode(mode);
        this.renderer.setModel(name, m);
        void invoke('sensors:need', 'editor', this.renderer.sensors());
      });
    });
    effect(() => {
      const name = this.name(), text = this.text(), dirty = this.dirty();
      if (!name) return;
      if (dirty) sessionStorage.setItem(DRAFT, JSON.stringify({ name, text })); else sessionStorage.removeItem(DRAFT);
    });
    // Rascunhos permanentes de versões antigas do app.
    for (const k of Object.keys(localStorage)) if (k.startsWith('rascunho:')) localStorage.removeItem(k);
    const forget = inject(Unsaved).watch({ title: () => `A tela “${this.name()}”`, dirty: this.dirty, save: () => this.save(), discard: () => this.discard() });
    effect(() => { const c = this.state.themeChange(); untracked(() => { if (c.n && c.name === this.name()) void this.reread(); }); });
    const timer = setInterval(() => {
      if (!this.renderer.update()) return;
      this.drawn.update((n) => n + 1);
      if (this.renderer.problems.join() !== this.problems().join()) this.problems.set(this.renderer.problems);
    }, 33);
    const off = listen('sensors:data', (s) => this.renderer.setSnapshot(s));
    void invoke('sensors:latest').then((s) => this.renderer.setSnapshot(s));
    void invoke('fonts:list').then((f) => this.fonts.set(f));
    inject(DestroyRef).onDestroy(() => { clearInterval(timer); off(); forget(); sessionStorage.removeItem(DRAFT); this.renderer.destroy(); void invoke('sensors:need', 'editor', []); });
  }

  async open(name: string): Promise<void> {
    const text = await this.state.attempt(() => invoke('themes:read', name));
    if (text === null) return;
    const draft = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null') as { name: string; text: string } | null;
    this.selection.set([]);
    this.past.set([]);
    this.future.set([]);
    this.saved.set(text);
    this.text.set(draft?.name === name ? draft.text : text);
    this.name.set(name);
    await this.refreshFiles();
  }
  /** O arquivo mudou no disco (por exemplo, no VS Code). */
  private async reread(): Promise<void> {
    const text = await invoke('themes:read', this.name()).catch(() => null);
    if (text === null || text === this.saved()) return;
    const clean = !this.dirty();
    this.saved.set(text);
    if (clean) this.text.set(text);
    else this.state.notify('O arquivo desta tela mudou fora do editor. Salvar vai substituir aquela versão.', 'warn');
  }
  async refreshFiles(): Promise<void> { this.files.set((await this.state.attempt(() => invoke('themes:assets', this.name()))) ?? []); }

  /** Aplica um texto novo. Mudanças seguidas com a mesma chave viram um passo só no desfazer. */
  commit(text: string, key = ''): void {
    if (text === this.text()) return;
    const now = Date.now(), merge = !!key && key === this.lastKey && (key.startsWith('#') || now - this.lastAt < 800);
    if (!merge) this.past.update((p) => [...p.slice(-199), this.text()]);
    this.future.set([]);
    this.lastKey = key;
    this.lastAt = now;
    this.text.set(text);
  }
  undo(): void { this.travel(this.past, this.future); }
  redo(): void { this.travel(this.future, this.past); }
  private travel(from: typeof this.past, to: typeof this.past): void {
    const text = from().at(-1);
    if (text === undefined) return;
    from.update((l) => l.slice(0, -1));
    to.update((l) => [...l, this.text()]);
    this.lastKey = '';
    this.text.set(text);
  }
  /** Volta ao que está salvo. Enquanto o editor está aberto, desfazer traz as mudanças de volta. */
  discard(): void { this.selection.set([]); this.commit(this.saved()); }
  async save(): Promise<boolean> {
    if (!this.parsed().ok) { this.state.notify(`Corrija o código antes de salvar: ${this.parsed().error}`, 'error'); return false; }
    this.saving.set(true);
    const name = this.name(), text = this.text();
    const ok = await this.state.attempt(async () => { await invoke('themes:save', name, text, (await renderPreview(name, text)) ?? undefined); return true; });
    this.saving.set(false);
    if (!ok) return false;
    this.saved.set(text);
    this.state.notify('Tela salva');
    return true;
  }

  // Edições visuais
  select(ids: string[], add = false): void {
    this.selection.update((s) => (add ? (ids.every((i) => s.includes(i)) ? s.filter((i) => !ids.includes(i)) : [...new Set([...s, ...ids])]) : ids));
  }
  /** Os escolhidos que podem mudar de lugar. Se todos estão travados, explica por que nada aconteceu. */
  private free(): ThemeElement[] {
    const all = this.selected(), els = all.filter((e) => !e.locked);
    if (all.length && !els.length && Date.now() - this.told > 3000) { this.told = Date.now(); this.state.notify('Item travado. Clique no cadeado da lista para soltar.', 'info'); }
    return els;
  }
  private told = 0;
  move(dx: number, dy: number): void {
    const els = this.free();
    if (els.length) this.commit(moveElements(this.text(), els, dx, dy), `move:${this.selection().join()}`);
  }
  prop(e: ThemeElement, key: string, value: unknown): void { this.commit(setProp(this.text(), e, key, value), `${e.id}:${key}`); }
  /** A mesma mudança em vários itens é um passo só no desfazer. */
  propAll(els: ThemeElement[], key: string, value: (e: ThemeElement) => unknown): void {
    let t = this.text();
    for (const e of els) { const v = value(e); if (v !== e.props[key]) t = setProp(t, e, key, v); }
    this.commit(t, `${els.map((e) => e.id).join()}:${key}`);
  }
  lock(els: ThemeElement[], on: boolean): void { this.commit(setLocked(this.text(), els, on)); }
  props(e: ThemeElement, values: Record<string, unknown>, key = ''): void {
    let t = this.text();
    for (const [k, v] of Object.entries(values)) t = v === undefined ? (k in e.props ? yamlDelete(t, [...e.path, k]) : t) : yamlSet(t, [...e.path, k], v);
    this.commit(t, key);
  }
  display(key: string, value: unknown): void { this.commit(yamlSet(this.text(), ['display', key], value), `display:${key}`); }
  visible(els: ThemeElement[], on: boolean): void { this.commit(setVisible(this.text(), els, on)); }
  remove(): void { const e = this.free(); if (e.length) { this.commit(removeElements(this.text(), e)); this.selection.set([]); } }
  /** Um passo na lista, ou até a ponta: para trás (-1) ou para a frente (1) dos outros itens. */
  order(dir: -1 | 1, far = false): void { this.commit(stepItems(this.text(), this.selection(), dir, far), 'ordem'); }
  add(list: NewElement[], start = this.text()): void {
    const ids: string[] = [];
    let text = start;
    for (const n of list) { const r = addElement(text, n); text = r.text; ids.push(r.id); }
    this.commit(text);
    this.selection.set(ids);
  }
  duplicate(): void {
    this.add(this.selected().map((e) => {
      const { NAME, TYPE: _t, SOURCE: _s, INTERVAL: _i, LOCKED: _l, ...props } = structuredClone(e.props);
      return { type: e.type, sensor: e.sensor || undefined, name: e.extra ? undefined : e.path.at(-1), group: e.group === (e.sensor ? sensorDef(e.sensor).category : e.group) ? undefined : e.group,
        props: { ...props, ...(NAME ? { NAME: `${NAME} (cópia)` } : {}), X: Number(props['X'] ?? 0) + 10, Y: Number(props['Y'] ?? 0) + 10 } };
    }));
  }

  // Fundo da tela
  readonly animated = computed(() => this.model().elements.find((e) => e.path.join() === ANIMATED.join()) ?? null);
  async backgroundImage(): Promise<void> {
    const file = await this.pick('image');
    if (!file) return;
    const m = this.model();
    await this.useBackground(await fitBackground(themeUrl(this.name(), file), m.width, m.height));
  }
  async useBackground(png: Uint8Array): Promise<void> {
    const file = await this.state.attempt(() => invoke('themes:writeAsset', this.name(), 'fundo.png', png));
    if (!file) return;
    const had = backgroundOf(this.model()), t = replaceBackground(this.clearAnimated(this.text()), file);
    this.commit(had ? t : placeBehind(t, 'static_images/BACKGROUND'));
    await this.refreshFiles();
  }
  async backgroundMotion(kind: 'gif' | 'video'): Promise<void> {
    const file = await this.pick(kind), m = this.model();
    if (!file) return;
    const t = yamlSet(this.text(), ANIMATED, { NAME: 'Fundo animado', TYPE: kind === 'gif' ? 'GIF' : 'VIDEO', PATH: file, X: 0, Y: 0, WIDTH: m.width, HEIGHT: m.height, FIT: 'cover', LAYER: 'back' });
    // Sem isto, cada texto apagaria um retângulo do fundo em movimento.
    this.commit(placeBehind(yamlSet(t, ['display', 'TRANSPARENT_ITEMS'], true), ANIMATED.join('/')));
  }
  removeMotion(): void { this.commit(this.clearAnimated(this.text())); }
  private clearAnimated(text: string): string { const e = this.animated(); return e ? yamlDelete(removeElements(text, [e]), ['display', 'TRANSPARENT_ITEMS']) : text; }
  resizeScreen(size: string, orientation: string): void {
    const old = this.model(), next = readTheme(yamlSet(yamlSet(this.text(), ['display', 'DISPLAY_SIZE'], size), ['display', 'DISPLAY_ORIENTATION'], orientation));
    const bg = backgroundOf(old), full = old.elements.filter((e) => (e.type === 'IMAGE' && e.props['PATH'] === bg && !e.extra) || e === this.animated());
    let t = yamlSetMany(this.text(), [{ path: ['display', 'DISPLAY_SIZE'], value: size }, { path: ['display', 'DISPLAY_ORIENTATION'], value: orientation }]);
    for (const e of full) t = yamlSetMany(t, [{ path: [...e.path, 'WIDTH'], value: next.width }, { path: [...e.path, 'HEIGHT'], value: next.height }]);
    this.commit(t);
    if (bg) void fitBackground(themeUrl(this.name(), bg), next.width, next.height).then((p) => this.useBackground(p)).catch(() => undefined);
  }
  async pick(kind: 'image' | 'gif' | 'video'): Promise<string | null> {
    const f = await this.state.attempt(() => invoke('themes:importAsset', this.name(), kind));
    if (f) await this.refreshFiles();
    return f;
  }
  async importFonts(): Promise<string | null> {
    const added = await this.state.attempt(() => invoke('fonts:import'));
    if (!added?.length) return null;
    this.fonts.set(await invoke('fonts:list'));
    return added[0];
  }
}
