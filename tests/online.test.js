const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.tr = require('../src/public/js/i18n.js').tr;
const { TOTAL_RONDAS } = Object.assign(globalThis, { TOTAL_RONDAS: 10 });
const guardado = {};
globalThis.ler = chave => guardado[chave] ?? null;
globalThis.guardar = (chave, valor) => { guardado[chave] = valor; };
const { apagarPontosAntigos, BOTS, PONTOS_MAXIMOS, lerPerfil, registarPartida, variacao, titulo, escolherBot, ritmoDoBot } = require('../src/public/js/elo.js');
const { ordenar } = require('../src/public/js/classificacao.js');

test('pontos como no xadrez', () => {
    assert.equal(variacao(1000, 1000, true), 16);
    assert.equal(variacao(1000, 1000, false), -16);
    assert.ok(variacao(1600, 1000, true) < variacao(1000, 1000, true), 'quem tem mais pontos ganha menos');
    assert.ok(variacao(1000, 1600, true) > variacao(1000, 1000, true), 'vencer quem tem mais vale mais');
    assert.ok(variacao(1600, 1000, false) < variacao(1000, 1600, false), 'quem tem mais pontos perde mais');
    assert.equal(variacao(3000, 100, true), 1);
    assert.equal(variacao(100, 3000, false), -1);
    for (const [a, b] of [[1000, 1200], [1450, 900]]) assert.equal(variacao(a, b, true), -variacao(b, a, false));
    assert.deepEqual([0, 500, 999, 1000].map(titulo), ['Aldeão', 'Cavaleiro', 'Rei', 'Grandmaster']);
});

test('os bots demoram 2:30, 1:40 e 0:40', () => {
    assert.deepEqual(BOTS.map(b => b.tempo), [150000, 100000, 40000]);
    for (const bot of BOTS) for (let i = 0; i < 200; i++) {
        const ritmo = ritmoDoBot(bot);
        assert.equal(ritmo.length, TOTAL_RONDAS);
        assert.equal(ritmo.at(-1), bot.tempo);
        assert.ok(ritmo.every((t, k) => t > (ritmo[k - 1] ?? 0)));
    }
    const saidas = Array.from({ length: 3000 }, () => escolherBot(500).nome);
    for (const bot of BOTS) assert.ok(saidas.includes(bot.nome), bot.nome);
});

test('limites de pontos e batota', () => {
    const chave = 'rankedPerfil2';
    const pontos = n => { guardado[chave] = { pontos: n, vitorias: 3, derrotas: 1 }; };
    assert.equal(lerPerfil().pontos, 0);
    assert.equal(registarPartida(0, false), 0, 'com 0 pontos não se perde mais');

    pontos(995);
    assert.equal(registarPartida(900, true), 5, 'só ganha até ao máximo');
    assert.equal(registarPartida(900, true), 0, 'no máximo já não ganha');
    assert.equal(lerPerfil().pontos, PONTOS_MAXIMOS);
    assert.equal(lerPerfil().batota, false, 'chegar ao máximo a jogar não é batota');

    const perda = -variacao(1000, 900, false);
    const perder = () => registarPartida(900, false);
    assert.deepEqual([perder(), perder()], [0, 0], 'duas derrotas seguidas não tiram pontos');
    registarPartida(900, true);
    assert.deepEqual([perder(), perder()], [0, 0], 'uma vitória pelo meio recomeça a contagem');
    assert.equal(lerPerfil().pontos, PONTOS_MAXIMOS);
    assert.equal(perder(), -3 * perda, 'à terceira perde os pontos das três');
    assert.equal(titulo(lerPerfil().pontos), 'Rei');
    assert.equal(lerPerfil().seguidas, 0);
    assert.ok(perder() < 0, 'abaixo do máximo, cada derrota conta logo');

    pontos(3);
    assert.equal(registarPartida(100, false), -3);
    assert.equal(lerPerfil().pontos, 0);

    for (const falso of [1001, 99999, 1000.5, '5000']) {
        pontos(falso);
        assert.deepEqual(lerPerfil(), { pontos: 0, vitorias: 0, derrotas: 0, seguidas: 0, porPerder: 0, batota: true });
        assert.equal(lerPerfil().batota, true, 'o aviso mantém-se');
    }
    registarPartida(0, true);
    assert.deepEqual(lerPerfil(), { pontos: 16, vitorias: 1, derrotas: 0, seguidas: 0, porPerder: 0, batota: false });
});

test('os pontos antigos são apagados uma só vez', () => {
    for (const chave of Object.keys(guardado)) delete guardado[chave];
    Object.assign(guardado, { rankedPerfil: { pontos: 532 }, rankedPendente: { pontos: 500 } });
    apagarPontosAntigos();
    assert.equal(lerPerfil().pontos, 0);
    assert.equal(guardado.rankedPendente, null);
    registarPartida(0, true);
    apagarPontosAntigos();
    assert.equal(lerPerfil().pontos, 16, 'os pontos novos ficam');
});

test('ordem da classificação', () => {
    const j = (id, extra) => ({ id, ronda: 1, erros: 0, tempo: null, chegou: 0, ...extra });
    const ordem = ordenar([
        j('saiu', { ronda: 9, saiu: true }), j('atrás', { ronda: 3 }), j('chegou depois', { ronda: 5, chegou: 20 }),
        j('chegou antes', { ronda: 5, chegou: 10 }), j('segundo', { ronda: 10, tempo: 9000 }), j('primeiro', { ronda: 10, tempo: 8000 })
    ]).map(x => x.id);
    assert.deepEqual(ordem, ['primeiro', 'segundo', 'chegou antes', 'chegou depois', 'atrás', 'saiu']);
});
