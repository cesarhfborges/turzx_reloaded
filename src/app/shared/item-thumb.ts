import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { GroupItem, ScreenGroup } from '@shared/types';
import { AppState } from '../core/app-state';
import { Groups } from '../core/groups';
import { mediaUrl } from '../engine/assets';
import { Thumb } from './thumb';

/** Miniatura de qualquer tela de um grupo: painel, foto, GIF ou vídeo. */
@Component({
  selector: 'app-item-thumb',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Thumb],
  template: `
    @if (theme(); as t) { <app-thumb [theme]="t" /> }
    @else if (item().type === 'video') { <video [src]="url() + '#t=0.1'" preload="metadata" muted [style.object-fit]="fit()"></video><i class="pi pi-video" aria-hidden="true"></i> }
    @else if (item().file) { <img [src]="url()" alt="" loading="lazy" [style.object-fit]="fit()" />@if (item().type === 'gif') { <span>GIF</span> } }
  `,
  styles: `
    :host { position: relative; display: block; overflow: hidden } app-thumb, img, video { display: block; width: 100%; height: 100% } app-thumb { display: grid } img, video { background: #000; border-radius: 4px }
    i, span { position: absolute; right: 5px; bottom: 5px; padding: 3px 6px; border-radius: 5px; background: #000b; color: #fff; font-size: 11px }
  `,
})
export class ItemThumb {
  private readonly state = inject(AppState);
  readonly item = input.required<GroupItem>();
  protected readonly theme = computed(() => { const n = this.item().theme; return n ? this.state.themes().find((t) => t.name === n) : undefined; });
  protected readonly url = computed(() => mediaUrl(this.item().file ?? ''));
  protected readonly fit = computed(() => this.item().fit ?? 'cover');
}

/** Capa de um grupo: as quatro primeiras telas dele. */
@Component({
  selector: 'app-group-cover',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ItemThumb],
  template: `@for (i of items(); track i.id) { <app-item-thumb [item]="i" /> } @empty { <i class="pi" [class]="group().kind === 'media' ? 'pi-images' : 'pi-th-large'" aria-hidden="true"></i> }`,
  styles: `:host { display: flex; gap: 6px; align-items: center; justify-content: center; overflow: hidden } app-item-thumb { flex: 0 1 74px; height: 100%; min-width: 0 } i { font-size: 30px; color: var(--muted) }`,
})
export class GroupCover {
  private readonly groups = inject(Groups);
  readonly group = input.required<ScreenGroup>();
  protected readonly items = computed(() => this.groups.items(this.group()).slice(0, 4));
}
