// Pontos do rank, como no xadrez (Elo), e os três bots.
const PONTOS_MAXIMOS = 1000;
const PONTOS_INICIAIS = 0;
const PONTOS_MINIMOS = 0;
const DERROTAS_PARA_DESCER = 3; // seguidas, para deixar de ser Grandmaster
const PERFIL = 'rankedPerfil2';
const CHAVES_ANTIGAS = ['ranked', 'rankedPerfil']; // de quando se começava com 1000 e com 500
const FATOR_K = 32; // o máximo que se ganha ou perde numa partida

const BOTS = [
    { nome: 'Bot fácil', tempo: 150000, pontos: 250, erros: 4 },
    { nome: 'Bot médio', tempo: 100000, pontos: 500, erros: 2 },
    { nome: 'Bot difícil', tempo: 40000, pontos: 800, erros: 1 }
];

const TITULOS = [[PONTOS_MAXIMOS, 'Grandmaster'], [900, 'Rei'], [750, 'Duque'], [600, 'Barão'], [400, 'Cavaleiro'], [200, 'Escudeiro'], [0, 'Aldeão']];
const titulo = pontos => TITULOS.find(([minimo]) => pontos >= minimo)[1];

/** Quanto mais pontos tens face ao adversário, menos ganhas e mais perdes. */
function variacao(meus, dele, venci) {
    const esperado = 1 / (1 + 10 ** ((dele - meus) / 400));
    const pontos = Math.round(FATOR_K * ((venci ? 1 : 0) - esperado));
    return venci ? Math.max(1, pontos) : Math.min(-1, pontos);
}

/** Ao acaso, mas é mais provável sair um bot do teu nível. */
function escolherBot(pontos) {
    const pesos = BOTS.map(bot => Math.exp(-Math.abs(bot.pontos - pontos) / 200));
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

/** Quem jogou com a pontuação antiga recomeça do zero, uma só vez. */
function apagarPontosAntigos() {
    if (!CHAVES_ANTIGAS.some(chave => ler(chave))) return;
    for (const chave of [...CHAVES_ANTIGAS, 'rankedPendente']) guardar(chave, null);
}

/** Jogando é impossível passar do máximo: só alterando os pontos à mão. */
const pontosImpossiveis = pontos => Number(pontos) > PONTOS_MAXIMOS;

function lerPerfil() {
    const p = ler(PERFIL);
    const contar = n => Number.isInteger(n) && n >= 0 ? n : 0;
    if (pontosImpossiveis(p?.pontos)) {
        const castigo = { pontos: 0, vitorias: 0, derrotas: 0, seguidas: 0, porPerder: 0, batota: true };
        guardar(PERFIL, castigo);
        return castigo;
    }
    return {
        pontos: Number.isInteger(p?.pontos) && p.pontos >= PONTOS_MINIMOS ? p.pontos : PONTOS_INICIAIS,
        vitorias: contar(p?.vitorias),
        derrotas: contar(p?.derrotas),
        seguidas: contar(p?.seguidas), // derrotas seguidas como Grandmaster...
        porPerder: contar(p?.porPerder), // ...e os pontos que elas valem
        batota: Boolean(p?.batota) // o aviso fica até acabar a partida seguinte
    };
}

/**
 * Aplica o resultado de uma partida e devolve a diferença de pontos, sem sair dos limites.
 * Um Grandmaster só desce à terceira derrota seguida, e aí perde os pontos das três.
 */
function registarPartida(pontosDele, venci) {
    const perfil = lerPerfil();
    let mudanca = variacao(perfil.pontos, pontosDele, venci);
    let seguidas = 0;
    let porPerder = 0;
    if (perfil.pontos === PONTOS_MAXIMOS && !venci) {
        seguidas = perfil.seguidas + 1;
        porPerder = perfil.porPerder - mudanca;
        mudanca = 0;
        if (seguidas >= DERROTAS_PARA_DESCER) {
            mudanca = -porPerder;
            seguidas = porPerder = 0;
        }
    }
    const total = perfil.pontos + mudanca;
    const pontos = Math.min(PONTOS_MAXIMOS, Math.max(PONTOS_MINIMOS, total));
    guardar(PERFIL, {
        pontos,
        vitorias: perfil.vitorias + (venci ? 1 : 0),
        derrotas: perfil.derrotas + (venci ? 0 : 1),
        seguidas,
        porPerder
    });
    guardar('rankedPendente', null);
    return pontos - perfil.pontos;
}

if (typeof module !== 'undefined') module.exports = { apagarPontosAntigos, DERROTAS_PARA_DESCER, PONTOS_MAXIMOS, PONTOS_INICIAIS, lerPerfil, registarPartida, pontosImpossiveis, BOTS, variacao, titulo, escolherBot, ritmoDoBot };
