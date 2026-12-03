// =====================================================
// OptionsScene.js — som e dificuldade (guardados no localStorage)
// =====================================================
import { LARGURA, FONTE, TEMA } from '../config.js';
import Botao from '../ui/Botao.js';
import FundoMenu from '../ui/FundoMenu.js';
import AudioManager from '../systems/AudioManager.js';

// Largura (px) da barra do volume
const LARGURA_BARRA = 300;

// Ordem das dificuldades ao carregar no botão, e o nome mostrado
const DIFICULDADES = ['facil', 'normal', 'dificil'];
const NOMES = { facil: 'Fácil', normal: 'Normal', dificil: 'Difícil' };

/** Ecrã das opções: som, volume dos efeitos e dificuldade. */
export default class OptionsScene extends Phaser.Scene {
    /** Regista a cena com a chave "OptionsScene". */
    constructor() { super('OptionsScene'); }

    /** Monta o ecrã das opções. */
    create() {
        const cx = LARGURA / 2;
        new FundoMenu(this);
        this.cameras.main.fadeIn(250, 11, 13, 18);

        this.add.text(cx, 70, 'Opções', {
            fontFamily: FONTE, fontSize: '40px', fontStyle: 'bold', color: TEMA.texto
        }).setOrigin(0.5);

        // Botão do som (liga/desliga)
        const bSom = new Botao(this, cx, 160, '', () => {
            this.registry.set('som', !this.registry.get('som'));
            atualizar();
        }, 340);

        // Barra do volume dos efeitos sonoros (arrastar a pega ou clicar na barra)
        this.tVolume = this.add.text(cx, 222, '', { fontFamily: FONTE, fontSize: '18px', color: TEMA.texto }).setOrigin(0.5);
        this.criarBarraVolume(cx, 256, () => atualizar());

        // Botão da dificuldade (roda entre Fácil, Normal e Difícil)
        const bDif = new Botao(this, cx, 320, '', () => {
            const i = DIFICULDADES.indexOf(this.registry.get('dificuldade'));
            this.registry.set('dificuldade', DIFICULDADES[(i + 1) % DIFICULDADES.length]);
            atualizar();
        }, 340);

        this.add.text(cx, 372, 'A dificuldade muda o limiar de deteção das câmaras (ΔE).', {
            fontFamily: FONTE, fontSize: '16px', color: TEMA.textoSuave
        }).setOrigin(0.5);

        new Botao(this, cx, 450, 'Voltar', () => this.scene.start('MenuScene'));

        /** Atualiza os textos, aplica o som e guarda as opções. */
        const atualizar = () => {
            bSom.texto.setText('Som: ' + (this.registry.get('som') ? 'ligado' : 'desligado'));
            bDif.texto.setText('Dificuldade: ' + NOMES[this.registry.get('dificuldade')]);
            this.tVolume.setText('Volume dos efeitos: ' + Math.round(this.registry.get('volume') * 100) + '%');
            AudioManager.aplicarOpcoes(this);
            try {
                localStorage.setItem('pontoCego.opcoes', JSON.stringify({
                    som: this.registry.get('som'),
                    volume: this.registry.get('volume'),
                    dificuldade: this.registry.get('dificuldade')
                }));
            } catch (e) { /* sem localStorage: as opções só duram esta sessão */ }
        };
        atualizar();
    }

    /**
     * Cria a barra do volume: uma calha e uma pega que se arrasta.
     * O valor (0–1) fica guardado no registry em 'volume'.
     * @param {number} cx centro horizontal
     * @param {number} y posição vertical
     * @param {Function} aoMudar chamado sempre que o volume muda
     */
    criarBarraVolume(cx, y, aoMudar) {
        const x0 = cx - LARGURA_BARRA / 2;
        const calha = this.add.graphics();
        calha.fillStyle(TEMA.painel, 1).fillRoundedRect(x0, y - 6, LARGURA_BARRA, 12, 6);
        calha.lineStyle(1.5, TEMA.linha, 1).strokeRoundedRect(x0, y - 6, LARGURA_BARRA, 12, 6);
        const cheio = this.add.graphics();
        const pega = this.add.circle(0, y, 14, TEMA.destaque).setStrokeStyle(3, 0xffffff)
            .setInteractive({ useHandCursor: true, draggable: true });

        /** Muda o volume a partir de uma posição x no ecrã. */
        const definir = (x) => {
            const v = Phaser.Math.Clamp((x - x0) / LARGURA_BARRA, 0, 1);
            this.registry.set('volume', Math.round(v * 20) / 20);   // passos de 5%
            desenhar();
            aoMudar();
        };
        /** Desenha a parte cheia da barra e põe a pega no sítio certo. */
        const desenhar = () => {
            const v = this.registry.get('volume');
            cheio.clear().fillStyle(TEMA.destaque, 1).fillRoundedRect(x0, y - 6, Math.max(12, LARGURA_BARRA * v), 12, 6);
            pega.x = x0 + LARGURA_BARRA * v;
        };

        pega.on('drag', (ponteiro, dragX) => definir(dragX));
        pega.on('dragend', () => this.sound.play('click'));   // dá para ouvir o volume escolhido
        // Clicar na calha também muda o volume
        this.add.zone(cx, y, LARGURA_BARRA + 20, 36).setInteractive({ useHandCursor: true })
            .on('pointerdown', (p) => { definir(p.x); this.sound.play('click'); });
        pega.setDepth(2);
        desenhar();
    }
}
