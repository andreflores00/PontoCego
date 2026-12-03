// =====================================================
// Pathfinding.js — caminho mais curto com o algoritmo A*
// =====================================================
// O mapa é dividido numa grelha de mosaicos (30 x 15). Um mosaico
// está bloqueado se tocar numa parede, obstáculo ou porta fechada.
// O A* procura o caminho mais curto entre dois mosaicos, andando
// em 4 direções (cima, baixo, esquerda, direita).
//
// A* em resumo: em cada passo escolhe o mosaico "aberto" com menor
//   f = g + h
// g = custo do caminho desde o início até ali
// h = estimativa do que falta até ao fim (distância de Manhattan)
import { TILE, HUD_ALTURA } from '../config.js';

export const COLUNAS = 30;
export const LINHAS = 15;

/**
 * Cria a grelha de mosaicos bloqueados a partir dos retângulos das paredes.
 * @param {Phaser.Geom.Rectangle[]} retangulos paredes, obstáculos e portas fechadas
 * @returns {boolean[][]} grelha[linha][coluna] = true se estiver bloqueado
 */
export function construirGrelha(retangulos) {
    const grelha = [];
    const celula = new Phaser.Geom.Rectangle();
    for (let l = 0; l < LINHAS; l++) {
        grelha.push([]);
        for (let c = 0; c < COLUNAS; c++) {
            // Mosaico ligeiramente encolhido (2 px) para não contar só por encostar
            celula.setTo(c * TILE + 2, HUD_ALTURA + l * TILE + 2, TILE - 4, TILE - 4);
            grelha[l].push(retangulos.some((r) => Phaser.Geom.Intersects.RectangleToRectangle(celula, r)));
        }
    }
    return grelha;
}

/**
 * Converte uma posição em píxeis no mosaico correspondente.
 * @returns {{c:number, l:number}}
 */
export function mosaicoDe(x, y) {
    return {
        c: Phaser.Math.Clamp(Math.floor(x / TILE), 0, COLUNAS - 1),
        l: Phaser.Math.Clamp(Math.floor((y - HUD_ALTURA) / TILE), 0, LINHAS - 1)
    };
}

/** Centro de um mosaico, em píxeis. */
export function centroDe(m) {
    return { x: m.c * TILE + TILE / 2, y: HUD_ALTURA + m.l * TILE + TILE / 2 };
}

/**
 * Se o mosaico estiver bloqueado, devolve o vizinho livre mais próximo.
 * (Ex.: o jogador encostado a um carro.)
 */
function mosaicoLivre(grelha, m) {
    if (!grelha[m.l][m.c]) return m;
    for (let raio = 1; raio <= 2; raio++) {
        for (let dl = -raio; dl <= raio; dl++) {
            for (let dc = -raio; dc <= raio; dc++) {
                const l = m.l + dl, c = m.c + dc;
                if (l >= 0 && c >= 0 && l < LINHAS && c < COLUNAS && !grelha[l][c]) return { c, l };
            }
        }
    }
    return null;
}

/**
 * Algoritmo A*.
 * @param {boolean[][]} grelha mosaicos bloqueados
 * @param {{c:number,l:number}} inicio
 * @param {{c:number,l:number}} fim
 * @returns {{c:number,l:number}[]|null} lista de mosaicos do início ao fim, ou null se não houver caminho
 */
export function encontrarCaminho(grelha, inicio, fim) {
    inicio = mosaicoLivre(grelha, inicio);
    fim = mosaicoLivre(grelha, fim);
    if (!inicio || !fim) return null;

    /** Número único de um mosaico, para o usar como chave nos mapas. */
    const chave = (m) => m.l * COLUNAS + m.c;
    /** Estimativa do que falta até ao fim (distância de Manhattan). */
    const h = (m) => Math.abs(m.c - fim.c) + Math.abs(m.l - fim.l);

    const abertos = [inicio];                  // mosaicos por explorar
    const veioDe = new Map();                  // para reconstruir o caminho no fim
    const g = new Map([[chave(inicio), 0]]);   // custo desde o início
    const fechados = new Set();                // mosaicos já explorados

    while (abertos.length > 0) {
        // Escolhe o aberto com menor f = g + h
        let melhor = 0;
        for (let i = 1; i < abertos.length; i++) {
            const fi = g.get(chave(abertos[i])) + h(abertos[i]);
            const fm = g.get(chave(abertos[melhor])) + h(abertos[melhor]);
            if (fi < fm) melhor = i;
        }
        const atual = abertos.splice(melhor, 1)[0];

        // Chegou ao fim: reconstrói o caminho de trás para a frente
        if (atual.c === fim.c && atual.l === fim.l) {
            const caminho = [atual];
            let k = chave(atual);
            while (veioDe.has(k)) {
                const anterior = veioDe.get(k);
                caminho.unshift(anterior);
                k = chave(anterior);
            }
            return caminho;
        }
        fechados.add(chave(atual));

        // Vizinhos nas 4 direções
        for (const [dc, dl] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const viz = { c: atual.c + dc, l: atual.l + dl };
            if (viz.c < 0 || viz.l < 0 || viz.c >= COLUNAS || viz.l >= LINHAS) continue;
            if (grelha[viz.l][viz.c] || fechados.has(chave(viz))) continue;

            const novoG = g.get(chave(atual)) + 1;
            if (!g.has(chave(viz)) || novoG < g.get(chave(viz))) {
                g.set(chave(viz), novoG);
                veioDe.set(chave(viz), atual);
                if (!abertos.some((a) => a.c === viz.c && a.l === viz.l)) abertos.push(viz);
            }
        }
    }
    return null; // não há caminho
}
