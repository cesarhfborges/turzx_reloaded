import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button } from 'primeng/button';
import { Select } from 'primeng/select';
import { Slider } from 'primeng/slider';
import { clock, positionAt } from '@shared/multimedia';
import { AppState } from '../../core/app-state';
import { invoke } from '../../core/desktop';
import { MultimediaState } from '../../core/multimedia';
import { BalloonForm } from './balloon-form';

/** O valor que a pessoa está arrastando vale na hora; o pedido sai quando ela para, e depois volta a valer o do computador. */
class Held {
  readonly value = signal<number | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly send: (v: number) => Promise<unknown>;
  constructor(send: (v: number) => Promise<unknown>) { this.send = send; }
  set(v: number): void {
    this.value.set(v);
    clearTimeout(this.timer);
    this.timer = setTimeout(async () => { await this.send(v); this.timer = setTimeout(() => this.value.set(null), 500); }, 120);
  }
}

/** Música tocando, volume, avisos recentes e o balão que aparece no display. */
@Component({
  selector: 'app-multimedia-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BalloonForm, Button, FormsModule, Select, Slider],
  template: `
    <div class="left scroll">
      <section class="card" aria-labelledby="h-music">
        <div class="row title"><h2 id="h-music" class="grow">Música</h2>
          @if (m().players.length > 1) { <p-select size="small" ariaLabel="Programa de música" [options]="m().players" optionLabel="name" optionValue="id" [ngModel]="m().player" (ngModelChange)="media.command('player', $event)" appendTo="body" /> }
          @else if (m().players[0]; as p) { <span class="muted">{{ p.name }}</span> }</div>
        @if (m().access.state !== 'ok') {
          <div class="missing"><i class="pi pi-lock" aria-hidden="true"></i><p><b>{{ m().access.state === 'off' ? 'Falta permissão para funcionar' : 'A música não pode ser lida' }}</b><br /><span class="muted">{{ m().access.message || 'Permita ler a música e o volume nas configurações.' }}</span></p>
            <p-button size="small" icon="pi pi-cog" label="Configurar" (onClick)="state.openSettings('multimidia')" /></div>
        } @else {
          <div class="player">
            <div class="cover">@if (m().cover) { <img [src]="m().cover" alt="Capa do álbum" /> } @else { <i class="pi pi-headphones" aria-hidden="true"></i> }</div>
            <div class="info">
              <strong class="ellipsis" [title]="m().title">{{ m().title || (m().player ? 'Sem título' : 'Nada tocando') }}</strong>
              <span class="muted ellipsis">{{ m().player ? sub() : 'Abra uma música em qualquer programa e ela aparece aqui.' }}</span>
              @if (m().player) {
                <div class="keys" role="group" aria-label="Controles da música">
                  <button type="button" title="Música anterior" aria-label="Música anterior" [disabled]="!m().can.previous" (click)="media.command('previous')"><i class="pi pi-step-backward"></i></button>
                  <button type="button" class="play" [title]="playing() ? 'Pausar' : 'Tocar'" [attr.aria-label]="playing() ? 'Pausar' : 'Tocar'" (click)="media.command('toggle')"><i class="pi" [class]="playing() ? 'pi-pause' : 'pi-play'"></i></button>
                  <button type="button" title="Próxima música" aria-label="Próxima música" [disabled]="!m().can.next" (click)="media.command('next')"><i class="pi pi-step-forward"></i></button>
                </div>
              }
            </div>
          </div>
          @if (m().player && m().length) {
            <div class="row time"><span>{{ time(at()) }}</span>
              <p-slider class="grow" ariaLabel="Posição da música" [min]="0" [max]="whole()" [disabled]="!m().can.seek" [ngModel]="at()" (ngModelChange)="seek.set($event)" />
              <span>{{ time(m().length) }}</span></div>
          }
          @if (m().volume !== null) {
            <div class="row time"><button type="button" class="tool" [title]="m().muted ? 'Ligar o som' : 'Tirar o som'" [attr.aria-label]="m().muted ? 'Ligar o som' : 'Tirar o som'" [attr.aria-pressed]="m().muted" (click)="media.volume('mute')"><i class="pi" [class]="m().muted ? 'pi-volume-off' : volume() < 40 ? 'pi-volume-down' : 'pi-volume-up'"></i></button>
              <p-slider class="grow" ariaLabel="Volume do computador" [class.dim]="m().muted" [min]="0" [max]="100" [ngModel]="volume()" (ngModelChange)="loud.set($event)" />
              <span>{{ m().muted ? 'mudo' : volume() + '%' }}</span></div>
          }
        }
        <p class="muted small">Para ter título, capa, tempo e volume em uma tela do display, use Adicionar item no editor.</p>
      </section>

      <section class="card grow" aria-labelledby="h-notices">
        <h2 id="h-notices">Avisos recentes</h2>
        @if (media.noticesAccess(); as a) {
          @if (a.state !== 'ok') {
            <div class="missing"><i class="pi pi-lock" aria-hidden="true"></i><p><b>{{ a.state === 'off' ? 'Falta permissão para funcionar' : 'Os avisos não podem ser lidos' }}</b><br /><span class="muted">{{ a.message || 'Permita ler as notificações do computador nas configurações.' }}</span></p>
              <p-button size="small" icon="pi pi-cog" label="Configurar" (onClick)="state.openSettings('multimidia')" /></div>
          } @else {
            @for (n of media.recent(); track n.id) {
              <div class="notice"><div class="row"><small class="grow ellipsis">{{ n.app || 'Sistema' }}</small><small class="muted">{{ hour(n.at) }}</small>
                @if (n.app) { <button type="button" class="tool" [title]="media.ignored(n.app) ? 'Voltar a mostrar avisos de ' + n.app : 'Não mostrar avisos de ' + n.app + ' no display'" [attr.aria-label]="media.ignored(n.app) ? 'Voltar a mostrar avisos de ' + n.app : 'Não mostrar avisos de ' + n.app + ' no display'" (click)="media.ignore(n.app, !media.ignored(n.app))"><i class="pi" [class]="media.ignored(n.app) ? 'pi-eye-slash' : 'pi-eye'"></i></button> }</div>
                <b>{{ n.title }}</b>@if (n.body) { <p class="muted">{{ n.body }}</p> }</div>
            } @empty { <p class="muted">Nenhum aviso desde que o app abriu.</p> }
          }
        }
      </section>
    </div>
    <app-balloon-form class="scroll" />
  `,
  styles: `
    :host { display: grid; grid-template: minmax(0, 1fr) / minmax(320px, 2fr) minmax(0, 3fr); gap: 24px; padding: 20px 14px 0 20px } h2 { margin: 0 }
    .left { display: flex; flex-direction: column; gap: 16px; padding: 0 2px 20px 0; min-height: 0 } .card { flex: none; display: flex; flex-direction: column; gap: 14px; padding: 18px; border: 1px solid var(--line); border-radius: 14px; background: var(--panel) } .card.grow { flex: 1 0 auto } .small { font-size: 12px }
    .missing { display: grid; justify-items: center; text-align: center; gap: 12px; padding: 18px 10px } .missing i { font-size: 26px; color: var(--warn) }
    .player { display: flex; gap: 16px; align-items: center } .cover { width: 116px; height: 116px; flex: none; border-radius: 8px; overflow: hidden; display: grid; place-items: center; background: light-dark(#e9e9e9, #333); color: var(--muted) } .cover img { width: 100%; height: 100%; object-fit: cover } .cover i { font-size: 34px }
    .info { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 3px } .info strong { font-size: 17px } .info > .muted:last-child { white-space: normal }
    .keys { display: flex; align-items: center; gap: 6px; margin-top: 8px } .keys button { width: 38px; height: 38px; display: grid; place-items: center; border: 0; border-radius: 50%; background: none; color: inherit; cursor: pointer } .keys button:hover:enabled { background: light-dark(#eee, #333) } .keys button:disabled { opacity: .3; cursor: default }
    .keys .play, .keys .play:hover:enabled { width: 44px; height: 44px; background: var(--accent); color: light-dark(#fff, #000) }
    .time { gap: 14px; font-size: 12px; font-variant-numeric: tabular-nums } .time > span { min-width: 36px; color: var(--muted) } .time > span:last-child { text-align: right } .time > .tool { margin: 0 3px 0 -5px } .dim { opacity: .4 }
    .notice { border-top: 1px solid var(--line); padding-top: 8px; overflow-wrap: anywhere } .notice small { color: var(--accent) } .notice small.muted { color: var(--muted) } .notice b { font-weight: 600 } .notice p { white-space: pre-line; font-size: 13px }
    app-balloon-form { padding: 0 8px 20px 2px; min-height: 0 }
  `,
})
export class MultimediaPage {
  protected readonly state = inject(AppState);
  protected readonly media = inject(MultimediaState);
  protected readonly m = this.media.music;
  private readonly now = signal(Date.now());
  protected readonly seek = new Held((v) => this.media.command('seek', v));
  protected readonly loud = new Held((v) => this.media.volume(v));
  protected readonly playing = computed(() => this.m().status === 'playing');
  protected readonly whole = computed(() => Math.ceil(this.m().length));
  protected readonly at = computed(() => Math.floor(this.seek.value() ?? positionAt(this.m(), Math.max(this.now(), this.m().at))));
  protected readonly volume = computed(() => this.loud.value() ?? Math.min(100, this.m().volume ?? 0));
  protected readonly sub = computed(() => [this.m().artist, this.m().album].filter(Boolean).join(' · ') || 'Sem artista');
  protected readonly time = clock;
  constructor() {
    const t = setInterval(() => this.now.set(Date.now()), 500);
    // Com a página aberta, o volume acompanha as teclas do computador.
    void invoke('sensors:need', 'multimidia', ['MUSIC.VOLUME']);
    inject(DestroyRef).onDestroy(() => { clearInterval(t); void invoke('sensors:need', 'multimidia', []); });
  }
  protected hour(at: number): string { return new Date(at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); }
}
