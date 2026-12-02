// =====================================================
// PatrolDrone.js — drone-guarda autónomo
// =====================================================
// Voa sozinho por uma lista de pontos de passagem (waypoints) e
// leva uma câmara montada: o cone de visão anda e roda com ele.
// A câmara usa a mesma deteção por cor (ΔE) que as câmaras fixas.
// Se tocar no jogador, apanha-o logo.
import { TILE, HUD_ALTURA, TEMA } from '../config.js';
import SecurityCamera from './SecurityCamera.js';

// Velocidade de patrulha (px/s). Aumentar para os drones serem mais rápidos.
export const VELOCIDADE_PATRULHA = 70;
// Distância (px) a que o drone-guarda apanha o jogador por contacto
export const DISTANCIA_CONTACTO = 24;
// Velocidade a que o drone roda para a nova direção (rad/s)
const VELOCIDADE_RODAR = 4;

// Converte coordenadas de mosaico no centro desse mosaico, em píxeis
const centroX = (t) => t * TILE + TILE / 2;
const centroY = (t) => HUD_ALTURA + t * TILE + TILE / 2;

export default class PatrolDrone {
    /**
     * @param {Phaser.Scene} scene
     * @param {{pontos:{x:number,y:number}[], campo?:number, alcance?:number}} def
     *        pontos = waypoints em mosaicos; campo (graus) e alcance (px) da câmara
     * @param {Phaser.Geom.Rectangle[]} paredes retângulos que bloqueiam a visão
     */
    constructor(scene, def, paredes) {
        this.scene = scene;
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

    /** Patrulha: vai de ponto em ponto e, no fim da lista, volta ao início. */
    atualizar(tempo, delta) {
        if (this.andarPara(this.pontos[this.indice], VELOCIDADE_PATRULHA, delta)) {
            this.indice = (this.indice + 1) % this.pontos.length;
        }
        this.sincronizar();
    }

    /** Copia a posição/direção para o sprite, a luz e a câmara. */
    sincronizar() {
        this.sprite.setPosition(this.x, this.y).setRotation(this.angulo);
        this.luz.setPosition(this.x, this.y);
        this.camera.posicionar(this.x, this.y, this.angulo);
    }

    /** Verdadeiro se o drone-guarda está a tocar no jogador. */
    tocaEm(player) {
        return Phaser.Math.Distance.Between(this.x, this.y, player.x, player.y) < DISTANCIA_CONTACTO;
    }
}
