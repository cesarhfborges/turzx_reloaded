# Mecânica do programa original

Constantes, contas e regras do turing-smart-screen-python que o TURZX Studio segue, com o lugar de onde saíram (caminhos dentro da pasta do programa original). A lista para máquinas está em `mechanics.json`.

## De onde isto saiu

O programa original é Python em texto aberto: não há código de máquina para descompilar, e as ferramentas de descompilação recusam o arquivo. As funções foram lidas direto no código-fonte. No lugar do endereço de memória, cada uma tem arquivo e linha.

| Endereço | Função | Regra | Onde está aqui |
|---|---|---|---|
| `library/stats.py:94` | `display_themed_value` | Número alinhado à direita com espaços até o mínimo de caracteres, mais a unidade | src/app/engine/format.ts, readSensor |
| `library/stats.py:124` | `display_themed_percent_value` | Corta as casas decimais (não arredonda); mínimo 3 caracteres | format.ts, caso int |
| `library/stats.py:142` | `display_themed_progress_bar` | A barra também usa o valor cortado para inteiro | theme-renderer.ts, GRAPH |
| `library/stats.py:162` | `display_themed_radial_bar` | Padrões: raio 1, espessura 1, 0 a 360 graus, 1 passo, fundo preto | draw.ts, drawRadial |
| `library/stats.py:222` | `display_themed_line_graph` | Padrões: linha 2, eixo desligado, cor do eixo igual à da linha | draw.ts, drawLine |
| `library/stats.py:248` | `save_last_value` | Fila de tamanho fixo que começa sem leituras | theme-renderer.ts, sample |
| `library/stats.py:724` | `_show_themed_total_data` | Base 1024, uma casa, mínimo 6 | format.ts, bytes |
| `library/stats.py:732` | `_show_themed_tax_rate` | Base 1024, uma casa, espaço e "/s", mínimo 10 | format.ts, rate |
| `library/display.py:41` | `_get_theme_orientation` | Orientação do tema + inverter do usuário | electron/modules/display.ts, frame |
| `library/display.py:58` | `_get_theme_size` | Tamanho em pontos por modelo; sem tamanho, 3.5" | shared/catalog.ts, SIZES |
| `library/display.py:118` | `initialize_display` | Reiniciar (se ligado na configuração), saudar, ligar, brilho, luz, orientação | display.ts, start |
| `library/display.py:145` | `turn_off` | Apaga a tela e depois a luz traseira | display.ts, stop |
| `library/scheduler.py:176` | `WeatherStats` | Intervalo do tema, nunca menos de 300 s; com 0 continua ligado | electron/modules/weather.ts; theme-renderer.ts, active |
| `main.py:145` | `read_new_config` | Configuração sem modelo ou sem tema é ignorada | electron/core/stores.ts, get |
| `main.py:157` | `watch_config` | Só aplica quando o arquivo ficou parado entre duas conferências | stores.ts, changedOutside |
| `main.py:222` | `on_win32_wm_event` | Ao dormir apaga a tela; ao acordar liga e redesenha | display.ts, sleep e wake |
| `library/lcd/lcd_comm.py:251` | `DisplayBitmap` | Estica só quando largura e altura foram informadas | draw.ts, drawPicture |
| `library/lcd/lcd_comm.py:261` | `DisplayText` | Com largura e sem altura, a altura é o tamanho da fonte | draw.ts, drawText |
| `library/lcd/lcd_comm.py:357` | `DisplayProgressBar` | Deitada só se for mais larga do que alta; quadrada conta como em pé | draw.ts, drawBar |
| `library/lcd/lcd_comm.py:432` | `DisplayLineGraph` | Leituras válidas encostadas à esquerda; eixo sem casas decimais | draw.ts, drawLine |
| `library/lcd/lcd_comm.py:529` | `DrawRadialDecoration` | Ponta redonda com centro em ponto inteiro, 2 pontos mais baixa do que larga | draw.ts, cap |
| `library/lcd/lcd_comm.py:552` | `DisplayRadialProgressBar` | Ângulos com resto por 361; passos completos cortados para inteiro | draw.ts, drawRadial |
| `library/sensors/sensors_python.py:65` | `sensors_fans` | Rotação em % com máximo suposto quando a placa não informa | electron/modules/linux-sensors.ts, fans |
| `library/sensors/sensors_python.py:436` | `virtual_used` | Memória usada = total - disponível | electron/modules/sensors.ts |

## Constantes

### Tamanhos

| Valor | Número | Unidade | Fonte |
|---|---|---|---|
| Pontos do display 0.96" | 80x160 | px | `library/display.py:59` |
| Pontos do display 2.1" | 480x480 | px | `library/display.py:61` |
| Pontos do display 2.8" | 480x480 | px | `library/display.py:63` |
| Pontos do display 3.5" | 320x480 | px | `library/display.py:65` |
| Pontos do display 4.6" | 320x960 | px | `library/display.py:67` |
| Pontos do display 5" | 480x800 | px | `library/display.py:69` |
| Pontos do display 5.2" | 720x1280 | px | `library/display.py:71` |
| Pontos do display 8" | 800x1280 | px | `library/display.py:73` |
| Pontos do display 8.8" | 480x1920 | px | `library/display.py:75` |
| Pontos do display 9.2" | 480x1920 | px | `library/display.py:77` |
| Pontos do display 12.3" | 720x1920 | px | `library/display.py:79` |

### Dados de exemplo

| Valor | Número | Unidade | Fonte |
|---|---|---|---|
| Porcentagens | 50 | % | `library/sensors/sensors_stub_static.py:30` |
| Temperatura | 67.3 | °C | `library/sensors/sensors_stub_static.py:31` |
| Frequência da CPU | 2400 | MHz | `library/sensors/sensors_stub_static.py:34` |
| Disco | 1000 | GB | `library/sensors/sensors_stub_static.py:35` |
| Memória | 64 | GB | `library/sensors/sensors_stub_static.py:36` |
| Memória da GPU | 32 | GB | `library/sensors/sensors_stub_static.py:37` |
| Rede | 1061000000 | B/s | `library/sensors/sensors_stub_static.py:38` |
| FPS | 120 | fps | `library/sensors/sensors_stub_static.py:39` |
| Frequência da GPU | 1500 | MHz | `library/sensors/sensors_stub_static.py:40` |
| Data fixa | 1694014609 | s (época Unix) | `library/stats.py:745` |
| Tempo ligado | 4294036 | s | `library/stats.py:782` |

### Desenho

| Valor | Número | Unidade | Fonte |
|---|---|---|---|
| Pontos no histórico do gráfico | 10 | leituras | `library/stats.py:44` |
| Folga da escala automática | 5 | unidades | `library/lcd/lcd_comm.py:480` |
| Volta usada nas contas de ângulo | 361 | graus | `library/lcd/lcd_comm.py:625` |

### Tempos

| Valor | Número | Unidade | Fonte |
|---|---|---|---|
| Menor intervalo do clima | 300 | s | `library/scheduler.py:175` |
| Espera depois de reiniciar o display (rev. A) | 5 | s | `library/lcd/lcd_comm_rev_a.py:132` |
| Pausa depois de cada imagem (rev. B) | 0.05 | s | `library/lcd/lcd_comm_rev_b.py:256` |
| Atualização da rotação dos ventiladores | 500 | ms | `configure.py:793` |

### Porta serial

| Valor | Número | Unidade | Fonte |
|---|---|---|---|
| Velocidade | 115200 | baud | `library/lcd/lcd_comm.py:123` |
| Tentativas para abrir | 10 | vezes | `library/lcd/lcd_comm.py:49` |
| Espera entre tentativas | 1 | s | `library/lcd/lcd_comm.py:50` |
| Mensagem da rev. C | 250 | bytes | `library/lcd/lcd_comm_rev_c.py:200` |

### Ventiladores

| Valor | Número | Unidade | Fonte |
|---|---|---|---|
| Máximo suposto | 1500 | RPM | `library/sensors/sensors_python.py:100` |
| Máximo suposto acima de 1500 | 2200 | RPM | `library/sensors/sensors_python.py:98` |
| Máximo suposto acima de 2200 | 3000 | RPM | `library/sensors/sensors_python.py:96` |

### Editor

| Valor | Número | Unidade | Fonte |
|---|---|---|---|
| Moldura da luz | 12 | px | `theme-editor.py:80` |
| Passo do zoom | 0.2 | x | `theme-editor.py:226` |
| Passo curto das setas | 1 | px | `pedido do dono` |
| Passo longo das setas | 10 | px | `pedido do dono` |

### Tempos

| Valor | Número | Unidade | Fonte |
|---|---|---|---|
| Conferência do config.yaml | 1 | s | `main.py:78` |

### Desenho

| Valor | Número | Unidade | Fonte |
|---|---|---|---|
| Casas decimais das porcentagens lidas | 1 | casa | `library/sensors/sensors_python.py:126` |

### Brilho

| Valor | Número | Unidade | Fonte |
|---|---|---|---|
| Aviso no Turing 3.5" | 50 | % (acima de) | `configure.py:781` |

### Desenho

| Valor | Número | Unidade | Fonte |
|---|---|---|---|
| Altura a menos da ponta redonda do medidor | 2 | px | `library/lcd/lcd_comm.py:549` |

## Contas

- **Barra:** parte preenchida = (valor - mínimo) / (máximo - mínimo) x tamanho - 1, com as duas pontas incluídas (`library/lcd/lcd_comm.py:399`).
- **Radial:** fração = (valor - mínimo) / (máximo - mínimo); os ângulos usam resto da divisão por 361, não 360 (`library/lcd/lcd_comm.py:619`, `library/lcd/lcd_comm.py:625`).
- **Gráfico de linha:** com escala automática, o intervalo vai de (menor leitura - 5) a (maior leitura + 5), sem sair do mínimo e do máximo do tema (`library/lcd/lcd_comm.py:480`).
- **Caixa do texto:** da menor posição entre zero e o início da tinta até a maior entre o avanço e o fim da tinta; é ela que centraliza o texto no radial (`library/lcd/lcd_comm.py:735`).
- **Brilho da rev. A:** 255 - nível / 100 x 255, então 0 é o mais claro (`library/lcd/lcd_comm_rev_a.py:151`).
- **Mínimo de caracteres:** os números são alinhados à direita: 3 para % e °C, 4 para GHz e FPS, 5 para memória e disco, 6 para ping e total de rede, 10 para taxa de rede. O tema pode trocar com `MIN_SIZE` (`library/stats.py:101`).

## Regras

- A orientação junta o que o tema pede com a opção de inverter do usuário: em pé 0, em pé invertida 1, deitada 2, deitada invertida 3 (`library/display.py:47`).
- Tema sem tamanho informado é tratado como 3.5" (`library/display.py:83`).
- Antes de redesenhar um texto, o trecho do fundo é restaurado com `BACKGROUND_IMAGE` ou `BACKGROUND_COLOR` (`library/lcd/lcd_comm.py:261`).
- Reiniciar os displays ligados direto por USB fica desligado de propósito (`library/lcd/lcd_comm_turing_usb.py:948`).
- Um `Y` ou `N` como nome de campo no tema é texto, não sim/não, como no leitor de YAML do original.

- **Arredondamento:** empates exatos vão para o dígito par (4,125 vira 4.12). As porcentagens de CPU, memória, swap e disco chegam com uma casa antes de serem cortadas: 22,96 % é mostrado como 23 %.
- **Idioma das datas:** vale a primeira variável preenchida entre `LC_TIME`, `LANGUAGE`, `LC_ALL`, `LC_CTYPE` e `LANG` (biblioteca Babel).

## Diferenças de propósito

- Um medidor circular de frequência faz o original parar com erro; aqui ele funciona.
- Frequência e ventoinha da NVIDIA vêm do `nvidia-smi`; o original não lê a frequência (mostra "nan") e só vê a ventoinha quando a placa-mãe a informa.
- O uso da GPU no original pode aparecer 1 ponto abaixo (29 % vira 28 %) por uma conta com fração; aqui não.
- A ventoinha escolhida pelo usuário sempre vale; no original, outra ventoinha de CPU listada antes toma o lugar.
- A taxa de rede divide pelo tempo que passou de fato, não pelo intervalo pedido.
- Antes de AM/PM vai um espaço comum, não o espaço estreito que quase nenhuma fonte tem.
- Cada item pode escolher unidade (`UNIT`), casas (`DECIMALS`) e esconder o sufixo também em rede, clima e sensores personalizados. Sem escolha, o texto é o do original. Memória conta de 1024 em 1024 e disco de 1000 em 1000, como nele. O mínimo de caracteres vale para a parte inteira: as casas pedidas em `DECIMALS` entram por fora dele.
- Ordem de desenho: a tela segue a ordem do original até a primeira arrumação na lista. Depois vale a seção `order:` do tema, que o original ignora: lá a tela continua na ordem dele. Em telas arrumadas, os itens não repõem mais o recorte da imagem de fundo, para não furar o que estiver no meio.
- Efeitos visuais (`GRADIENT`, `GLOW`, `SHADOW`, `TEXT_OUTLINE` e suas quantidades) só existem aqui: o original ignora as chaves e desenha o item liso. Em telas com algum efeito ligado, os itens não repõem o recorte da imagem de fundo, para não cortar o brilho do vizinho.
- Só existem aqui: trava de item (`LOCKED`), cor conforme o valor (`COLOR_STEPS`), música e volume (`MUSIC.*`), capa da música (`COVER`) e balão de avisos. O original ignora essas chaves nos temas.
- Clima com provedor escolhido: Open-Meteo (padrão sem chave) ou OpenWeatherMap (o do original), consultados a cada 1 hora ou no tempo escolhido em Configurações, e não no intervalo do tema. Com a localização de exemplo do original, a tela pede a cidade em vez de mostrar o tempo de Lyon.
- "Estilo macOS" e "Estilo Windows" (avisos, música e volume) são desenhos próprios que lembram esses sistemas, sem logotipos; o fundo translúcido desfoca o que está atrás.
- Apagar ao dormir vale em todos os sistemas; no original, só no Windows.

## Medido

- 8320 textos e números produzidos pelas funções do original e comparados com os daqui: iguais, fora o espaço antes de AM/PM e o sinal de "-0". Uma amostra fica em `tests/original-values.test.ts`.
- 74 temas desenhados pelos dois programas com os dados de exemplo: em média 0,83 % dos pontos têm diferença visível, no pior caso 4,75 % (suavização de letras pequenas).
- 299 mensagens de 13 combinações de aparelho e versão, idênticas byte a byte (`tests/drivers.test.ts`). O aparelho físico não foi usado.
- Arrumar a lista sem mudar nada de lugar mantém o desenho: das 80 telas, 77 ficam idênticas e 3 mudam de 7 a 54 pontos, em beiradas de letras que se encostam (dados de exemplo, 27/12/2026).
- Com os efeitos desligados, as 80 telas saem idênticas, ponto a ponto, às de antes deles. Com todos no máximo em todos os itens, um quadro leva cerca de 7 ms na tela de 3.5" e 17 ms na de 8" (28/12/2026, neste computador, sem o display).
