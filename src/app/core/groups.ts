import { moveItemInArray } from '@angular/cdk/drag-drop';
import { computed, inject, Injectable } from '@angular/core';
import { available, mediaItem, newGroup, newId, themeItem } from '@shared/groups';
import type { GroupItem, ScreenGroup } from '@shared/types';
import { AppState } from './app-state';
import { invoke } from './desktop';

/** Tudo que se faz com grupos: criar, escolher qual está no ar, juntar telas, ordenar e tirar. */
@Injectable({ providedIn: 'root' })
export class Groups {
  private readonly state = inject(AppState);
  readonly all = computed(() => this.state.settings().groups);
  readonly active = computed(() => this.all().find((g) => g.id === this.state.settings().activeGroup) ?? this.all()[0]);
  readonly themeNames = computed(() => new Set(this.state.themes().map((t) => t.name)));
  byId(id: string | undefined): ScreenGroup | undefined { return this.all().find((g) => g.id === id); }
  items(g: ScreenGroup): GroupItem[] { return available(g, this.themeNames()); }
  summary(g: ScreenGroup): string {
    const n = this.items(g).length, what = g.kind === 'media' ? (n === 1 ? 'arquivo' : 'arquivos') : n === 1 ? 'tela' : 'telas';
    return `${n} ${what} · ${g.play === 'rotate' ? `troca a cada ${g.seconds} s` : 'individual'}`;
  }

  private save(groups: ScreenGroup[], activeGroup = this.state.settings().activeGroup): Promise<void> { return this.state.saveSettings({ groups, activeGroup }); }
  update(id: string, p: Partial<ScreenGroup>): Promise<void> { return this.save(this.all().map((g) => (g.id === id ? { ...g, ...p } : g))); }
  create(name: string, kind: ScreenGroup['kind'], orientation: ScreenGroup['orientation']): string {
    const g = { ...newGroup(name, kind), orientation };
    void this.save([...this.all(), g]);
    return g.id;
  }
  duplicate(g: ScreenGroup): void {
    const items = g.items.map((i) => ({ ...i, id: newId() }));
    void this.save([...this.all(), { ...g, id: newId(), name: `${g.name} (cópia)`, items, current: items[g.items.findIndex((i) => i.id === g.current)]?.id ?? '' }]);
  }
  async remove(g: ScreenGroup): Promise<void> {
    const left = this.all().filter((x) => x.id !== g.id);
    if (!left.length) return;
    await this.save(left, this.active().id === g.id ? left[0].id : undefined);
    await this.release(g.items);
  }

  /** Põe o grupo no ar. */
  async activate(id: string): Promise<void> {
    await this.save(this.all(), id);
    const g = this.byId(id), cur = g && (this.items(g).find((i) => i.id === g.current) ?? this.items(g)[0]);
    await this.keepTheme(g, cur);
  }
  /** Mostra uma tela deste grupo e, se ele não toca em sequência, fica nela. */
  async pick(g: ScreenGroup, i: GroupItem): Promise<void> {
    await this.save(this.all().map((x) => (x.id === g.id ? { ...x, current: i.id } : x)), g.id);
    await this.keepTheme(g, i);
  }
  /** O config.yaml guarda a última tela individual, para o programa original abrir nela também. */
  private async keepTheme(g: ScreenGroup | undefined, i: GroupItem | undefined): Promise<void> {
    if (g?.play === 'fixed' && i?.theme && i.theme !== this.state.config().config.THEME) await this.state.useTheme(i.theme);
  }
  /** O THEME do config.yaml mudou por fora ou pelo tamanho do display: a tela entra em um grupo e vai ao ar. */
  adopt(theme: string): void {
    if (!this.themeNames().has(theme)) return;
    const has = (g: ScreenGroup) => g.items.find((i) => i.theme === theme), a = this.active();
    const g = has(a) ? a : this.all().find(has) ?? (a.kind === 'panels' ? a : this.all().find((x) => x.kind === 'panels'));
    if (!g) { const n = { ...newGroup('Painéis', 'panels'), items: [themeItem(theme)] }; void this.save([...this.all(), { ...n, current: n.items[0].id }], n.id); return; }
    const item = has(g) ?? themeItem(theme);
    void this.save(this.all().map((x) => (x.id === g.id ? { ...x, current: item.id, items: has(g) ? x.items : [...x.items, item] } : x)), g.id);
  }

  addThemes(id: string, names: string[]): Promise<void> {
    const g = this.byId(id);
    return g ? this.update(id, { items: [...g.items, ...names.filter((n) => !g.items.some((i) => i.theme === n)).map(themeItem)] }) : Promise.resolve();
  }
  async addMedia(id: string): Promise<void> {
    const files = await this.state.attempt(() => invoke('media:import')), g = this.byId(id);
    if (files?.length && g) await this.update(id, { items: [...g.items, ...files.map(mediaItem)] });
  }
  edit(g: ScreenGroup, item: string, p: Partial<GroupItem>): void { void this.update(g.id, { items: g.items.map((i) => (i.id === item ? { ...i, ...p } : i)) }); }
  async take(g: ScreenGroup, item: GroupItem): Promise<void> {
    await this.update(g.id, { items: g.items.filter((i) => i.id !== item.id) });
    await this.release([item]);
  }
  /** Posições contadas na lista que a pessoa vê. */
  reorder(g: ScreenGroup, from: number, to: number): void {
    const shown = this.items(g), moved = shown[from], target = shown[to];
    if (!moved || !target || from === to) return;
    const items = g.items.filter((i) => i.id !== moved.id), at = items.findIndex((i) => i.id === target.id);
    items.splice(from < to ? at + 1 : at, 0, moved);
    void this.update(g.id, { items });
  }
  /** A ordem dos próprios grupos, igual no painel e na página deles. */
  reorderGroups(from: number, to: number): void {
    const list = [...this.all()];
    if (!list[from] || !list[to] || from === to) return;
    moveItemInArray(list, from, to);
    void this.save(list);
  }
  private async release(items: GroupItem[]): Promise<void> {
    const files = items.flatMap((i) => (i.file ? [i.file] : []));
    if (files.length) await invoke('media:release', files).catch(() => undefined);
  }
}
