// Regras e motor do jogo, partilhados pelo Single Player e pelo Split Screen.
const PERSONAGENS = {
    rei: { nome: 'Rei', original: 'vermelho' },
    princesa: { nome: 'Princesa', original: 'azul' },
    bruxa: { nome: 'Bruxa', original: 'roxo' },
    lobo: { nome: 'Lobo', original: 'cinzento' },
    aldeao: { nome: 'Aldeão', original: 'castanho' }
};
const ORDEM = ['rei', 'princesa', 'bruxa', 'lobo', 'aldeao'];
const CORES = ['azul', 'castanho', 'cinzento', 'roxo', 'vermelho'];

const TOTAL_RONDAS = 10;
const COOLDOWN_SEGUNDOS = 3;
const PAUSA_APOS_ACERTO = 500; // ms

// tecla (event.key em maiúsculas) -> personagem
const TECLAS = {
    jogador1: { 'A': 'rei', 'S': 'princesa', 'D': 'bruxa', 'W': 'lobo', ' ': 'aldeao' },
    jogador2: { 'ARROWLEFT': 'rei', 'ARROWUP': 'princesa', 'ARROWRIGHT': 'bruxa', 'ARROWDOWN': 'lobo', 'ENTER': 'aldeao' }
};
const NOMES_TECLAS = { ' ': 'Espaço', 'ARROWLEFT': '←', 'ARROWUP': '↑', 'ARROWRIGHT': '→', 'ARROWDOWN': '↓', 'ENTER': 'Enter' };

const aoCalhas = lista => lista[Math.floor(Math.random() * lista.length)];

function imagem(personagem, cor) {
    const ficheiro = cor === PERSONAGENS[personagem].original ? personagem : `${personagem}_${cor}`;
    return `assets/${personagem}/${ficheiro}.png`;
}

/**
 * Regra 1 (igualdade): uma das personagens tem a cor original, e é a resposta.
 * Regra 2 (exclusão): nenhuma tem; a resposta é a única cuja forma e cor não aparecem.
 * A ordem no ecrã é ao acaso, para a posição não denunciar a resposta.
 */
function gerarRonda() {
    const ronda = criarRonda();
    if (Math.random() < 0.5) ronda.mostradas.reverse();
    return ronda;
}

function criarRonda() {
    const igualdade = Math.random() < 0.5;
    const a = aoCalhas(ORDEM);
    let b = aoCalhas(ORDEM);
    while (b === a) b = aoCalhas(ORDEM);

    const livres = CORES.filter(cor => cor !== PERSONAGENS[a].original && cor !== PERSONAGENS[b].original);
    if (igualdade) {
        return {
            mostradas: [{ personagem: a, cor: PERSONAGENS[a].original }, { personagem: b, cor: aoCalhas(livres) }],
            resposta: a
        };
    }
    const corA = aoCalhas(livres);
    const corB = aoCalhas(livres.filter(cor => cor !== corA));
    return {
        mostradas: [{ personagem: a, cor: corA }, { personagem: b, cor: corB }],
        resposta: ORDEM.find(p => p !== a && p !== b && ![corA, corB].includes(PERSONAGENS[p].original))
    };
}

function precisao(certas, tentativas) {
    return tentativas === 0 ? 0 : Math.round((certas / tentativas) * 100);
}

// 65432 -> "01:05.43" (ou "01:05.4" com uma casa)
function formatarTempo(ms, casas = 2) {
    const centesimos = Math.floor(ms / 10);
    const minutos = String(Math.floor(centesimos / 6000)).padStart(2, '0');
    const segundos = String(Math.floor(centesimos / 100) % 60).padStart(2, '0');
    const fracao = String(centesimos % 100).padStart(2, '0').slice(0, casas);
    return `${minutos}:${segundos}.${fracao}`;
}

// Mais acertos ganha; em empate, ganha o menor tempo.
function vencedor(jogador1, jogador2) {
    if (jogador1.correct !== jogador2.correct) return jogador1.correct > jogador2.correct ? 1 : 2;
    return jogador1.time < jogador2.time ? 1 : 2;
}

function guardar(chave, valor) {
    try { localStorage.setItem(chave, JSON.stringify(valor)); } catch { /* modo privado: joga-se na mesma */ }
}
function ler(chave) {
    try { return JSON.parse(localStorage.getItem(chave)); } catch { return null; }
}
function guardarTexto(chave, valor) {
    try { localStorage.setItem(chave, valor); } catch { /* idem */ }
}
function lerTexto(chave) {
    try { return localStorage.getItem(chave); } catch { return null; }
}

function carregarImagens() {
    return Promise.all(ORDEM.flatMap(p => CORES.map(cor => new Promise(resolve => {
        const img = new Image();
        img.onload = img.onerror = resolve;
        img.src = imagem(p, cor);
    }))));
}

function elemento(tag, classe, texto) {
    const el = document.createElement(tag);
    if (classe) el.className = classe;
    if (texto !== undefined) el.textContent = texto;
    return el;
}

/** Um jogador: o seu painel no ecrã, as suas rondas e o seu relógio. */
class Jogador {
    constructor(painel, teclas, aoTerminar) {
        this.painel = painel;
        this.teclas = teclas;
        this.aoTerminar = aoTerminar;
        this.aoMudar = null; // chamado quando muda a ronda ou os erros
        this.ativo = false;
        this.criarBotoes();
    }

    parte(nome) {
        return this.painel.querySelector(`[data-${nome}]`);
    }

    criarBotoes() {
        const teclaDe = Object.fromEntries(Object.entries(this.teclas).map(([tecla, p]) => [p, NOMES_TECLAS[tecla] || tecla]));
        this.botoes = {};
        this.parte('respostas').replaceChildren(...ORDEM.map(p => {
            const botao = elemento('button', 'answer');
            const img = elemento('img');
            botao.type = 'button';
            img.src = imagem(p, PERSONAGENS[p].original);
            img.alt = '';
            botao.append(img, elemento('span', 'answer-name', tr(PERSONAGENS[p].nome)), elemento('kbd', '', tr(teclaDe[p])));
            botao.addEventListener('click', () => this.responder(p));
            this.botoes[p] = botao;
            return botao;
        }));
    }

    parar() {
        this.ativo = false;
        clearInterval(this.relogio);
        clearInterval(this.contagem);
        clearTimeout(this.espera);
    }

    /** Painel a zeros, antes de começar. */
    preparar() {
        this.parar();
        this.emCooldown = false;
        this.ronda = 1;
        this.certas = this.tentativas = 0;
        this.parte('personagens').replaceChildren();
        this.limparBotoes();
        for (const botao of Object.values(this.botoes)) botao.disabled = true;
        this.mostrarTempo(0);
        this.mostrarNumeros();
    }

    comecar() {
        this.parar();
        this.ronda = 1;
        this.certas = 0;
        this.tentativas = 0;
        this.escolha = null;
        this.emCooldown = false;
        this.inicio = Date.now();
        this.ativo = true;
        this.relogio = setInterval(() => this.mostrarTempo(Date.now() - this.inicio), 100);
        this.mostrarTempo(0);
        this.estado('playing', tr('A jogar'));
        this.novaRonda();
    }

    novaRonda() {
        this.dados = gerarRonda();
        this.escolha = null;
        this.limparBotoes();
        this.parte('personagens').replaceChildren(...this.dados.mostradas.map(({ personagem, cor }) => {
            const figura = elemento('figure', 'character');
            const img = elemento('img');
            const legenda = elemento('figcaption');
            img.src = imagem(personagem, cor);
            img.alt = '';
            legenda.append(elemento('strong', '', tr(PERSONAGENS[personagem].nome)), elemento('span', '', tr('Cor: {cor}', { cor: tr(cor) })));
            figura.append(img, legenda);
            return figura;
        }));
        this.mostrarNumeros();
    }

    podeResponder() {
        return this.ativo && this.escolha === null && !this.emCooldown;
    }

    responder(personagem) {
        if (!this.podeResponder()) return;
        this.escolha = personagem;
        this.tentativas++;
        const certa = personagem === this.dados.resposta;
        this.botoes[personagem].classList.add(certa ? 'correct' : 'incorrect');
        if (certa) {
            this.certas++;
            this.espera = setTimeout(() => this.avancar(), PAUSA_APOS_ACERTO);
        } else {
            this.iniciarCooldown();
        }
        this.mostrarNumeros();
    }

    avancar() {
        if (this.ronda >= TOTAL_RONDAS) return this.terminar();
        this.ronda++;
        this.novaRonda();
    }

    iniciarCooldown() {
        let restante = COOLDOWN_SEGUNDOS;
        this.emCooldown = true;
        this.estado('waiting', tr('Espera {s}', { s: restante }));
        for (const botao of Object.values(this.botoes)) botao.disabled = true;
        this.contagem = setInterval(() => {
            restante--;
            if (restante > 0) return this.estado('waiting', tr('Espera {s}', { s: restante }));
            clearInterval(this.contagem);
            this.emCooldown = false;
            this.escolha = null;
            this.limparBotoes();
            this.estado('playing', tr('A jogar'));
        }, 1000);
    }

    terminar() {
        const tempo = Date.now() - this.inicio;
        this.ativo = false;
        clearInterval(this.relogio);
        this.mostrarTempo(tempo);
        this.estado('finished', tr('Terminou'));
        for (const botao of Object.values(this.botoes)) botao.disabled = true;
        this.aoTerminar({
            time: tempo,
            timeString: formatarTempo(tempo),
            correct: this.certas,
            attempts: this.tentativas,
            accuracy: precisao(this.certas, this.tentativas)
        });
    }

    limparBotoes() {
        for (const botao of Object.values(this.botoes)) {
            botao.classList.remove('correct', 'incorrect');
            botao.disabled = false;
        }
    }

    estado(classe, texto) {
        this.painel.dataset.estado = classe;
        this.parte('estado').textContent = texto;
    }

    mostrarTempo(ms) {
        this.parte('tempo').textContent = formatarTempo(ms, 1);
    }

    mostrarNumeros() {
        this.parte('ronda').textContent = `${this.ronda}/${TOTAL_RONDAS}`;
        this.parte('erros').textContent = this.tentativas - this.certas;
        this.parte('progresso').value = this.ronda;
        this.aoMudar?.();
    }
}

/** Liga o teclado aos jogadores. Esc chama aoSair. */
function ligarTeclado(jogadores, aoSair) {
    document.addEventListener('keydown', event => {
        if (event.ctrlKey || event.altKey || event.metaKey) return;
        const tecla = event.key.toUpperCase();
        if (tecla === 'ESCAPE') return aoSair();
        for (const jogador of jogadores) {
            const personagem = jogador.teclas[tecla];
            if (!personagem || !jogador.ativo) continue;
            // Sem isto, Espaço e Enter também carregavam no botão com foco e as setas moviam a página.
            event.preventDefault();
            if (!event.repeat) jogador.responder(personagem); // manter a tecla premida não responde sozinho
        }
    });
}

if (typeof module !== 'undefined') {
    module.exports = { PERSONAGENS, ORDEM, CORES, TECLAS, gerarRonda, imagem, precisao, formatarTempo, vencedor };
}
