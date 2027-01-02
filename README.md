# TURZX Studio

Monitor de sistema e editor de telas para displays USB-C (Turing, XuanFang, Kipye Qiye, WeAct e compatíveis), para **Linux** e **Windows**. Mostra no display o uso da CPU e da GPU, temperaturas, rede, clima, cotações, música, fotos e vídeos, com telas que você monta arrastando com o mouse.

Usa o mesmo formato de temas (`theme.yaml`) do [turing-smart-screen-python](https://github.com/mathoudebine/turing-smart-screen-python).

![Editor de telas](docs/img/editor.png)

**Para usar:** [Baixar](#baixar-e-instalar) · [Primeiros passos](#primeiros-passos) · [Funções](#funções) · [Displays](#displays-compatíveis) · [Problemas comuns](#problemas-comuns)
**Para desenvolver:** [Preparar](#preparar-o-ambiente) · [Rodar](#rodar-em-desenvolvimento) · [Enviar código](#enviar-código-e-publicar) · [Gerar pacotes](#gerar-os-pacotes-no-seu-computador)

---

## Baixar e instalar

Tudo está na [página de versões](https://github.com/cesarhfborges/turzx_reloaded/releases/latest), em **Assets**:

| Sistema | Arquivo | Como se atualiza |
|---|---|---|
| Linux, sem instalar | `TURZX-Studio-linux-x64.AppImage` | Sozinho |
| Debian, Ubuntu, Mint | `TURZX-Studio-<versão>-linux-x64.deb` | Baixa sozinho e pede a senha para instalar |
| Windows, instalador | `TURZX-Studio-<versão>-windows-x64-setup.exe` | Sozinho |
| Windows, portátil | `TURZX-Studio-<versão>-windows-x64-portable.zip` | Só avisa; você baixa o novo `.zip` |

Os arquivos `latest*.yml` e `.blockmap` são usados pela atualização automática: não precisa baixá-los. Só há versões para computadores de 64 bits (x64).

### Linux: AppImage

```bash
chmod +x TURZX-Studio-linux-x64.AppImage
./TURZX-Studio-linux-x64.AppImage
```

Deixe o arquivo em uma pasta sua, como `~/Aplicativos`, e não na raiz do sistema: ele precisa poder se substituir ao atualizar.

### Linux: .deb

```bash
sudo apt install ./TURZX-Studio-*-linux-x64.deb
```

Depois, abra **TURZX Studio** pelo menu. Para remover: `sudo apt remove turzx-studio`.

### Windows: instalador

Abra o `windows-x64-setup.exe` e siga as telas. O programa ainda não tem assinatura digital, então o SmartScreen pode avisar na primeira vez: clique em **Mais informações** e em **Executar assim mesmo**.

### Windows: portátil

Extraia o `.zip` inteiro em uma pasta e abra `TURZX Studio.exe`. Suas telas e configurações ficam na subpasta `dados`. Para atualizar, feche o app e extraia a versão nova por cima.

## Primeiros passos

1. Ligue o display em uma porta USB e abra o app.
2. Em **Configurações > Display**, escolha o modelo e o tamanho e salve. A porta pode ficar em "Detecção automática".
3. O app começa no **modo simulado**, em que nada é enviado ao aparelho. Desligue-o na mesma aba para usar o display de verdade.
4. No Linux, abra **Configurações > Sensores** e aplique a permissão da porta do display, se ela aparecer como pendente. Depois, saia da sessão e entre de novo.
5. No **Painel**, escolha o grupo de telas e clique em **Ligar display**.

Para tudo funcionar sozinho, ligue em **Configurações > Geral** as opções "Abrir junto com o computador" e "Ligar o display ao abrir o app".

## Funções

- **Painel:** mostra o que está no ar, liga e desliga o display e escolhe entre tocar as telas em sequência ou fixar uma.
- **Grupos:** reúnem telas de monitoramento, ou fotos, GIFs e vídeos, cada item com o seu tempo.
- **Temas:** cerca de 80 telas prontas. Dá para duplicar, renomear, importar de `.zip` ou pasta e exportar.
- **Editor:** visual, em código (YAML) ou dividido. Tem linhas guia, ímã, ordem de desenho, cadeado, unidades por dado, cor conforme o valor, degradê, brilho, sombra e contorno.
- **Dados disponíveis:** CPU, GPU, memória, disco, rede, ping, data e hora, tempo ligado, clima, criptomoedas, ações e qualquer comando seu (sensores personalizados).
- **Multimídia:** música, volume e avisos do computador aparecem por cima da tela, em vários estilos. Só funciona com a sua permissão, e os avisos nunca são gravados.
- **Sensores:** todos os dados que o app lê, com o valor ao vivo, a busca e o detalhe de cada um.
- **Logs:** botão **Logs** na barra de baixo, ou **F12**. Filtra por nível, parte do app e texto; copia e salva em arquivo.
- **Atualização automática:** procura versões novas ao abrir e a cada 6 horas. Em **Configurações > Sobre** dá para verificar na hora, mudar o intervalo ou desligar.

![Notificações no display e painel de logs](docs/img/logs.png)

## Displays compatíveis

| Modelo | Tamanhos |
|---|---|
| Turing Smart Screen | 2.1", 2.8", 3.5", 4.6", 5", 5.2", 8", 8.8", 9.2" e 12.3" |
| UsbPCMonitor | 3.5" e 5" |
| XuanFang rev. B e flagship | 3.5" |
| Kipye Qiye Smart Display | 3.5" |
| WeAct Studio Display FS V1 | 0.96" e 3.5" |
| Tela simulada, sem aparelho | vários |

A comunicação com os modelos seriais foi conferida com uma porta de teste. Os modelos ligados direto por USB (Turing 4.6", 5.2", 8", 9.2" e 12.3") ainda não foram testados com o aparelho. Se o seu funcionar, ou não, [conte aqui](https://github.com/cesarhfborges/turzx_reloaded/issues).

## Onde ficam seus dados

| Instalação | Pasta |
|---|---|
| Linux | `~/.config/TURZX Studio` |
| Windows, instalador | `%APPDATA%\TURZX Studio` |
| Windows, portátil | `dados`, ao lado do programa |

Atualizar não mexe nessa pasta. Para fazer uma cópia de segurança, feche o app e copie-a inteira.

## Problemas comuns

| O que acontece | O que fazer |
|---|---|
| "Sem permissão para usar a porta do display" | Configurações > Sensores: aplique a permissão, saia da sessão e entre de novo |
| "Outro programa está usando o display" | Feche o programa do fabricante ou o turing-smart-screen-python |
| Nada aparece no aparelho | Veja se o modo simulado está desligado em Configurações > Display |
| O AppImage não abre e fala em FUSE | Instale o pacote `libfuse2` (`libfuse2t64` no Ubuntu 24.04) ou use o `.deb` |
| Faltam temperaturas no Windows | Em Configurações > Sensores, instale ou ative o LibreHardwareMonitor e aceite o pedido do Windows. O app configura tudo e o deixa abrindo com o computador |
| Outro erro | Abra os **Logs** (F12), salve em arquivo e [abra uma issue](https://github.com/cesarhfborges/turzx_reloaded/issues). Leia o arquivo antes de anexar: ele pode ter nomes de pastas suas |

---

# Desenvolvimento

Electron, Angular 21, PrimeNG 21 e TypeScript. A organização do código e as regras do projeto estão no [AGENTS.md](AGENTS.md): leia antes de mudar algo.

## Preparar o ambiente

Você precisa do **Git** e do **Node.js 24** (a versão está em `.nvmrc`). Com o [nvm](https://github.com/nvm-sh/nvm):

```bash
git clone git@github.com:cesarhfborges/turzx_reloaded.git
cd turzx_reloaded
nvm install
npm ci
```

O repositório é grande por causa dos temas e das fontes. Para baixar só o estado atual, use `git clone --depth 1`.

`npm ci` instala exatamente as versões do `package-lock.json`. Use `npm install <pacote>` só para acrescentar uma dependência, e envie o `package-lock.json` junto.

## Rodar em desenvolvimento

```bash
npm run dev
```

Compila e abre o app. Com ele aberto, salvar um arquivo já atualiza: mudanças em `src/` recarregam a janela; em `electron/` ou `shared/`, o app fecha e reabre na mesma página.

| Comando | O que faz |
|---|---|
| `npm run dev` | Compila e abre, com atualização ao salvar |
| `npm start` | Abre o que já está compilado |
| `npm run build` | Confere os tipos e compila tudo |
| `npm test` | Roda os testes |
| `npm run dist:linux` | Gera o `.AppImage` e o `.deb` |
| `npm run dist:win` | Gera o instalador e o `.zip` do Windows |

Neste modo, o app usa o `config.yaml`, o `settings.json` e os temas da própria pasta do projeto. **Confira o `git status` antes de um commit**, para não enviar suas configurações sem querer. A atualização automática só existe no app instalado.

| Pasta | Conteúdo |
|---|---|
| `src/` | Interface (Angular) |
| `electron/` | Processo principal: sensores, display, temas, atualização |
| `shared/` | Tipos e regras usados pelos dois lados |
| `res_ap/` | Temas, fontes e imagens que vão no pacote |
| `defaults/` | Configuração de fábrica dos pacotes |
| `scripts/` | Compilação, versão e publicação |
| `tests/` | Testes |

## Enviar código e publicar

A publicação é automática: **todo envio para a `master` é analisado pelo GitHub**, que decide pelas mensagens de commit se sai uma versão nova.

### Passo a passo

```bash
git switch master
git pull --rebase             # traz a última versão gravada pelo GitHub

# ... faça as mudanças ...

npm run build && npm test     # o GitHub repete isto e para se falhar
git add <arquivos>
git commit -m "feat: gráfico de linha com duas cores"
git push
```

Quando a versão terminar de publicar, rode `git pull --rebase` de novo: o GitHub grava na `master` um commit `chore(release): X.Y.Z` com o número novo e o [CHANGELOG.md](CHANGELOG.md).

Para mudanças maiores, crie uma branch e abra um pull request. Ele é conferido (tipos, testes e compilação), mas só gera versão depois de entrar na `master`.

### Mensagens de commit

O formato é `tipo: descrição` ou `tipo(parte): descrição` ([Conventional Commits](https://www.conventionalcommits.org/pt-br/)):

| Mensagem | Quando usar | Versão |
|---|---|---|
| `fix: corrige a porta no Windows` | Correção (`fix`, `bugfix`, `hotfix`) | 0.1.0 → 0.1.**1** |
| `perf: desenha menos quadros` | Desempenho, ou `revert` para desfazer | 0.1.0 → 0.1.**1** |
| `feat(editor): duas cores no gráfico` | Função nova (`feat`, `feature`) | 0.1.0 → 0.**2**.0 |
| `feat!: novo formato de grupos` | Quebra o uso anterior: `!`, ou `BREAKING CHANGE:` no corpo | 0.1.0 → **1**.0.0 |
| `docs:`, `chore:`, `test:`, `ci:`, `style:`, `refactor:`, `build:` | Não muda o app para quem usa | não gera |

Se vários commits subirem juntos, sai uma versão só, pela maior mudança. Mensagem sem tipo não gera versão. As descrições de `feat`, `fix` e `perf` viram as notas da versão: escreva para quem usa o app.

**Nunca mude a versão do `package.json` nem crie tags `v*` à mão.**

### O que o GitHub faz

```text
Escolher a versão → Dependências → Conferir e compilar ─┬─ Linux (.AppImage e .deb) ────┬─→ Página de versões
                                                        └─ Windows (instalador e .zip) ─┘
```

A página só fica pública com todos os arquivos enviados. Se uma etapa falhar, nada é publicado. Acompanhe em [Actions](https://github.com/cesarhfborges/turzx_reloaded/actions); para tentar de novo, use **Re-run failed jobs**. Para gerar os arquivos sem publicar, abra o fluxo **Versão** e clique em **Run workflow**.

### Se o `git push` for recusado

O GitHub gravou uma versão depois do seu último pull:

```bash
git pull --rebase
git push
```

## Gerar os pacotes no seu computador

```bash
npm run dist:linux    # no Linux
npm run dist:win      # no Windows
```

Os arquivos saem em `release/`. Gerar o instalador do Windows a partir do Linux exige o Wine. Os pacotes levam a configuração neutra de `defaults/`, nunca a sua.

## Licença

[GPL-3.0](LICENSE) ou posterior. Os temas, as fontes e o formato vêm do [turing-smart-screen-python](https://github.com/mathoudebine/turing-smart-screen-python) e da comunidade dele; cada tema mantém o crédito do autor.
