import { CdkDrag, CdkDragHandle, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { Button } from 'primeng/button';
import { InputNumber } from 'primeng/inputnumber';
import { InputText } from 'primeng/inputtext';
import { Tag } from 'primeng/tag';
import { CATEGORIES, SENSORS } from '@shared/catalog';
import type { CustomSensor, HwLib, SensorSnapshot } from '@shared/types';
import { AppState } from '../../core/app-state';
import { invoke, listen } from '../../core/desktop';
import { readSensor } from '../../engine/format';

/** Instalador do que falta, leitura ao vivo de cada sensor e sensores personalizados. */
@Component({
  selector: 'app-sensors-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, CdkDrag, CdkDragHandle, CdkDropList, FormsModule, InputNumber, InputText, Tag],
  template: `
    <div class="head"><h2>Bibliotecas e permissões</h2>
      @if (missing().length > 1) { <p-button size="small" label="Instalar tudo que falta" icon="pi pi-download" [loading]="!!busy()" (onClick)="ask(missing())" /> }
      <p-button size="small" severity="secondary" [text]="true" icon="pi pi-refresh" label="Verificar de novo" (onClick)="load()" /></div>
    @for (l of libs(); track l.id) {
      <div class="lib">
        <i class="pi" [class.pi-check-circle]="l.installed" [class.pi-exclamation-circle]="!l.installed" [class.ok]="l.installed" [class.warn]="!l.installed && !l.optional" aria-hidden="true"></i>
        <div class="grow"><strong>{{ l.name }}</strong> <span class="muted"> {{ l.purpose }}</span><br /><small class="muted">{{ l.detail }}</small></div>
        @if (l.installed) { <p-tag severity="success" value="Pronto" /> }
        @else if (l.canInstall) { <p-button size="small" [label]="l.action ?? 'Instalar'" [loading]="busy() === l.id" [disabled]="!!busy()" (onClick)="ask([l])" /> }
        @else { <p-tag severity="secondary" value="Instalação manual" /> }
      </div>
    } @empty { <p class="muted">Verificando…</p> }
    @if (log()) { <pre class="log scroll copy" aria-live="polite">{{ log() }}</pre> }

    <h2 class="gap">O que está sendo lido agora</h2>
    <div class="live">
      @for (r of readings(); track r.id) { <div><span class="muted ellipsis">{{ r.label }}</span><b [class.none]="r.text === null">{{ r.text ?? 'sem leitura' }}</b></div> }
    </div>

    <h2 class="gap">Sensores personalizados</h2>
    <p class="muted">Qualquer comando do computador pode virar um dado na tela. A primeira linha do resultado é mostrada, e o número dela alimenta barras e gráficos.</p>
    <div cdkDropList cdkDropListLockAxis="y" (cdkDropListDropped)="order($event.previousIndex, $event.currentIndex)">
    @for (c of custom(); track c.id; let i = $index) {
      <div class="custom" cdkDrag>
        <button type="button" class="grab" cdkDragHandle title="Arraste para ordenar (ou Alt + ↑ ↓)" [attr.aria-label]="'Mudar a posição de ' + (c.label || 'sensor')" (keydown.alt.arrowup)="$event.preventDefault(); order(i, i - 1)" (keydown.alt.arrowdown)="$event.preventDefault(); order(i, i + 1)"><i class="pi pi-bars"></i></button>
        <input pInputText placeholder="Nome" aria-label="Nome do sensor" [ngModel]="c.label" (ngModelChange)="edit(i, { label: $event })" />
        <input pInputText class="grow mono" placeholder="Comando, ex.: cat /proc/loadavg" aria-label="Comando" [ngModel]="c.command" (ngModelChange)="edit(i, { command: $event })" />
        <input pInputText class="unit" placeholder="Unid." aria-label="Unidade" [ngModel]="c.unit" (ngModelChange)="edit(i, { unit: $event })" />
        <p-inputnumber class="sec" ariaLabel="Intervalo em segundos" [min]="1" suffix=" s" [ngModel]="c.interval" (ngModelChange)="edit(i, { interval: $event ?? 5 })" />
        <p-button icon="pi pi-trash" severity="secondary" [text]="true" ariaLabel="Remover sensor" (onClick)="drop(i)" />
      </div>
    }
    </div>
    <div class="row"><p-button size="small" severity="secondary" icon="pi pi-plus" label="Adicionar sensor" (onClick)="add()" />
      @if (customChanged()) { <p-button size="small" label="Salvar sensores" (onClick)="saveCustom()" /> }</div>
  `,
  styles: `
    .head { display: flex; align-items: center; gap: 8px } .head h2 { flex: 1; margin: 0 }
    .lib { display: flex; align-items: center; gap: 12px; padding: 9px 4px; border-bottom: 1px solid var(--line) } .ok { color: var(--good) }
    .log { max-height: 180px; background: #0d1117; color: #c9d1d9; padding: 10px; border-radius: 6px; font-size: 12px; white-space: pre-wrap }
    .gap { margin-top: 22px } .live { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 2px 20px }
    .live div { display: flex; justify-content: space-between; gap: 8px; padding: 3px 0; border-bottom: 1px solid var(--line) } .live b { font-weight: 500; white-space: nowrap } .none { color: var(--muted); font-weight: 400 }
    .custom { display: flex; gap: 6px; margin: 8px 0; align-items: center } .unit { width: 70px } .sec { width: 84px } .mono { font-family: monospace }
    :host ::ng-deep .sec input { width: 100% }
  `,
})
export class SensorsForm {
  private readonly state = inject(AppState);
  private readonly confirm = inject(ConfirmationService);
  protected readonly libs = signal<HwLib[]>([]);
  protected readonly busy = signal('');
  protected readonly log = signal('');
  private readonly snap = signal<SensorSnapshot>({});
  protected readonly missing = computed(() => this.libs().filter((l) => l.canInstall && !l.optional));
  protected readonly readings = computed(() => {
    const s = this.snap(), locale = this.state.info().locale;
    return SENSORS.map((d) => ({ id: d.id, label: `${CATEGORIES[d.category].label} · ${d.label}`, text: readSensor(d.id, s, {}, locale, false).text?.trim() || null }));
  });
  protected readonly custom = signal<CustomSensor[]>(this.state.settings().customSensors);
  protected readonly customChanged = computed(() => JSON.stringify(this.custom()) !== JSON.stringify(this.state.settings().customSensors));

  constructor() {
    void this.load();
    void invoke('sensors:need', 'settings', SENSORS.map((d) => d.id));
    const off = [listen('sensors:data', (s) => this.snap.set(s)), listen('hwlibs:log', (t) => this.log.update((l) => (l + t).slice(-20000)))];
    inject(DestroyRef).onDestroy(() => { off.forEach((f) => f()); void invoke('sensors:need', 'settings', []); });
  }
  protected async load(): Promise<void> { this.libs.set((await this.state.attempt(() => invoke('hwlibs:list'))) ?? []); }
  protected ask(list: HwLib[]): void {
    this.confirm.confirm({
      header: list.length > 1 ? 'Instalar o que falta?' : `${list[0].action ?? 'Instalar'} ${list[0].name}?`, icon: list[0].action ? 'pi pi-play' : 'pi pi-download',
      message: `${list.some((l) => l.needsAdmin) ? 'O sistema vai pedir a sua senha. ' : ''}${list.some((l) => l.action) ? 'O app liga o servidor web dele (porta 8085), abre o programa e o deixa abrindo com o Windows. O Windows vai pedir permissão de administrador uma vez. ' : ''}Será executado: ${list.map((l) => l.command).join(' ; ')}`,
      accept: () => void this.install(list),
    });
  }
  private async install(list: HwLib[]): Promise<void> {
    for (const l of list) {
      this.busy.set(l.id);
      const r = await this.state.attempt(() => invoke('hwlibs:install', l.id));
      if (r) this.state.notify(r.message, r.ok ? 'success' : 'error');
      if (!r?.ok) break;
    }
    this.busy.set('');
    await this.load();
    void this.state.refreshInfo();
  }
  protected add(): void { this.custom.update((c) => [...c, { id: `S${Date.now().toString(36)}`, label: '', command: '', interval: 5, unit: '', min: 0, max: 100 }]); }
  protected edit(i: number, p: Partial<CustomSensor>): void { this.custom.update((c) => c.map((x, k) => (k === i ? { ...x, ...p } : x))); }
  protected order(from: number, to: number): void {
    const list = [...this.custom()];
    if (from === to || !list[from] || !list[to]) return;
    moveItemInArray(list, from, to);
    this.custom.set(list);
  }
  protected drop(i: number): void { this.custom.update((c) => c.filter((_, k) => k !== i)); }
  protected async saveCustom(): Promise<void> { await this.state.saveSettings({ customSensors: this.custom().filter((c) => c.label && c.command) }); this.custom.set(this.state.settings().customSensors); }
}
