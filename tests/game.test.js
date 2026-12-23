// node --test
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { PERSONAGENS, ORDEM, CORES, TECLAS, gerarRonda, imagem, precisao, formatarTempo, vencedor } = require('../src/public/js/game.js');

const original = m => m.cor === PERSONAGENS[m.personagem].original;

test('todas as rondas seguem as regras e têm uma só resposta', () => {
    let igualdade = 0;
    let esquerda = 0;
    for (let i = 0; i < 20000; i++) {
        const { mostradas, resposta } = gerarRonda();
        const [a, b] = mostradas;
        assert.notEqual(a.personagem, b.personagem);
        assert.notEqual(a.cor, b.cor);
        const comOriginal = mostradas.filter(original);
        if (comOriginal.length) {
            igualdade++;
            if (resposta === a.personagem) esquerda++;
            assert.equal(comOriginal.length, 1);
            assert.equal(resposta, comOriginal[0].personagem);
        } else {
            const possiveis = ORDEM.filter(p => !mostradas.some(m => m.personagem === p || m.cor === PERSONAGENS[p].original));
            assert.deepEqual(possiveis, [resposta]);
        }
    }
    assert.ok(igualdade > 9000 && igualdade < 11000, 'as duas regras aparecem metade das vezes');
    assert.ok(Math.abs(esquerda / igualdade - 0.5) < 0.03, 'na regra 1, a resposta está tantas vezes à esquerda como à direita');
});

test('existem todas as imagens', () => {
    for (const p of ORDEM) for (const cor of CORES) assert.ok(fs.existsSync(path.join(__dirname, '../src/public', imagem(p, cor))), imagem(p, cor));
});

test('cada jogador tem uma tecla por personagem, sem conflitos', () => {
    for (const teclas of Object.values(TECLAS)) assert.deepEqual(Object.values(teclas).sort(), [...ORDEM].sort());
    assert.ok(Object.keys(TECLAS.jogador1).every(t => !(t in TECLAS.jogador2)));
});

test('tempo, precisão e vencedor', () => {
    assert.equal(formatarTempo(65439), '01:05.43');
    assert.equal(formatarTempo(65439, 1), '01:05.4');
    assert.equal(precisao(10, 13), 77);
    assert.equal(precisao(0, 0), 0);
    assert.equal(vencedor({ correct: 10, time: 900 }, { correct: 10, time: 800 }), 2);
    assert.equal(vencedor({ correct: 10, time: 900 }, { correct: 9, time: 800 }), 1);
});
