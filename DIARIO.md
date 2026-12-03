# Diário de desenvolvimento — Ponto Cego

## Sessão 1 – 24 de novembro de 2026

**Objetivo:** estrutura base do jogo, cenas, movimento do drone e primeiro conceito técnico (segmentação por cor).

**Atividades realizadas:**
- Criei a estrutura do projeto com Phaser 4.2.1 local (`lib/`) e módulos ES (`src/`).
- Criei as cenas Boot, Preload (com barra de progresso), Menu, Instruções, Opções, Jogo, HUD e Game Over.
- Criei a classe `Player` (drone) com spritesheet animada de 2 frames e mudança de cor com tint (teclas 1–3).
- Criei a classe `SecurityCamera`: varrimento sinusoidal, cone de visão por raycasting bloqueado pelas paredes e verificação de linha de vista.
- Implementei o conceito 1: `ColorUtils` (RGB → Lab, ΔE CIE76) e `ColorSegmenter`, que lê os píxeis do chão numa coroa à volta do drone e compara com a cor do drone.
- Defini os níveis 1 (Armazém, em modo tutorial: uma mecânica por sala) e 2 (Laboratório, tons parecidos e câmaras a rodar) em `LevelConfig`.
- Ficheiros a apanhar com posições sorteadas entre candidatas (aleatoriedade controlada), núcleo de saída, vidas, bónus de tempo e bónus sem deteções.
- HUD com pontos, ficheiros, barra de visibilidade (ΔE / limiar), barra de alarme, cor atual e vidas.
- Opções (som, dificuldade = limiar ΔE) e recorde guardados em `localStorage`.
- Controlos táteis: joystick virtual e botões de cor.

**Problemas:**
- Ao testar, o browser avisava que as leituras repetidas com `getImageData` no canvas do chão eram lentas.

**Solução:**
- Criei o contexto do canvas com `{ willReadFrequently: true }` e passei a ler os píxeis uma só vez para o `ColorSegmenter`.

**Decisões:**
- O chão é desenhado num canvas com ruído leve por píxel, para a câmara analisar uma imagem real e não uma cor fixa.
- A média de cor do fundo é feita em Lab e não em RGB, porque o Lab corresponde melhor à perceção humana.
- Os níveis estão em código nesta fase; mais tarde passam para mapas do Tiled.

**Uso de IA:** o código desta sessão foi gerado com o Claude (Anthropic) a partir da especificação do relatório inicial. Revi e testei o jogo no browser.

## Sessão 2 – 27 de novembro de 2026

**Objetivo:** implementar o conceito técnico 2 (portas com reconhecimento do padrão desenhado).

**Atividades realizadas:**
- Criei a classe `GestureRecognizer` com o algoritmo $1 Unistroke Recognizer (Wobbrock, Wilson e Li, 2007): reamostragem para 64 pontos, rotação pelo ângulo indicativo, escala, translação e comparação com os modelos pela distância média, com procura dourada da melhor rotação (±45°).
- Criei os modelos do triângulo, do quadrado e do círculo. Para os polígonos gerei variantes a começar em cada vértice e nos dois sentidos, para o jogador poder começar a desenhar em qualquer canto.
- Criei a classe `ScannerDoor`: a porta bloqueia a passagem e a visão das câmaras e pede uma forma sorteada ao criar o nível (aleatoriedade controlada).
- Criei o `ScannerPanel`: quando o drone está perto de uma porta, aparece um painel com o modelo e uma área para desenhar com o rato ou com o dedo. Ao largar, o traço é reconhecido e aparece a forma e a percentagem de semelhança. A porta abre com a forma certa e semelhança igual ou superior a 75%.
- Acrescentei duas portas a cada nível, sons de porta a abrir e de erro, e a regra nova nas instruções.
- No telemóvel, o joystick ignora os toques feitos dentro da área de desenho.

**Problemas:**
- O $1 Recognizer depende do ponto onde o traço começa e do sentido em que é desenhado: um triângulo começado noutro vértice ou no sentido contrário teria uma semelhança baixa com um único modelo.

**Solução:**
- Gerei variantes dos modelos para todos os vértices iniciais e para os dois sentidos.

**Decisões:**
- Para o jogo ficar simples, o alarme não sobe enquanto o jogador está a desenhar no scanner.
- Aumentei o tempo até ao alarme de 600 para 800 ms (constante `TEMPO_ATE_ALARME` em `GameScene.js`).
- O limiar de 75% está na constante `LIMIAR_PADRAO` em `ScannerPanel.js`, para ser fácil de ajustar.

**Uso de IA:** código gerado com o Claude (Anthropic); testei as três formas no browser.

## Sessão 2 (continuação) – 27 de novembro de 2026

**Objetivo:** aplicar a sugestão do professor de usar a EXPONOR como cenário (parte interior).

**Atividades realizadas:**
- Procurei a planta da EXPONOR na internet. Não encontrei uma planta desenhada pública; usei a lista oficial de espaços do site da EXPONOR, que indica as posições relativas: o Hall 2 fica entre o Pavilhão 5 e o Foyer (entrada principal), e a Galeria 1 entre os Pavilhões 1 e 4.
- O nível 1 passou a ser o interior da EXPONOR, numa versão simplificada: Foyer (entrada principal) → Hall 2 → Pavilhão 5.
- Acrescentei stands de feira como obstáculos (colisão e bloqueio da visão das câmaras) e os nomes das zonas escritos no chão.

**Decisões:**
- Os nomes das zonas são objetos de texto por cima do chão e não são desenhados na imagem, para não alterarem os píxeis que as câmaras analisam.
- A parte exterior (outdoor) fica para a próxima sessão, com sombras e variação de luz a afetar a deteção por cor.

**Uso de IA:** código gerado com o Claude (Anthropic); testei o nível no browser.

## Sessão 3 – 27 de novembro de 2026

**Objetivo:** deixar a interface mais bonita e preparar o jogo para o telemóvel.

**Atividades realizadas:**
- Defini um tema de cores e um tipo de letra comuns (`TEMA` e `FONTE` em `config.js`), num estilo de "sala de segurança": fundo escuro, turquesa como cor principal, amarelo nas portas e vermelho no alarme.
- Os menus (Menu, Instruções, Opções e Game Over) passaram a ter um fundo animado com grelha, um cone de câmara a varrer e partículas (`FundoMenu.js`). Há transições com fade entre cenas.
- Botões com cantos arredondados e efeito ao passar o rato. No menu, o drone flutua e vai trocando de cor.
- As instruções estão agora em quatro cartões, um por mecânica.
- Redesenhei o drone (4 frames com as hélices a rodar), a câmara, os ficheiros, o núcleo e um coração para as vidas.
- HUD novo, organizado em blocos: pontos, ficheiros, nível, barras de visibilidade e de alarme, cor atual e vidas.
- Menu de pausa (botão no HUD ou teclas P/ESC).
- No início de cada nível aparece uma faixa com o nome do nível, e ao apanhar um ficheiro aparece "+100".
- Telemóvel: botão de ecrã inteiro, aviso para rodar o telemóvel quando está na vertical, bloqueio do zoom e do scroll ao tocar, joystick e botões de cor maiores, com a cor ativa assinalada.

**Problemas:**
- Ao testar a pausa, a tecla P era apanhada pela UIScene e pela PauseScene ao mesmo tempo: o jogo retomava e voltava logo a pausar.

**Solução:**
- Só a UIScene trata as teclas P/ESC, e alterna entre pausar e retomar.

**Testes:** testei no browser do computador e numa emulação de telemóvel na horizontal (844x390, com toque).

**Uso de IA:** código gerado com o Claude (Anthropic).

## Sessão 3 (continuação) – 27 de novembro de 2026

**Objetivo:** fazer a parte exterior da EXPONOR, como o professor sugeriu, e ligá-la ao conceito 1.

**Atividades realizadas:**
- O nível 2 deixou de ser o "Laboratório" e passou a ser o exterior: dois relvados, o parque de estacionamento no meio e a fachada de um pavilhão em cima. Tem carros estacionados, árvores e grades com um portão de scanner cada.
- Sombras fixas: a fachada e as árvores fazem sombra. Os píxeis dessas zonas ficam mesmo mais escuros na imagem do chão (60% da luz), por isso a câmara vê outra cor.
- Nuvens: duas sombras de nuvem atravessam o mapa devagar, cada uma a uma altura sorteada. O `ColorSegmenter` passou a ter uma função de iluminação: quando lê um píxel debaixo de uma nuvem, multiplica a cor por 0,6.
- Cada nível pode agora ter as suas cores de camuflagem. No exterior são Relva, Relva à sombra e Alcatrão.
- No início de cada nível, a faixa do título mostra uma dica própria desse nível.

**Decisões:**
- A sombra da nuvem é desenhada por baixo do drone. A ideia é que o painel de camuflagem do drone emite luz própria e não escurece. Assim, quando a nuvem passa por cima, o jogador tem de trocar para "Relva à sombra" ou esperar que ela passe.
- Fiz as contas do ΔE antes de escolher as cores: relva ao sol contra relva à sombra dá cerca de 24, e alcatrão contra alcatrão à sombra cerca de 14. Os dois ficam acima do limiar normal (12), por isso a sombra obriga mesmo a reagir.
- Guardei o jogo em `window.jogo` para o poder inspecionar na consola do browser durante os testes.

**Testes:** testei o nível no browser. Com a cor "Relva" e o drone debaixo de uma nuvem, a visibilidade foi a 100%. Quando a nuvem passou, desceu para 16%.

**Uso de IA:** código gerado com o Claude (Anthropic).

## Sessão 4 – 2 de dezembro de 2026

**Objetivo:** acrescentar os drones autónomos que o professor sugeriu, sem complicar demasiado o jogo.

**Atividades realizadas:**
- Criei a classe `PatrolDrone`. Cada drone-guarda segue uma lista de pontos de passagem (waypoints) e, quando chega ao último, volta ao primeiro. Roda devagar para a direção em que vai.
- O drone-guarda leva uma câmara montada. Reaproveitei a `SecurityCamera`: acrescentei o método `posicionar()`, que coloca a câmara na posição e na direção do drone em cada frame. O cone de visão anda com o drone e a deteção continua a ser a mesma (cone, linha de vista e ΔE).
- Se o drone-guarda tocar no jogador, dispara logo o alarme.
- Pus um drone no Pavilhão 5 (nível 1) e dois no exterior (nível 2): um no corredor do parque e outro no relvado da direita.
- Para se distinguirem do drone do jogador, são vermelhos, um pouco maiores e têm uma luz a piscar.

**Decisões:**
- Não usei física nos drones-guarda: voam por cima de tudo e os percursos só passam por zonas livres, por isso basta mover a posição em direção ao ponto seguinte.
- As constantes `VELOCIDADE_PATRULHA` e `DISTANCIA_CONTACTO` estão no início de `PatrolDrone.js`, para serem fáceis de mudar.

**Uso de IA:** código gerado com o Claude (Anthropic); testei os dois níveis no browser.

## Sessão 4 (continuação) – 2 de dezembro de 2026

**Objetivo:** fazer com que os drones-guarda reajam quando o jogador é visto.

**Atividades realizadas:**
- Criei o `Pathfinding.js` com o algoritmo A*. O mapa é dividido numa grelha de 30 x 15 mosaicos, e um mosaico fica bloqueado se tocar numa parede, num obstáculo ou numa porta fechada. O A* procura o caminho mais curto em 4 direções, usando a distância de Manhattan como estimativa.
- Os drones-guarda passaram a ter quatro estados: patrulha, investigar, procurar e regressar. Quando uma câmara vê o jogador, os drones calculam o caminho até esse sítio e vão lá mais depressa. Ao chegar, rodam à procura durante 2,5 segundos e depois voltam ao percurso de patrulha, outra vez com o A*.
- Enquanto investigam, aparece um "!" amarelo por cima do drone.

**Problemas:**
- Correr o A* em todos os frames, enquanto o jogador está a ser visto, era desnecessário.

**Solução:**
- Os alertas aos drones são enviados no máximo uma vez a cada 600 ms (constante `INTERVALO_ALERTA` na `GameScene`).

**Decisões:**
- A grelha é refeita sempre que um drone calcula um caminho. Assim, uma porta que o jogador abriu passa a deixar passar os drones. Uma porta fechada impede-os de chegar, o que também faz sentido no jogo.
- Usei só 4 direções no A* para o código ficar simples de explicar.

**Testes:** testei a função do A* em separado (o caminho existe com as portas abertas e não existe com uma porta fechada) e no browser: o drone do parque foi ao ponto indicado, procurou e voltou à patrulha.

**Uso de IA:** código gerado com o Claude (Anthropic).

## Sessão 5 – 3 de dezembro de 2026

**Objetivo:** cumprir o que ficou prometido no relatório inicial e ainda faltava, a começar pela aleatoriedade das câmaras.

**Atividades realizadas:**
- Comparei o relatório de 18 de novembro com o código e fiz a lista do que faltava: aleatoriedade das câmaras, gerador de interferência, som de passos, controlo de volume, cor base do drone, mapas no Tiled e o limiar do scanner (prometi 80% e estava em 75%).
- As câmaras passaram a ter o ângulo inicial e a velocidade de varrimento sorteados em cada jogo, dentro de limites: o ângulo varia até ±10° e a velocidade é multiplicada por um valor entre 0,8 e 1,25. O código está no método `sortearCamera()` da `GameScene`, com as constantes `VARIACAO_ANGULO`, `VELOCIDADE_MIN` e `VELOCIDADE_MAX`.
- Subi o limiar do scanner para 80% (`LIMIAR_PADRAO` em `ScannerPanel.js`), como estava no relatório inicial.

**Testes:** confirmei no browser que os ângulos e as velocidades mudam de jogo para jogo. Testei o reconhecedor com traços tremidos de propósito: o triângulo, o quadrado e o círculo deram sempre mais de 90%, por isso o limiar de 80% continua a ser fácil de atingir.

**Uso de IA:** ferramenta Claude (Anthropic). Finalidade: gerar o código do sorteio e testá-lo. Resultado usado: o método `sortearCamera()` e as três constantes. Decisão minha: fazer primeiro esta tarefa, por ser rápida, e manter o limiar prometido de 80%.

## Sessão 5 (continuação) – 3 de dezembro de 2026

**Objetivo:** fazer uma versão simples do gerador de interferência prometido no relatório inicial.

**Atividades realizadas:**
- Em vez de um gerador controlado pelo jogador, criei zonas de interferência fixas no exterior (as antenas do parque). Dentro delas, cada píxel que a câmara lê recebe um valor aleatório até ±45 em cada canal R, G e B.
- O `ColorSegmenter` passou a calcular também o desvio das amostras do fundo: a distância média (ΔE) de cada amostra à cor média.
- A `GameScene` usa um limiar adaptativo: limiar atual = limiar da dificuldade + (desvio − 8), quando o desvio passa de 8. Com o fundo cheio de ruído, a câmara não consegue separar o drone do fundo e o limiar sobe. A barra de visibilidade usa este limiar atual.
- As zonas têm estática animada e a etiqueta "INTERFERÊNCIA", para o jogador as reconhecer.

**Problemas:**
- A primeira ideia era só somar ruído às leituras. Mas o ruído é aleatório e tem média zero: ao fazer a média de 48 amostras, quase desaparecia e o ΔE ficava praticamente igual.

**Solução:**
- Passei a medir o desvio das amostras, que cresce muito com o ruído (de cerca de 1,3 no chão normal para cerca de 25 dentro da zona), e a usá-lo para subir o limiar.

**Decisões:**
- O desvio só conta a partir de 8 (`DESVIO_NORMAL`). Assim o ruído leve do chão e as linhas do parque (desvio perto de 11) quase não mexem no equilíbrio do jogo.
- As constantes `AMPLITUDE_INTERFERENCIA` e `DESVIO_NORMAL` estão no início da `GameScene`.

**Testes:** medi no browser o ΔE e o desvio em quatro sítios (relva, alcatrão, zona de interferência e junto a uma linha do parque) e confirmei que só a zona de interferência sobe muito o limiar.

**Uso de IA:** ferramenta Claude (Anthropic). Finalidade: propor e gerar o código das zonas e do limiar adaptativo, e testá-lo. Resultado usado: as alterações no `ColorSegmenter` e na `GameScene` e as duas zonas no nível 2. Decisão minha: fazer uma versão simples com zonas fixas no exterior, em vez de um gerador controlado pelo jogador.

## Sessão 5 (continuação) – 3 de dezembro de 2026

**Objetivo:** controlo de volume, som do motor do drone e um gestor de áudio simples.

**Atividades realizadas:**
- Criei a classe `AudioManager` (`src/systems/AudioManager.js`). Aplica as opções de som ao jogo todo (ligado/desligado e volume), toca os efeitos sonoros da `GameScene` e controla o som do motor do drone.
- Nas Opções há agora uma barra de volume dos efeitos, que se arrasta ou se clica, em passos de 5%. O valor fica guardado no localStorage com as outras opções e é aplicado logo no arranque (`BootScene`).
- No lugar do "som de passos" do relatório inicial, o drone tem um zumbido de motor em ciclo, que fica mais alto quanto mais depressa ele anda e se cala na pausa e no fim do nível. Como o jogador é um drone, um motor faz mais sentido do que passos.
- Juntei ao repositório o script `ferramentas/gerar_sons.py`, que sintetiza todos os efeitos sonoros a partir de ondas. Voltei a gerar os ficheiros com ele, para os sons do repositório serem exatamente os que o script produz.
- Acrescentei ao `index.html` um ícone vazio, para o browser deixar de dar o erro 404 do favicon.

**Decisões:**
- Não mudei a estrutura das outras classes. A pontuação continua na `GameScene` (`this.pontos`, os métodos `apanharFicheiro`, `serDetetado` e `chegarAoNucleo`, e as constantes `PONTOS` em `config.js`). Os níveis estão definidos em `LevelConfig.js`.
- O volume do motor está na constante `VOLUME_MOTOR` em `AudioManager.js`.

**Testes:** no browser, mudei o volume para 30% e confirmei que ficou guardado e aplicado. O motor sobe quando o drone anda e fica a 0 na pausa.

**Uso de IA:** ferramenta Claude (Anthropic). Finalidade: gerar o `AudioManager`, a barra de volume, o som do motor e o script dos sons. Resultado usado: estes ficheiros e as alterações na `GameScene`, na `BootScene` e nas Opções. Decisão minha: extrair só um `AudioManager` pequeno, sem refatorar as outras classes, e não criar o `LevelManager` e o `ScoreManager` que estavam no relatório inicial.

## Sessão 6 – 3 de dezembro de 2026

**Objetivo:** corrigir o início injusto do nível 1.

**Problemas:**
- Desde que o ângulo das câmaras passou a ser sorteado (±10°), a câmara de cima da Foyer via o mosaico onde o drone nasce em cerca de 2/3 dos jogos (quando o ângulo passava dos 95°). O nível 1 começa com a cor Areia, que não combina com o chão azul (ΔE perto de 63), e o drone reaparecia no mesmo sítio. Com o jogador parado, perdiam-se as 3 vidas em menos de 4 segundos.

**Solução:**
- No `sortearCamera()`, o sorteio repete-se até 10 vezes (`TENTATIVAS_SORTEIO`) até a câmara não conseguir ver o mosaico de início em nenhum ponto do seu varrimento. O novo método `cameraPodeVerInicio()` testa o centro e os quatro cantos do mosaico: distância, ângulo (metade do campo mais o varrimento) e linha de vista sem paredes. Se nenhuma tentativa servir, a câmara fica com o ângulo original do nível.
- O drone fica invulnerável durante 1,8 s no início do nível e sempre que reaparece (`TEMPO_INVULNERAVEL` na `GameScene`; antes eram 1,2 s e só depois de ser apanhado). Dá tempo para escolher a cor certa.

**Decisão minha:** (a preencher)

**Testei:** (a preencher)

**Uso de IA:** ferramenta Claude (Anthropic). Finalidade: corrigir o problema que encontrei num teste automático e voltar a testar. Resultado usado: os métodos `sortearCamera()` e `cameraPodeVerInicio()` e as constantes `TENTATIVAS_SORTEIO` e `TEMPO_INVULNERAVEL`.

## Sessão 6 (continuação) – 3 de dezembro de 2026

**Objetivo:** acabar com as zonas do nível 1 onde nenhuma camuflagem escondia o drone.

**Problemas:**
- O `ColorSegmenter` fazia a média das cores numa coroa de 16 a 30 px à volta do drone e lia também o chão desenhado por baixo das paredes. Nas fronteiras entre cores, a média ficava numa cor intermédia que não existe no chão. Com limiar 12, na faixa verde/azul do Hall 2 o Azul dava ΔE 48, o Verde 14,7 e a Areia 34,6, e junto à porta 1 o Azul dava 14,3. Havia 16 mosaicos do nível 1 vistos por câmaras onde nenhuma cor escondia o drone (a faixa central do Hall 2, a coluna junto à porta 1 e o troço a seguir à porta).

**Solução:**
- As amostras que caem dentro de paredes, obstáculos ou portas fechadas são ignoradas (`dentroDeObstaculo()`). O segmentador usa a mesma lista de retângulos da `GameScene`, por isso uma porta aberta deixa logo de contar.
- Em vez de comparar o drone com a cor média, compara-o com cada amostra. O drone só é visível se mais de 60% das amostras forem diferentes dele acima do limiar (`FRACAO_VISIVEL`). Numa fronteira entre azul e verde, a cor azul esconde o drone pela metade azul.
- O desvio e o limiar adaptativo da interferência continuam iguais (`DESVIO_NORMAL` e `GANHO_DESVIO`, agora no `ColorSegmenter`). O método `analisar()` passou a devolver também a fração de amostras diferentes, que é o valor mostrado na barra de visibilidade. A marca branca da barra está nos 60%, e a caixa vermelha mostra o ΔE à cor média e a percentagem.
- A medição com a grelha de mosaicos mostrou mais 30 mosaicos sem cor que esconda no nível 2: o alcatrão na sombra da fachada (não há camuflagem "alcatrão à sombra") e as bordas da sombra das árvores, que estava desencontrada do tronco. A sombra da fachada passou a cobrir só os relvados (a entrada do parque é aberta) e a sombra de cada árvore ficou centrada no tronco.

**Decisão minha:** (a preencher)

**Testei:** (a preencher)

**Uso de IA:** ferramenta Claude (Anthropic). Finalidade: corrigir o segmentador a partir das medições que fiz num teste automático, medir outra vez com uma grelha de mosaicos e ajustar as sombras do nível 2. Resultado usado: os métodos `dentroDeObstaculo()`, `amostrarFundo()`, `mediaEDesvio()` e `analisar()` do `ColorSegmenter`, as alterações na `GameScene`, na `UIScene` e nas sombras do `LevelConfig`.

## Sessão 7 – 3 de dezembro de 2026

**Objetivo:** corrigir uma posição de ficheiro inalcançável no nível 2 e evitar que o erro se repita.

**Problemas:**
- No nível 2, a posição candidata de ficheiro (13, 12) caía dentro do carro amarelo, que tem colisão. Quando essa posição saía no sorteio, o ficheiro aparecia dentro do carro e não se conseguia apanhar, por isso não dava para fazer os 5 ficheiros do nível.

**Solução:**
- Mudei a posição para (15, 12), num lugar de estacionamento vazio.
- Acrescentei o método `validarPosicoesFicheiros()` à `GameScene`, chamado ao criar os ficheiros. Percorre as posições candidatas do nível e escreve um aviso na consola do browser (F12) se alguma cair dentro de uma parede, obstáculo ou porta. Não corrige nada: serve para o erro aparecer logo no arranque, em vez de só se notar a jogar.

**Decisão minha:** (a preencher)

**Testei:** (a preencher)

**Uso de IA:** ferramenta Claude (Anthropic). Finalidade: corrigir a posição que encontrei e criar a verificação. Resultado usado: a nova posição no `LevelConfig` e o método `validarPosicoesFicheiros()`. Verificação feita com uma posição má de propósito, para confirmar que o aviso aparece.

## Sessão 7 (continuação) – 3 de dezembro de 2026

**Objetivo:** passar o nível 1 para um mapa do Tiled, como estava prometido no relatório inicial.

**Atividades realizadas:**
- Criei o mapa `assets/maps/nivel1.json` no formato do Tiled (30 x 15 mosaicos de 32 px) e o tileset `assets/maps/tiles_chao.png`, com um mosaico por cor da paleta. Cada mosaico do tileset tem a propriedade "cor" com o nome da cor.
- O mapa tem duas camadas: "chao", com a cor de cada mosaico, e "objetos", com as paredes, stands, portas, câmaras, ficheiros, zonas, o início, o núcleo e o percurso do drone-guarda. O tipo de cada objeto diz o que ele é, e as propriedades guardam os valores (ângulo, varrimento, velocidade, campo e alcance das câmaras; texto das zonas). O nome do nível, a camuflagem inicial e o número de ficheiros são propriedades do mapa.
- O mapa é carregado na `PreloadScene` com `load.tilemapTiledJSON` e convertido pelo novo módulo `src/systems/TiledLevel.js`, que devolve o nível no mesmo formato dos níveis escritos em código. A `GameScene` escolhe a origem no método `carregarNivel()`: o nível 1 vem do Tiled e o nível 2 continua no `LevelConfig`.
- O `criarChao()` pinta o chão mosaico a mosaico quando o nível vem do Tiled, e por retângulos quando vem do código.

**Problemas:**
- A camada de mosaicos do Tiled podia ser desenhada diretamente com `createLayer`, mas aí o que aparece no ecrã deixava de ser o que as câmaras analisam: o chão tem ruído leve e sombras que são aplicadas píxel a píxel, e o `ColorSegmenter` lê exatamente esses píxeis.

**Solução:**
- O mapa do Tiled é usado como fonte dos dados e o chão é pintado num canvas a partir das cores dos mosaicos, com o ruído e as sombras. Assim o que se vê e o que a câmara analisa continuam a ser a mesma imagem.

**Decisão minha:** (a preencher)

**Testei:** (a preencher)

**Uso de IA:** ferramenta Claude (Anthropic). Finalidade: gerar o mapa do Tiled a partir do nível que já existia, escrever o leitor e voltar a medir o nível. Resultado usado: `assets/maps/nivel1.json`, `assets/maps/tiles_chao.png`, `src/systems/TiledLevel.js` e as alterações na `GameScene`, na `PreloadScene` e no `LevelConfig`.

## Sessão 7 (continuação) – 3 de dezembro de 2026

**Objetivo:** deixar escrito no README o que mudou em relação ao relatório inicial.

**Atividades realizadas:**
- Juntei ao README uma nota sobre o sorteio dos ângulos das câmaras: como o sorteio se repete enquanto a câmara puder ver o mosaico de início, a câmara da Foyer (nível 1) fica só com ângulos entre 80° e 87°, ou seja 8 dos 21 valores possíveis. Medi os valores aceites câmara a câmara e todas as outras, nos dois níveis, mantêm a variação completa de ±10°.
- Juntei também uma secção com as diferenças em relação ao relatório inicial: as classes `ScoreManager` e `LevelManager` não existem. A pontuação ficou na `GameScene` e os níveis no `LevelConfig` e no mapa do Tiled; só foi extraído o `AudioManager`.
- A opção para escolher a cor base do drone também não foi feita: fica nas melhorias do relatório final.

**Decisão minha:** (a preencher)

**Testei:** (a preencher)

**Uso de IA:** ferramenta Claude (Anthropic). Finalidade: medir os ângulos aceites por cada câmara e escrever as notas do README. Resultado usado: as duas secções novas do README.

## Sessão 7 (continuação) – 3 de dezembro de 2026

**Objetivo:** rever os comentários do código todo.

**Atividades realizadas:**
- Passei por todos os ficheiros de `src/` à procura de classes, funções e métodos sem comentário, com um pequeno script que compara cada declaração com as linhas anteriores.
- Faltava comentário em 9 classes de cena, nas classes `Player`, `SecurityCamera`, `PatrolDrone` e `GestureRecognizer`, em todos os construtores das cenas e no método `destruir()` da `SecurityCamera`. Escrevi um comentário em cada um.
- Também comentei as funções auxiliares curtas que estavam sem explicação: `chave()` e `h()` no A*, `adicionar()` no reconhecedor e `soltar()` no joystick.
- Confirmei no fim que não ficou nenhuma declaração sem comentário.

**Decisão minha:** (a preencher)

**Testei:** (a preencher)

**Uso de IA:** ferramenta Claude (Anthropic). Finalidade: encontrar as declarações sem comentário e escrever os que faltavam. Resultado usado: os comentários novos nos ficheiros de `src/`.

## Sessão 7 (continuação) – 3 de dezembro de 2026

**Objetivo:** acrescentar um modo de depuração para mostrar o conceito 1 a funcionar.

**Atividades realizadas:**
- A tecla F2 liga e desliga um painel com os valores que a câmara usa: a cor de camuflagem atual, a cor média do fundo em Lab, o ΔE a essa média, a percentagem de amostras diferentes (e quantas são ao todo), o limiar em uso com o desvio do fundo, e quantas câmaras estão a ver o drone.
- Com o modo ligado, a bounding box aparece sempre: vermelha quando o drone está a ser visto e amarela quando está escondido.
- O `ColorSegmenter.analisar()` passou a devolver também a cor média em Lab e o número de amostras, que antes só eram usados por dentro.
- Usei a tecla F2 porque o D já serve para andar (WASD). A tecla está indicada no ecrã das instruções e no README.

**Decisão minha:** (a preencher)

**Testei:** (a preencher)

**Uso de IA:** ferramenta Claude (Anthropic). Finalidade: criar o painel de depuração e ligá-lo aos valores do segmentador. Resultado usado: os métodos `criarPainelDepuracao()`, `alternarDepuracao()` e `atualizarPainelDepuracao()` na `GameScene` e os campos novos devolvidos pelo `ColorSegmenter`.

## Sessão 8 – 3 de dezembro de 2026

**Objetivo:** tornar o início do nível 1 mais justo e explicar os controlos logo no arranque.

**Atividades realizadas:**
- O nível 1 passou a começar com a cor Azul em vez de Areia (propriedade `camuflagemInicial` do mapa do Tiled, de 2 para 0). Como a Foyer tem o chão azul, o drone começa camuflado: a visibilidade no ponto de partida passou de 100% para 2%.
- Nos primeiros 4 segundos de cada nível aparece em baixo uma dica com a forma de mudar de cor: "1 · 2 · 3: mudar a cor do drone" no computador e "Toca nos botões de cor" no telemóvel. O texto é escolhido conforme o dispositivo tem ecrã tátil.
- O tempo da dica está na constante `TEMPO_DICA_CONTROLOS` (4000 ms), no início da `GameScene`.

**Decisão minha:** (a preencher)

**Testei:** (a preencher)

**Uso de IA:** ferramenta Claude (Anthropic). Finalidade: mudar a cor inicial, criar a dica e testar o arranque do nível. Resultado usado: a propriedade do mapa e o método `mostrarDicaControlos()` da `GameScene`.
