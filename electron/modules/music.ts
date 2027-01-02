/** O que está tocando em qualquer programa que siga o padrão MPRIS (Spotify, navegadores, VLC, Rhythmbox...) e o volume do computador. No Windows, o mesmo pelos controles de mídia do sistema. */
import { log } from '../core/log.ts';
import type { ChildProcess } from 'node:child_process';
import { basename } from 'node:path';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { net } from 'electron';
import { clock, type MusicState, positionAt, SILENCE } from '../../shared/multimedia.ts';
import type { SensorSnapshot } from '../../shared/types.ts';
import { run, which } from '../core/run.ts';
import { BusWatch, call, hasBus, listener, NO_BUS } from '../core/user-bus.ts';
import { deniedText, programName, WindowsMedia, type WinMessage, type WinSession } from '../core/windows-media.ts';

const PREFIX = 'org.mpris.MediaPlayer2.', PATH = '/org/mpris/MediaPlayer2', PLAYER = 'org.mpris.MediaPlayer2.Player';
const STATUS = { playing: 'Tocando', paused: 'Em pausa', stopped: '' };
const LIMIT = 12 << 20;

/** O formato vem do conteúdo: o YouTube, por exemplo, manda AVIF em um endereço que termina em .jpg. */
export const sniff = (b: Uint8Array): string | null =>
  b[0] === 0xff && b[1] === 0xd8 ? 'image/jpeg' : b[0] === 0x89 && b[1] === 0x50 ? 'image/png' : b[0] === 0x47 && b[1] === 0x49 ? 'image/gif'
    : b[0] === 0x52 && b[8] === 0x57 && b[9] === 0x45 ? 'image/webp'
      : /^ftypavi[fs]/.test(String.fromCharCode(...b.subarray(4, 12))) ? 'image/avif' : b[0] === 0x42 && b[1] === 0x4d ? 'image/bmp' : null;
/** Onde procurar a capa, em ordem. Um vídeo do YouTube tem miniatura mesmo quando o navegador não informa a capa ou guarda em uma pasta fechada. */
export function coverSources(m: Record<string, unknown>): string[] {
  const video = String(m['xesam:url'] ?? '').match(/^https:\/\/(?:(?:www|m|music)\.youtube\.com\/(?:watch\?(?:[^#]*&)?v=|shorts\/)|youtu\.be\/)([\w-]{11})(?![\w-])/)?.[1];
  return [String(m['mpris:artUrl'] ?? ''), video ? `https://i.ytimg.com/vi/${video}/mqdefault.jpg` : ''].filter(Boolean);
}
let art: { id: number; /** Os endereços tentados, juntos. */ key: string; type: string; bytes: Uint8Array<ArrayBuffer> } = { id: 0, key: '', type: '', bytes: new Uint8Array() };
/** A capa atual, servida para a janela em app://ui/capa/número. */
export const coverFile = (id: string): Response => (Number(id) === art.id && art.bytes.length ? new Response(art.bytes, { headers: { 'Content-Type': art.type } }) : new Response('', { status: 404 }));

async function fetchCover(url: string): Promise<Uint8Array<ArrayBuffer>> {
  if (url.startsWith('file:')) { const f = fileURLToPath(url); if ((await stat(f)).size > LIMIT) throw new Error('grande demais'); return new Uint8Array(await readFile(f)); }
  if (!/^(https?|data):/.test(url)) throw new Error('endereço desconhecido');
  const r = await net.fetch(url, { signal: AbortSignal.timeout(8000), credentials: 'omit' });
  if (!r.ok || Number(r.headers.get('content-length') ?? 0) > LIMIT) throw new Error(`resposta ${r.status}`);
  return new Uint8Array(await r.arrayBuffer());
}

/** O volume da saída de som em uso. */
const mixer = {
  tool: undefined as 'pactl' | 'wpctl' | null | undefined,
  find() { return (this.tool ??= process.platform !== 'linux' ? null : which('pactl') ? 'pactl' : which('wpctl') ? 'wpctl' : null); },
  async read(): Promise<{ volume: number | null; muted: boolean }> {
    const t = this.find(), c = (...a: string[]) => run('env', ['LC_ALL=C', ...a]);
    if (!t) return { volume: null, muted: false };
    if (t === 'pactl') {
      const [v, m] = await Promise.all([c('pactl', 'get-sink-volume', '@DEFAULT_SINK@'), c('pactl', 'get-sink-mute', '@DEFAULT_SINK@')]);
      return { volume: Number(v.match(/(\d+)%/)?.[1] ?? NaN), muted: /yes/i.test(m) };
    }
    const v = await c('wpctl', 'get-volume', '@DEFAULT_AUDIO_SINK@');
    return { volume: Math.round(Number(v.match(/[\d.]+/)?.[0] ?? NaN) * 100), muted: /MUTED/.test(v) };
  },
  async set(percent: number) {
    const p = `${Math.round(Math.max(0, Math.min(100, percent)))}%`;
    if (this.find() === 'pactl') await run('pactl', ['set-sink-volume', '@DEFAULT_SINK@', p]);
    else if (this.find()) await run('wpctl', ['set-volume', '@DEFAULT_AUDIO_SINK@', p]);
  },
  async mute() {
    if (this.find() === 'pactl') await run('pactl', ['set-sink-mute', '@DEFAULT_SINK@', 'toggle']);
    else if (this.find()) await run('wpctl', ['set-mute', '@DEFAULT_AUDIO_SINK@', 'toggle']);
  },
};

const WIN_STATUS: Record<string, MusicState['status']> = { Playing: 'playing', Paused: 'paused' };
/** O escolhido pela pessoa, depois o que toca, o que já estava na tela e o que está em pausa. */
export function pickSession(list: WinSession[], chosen: string, current: string): WinSession | undefined {
  const rank = (s: WinSession) => (s.id === chosen ? 0 : s.status === 'Playing' ? 1 : s.id === current ? 2 : s.status === 'Paused' ? 3 : 4);
  return [...list].sort((a, b) => rank(a) - rank(b))[0];
}

export class Music {
  state: MusicState = SILENCE;
  private on = false;
  private chosen = '';
  private track = '';
  private artWait: NodeJS.Timeout | undefined;
  private readonly names = new Map<string, string>();
  private wait: NodeJS.Timeout | undefined;
  private timer: NodeJS.Timeout | undefined;
  private sound: ChildProcess | null = null;
  private soundWait: NodeJS.Timeout | undefined;
  private ticks = 0;
  private busy = false;
  private readonly changed: (s: MusicState) => void;
  private readonly publish: (v: SensorSnapshot) => void;
  private readonly wanted: () => string[];
  private readonly watch = new BusWatch(
    [`type='signal',path='${PATH}'`, "type='signal',interface='org.freedesktop.DBus',member='NameOwnerChanged',arg0namespace='org.mpris.MediaPlayer2'"],
    // Trocar de música gera várias mensagens seguidas: lê uma vez só, quando elas acabam.
    () => { clearTimeout(this.wait); this.wait = setTimeout(() => void this.refresh(), 120); },
    async (ok, why) => {
      // Lê antes de liberar: assim a música que já tocava não parece uma troca de música.
      if (ok) await this.refresh();
      if (this.on) this.set({ access: ok ? { state: 'ok', message: '' } : { state: 'blocked', message: `O sistema não deixou ler a música: ${why}` } });
    },
  );
  /** Só existe no Windows; no Linux tudo passa pelo barramento. */
  private readonly win = process.platform === 'win32' ? new WindowsMedia('music', (m) => this.fromWindows(m)) : null;
  private sessions: WinSession[] = [];
  constructor(changed: (s: MusicState) => void, publish: (v: SensorSnapshot) => void, wanted: () => string[]) { this.changed = changed; this.publish = publish; this.wanted = wanted; }

  enable(on: boolean): void {
    if (on === this.on) return;
    this.on = on;
    clearInterval(this.timer);
    if (!on) { clearTimeout(this.artWait); clearTimeout(this.soundWait); this.sound?.kill(); this.sound = null; this.watch.stop(); this.win?.stop(); this.sessions = []; this.state = SILENCE; this.changed(this.state); this.send(); return; }
    if (this.win) { this.win.start(); this.timer = setInterval(() => this.tick(), 1000); return; }
    if (hasBus()) this.watch.start(); else this.set({ access: { state: 'blocked', message: NO_BUS } });
    this.timer = setInterval(() => this.tick(), 1000);
    this.hear();
    void this.volume();
  }
  private set(p: Partial<MusicState>): void {
    const next = { ...this.state, ...p }, was = JSON.stringify(this.state);
    this.state = next;
    if (was === JSON.stringify(next)) return;
    this.changed(next);
    this.send();
  }
  /** O pactl conta na hora quando o volume muda; sem ele, o app confere a cada segundo. */
  private hear(): void {
    if (mixer.find() !== 'pactl') return;
    const p = listener('env', ['LC_ALL=C', 'pactl', 'subscribe']);
    p.stderr!.resume();
    this.sound = p;
    p.stdout!.setEncoding('utf8').on('data', (d: string) => {
      if (!/on (sink|server) #?/.test(d)) return;
      clearTimeout(this.soundWait);
      this.soundWait = setTimeout(() => void this.volume(), 40);
    });
    p.on('error', () => undefined);
    p.on('close', () => { if (this.on && this.sound === p) { this.sound = null; this.soundWait = setTimeout(() => this.hear(), 5000); } });
  }
  private tick(): void {
    this.ticks++;
    if (!this.sound && !this.win) void this.volume();
    const want = this.wanted().some((w) => w.startsWith('MUSIC.'));
    if (!want) return;
    // Alguns programas não avisam quando a pessoa pula para outro trecho.
    if (this.ticks % 10 === 0 && this.state.player && !this.win) void this.refresh();
    if (this.state.status === 'playing') this.send();
  }
  /** Sem permissão, os itens da tela avisam que não têm leitura; com permissão e nada tocando, ficam vazios. */
  private send(): void {
    const s = this.state, ok = s.access.state === 'ok', text = (v: string) => (ok ? v : null), at = positionAt(s, Date.now()), playing = s.status !== 'stopped' && !!s.title;
    this.publish({
      'MUSIC.TITLE': text(s.title), 'MUSIC.ARTIST': text(s.artist), 'MUSIC.ALBUM': text(s.album), 'MUSIC.STATUS': text(STATUS[s.status]),
      'MUSIC.TIME': text(playing ? (s.length ? `${clock(at)} / ${clock(s.length)}` : clock(at)) : ''), 'MUSIC.PROGRESS': ok ? (playing && s.length ? (at / s.length) * 100 : 0) : null,
      'MUSIC.VOLUME': s.muted ? 0 : s.volume, 'MUSIC.COVER': text(s.cover),
    });
  }
  private async volume(): Promise<void> {
    const v = await mixer.read().catch(() => ({ volume: null, muted: false }));
    if (this.on) this.set({ ...v, volume: Number.isFinite(v.volume) ? v.volume : null });
  }
  private fromWindows(m: WinMessage): void {
    if (!this.on) return;
    if (m.type === 'state') this.set({ access: m.ok ? { state: 'ok', message: '' } : { state: 'blocked', message: deniedText(m.why) } });
    else if (m.type === 'volume') this.set({ volume: m.volume, muted: m.muted });
    else if (m.type === 'cover') this.winCover(m.key, m.data);
    else if (m.type === 'sessions') {
      // Os vídeos do próprio app não contam como música.
      const own = [basename(process.execPath).toLowerCase(), 'studio.turzx.app'];
      this.sessions = m.list.filter((s) => !own.includes(s.id.toLowerCase()));
      this.showSession();
    }
  }
  private showSession(): void {
    const s = pickSession(this.sessions, this.chosen, this.state.player), players = this.sessions.map((x) => ({ id: x.id, name: programName(x) }));
    if (!s) { clearTimeout(this.artWait); art = { id: art.id + 1, key: '', type: '', bytes: new Uint8Array() }; this.set({ ...SILENCE, access: this.state.access, volume: this.state.volume, muted: this.state.muted }); return; }
    const status = WIN_STATUS[s.status] ?? 'stopped', key = [s.id, s.title, s.artist, s.album].join('\n'), now = Date.now();
    if (key !== art.key) {
      clearTimeout(this.artWait);
      art = { id: art.id + 1, key, type: '', bytes: new Uint8Array() };
      this.askCover(s.id, key, 3, 250);
    }
    const same = s.title === this.state.title && status === this.state.status && s.id === this.state.player;
    const at = status === 'playing' && s.at ? s.at : now, keep = same && Math.abs(positionAt(this.state, now) - (s.position + (now - at) / 1000)) < 1;
    this.set({
      players, player: s.id, status, title: s.title, artist: s.artist, album: s.album, length: s.length,
      ...(keep ? {} : { position: s.position, at }), cover: art.bytes.length ? `app://ui/capa/${art.id}` : '',
      can: { next: s.next, previous: s.previous, seek: s.seek && s.length > 0 },
    });
  }
  /** O programa costuma informar o título antes da capa: pergunta de novo enquanto ela não chega. */
  private askCover(id: string, key: string, times: number, wait: number): void {
    this.artWait = setTimeout(() => {
      if (!this.on || art.key !== key || art.bytes.length) return;
      this.win?.send({ do: 'cover', id, key });
      if (times > 1) this.askCover(id, key, times - 1, 2000);
    }, wait);
  }
  private winCover(key: string, data: string): void {
    const bytes = new Uint8Array(Buffer.from(data, 'base64')), type = sniff(bytes);
    if (key !== art.key || !type || bytes.length > LIMIT) return;
    art = { ...art, type, bytes };
    this.set({ cover: `app://ui/capa/${art.id}` });
  }
  private async name(id: string): Promise<string> {
    let n = this.names.get(id);
    if (!n) {
      n = String((await call(id, PATH, 'org.freedesktop.DBus.Properties', 'Get', 'ss', 'org.mpris.MediaPlayer2', 'Identity').catch(() => []))[0] || id.slice(PREFIX.length).split('.')[0]);
      this.names.set(id, n);
    }
    return n;
  }
  private async refresh(): Promise<void> {
    if (this.busy) { clearTimeout(this.wait); this.wait = setTimeout(() => void this.refresh(), 200); return; }
    this.busy = true;
    try {
      const all: string[] = (await call('org.freedesktop.DBus', '/org/freedesktop/DBus', 'org.freedesktop.DBus', 'ListNames'))[0] ?? [];
      const ids = all.filter((n) => n.startsWith(PREFIX) && !n.endsWith(`instance${process.pid}`));
      const read = (await Promise.all(ids.map(async (id) => {
        const p = (await call(id, PATH, 'org.freedesktop.DBus.Properties', 'GetAll', 's', PLAYER).catch(() => []))[0];
        return p ? { id, name: await this.name(id), p } : null;
      }))).filter((x) => x !== null);
      if (!this.on) return;
      const rank = (x: (typeof read)[number]) => (x.id === this.chosen ? 0 : x.p.PlaybackStatus === 'Playing' ? 1 : x.id === this.state.player ? 2 : x.p.PlaybackStatus === 'Paused' ? 3 : 4);
      const now = [...read].sort((a, b) => rank(a) - rank(b))[0], players = read.map(({ id, name }) => ({ id, name }));
      if (!now) { this.set({ ...SILENCE, access: this.state.access, volume: this.state.volume, muted: this.state.muted }); return; }
      const m = now.p.Metadata ?? {}, list = (v: unknown) => (Array.isArray(v) ? v.join(', ') : String(v ?? '')), from = coverSources(m), key = from.join(' ');
      this.track = String(m['mpris:trackid'] ?? '');
      if (key !== art.key) void this.cover(from);
      const length = Number(m['mpris:length'] ?? 0) / 1e6, position = Number(now.p.Position ?? 0) / 1e6, status = now.p.PlaybackStatus === 'Playing' ? 'playing' as const : now.p.PlaybackStatus === 'Paused' ? 'paused' as const : 'stopped' as const;
      const title = String(m['xesam:title'] ?? ''), same = title === this.state.title && status === this.state.status && now.id === this.state.player;
      // Diferenças de menos de 1 s são só o tempo da consulta: manter a conta antiga evita redesenhar à toa.
      const keep = same && Math.abs(positionAt(this.state, Date.now()) - position) < 1;
      this.set({
        players, player: now.id, status, title, artist: list(m['xesam:artist']), album: String(m['xesam:album'] ?? ''), length,
        ...(keep ? {} : { position, at: Date.now() }), cover: key === art.key && art.bytes.length ? `app://ui/capa/${art.id}` : '',
        can: { next: now.p.CanGoNext === true, previous: now.p.CanGoPrevious === true, seek: now.p.CanSeek === true && length > 0 && this.track.startsWith('/') },
      });
    } catch (e) { log.warn('Multimídia', `Música: ${(e as Error).message}`); } finally { this.busy = false; }
  }
  private async cover(from: string[], again = 2): Promise<void> {
    const id = art.id + 1, key = from.join(' ');
    clearTimeout(this.artWait);
    art = { id, key, type: '', bytes: new Uint8Array() };
    for (const url of from) {
      try {
        const bytes = await fetchCover(url), type = sniff(bytes);
        if (art.id !== id) return;
        if (!type) throw new Error('formato de imagem desconhecido');
        if (bytes.length > LIMIT) throw new Error('grande demais');
        art = { id, key, type, bytes };
        break;
      } catch (e) {
        if (art.id !== id) return;
        log.warn('Multimídia', `Capa da música: ${(e as Error).message}`);
      }
    }
    this.set({ cover: art.bytes.length ? `app://ui/capa/${id}` : '' });
    // Rede fora do ar ou arquivo ainda sendo gravado: tenta mais um pouco, enquanto for a mesma música.
    if (from.length && !art.bytes.length && again) this.artWait = setTimeout(() => { if (this.on && art.id === id) void this.cover(from, again - 1); }, 4000);
  }
  async command(what: 'toggle' | 'next' | 'previous' | 'seek' | 'player', value?: number | string): Promise<void> {
    if (what === 'player') { this.chosen = String(value ?? ''); if (this.win) { this.showSession(); return; } await this.refresh(); return; }
    const id = this.state.player;
    if (!id || !this.on) return;
    if (this.win) {
      const to = Math.max(0, Math.min(this.state.length, Number(value) || 0));
      this.win.send({ do: what, id, value: what === 'seek' ? to : undefined });
      // O programa pode levar segundos para informar a nova posição.
      if (what === 'seek') this.set({ position: to, at: Date.now() });
      return;
    }
    if (what === 'seek') {
      const to = Math.max(0, Math.min(this.state.length, Number(value) || 0));
      await call(id, PATH, PLAYER, 'SetPosition', 'ox', this.track, Math.round(to * 1e6));
    } else await call(id, PATH, PLAYER, { toggle: 'PlayPause', next: 'Next', previous: 'Previous' }[what]);
    setTimeout(() => void this.refresh(), 150);
  }
  async setVolume(v: number | 'mute'): Promise<void> {
    if (!this.on) return;
    if (this.win) { this.win.send(v === 'mute' ? { do: 'mute' } : { do: 'volume', value: Math.round(Math.max(0, Math.min(100, v))) }); return; }
    if (v === 'mute') await mixer.mute(); else await mixer.set(v);
    await this.volume();
  }
}
