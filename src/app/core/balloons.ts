import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { type Balloon, type Kind, KINDS, layoutOf, type MusicState, type Popup, SILENCE } from '@shared/multimedia';
import { fontFamily } from '../engine/assets';
import { drawBalloon } from '../engine/balloon';
import type { Ctx } from '../engine/draw';
import { listen } from './desktop';
import { MultimediaState } from './multimedia';
import { Player } from './player';

const MUSIC = '#musica', VOLUME = '#volume', WAITING = 5;

export function musicPopup(m: MusicState, id = MUSIC): Popup {
  return { kind: 'music', id, app: 'Tocando agora', title: m.title || 'Sem título', body: [m.artist, m.album].filter(Boolean).join(' · '), at: Date.now(), music: m };
}
export const volumePopup = (level: number, muted: boolean, id = VOLUME): Popup => ({ kind: 'volume', id, app: 'Volume', title: 'Volume', body: '', at: Date.now(), level, muted });
/** Exemplo de cada tipo: usa a música e o volume de verdade quando existem. */
export function example(kind: Kind, m: MusicState): Popup {
  const id = `#teste-${kind}`;
  if (kind === 'notice') return { kind, id, app: 'Aviso de teste', title: 'Reunião às 15h', body: 'É assim que os avisos do computador vão aparecer por cima da tela.', at: 0 };
  if (kind === 'volume') return volumePopup(m.volume ?? 65, m.muted, id);
  return musicPopup(m.title ? m : { ...SILENCE, status: 'playing', title: 'Nome da música', artist: 'Artista', album: 'Álbum', length: 214, position: 72, at: Date.now() }, id);
}

/** Mostra os avisos por cima da tela no ar, um de cada vez, pelo tempo escolhido. O volume passa na frente. */
@Injectable({ providedIn: 'root' })
export class Balloons {
  private readonly media = inject(MultimediaState);
  private readonly player = inject(Player);
  readonly current = signal<Popup | null>(null);
  private queue: Popup[] = [];
  private timer: ReturnType<typeof setTimeout> | undefined;
  private track: string | null = null;
  private heard: string | null = null;
  private coverUrl = '';
  private cover: ImageBitmap | null = null;

  constructor() {
    listen('notice', (n) => {
      const c = this.media.config(), m = this.media.music();
      if (!c.balloons.notice.on || c.ignore.some((a) => a.toLowerCase() === n.app.toLowerCase())) return;
      // Alguns tocadores também avisam a troca de música: o balão da música já mostra isso.
      if (c.balloons.music.on && m.title && n.title === m.title) return;
      this.push({ ...n, kind: 'notice' });
    });
    effect(() => { const m = this.media.music(); untracked(() => { this.volume(m); this.song(m); }); });
    // Mudar um ajuste com o balão no ar já mostra o resultado.
    effect((clean) => {
      const n = this.current(), all = this.media.config().balloons;
      if (!n) { this.player.renderer.setOverlay(null); return; }
      const o = all[n.kind], live = layoutOf(n.kind, o.layout).live;
      this.player.renderer.setOverlay((c, w, h) => this.draw(c, w, h, o, n));
      if (live && n.music?.status === 'playing') { const t = setInterval(() => this.player.renderer.invalidate(), live); clean(() => clearInterval(t)); }
    });
  }
  private song(m: MusicState): void {
    if (m.access.state !== 'ok') { this.track = null; return; }
    const key = m.title ? `${m.player}|${m.title}|${m.artist}` : '', old = this.track, shown = this.current();
    // A música que já tocava quando o app abriu não é novidade. Capa, pausa e tempo atualizam o balão que está no ar.
    if (old === key) { if (shown?.kind === 'music' && shown.music?.title === m.title) this.paint(musicPopup(m, shown.id)); return; }
    if (m.status !== 'playing' && old !== null) return;
    this.track = key;
    if (old !== null && key && this.media.config().balloons.music.on) this.push(musicPopup(m));
  }
  private volume(m: MusicState): void {
    if (m.access.state !== 'ok' || m.volume === null) { this.heard = null; return; }
    const now = `${m.volume}|${m.muted}`, old = this.heard;
    this.heard = now;
    if (old !== null && old !== now && this.media.config().balloons.volume.on) this.push(volumePopup(m.volume, m.muted), true);
  }
  /** Mostra um exemplo de cada tipo pedido, um depois do outro, mesmo dos que estão desligados. */
  test(kinds: Kind[] = KINDS): void {
    this.queue = kinds.slice(1).map((k) => example(k, this.media.music()));
    this.show(example(kinds[0], this.media.music()));
  }

  private push(n: Popup, now = false): void {
    const cur = this.current();
    this.queue = this.queue.filter((q) => q.id !== n.id);
    if (cur?.id === n.id) { this.show(n); return; }
    if (now) {
      // O que foi interrompido volta depois do volume.
      if (cur && cur.kind !== 'volume') this.queue.unshift(cur);
      this.show(n);
      return;
    }
    this.queue = [...this.queue, n].slice(-WAITING);
    if (!cur) this.next();
  }
  private next(): void { const n = this.queue.shift(); if (n) this.show(n); else this.current.set(null); }
  private show(n: Popup): void {
    clearTimeout(this.timer);
    this.paint(n);
    this.timer = setTimeout(() => this.next(), Math.max(1, this.media.config().balloons[n.kind].seconds) * 1000);
  }
  private paint(n: Popup): void { this.current.set(n); if (n.kind === 'music') this.load(n.music?.cover ?? ''); }
  private load(url: string): void {
    if (url === this.coverUrl) return;
    this.coverUrl = url;
    this.cover?.close();
    this.cover = null;
    if (url) fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(new Error(url)))).then((b) => createImageBitmap(b))
      .then((i) => { if (this.coverUrl === url) { this.cover = i; this.player.renderer.invalidate(); } else i.close(); }).catch(() => undefined);
  }
  private draw(ctx: Ctx, w: number, h: number, o: Balloon, n: Popup): void {
    drawBalloon(ctx, w, h, o, n, fontFamily(o.font, () => this.player.renderer.invalidate()).family ?? 'Noto Sans', this.cover);
  }
}
