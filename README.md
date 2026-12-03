# Ponto Cego

Jogo de furtividade 2D em **Phaser 4** (desktop e mobile), feito para a unidade curricular de Sistemas Multimédia 2026/27 — Engenharia da Computação Gráfica e Multimédia, ESTG.

Tema: **Reconhecimento de padrões e interpretação de informação visual.**

Controlas um drone que tem de apanhar ficheiros e chegar ao núcleo de dados sem ser detetado pelas câmaras de vigilância.

## Como correr

Abrir a pasta no VS Code e usar o **Live Server** em `index.html` (os módulos ES não funcionam com `file://`).

## Controlos

- Computador: WASD ou setas para mover; 1, 2, 3 para mudar a cor de camuflagem; P para pausa; F2 para o modo de depuração.
- Telemóvel: joystick virtual à esquerda; botões de cor à direita.

## Conceitos técnicos

1. **Segmentação por cor (ΔE em espaço Lab)** — `src/systems/ColorSegmenter.js` e `src/systems/ColorUtils.js`. A câmara lê os píxeis do chão numa coroa à volta do drone (ignorando os que caem em paredes e obstáculos), converte-os para Lab e compara cada amostra com a cor do drone pela distância ΔE (CIE76). O drone só é segmentado (bounding box) quando mais de 60% das amostras diferem dele acima do limiar; assim, numa fronteira entre duas cores, a cor certa esconde-o.
   No nível exterior há sombras fixas (edifício, árvores) e nuvens que passam: o chão fica mais escuro e o ΔE muda, por isso a camuflagem tem de ser ajustada (`src/objects/Nuvem.js`).
   Nas zonas de interferência do exterior, as leituras da câmara recebem ruído. O segmentador mede o desvio das amostras e o limiar de deteção sobe com esse desvio (limiar adaptativo), por isso o drone fica mais difícil de detetar lá dentro.
2. **Correspondência de padrões ($1 Unistroke Recognizer)** — `src/systems/GestureRecognizer.js`, `src/objects/ScannerDoor.js` e `src/ui/ScannerPanel.js`. Perto de uma porta, o jogador desenha a forma pedida (triângulo, quadrado ou círculo). O traço é normalizado (reamostragem, rotação, escala, translação) e comparado com os modelos; a porta abre com a forma certa e semelhança ≥ 80%.

## Drones-guarda autónomos (extra)

Os drones vermelhos patrulham sozinhos um percurso de pontos (`src/objects/PatrolDrone.js`) e levam uma câmara montada, que usa a mesma deteção por cor das câmaras fixas. Se tocarem no jogador, apanham-no.

Quando uma câmara vê o jogador, os drones vão ao sítio pelo caminho mais curto, calculado com o algoritmo A* numa grelha de mosaicos (`src/systems/Pathfinding.js`). Lá chegados, rodam à procura durante uns segundos e depois voltam à patrulha. As portas fechadas também bloqueiam o caminho.

## Mapas

O nível 1 está num mapa do Tiled (`assets/maps/nivel1.json`), carregado com `load.tilemapTiledJSON` e convertido por `src/systems/TiledLevel.js`. A camada de mosaicos "chao" dá a cor de cada mosaico e a camada de objetos "objetos" dá as paredes, stands, portas, câmaras, ficheiros, zonas, o início, o núcleo e o percurso do drone-guarda.

A camada de mosaicos não é desenhada com `createLayer`: o chão é pintado num canvas a partir dessas cores, com o ruído leve e as sombras, porque as câmaras do jogo têm de analisar exatamente os píxeis que estão no ecrã (ver o conceito 1).

O nível 2 continua definido em código, em `src/systems/LevelConfig.js`.

## Modo de depuração

A tecla **F2** liga e desliga um painel que mostra os valores que a câmara usa para decidir se vê o drone: a cor de camuflagem atual, a cor média do fundo em Lab, o ΔE a essa média, a percentagem de amostras diferentes (e quantas são), o limiar em uso (com o desvio do fundo) e quantas câmaras estão a ver o drone. Com o modo ligado, a bounding box aparece sempre: vermelha quando o drone está a ser visto e amarela quando está escondido.

## Notas sobre o comportamento

- **Ângulos das câmaras.** Em cada jogo o ângulo inicial de cada câmara é sorteado até ±10° e a velocidade de varrimento é multiplicada por um valor entre 0,8 e 1,25. O sorteio repete-se enquanto a câmara conseguir ver o mosaico onde o drone começa. No nível 1 isso limita a câmara da Foyer, que só fica com ângulos entre 80° e 87° (8 dos 21 valores possíveis); as restantes câmaras dos dois níveis mantêm a variação completa.

## Diferenças em relação ao relatório inicial

- As classes `ScoreManager` e `LevelManager` indicadas no relatório inicial não existem. A pontuação ficou na `GameScene` (campo `pontos`, métodos `apanharFicheiro()`, `serDetetado()` e `chegarAoNucleo()`, e as constantes `PONTOS` em `config.js`) e os níveis ficaram em `LevelConfig.js` e no mapa do Tiled. Só foi extraído o `AudioManager`.

## Estrutura

```
index.html
lib/phaser.min.js          Phaser 4.2.1
assets/sfx/                efeitos sonoros (gerados por ferramentas/gerar_sons.py)
ferramentas/gerar_sons.py  script Python que sintetiza os sons
src/main.js                configuração do Phaser
src/config.js              constantes (cores, limiares, pontuação)
src/scenes/                Boot, Preload, Menu, Instruções, Opções, Jogo, HUD, Pausa, Game Over
src/objects/               Player (drone), SecurityCamera, PatrolDrone, ScannerDoor, Nuvem
src/systems/               ColorUtils, ColorSegmenter, GestureRecognizer, Pathfinding, LevelConfig, TiledLevel, AudioManager
assets/maps/               mapa do nível 1 feito no Tiled (nivel1.json) e o tileset
src/ui/                    Botao, BotaoEcraInteiro, FundoMenu, TouchControls, ScannerPanel
```

## Créditos

- Phaser 4 — https://phaser.io (licença MIT).
- Gráficos desenhados por código (canvas) e sons sintetizados por `ferramentas/gerar_sons.py`; ambos originais.
- Desenvolvido com apoio de IA (Claude, Anthropic): ver o diário de desenvolvimento.
