# TURZX Studio: guia para quem mexe no código (pessoas e IAs)

Monitor de sistema e editor de telas para displays USB-C. Angular 21, PrimeNG 21, Electron e TypeScript. Lê e grava os mesmos temas (`theme.yaml`) do turing-smart-screen-python (GPL-3.0), guardados em `res_ap/`.

## Rodar

- `npm run dev`: compila e abre. Com o app aberto, salvar um arquivo já atualiza: mudança em `src/` recarrega a janela; mudança em `electron/` ou `shared/` recompila, fecha e reabre o app na mesma página.
- `npm test`: temas, grupos, YAML e as mensagens dos displays seriais.
- `npm run build`: confere os tipos e compila tudo.
- `npm run dist:linux` e `npm run dist:win`: geram em `release/` o `.AppImage` e o `.deb`, ou o instalador e o `.zip` portátil do Windows (este, de preferência no próprio Windows). Os pacotes levam as telas de `res_ap/` e só as configurações neutras de `defaults/`, nunca as da pessoa. Na primeira vez que abre, o app copia tudo para `~/.config/TURZX Studio` (`electron/core/first-run.ts`) e passa a usar só essa cópia. Bibliotecas da interface ficam em `devDependencies`, porque já vão compiladas em `dist/`; em `dependencies`, só o que o pacote precisa carregar.
- `electron . --screenshot shots/now.png [--page grupos]`: abre sem mostrar janela, salva a foto e sai. Trabalha em cópias das configurações, mas salvar uma tela grava mesmo em `res_ap/themes`.

## Versões automáticas

Todo envio para a `master` passa por `.github/workflows/release.yml`: escolhe a versão, instala as dependências, confere, gera Linux e Windows em etapas separadas e publica na página de versões. O número sai das mensagens de commit desde a última versão (`scripts/next-version.mjs`, com testes):

| Mensagem | Versão |
|---|---|
| `fix: ...`, `perf: ...`, `revert: ...` | 0.1.0 → 0.1.1 |
| `feat: ...` ou `feature: ...` | 0.1.0 → 0.2.0 |
| `feat!: ...` ou `BREAKING CHANGE:` no corpo | 0.1.0 → 1.0.0 |
| `docs`, `chore`, `test`, `ci`, `style`, `refactor`, `build` ou sem prefixo | não gera versão |

- Nunca mude a versão do `package.json` à mão: o GitHub grava um commit `chore(release): X.Y.Z` na `master`, com o `CHANGELOG.md`. Depois de cada versão, rode `git pull --rebase` antes de enviar de novo.
- A primeira versão publicada é a que já está no `package.json`.
- Cada etapa escreve um resumo na página da execução, assim que termina (`scripts/summary.mjs`, com testes). `passo <nome> <comando>` mede um comando e mostra o fim da saída se ele falhar. Um erro no resumo nunca derruba a versão.
- Rodar o fluxo à mão, em Actions, gera os arquivos sem publicar.

## Onde fica cada coisa

| Pasta | Conteúdo |
|---|---|
| `shared/` | Tipos, catálogo de sensores e leitura de temas, usados pelos dois lados |
| `electron/core` | Configurações, contexto dos módulos, atualização ao vivo |
| `electron/modules` | Um arquivo por recurso: sensores, mercado, clima, temas, mídia, display |
| `electron/drivers` | Comunicação com cada modelo de display |
| `src/app/engine` | Desenho das telas |
| `src/app/features` | Páginas: Painel, Grupos, Temas, Multimídia, Sensores, Editor, Configurações |

O conceito central é o **grupo** (`shared/groups.ts`): painéis ou player de mídia. O Painel só escolhe o grupo e como ele toca. Configurações de display e de monitoramento ficam apenas em Configurações.

## Acrescentar

- **Página:** uma linha em `src/app/features/registry.ts`; com `menu: true` ela entra no menu do topo.
- **Barra de status:** `src/app/shared/status-bar.ts`, o rodapé do app (display, o que está no ar, avisos, aparência, versão). O que some em janela estreita leva a classe `low`.
- **Logs:** no processo principal, `log.info('Parte', 'mensagem', 'detalhe')` (`electron/core/log.ts`); na janela, `console.warn('[Parte] mensagem')` já chega ao painel. Erro em um canal de `IpcApi` é registrado sozinho. O livro, o filtro e o texto para copiar ficam em `shared/logs.ts` (com testes), o painel em `src/app/shared/log-panel.ts` (botão Logs ou F12). Ficam só na memória; nunca registre senhas, chaves, avisos nem músicas.
- **Atualização do app:** `electron/modules/updates.ts` (electron-updater), com as regras em `shared/updates.ts` (com testes) e a escolha em Configurações > Sobre (`about-form.ts`). O nome do AppImage não leva a versão, para o arquivo da pessoa continuar no mesmo lugar. A versão portátil do Windows só avisa. Antes de instalar, `ctx.release()` desliga o display e solta a trava de cópia única.
- **Recurso do processo principal:** implemente `AppModule` (`electron/core/context.ts`), inclua em `electron/modules/index.ts` e declare os canais em `IpcApi` (`shared/types.ts`).
- **Sensor:** descreva-o em `shared/catalog.ts` e entregue o valor em um módulo. Ele aparece sozinho como origem de dados no editor.
- **Algo que se edita e se salva:** registre em `Unsaved.watch()` (`src/app/core/unsaved.ts`). Fechar a janela, sair do app ou trocar de página passa a perguntar entre salvar, descartar e continuar. Nunca recupere rascunhos depois de fechar.
- **Auxílio visual do editor (régua, linhas guia, ímã):** a conta fica em `src/app/features/editor/guides.ts` (com testes) e as opções em `aids.ts`, tudo atrás de um botão só com ícone. São preferências do editor e nunca vão para o tema. O tamanho de um item sai sempre de `extent()`: escolhido ou vizinho, a medida é a mesma.
- **Opção de um tipo de item:** uma linha em `src/app/features/editor/schema.ts`. Com vários itens escolhidos, `commonSections()` mostra só as que todos têm.
- **Ordem de desenho:** a lista do editor é a ordem: em cima fica atrás, embaixo fica na frente, grupo por grupo. Toda mudança passa por `shared/order.ts` (com testes) e fica na seção `order:` do tema (`GROUPS` e `ITEMS`), que o programa original ignora. Sem ela vale a ordem do original; com ela, `LAYER` não conta mais.
- **Arrastar para ordenar:** use o `@angular/cdk/drag-drop`; o visual já está em `src/styles.css`. Todo arraste precisa de um caminho pelo teclado (Alt + setas) ou por botão.
- **Texto que se pode marcar:** a seleção é desligada no app todo. Campos e o código continuam livres; um texto feito para copiar (mensagem de erro, registro) leva a classe `copy`.
- **Efeitos visuais:** degradê e brilho (barra, medidor, linha), sombra e contorno (textos). Chaves, valores padrão e limites ficam em `shared/effects.ts` (com testes), o desenho em `src/app/engine/draw.ts` e os campos em `schema.ts`. Todo efeito começa desligado, tem quantidade e obedece ao botão geral da tela (`display.EFFECTS`).
- **Cadeado e cor conforme o valor:** ficam no tema como `LOCKED` e `COLOR_STEPS` (`shared/steps.ts`); o programa original ignora os dois.
- **Música, volume e avisos:** `electron/modules/multimedia.ts` e `music.ts` conversam com o sistema pelo `busctl` (`electron/core/user-bus.ts`) no Linux; no Windows, com `assets/windows/multimedia.ps1` (`electron/core/windows-media.ts`), um script só em ASCII que troca linhas de JSON com o app. Nada é lido sem a permissão em Configurações > Multimídia, e os avisos nunca são gravados. Fila, tempo e testes das notificações ficam em `src/app/core/balloons.ts`.
- **Layout ou tema de cor das notificações:** descreva-o em `LAYOUTS` ou `SKINS` (`shared/multimedia.ts`); cada layout também precisa de um desenho em `DRAWINGS` (`src/app/engine/balloon.ts`, há teste). Avisos, música e volume têm layouts e ajustes separados. Os estilos `mac` e `windows` existem nos três tipos e trazem as próprias cores em `set`; ao sair deles, as cores da pessoa voltam.
- **Abrir com o computador:** `electron/modules/startup.ts` grava só o próprio arquivo de início; `--hidden` abre direto na bandeja.
- **Divisórias do editor:** a linha que se arrasta é `src/app/shared/divider.ts`; larguras, mínimos e o ajuste à janela ficam em `src/app/features/editor/panes.ts` (com testes). São preferências do editor, uma por modo.
- **Unidade de um dado:** `shared/units.ts` diz quais unidades, casas e sufixo servem para cada sensor; um sensor novo precisa entrar em `MEASURES` (há teste). No tema ficam `UNIT` e `DECIMALS`, que o programa original ignora.
- **Pacotes de temas:** `shared/theme-pack.ts` entende os arranjos de `.zip` que a comunidade publica; `electron/modules/theme-share.ts` lê e grava. Nunca substitui tema nem fonte existente.
- **Provedor de clima:** descreva-o em `shared/weather.ts` e ensine-o a consultar em `SOURCES` (`electron/modules/weather-providers.ts`, há teste). Ele aparece sozinho em Configurações > Clima e ping; a escolha fica em `WEATHER_PROVIDER` no `config.yaml`, que o programa original ignora.
- **Display:** estenda `SerialDriver` e acrescente um caso em `tests/drivers.test.ts`.

## Regras de Angular e PrimeNG

- Componentes independentes, `ChangeDetectionStrategy.OnPush`, sem zone.js. Estado em `signal`, `computed`, `linkedSignal`; `effect` só para falar com algo de fora.
- `input()`, `output()`, `model()`, `viewChild()` e `inject()`; `@if`, `@for`, `@switch`. Eventos do elemento no campo `host`. Nada de `@Input`, `@Output`, `@HostListener`, `*ngIf`, `*ngFor`, `ngClass`.
- PrimeNG: não use `styleClass`, `transitionOptions`, nem `label`/`icon` na diretiva `pButton`. Use `class`, `<p-button>` e as opções `pt`.
- O menu do app fica só no topo, nunca lateral. Dentro de Configurações, os assuntos ficam à esquerda e o conteúdo à direita. Toda cor precisa funcionar no claro e no escuro (`light-dark()` ou as variáveis de `src/styles.css`).

## Documentação para IAs

- `docs/ai/angular-best-practices.md`, `docs/ai/primeng-llms.txt` (índice) e `docs/ai/primeng-llms-full.txt` (completo).
- Cada página do PrimeNG existe em texto, por exemplo `https://v21.primeng.org/llms/components/button.md`.
- `.mcp.json`, `.cursor/` e `.vscode/` já ligam o servidor MCP do PrimeNG; ele vale a partir da próxima sessão da IA.

## Limites conhecidos

- As cotações vêm do CoinGecko e do Yahoo Finance; o do Yahoo não é um serviço oficial e pode mudar.
- Música, volume e avisos funcionam no Linux e no Windows. No Linux foram testados com um tocador e avisos de mentira, em um barramento separado. No Windows, os avisos são conferidos a cada segundo, e só chegam os que passam pela central de notificações.
- No Windows, temperaturas e ventoinhas dependem do LibreHardwareMonitor aberto como administrador, com o servidor web ligado. O botão Ativar em Configurações > Sensores faz tudo (`electron/modules/lhm.ts` e `assets/windows/lhm.ps1`). Esse servidor escuta em todas as placas de rede; é assim que ele funciona.
- FPS não tem fonte no Linux. O clima vem do Open-Meteo, sem chave (grátis só para uso não comercial), ou do OpenWeatherMap, com chave.
- Os displays seriais foram conferidos byte a byte com uma porta falsa, não com o aparelho. Os modelos ligados direto por USB e a versão para macOS não foram testados. Os pacotes do Windows não têm assinatura digital: o SmartScreen avisa na primeira vez.
