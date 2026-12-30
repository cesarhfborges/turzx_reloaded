import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { InputText } from 'primeng/inputtext';
import { Select } from 'primeng/select';
import { Slider } from 'primeng/slider';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { Tooltip } from 'primeng/tooltip';
import { HW_SENSORS, modelOf, MODELS, revisionOf, sizeFromTheme, sizesOf, themeSizesFor, WEATHER_LANGS, WEATHER_UNITS } from '@shared/models';
import type { GeoPlace, StartupInfo } from '@shared/types';
import { isSamplePlace, providerOf, WEATHER_EVERY, WEATHER_PROVIDERS, weatherMinutes } from '@shared/weather';
import { hoursOf, UPDATE_HOURS } from '@shared/updates';
import { AppState } from '../../core/app-state';
import { invoke } from '../../core/desktop';

const MODEL_LABEL: Record<string, string> = { 'Simulated screen': 'Tela simulada' };
const options = (o: Record<string, string>) => Object.entries(o).map(([value, label]) => ({ value, label }));

/** Modelo, tamanho, porta, orientação e brilho: a primeira metade da janela do original. */
@Component({
  selector: 'app-display-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Select, Slider, ToggleSwitch],
  template: `
    <h2>Configuração do display</h2>
    <div class="form">
      <span>Modo simulado</span>
      <div class="row bright"><p-toggleswitch ariaLabel="Modo simulado" [ngModel]="state.settings().mock" (ngModelChange)="state.saveSettings({ mock: $event })" /><span class="muted">{{ state.settings().mock ? 'Nada é enviado ao aparelho, só à prévia' : 'As telas vão para o aparelho' }}</span></div>
      <label for="model">Modelo do display</label>
      <p-select inputId="model" [options]="models" optionLabel="label" optionValue="value" [ngModel]="model()" (ngModelChange)="setModel($event)" appendTo="body" />
      <label for="size">Tamanho do display</label>
      <p-select inputId="size" [options]="sizes()" [ngModel]="size()" (ngModelChange)="setSize($event)" appendTo="body" />
      <label for="port">Porta COM</label>
      <p-select inputId="port" [options]="ports()" optionLabel="label" optionValue="value" [disabled]="simulated()" [ngModel]="d().config.COM_PORT" (ngModelChange)="state.setDraft('config', 'COM_PORT', $event)" (onShow)="state.refreshInfo()" appendTo="body" />
      <label for="orient">Orientação</label>
      <p-select inputId="orient" [options]="orients" optionLabel="label" optionValue="value" [disabled]="simulated()" [ngModel]="d().display.DISPLAY_REVERSE" (ngModelChange)="state.setDraft('display', 'DISPLAY_REVERSE', $event)" appendTo="body" />
      <span id="bright">Brilho</span>
      <div class="row bright"><span class="pct">{{ d().display.BRIGHTNESS }}%</span>
        <p-slider class="grow" ariaLabelledBy="bright" [min]="0" [max]="100" [disabled]="simulated()" [ngModel]="d().display.BRIGHTNESS" (ngModelChange)="state.setDraft('display', 'BRIGHTNESS', $event)" /></div>
      <p class="wide warn hint">@if (hot()) { ⚠ Displays Turing 3.5" podem esquentar com brilho alto! }</p>
    </div>
  `,
  styles: `.bright { height: 34px; padding-right: 10px } .pct { width: 44px } .hint { min-height: 20px }`,
})
export class DisplayForm {
  protected readonly state = inject(AppState);
  protected readonly d = this.state.draft;
  protected readonly models = MODELS.map((value) => ({ value, label: MODEL_LABEL[value] ?? value }));
  protected readonly orients = [{ value: false, label: 'Normal' }, { value: true, label: 'Invertida' }];
  protected readonly size = computed(() => sizeFromTheme(this.state.themes().find((t) => t.name === this.d().config.THEME)?.size ?? '3.5"', this.d().display.REVISION));
  protected readonly model = computed(() => modelOf(this.d().display.REVISION, this.size()));
  protected readonly sizes = computed(() => sizesOf(this.model()));
  protected readonly simulated = computed(() => this.d().display.REVISION === 'SIMU');
  protected readonly hot = computed(() => this.d().display.BRIGHTNESS > 50 && this.model() === MODELS[0] && this.size() === '3.5"');
  protected readonly ports = computed(() => {
    const list = this.state.info().ports.map((p) => ({ value: p.path, label: p.label })), cur = String(this.d().config.COM_PORT || 'AUTO');
    return [{ value: 'AUTO', label: 'Detecção automática' }, ...list, ...(cur !== 'AUTO' && !list.some((p) => p.value === cur) ? [{ value: cur, label: `${cur} (desconectada)` }] : [])];
  });
  protected setModel(model: string): void { this.apply(model, sizesOf(model).includes(this.size()) ? this.size() : sizesOf(model)[0]); }
  protected setSize(size: string): void { this.apply(this.model(), size); }
  private apply(model: string, size: string): void {
    this.state.setDraft('display', 'REVISION', revisionOf(model, size) ?? 'A');
    const fits = this.state.themes().filter((t) => themeSizesFor(size).includes(t.size));
    if (!fits.length) this.state.notify(`Ainda não há telas para ${size}. Crie uma em "Grupos".`, 'warn');
    else if (!fits.some((t) => t.name === this.d().config.THEME)) this.state.setDraft('config', 'THEME', fits[0].name);
  }
}

/** Leitura de hardware, redes e ventoinha: a segunda metade da janela do original. */
@Component({
  selector: 'app-monitor-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, Select, Tooltip],
  template: `
    <h2>Configuração do monitor do sistema</h2>
    <div class="form">
      <label for="hw">Monitoramento de hardware</label>
      <p-select inputId="hw" [options]="libs()" optionLabel="label" optionValue="value" [ngModel]="d().config.HW_SENSORS" (ngModelChange)="state.setDraft('config', 'HW_SENSORS', $event)" appendTo="body" />
      <label for="eth">Interface Ethernet</label>
      <p-select inputId="eth" [options]="nets()" optionLabel="label" optionValue="value" [disabled]="fake()" [ngModel]="d().config.ETH || ''" (ngModelChange)="state.setDraft('config', 'ETH', $event)" appendTo="body" />
      <label for="wlo">Interface Wi-Fi</label>
      <p-select inputId="wlo" [options]="nets()" optionLabel="label" optionValue="value" [disabled]="fake()" [ngModel]="d().config.WLO || ''" (ngModelChange)="state.setDraft('config', 'WLO', $event)" appendTo="body" />
      @if (!fake() && state.info().platform === 'linux') {
        <button type="button" class="link" (click)="state.openSettings('sensores')" pTooltip="Se a ventoinha não foi detectada, escolha-a na lista. Faltou alguma? Clique para instalar o que falta.">Ventoinha da CPU (?)</button>
        <p-select ariaLabel="Ventoinha da CPU" [options]="fans()" optionLabel="label" optionValue="value" [ngModel]="d().config.CPU_FAN" (ngModelChange)="state.setDraft('config', 'CPU_FAN', $event)" (onShow)="state.refreshInfo()" appendTo="body" />
      }
    </div>
  `,
})
export class MonitorForm {
  protected readonly state = inject(AppState);
  protected readonly d = this.state.draft;
  protected readonly libs = computed(() => options(HW_SENSORS).filter((o) => o.value !== 'LHM' || this.state.info().platform === 'win32'));
  protected readonly fake = computed(() => ['STUB', 'STATIC'].includes(this.d().config.HW_SENSORS));
  protected readonly nets = computed(() => [{ value: '', label: 'Nenhuma' }, ...this.state.info().interfaces.map((v) => ({ value: v, label: v }))]);
  protected readonly fans = computed(() => {
    const { fans, autoFan } = this.state.info(), cur = this.d().config.CPU_FAN;
    const list = fans.map((f) => ({ value: f.id, label: `${f.id} (${f.percent}% - ${f.rpm} RPM)` }));
    return [{ value: 'AUTO', label: autoFan ? `Detectada: ${autoFan}` : 'Automática (não detectada)' }, ...list, ...(cur !== 'AUTO' && !list.some((f) => f.value === cur) ? [{ value: cur, label: cur }] : [])];
  });
}

/** Ping e previsão do tempo: a segunda janela do original. */
@Component({
  selector: 'app-weather-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, FormsModule, InputText, Select],
  template: `
    <div class="form">
      <label for="ping">Endereço para o ping</label>
      <input pInputText id="ping" [ngModel]="d().config.PING" (ngModelChange)="state.setDraft('config', 'PING', $event)" />
      <div class="wide block"><h2>Previsão do tempo</h2></div>
      <label for="provider">Origem dos dados</label>
      <p-select inputId="provider" [options]="providers" optionLabel="name" optionValue="id" [ngModel]="provider().id" (ngModelChange)="choose($event)" appendTo="body" />
      <div class="wide about"><p class="muted">{{ provider().about }}</p>
        <button type="button" class="link" (click)="open(provider().url)">{{ provider().link }}</button></div>
      @if (provider().needsKey) {
        <label for="key">Chave de acesso</label>
        <input pInputText id="key" autocomplete="off" [ngModel]="d().config.WEATHER_API_KEY" (ngModelChange)="state.setDraft('config', 'WEATHER_API_KEY', $event)" />
      }
      <label for="city">Cidade</label>
      <div class="row"><input pInputText id="city" class="grow" placeholder="Digite e busque, como Recife ou London, GB" [ngModel]="city()" (ngModelChange)="city.set($event)" (keydown.enter)="search()" /><p-button label="Buscar" severity="secondary" [loading]="busy()" (onClick)="search()" /></div>
      @if (places().length) {
        <label for="place">Resultado</label>
        <p-select inputId="place" [options]="places()" optionLabel="name" placeholder="Escolha a cidade" (onChange)="pick($event.value)" appendTo="body" />
      }
      @if (sample()) { <p class="wide warn">Falta escolher a cidade: a localização atual é só o exemplo que vem no programa (Lyon, na França).</p> }
      <label for="every">Atualizar a cada</label>
      <p-select inputId="every" [options]="every()" optionLabel="label" optionValue="value" [ngModel]="minutes()" (ngModelChange)="state.setDraft('config', 'WEATHER_MINUTES', $event)" appendTo="body" />
      <label for="lat">Latitude</label>
      <input pInputText id="lat" inputmode="decimal" [ngModel]="d().config.WEATHER_LATITUDE" (change)="coord('WEATHER_LATITUDE', $event)" />
      <label for="lon">Longitude</label>
      <input pInputText id="lon" inputmode="decimal" [ngModel]="d().config.WEATHER_LONGITUDE" (change)="coord('WEATHER_LONGITUDE', $event)" />
      <label for="units">Unidades</label>
      <p-select inputId="units" [options]="units" optionLabel="label" optionValue="value" [ngModel]="d().config.WEATHER_UNITS" (ngModelChange)="state.setDraft('config', 'WEATHER_UNITS', $event)" appendTo="body" />
      <label for="lang">Idioma</label>
      <p-select inputId="lang" [options]="langs()" optionLabel="label" optionValue="value" [filter]="true" [ngModel]="lang()" (ngModelChange)="state.setDraft('config', 'WEATHER_LANGUAGE', $event)" appendTo="body" />
      <span>Conferir</span>
      <div class="row"><p-button label="Ver o tempo agora" icon="pi pi-cloud" severity="secondary" size="small" [loading]="asking()" (onClick)="check()" /><span class="grow muted" aria-live="polite">{{ report() }}</span></div>
    </div>
  `,
  styles: `.block { margin-top: 14px } .block h2 { margin-bottom: 4px } .about p { margin: 0 0 4px }`,
})
export class WeatherForm {
  protected readonly state = inject(AppState);
  protected readonly d = this.state.draft;
  protected readonly units = options(WEATHER_UNITS);
  protected readonly providers = WEATHER_PROVIDERS;
  protected readonly provider = computed(() => providerOf(this.d().config));
  protected readonly langs = computed(() => options(WEATHER_LANGS).filter((l) => this.provider().langs?.includes(l.value) ?? true));
  /** Idioma que o provedor não tem: a descrição sai em inglês. */
  protected readonly lang = computed(() => { const l = this.d().config.WEATHER_LANGUAGE; return this.langs().some((x) => x.value === l) ? l : 'en'; });
  protected readonly minutes = computed(() => weatherMinutes(this.d().config.WEATHER_MINUTES));
  protected readonly every = computed(() => { const m = this.minutes(); return WEATHER_EVERY.some((e) => e.value === m) ? WEATHER_EVERY : [{ value: m, label: `${m} minutos` }, ...WEATHER_EVERY]; });
  protected readonly sample = computed(() => isSamplePlace(this.d().config));
  protected readonly city = linkedSignal(() => this.d().config.WEATHER_CITY);
  protected readonly asking = signal(false);
  protected readonly report = linkedSignal({ source: () => { const c = this.d().config; return [this.provider().id, c.WEATHER_LATITUDE, c.WEATHER_LONGITUDE, c.WEATHER_UNITS, c.WEATHER_LANGUAGE].join(); }, computation: () => '' });
  protected readonly busy = signal(false);
  protected readonly places = signal<GeoPlace[]>([]);
  protected open(url: string): void { void invoke('system:openExternal', url); }
  protected coord(key: 'WEATHER_LATITUDE' | 'WEATHER_LONGITUDE', e: Event): void {
    const el = e.target as HTMLInputElement, n = Number(el.value.replace(',', '.'));
    if (el.value.trim() && Number.isFinite(n)) { this.state.setDraft('config', key, n); this.state.setDraft('config', 'WEATHER_CITY', ''); }
    else { el.value = String(this.d().config[key]); this.state.notify('Use um número, como 45.75', 'warn'); }
  }
  protected async search(): Promise<void> {
    this.busy.set(true);
    const r = await this.state.attempt(() => invoke('weather:search', this.city(), this.d().config));
    this.busy.set(false);
    if (r) { this.places.set(r); if (!r.length) this.state.notify('Nenhuma cidade encontrada', 'warn'); }
  }
  protected pick(p: GeoPlace): void { this.state.setDraft('config', 'WEATHER_LATITUDE', p.lat); this.state.setDraft('config', 'WEATHER_LONGITUDE', p.lon); this.state.setDraft('config', 'WEATHER_CITY', p.name); }
  protected choose(id: string): void { this.state.setDraft('config', 'WEATHER_PROVIDER', id); this.places.set([]); }
  protected async check(): Promise<void> {
    this.asking.set(true);
    const r = await this.state.attempt(() => invoke('weather:now', this.d().config));
    this.asking.set(false);
    this.report.set(r ? `${this.d().config.WEATHER_CITY || 'Nesta localização'}: ${r}` : '');
  }
}

/** Itens que só este app tem. */
@Component({
  selector: 'app-general-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, FormsModule, Select, ToggleSwitch],
  template: `
    <div class="form">
      <label for="look">Aparência</label>
      <p-select inputId="look" [options]="looks" optionLabel="label" optionValue="value" [ngModel]="s().appearance" (ngModelChange)="state.saveSettings({ appearance: $event })" appendTo="body" />
      <span>Abrir junto com o computador</span>
      <div><p-toggleswitch ariaLabel="Abrir junto com o computador" [ngModel]="startup()?.on ?? false" [disabled]="!startup()" (ngModelChange)="boot($event)" /></div>
      <p class="wide muted">O app abre já minimizado na bandeja, ao lado do relógio. Para as telas aparecerem sozinhas, deixe ligada também a opção abaixo.</p>
      @if (startup()?.rival; as r) { <p class="wide warn">Outro programa de display também abre com o computador: "{{ r }}". Os dois não podem usar o mesmo display ao mesmo tempo. Se for usar este app, desligue o outro nos Aplicativos de Sessão do sistema.</p> }
      <span>Ligar o display ao abrir o app</span>
      <p-toggleswitch ariaLabel="Ligar o display ao abrir o app" [ngModel]="s().autostart" (ngModelChange)="state.saveSettings({ autostart: $event })" />
      <span>Fechar a janela mantém o app na bandeja</span>
      <p-toggleswitch ariaLabel="Fechar a janela mantém o app na bandeja" [ngModel]="s().closeToTray" (ngModelChange)="state.saveSettings({ closeToTray: $event })" />
      <span>Reiniciar o display ao conectar</span>
      <p-toggleswitch ariaLabel="Reiniciar o display ao conectar" [ngModel]="d().display.RESET_ON_STARTUP" (ngModelChange)="state.setDraft('display', 'RESET_ON_STARTUP', $event)" />
      <span>Pasta de temas e fontes</span>
      <div class="row"><span class="grow ellipsis muted" [title]="s().resDir">{{ s().resDir || 'res_ap (a do próprio app)' }}</span>
        <p-button label="Escolher" severity="secondary" size="small" (onClick)="choose()" />
        @if (s().resDir) { <p-button label="Usar a do app" severity="secondary" size="small" (onClick)="state.saveSettings({ resDir: '' })" /> }</div>
      <p class="wide muted">Escolha a pasta "res" do programa original para os dois compartilharem os mesmos temas.</p>
      <h2 class="wide updates">Atualizações</h2>
      <span>Atualizar o app automaticamente</span>
      <p-toggleswitch ariaLabel="Atualizar o app automaticamente" [ngModel]="s().autoUpdate" (ngModelChange)="state.saveSettings({ autoUpdate: $event })" />
      <label for="updates">Procurar ao abrir e a cada</label>
      <p-select inputId="updates" [options]="hours" optionLabel="label" optionValue="value" [disabled]="!s().autoUpdate" [ngModel]="every()" (ngModelChange)="state.saveSettings({ updateHours: $event })" appendTo="body" />
      <span>Versão {{ state.info().version }}</span>
      <div class="row"><p-button label="Verificar agora" icon="pi pi-refresh" severity="secondary" size="small" [loading]="u().step === 'checking'" [disabled]="u().kind === 'none' || u().step === 'downloading' || u().step === 'installing'" (onClick)="state.checkUpdate()" />
        @if (u().step === 'available') { <p-button label="Baixar" icon="pi pi-download" size="small" (onClick)="state.openReleases()" /> }
        <span class="grow muted" role="status">{{ news() }}</span></div>
      <p class="wide muted">{{ how() }}</p>
    </div>
  `,
  styles: `.updates { margin: 14px 0 4px }`,
})
export class GeneralForm {
  protected readonly state = inject(AppState);
  protected readonly s = this.state.settings;
  protected readonly d = this.state.draft;
  protected readonly looks = [{ value: 'auto', label: 'Automática (segue o sistema)' }, { value: 'light', label: 'Clara' }, { value: 'dark', label: 'Escura' }];
  protected readonly u = this.state.update;
  protected readonly hours = UPDATE_HOURS.map((value) => ({ value, label: value === 1 ? '1 hora' : `${value} horas` }));
  protected readonly every = computed(() => hoursOf(this.s().updateHours));
  protected readonly news = computed(() => {
    const u = this.u(), at = u.checkedAt ? new Date(u.checkedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '';
    return { idle: '', checking: 'Procurando…', latest: `Você está com a versão mais recente (visto às ${at})`, available: `Versão ${u.version} disponível`, downloading: `Baixando a versão ${u.version}: ${u.percent}%`, ready: `Versão ${u.version} pronta: use "Atualizar" na barra de status`, installing: 'Instalando…', error: u.message }[u.step];
  });
  protected readonly how = computed(() => ({
    none: 'Disponível no app instalado; aqui ele está rodando direto do código.',
    appimage: 'A versão nova é baixada em segundo plano e entra ao sair do app, ou na hora pela barra de status.',
    nsis: 'A versão nova é baixada em segundo plano e entra ao sair do app, ou na hora pela barra de status.',
    deb: 'A versão nova é baixada em segundo plano. Para instalar, use a barra de status; o sistema pede a sua senha.',
    portable: 'Na versão portátil o app só avisa: baixe o novo .zip e extraia por cima. Seus dados ficam na pasta "dados".',
  })[this.u().kind]);
  protected readonly startup = signal<StartupInfo | null>(null);
  constructor() { void this.state.attempt(() => invoke('startup:get')).then((s) => this.startup.set(s)); }
  protected async boot(on: boolean): Promise<void> {
    const s = await this.state.attempt(() => invoke('startup:set', on));
    this.startup.set(s ?? (await invoke('startup:get')));
  }
  protected async choose(): Promise<void> { const dir = await invoke('system:chooseFolder'); if (dir) await this.state.saveSettings({ resDir: dir }); }
}
