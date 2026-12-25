// Salas com amigos. O browser de quem cria a sala recebe o progresso de todos e reenvia a classificação.
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem I, O, 0 e 1, que se confundem
const TAMANHO_CODIGO = 5;
const MAX_JOGADORES = 8;
const CONTAGEM = 3; // segundos

const $ = id => document.getElementById(id);
const ecras = ['entrada', 'sala', 'jogo', 'resultados'];

let peer = null;
let anfitriao = false;
let centro = null; // convidado: ligação ao anfitrião
let ligacoes = new Map(); // anfitrião: id -> Ligacao
let sala = null; // { aJogar, partida, jogadores }
let meuId = null;
let contagem = null;
let proximoId = 1;

const quadros = [new Quadro($('quadro-jogo')), new Quadro($('quadro-final'))];

function mostrar(ecra) {
    for (const nome of ecras) $(nome).hidden = nome !== ecra;
    $('lobby').hidden = ecra === 'jogo'; // a jogar, o jogo ocupa o ecrã todo
}
const aviso = texto => { $('aviso').textContent = texto; };

function ocupado(sim, texto = '') {
    for (const botao of document.querySelectorAll('#entrada button')) botao.disabled = sim;
    aviso(texto);
}

const limparCodigo = texto => texto.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, TAMANHO_CODIGO);
const novoCodigo = () => Array.from(crypto.getRandomValues(new Uint32Array(TAMANHO_CODIGO)), n => LETRAS[n % LETRAS.length]).join('');

// ---------- entrar e sair ----------
function desligar() {
    clearInterval(contagem);
    jogador.parar();
    centro?.sair();
    for (const ligacao of ligacoes.values()) ligacao.sair();
    destruirPeer(peer);
    peer = centro = sala = meuId = null;
    ligacoes = new Map();
    anfitriao = false;
    quadros.forEach(q => q.limpar());
}

function voltarAoInicio(texto = '') {
    desligar();
    ocupado(false);
    mostrar('entrada');
    aviso(texto);
}

const MENSAGENS_ERRO = {
    'peer-unavailable': tr('Não encontrei essa sala. Confirma o código, ou pede um novo.'),
    'browser-incompatible': tr('Este browser não permite jogar online. Experimenta outro.')
};
const SEM_SERVIDOR = tr('Não consegui ligar ao servidor. Verifica a internet e tenta outra vez.');

function criarSala(tentativas = 3) {
    desligar();
    ocupado(true, tr('A criar a sala…'));
    const nome = lerMeuNome($('nome'));
    const codigo = novoCodigo();
    const este = peer = criarPeer(PREFIXO + codigo);
    este.on('open', () => {
        if (este !== peer || sala) return; // também acontece ao religar
        anfitriao = true;
        meuId = '0';
        sala = { aJogar: false, partida: 0, jogadores: [novoJogador('0', nome)] };
        const link = new URL(window.location.href);
        link.search = `?sala=${codigo}`;
        link.hash = '';
        $('codigo').textContent = codigo;
        $('link').value = link.href;
        $('copiado').textContent = '';
        ocupado(false);
        mostrar('sala');
        publicar();
    });
    este.on('connection', conn => { if (este === peer) receberConvidado(conn); });
    este.on('error', erro => {
        if (este !== peer || sala) return; // com a sala aberta, religar trata do assunto
        if (erro.type === 'unavailable-id' && tentativas > 1) return criarSala(tentativas - 1);
        voltarAoInicio(MENSAGENS_ERRO[erro.type] || SEM_SERVIDOR);
    });
    // Sem o servidor ninguém novo consegue entrar, por isso volta a ligar-se.
    este.on('disconnected', () => setTimeout(() => { if (este === peer && sala && este.disconnected && !este.destroyed) este.reconnect(); }, 2000));
}

function entrarNaSala() {
    const codigo = limparCodigo($('codigo-sala').value);
    if (codigo.length !== TAMANHO_CODIGO) return aviso(tr('O código tem {c} letras ou números.', { c: TAMANHO_CODIGO }));
    desligar();
    ocupado(true, tr('A entrar na sala…'));
    const nome = lerMeuNome($('nome'));
    const este = peer = criarPeer();
    este.on('open', () => {
        if (este !== peer || centro) return;
        centro = new Ligacao(este.connect(PREFIXO + codigo, { reliable: true, serialization: 'json' }), {
            aoAbrir: l => l.enviar({ tipo: 'ola', nome }),
            aoReceber: receberDoCentro,
            aoFechar: motivo => {
                if (este !== peer) return;
                if (motivo === 'falhou') return voltarAoInicio(tr('Não consegui ligar-me à sala. Algumas redes, como as de escolas e empresas, bloqueiam estas ligações.'));
                salaFechou();
            }
        });
    });
    este.on('error', erro => {
        if (este === peer && !sala) voltarAoInicio(MENSAGENS_ERRO[erro.type] || SEM_SERVIDOR);
    });
}

function salaFechou() {
    const texto = tr('A sala fechou, porque quem a criou saiu.');
    if ($('resultados').hidden) return voltarAoInicio(texto);
    $('estado-sala').textContent = texto; // deixa ver a classificação
}

// ---------- anfitrião ----------
function novoJogador(id, nome) {
    return { id, nome, ronda: 1, erros: 0, tempo: null, chegou: 0, participa: false, saiu: false };
}
const quemEsta = () => sala.jogadores.filter(j => !j.saiu);

function receberConvidado(conn) {
    let id = null;
    new Ligacao(conn, {
        aoReceber: (dados, ligacao) => {
            if (!sala) return;
            if (dados.tipo === 'ola' && id === null) {
                if (quemEsta().length >= MAX_JOGADORES) {
                    ligacao.enviar({ tipo: 'cheia' });
                    return ligacao.parar();
                }
                id = String(proximoId++);
                ligacoes.set(id, ligacao);
                sala.jogadores.push(novoJogador(id, limparNome(dados.nome, tr('Jogador'))));
                publicar();
            } else if (id !== null && dados.partida === sala.partida) {
                if (dados.tipo === 'progresso') atualizar(id, dados.ronda, dados.erros);
                if (dados.tipo === 'fim') acabou(id, dados.tempo, dados.erros);
            }
        },
        aoFechar: () => {
            if (id === null || !sala || !ligacoes.delete(id)) return;
            const j = sala.jogadores.find(x => x.id === id);
            j.saiu = true;
            if (!j.participa) sala.jogadores = sala.jogadores.filter(x => x !== j);
            verFim();
            publicar();
        }
    });
}

function atualizar(id, ronda, erros) {
    const j = sala.jogadores.find(x => x.id === id);
    if (!sala.aJogar || !j?.participa || j.tempo !== null || !inteiro(ronda, j.ronda, TOTAL_RONDAS) || !inteiro(erros, j.erros, 1e6)) return;
    if (ronda === j.ronda && erros === j.erros) return;
    if (ronda > j.ronda) j.chegou = Date.now();
    Object.assign(j, { ronda, erros });
    publicar();
}

function acabou(id, tempo, erros) {
    const j = sala.jogadores.find(x => x.id === id);
    if (!sala.aJogar || !j?.participa || j.tempo !== null || !Number.isFinite(tempo) || tempo <= 0 || !inteiro(erros, 0, 1e6)) return;
    Object.assign(j, { tempo, erros, ronda: TOTAL_RONDAS });
    verFim();
    publicar();
}

function verFim() {
    if (sala.aJogar && sala.jogadores.every(j => !j.participa || j.saiu || j.tempo !== null)) sala.aJogar = false;
}

function comecarPartida() {
    if (quemEsta().length < 2) return;
    sala.partida++;
    sala.aJogar = true;
    sala.jogadores = quemEsta().map(j => ({ ...novoJogador(j.id, j.nome), participa: true }));
    publicar();
    for (const ligacao of ligacoes.values()) ligacao.enviar({ tipo: 'comecar' });
    contar();
}

function publicar() {
    for (const [id, ligacao] of ligacoes) ligacao.enviar({ tipo: 'sala', sala, tu: id });
    mostrarSala();
}

// ---------- convidado ----------
function receberDoCentro(dados) {
    if (dados.tipo === 'cheia') return voltarAoInicio(tr('Essa sala já tem {max} jogadores.', { max: MAX_JOGADORES }));
    if (dados.tipo === 'comecar' && sala) return contar();
    if (dados.tipo !== 'sala' || !Array.isArray(dados.sala?.jogadores)) return;
    const primeira = !sala;
    meuId = String(dados.tu);
    sala = {
        aJogar: Boolean(dados.sala.aJogar),
        partida: dados.sala.partida,
        jogadores: dados.sala.jogadores.slice(0, 2 * MAX_JOGADORES).map(j => ({
            id: String(j.id),
            nome: limparNome(j.nome, tr('Jogador')),
            ronda: inteiro(j.ronda, 1, TOTAL_RONDAS) ? j.ronda : 1,
            erros: inteiro(j.erros, 0, 1e6) ? j.erros : 0,
            tempo: Number.isFinite(j.tempo) ? j.tempo : null,
            chegou: Number.isFinite(j.chegou) ? j.chegou : 0,
            participa: Boolean(j.participa),
            saiu: Boolean(j.saiu)
        }))
    };
    if (primeira) {
        ocupado(false);
        mostrar('sala');
    }
    mostrarSala();
}

// ---------- jogo ----------
const jogador = new Jogador($('jogo'), TECLAS.jogador1, resultado => {
    const erros = resultado.attempts - resultado.correct;
    if (anfitriao) acabou(meuId, resultado.time, erros);
    else {
        // Mostra já o meu lugar, sem esperar pela resposta do anfitrião.
        Object.assign(sala.jogadores.find(j => j.id === meuId), { tempo: resultado.time, erros });
        centro.enviar({ tipo: 'fim', partida: sala.partida, tempo: resultado.time, erros });
    }
    mostrar('resultados');
    mostrarSala();
    $('titulo-resultados').focus();
});
jogador.aoMudar = () => {
    if (!sala?.aJogar) return;
    const erros = jogador.tentativas - jogador.certas;
    if (anfitriao) atualizar(meuId, jogador.ronda, erros);
    else centro.enviar({ tipo: 'progresso', partida: sala.partida, ronda: jogador.ronda, erros });
};

function contar() {
    let restante = CONTAGEM;
    clearInterval(contagem);
    jogador.preparar();
    quadros.forEach(q => q.limpar());
    mostrar('jogo');
    mostrarSala();
    jogador.estado('waiting', tr('Começa em {s}', { s: restante }));
    contagem = setInterval(() => {
        restante--;
        if (restante > 0) return jogador.estado('waiting', tr('Começa em {s}', { s: restante }));
        clearInterval(contagem);
        jogador.comecar();
    }, 1000);
}

// ---------- ecrã ----------
function mostrarSala() {
    if (!sala) return;
    const presentes = quemEsta();
    $('presentes').replaceChildren(...presentes.map((j, i) => {
        const linha = elemento('li', j.id === meuId ? 'me' : '');
        const quem = elemento('b', '', j.nome);
        quem.translate = false;
        linha.append(quem);
        if (i === 0) linha.append(elemento('span', '', tr('criou a sala')));
        return linha;
    }));
    $('quantos').textContent = tr('{k} de {max} jogadores', { k: presentes.length, max: MAX_JOGADORES });
    for (const el of document.querySelectorAll('.host-only')) el.hidden = !anfitriao;
    $('comecar').disabled = presentes.length < 2;
    $('estado-espera').textContent = anfitriao
        ? (presentes.length < 2 ? tr('Envia o link. Podes começar quando entrar mais alguém.') : tr('Podes começar, ou esperar por mais jogadores.'))
        : sala.aJogar ? tr('Há uma partida a decorrer. Entras na próxima.') : tr('À espera que quem criou a sala comece a partida.');

    const emJogo = sala.jogadores.filter(j => j.participa);
    quadros[$('resultados').hidden ? 0 : 1].mostrar(emJogo, meuId);

    if ($('resultados').hidden) return;
    const lugar = ordenar(emJogo).findIndex(j => j.id === meuId) + 1;
    const porAcabar = emJogo.filter(j => j.tempo === null && !j.saiu).length;
    $('emblema').className = `icon i-${lugar === 1 ? 'louro' : 'estandarte'}`;
    $('titulo-resultados').textContent = lugar === 1 ? tr('Vitória!') : tr('Ficaste em {lugar}.º lugar', { lugar });
    $('por-acabar').textContent = porAcabar === 0 ? tr('Todos terminaram.') : tr('Falta {n} jogador terminar.|Faltam {n} jogadores terminar.', { n: porAcabar });
    $('nova-partida').disabled = presentes.length < 2;
    $('estado-sala').textContent = anfitriao
        ? (presentes.length < 2 ? tr('Os outros jogadores saíram.') : porAcabar ? tr('Se começares já outra partida, esta acaba para quem ainda está a jogar.') : '')
        : tr('Quem criou a sala pode começar outra partida.');
}

// ---------- botões ----------
function sair() {
    window.location.href = 'play.html';
}

$('criar').addEventListener('click', () => criarSala());
$('entrar').addEventListener('submit', event => { event.preventDefault(); entrarNaSala(); });
$('codigo-sala').addEventListener('input', event => { event.target.value = limparCodigo(event.target.value); });
$('sair-sala').addEventListener('click', () => voltarAoInicio());
$('comecar').addEventListener('click', comecarPartida);
$('nova-partida').addEventListener('click', comecarPartida);
$('copiar').addEventListener('click', async () => {
    try {
        await navigator.clipboard.writeText($('link').value);
        $('copiado').textContent = tr('Link copiado. Envia-o aos teus amigos.');
    } catch {
        $('link').select();
        $('copiado').textContent = tr('Copia o link que está selecionado.');
    }
});
window.addEventListener('pagehide', desligar);
// Ao voltar atrás, o browser pode mostrar a página como ficou.
window.addEventListener('pageshow', event => { if (event.persisted) voltarAoInicio(); });
ligarTeclado([jogador], sair);
carregarImagens();

$('nome').value = lerTexto('onlineName') || '';
const convite = limparCodigo(new URLSearchParams(window.location.search).get('sala') || '');
if (convite) {
    $('codigo-sala').value = convite;
    aviso(tr('Tens um convite. Escreve o teu nome e carrega em Entrar.'));
}
$('nome').focus();
