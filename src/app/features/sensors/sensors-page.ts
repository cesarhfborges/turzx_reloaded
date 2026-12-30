import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, Injectable, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { InputText } from 'primeng/inputtext';
import { CATEGORIES, MARKET_METRICS, marketSource, SENSORS, sensorDef } from '@shared/catalog';
import type { SensorSnapshot } from '@shared/types';
import { AUTO, measureOf } from '@shared/units';
import { AppState } from '../../core/app-state';
import { invoke, listen } from '../../core/desktop';
import { readSensor } from '../../engine/format';
import { barOf, drawable, KEEP, scaleOf, tidy, trailPath } from './trail';

const BYTES = /^(MEMORY\.(USED|FREE|TOTAL)|GPU\.MEMORY_(USED|TOTAL)|DISK\.(USED|FREE|TOTAL)|NET\.)/;
/** Por que um dado pode estar sem leitura, e onde resolver. */
const HINTS: Record<string, string> = {
  weather: 'Escolha a cidade em Configurações > Clima e ping.', ping: 'Confira o endereço em Configurações > Clima e ping.',
  music: 'Aparece com a permissão ligada em Configurações > Multimídia e algo tocando.', market: 'A cotação ainda não chegou.', net: 'Escolha a placa de rede em Configurações.',
};

/** Leituras desde que a aba foi aberta. O dado escolhido continua o mesmo ao voltar para ela. */
@Injectable({ providedIn: 'root' })
export class SensorTrail {
  readonly picked = signal('CPU.PERCENTAGE');
  readonly snap = signal<SensorSnapshot>({});
  readonly trails = signal<Record<string, number[]>>({});
  private at = 0;
  add(snap: SensorSnapshot, ids: string[]): void {
    const fresh = Date.now() - this.at > 5000, old = fresh ? {} : this.trails(), next: Record<string, number[]> = {};
    for (const id of ids) { if (!drawable(sensorDef(id))) continue; const v = snap[id]; if (typeof v === 'number') next[id] = [...(old[id] ?? []).slice(1 - KEEP), v]; }
    this.at = Date.now();
    this.trails.set(next);
    this.snap.set({ ...snap });
  }
}

/** Todos os dados que o app lê, à esquerda; à direita, o escolhido em detalhe. */
@Component({
  selector: 'app-sensors-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, InputText, RouterLink],
  template: `
    <nav class="card list" aria-label="Sensores">
      <input pInputText type="search" placeholder="Buscar sensor" aria-label="Buscar sensor" [ngModel]="query()" (ngModelChange)="query.set($event)" />
      <div class="scroll rows">
        @for (g of groups(); track g.id) {
          <h2><i class="pi" [class]="g.icon" aria-hidden="true"></i>{{ g.label }}</h2>
          @for (r of g.rows; track r.id) {
            <button type="button" class="row" [class.on]="r.id === trail.picked()" [class.none]="!r.text" [attr.aria-pressed]="r.id === trail.picked()" (click)="trail.picked.set(r.id)"><span class="ellipsis">{{ r.label }}</span><span class="value ellipsis">{{ r.text || '–' }}</span></button>
          }
        } @empty { <p class="muted">Nenhum sensor com esse nome.</p> }
      </div>
    </nav>

    @let d = detail();
    <section class="card detail scroll" [attr.aria-label]="d.label">
      <header><span class="muted">{{ d.category }}</span><h1>{{ d.label }}</h1></header>
      @if (d.text) {
        <p class="big" [class.long]="d.text.length > 16">{{ d.text }}</p>
        @if (d.units.length) { <p class="units">@for (u of d.units; track u) { <span>{{ u }}</span> }</p> }
        @if (d.bar; as b) {
          <div class="meter" role="meter" aria-valuemin="0" aria-valuemax="100" [attr.aria-valuenow]="b.now" [attr.aria-label]="d.label"><span [style.width.%]="b.fill"></span></div>
          <p class="ends"><span>{{ b.left }}</span><span>{{ b.right }}</span></p>
          @if (b.note) { <p class="muted">{{ b.note }}</p> }
        }
        @if (d.chart; as c) {
          <figure [attr.aria-label]="'Gráfico de ' + d.label">
            <div class="axis" aria-hidden="true"><span>{{ c.top }}</span><span>{{ c.mid }}</span><span>{{ c.bottom }}</span></div>
            <div class="plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="grid" d="M0 0H100M0 50H100M0 100H100" />@if (c.path; as p) { <path class="area" [attr.d]="p.line + ' L100 100 L' + p.from + ' 100 Z'" /><path class="line" [attr.d]="p.line" /> }</svg></div>
            <figcaption><span>{{ c.since }}</span><span>agora</span></figcaption>
          </figure>
          <dl>@for (s of c.stats; track s.name) { <div><dt>{{ s.name }}</dt><dd>{{ s.text }}</dd></div> }</dl>
        }
      } @else {
        <div class="missing"><p>Sem leitura agora.</p><p class="muted">{{ d.hint }}</p>@if (d.settings) { <a routerLink="/configuracoes">Abrir Configurações</a> }</div>
      }
      @if (d.others.length) {
        <h2>Outros dados de {{ d.category }}</h2>
        <div class="others">
          @for (o of d.others; track o.id) {
            <button type="button" class="tile" (click)="trail.picked.set(o.id)"><span class="muted ellipsis">{{ o.label }}</span><strong class="ellipsis">{{ o.text }}</strong>
              @if (o.fill !== null) { <span class="mini"><span [style.width.%]="o.fill"></span></span> }
              @if (o.path; as p) { <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path class="area" [attr.d]="p.line + ' L100 100 L' + p.from + ' 100 Z'" /><path class="line" [attr.d]="p.line" /></svg> }</button>
          }
        </div>
      }
    </section>
  `,
  styles: `
    :host { --edge: light-dark(#00000018, #ffffff17); display: grid; grid-template: minmax(0, 1fr) / minmax(250px, 340px) minmax(0, 1fr); gap: 12px; padding: 16px 18px }
    .card { min-height: 0; border: 1px solid var(--edge); border-radius: 18px; background: light-dark(#ffffffb8, #16161694) }
    .list { display: flex; flex-direction: column; gap: 6px; padding: 12px 4px 8px 12px } .list input { margin-right: 8px } .rows { flex: 1; min-height: 0; scrollbar-gutter: stable }
    h2 { margin: 18px 0 6px; font-size: 13px; font-weight: 600; color: var(--muted) } .rows h2 { display: flex; align-items: center; gap: 8px; margin: 14px 10px 4px } .rows h2:first-child { margin-top: 6px }
    .row { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; height: 34px; padding: 0 10px; border: 0; border-radius: 8px; background: none; color: inherit; text-align: left; cursor: pointer } .row:hover { background: var(--edge) } .row.on { background: color-mix(in srgb, var(--accent) 20%, transparent); font-weight: 600 } .row.none { color: var(--muted) } .row:focus-visible { outline-offset: -2px }
    .row > :first-child { flex: 1 0 auto; max-width: 75% } .value { font-variant-numeric: tabular-nums; color: var(--muted) } .on .value { color: inherit }
    .detail { display: flex; flex-direction: column; padding: 22px 26px } .detail > * { flex: none } h1 { margin: 2px 0 0; font-size: 22px; font-weight: 600 } p { margin: 0 }
    .big { margin-top: 10px; font-size: 56px; line-height: 1.15; font-weight: 600; letter-spacing: -.03em; font-variant-numeric: tabular-nums } .big.long { font-size: 30px; letter-spacing: -.01em; overflow-wrap: anywhere }
    .units { display: flex; flex-wrap: wrap; gap: 4px 18px; margin-top: 4px; color: var(--muted); font-variant-numeric: tabular-nums }
    .detail > figure { flex: 1 0 200px; max-height: 380px; margin: 22px 0 0; display: grid; grid-template: minmax(0, 1fr) auto / auto minmax(0, 1fr); gap: 6px 12px } .axis { display: flex; flex-direction: column; justify-content: space-between; margin: -8px 0; text-align: right } .axis, figcaption { color: var(--muted); font-size: 12px; font-variant-numeric: tabular-nums; white-space: nowrap } figcaption { grid-column: 2; display: flex; justify-content: space-between }
    .plot { position: relative } .plot svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible } path { vector-effect: non-scaling-stroke } .grid { stroke: var(--edge); fill: none } .area { fill: var(--accent); opacity: .14 } .line { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round }
    .meter { height: 26px; margin-top: 26px; border-radius: 13px; background: var(--edge); overflow: hidden } .meter span, .mini span { display: block; height: 100%; border-radius: inherit; background: var(--accent); transition: width .3s } .ends { display: flex; justify-content: space-between; margin: 8px 4px 10px; color: var(--muted); font-variant-numeric: tabular-nums } .mini { position: absolute; inset: auto 14px 13px; height: 5px; border-radius: 3px; background: var(--edge); overflow: hidden }
    @media (prefers-reduced-motion: reduce) { .meter span, .mini span { transition: none } }
    dl { display: flex; gap: 36px; margin: 16px 0 0 } dt { color: var(--muted); font-size: 13px } dd { margin: 0; font-size: 18px; font-weight: 600; font-variant-numeric: tabular-nums }
    .missing { display: grid; gap: 6px; margin: 26px 0 8px; font-size: 16px } .missing a { color: var(--accent) }
    .others { display: grid; grid-template-columns: repeat(auto-fill, minmax(165px, 1fr)); gap: 10px } .tile { position: relative; overflow: hidden; display: grid; align-content: start; gap: 2px; height: 86px; padding: 10px 14px; border: 1px solid var(--edge); border-radius: 12px; background: none; color: inherit; text-align: left; cursor: pointer } .tile:hover { border-color: var(--accent) } .tile strong { font-size: 18px; font-weight: 600; font-variant-numeric: tabular-nums } .tile .muted { font-size: 13px } .tile svg { position: absolute; inset: auto 0 0; width: 100%; height: 22px } .tile .line { stroke-width: 1.5 }
  `,
})
export class SensorsPage {
  private readonly state = inject(AppState);
  protected readonly trail = inject(SensorTrail);
  protected readonly query = signal('');
  /** Os do app, os ativos acompanhados e os que a pessoa criou. */
  private readonly ids = computed(() => {
    const s = this.state.settings();
    return [...SENSORS.map((d) => d.id), ...s.market.flatMap((a) => MARKET_METRICS.filter((m) => m.id !== 'NAME').map((m) => marketSource(a.kind, a.symbol, a.currency, m.id))), ...s.customSensors.map((c) => `CUSTOM.${c.id}`)];
  });

  constructor() {
    void invoke('sensors:need', 'sensores', this.ids());
    void invoke('sensors:latest').then((s) => this.trail.snap.set({ ...s }));
    const off = listen('sensors:data', (s) => this.trail.add(s, this.ids()));
    inject(DestroyRef).onDestroy(() => { off(); void invoke('sensors:need', 'sensores', []); });
  }

  private text(id: string, snap = this.trail.snap(), unit?: string): string {
    const UNIT = unit ?? (id === 'UPTIME.SECONDS' ? 's' : measureOf(id).units.some((u) => u.id === AUTO) ? AUTO : undefined);
    const t = readSensor(id, snap, { MIN_SIZE: 0, ...(UNIT ? { UNIT } : {}) }, this.state.info().locale, false).text ?? '';
    if (id.startsWith('WEATHER.TEMP')) return tidy(t.replace(/[()]/g, ''), false);
    return typeof snap[id] === 'number' && sensorDef(id).format !== 'money' ? tidy(t, BYTES.test(id)) : t.trim();
  }
  protected readonly groups = computed(() => {
    const plain = (t: string) => t.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase(), q = plain(this.query().trim());
    const defs = this.ids().map(sensorDef);
    return Object.entries(CATEGORIES).map(([id, c]) => ({ id, ...c, rows: defs.filter((d) => d.category === id && plain(`${c.label} ${d.label}`).includes(q)).map((d) => ({ id: d.id, label: d.label, text: this.text(d.id) })) })).filter((g) => g.rows.length);
  });
  protected readonly detail = computed(() => {
    const all = this.ids(), id = all.includes(this.trail.picked()) ? this.trail.picked() : all[0], d = sensorDef(id), text = this.text(id);
    const alone = (v: number) => this.text(id, { ...this.trail.snap(), [`${id}#text`]: null, [id]: v });
    const units = measureOf(id).units.filter((u) => u.id && u.id !== AUTO).map((u) => this.text(id, undefined, u.id)).filter((t, i, l) => t && t !== text && l.indexOf(t) === i && !/^0([.,]0+)? /.test(t));
    return {
      label: d.label, category: CATEGORIES[d.category].label, text, units, chart: this.chart(id, alone), bar: this.bar(id),
      hint: id === 'GPU.FPS' ? 'O sistema não informa os quadros por segundo.' : HINTS[d.category] ?? 'Este computador não informa este dado.', settings: ['weather', 'ping', 'music', 'net'].includes(d.category),
      others: all.map(sensorDef).filter((o) => o.category === d.category && o.id !== id).map((o) => ({ id: o.id, label: o.label, text: this.text(o.id), path: this.path(o.id), fill: this.fill(o.id) })).filter((o) => o.text),
    };
  });
  private fill(id: string): number | null { const v = this.trail.snap()[barOf(id) ?? '']; return typeof v === 'number' ? Math.min(100, Math.max(0, v)) : null; }
  /** O que vai nas pontas da barra: a escala do volume, os tempos da música ou o usado e o livre do disco. */
  private bar(id: string) {
    const fill = this.fill(id);
    if (fill === null) return null;
    const base = { fill, now: Math.round(fill), left: '0%', right: '100%', note: '' };
    if (id.startsWith('DISK.')) return { ...base, left: `${this.text('DISK.USED')} usados de ${this.text('DISK.TOTAL')}`, right: `${this.text('DISK.FREE')} livres` };
    if (id === 'MUSIC.VOLUME') return base;
    const [at, end] = this.text('MUSIC.TIME').split(' / ');
    return { ...base, left: at ?? '', right: end ?? '', note: [this.text('MUSIC.TITLE'), this.text('MUSIC.ARTIST')].filter(Boolean).join(' · ') || 'Nada tocando agora.' };
  }
  /** Leituras do gráfico: as da aba, uma por segundo, ou o histórico do dia que veio com a cotação e só muda com ela. */
  private series(id: string): { v: number[]; short?: number; since?: string } {
    if (drawable(sensorDef(id))) return { v: this.trail.trails()[id] ?? [] };
    const day = this.trail.snap()[`${id}#history`];
    return Array.isArray(day) ? { v: day as number[], short: 2, since: id.startsWith('MARKET:crypto') ? 'há 24 h' : 'abertura' } : { v: [] };
  }
  private path(id: string) { const { v, short } = this.series(id); if (v.length < 2) return null; const { low, high } = scaleOf(sensorDef(id), v); return trailPath(v, low, high, short); }
  private chart(id: string, show: (v: number) => string) {
    const { v, short, since } = this.series(id);
    if (!v.length) return null;
    const { low, high } = scaleOf(sensorDef(id), v), path = trailPath(v, low, high, short), span = path?.span ?? 60, mean = Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 100) / 100;
    return {
      path, top: show(high), mid: show((low + high) / 2), bottom: show(low), since: since ?? (span < 120 ? `há ${span} s` : `há ${Math.floor(span / 60)} min`),
      stats: [{ name: 'Menor', text: show(Math.min(...v)) }, { name: 'Média', text: show(mean) }, { name: 'Maior', text: show(Math.max(...v)) }],
    };
  }
}
