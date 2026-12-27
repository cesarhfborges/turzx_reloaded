import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { Button } from 'primeng/button';
import { Tag } from 'primeng/tag';
import { type Allowed, MultimediaState } from '../../core/multimedia';

/** Permissões da aba Multimídia. Tudo começa desligado. */
@Component({
  selector: 'app-multimedia-form',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Button, Tag],
  template: `
    <h2>Permissões de multimídia</h2>
    <p class="muted">O app só lê a música e os avisos do computador depois que você permitir aqui. Nada é gravado, e os avisos não saem deste computador.</p>
    @for (p of list; track p.id) {
      <div class="item" [attr.data-permission]="p.id">
        <i class="pi" [class]="p.icon" aria-hidden="true"></i>
        <div class="grow"><strong>{{ p.name }}</strong><br /><span class="muted">{{ p.about }}</span>
          @if (media.access(p.id).state === 'blocked') { <br /><span class="bad" role="alert">{{ media.access(p.id).message }}</span> }</div>
        @switch (media.access(p.id).state) {
          @case ('ok') { <p-tag severity="success" value="Permitido" /> }
          @case ('blocked') { <p-tag severity="danger" value="Não funcionou" /> }
          @default { <p-tag severity="secondary" value="Desligado" /> }
        }
        @if (media.config()[p.id]) { <p-button size="small" severity="secondary" label="Desligar" [loading]="busy() === p.id" (onClick)="set(p.id, false)" /> }
        @else { <p-button size="small" icon="pi pi-check" label="Permitir" [loading]="busy() === p.id" (onClick)="set(p.id, true)" /> }
      </div>
    }
  `,
  styles: `
    .item { display: flex; align-items: center; gap: 14px; padding: 16px 4px; border-bottom: 1px solid var(--line) } .item > i { font-size: 20px; color: var(--accent) } .item:first-of-type { margin-top: 10px }
  `,
})
export class MultimediaForm {
  protected readonly media = inject(MultimediaState);
  protected readonly busy = signal<Allowed | ''>('');
  protected readonly list: { id: Allowed; name: string; about: string; icon: string }[] = [
    { id: 'music', name: 'Música e volume', about: 'Ler o que está tocando e o volume, e usar tocar, pausar, avançar e voltar.', icon: 'pi-headphones' },
    { id: 'notices', name: 'Avisos do computador', about: 'Ler as notificações dos outros programas para mostrar no display.', icon: 'pi-bell' },
  ];
  protected async set(id: Allowed, on: boolean): Promise<void> {
    this.busy.set(id);
    await this.media.allow(id, on);
    this.busy.set('');
  }
}
