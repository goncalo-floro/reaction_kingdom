// Pontos do rank, como no xadrez (Elo), e os três bots.
const PONTOS_INICIAIS = 1000;
const PONTOS_MINIMOS = 100;
const FATOR_K = 32; // o máximo que se ganha ou perde numa partida

const BOTS = [
    { nome: 'Bot fácil', tempo: 150000, pontos: 800, erros: 4 },
    { nome: 'Bot médio', tempo: 100000, pontos: 1200, erros: 2 },
    { nome: 'Bot difícil', tempo: 40000, pontos: 1600, erros: 1 }
];

const TITULOS = [[1700, 'Rei'], [1500, 'Duque'], [1300, 'Barão'], [1100, 'Cavaleiro'], [900, 'Escudeiro'], [0, 'Aldeão']];
const titulo = pontos => TITULOS.find(([minimo]) => pontos >= minimo)[1];

/** Quanto mais pontos tens face ao adversário, menos ganhas e mais perdes. */
function variacao(meus, dele, venci) {
    const esperado = 1 / (1 + 10 ** ((dele - meus) / 400));
    const pontos = Math.round(FATOR_K * ((venci ? 1 : 0) - esperado));
    return venci ? Math.max(1, pontos) : Math.min(-1, pontos);
}

/** Ao acaso, mas é mais provável sair um bot do teu nível. */
function escolherBot(pontos) {
    const pesos = BOTS.map(bot => Math.exp(-Math.abs(bot.pontos - pontos) / 250));
    let sorte = Math.random() * pesos.reduce((a, b) => a + b);
    return BOTS.find((bot, i) => (sorte -= pesos[i]) < 0) || BOTS[1];
}

/** Momentos (ms) em que o bot acaba cada ronda. A última é sempre no tempo do bot. */
function ritmoDoBot(bot) {
    const partes = Array.from({ length: TOTAL_RONDAS }, () => 0.6 + Math.random() * 0.8);
    const total = partes.reduce((a, b) => a + b);
    let soma = 0;
    return partes.map((parte, i) => {
        soma += parte;
        return i === TOTAL_RONDAS - 1 ? bot.tempo : Math.round(bot.tempo * soma / total);
    });
}

function lerPerfil() {
    const p = ler('ranked');
    const contar = n => Number.isInteger(n) && n >= 0 ? n : 0;
    return {
        pontos: Number.isInteger(p?.pontos) && p.pontos >= PONTOS_MINIMOS ? p.pontos : PONTOS_INICIAIS,
        vitorias: contar(p?.vitorias),
        derrotas: contar(p?.derrotas)
    };
}

/** Aplica o resultado de uma partida e devolve a diferença de pontos. */
function registarPartida(pontosDele, venci) {
    const perfil = lerPerfil();
    const pontos = Math.max(PONTOS_MINIMOS, perfil.pontos + variacao(perfil.pontos, pontosDele, venci));
    guardar('ranked', {
        pontos,
        vitorias: perfil.vitorias + (venci ? 1 : 0),
        derrotas: perfil.derrotas + (venci ? 0 : 1)
    });
    guardar('rankedPendente', null);
    return pontos - perfil.pontos;
}

if (typeof module !== 'undefined') module.exports = { BOTS, variacao, titulo, escolherBot, ritmoDoBot };
