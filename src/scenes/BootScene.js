// =====================================================
// BootScene.js — carrega as opções guardadas e arranca
// =====================================================
import AudioManager from '../systems/AudioManager.js';

/** Primeira cena: aplica as opções guardadas e passa ao carregamento. */
export default class BootScene extends Phaser.Scene {
    /** Lê as opções guardadas e arranca o carregamento. */
    constructor() { super('BootScene'); }

    /** Lê as opções do localStorage, guarda-as no registry e passa ao carregamento. */
    create() {
        // Opções guardadas no localStorage (ou valores por omissão)
        let opcoes = { som: true, volume: 0.8, dificuldade: 'normal' };
        try {
            const guardado = JSON.parse(localStorage.getItem('pontoCego.opcoes'));
            if (guardado) opcoes = { ...opcoes, ...guardado };
        } catch (e) { /* localStorage indisponível: usa os valores por omissão */ }

        this.registry.set('som', opcoes.som);
        this.registry.set('volume', opcoes.volume);
        this.registry.set('dificuldade', opcoes.dificuldade);
        AudioManager.aplicarOpcoes(this);

        this.scene.start('PreloadScene');
    }
}
