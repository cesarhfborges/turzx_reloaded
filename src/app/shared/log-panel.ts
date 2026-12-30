import { afterNextRender, afterRenderEffect, ChangeDetectionStrategy, Component, computed, ElementRef, inject, Injector, signal, viewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Tooltip } from 'primeng/tooltip';
import { filterLogs, LEVELS, logDay, type LogEntry, logText, logTime } from '@shared/logs';
import { AppState } from '../core/app-state';
import { Logs } from '../core/logs';
import { Divider } from './divider';

/** Painel de logs, encaixado acima da barra de status como as ferramentas do navegador (F12). */
@Component({
  selector: 'app-log-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Divider, FormsModule, Tooltip],
  host: { id: 'logs', role: 'region', 'aria-label': 'Logs do app', '[style.height.px]': 'logs.height()', '(keydown)': 'key($event)' },
  template: `
    <app-divider [flat]="true" label="Altura do painel de logs" [value]="logs.height()" (begin)="from = logs.height()" (moved)="logs.resize(from - $event)" (back)="logs.resize()" />
    <div class="tools" role="toolbar" aria-label="Ferramentas dos logs">
      <strong>Logs</strong>
      <button type="button" class="tool" aria-label="Limpar logs" pTooltip="Limpar" tooltipPosition="top" [disabled]="!logs.entries().length" (click)="logs.clear()"><i class="pi pi-ban" aria-hidden="true"></i></button>
      <span class="find"><i class="pi pi-filter" aria-hidden="true"></i><input #find type="text" placeholder="Filtrar (use -palavra para excluir)" aria-label="Filtrar logs" [ngModel]="text()" (ngModelChange)="text.set($event)" /></span>
      <select aria-label="Parte do app" [ngModel]="source()" (ngModelChange)="source.set($event)">
        <option value="">Todas as partes</option>
        @for (s of sources(); track s) { <option [value]="s">{{ s }}</option> }
      </select>
      @for (l of levels; track l.id) {
        <button type="button" class="level" [class]="l.id" [class.on]="logs.levels().includes(l.id)" [attr.aria-pressed]="logs.levels().includes(l.id)" [attr.aria-label]="l.label + ': ' + logs.counts()[l.id]" (click)="logs.toggleLevel(l.id)">
          <i class="pi" [class]="l.icon" aria-hidden="true"></i><span class="name">{{ l.label }}</span> {{ logs.counts()[l.id] }}
        </button>
      }
      <span class="grow"></span>
      <button type="button" class="tool" aria-label="Copiar os logs mostrados" pTooltip="Copiar os mostrados" tooltipPosition="top" [disabled]="!shown().length" (click)="copy()"><i class="pi pi-copy" aria-hidden="true"></i></button>
      <button type="button" class="tool" aria-label="Salvar todos os logs em arquivo" pTooltip="Salvar todos em arquivo" tooltipPosition="top" [disabled]="!logs.entries().length" (click)="logs.save()"><i class="pi pi-download" aria-hidden="true"></i></button>
      <button type="button" class="tool" aria-label="Fechar logs" pTooltip="Fechar (F12)" tooltipPosition="left" (click)="logs.open.set(false)"><i class="pi pi-times" aria-hidden="true"></i></button>
    </div>
    <div class="list" #list tabindex="0" role="log" aria-live="off" aria-label="Registros" (scroll)="scrolled()">
      @for (e of shown(); track e.id) {
        <div class="entry" [class]="e.level">
          @if (e.detail) {
            <button type="button" class="more" [attr.aria-expanded]="opened().has(e.id)" aria-label="Detalhes do registro" (click)="toggle(e.id)"><i class="pi" [class]="opened().has(e.id) ? 'pi-chevron-down' : 'pi-chevron-right'" aria-hidden="true"></i></button>
          } @else { <span></span> }
          <time [title]="when(e)">{{ time(e.at) }}</time>
          <i class="pi mark" [class]="icons[e.level]" role="img" [attr.aria-label]="names[e.level]"></i>
          <div class="text"><span class="copy">{{ e.text }}</span>@if (e.count > 1) { <b [title]="when(e)">{{ e.count }}</b> }
            @if (e.detail && opened().has(e.id)) { <pre class="copy">{{ e.detail }}</pre> }
          </div>
          <span class="source">{{ e.source }}</span>
        </div>
      } @empty { <p class="muted none">{{ logs.entries().length ? 'Nenhum registro com este filtro.' : 'Nada registrado ainda.' }}</p> }
    </div>
    @if (!stick() && shown().length) { <button type="button" class="end" (click)="toEnd()"><i class="pi pi-arrow-down" aria-hidden="true"></i> Mais recentes</button> }
  `,
  styles: `
    :host { position: relative; flex: none; display: flex; flex-direction: column; min-height: 0; max-height: 65vh; background: var(--panel) }
    app-divider { flex: none; height: 1px }
    .tools { display: flex; align-items: center; gap: 4px; flex: none; height: 36px; padding: 0 8px 0 14px; border-bottom: 1px solid var(--line); font-size: 12px; white-space: nowrap }
    strong { font-weight: 600; margin-right: 4px } .tool { width: 26px; height: 26px } .tool .pi { font-size: 13px }
    .find { position: relative; flex: 0 1 260px; min-width: 110px } .find i { position: absolute; left: 8px; top: 7px; font-size: 11px; color: var(--muted) }
    input, select { height: 25px; border: 1px solid var(--line); border-radius: 4px; background: var(--control); color: var(--text); font: inherit } input { width: 100%; padding: 0 8px 0 25px } select { padding: 0 4px; max-width: 140px }
    .level { display: inline-flex; align-items: center; gap: 5px; height: 25px; padding: 0 8px; border: 1px solid transparent; border-radius: 4px; background: none; color: var(--muted); cursor: pointer; font-variant-numeric: tabular-nums; opacity: .65 }
    .level .pi { font-size: 12px } .level:hover { background: light-dark(#eee, #333) } .level.on { border-color: var(--line); background: var(--control); color: var(--text); opacity: 1 }
    .error.on .pi, .error .mark { color: var(--bad) } .warn.on .pi, .warn .mark { color: var(--warn) } .info.on .pi, .info .mark { color: var(--accent) }
    .list { flex: 1; min-height: 0; overflow: auto; font: 12px/18px ui-monospace, 'Noto Sans Mono', Consolas, monospace } .list:focus-visible { outline-offset: -2px }
    .entry { display: grid; grid-template-columns: 16px 84px 14px minmax(0, 1fr) auto; gap: 8px; align-items: start; padding: 2px 14px 2px 8px; border-bottom: 1px solid light-dark(#f0f0f0, #2c2c2c); content-visibility: auto; contain-intrinsic-size: auto 23px }
    .entry:hover { background: light-dark(#f5f5f5, #2a2a2a) } .entry.warn { color: inherit; background: light-dark(#fff8e6, #332b1a) } .entry.error { background: light-dark(#fdeeee, #3a2323) } .entry.error .text { color: var(--bad) } .entry.debug .text { color: var(--muted) }
    .more { width: 16px; height: 18px; padding: 0; border: 0; background: none; color: var(--muted); cursor: pointer } .more .pi { font-size: 10px } .mark { font-size: 12px; line-height: 18px; color: var(--muted) }
    time, .source { color: var(--muted); font-variant-numeric: tabular-nums } .text { overflow-wrap: anywhere; white-space: pre-wrap }
    b { margin-left: 8px; padding: 0 6px; border-radius: 9px; background: var(--muted); color: var(--panel); font-size: 11px; font-weight: 600 }
    pre { margin: 2px 0 4px; font: inherit; white-space: pre-wrap; color: var(--muted) } .none { padding: 14px }
    .end { position: absolute; right: 22px; bottom: 10px; padding: 4px 12px; border: 1px solid var(--line); border-radius: 20px; background: var(--control); color: var(--text); font-size: 12px; cursor: pointer; box-shadow: 0 2px 8px #0004 } .end .pi { font-size: 11px }
    @media (max-width: 1100px) { .name { display: none } }
  `,
})
export class LogPanel {
  protected readonly logs = inject(Logs);
  private readonly state = inject(AppState);
  private readonly injector = inject(Injector);
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  private readonly find = viewChild.required<ElementRef<HTMLInputElement>>('find');
  protected readonly levels = LEVELS;
  protected readonly icons = Object.fromEntries(LEVELS.map((l) => [l.id, l.icon]));
  protected readonly names = { error: 'Erro', warn: 'Aviso', info: 'Informação', debug: 'Detalhe' };
  protected readonly time = logTime;
  protected readonly text = signal('');
  protected readonly source = signal('');
  protected readonly opened = signal<ReadonlySet<number>>(new Set());
  /** Acompanha os mais recentes até a pessoa rolar para cima. */
  protected readonly stick = signal(true);
  protected from = 0;
  protected readonly sources = computed(() => [...new Set([...this.logs.entries().map((e) => e.source), ...(this.source() ? [this.source()] : [])])].sort((a, b) => a.localeCompare(b, 'pt-BR')));
  protected readonly shown = computed(() => filterLogs(this.logs.entries(), { levels: this.logs.levels(), source: this.source(), text: this.text() }));

  constructor() {
    afterNextRender(() => this.find().nativeElement.focus());
    afterRenderEffect(() => { this.shown(); this.logs.height(); if (this.stick()) this.bottom(); });
  }
  private bottom(): void { const l = this.list().nativeElement; l.scrollTop = l.scrollHeight; }
  protected toEnd(): void { this.stick.set(true); this.bottom(); }
  protected scrolled(): void { const l = this.list().nativeElement; this.stick.set(l.scrollHeight - l.scrollTop - l.clientHeight < 30); }
  protected toggle(id: number): void {
    this.opened.update((s) => { const n = new Set(s); if (!n.delete(id)) n.add(id); return n; });
    // Se o que abriu passou do fim da lista, ela para de correr, para a pessoa ler.
    afterNextRender(() => this.scrolled(), { injector: this.injector });
  }
  protected when(e: LogEntry): string { return `${logDay(e.at)} ${logTime(e.at)}${e.count > 1 ? `. ${e.count} vezes, última às ${logTime(e.last)}` : ''}`; }
  protected async copy(): Promise<void> {
    const n = this.shown().length;
    if (await this.state.attempt(async () => { await navigator.clipboard.writeText(logText(this.shown())); return true; })) this.state.notify(n === 1 ? '1 registro copiado' : `${n} registros copiados`);
  }
  protected key(e: KeyboardEvent): void {
    // As teclas usadas aqui não podem mexer na tela aberta no editor; só F12 segue adiante.
    if (e.key !== 'F12') e.stopPropagation();
    if (e.key !== 'Escape' || (e.target as HTMLElement).tagName === 'SELECT') return;
    if (this.text()) this.text.set(''); else this.logs.open.set(false);
  }
}
