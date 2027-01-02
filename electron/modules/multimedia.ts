/**
 * Música, volume e avisos do computador. Nada é lido até a pessoa permitir em Configurações > Multimídia.
 * Os avisos ficam só na memória: nunca são gravados nem saem do computador.
 */
import { type Access, type Notice, plainText } from '../../shared/multimedia.ts';
import type { AppModule } from '../core/context.ts';
import { BusWatch, hasBus, NO_BUS } from '../core/user-bus.ts';
import { deniedText, WindowsMedia, winNotice } from '../core/windows-media.ts';
import { Music } from './music.ts';
import { needed } from './sensors.ts';

const OFF: Access = { state: 'off', message: '' }, KEEP = 20;
let music: Music | null = null;
let watch: BusWatch | WindowsMedia | null = null;

/** O pedido Notify(app, substitui, ícone, título, texto, ações, dicas, tempo) que um programa faz ao sistema. */
export function noticeOf(m: any): Notice | null {
  const d = m?.payload?.data;
  if (m?.type !== 'method_call' || !Array.isArray(d) || typeof d[3] !== 'string') return null;
  const app = plainText(String(d[0] ?? '')), title = plainText(d[3]), body = plainText(String(d[4] ?? '')).slice(0, 600);
  return title || body ? { id: Number(d[1]) > 0 ? `${app}:${d[1]}` : `${m.sender ?? ''}:${m.cookie ?? Date.now()}`, app, title: title.slice(0, 200), body, at: Date.now() } : null;
}

export const multimediaModule: AppModule = {
  id: 'multimedia',
  setup(ctx) {
    let access = OFF, recent: Notice[] = [];
    const set = (a: Access) => { access = a; ctx.emit('notices:access', a); };
    music = new Music((s) => ctx.emit('music:changed', s), (v) => ctx.bus.emit('sensors:publish', v), needed);
    const arrived = (n: Notice) => {
      recent = [n, ...recent.filter((x) => x.id !== n.id)].slice(0, KEEP);
      ctx.emit('notice', n);
    };
    const windows = process.platform === 'win32';
    watch = windows ? new WindowsMedia('notices', (m) => {
      if (m.type === 'state') set(m.ok ? { state: 'ok', message: '' } : { state: 'blocked', message: deniedText(m.why) });
      const n = m.type === 'notice' ? winNotice(m) : null;
      if (n) arrived(n);
    }) : new BusWatch(["type='method_call',interface='org.freedesktop.Notifications',member='Notify'"], (m) => {
      const n = noticeOf(m), last = recent[0];
      // Um intermediário pode repassar o mesmo aviso: vale só um.
      if (!n || (last && last.title === n.title && last.body === n.body && n.at - last.at < 700)) return;
      arrived(n);
    }, (ok, why) => set(ok ? { state: 'ok', message: '' } : { state: 'blocked', message: `O sistema não deixou ler os avisos: ${why}` }));

    let was = false;
    const sync = () => {
      const s = ctx.settings.get().multimedia;
      music!.enable(s.music);
      if (s.notices === was) return;
      was = s.notices;
      if (!was) { watch!.stop(); recent = []; set(OFF); }
      else if (windows || hasBus()) watch!.start();
      else set({ state: 'blocked', message: NO_BUS });
    };
    ctx.handle('music:state', () => music!.state);
    ctx.handle('music:command', (what, value) => music!.command(what, value));
    ctx.handle('music:volume', (v) => music!.setVolume(v));
    ctx.handle('notices:state', () => ({ access, recent }));
    ctx.bus.on('config:changed', sync);
    sync();
  },
  dispose() { music?.enable(false); watch?.stop(); },
};
