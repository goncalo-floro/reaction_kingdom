const test = require('node:test');
const assert = require('node:assert/strict');
const { TOTAL_RONDAS } = Object.assign(globalThis, { TOTAL_RONDAS: 10 });
const { BOTS, variacao, titulo, escolherBot, ritmoDoBot } = require('../src/public/js/elo.js');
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
    assert.deepEqual([100, 900, 1700].map(titulo), ['Aldeão', 'Escudeiro', 'Rei']);
});

test('os bots demoram 2:30, 1:40 e 0:40', () => {
    assert.deepEqual(BOTS.map(b => b.tempo), [150000, 100000, 40000]);
    for (const bot of BOTS) for (let i = 0; i < 200; i++) {
        const ritmo = ritmoDoBot(bot);
        assert.equal(ritmo.length, TOTAL_RONDAS);
        assert.equal(ritmo.at(-1), bot.tempo);
        assert.ok(ritmo.every((t, k) => t > (ritmo[k - 1] ?? 0)));
    }
    const saidas = Array.from({ length: 3000 }, () => escolherBot(1000).nome);
    for (const bot of BOTS) assert.ok(saidas.includes(bot.nome), bot.nome);
});

test('ordem da classificação', () => {
    const j = (id, extra) => ({ id, ronda: 1, erros: 0, tempo: null, chegou: 0, ...extra });
    const ordem = ordenar([
        j('saiu', { ronda: 9, saiu: true }), j('atrás', { ronda: 3 }), j('chegou depois', { ronda: 5, chegou: 20 }),
        j('chegou antes', { ronda: 5, chegou: 10 }), j('segundo', { ronda: 10, tempo: 9000 }), j('primeiro', { ronda: 10, tempo: 8000 })
    ]).map(x => x.id);
    assert.deepEqual(ordem, ['primeiro', 'segundo', 'chegou antes', 'chegou depois', 'atrás', 'saiu']);
});
