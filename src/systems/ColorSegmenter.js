// =====================================================
// ColorSegmenter.js — Conceito técnico 1:
// segmentação por cor (o drone destaca-se do fundo?)
// =====================================================
// A câmara não "sabe" onde está o drone por magia: compara a cor
// do drone com a cor do fundo à volta dele, lida diretamente dos
// píxeis da imagem do chão. Se a diferença (ΔE) for maior do que
// o limiar, o drone é segmentado como um objeto distinto.
import { rgbParaLab, deltaE } from './ColorUtils.js';

// Parte das amostras (0–1) que tem de ser diferente do drone para ele ser visto.
// 0.6 = mais de 60% das amostras do fundo diferem da cor do drone.
export const FRACAO_VISIVEL = 0.6;
// Desvio "normal" do chão (ΔE): até este valor o limiar não muda
export const DESVIO_NORMAL = 8;
// Quanto o limiar sobe por cada unidade de desvio acima do normal
export const GANHO_DESVIO = 1;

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
        // Retângulos de paredes, obstáculos e portas fechadas (lista partilhada com a
        // GameScene, por isso uma porta aberta deixa logo de contar)
        this.obstaculos = [];
    }

    /** Lê a cor de um píxel da imagem do chão (coordenadas do mundo). */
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
     * Verdadeiro se o ponto (x, y) cai dentro de uma parede, obstáculo ou porta
     * fechada. Essas amostras são ignoradas: a câmara vê a parede, não o chão
     * que está desenhado por baixo dela na imagem.
     */
    dentroDeObstaculo(x, y) {
        return this.obstaculos.some((r) => r.contains(x, y));
    }

    /**
     * Lê as amostras do fundo numa coroa circular à volta de (x, y), em vários
     * anéis (raioMin..raioMax), para não ler o próprio drone.
     * As amostras dentro de paredes/obstáculos ficam de fora.
     * @returns {{L:number,a:number,b:number}[]} amostras já convertidas para Lab
     */
    amostrarFundo(x, y, raioMin = 16, raioMax = 30, amostrasPorAnel = 16) {
        const amostras = [];
        for (let raio = raioMin; raio <= raioMax; raio += 7) {
            for (let k = 0; k < amostrasPorAnel; k++) {
                const ang = (k / amostrasPorAnel) * Math.PI * 2;
                const sx = x + Math.cos(ang) * raio, sy = y + Math.sin(ang) * raio;
                if (this.dentroDeObstaculo(sx, sy)) continue;
                const p = this.lerPixel(sx, sy);
                if (p) amostras.push(rgbParaLab(p.r, p.g, p.b));
            }
        }
        return amostras;
    }

    /**
     * Cor média (em Lab) e desvio de um conjunto de amostras.
     * O desvio é a distância média (ΔE) de cada amostra à média: mede quanto
     * ruído/variação há no fundo (sobe muito nas zonas de interferência).
     * @returns {{L:number, a:number, b:number, desvio:number}}
     */
    mediaEDesvio(amostras) {
        const media = { L: 0, a: 0, b: 0 };
        for (const s of amostras) { media.L += s.L; media.a += s.a; media.b += s.b; }
        media.L /= amostras.length; media.a /= amostras.length; media.b /= amostras.length;
        let soma = 0;
        for (const s of amostras) soma += deltaE(s, media);
        media.desvio = soma / amostras.length;
        return media;
    }

    /**
     * Decide se o drone se destaca do fundo local.
     *
     * Em vez de comparar o drone só com a cor média (que, numa fronteira entre
     * duas cores, dá uma cor intermédia que não existe no chão), compara-o com
     * cada amostra: o drone só é visível se MAIS de FRACAO_VISIVEL das amostras
     * forem diferentes dele (ΔE acima do limiar). Assim, um drone azul na
     * fronteira entre azul e verde fica escondido pela parte azul.
     *
     * O limiar é adaptativo: se o fundo tiver muita variação (desvio acima de
     * DESVIO_NORMAL, por ex. por interferência), a câmara não consegue separar
     * o drone do fundo e o limiar sobe GANHO_DESVIO por cada unidade a mais.
     *
     * @param {{r:number,g:number,b:number}} corDrone cor atual do drone
     * @param {number} x posição do drone
     * @param {number} y posição do drone
     * @param {number} limiarBase limiar de ΔE da dificuldade escolhida
     * @returns {{visivel:boolean, fracao:number, deltaE:number, desvio:number,
     *            limiar:number, media:object, amostras:number}}
     *          fracao = parte das amostras diferentes do drone (0–1);
     *          deltaE = distância à cor média (só informativa, para o ecrã);
     *          media = cor média do fundo em Lab (usada no modo de depuração)
     */
    analisar(corDrone, x, y, limiarBase) {
        const amostras = this.amostrarFundo(x, y);
        if (amostras.length === 0) {
            return { visivel: false, fracao: 0, deltaE: 0, desvio: 0, limiar: limiarBase, media: null, amostras: 0 };
        }

        const labDrone = rgbParaLab(corDrone.r, corDrone.g, corDrone.b);
        const media = this.mediaEDesvio(amostras);
        const limiar = limiarBase + Math.max(0, media.desvio - DESVIO_NORMAL) * GANHO_DESVIO;

        // Conta as amostras que a câmara consegue distinguir do drone
        let diferentes = 0;
        for (const s of amostras) if (deltaE(s, labDrone) > limiar) diferentes++;
        const fracao = diferentes / amostras.length;

        return {
            visivel: fracao > FRACAO_VISIVEL,
            fracao,
            deltaE: deltaE(labDrone, media),
            desvio: media.desvio,
            limiar,
            media,
            amostras: amostras.length
        };
    }
}
