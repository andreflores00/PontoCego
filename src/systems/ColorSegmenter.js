// =====================================================
// ColorSegmenter.js — Conceito técnico 1:
// segmentação por cor (o drone destaca-se do fundo?)
// =====================================================
// A câmara não "sabe" onde está o drone por magia: compara a cor
// do drone com a cor do fundo à volta dele, lida diretamente dos
// píxeis da imagem do chão. Se a diferença (ΔE) for maior do que
// o limiar, o drone é segmentado como um objeto distinto.
import { rgbParaLab, deltaE } from './ColorUtils.js';

export default class ColorSegmenter {
    /**
     * @param {ImageData} imageData píxeis da imagem do chão
     * @param {number} offsetY posição vertical da imagem no mundo (por causa do HUD)
     */
    constructor(imageData, offsetY = 0) {
        this.dados = imageData.data;
        this.largura = imageData.width;
        this.altura = imageData.height;
        this.offsetY = offsetY;
        // Função opcional (x, y) -> fator de luz (1 = sol, < 1 = sombra).
        // Usada no exterior para as sombras das nuvens, que se movem.
        this.iluminacao = null;
        // Função opcional (x, y) -> amplitude de ruído (0 = sem ruído).
        // Usada nas zonas de interferência do exterior: cada leitura de
        // píxel recebe um valor aleatório somado a cada canal R, G e B.
        this.ruido = null;
    }

    // Lê a cor de um píxel da imagem do chão (coordenadas do mundo)
    lerPixel(x, y) {
        const px = Math.floor(x);
        const py = Math.floor(y - this.offsetY);
        if (px < 0 || py < 0 || px >= this.largura || py >= this.altura) return null;
        const i = (py * this.largura + px) * 4;
        // A cor vista pela câmara é a cor do chão multiplicada pela luz nesse ponto
        const luz = this.iluminacao ? this.iluminacao(x, y) : 1;
        const amp = this.ruido ? this.ruido(x, y) : 0;
        const ruido = () => (amp > 0 ? (Math.random() * 2 - 1) * amp : 0);
        return {
            r: Phaser.Math.Clamp(this.dados[i] * luz + ruido(), 0, 255),
            g: Phaser.Math.Clamp(this.dados[i + 1] * luz + ruido(), 0, 255),
            b: Phaser.Math.Clamp(this.dados[i + 2] * luz + ruido(), 0, 255)
        };
    }

    /**
     * Cor média do fundo numa coroa circular à volta de (x, y).
     * Amostra vários anéis (raioMin..raioMax) para ignorar o próprio drone.
     * A média é feita em Lab para respeitar a perceção de cor.
     * Também devolve o desvio: a distância média (ΔE) das amostras à média,
     * que mede quanto ruído/variação há no fundo.
     * @returns {{L:number, a:number, b:number, desvio:number}|null}
     */
    corMediaFundo(x, y, raioMin = 16, raioMax = 30, amostrasPorAnel = 16) {
        const amostras = [];
        for (let raio = raioMin; raio <= raioMax; raio += 7) {
            for (let k = 0; k < amostrasPorAnel; k++) {
                const ang = (k / amostrasPorAnel) * Math.PI * 2;
                const p = this.lerPixel(x + Math.cos(ang) * raio, y + Math.sin(ang) * raio);
                if (p) amostras.push(rgbParaLab(p.r, p.g, p.b));
            }
        }
        if (amostras.length === 0) return null;

        // Média em Lab
        const media = { L: 0, a: 0, b: 0 };
        for (const s of amostras) { media.L += s.L; media.a += s.a; media.b += s.b; }
        media.L /= amostras.length; media.a /= amostras.length; media.b /= amostras.length;

        // Desvio: distância média de cada amostra à média
        let soma = 0;
        for (const s of amostras) soma += deltaE(s, media);
        media.desvio = soma / amostras.length;
        return media;
    }

    /**
     * Calcula o contraste (ΔE) entre a cor do drone e o fundo local.
     * @returns {{deltaE:number, fundo:object, desvio:number}}
     */
    analisar(corDrone, x, y) {
        const fundo = this.corMediaFundo(x, y);
        if (!fundo) return { deltaE: 0, fundo: null, desvio: 0 };
        const labDrone = rgbParaLab(corDrone.r, corDrone.g, corDrone.b);
        return { deltaE: deltaE(labDrone, fundo), fundo, desvio: fundo.desvio };
    }
}
