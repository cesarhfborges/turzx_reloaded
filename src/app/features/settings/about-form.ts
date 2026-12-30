import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Select } from 'primeng/select';
import { ToggleSwitch } from 'primeng/toggleswitch';
import { hoursOf, type InstallKind, PROJECT, RELEASES, UPDATE_HOURS } from '@shared/updates';
import { AppState } from '../../core/app-state';
import { invoke } from '../../core/desktop';

const KINDS: Record<InstallKind, string> = { appimage: 'AppImage', deb: 'pacote .deb', nsis: 'instalador do Windows', portable: 'versão portátil', none: 'modo de desenvolvimento' };
const SYSTEMS: Record<string, string> = { linux: 'Linux', win32: 'Windows', darwin: 'macOS' };

/** O que é o app, em que versão está e como ele se atualiza. */
@Component({
  selector: 'app-about-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, FormsModule, Select, ToggleSwitch],
  template: `
    <div class="who"><i class="pi pi-desktop" aria-hidden="true"></i>
      <div><h2>TURZX Studio</h2><p class="copy">Versão {{ state.info().version }}, {{ kind() }} no {{ system() }}</p><p class="muted">Monitor de sistema e editor de telas para displays USB-C.</p></div></div>
    <section class="news" [class.good]="u().step === 'latest'" [class.new]="found()">
      <i class="pi" [class]="icon()" aria-hidden="true"></i>
      <div class="grow" role="status"><b>{{ title() }}</b><p class="muted">{{ detail() }}</p></div>
      @switch (u().step) {
        @case ('available') { <p-button label="Baixar" icon="pi pi-download" (onClick)="open(releases)" /> }
        @case ('ready') { <span class="muted">Use "Atualizar" na barra de status</span> }
        @default { <p-button label="Verificar atualizações" icon="pi pi-refresh" [loading]="u().step === 'checking'" [disabled]="u().kind === 'none' || u().step === 'downloading' || u().step === 'installing'" (onClick)="state.checkUpdate()" /> }
      }
    </section>
    <div class="form">
      <span>Atualizar o app automaticamente</span>
      <p-toggleswitch ariaLabel="Atualizar o app automaticamente" [ngModel]="s().autoUpdate" (ngModelChange)="state.saveSettings({ autoUpdate: $event })" />
      <label for="updates">Procurar ao abrir e a cada</label>
      <p-select inputId="updates" [options]="hours" optionLabel="label" optionValue="value" [disabled]="!s().autoUpdate" [ngModel]="every()" (ngModelChange)="state.saveSettings({ updateHours: $event })" appendTo="body" />
      <p class="wide muted">{{ how() }}</p>
    </div>
    <h2>Projeto</h2>
    <div class="links">
      <button type="button" class="link" (click)="open(releases)">Novidades e downloads</button>
      <button type="button" class="link" (click)="open(project)">Código no GitHub</button>
      <button type="button" class="link" (click)="open(project + '/issues')">Relatar um problema</button>
    </div>
    <p class="muted">Software livre, licença GPL-3.0 ou posterior. Usa temas, fontes e o formato do turing-smart-screen-python.</p>
  `,
  styles: `
    .who { display: flex; align-items: center; gap: 18px; margin: 4px 0 20px } .who > i { font-size: 44px; color: var(--accent) } .who h2 { margin: 0; font-size: 22px; font-weight: 600 }
    .news { display: flex; align-items: center; gap: 14px; margin-bottom: 18px; padding: 14px 16px; border: 1px solid var(--line); border-radius: 12px; background: var(--control) } .news > i { font-size: 20px; color: var(--muted) } .news.good > i { color: var(--good) } .news.new { border-color: var(--accent) } .news.new > i { color: var(--accent) } b { font-weight: 600 }
    h2:not(.who h2) { margin: 22px 0 8px } .links { display: flex; flex-wrap: wrap; gap: 8px 24px; margin-bottom: 12px }
  `,
})
export class AboutForm {
  protected readonly state = inject(AppState);
  protected readonly s = this.state.settings;
  protected readonly u = this.state.update;
  protected readonly releases = RELEASES;
  protected readonly project = PROJECT;
  protected readonly hours = UPDATE_HOURS.map((value) => ({ value, label: value === 1 ? '1 hora' : `${value} horas` }));
  protected readonly every = computed(() => hoursOf(this.s().updateHours));
  protected readonly kind = computed(() => KINDS[this.u().kind]);
  protected readonly system = computed(() => SYSTEMS[this.state.info().platform] ?? this.state.info().platform);
  protected readonly found = computed(() => ['available', 'downloading', 'ready', 'installing'].includes(this.u().step));
  protected readonly icon = computed(() => (this.found() ? 'pi-download' : { latest: 'pi-check-circle', error: 'pi-exclamation-triangle' }[this.u().step as string] ?? 'pi-refresh'));
  protected readonly title = computed(() => {
    const u = this.u();
    if (u.kind === 'none') return 'Atualização só no app instalado';
    return { idle: 'Ainda não verificado', checking: 'Procurando…', latest: 'Você está com a versão mais recente', available: `Versão ${u.version} disponível`, downloading: `Baixando a versão ${u.version}: ${u.percent}%`, ready: `Versão ${u.version} pronta para instalar`, installing: 'Instalando…', error: 'Não foi possível verificar' }[u.step];
  });
  protected readonly detail = computed(() => {
    const u = this.u();
    if (u.kind === 'none') return 'Aqui ele está rodando direto do código.';
    if (u.step === 'error') return u.message;
    return u.checkedAt ? `Última verificação: ${new Date(u.checkedAt).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}` : '';
  });
  protected readonly how = computed(() => ({
    none: '',
    appimage: 'A versão nova é baixada em segundo plano e entra ao sair do app, ou na hora pela barra de status.',
    nsis: 'A versão nova é baixada em segundo plano e entra ao sair do app, ou na hora pela barra de status.',
    deb: 'A versão nova é baixada em segundo plano. Para instalar, use a barra de status; o sistema pede a sua senha.',
    portable: 'Na versão portátil o app só avisa: baixe o novo .zip e extraia por cima. Seus dados ficam na pasta "dados".',
  })[this.u().kind]);
  protected open(url: string): void { void invoke('system:openExternal', url); }
}
