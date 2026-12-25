const test = require('node:test');
const assert = require('node:assert/strict');
globalThis.tr = require('../src/public/js/i18n.js').tr;
Object.assign(globalThis, { PONTOS_MAXIMOS: 1000, PONTOS_MINIMOS: 0 });
const { alcance, combinam, faltaParaCombinar, descreverProcura } = require('../src/public/js/fila.js');
const j = (pontos, segundos) => ({ nome: 'Rui', pontos, espera: segundos * 1000 });

test('a procura alarga 200 pontos a cada 10 segundos', () => {
    assert.deepEqual([0, 9.9, 10, 20, 30, 40, 59].map(s => alcance(s * 1000)), [200, 200, 400, 600, 800, 1000, 1000]);
});

test('só jogam quando a diferença cabe na procura dos dois', () => {
    assert.ok(combinam(j(300, 0), j(500, 0)));
    assert.ok(!combinam(j(300, 0), j(501, 0)));
    assert.ok(!combinam(j(0, 50), j(600, 0)), 'quem acabou de chegar ainda só quer alguém próximo');
    assert.ok(combinam(j(0, 50), j(600, 20)));
    assert.equal(faltaParaCombinar(j(0, 15), j(600, 0)), 20000);
    assert.equal(faltaParaCombinar(j(0, 30), j(1000, 0)), null, 'o primeiro vai para o bot antes disso');
});

test('mensagens da procura', () => {
    const m = (pontos, s, outros) => descreverProcura(pontos, s * 1000, outros);
    assert.equal(m(500, 0).faixa, 'De 300 a 700 pontos');
    assert.match(m(500, 0).texto, /até 200 pontos/);
    assert.equal(m(500, 3).aSeguir, 'Alarga daqui a 7 s.');
    assert.match(m(500, 10).texto, /Alargámos para 400/);
    assert.equal(m(0, 10).faixa, 'De 0 a 400 pontos');
    assert.equal(m(0, 40).faixa, 'Todos os jogadores');
    assert.equal(m(0, 45).aSeguir, 'Se ninguém aparecer, entra um bot daqui a 15 s.');
    assert.match(m(0, 5, [j(350, 0)]).espreita, /^Rui, com 350 pontos.*daqui a 10 s\.$/);
    assert.equal(m(0, 30, [j(1000, 0)]).espreita, '');
});
