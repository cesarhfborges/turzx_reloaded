import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { available, itemName, MEDIA, mediaTheme, neighbor, secondsOf } from '@shared/groups';
import type { GroupItem } from '@shared/types';
import { changedRects, cut } from '../engine/diff';
import type { DataMode } from '../engine/sim';
import { ThemeRenderer } from '../engine/theme-renderer';
import { AppState } from './app-state';
import { invoke, listen } from './desktop';
import { Groups } from './groups';

/** Toca o grupo escolhido: desenha a tela atual, troca na hora certa e envia ao display só o que mudou. */
@Injectable({ providedIn: 'root' })
export class Player {
  private readonly state = inject(AppState);
  private readonly groups = inject(Groups);
  readonly renderer = new ThemeRenderer();
  readonly current = signal<GroupItem | null>(null);
  /** A tela que já está desenhada: logo depois da troca, o desenho ainda é o da anterior. */
  readonly shown = signal('');
  private loaded = '';
  readonly title = computed(() => { const i = this.current(); return i ? itemName(i) : ''; });
  readonly error = signal<string | null>(null);
  readonly problems = signal<string[]>([]);
  readonly remaining = signal(0);
  readonly paused = signal(false);
  private until = 0;
  private last = 0;
  private timed = false;
  private opened = '';
  private sending = false;
  private sent: Uint32Array | null = null;
  private sentVersion = -1;

  /** Telas da sequência: as que existem e estão ligadas. */
  readonly sequence = computed(() => available(this.groups.active(), this.groups.themeNames(), true));
  readonly rotating = computed(() => this.groups.active().play === 'rotate' && this.sequence().length > 1);
  /** Por onde os botões anterior e próxima passam: na sequência, só as ligadas; no modo individual, todas. */
  readonly stops = computed(() => { const g = this.groups.active(); return g.play === 'rotate' ? this.sequence() : this.groups.items(g); });
  readonly mode = computed<DataMode>(() => ({ STATIC: 'static', STUB: 'random' } as Record<string, DataMode>)[this.state.config().config.HW_SENSORS] ?? 'live');
  /** Tamanho do display, para a mídia ocupar a tela certa. */
  private readonly size = computed(() => this.state.displaySizes()[0] ?? '3.5"');

  constructor() {
    effect(() => {
      const g = this.groups.active(), all = this.groups.items(g), list = this.sequence();
      this.size();
      untracked(() => {
        const cur = this.current();
        if (g.play === 'rotate') this.show(list.find((i) => i.id === cur?.id) ?? list[0] ?? null);
        else this.show(all.find((i) => i.id === g.current) ?? all[0] ?? null);
      });
    });
    let theme = this.state.config().config.THEME;
    effect(() => {
      const t = this.state.config().config.THEME;
      if (t === theme) return;
      theme = t;
      untracked(() => { if (t !== this.current()?.theme) this.groups.adopt(t); });
    });
    effect(() => { const m = this.mode(); this.renderer.locale = this.state.info().locale; untracked(() => { this.renderer.setMode(m); this.need(); }); });
    effect(() => { const c = this.state.themeChange(); untracked(() => { const t = this.current()?.theme; if (c.n && t && (c.name === t || !c.name)) void this.open(true); }); });
    // Vão para o painel Logs, com o nome da tela.
    effect(() => { const e = this.error(), l = this.problems(), t = untracked(this.title); if (e) console.error(`[Telas] ${t}: ${e}`); for (const p of l) console.warn(`[Telas] ${t}: ${p}`); });
    effect(() => { if (this.state.status().state !== 'running') this.sent = null; });
    listen('sensors:data', (s) => this.renderer.setSnapshot(s));
    void invoke('sensors:latest').then((s) => this.renderer.setSnapshot(s));
    setInterval(() => this.tick(), 33);
    if (this.state.settings().autostart) void this.state.startDisplay();
  }

  /** Mostra uma tela agora. Se for a que já está no ar, só atualiza o que mudou nela. */
  show(i: GroupItem | null): void {
    if (i?.id !== this.current()?.id) { this.until = 0; this.timed = false; }
    this.current.set(i);
    void this.open();
  }
  /** Clique em uma tela: na sequência, pula para ela; no modo individual, passa a ser a escolhida. */
  jump(i: GroupItem): void {
    const g = this.groups.active();
    if (g.play === 'rotate' && i.enabled) this.show(i); else void this.groups.pick(g, i);
  }
  step(by: 1 | -1): void {
    const next = neighbor(this.stops(), this.current()?.id, by);
    if (next) this.jump(next);
  }

  private async open(force = false): Promise<void> {
    const i = this.current(), g = this.groups.active(), size = this.size();
    const key = JSON.stringify([i?.id, i?.theme, i?.file, i?.fit, i?.theme ? '' : [g.orientation, size]]);
    if (key === this.opened && !force) return;
    this.opened = key;
    try {
      const text = i?.theme ? await invoke('themes:read', i.theme) : mediaTheme(i, size, g.orientation);
      if (key !== this.opened) return;
      this.error.set(this.renderer.setText(i?.theme ?? `${MEDIA}/${i?.id ?? ''}`, text).error);
      this.loaded = i?.id ?? '';
      // Com erro não há desenho novo para esperar.
      if (this.error()) this.shown.set(this.loaded);
      this.need();
    } catch (e) { this.error.set((e as Error).message); this.loaded = i?.id ?? ''; this.shown.set(this.loaded); }
  }
  private need(): void { void invoke('sensors:need', 'player', this.mode() === 'live' ? this.renderer.sensors() : this.renderer.sensors().filter((s) => s.startsWith('MARKET:') || s.startsWith('CUSTOM.'))); }

  private tick(): void {
    const now = performance.now(), i = this.current(), step = now - this.last;
    this.last = now;
    if (this.rotating() && i) {
      // O tempo só conta quando a tela já apareceu, e fica parado na pausa.
      if (!this.until || this.renderer.holding) this.until = now + secondsOf(this.groups.active(), i) * 1000;
      else if (this.paused()) this.until += step;
      if (i.whole && !this.timed && !this.renderer.holding) { const d = this.renderer.videoLength(); if (d) { this.until = now + d * 1000; this.timed = true; } }
      const left = Math.max(0, Math.ceil((this.until - now) / 1000));
      if (left !== this.remaining()) this.remaining.set(left);
      if (now >= this.until) { const next = neighbor(this.sequence(), i.id, 1); if (next) this.show(next); }
    }
    if (this.renderer.update(now)) {
      if (this.shown() !== this.loaded) this.shown.set(this.loaded);
      const p = this.renderer.problems;
      if (p.join() !== this.problems().join()) this.problems.set(p);
    }
    if (this.state.status().state === 'running' && !this.sending && (!this.sent || this.renderer.version !== this.sentVersion) && !this.renderer.holding) void this.send();
  }
  private async send(): Promise<void> {
    const m = this.renderer.model;
    if (!m) return;
    const { width, height } = this.renderer.canvas, version = this.renderer.version;
    const next = new Uint32Array(this.renderer.canvas.getContext('2d')!.getImageData(0, 0, width, height).data.buffer);
    const rects = changedRects(this.sent, next, width, height);
    this.sentVersion = version;
    if (!rects.length) return;
    this.sending = true;
    try {
      const ok = await invoke('display:frame', { width, height, landscape: width > height, led: m.led, rects: rects.map((r) => cut(next, width, r)) });
      this.sent = ok ? next : null;
    } catch { this.sent = null; } finally { this.sending = false; }
  }
}
