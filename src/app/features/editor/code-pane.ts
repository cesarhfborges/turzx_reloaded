import { ChangeDetectionStrategy, Component, DestroyRef, effect, ElementRef, inject, untracked } from '@angular/core';
import { defaultKeymap, indentWithTab } from '@codemirror/commands';
import { yaml } from '@codemirror/lang-yaml';
import { bracketMatching, defaultHighlightStyle, foldGutter, foldKeymap, indentOnInput, syntaxHighlighting } from '@codemirror/language';
import { linter, lintGutter } from '@codemirror/lint';
import { highlightSelectionMatches, search, searchKeymap } from '@codemirror/search';
import { Annotation, Compartment, EditorState } from '@codemirror/state';
import { oneDark } from '@codemirror/theme-one-dark';
import { drawSelection, EditorView, highlightActiveLine, highlightActiveLineGutter, keymap, lineNumbers } from '@codemirror/view';
import { parseYaml } from '@shared/yaml-edit';
import { EditorStore } from './editor-store';

const remote = Annotation.define<boolean>();
const PT = {
  Find: 'Buscar', Replace: 'Substituir', next: 'próximo', previous: 'anterior', all: 'todos', 'match case': 'maiúsculas', 'by word': 'palavra inteira',
  regexp: 'expressão', replace: 'substituir', 'replace all': 'substituir todos', close: 'fechar',
};

/** O theme.yaml da tela, ligado nos dois sentidos à parte visual. Desfazer é o mesmo do editor. */
@Component({
  selector: 'app-code-pane',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
  styles: `:host { display: block; min-height: 0; min-width: 0; overflow: hidden } :host ::ng-deep .cm-editor { height: 100%; font-size: 13px }`,
})
export class CodePane {
  private readonly st = inject(EditorStore);
  private fromCode = false;
  constructor() {
    const dark = matchMedia('(prefers-color-scheme: dark)'), look = new Compartment();
    const theme = () => (dark.matches ? oneDark : syntaxHighlighting(defaultHighlightStyle));
    const view = new EditorView({
      parent: inject<ElementRef<HTMLElement>>(ElementRef).nativeElement,
      state: EditorState.create({
        doc: this.st.text(),
        extensions: [
          lineNumbers(), foldGutter(), lintGutter(), drawSelection(), highlightActiveLine(), highlightActiveLineGutter(), indentOnInput(), bracketMatching(), highlightSelectionMatches(),
          search({ top: true }), yaml(), look.of(theme()), EditorState.phrases.of(PT), EditorView.contentAttributes.of({ 'aria-label': 'Código da tela' }),
          keymap.of([...searchKeymap, ...foldKeymap, indentWithTab, ...defaultKeymap]),
          linter((v) => {
            const p = this.st.parsed();
            if (p.ok) return [];
            const l = v.state.doc.line(Math.min(Math.max(1, p.line || 1), v.state.doc.lines));
            return [{ from: l.from, to: l.to, severity: 'error', message: p.error ?? 'Erro no código' }];
          }, { delay: 250 }),
          EditorView.updateListener.of((u) => {
            if (u.docChanged && !u.transactions.some((t) => t.annotation(remote))) this.st.commit(u.state.doc.toString(), 'code');
            if (u.transactions.some((t) => t.isUserEvent('select.pointer'))) this.pickAt(u.state.selection.main.head);
          }),
        ],
      }),
    });
    const relook = () => view.dispatch({ effects: look.reconfigure(theme()) });
    dark.addEventListener('change', relook);
    effect(() => {
      const next = this.st.text(), old = view.state.doc.toString();
      if (next === old) return;
      // Troca só o trecho diferente, para o cursor e a rolagem ficarem onde estavam.
      let a = 0, b = 0;
      const max = Math.min(next.length, old.length);
      while (a < max && next[a] === old[a]) a++;
      while (b < max - a && next[next.length - 1 - b] === old[old.length - 1 - b]) b++;
      view.dispatch({ changes: { from: a, to: old.length - b, insert: next.slice(a, next.length - b) }, annotations: remote.of(true) });
    });
    let last = '';
    effect(() => {
      const e = this.st.one();
      if (!e) { last = ''; return; }
      if (e.id === last) return;
      last = e.id;
      if (this.fromCode) { this.fromCode = false; return; }
      const at = untracked(() => this.range(e.path));
      if (!at) return;
      const pos = view.state.doc.lineAt(Math.max(0, Math.min(at[0], view.state.doc.length) - 1)).from;
      view.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: 'start', yMargin: 60 }), annotations: remote.of(true) });
    });
    inject(DestroyRef).onDestroy(() => { dark.removeEventListener('change', relook); view.destroy(); });
  }
  private range(path: string[], doc = parseYaml(this.st.text()).doc): number[] | undefined {
    return (doc.getIn(path, true) as { range?: number[] } | undefined)?.range;
  }
  /** Clicar no código escolhe o item daquele trecho. */
  private pickAt(pos: number): void {
    if (!this.st.parsed().ok) return;
    const doc = parseYaml(this.st.text()).doc;
    const e = this.st.model().elements.find((x) => { const r = this.range(x.path, doc); return r && pos >= r[0] - 1 && pos < r[1]; });
    if (!e || this.st.selection().join() === e.id) return;
    this.fromCode = true;
    this.st.select([e.id]);
  }
}
