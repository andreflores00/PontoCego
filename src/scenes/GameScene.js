// =====================================================
// GameScene.js — cena principal do jogo
// =====================================================
import { TILE, HUD_ALTURA, LARGURA, ALTURA, CORES, CAMUFLAGENS, LIMIAR_DIFICULDADE, PONTOS, VIDAS_INICIAIS, FONTE, TEMA, rgbParaHex } from '../config.js';
import { NIVEIS } from '../systems/LevelConfig.js';
import ColorSegmenter, { FRACAO_VISIVEL } from '../systems/ColorSegmenter.js';
import Player from '../objects/Player.js';
import SecurityCamera from '../objects/SecurityCamera.js';
import TouchControls from '../ui/TouchControls.js';
import ScannerDoor from '../objects/ScannerDoor.js';
import ScannerPanel from '../ui/ScannerPanel.js';
import GestureRecognizer from '../systems/GestureRecognizer.js';
import Nuvem, { FATOR_SOMBRA } from '../objects/Nuvem.js';
import PatrolDrone from '../objects/PatrolDrone.js';
import AudioManager from '../systems/AudioManager.js';
import carregarNivelTiled from '../systems/TiledLevel.js';

// Intervalo mínimo (ms) entre dois alertas aos drones-guarda (o A* não corre em todos os frames)
const INTERVALO_ALERTA = 600;

// Aleatoriedade controlada das câmaras: em cada jogo o ângulo inicial
// varia até ±VARIACAO_ANGULO graus e a velocidade de varrimento é
// multiplicada por um valor entre VELOCIDADE_MIN e VELOCIDADE_MAX.
const VARIACAO_ANGULO = 10;
const VELOCIDADE_MIN = 0.8;
const VELOCIDADE_MAX = 1.25;

// Interferência: amplitude do ruído (0–255) somado às leituras da câmara
// dentro das zonas de interferência. O limiar adaptativo (DESVIO_NORMAL,
// GANHO_DESVIO) e a regra da maioria (FRACAO_VISIVEL) estão no ColorSegmenter.
const AMPLITUDE_INTERFERENCIA = 45;

// N.º máximo de sorteios por câmara até encontrar um ângulo que não veja o início
const TENTATIVAS_SORTEIO = 10;

// Invulnerabilidade (ms) no início do nível e sempre que o drone reaparece:
// dá tempo ao jogador para escolher a cor certa antes de as câmaras contarem.
const TEMPO_INVULNERAVEL = 1800;

// Formas que as portas podem pedir (uma é sorteada por porta)
const FORMAS_PORTA = ['triangulo', 'quadrado', 'circulo'];

// Tempo (ms) que a dica dos controlos fica no ecrã no início de cada nível
const TEMPO_DICA_CONTROLOS = 4000;

// Tempo (ms) que uma câmara precisa de ver o drone para disparar o alarme.
// Aumentar este valor torna o jogo mais fácil.
const TEMPO_ATE_ALARME = 800;

// Converte coordenadas de mosaicos para píxeis do mundo
const px = (t) => t * TILE;
const py = (t) => HUD_ALTURA + t * TILE;

/** Cena principal: constrói o nível e corre o jogo. */
export default class GameScene extends Phaser.Scene {
    /** Regista a cena com a chave "GameScene". */
    constructor() { super('GameScene'); }

    /** Recebe o nível, a pontuação e as vidas (vindos do menu ou do nível anterior). */
    init(data) {
        this.indiceNivel = data.nivel ?? 0;
        this.nivel = null;   // carregado no create(), porque pode vir de um mapa do Tiled
        this.pontos = data.pontos ?? 0;
        this.vidas = data.vidas ?? VIDAS_INICIAIS;
        this.limiar = LIMIAR_DIFICULDADE[this.registry.get('dificuldade')] ?? LIMIAR_DIFICULDADE.normal;
        this.suspeita = 0;          // 0..1, enche enquanto uma câmara vê o drone
        this.detecoesNivel = 0;
        this.invulneravel = TEMPO_INVULNERAVEL;   // ms de proteção (no início e depois de ser apanhado)
        this.terminou = false;
        this.ultimoAlerta = 0;      // instante do último alerta enviado aos drones
        this.depuracao = false;     // modo de depuração (tecla F2)
    }

    /**
     * Lê a definição do nível: de um mapa do Tiled (quando tem 'tiled')
     * ou da lista escrita em LevelConfig.js.
     * @returns {object} nível no formato usado por esta cena
     */
    carregarNivel() {
        const def = NIVEIS[this.indiceNivel];
        return def.tiled ? carregarNivelTiled(this, def.tiled) : def;
    }

    /** Constrói o nível: chão, paredes, portas, ficheiros, núcleo, drone e câmaras. */
    create() {
        this.nivel = this.carregarNivel();
        this.physics.world.setBounds(0, HUD_ALTURA, px(30), 15 * TILE);

        this.criarChao();
        this.criarZonas();
        this.criarParedes();
        // O segmentador ignora as amostras que caem em paredes, obstáculos e portas
        this.segmentador.obstaculos = this.retangulosParedes;
        this.criarPortas();
        this.criarFicheiros();
        this.criarNucleo();

        const ini = this.nivel.inicio;
        this.inicio = { x: px(ini.x) + TILE / 2, y: py(ini.y) + TILE / 2 };
        // Cores de camuflagem deste nível (ou as de omissão)
        this.camuflagens = this.nivel.camuflagens || CAMUFLAGENS;
        this.player = new Player(this, this.inicio.x, this.inicio.y, this.camuflagens, this.nivel.camuflagemInicial);
        this.criarNuvens();
        this.criarInterferencia();
        this.physics.add.collider(this.player, this.paredes);

        // Câmaras (as coordenadas do nível estão em mosaicos)
        this.cameras_ = this.nivel.cameras.map((c) =>
            new SecurityCamera(this, this.sortearCamera(c), this.retangulosParedes));

        // Drones-guarda autónomos (cada um leva uma câmara)
        this.drones = (this.nivel.drones || []).map((d) => new PatrolDrone(this, d, this.retangulosParedes));

        // Gráficos da "bounding box" da segmentação
        this.caixa = this.add.graphics().setDepth(15);
        this.textoDeltaE = this.add.text(0, 0, '', {
            fontFamily: FONTE, fontSize: '13px', fontStyle: 'bold', color: TEMA.perigoCss, backgroundColor: '#000000aa', padding: { x: 4, y: 1 }
        }).setDepth(16).setVisible(false);

        this.criarControlos();
        this.criarPainelDepuracao();

        // Sons: efeitos e motor do drone (o motor cala-se durante a pausa)
        this.audio = new AudioManager(this);
        this.audio.iniciarMotor();
        this.events.on('pause', () => this.audio.atualizarMotor(0));

        // Painel do scanner das portas (conceito 2)
        this.reconhecedor = new GestureRecognizer();
        this.painel = new ScannerPanel(this, this.reconhecedor, (porta, sucesso) => this.tentativaPorta(porta, sucesso));

        // HUD numa cena paralela
        this.tempoInicio = this.time.now;
        this.scene.launch('UIScene', { nomeNivel: this.nivel.nome, totalFicheiros: this.totalFicheiros });
        this.atualizarHUD(0);

        this.cameras.main.fadeIn(400, 11, 13, 18);
        this.mostrarIntroNivel();
        this.mostrarDicaControlos();

        // Ao sair desta cena fecha também o HUD e a pausa
        this.events.once('shutdown', () => {
            this.audio.pararMotor();
            this.scene.stop('UIScene');
            this.scene.stop('PauseScene');
        });
    }

    // ---------- Construção do nível ----------

    // Desenha o chão num canvas com pequenas variações por píxel (textura).
    // Este canvas é a "imagem" que as câmaras analisam.
    criarChao() {
        const w = px(30), h = 15 * TILE;
        const canvas = document.createElement('canvas');
        canvas.width = w; canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });

        if (this.nivel.grelhaCores) {
            // Nível vindo do Tiled: uma cor por mosaico
            this.nivel.grelhaCores.forEach((linha, l) => linha.forEach((nome, coluna) => {
                const c = CORES[nome];
                ctx.fillStyle = `rgb(${c.r},${c.g},${c.b})`;
                ctx.fillRect(coluna * TILE, l * TILE, TILE, TILE);
            }));
        } else {
            // Nível escrito em código: retângulos de chão
            for (const r of this.nivel.chao) {
                const c = CORES[r.cor];
                ctx.fillStyle = `rgb(${c.r},${c.g},${c.b})`;
                ctx.fillRect(r.x * TILE, r.y * TILE, r.w * TILE, r.h * TILE);
            }
        }

        // Ruído leve (±6) para o chão não ser uma cor perfeitamente lisa
        const img = ctx.getImageData(0, 0, w, h);
        for (let i = 0; i < img.data.length; i += 4) {
            const n = Phaser.Math.Between(-6, 6);
            img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
        }
        ctx.putImageData(img, 0, 0);

        // Linhas de estacionamento (só no exterior)
        ctx.strokeStyle = 'rgba(235,235,235,0.85)'; ctx.lineWidth = 2;
        for (const l of this.nivel.linhas || []) {
            ctx.beginPath();
            ctx.moveTo(l.x1 * TILE, l.y1 * TILE); ctx.lineTo(l.x2 * TILE, l.y2 * TILE);
            ctx.stroke();
        }

        // Sombras fixas (edifícios, árvores): os píxeis ficam mesmo mais escuros
        for (const s of this.nivel.sombras || []) this.escurecer(ctx, s.x * TILE, s.y * TILE, s.w * TILE, s.h * TILE, FATOR_SOMBRA);

        // Linhas da grelha dos mosaicos (só visual; o exterior não tem grelha)
        ctx.strokeStyle = this.nivel.exterior ? 'rgba(0,0,0,0)' : 'rgba(0,0,0,0.15)'; ctx.lineWidth = 1;
        for (let x = 0; x <= w; x += TILE) { ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); ctx.stroke(); }
        for (let y = 0; y <= h; y += TILE) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); ctx.stroke(); }

        // O segmentador lê os píxeis desta imagem
        this.segmentador = new ColorSegmenter(ctx.getImageData(0, 0, w, h), HUD_ALTURA);

        const chave = 'chao' + this.indiceNivel;
        if (this.textures.exists(chave)) this.textures.remove(chave);
        this.textures.addCanvas(chave, canvas);
        this.add.image(0, HUD_ALTURA, chave).setOrigin(0, 0);
    }

    /**
     * Escurece uma zona da imagem (multiplica a cor dos píxeis por um fator).
     * @param {CanvasRenderingContext2D} ctx
     * @param {number} fator 0..1 (0.6 = 60% da luz)
     */
    escurecer(ctx, x, y, w, h, fator) {
        const zona = ctx.getImageData(x, y, w, h);
        for (let i = 0; i < zona.data.length; i += 4) {
            zona.data[i] *= fator; zona.data[i + 1] *= fator; zona.data[i + 2] *= fator;
        }
        ctx.putImageData(zona, x, y);
    }

    /**
     * Cria as nuvens (se o nível as tiver) e liga a sua sombra ao segmentador,
     * para as câmaras verem o chão mais escuro debaixo delas.
     */
    criarNuvens() {
        this.nuvens = [];
        const n = this.nivel.nuvens || 0;
        for (let i = 0; i < n; i++) this.nuvens.push(new Nuvem(this, 170, 110, i * 520));
        if (n > 0) {
            this.segmentador.iluminacao = (x, y) => (this.nuvens.some((nv) => nv.cobre(x, y)) ? FATOR_SOMBRA : 1);
        }
    }

    /**
     * Cria as zonas de interferência (se o nível as tiver): desenha estática
     * por cima do chão e liga o ruído ao segmentador, para as câmaras
     * receberem leituras com ruído nessas zonas.
     */
    criarInterferencia() {
        this.zonasInterferencia = (this.nivel.interferencia || []).map((z) =>
            new Phaser.Geom.Rectangle(px(z.x), py(z.y), z.w * TILE, z.h * TILE));
        if (this.zonasInterferencia.length === 0) return;

        this.segmentador.ruido = (x, y) =>
            (this.zonasInterferencia.some((r) => r.contains(x, y)) ? AMPLITUDE_INTERFERENCIA : 0);

        // Estática desenhada de novo a cada 120 ms (só visual)
        this.estatica = this.add.graphics().setDepth(7);
        for (const r of this.zonasInterferencia) {
            this.add.text(r.centerX, r.y - 2, 'INTERFERÊNCIA', {
                fontFamily: FONTE, fontSize: '11px', fontStyle: 'bold', color: TEMA.avisoCss
            }).setOrigin(0.5, 1).setDepth(7).setAlpha(0.8);
        }
        this.time.addEvent({ delay: 120, loop: true, callback: () => this.desenharEstatica() });
    }

    /** Desenha pontos claros e escuros ao acaso dentro das zonas de interferência. */
    desenharEstatica() {
        this.estatica.clear();
        for (const r of this.zonasInterferencia) {
            this.estatica.lineStyle(1, TEMA.aviso, 0.6).strokeRect(r.x, r.y, r.width, r.height);
            for (let i = 0; i < 60; i++) {
                this.estatica.fillStyle(Math.random() < 0.5 ? 0xffffff : 0x000000, 0.35);
                this.estatica.fillRect(r.x + Math.random() * (r.width - 3), r.y + Math.random() * (r.height - 3), 3, 3);
            }
        }
    }

    /** Cria as paredes e os stands (colisão + retângulos que bloqueiam a visão das câmaras). */
    criarParedes() {
        this.paredes = this.physics.add.staticGroup();
        this.retangulosParedes = [];
        for (const p of this.nivel.paredes) this.criarObstaculo(p, 0x3b3e48, 0x5a5e6b);
        for (const s of this.nivel.stands || []) this.criarObstaculo(s, 0x6b5b95, 0xb8a9e0);
        for (const o of this.nivel.obstaculos || []) this.criarObstaculo(o, o.cor, o.contorno ?? 0x000000, o.forma);
    }

    /**
     * Cria um obstáculo retangular (parede ou stand).
     * @param {{x:number,y:number,w:number,h:number}} o posição e tamanho em mosaicos
     * @param {number} cor cor de preenchimento
     * @param {number} contorno cor do contorno
     * @param {string} forma 'circulo' desenha uma copa de árvore (a colisão continua retangular)
     */
    criarObstaculo(o, cor, contorno, forma) {
        const r = this.add.rectangle(px(o.x), py(o.y), o.w * TILE, o.h * TILE, cor)
            .setOrigin(0, 0).setStrokeStyle(1, contorno).setDepth(8);
        if (forma === 'circulo') {
            // Copa da árvore: círculo por cima do retângulo (que fica invisível)
            r.setAlpha(0);
            this.add.circle(px(o.x) + o.w * TILE / 2, py(o.y) + o.h * TILE / 2, o.w * TILE * 0.62, cor)
                .setStrokeStyle(2, contorno).setDepth(8);
        }
        this.paredes.add(r);
        this.retangulosParedes.push(new Phaser.Geom.Rectangle(px(o.x), py(o.y), o.w * TILE, o.h * TILE));
    }

    /**
     * Escreve os nomes das zonas no chão.
     * São objetos de texto por cima da imagem, por isso não alteram
     * os píxeis que as câmaras analisam.
     */
    criarZonas() {
        for (const z of this.nivel.zonas || []) {
            this.add.text(px(z.x), py(z.y), z.texto, {
                fontFamily: FONTE, fontSize: '14px', color: '#ffffff'
            }).setOrigin(0.5).setAlpha(0.55).setDepth(4);
        }
    }

    /**
     * Devolve uma cópia da definição da câmara com o ângulo e a velocidade
     * sorteados dentro de limites (aleatoriedade controlada) e já em píxeis.
     * O sorteio repete-se (até TENTATIVAS_SORTEIO vezes) se a câmara puder ver
     * o mosaico onde o drone começa; se nenhuma tentativa servir, usa o ângulo
     * original do nível, que foi escolhido para não o ver.
     * @param {object} c definição da câmara no LevelConfig (em mosaicos)
     */
    sortearCamera(c) {
        const base = { ...c, x: px(c.x), y: py(c.y) };
        for (let i = 0; i < TENTATIVAS_SORTEIO; i++) {
            const tentativa = {
                ...base,
                angulo: c.angulo + Phaser.Math.Between(-VARIACAO_ANGULO, VARIACAO_ANGULO),
                velocidade: c.velocidade * Phaser.Math.FloatBetween(VELOCIDADE_MIN, VELOCIDADE_MAX)
            };
            if (!this.cameraPodeVerInicio(tentativa)) return tentativa;
        }
        return base;
    }

    /**
     * Verdadeiro se uma câmara (já em píxeis), em algum ponto do seu varrimento,
     * pode ver o mosaico de início do drone. Testa o centro e os 4 cantos
     * do mosaico, porque o drone ocupa quase o mosaico todo.
     * @param {object} cam definição da câmara (x, y, angulo, varrimento, campo, alcance)
     */
    cameraPodeVerInicio(cam) {
        const metade = TILE / 2 - 2;
        const pontos = [[0, 0], [-metade, -metade], [metade, -metade], [-metade, metade], [metade, metade]]
            .map(([dx, dy]) => ({ x: this.inicio.x + dx, y: this.inicio.y + dy }));
        const linha = new Phaser.Geom.Line();
        // Ângulo máximo visível: metade do campo + o varrimento (para cada lado)
        const abertura = Phaser.Math.DegToRad(cam.campo / 2 + (cam.varrimento || 0));
        const angulo = Phaser.Math.DegToRad(cam.angulo);

        return pontos.some((p) => {
            if (Phaser.Math.Distance.Between(cam.x, cam.y, p.x, p.y) > cam.alcance) return false;
            const diff = Math.abs(Phaser.Math.Angle.Wrap(Phaser.Math.Angle.Between(cam.x, cam.y, p.x, p.y) - angulo));
            if (diff > abertura) return false;
            // Linha de vista: nenhuma parede pelo meio
            linha.setTo(cam.x, cam.y, p.x, p.y);
            return !this.retangulosParedes.some((r) => Phaser.Geom.Intersects.LineToRectangle(linha, r));
        });
    }

    /** Cria as portas com scanner; cada uma pede uma forma sorteada. */
    criarPortas() {
        this.portas = (this.nivel.portas || []).map((def) =>
            new ScannerDoor(this, def, Phaser.Utils.Array.GetRandom(FORMAS_PORTA), this.paredes, this.retangulosParedes));
    }

    /**
     * Cria os ficheiros a apanhar. Aleatoriedade controlada: em cada jogo são
     * sorteadas numFicheiros posições entre as candidatas do nível.
     */
    criarFicheiros() {
        this.validarPosicoesFicheiros();
        this.ficheiros = this.physics.add.staticGroup();
        const posicoes = Phaser.Utils.Array.Shuffle([...this.nivel.ficheirosPossiveis])
            .slice(0, this.nivel.numFicheiros);
        for (const p of posicoes) {
            const f = this.ficheiros.create(px(p.x) + TILE / 2, py(p.y) + TILE / 2, 'ficheiro');
            f.setDepth(6);
            this.tweens.add({ targets: f, y: f.y - 4, duration: 600, yoyo: true, repeat: -1 });
        }
        this.totalFicheiros = posicoes.length;
        this.ficheirosApanhados = 0;
    }

    /**
     * Verifica se alguma posição candidata de ficheiro cai dentro de uma parede,
     * obstáculo ou porta: aí o ficheiro ficaria inalcançável. Não corrige nada,
     * só avisa na consola do browser (F12) ao arrancar o nível, para o erro
     * aparecer logo em vez de só se notar a jogar.
     */
    validarPosicoesFicheiros() {
        for (const p of this.nivel.ficheirosPossiveis) {
            const cx = px(p.x) + TILE / 2, cy = py(p.y) + TILE / 2;
            if (this.retangulosParedes.some((r) => r.contains(cx, cy))) {
                console.warn(`[${this.nivel.nome}] posição de ficheiro (${p.x}, ${p.y}) cai dentro de um obstáculo: o ficheiro não se consegue apanhar.`);
            }
        }
    }

    /** Cria o núcleo de dados (a saída do nível). */
    criarNucleo() {
        const n = this.nivel.nucleo;
        this.nucleo = this.physics.add.staticImage(px(n.x) + TILE / 2, py(n.y) + TILE / 2, 'nucleo').setDepth(6);
        this.tweens.add({ targets: this.nucleo, angle: 360, duration: 4000, repeat: -1 });
    }

    /**
     * Cria o painel do modo de depuração (escondido até se carregar em F2).
     * Mostra os valores que a câmara usa para decidir se vê o drone.
     */
    criarPainelDepuracao() {
        this.painelDepuracao = this.add.text(8, HUD_ALTURA + 8, '', {
            fontFamily: 'monospace', fontSize: '13px', color: '#ffffff',
            backgroundColor: '#000000cc', padding: { x: 8, y: 6 }, lineSpacing: 2
        }).setDepth(160).setVisible(false);
    }

    /** Liga/desliga o modo de depuração (tecla F2). */
    alternarDepuracao() {
        this.depuracao = !this.depuracao;
        this.painelDepuracao.setVisible(this.depuracao);
    }

    /**
     * Atualiza os números do painel de depuração.
     * @param {object} a resultado de ColorSegmenter.analisar()
     * @param {number} cameras quantas câmaras estão a ver o drone
     */
    atualizarPainelDepuracao(a, cameras) {
        const m = a.media;
        this.painelDepuracao.setText([
            'DEPURAÇÃO (F2)',
            `cor: ${this.camuflagens[this.player.indiceCamuflagem].nome}`,
            `fundo Lab: L ${m ? m.L.toFixed(1) : '-'}  a ${m ? m.a.toFixed(1) : '-'}  b ${m ? m.b.toFixed(1) : '-'}`,
            `ΔE à média: ${a.deltaE.toFixed(1)}`,
            `amostras diferentes: ${Math.round(a.fracao * 100)}% de ${a.amostras}  (vê acima de ${Math.round(FRACAO_VISIVEL * 100)}%)`,
            `limiar: ${a.limiar.toFixed(1)}  (desvio do fundo ${a.desvio.toFixed(1)})`,
            `câmaras a ver: ${cameras}`
        ].join('\n'));
    }

    /**
     * Mostra, nos primeiros segundos de cada nível, como se muda a cor do drone.
     * O texto muda conforme se joga com teclado ou com o dedo.
     */
    mostrarDicaControlos() {
        const texto = this.sys.game.device.input.touch
            ? 'Toca nos botões de cor'
            : '1 · 2 · 3: mudar a cor do drone';
        const y = ALTURA - 40;
        const caixa = this.add.rectangle(LARGURA / 2, y, 360, 36, 0x000000, 0.65).setDepth(150);
        const label = this.add.text(LARGURA / 2, y, texto, {
            fontFamily: FONTE, fontSize: '17px', fontStyle: 'bold', color: TEMA.destaqueCss
        }).setOrigin(0.5).setDepth(151);
        this.tweens.add({
            targets: [caixa, label], alpha: 0, delay: TEMPO_DICA_CONTROLOS, duration: 600,
            onComplete: () => { caixa.destroy(); label.destroy(); }
        });
    }

    /** Teclado (WASD/setas, 1-3), controlos táteis e sobreposições (ficheiros e núcleo). */
    criarControlos() {
        this.cursores = this.input.keyboard.createCursorKeys();
        this.teclas = this.input.keyboard.addKeys('W,A,S,D,ONE,TWO,THREE');
        this.teclas.ONE.on('down', () => this.mudarCor(0));
        this.teclas.TWO.on('down', () => this.mudarCor(1));
        this.teclas.THREE.on('down', () => this.mudarCor(2));
        // F2 liga/desliga o modo de depuração (D já é usado para andar)
        this.input.keyboard.on('keydown-F2', () => this.alternarDepuracao());

        // Controlos táteis só em dispositivos com toque
        // O joystick ignora toques dentro da área de desenho do scanner
        this.toque = this.sys.game.device.input.touch
            ? new TouchControls(this, this.camuflagens, (i) => this.mudarCor(i), (p) => !(this.painel && this.painel.aberto && this.painel.dentroDaArea(p)))
            : null;
        if (this.toque) this.toque.marcarAtivo(this.player.indiceCamuflagem);

        this.physics.add.overlap(this.player, this.ficheiros, (pl, f) => this.apanharFicheiro(f));
        this.physics.add.overlap(this.player, this.nucleo, () => this.chegarAoNucleo());
    }

    // ---------- Ações ----------

    /** Muda a cor da camuflagem (tecla ou botão tátil). */
    mudarCor(i) {
        if (this.player.setCamuflagem(i)) {
            this.audio.tocar('switch');
            if (this.toque) this.toque.marcarAtivo(i);
            // Pequeno "pulso" visual no drone
            this.tweens.add({ targets: this.player, scale: 1.25, duration: 90, yoyo: true });
        }
    }

    /**
     * Mostra um texto que sobe e desaparece (ex.: "+100").
     * @param {number} x posição
     * @param {number} y posição
     * @param {string} texto texto a mostrar
     * @param {string} cor cor CSS
     */
    textoFlutuante(x, y, texto, cor) {
        const t = this.add.text(x, y, texto, {
            fontFamily: FONTE, fontSize: '18px', fontStyle: 'bold', color: cor
        }).setOrigin(0.5).setDepth(50).setShadow(0, 2, '#000000', 4);
        this.tweens.add({ targets: t, y: y - 36, alpha: 0, duration: 900, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
    }

    /** Faixa com o nome do nível no início (desaparece sozinha). */
    mostrarIntroNivel() {
        const y = HUD_ALTURA + 60;
        const faixa = this.add.rectangle(LARGURA / 2, y, LARGURA, 70, 0x000000, 0.7).setDepth(150);
        const titulo = this.add.text(LARGURA / 2, y - 10, this.nivel.nome, {
            fontFamily: FONTE, fontSize: '28px', fontStyle: 'bold', color: TEMA.texto
        }).setOrigin(0.5).setDepth(151);
        const dica = this.nivel.dica || 'Apanha os ficheiros e chega ao núcleo sem seres visto';
        const sub = this.add.text(LARGURA / 2, y + 20, dica, {
            fontFamily: FONTE, fontSize: '15px', color: TEMA.destaqueCss
        }).setOrigin(0.5).setDepth(151);
        this.tweens.add({ targets: [faixa, titulo, sub], alpha: 0, delay: 3000, duration: 600,
            onComplete: () => { faixa.destroy(); titulo.destroy(); sub.destroy(); } });
    }

    /** O drone apanhou um ficheiro: soma pontos. */
    apanharFicheiro(f) {
        this.textoFlutuante(f.x, f.y - 10, '+' + PONTOS.ficheiro, TEMA.destaqueCss);
        f.destroy();
        this.ficheirosApanhados++;
        this.pontos += PONTOS.ficheiro;
        this.audio.tocar('collect');
    }

    // Drone detetado: perde uma vida e volta ao início do nível
    serDetetado() {
        this.audio.tocar('alarm');
        this.cameras.main.shake(250, 0.01);
        this.cameras.main.flash(200, 255, 40, 40);
        this.vidas--;
        this.detecoesNivel++;
        this.pontos = Math.max(0, this.pontos + PONTOS.detecao);
        this.suspeita = 0;

        if (this.vidas <= 0) {
            this.terminarJogo(false);
            return;
        }
        this.player.setPosition(this.inicio.x, this.inicio.y);
        this.invulneravel = TEMPO_INVULNERAVEL;
    }

    /** Resultado de uma tentativa no scanner: abre a porta se o padrão estiver certo. */
    tentativaPorta(porta, sucesso) {
        if (sucesso) {
            porta.abrir();
            this.audio.tocar('porta');
        } else {
            this.audio.tocar('erro');
        }
    }

    /** O drone chegou ao núcleo: calcula os bónus e passa ao nível seguinte (ou ganha). */
    chegarAoNucleo() {
        if (this.terminou) return;
        this.terminou = true;
        this.audio.atualizarMotor(0);
        this.audio.tocar('win');

        // Bónus de tempo e bónus por nível sem deteções
        const segundos = (this.time.now - this.tempoInicio) / 1000;
        this.pontos += Math.max(0, Math.round((PONTOS.bonusTempoMax - segundos) * 2));
        if (this.detecoesNivel === 0) this.pontos += PONTOS.semDetecoes;

        const proximo = this.indiceNivel + 1;
        this.time.delayedCall(600, () => {
            if (proximo < NIVEIS.length) {
                this.scene.restart({ nivel: proximo, pontos: this.pontos, vidas: this.vidas });
            } else {
                this.terminarJogo(true);
            }
        });
    }

    /** Vai para o ecrã de resultados. */
    terminarJogo(venceu) {
        this.terminou = true;
        this.scene.start('GameOverScene', { pontos: this.pontos, venceu });
    }

    // ---------- Ciclo do jogo ----------

    /** Ciclo principal: movimento, scanner, análise de cor, câmaras e alarme. */
    update(tempo, delta) {
        if (this.terminou) return;
        this.lerMovimento();
        for (const nv of this.nuvens) nv.atualizar(delta);

        // Abre o painel do scanner quando o drone está perto de uma porta fechada
        const portaPerto = this.portas.find((p) => p.jogadorPerto(this.player));
        if (portaPerto) this.painel.abrir(portaPerto);
        else if (this.painel.aberto) this.painel.fechar();

        // Conceito 1: quanto o drone se destaca do fundo neste momento?
        // (regra da maioria sobre as amostras do fundo, com limiar adaptativo)
        const analise = this.segmentador.analisar(this.player.cor, this.player.x, this.player.y, this.limiar);
        const destaca = analise.visivel;

        // Os drones-guarda andam e levam a sua câmara com eles
        for (const d of this.drones) d.atualizar(tempo, delta);

        // Cada câmara (fixa ou num drone-guarda) verifica se o jogador
        // está no cone, em linha de vista e se se destaca do fundo
        let alguemVe = false;
        for (const cam of [...this.cameras_, ...this.drones.map((d) => d.camera)]) {
            cam.atualizarAngulo(tempo);
            const ve = cam.veOPonto(this.player.x, this.player.y) && destaca;
            cam.aDetetar = ve;
            if (ve) alguemVe = true;
            cam.desenhar();
        }

        // Se alguma câmara vê o jogador, os drones-guarda vão investigar esse sítio
        if (alguemVe && !this.painel.aberto && tempo - this.ultimoAlerta > INTERVALO_ALERTA) {
            this.ultimoAlerta = tempo;
            for (const d of this.drones) d.alertar(this.player.x, this.player.y);
        }

        // A suspeita enche enquanto for visto e baixa quando não é
        if (this.invulneravel > 0) {
            this.invulneravel -= delta;
            this.player.setAlpha(Math.floor(tempo / 100) % 2 ? 0.4 : 1);
        } else {
            this.player.setAlpha(1);
            // Enquanto o jogador desenha no scanner, o alarme não sobe (jogo mais simples)
            const visto = alguemVe && !this.painel.aberto;
            this.suspeita += (visto ? delta : -delta * 0.5) / TEMPO_ATE_ALARME;
            this.suspeita = Phaser.Math.Clamp(this.suspeita, 0, 1);
            // Tocar num drone-guarda também dispara o alarme
            if (this.suspeita >= 1 || this.drones.some((d) => d.tocaEm(this.player))) this.serDetetado();
        }

        this.desenharSegmentacao(alguemVe, analise);
        if (this.depuracao) this.atualizarPainelDepuracao(analise, this.cameras_.concat(this.drones.map((d) => d.camera)).filter((c) => c.aDetetar).length);
        this.atualizarHUD(analise.fracao);
    }

    /** Lê o teclado ou o joystick e move o drone. */
    lerMovimento() {
        let dx = 0, dy = 0;
        if (this.cursores.left.isDown || this.teclas.A.isDown) dx -= 1;
        if (this.cursores.right.isDown || this.teclas.D.isDown) dx += 1;
        if (this.cursores.up.isDown || this.teclas.W.isDown) dy -= 1;
        if (this.cursores.down.isDown || this.teclas.S.isDown) dy += 1;
        if (this.toque && (this.toque.vetor.x || this.toque.vetor.y)) {
            dx = this.toque.vetor.x; dy = this.toque.vetor.y;
        }
        this.player.mover(dx, dy);
        // O motor fica mais alto quanto mais depressa o drone anda
        this.audio.atualizarMotor(Math.min(1, Math.hypot(dx, dy)));
    }

    /**
     * Mostra a bounding box que a câmara "vê" quando segmenta o drone,
     * com o ΔE à cor média e a percentagem de amostras diferentes.
     * @param {boolean} visto true se alguma câmara está a ver o drone
     * @param {object} analise resultado de ColorSegmenter.analisar()
     */
    desenharSegmentacao(visto, analise) {
        this.caixa.clear();
        // Em depuração a caixa aparece sempre: vermelha se o drone está a ser
        // visto, amarela se está escondido
        if (!visto && !this.depuracao) { this.textoDeltaE.setVisible(false); return; }
        const t = 22;
        this.caixa.lineStyle(2, visto ? 0xff3b3b : TEMA.aviso, 1);
        this.caixa.strokeRect(this.player.x - t, this.player.y - t, t * 2, t * 2);
        this.textoDeltaE.setText(`ΔE ${analise.deltaE.toFixed(1)} · ${Math.round(analise.fracao * 100)}%`)
            .setColor(visto ? TEMA.perigoCss : TEMA.avisoCss)
            .setPosition(this.player.x - t, this.player.y - t - 18).setVisible(true);
    }

    /**
     * Envia os valores do HUD para a UIScene (através do registry).
     * @param {number} fracao parte das amostras do fundo diferentes do drone (0–1);
     *        é a "visibilidade" mostrada na barra (o drone é visto acima de FRACAO_VISIVEL)
     */
    atualizarHUD(fracao) {
        const visibilidade = Phaser.Math.Clamp(fracao, 0, 1);
        this.registry.set('hud', {
            pontos: this.pontos,
            vidas: this.vidas,
            ficheiros: this.ficheirosApanhados,
            visibilidade,
            suspeita: this.suspeita,
            cor: rgbParaHex(this.player.cor)
        });
    }
}
