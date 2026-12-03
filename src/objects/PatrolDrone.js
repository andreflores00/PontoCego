// =====================================================
// PatrolDrone.js — drone-guarda autónomo
// =====================================================
// Voa sozinho por uma lista de pontos de passagem (waypoints) e
// leva uma câmara montada: o cone de visão anda e roda com ele.
// A câmara usa a mesma deteção por cor (ΔE) que as câmaras fixas.
// Se tocar no jogador, apanha-o logo.
//
// Estados (máquina de estados simples):
//   patrulha  -> segue os waypoints
//   investigar-> uma câmara viu o jogador: vai ao sítio pelo caminho do A*
//   procurar  -> chegou ao sítio: roda à volta durante uns segundos
//   regressar -> volta ao percurso de patrulha (outra vez com A*)
import { TILE, HUD_ALTURA, TEMA, FONTE } from '../config.js';
import SecurityCamera from './SecurityCamera.js';
import { construirGrelha, encontrarCaminho, mosaicoDe, centroDe } from '../systems/Pathfinding.js';

// Velocidade de patrulha (px/s). Aumentar para os drones serem mais rápidos.
export const VELOCIDADE_PATRULHA = 70;
// Distância (px) a que o drone-guarda apanha o jogador por contacto
export const DISTANCIA_CONTACTO = 24;
// Velocidade quando vai investigar (px/s)
export const VELOCIDADE_INVESTIGAR = 105;
// Tempo (ms) que fica a procurar à volta no sítio onde o jogador foi visto
const TEMPO_PROCURA = 2500;
// Velocidade a que o drone roda para a nova direção (rad/s)
const VELOCIDADE_RODAR = 4;

// Converte coordenadas de mosaico no centro desse mosaico, em píxeis
const centroX = (t) => t * TILE + TILE / 2;
const centroY = (t) => HUD_ALTURA + t * TILE + TILE / 2;

/** Drone-guarda que patrulha sozinho e leva uma câmara montada. */
export default class PatrolDrone {
    /**
     * @param {Phaser.Scene} scene
     * @param {{pontos:{x:number,y:number}[], campo?:number, alcance?:number}} def
     *        pontos = waypoints em mosaicos; campo (graus) e alcance (px) da câmara
     * @param {Phaser.Geom.Rectangle[]} paredes retângulos que bloqueiam a visão (e o caminho)
     */
    constructor(scene, def, paredes) {
        this.scene = scene;
        this.paredes = paredes;
        this.estado = 'patrulha';
        this.caminho = [];       // pontos (px) a seguir quando investiga ou regressa
        this.tempoProcura = 0;
        this.pontos = def.pontos.map((p) => ({ x: centroX(p.x), y: centroY(p.y) }));
        this.indice = 1;                    // próximo ponto para onde vai
        this.x = this.pontos[0].x;
        this.y = this.pontos[0].y;
        this.angulo = 0;

        // Desenho: o mesmo drone do jogador, mas vermelho e um pouco maior
        this.sprite = scene.add.sprite(this.x, this.y, 'drone', 'f0')
            .setTint(TEMA.perigo).setScale(1.15).setDepth(11).play('drone-voar');

        // Luz a piscar por cima (para se distinguir bem do jogador)
        this.luz = scene.add.circle(this.x, this.y, 4, 0xffffff).setDepth(12);
        scene.tweens.add({ targets: this.luz, alpha: 0.1, duration: 400, yoyo: true, repeat: -1 });

        // Ponto de exclamação que aparece quando está a investigar
        this.aviso = scene.add.text(this.x, this.y - 26, '!', {
            fontFamily: FONTE, fontSize: '22px', fontStyle: 'bold', color: TEMA.avisoCss
        }).setOrigin(0.5).setDepth(13).setShadow(0, 2, '#000000', 3).setVisible(false);

        // Câmara montada no drone (sem varrimento: aponta para onde o drone vai)
        this.camera = new SecurityCamera(scene, {
            x: this.x, y: this.y, angulo: 0, varrimento: 0, velocidade: 0,
            campo: def.campo ?? 50, alcance: def.alcance ?? 170
        }, paredes);
    }

    /**
     * Anda em direção a um ponto. Devolve true quando lá chega.
     * @param {{x:number,y:number}} alvo
     * @param {number} velocidade px/s
     * @param {number} delta ms desde o último frame
     */
    andarPara(alvo, velocidade, delta) {
        const dx = alvo.x - this.x, dy = alvo.y - this.y;
        const dist = Math.hypot(dx, dy);
        const passo = velocidade * delta / 1000;
        if (dist <= passo) {
            this.x = alvo.x; this.y = alvo.y;
            return true;
        }
        this.x += dx / dist * passo;
        this.y += dy / dist * passo;
        this.rodarPara(Math.atan2(dy, dx), delta);
        return false;
    }

    /**
     * Roda suavemente o drone (e a câmara) para um ângulo.
     * @param {number} alvo ângulo em radianos
     */
    rodarPara(alvo, delta) {
        this.angulo = Phaser.Math.Angle.RotateTo(this.angulo, alvo, VELOCIDADE_RODAR * delta / 1000);
    }

    /**
     * Calcula com o A* o caminho até um ponto (px) e guarda-o em this.caminho.
     * @returns {boolean} true se encontrou caminho
     */
    calcularCaminho(x, y) {
        // A grelha é refeita sempre, porque as portas podem ter sido abertas
        const grelha = construirGrelha(this.paredes);
        const mosaicos = encontrarCaminho(grelha, mosaicoDe(this.x, this.y), mosaicoDe(x, y));
        if (!mosaicos) return false;
        this.caminho = mosaicos.map(centroDe);
        return true;
    }

    /**
     * Uma câmara viu o jogador em (x, y): o drone vai lá investigar.
     * Chamado pela GameScene (no máximo algumas vezes por segundo).
     */
    alertar(x, y) {
        if (this.calcularCaminho(x, y)) {
            this.estado = 'investigar';
            this.aviso.setVisible(true);
        }
    }

    /**
     * Segue o caminho guardado. Devolve true quando chega ao último ponto.
     * @param {number} velocidade px/s
     */
    seguirCaminho(velocidade, delta) {
        if (this.caminho.length === 0) return true;
        if (this.andarPara(this.caminho[0], velocidade, delta)) this.caminho.shift();
        return this.caminho.length === 0;
    }

    /** Atualiza o drone conforme o estado em que está. */
    atualizar(tempo, delta) {
        switch (this.estado) {
            case 'patrulha':
                // Vai de ponto em ponto e, no fim da lista, volta ao início
                if (this.andarPara(this.pontos[this.indice], VELOCIDADE_PATRULHA, delta)) {
                    this.indice = (this.indice + 1) % this.pontos.length;
                }
                break;

            case 'investigar':
                if (this.seguirCaminho(VELOCIDADE_INVESTIGAR, delta)) {
                    this.estado = 'procurar';
                    this.tempoProcura = TEMPO_PROCURA;
                }
                break;

            case 'procurar':
                // Roda sobre si próprio a olhar à volta
                this.angulo += 2.2 * delta / 1000;
                this.tempoProcura -= delta;
                if (this.tempoProcura <= 0) {
                    this.aviso.setVisible(false);
                    const alvo = this.pontos[this.indice];
                    this.estado = this.calcularCaminho(alvo.x, alvo.y) ? 'regressar' : 'patrulha';
                }
                break;

            case 'regressar':
                if (this.seguirCaminho(VELOCIDADE_PATRULHA, delta)) this.estado = 'patrulha';
                break;
        }
        this.sincronizar();
    }

    /** Copia a posição/direção para o sprite, a luz e a câmara. */
    sincronizar() {
        this.sprite.setPosition(this.x, this.y).setRotation(this.angulo);
        this.luz.setPosition(this.x, this.y);
        this.aviso.setPosition(this.x, this.y - 26);
        this.camera.posicionar(this.x, this.y, this.angulo);
    }

    /** Verdadeiro se o drone-guarda está a tocar no jogador. */
    tocaEm(player) {
        return Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y) < DISTANCIA_CONTACTO;
    }
}
