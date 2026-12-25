const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
require('../src/public/js/textos.js');
const { tr } = require('../src/public/js/i18n.js');
const PASTA = `${__dirname}/../src/public/`;

test('todos os textos do código têm tradução', () => {
    for (const ficheiro of fs.readdirSync(`${PASTA}js`).filter(f => f.endsWith('.js') && !['textos.js', 'i18n.js'].includes(f))) {
        for (const [, texto] of fs.readFileSync(`${PASTA}js/${ficheiro}`, 'utf8').matchAll(/\btr\('([^']*)'/g)) assert.ok(texto in TEXTS, `${ficheiro}: ${texto}`);
    }
});

test('todos os textos das páginas têm tradução', () => {
    const iguais = /^(Reaction Kingdom|Single Player|Split Screen|game-icons\.net|CC BY 3\.0|Enter|[A-Z]|[^\p{L}]*)$/u;
    for (const pagina of fs.readdirSync(PASTA).filter(f => f.endsWith('.html'))) {
        const html = fs.readFileSync(PASTA + pagina, 'utf8');
        const corpo = html.slice(html.indexOf('<body')).replace(/<script[\s\S]*?<\/script>/g, '');
        const textos = [...corpo.matchAll(/>([^<]+)</g), ...html.matchAll(/(?:alt|placeholder|aria-label|name="description" content)="([^"]*)"/g)].map(m => m[1].trim().replace(/\s+/g, ' '));
        for (const texto of textos) assert.ok(iguais.test(texto) || texto in TEXTS, `${pagina}: ${texto}`);
    }
});

test('plurais e valores', () => {
    assert.equal(tr('{n} erro|{n} erros', { n: 1 }), '1 erro');
    assert.equal(tr('{n} erro|{n} erros', { n: 0 }), '0 erros');
    assert.equal(tr('{nome} desistiu.', { nome: 'Rui' }), 'Rui desistiu.');
});
