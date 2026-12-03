// =====================================================
// TiledLevel.js — lê um mapa feito no Tiled
// =====================================================
// O nível 1 está num mapa do Tiled (assets/maps/nivel1.json), carregado
// com `load.tilemapTiledJSON`. Este módulo converte-o para o mesmo
// formato que os níveis escritos à mão no LevelConfig, para a GameScene
// funcionar da mesma maneira com os dois.
//
// O mapa tem:
//  - a camada de mosaicos "chao": cada mosaico é uma cor da paleta
//    (o nome da cor está na propriedade "cor" do mosaico no tileset);
//  - a camada de objetos "objetos": paredes, stands, portas, câmaras,
//    ficheiros, zonas, o início, o núcleo e o percurso do drone-guarda.
//    O tipo (class) de cada objeto diz o que ele é.
//
// Nota: a camada de mosaicos não é desenhada com `createLayer`. O chão é
// pintado num canvas a partir destas cores, com o ruído leve e as sombras,
// porque as câmaras do jogo precisam de ler os píxeis exatos do que está
// no ecrã (ver ColorSegmenter).
import { TILE } from '../config.js';

/**
 * Converte a lista de propriedades do Tiled num objeto simples.
 * @param {{name:string, value:*}[]} lista propriedades no formato do Tiled
 * @returns {object} por exemplo { angulo: 90, alcance: 300 }
 */
function propriedades(lista) {
    const o = {};
    for (const p of lista || []) o[p.name] = p.value;
    return o;
}

/**
 * Lê as cores dos mosaicos do tileset: índice do mosaico -> nome da cor.
 * @param {Phaser.Tilemaps.Tilemap} mapa
 * @returns {Object<number,string>} por exemplo { 1: 'azul', 2: 'verde' }
 */
function coresDoTileset(mapa) {
    const cores = {};
    for (const ts of mapa.tilesets) {
        for (const [id, props] of Object.entries(ts.tileProperties || {})) {
            if (props && props.cor) cores[ts.firstgid + Number(id)] = props.cor;
        }
    }
    return cores;
}

/**
 * Lê a camada de mosaicos e devolve uma grelha com o nome da cor de cada um.
 * @param {Phaser.Tilemaps.Tilemap} mapa
 * @returns {string[][]} grelha[linha][coluna] = nome da cor
 */
function grelhaDeCores(mapa) {
    const cores = coresDoTileset(mapa);
    const camada = mapa.getLayer('chao');
    return camada.data.map((linha) => linha.map((mosaico) => cores[mosaico.index] || 'azul'));
}

/** Converte um objeto do Tiled (píxeis) em posição e tamanho em mosaicos. */
const emMosaicos = (o) => ({ x: o.x / TILE, y: o.y / TILE, w: o.width / TILE, h: o.height / TILE });

/**
 * Carrega um nível a partir de um mapa do Tiled já carregado no Phaser.
 * @param {Phaser.Scene} scene cena que faz o carregamento
 * @param {string} chave chave do mapa (a mesma usada no load.tilemapTiledJSON)
 * @returns {object} nível no formato usado pela GameScene (ver LevelConfig)
 */
export default function carregarNivelTiled(scene, chave) {
    const mapa = scene.make.tilemap({ key: chave });
    const props = propriedades(mapa.properties);

    const nivel = {
        nome: props.nome || 'Nível',
        camuflagemInicial: props.camuflagemInicial ?? 0,
        numFicheiros: props.numFicheiros ?? 4,
        grelhaCores: grelhaDeCores(mapa),
        paredes: [], stands: [], portas: [], cameras: [],
        drones: [], ficheirosPossiveis: [], zonas: [],
        inicio: { x: 1, y: 1 }, nucleo: { x: 1, y: 1 }
    };

    for (const o of mapa.getObjectLayer('objetos').objects) {
        const p = propriedades(o.properties);
        const m = emMosaicos(o);

        switch (o.type || o.class) {
            case 'parede': nivel.paredes.push({ x: m.x, y: m.y, w: m.w, h: m.h }); break;
            case 'stand': nivel.stands.push({ x: m.x, y: m.y, w: m.w, h: m.h }); break;
            case 'porta': nivel.portas.push({ x: m.x, y: m.y, w: m.w, h: m.h }); break;
            case 'inicio': nivel.inicio = { x: m.x, y: m.y }; break;
            case 'nucleo': nivel.nucleo = { x: m.x, y: m.y }; break;
            case 'ficheiro': nivel.ficheirosPossiveis.push({ x: m.x, y: m.y }); break;
            case 'zona': nivel.zonas.push({ x: m.x, y: m.y, texto: p.texto || '' }); break;

            case 'camara':
                nivel.cameras.push({
                    x: m.x, y: m.y,
                    angulo: p.angulo, varrimento: p.varrimento, velocidade: p.velocidade,
                    campo: p.campo, alcance: p.alcance
                });
                break;

            // O percurso de patrulha é uma polilinha: os pontos vêm relativos
            // à posição do objeto, por isso soma-se a origem a cada um
            case 'drone':
                nivel.drones.push({
                    pontos: (o.polyline || []).map((pt) => ({ x: (o.x + pt.x) / TILE, y: (o.y + pt.y) / TILE })),
                    campo: p.campo, alcance: p.alcance
                });
                break;
        }
    }
    return nivel;
}
