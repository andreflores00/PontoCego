// =====================================================
// AudioManager.js — sons do jogo e opções de áudio
// =====================================================
// Junta num só sítio:
//  - a aplicação das opções (som ligado/desligado e volume dos efeitos);
//  - os efeitos sonoros da GameScene;
//  - o som do motor do drone, que fica mais alto quando o drone anda.

// Volume máximo do motor (0–1), quando o drone vai à velocidade máxima
const VOLUME_MOTOR = 0.25;

export default class AudioManager {
    /**
     * Aplica as opções guardadas no registry ao som de todo o jogo.
     * O volume do SoundManager do Phaser é global (afeta todas as cenas).
     * @param {Phaser.Scene} scene qualquer cena (o SoundManager é partilhado)
     */
    static aplicarOpcoes(scene) {
        scene.sound.mute = !scene.registry.get('som');
        scene.sound.volume = scene.registry.get('volume') ?? 0.8;
    }

    /** @param {Phaser.Scene} scene cena que usa este gestor (normalmente a GameScene) */
    constructor(scene) {
        this.scene = scene;
        this.motor = null;
    }

    /**
     * Toca um efeito sonoro.
     * @param {string} chave nome do som carregado na PreloadScene
     * @param {number} volume volume relativo deste efeito (0–1)
     */
    tocar(chave, volume = 1) {
        this.scene.sound.play(chave, { volume });
    }

    /** Começa o som do motor do drone (em ciclo, com volume 0 até o drone andar). */
    iniciarMotor() {
        this.motor = this.scene.sound.add('motor', { loop: true, volume: 0 });
        this.motor.play();
    }

    /**
     * Ajusta o volume do motor à velocidade do drone.
     * @param {number} fracao 0 = parado, 1 = velocidade máxima
     */
    atualizarMotor(fracao) {
        if (this.motor) this.motor.setVolume(VOLUME_MOTOR * Phaser.Math.Clamp(fracao, 0, 1));
    }

    /** Pára e liberta o som do motor (ao sair do nível). */
    pararMotor() {
        if (!this.motor) return;
        this.motor.stop();
        this.motor.destroy();
        this.motor = null;
    }
}
