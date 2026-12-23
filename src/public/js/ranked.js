// Rank: um contra um com um adversário ao acaso. Quem acabar primeiro ganha, e a partida termina logo.
const PROCURA_MAXIMA = 60000; // ms até entrar um bot
const LUGARES_FILA = 3; // se o primeiro lugar da fila estiver preso, usa-se o seguinte
const TEMPO_TENTATIVA = 8000;
const TEMPO_CONFIRMAR = 2000;
const CONTAGEM = 3; // segundos

const $ = id => document.getElementById(id);
const ecras = ['inicio', 'procura', 'jogo', 'resultados'];
const pausa = ms => new Promise(resolve => setTimeout(resolve, ms));

let procura = 0; // muda para cancelar a procura em curso
let peer = null;
let relogioProcura = null;
let contagem = null;
let partida = null; // { rival, eu, ligacao, anfitriao, decidida, ... }

const quadro = new Quadro($('quadro-jogo'));
const avisoDescida = seguidas => seguidas === 0 ? '' : `Tens ${seguidas === 1 ? '1 derrota seguida' : `${seguidas} derrotas seguidas`}. À terceira deixas de ser Grandmaster.`;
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
    for (const el of document.querySelectorAll('[data-titulo]')) el.textContent = titulo(pontos);
    $('historico').textContent = `${vitorias} ${vitorias === 1 ? 'vitória' : 'vitórias'}, ${derrotas} ${derrotas === 1 ? 'derrota' : 'derrotas'}`;
}

// ---------- procurar adversário ----------
// Não há servidor com uma lista de jogadores. Há lugares com nomes combinados: quem encontra um
// livre ocupa-o e espera; quem o encontra ocupado liga-se a quem lá está.
const nomeLugar = lugar => `${PREFIXO}rank-${lugar}`;

function ocuparLugar(lugar) {
    return new Promise((resolve, reject) => {
        const novo = peer = criarPeer(nomeLugar(lugar));
        novo.on('open', () => resolve(novo));
        novo.on('error', erro => erro.type === 'unavailable-id' ? resolve(null) : reject(erro));
    });
}

function saudacao() {
    return { tipo: 'ola', nome: lerMeuNome($('nome')), pontos: lerPerfil().pontos };
}

function rivalDe(dados) {
    const nome = limparNome(dados.nome, 'Adversário');
    if (pontosImpossiveis(dados.pontos)) return { nome, pontos: 0, batota: true };
    return { nome, pontos: inteiro(dados.pontos, PONTOS_MINIMOS, PONTOS_MAXIMOS) ? dados.pontos : PONTOS_INICIAIS };
}

/** Espera no lugar por alguém. Devolve a partida, ou null se passar o tempo. */
function esperarNoLugar(este, tempo) {
    return new Promise(resolve => {
        let escolhida = null;
        const limite = Number.isFinite(tempo) ? setTimeout(() => { if (!escolhida) resolve(null); }, tempo) : null;
        este.on('connection', conn => {
            const ligacao = new Ligacao(conn, {
                aoReceber: (dados, l) => {
                    if (escolhida) return l === escolhida && l.aoMensagem?.(dados);
                    if (dados.tipo !== 'ola') return;
                    escolhida = l;
                    clearTimeout(limite);
                    l.enviar(saudacao());
                    este.disconnect(); // liberta o lugar; a ligação ao adversário continua
                    resolve({ ligacao: l, anfitriao: true, rival: rivalDe(dados) });
                },
                aoFechar: (motivo, l) => l.aoPerder?.(motivo)
            });
            if (escolhida) ligacao.sair();
        });
    });
}

/** Liga-se a quem está no lugar. Devolve a partida, ou null se não der. */
function ligarAoLugar(lugar) {
    return new Promise((resolve, reject) => {
        const novo = peer = criarPeer();
        let aceite = false;
        novo.on('error', erro => erro.type === 'peer-unavailable' ? resolve(null) : aceite || reject(erro));
        novo.on('open', () => {
            const ligacao = new Ligacao(novo.connect(nomeLugar(lugar), { reliable: true, serialization: 'json' }), {
                tempo: TEMPO_TENTATIVA,
                aoAbrir: l => {
                    l.enviar(saudacao());
                    setTimeout(() => { if (!aceite) l.terminar('falhou'); }, 3000); // já tinha outro adversário
                },
                aoReceber: (dados, l) => {
                    if (aceite) return l.aoMensagem?.(dados);
                    if (dados.tipo !== 'ola') return;
                    aceite = true;
                    resolve({ ligacao: l, anfitriao: false, rival: rivalDe(dados) });
                },
                aoFechar: (motivo, l) => aceite ? l.aoPerder?.(motivo) : resolve(null)
            });
        });
    });
}

async function encontrarAdversario(esta) {
    const valida = () => esta === procura;
    while (valida()) {
        try {
            for (let lugar = 1; lugar <= LUGARES_FILA && valida(); lugar++) {
                const livre = await ocuparLugar(lugar);
                if (!valida()) return livre?.destroy();
                // Quem espera num lugar secundário volta de vez em quando ao primeiro, para se encontrarem todos.
                const achada = livre
                    ? await esperarNoLugar(livre, lugar === 1 ? Infinity : 8000 + Math.random() * 6000)
                    : await ligarAoLugar(lugar);
                if (achada) return valida() ? achada : achada.ligacao.sair();
                peer?.destroy();
                if (livre) break;
            }
            await pausa(300 + Math.random() * 900);
        } catch {
            peer?.destroy();
            await pausa(3000); // sem servidor: volta a tentar até entrar o bot
        }
    }
}

function pararProcura() {
    procura++;
    clearInterval(relogioProcura);
}

async function procurar() {
    largarPartida();
    pararProcura();
    lerMeuNome($('nome'));
    const esta = procura;
    const inicio = Date.now();
    const relogio = () => {
        const passou = Date.now() - inicio;
        $('tempo-procura').textContent = `${Math.floor(passou / 60000)}:${String(Math.floor(passou / 1000) % 60).padStart(2, '0')}`;
        if (passou < PROCURA_MAXIMA) return;
        pararProcura();
        destruirPeer(peer);
        peer = null;
        contraBot(escolherBot(lerPerfil().pontos));
    };
    relogio();
    relogioProcura = setInterval(relogio, 250);
    mostrar('procura');
    const achada = await encontrarAdversario(esta);
    if (!achada || esta !== procura) return;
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
        if (motivo === 'sair' && esta.comecou) return decidir(true, `${esta.rival.nome} desistiu.`);
        anular(esta.comecou ? 'A ligação caiu, por isso esta partida não conta.' : 'O adversário saiu antes de começar.');
    };
    carregarImagens().then(() => {
        prontos.eu = true;
        ligacao.enviar({ tipo: 'pronto' });
        partir();
    });
}

function contraBot(bot) {
    const esta = novaPartida({ nome: bot.nome, pontos: bot.pontos });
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
    $('contra').textContent = batota ? `${nome}, 0 pontos (apanhado a fazer batota)` : `${nome}, ${titulo(pontos)}, ${pontos} pontos`;
    mostrar('jogo');
    atualizarQuadro();
    jogador.estado('waiting', `Começa em ${restante}`);
    contagem = setInterval(() => {
        restante--;
        if (restante > 0) return jogador.estado('waiting', `Começa em ${restante}`);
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
    const situacao = j => j.tempo !== null ? formatarTempo(j.tempo) : `Ronda ${j.ronda}/${TOTAL_RONDAS}`;
    $('emblema').className = `icon i-${venci ? 'louro' : 'partido'}`;
    $('titulo-resultados').textContent = venci ? 'Vitória!' : 'Derrota';
    $('nota').textContent = nota || (venci ? `Acabaste antes de ${rival.nome}.` : `${rival.nome} acabou primeiro.`);
    $('diferenca').textContent = comSinal(diferenca);
    $('diferenca').className = venci ? 'up' : 'down';
    $('mestre').textContent = pontos === PONTOS_MAXIMOS
        ? (!eraMestre ? 'Chegaste ao máximo. És Grandmaster do jogo!' : venci ? 'És Grandmaster do jogo. Já tens a pontuação máxima.' : avisoDescida(seguidas))
        : eraMestre ? 'Três derrotas seguidas: deixaste de ser Grandmaster.' : '';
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
    destruirPeer(peer);
    peer = null;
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
window.addEventListener('pagehide', () => { pararProcura(); largarPartida(); });
window.addEventListener('pageshow', event => { if (event.persisted) window.location.reload(); });
ligarTeclado([jogador], sair);
carregarImagens();

apagarPontosAntigos();
const pendente = ler('rankedPendente');
if (pendente && Number.isInteger(pendente.pontos)) {
    const perdidos = registarPartida(pendente.pontos, false);
    $('aviso').textContent = `Saíste a meio da última partida, por isso contou como derrota (${comSinal(perdidos)} pontos).`;
}
mostrarPerfil();
$('nome').value = lerTexto('onlineName') || '';
$('nome').focus();
