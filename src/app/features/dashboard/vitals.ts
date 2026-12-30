import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import type { SensorSnapshot } from '@shared/types';
import { AppState } from '../../core/app-state';
import { invoke, listen } from '../../core/desktop';
import { humanBytes, readSensor } from '../../engine/format';

const POINTS = 60;
const RATES = ['NET.ETH.DOWNLOAD', 'NET.WLO.DOWNLOAD', 'NET.ETH.UPLOAD', 'NET.WLO.UPLOAD'];
const NEEDS = ['CPU.PERCENTAGE', 'CPU.TEMPERATURE', 'GPU.PERCENTAGE', 'GPU.TEMPERATURE', 'MEMORY.VIRTUAL', 'MEMORY.USED', 'DISK.PERCENT', 'DISK.FREE', ...RATES];
const TRACKS = { cpu: 'CPU.PERCENTAGE', gpu: 'GPU.PERCENTAGE', memory: 'MEMORY.VIRTUAL' };
type Track = keyof typeof TRACKS | 'net';

const num = (s: SensorSnapshot, id: string): number | null => { const v = s[id]; return typeof v === 'number' && Number.isFinite(v) ? v : null; };
/** Cabo e Wi-Fi somados: a pessoa quer saber da internet, não da placa. */
const sum = (s: SensorSnapshot, ids: string[]): number | null => { const l = ids.map((i) => num(s, i)).filter((v) => v !== null); return l.length ? l.reduce((a, b) => a + b, 0) : null; };

/** O último minuto das leituras. Continua guardado ao trocar de página; só é lido com o Painel aberto. */
@Injectable({ providedIn: 'root' })
export class VitalsHistory {
  readonly snap = signal<SensorSnapshot>({});
  readonly tracks = signal<Record<Track, number[]>>({ cpu: [], gpu: [], memory: [], net: [] });
  sample(): void {
    const s = this.snap();
    this.tracks.update((t) => {
      const add = (k: Track, v: number | null) => (v === null ? t[k] : [...t[k], v].slice(-POINTS));
      return { cpu: add('cpu', num(s, TRACKS.cpu)), gpu: add('gpu', num(s, TRACKS.gpu)), memory: add('memory', num(s, TRACKS.memory)), net: add('net', sum(s, RATES.slice(0, 2))) };
    });
  }
}

/** Como está o computador agora, com o último minuto em gráfico. */
@Component({
  selector: 'app-vitals',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', 'aria-label': 'O computador agora' },
  template: `
    @for (c of cells(); track c.name) {
      <div class="cell" [title]="c.tip ?? ''">
        @if (c.line) { <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="area" [attr.d]="c.line + ' L100 100 L' + c.from + ' 100 Z'" /><path class="line" [attr.d]="c.line" /></svg> }
        @if (c.fill !== undefined) { <span class="fill"><span [style.width.%]="c.fill"></span></span> }
        <span class="name">{{ c.name }}</span><strong>{{ c.value }}</strong><span class="more ellipsis">{{ c.more }}</span>
      </div>
    }
  `,
  styles: `
    :host { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr) }
    .cell { position: relative; overflow: hidden; display: grid; grid-template: auto auto / auto minmax(0, 1fr); align-content: start; column-gap: 10px; align-items: baseline; padding: 12px 18px; height: 104px } .cell + .cell { border-left: 1px solid light-dark(#0000001a, #ffffff14) }
    .name { grid-column: 1 / -1; color: var(--muted); font-size: 13px } strong { font-size: 26px; line-height: 1.2; font-weight: 600; letter-spacing: -.02em; font-variant-numeric: tabular-nums; white-space: nowrap } .more { color: var(--muted); font-size: 13px; font-variant-numeric: tabular-nums }
    svg { position: absolute; inset: 42% 0 0; width: 100%; height: 58% } .area { fill: var(--tint); opacity: .2 } .line { fill: none; stroke: var(--tint); stroke-width: 1.75; vector-effect: non-scaling-stroke }
    .fill { position: absolute; left: 18px; right: 18px; bottom: 18px; height: 6px; border-radius: 3px; background: light-dark(#0000001a, #ffffff1f); overflow: hidden } .fill span { display: block; height: 100%; border-radius: 3px; background: var(--tint) }
  `,
})
export class Vitals {
  private readonly state = inject(AppState);
  private readonly history = inject(VitalsHistory);
  constructor() {
    void invoke('sensors:need', 'painel', NEEDS);
    void invoke('sensors:latest').then((s) => this.history.snap.set(s));
    const off = listen('sensors:data', (s) => this.history.snap.set({ ...s })), timer = setInterval(() => this.history.sample(), 1000);
    inject(DestroyRef).onDestroy(() => { off(); clearInterval(timer); void invoke('sensors:need', 'painel', []); });
  }
  protected readonly cells = computed(() => {
    const s = this.history.snap(), t = this.history.tracks();
    const text = (id: string, p = {}) => (num(s, id) === null ? '' : (readSensor(id, s, { MIN_SIZE: 0, ...p }, this.state.info().locale, false).text ?? '').trim());
    const rate = (ids: string[]) => { const v = sum(s, ids); if (v === null) return ''; const [n, u] = humanBytes(v); return `${n.replace('.', ',')} ${u === 'B' ? 'B' : `${u}B`}/s`; };
    const cell = (name: string, value: string, more: string, extra: { line?: string; from?: number; fill?: number; tip?: string } = {}) => ({ name, value: value || '–', more, ...extra });
    const down = rate(RATES.slice(0, 2)), up = rate(RATES.slice(2));
    return [
      cell('Processador', text('CPU.PERCENTAGE'), text('CPU.TEMPERATURE'), path(t.cpu, 100)),
      cell('Placa de vídeo', text('GPU.PERCENTAGE'), text('GPU.TEMPERATURE'), path(t.gpu, 100)),
      cell('Memória', text('MEMORY.VIRTUAL'), text('MEMORY.USED', { UNIT: 'G' }).replace('.', ',').replace(/ G$/, ' GB'), path(t.memory, 100)),
      cell('Rede', down, up && `↑ ${up}`, { ...path(t.net, Math.max(50_000, ...t.net) * 1.1), tip: `Recebendo ${down || '–'}, enviando ${up || '–'}` }),
      cell('Disco', text('DISK.PERCENT'), text('DISK.FREE') && `${text('DISK.FREE').replace(/ G$/, ' GB')} livres`, { fill: num(s, 'DISK.PERCENT') ?? undefined }),
    ];
  });
}
/** O mais novo encosta na direita; enquanto não há um minuto de leituras, a esquerda fica vazia. */
function path(v: number[], top: number): { line?: string; from?: number } {
  if (v.length < 2) return {};
  const x = (i: number) => 100 - ((v.length - 1 - i) * 100) / (POINTS - 1);
  return { from: x(0), line: v.map((n, i) => `${i ? 'L' : 'M'}${x(i).toFixed(2)} ${(98 - (Math.min(n, top) / top) * 94).toFixed(1)}`).join(' ') };
}
