import { ChangeDetectionStrategy, Component } from '@angular/core';

/** O ícone do app, igual ao de `assets/icon.png`. O tamanho vem da altura dada por quem usa. */
@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `<svg viewBox="44 12 169 233"><rect x="49" y="17" width="159" height="223" rx="24" fill="#1c212b" stroke="#57c8ff" stroke-width="10" />
    <g fill="#3e444f"><rect x="72" y="56" width="113" height="24" rx="12" /><rect x="72" y="108" width="113" height="24" rx="12" /><rect x="72" y="160" width="113" height="24" rx="12" /></g>
    <rect x="72" y="56" width="97" height="24" rx="12" fill="#50fa7b" /><rect x="72" y="108" width="65" height="24" rx="12" fill="#57c8ff" /><rect x="72" y="160" width="81" height="24" rx="12" fill="#f1fa8c" /></svg>`,
  styles: `:host { display: block; flex: none } svg { display: block; height: 100% }`,
})
export class Logo {}
