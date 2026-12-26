import { computed, effect, inject, Injectable, signal, type Signal } from '@angular/core';
import { AppState } from './app-state';
import { invoke, listen } from './desktop';

/** Algo que a pessoa pode ter mudado sem salvar. */
export interface Edits { title: () => string; dirty: Signal<boolean>; save(): Promise<boolean>; discard(): void }
export type Answer = 'save' | 'discard' | 'stay';

/** Mudanças não salvas: antes de fechar ou sair, a pessoa escolhe salvar, descartar ou continuar. */
@Injectable({ providedIn: 'root' })
export class Unsaved {
  private readonly state = inject(AppState);
  private readonly all = signal<Edits[]>([]);
  readonly pending = computed(() => this.all().filter((e) => e.dirty()));
  /** O que está sendo perguntado agora; vazio quando não há pergunta na tela. */
  readonly question = signal<Edits | null>(null);
  readonly settings: Edits = { title: () => 'A janela de configurações', dirty: this.state.changed, save: () => this.state.saveDraft(), discard: () => this.state.discardDraft() };
  private resolve: (a: Answer) => void = () => undefined;
  private running: Promise<boolean> | null = null;

  constructor() {
    this.watch(this.settings);
    // O processo principal segura o fechamento da janela enquanto houver algo pendente.
    effect(() => { void invoke('window:unsaved', this.pending().length > 0); });
    listen('window:closing', async () => { void invoke('window:close', await this.settle()); });
  }
  /** Passa a acompanhar estas mudanças. Devolve a função que para de acompanhar. */
  watch(e: Edits): () => void {
    this.all.update((l) => [...l, e]);
    return () => this.all.update((l) => l.filter((x) => x !== e));
  }
  answer(a: Answer): void { this.resolve(a); }
  /** Verdadeiro quando pode seguir: não havia nada pendente, ou tudo foi salvo ou descartado. */
  settle(only?: Edits): Promise<boolean> {
    return (this.running ??= this.run(only).finally(() => { this.running = null; }));
  }
  private async run(only?: Edits): Promise<boolean> {
    for (const e of this.pending()) {
      if (only && e !== only) continue;
      const a = await new Promise<Answer>((r) => { this.resolve = r; this.question.set(e); });
      this.question.set(null);
      if (a === 'stay') return false;
      if (a === 'discard') e.discard();
      else if (!(await e.save())) return false;
    }
    return true;
  }
}
