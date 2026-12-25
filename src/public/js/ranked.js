// Rank: um contra um com um adversário ao acaso. Quem acabar primeiro ganha, e a partida termina logo.
const TEMPO_CONFIRMAR = 2000;
const CONTAGEM = 3; // segundos

const $ = id => document.getElementById(id);
const ecras = ['inicio', 'procura', 'jogo', 'resultados'];

let fila = null; // a procura em curso
let rede = null; // a fila que deu a partida em curso: é dela a ligação ao adversário
let relogioProcura = null;
let contagem = null;
let partida = null; // { rival, eu, ligacao, anfitriao, decidida, ... }

const quadro = new Quadro($('quadro-jogo'));
const avisoDescida = seguidas => seguidas === 0 ? '' : tr('Tens {n} derrota seguida. À terceira deixas de ser Grandmaster.|Tens {n} derrotas seguidas. À terceira deixas de ser Grandmaster.', { n: seguidas });
const comSinal = n => n > 0 ? `+${n}` : String(n).replace('-', '−');

function mostrar(ecra) {
    for (const nome of ecras) $(nome).hidden = nome !== ecra;
    $('lobby').hidden = ecra === 'jogo';
}

function mostrarPerfil() {
    const { pontos, vitorias, derrotas, seguidas, batota } = lerPerfil();
    const mestre = pontos >= PONTOS_MAXIMOS;
    for (const el of document.querySelectorAll('.rank-card')) el.classList.toggle('grandmaster', mestre);
    $('batota').hidden = !batota;
    $('risco').textContent = avisoDescida(seguidas);
    for (const el of document.querySelectorAll('[data-pontos]')) el.textContent = pontos;
    for (const el of document.querySelectorAll('[data-titulo]')) el.textContent = tr(titulo(pontos));
    $('historico').textContent = `${tr('{n} vitória|{n} vitórias', { n: vitorias })}, ${tr('{n} derrota|{n} derrotas', { n: derrotas })}`;
}

// ---------- procurar adversário ----------
function saudacao() {
    return { tipo: 'ola', nome: lerMeuNome($('nome')), pontos: lerPerfil().pontos };
}

function rivalDe(dados) {
    const nome = limparNome(dados.nome, tr('Adversário'));
    if (pontosImpossiveis(dados.pontos)) return { nome, pontos: 0, batota: true };
    return { nome, pontos: inteiro(dados.pontos, PONTOS_MINIMOS, PONTOS_MAXIMOS) ? dados.pontos : PONTOS_INICIAIS };
}

function pararProcura() {
    clearInterval(relogioProcura);
    fila?.cancelar();
    fila = null;
}

function escrever(id, texto) {
    if ($(id).textContent !== texto) $(id).textContent = texto; // sem repetir avisos aos leitores de ecrã
}

function mostrarProcura(esta) {
    const { de, ate, faixa, texto, aSeguir, espreita } = descreverProcura(esta.eu, esta.espera, esta.outros);
    escrever('tempo-procura', `${Math.floor(esta.espera / 60000)}:${String(Math.floor(esta.espera / 1000) % 60).padStart(2, '0')}`);
    escrever('faixa', faixa);
    escrever('procura-texto', texto);
    escrever('procura-seguir', aSeguir);
    escrever('procura-espreita', espreita);
    escrever('procura-rede', esta.semServidor ? tr('O servidor principal não responde. Estamos a procurar pela reserva.') : '');
    const percentagem = pontos => `${pontos / PONTOS_MAXIMOS * 100}%`;
    $('regua-faixa').style.left = percentagem(de);
    $('regua-faixa').style.right = percentagem(PONTOS_MAXIMOS - ate);
    $('regua-eu').style.left = percentagem(esta.eu);
}

async function procurar() {
    largarPartida();
    pararProcura();
    lerMeuNome($('nome'));
    const esta = fila = new Fila(lerPerfil().pontos, saudacao);
    const relogio = () => {
        if (esta.espera < PROCURA_MAXIMA) return mostrarProcura(esta);
        pararProcura();
        contraBot(escolherBot(lerPerfil().pontos));
    };
    relogio();
    relogioProcura = setInterval(relogio, 250);
    mostrar('procura');
    const achada = await esta.procurar();
    if (esta !== fila) return esta.largar();
    rede = esta;
    pararProcura();
    contraJogador(achada);
}

// ---------- partida ----------
function novaPartida(rival) {
    const nome = lerMeuNome($('nome'));
    const lugar = extra => ({ ronda: 1, erros: 0, tempo: null, chegou: 0, ...extra });
    partida = { decidida: false, eu: lugar({ id: 'eu', nome }), rival: lugar({ ...rival, id: 'rival' }), relogios: [] };
    return partida;
}

function contraJogador({ ligacao, anfitriao, rival }) {
    const esta = novaPartida(rival);
    Object.assign(esta, { ligacao, anfitriao });
    const prontos = { eu: false, rival: false };
    const partir = () => {
        if (!anfitriao || !prontos.eu || !prontos.rival) return;
        ligacao.enviar({ tipo: 'comecar' });
        contar();
    };
    ligacao.aoMensagem = dados => {
        if (esta !== partida) return;
        if (dados.tipo === 'pronto') { prontos.rival = true; partir(); }
        if (dados.tipo === 'comecar' && !anfitriao) contar();
        if (dados.tipo === 'progresso') progressoDoRival(dados.ronda, dados.erros);
        if (dados.tipo === 'fim' && Number.isFinite(dados.tempo) && dados.tempo > 0) {
            ligacao.enviar({ tipo: 'resposta', tempo: esta.eu.tempo });
            rivalAcabou(dados.tempo);
        }
        if (dados.tipo === 'resposta' && esta.eu.tempo !== null) {
            if (Number.isFinite(dados.tempo) && dados.tempo > 0) rivalAcabou(dados.tempo);
            else decidir(true);
        }
    };
    ligacao.aoPerder = motivo => {
        if (esta !== partida || esta.decidida) return;
        if (motivo === 'sair' && esta.comecou) return decidir(true, tr('{nome} desistiu.', { nome: esta.rival.nome }));
        anular(esta.comecou ? tr('A ligação caiu, por isso esta partida não conta.') : tr('O adversário saiu antes de começar.'));
    };
    carregarImagens().then(() => {
        prontos.eu = true;
        ligacao.enviar({ tipo: 'pronto' });
        partir();
    });
}

function contraBot(bot) {
    const esta = novaPartida({ nome: tr(bot.nome), pontos: bot.pontos });
    carregarImagens().then(() => { if (esta === partida) contar(() => jogarBot(esta, bot)); });
}

function jogarBot(esta, bot) {
    const ritmo = ritmoDoBot(bot);
    const rondasComErro = Array.from({ length: Math.floor(Math.random() * (bot.erros + 1)) }, () => Math.floor(Math.random() * TOTAL_RONDAS));
    ritmo.forEach((momento, i) => {
        esta.relogios.push(setTimeout(() => {
            if (i === TOTAL_RONDAS - 1) rivalAcabou(bot.tempo);
            else progressoDoRival(i + 2, rondasComErro.filter(r => r <= i).length);
        }, momento));
    });
}

function contar(aoComecar) {
    const esta = partida;
    let restante = CONTAGEM;
    clearInterval(contagem);
    jogador.preparar();
    quadro.limpar();
    const { nome, pontos, batota } = esta.rival;
    $('contra').textContent = batota ? tr('{nome}, 0 pontos (apanhado a fazer batota)', { nome }) : tr('{nome}, {titulo}, {pontos} pontos', { nome, titulo: tr(titulo(pontos)), pontos });
    mostrar('jogo');
    atualizarQuadro();
    jogador.estado('waiting', tr('Começa em {s}', { s: restante }));
    contagem = setInterval(() => {
        restante--;
        if (restante > 0) return jogador.estado('waiting', tr('Começa em {s}', { s: restante }));
        clearInterval(contagem);
        esta.comecou = true;
        guardar('rankedPendente', { pontos: esta.rival.pontos }); // sair a meio conta como derrota
        jogador.comecar();
        aoComecar?.();
    }, 1000);
}

function atualizarQuadro() {
    quadro.mostrar([partida.eu, partida.rival], 'eu');
}

function avancou(quem, ronda, erros) {
    if (ronda > quem.ronda) quem.chegou = Date.now();
    Object.assign(quem, { ronda, erros });
    atualizarQuadro();
}

function progressoDoRival(ronda, erros) {
    const { rival, decidida } = partida;
    if (!decidida && inteiro(ronda, rival.ronda, TOTAL_RONDAS) && inteiro(erros, 0, 1e6)) avancou(rival, ronda, erros);
}

const jogador = new Jogador($('jogo'), TECLAS.jogador1, resultado => {
    const esta = partida;
    esta.eu.tempo = resultado.time;
    if (!esta.ligacao) return decidir(true);
    // Pergunta se o outro também já acabou: podem ter terminado quase ao mesmo tempo.
    esta.ligacao.enviar({ tipo: 'fim', tempo: resultado.time });
    esta.relogios.push(setTimeout(() => { if (esta === partida) decidir(true); }, TEMPO_CONFIRMAR));
});
jogador.aoMudar = () => {
    if (!partida || partida.decidida) return;
    const erros = jogador.tentativas - jogador.certas;
    avancou(partida.eu, jogador.ronda, erros);
    partida.ligacao?.enviar({ tipo: 'progresso', ronda: jogador.ronda, erros });
};

function rivalAcabou(tempo) {
    const { eu, rival, anfitriao, decidida } = partida;
    if (decidida) return;
    rival.tempo = tempo;
    if (eu.tempo === null) return decidir(false); // ele acabou e eu ainda não
    // A mesma ordem nos dois lados, para darem sempre o mesmo vencedor.
    const pontuar = j => ({ correct: TOTAL_RONDAS, time: j.tempo });
    decidir(anfitriao ? vencedor(pontuar(eu), pontuar(rival)) === 1 : vencedor(pontuar(rival), pontuar(eu)) === 2);
}

function decidir(venci, nota = '') {
    if (partida.decidida) return;
    partida.decidida = true;
    partida.relogios.forEach(clearTimeout);
    jogador.parar();
    const { eu, rival } = partida;
    const eraMestre = lerPerfil().pontos === PONTOS_MAXIMOS;
    const diferenca = registarPartida(rival.pontos, venci);
    const { pontos, seguidas } = lerPerfil();
    const situacao = j => j.tempo !== null ? formatarTempo(j.tempo) : tr('Ronda {r}', { r: `${j.ronda}/${TOTAL_RONDAS}` });
    $('emblema').className = `icon i-${venci ? 'louro' : 'partido'}`;
    $('titulo-resultados').textContent = venci ? tr('Vitória!') : tr('Derrota');
    $('nota').textContent = nota || (venci ? tr('Acabaste antes de {nome}.', { nome: rival.nome }) : tr('{nome} acabou primeiro.', { nome: rival.nome }));
    $('diferenca').textContent = comSinal(diferenca);
    $('diferenca').className = venci ? 'up' : 'down';
    $('mestre').textContent = pontos === PONTOS_MAXIMOS
        ? (!eraMestre ? tr('Chegaste ao máximo. És Grandmaster do jogo!') : venci ? tr('És Grandmaster do jogo. Já tens a pontuação máxima.') : avisoDescida(seguidas))
        : eraMestre ? tr('Três derrotas seguidas: deixaste de ser Grandmaster.') : '';
    $('meu-tempo').textContent = situacao(eu);
    $('rival-nome').textContent = rival.nome;
    $('rival-tempo').textContent = situacao(rival);
    mostrarPerfil();
    mostrar('resultados');
    $('titulo-resultados').focus();
}

function anular(texto) {
    guardar('rankedPendente', null);
    largarPartida();
    mostrar('inicio');
    $('aviso').textContent = texto;
}

function largarPartida() {
    clearInterval(contagem);
    jogador.parar();
    partida?.relogios.forEach(clearTimeout);
    partida?.ligacao?.sair();
    partida = null;
    rede?.largar();
    rede = null;
}

// ---------- botões ----------
function sair() {
    window.location.href = 'play.html';
}

$('inicio').addEventListener('submit', event => {
    event.preventDefault();
    $('aviso').textContent = '';
    procurar();
});
$('cancelar').addEventListener('click', () => {
    pararProcura();
    largarPartida();
    mostrar('inicio');
});
$('outra').addEventListener('click', procurar);
// O Trystero desliga-se no beforeunload: o aviso ao adversário tem de sair antes disso.
for (const evento of ['beforeunload', 'pagehide']) window.addEventListener(evento, () => { pararProcura(); largarPartida(); });
window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
ligarTeclado([jogador], sair);
carregarImagens();

apagarPontosAntigos();
const pendente = ler('rankedPendente');
if (pendente && Number.isInteger(pendente.pontos)) {
    const perdidos = registarPartida(pendente.pontos, false);
    $('aviso').textContent = tr('Saíste a meio da última partida, por isso contou como derrota ({pontos} pontos).', { pontos: comSinal(perdidos) });
}
mostrarPerfil();
$('nome').value = lerTexto('onlineName') || '';
$('nome').focus();
