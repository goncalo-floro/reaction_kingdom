// Um contra um pela internet. Os dois browsers falam diretamente (WebRTC, com PeerJS);
// o servidor público do PeerJS só os ajuda a encontrarem-se. Cada um joga as suas 10 rondas.
const PREFIXO = 'reaction-kingdom-';
const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sem I, O, 0 e 1, que se confundem
const TAMANHO_CODIGO = 5;
const TEMPO_LIGACAO = 20000; // ms
const SEM_RESPOSTA = 10000; // ms sem sinais do adversário até o dar como desligado
const CONTAGEM = 3; // segundos

const $ = id => document.getElementById(id);
const ecras = ['entrada', 'espera', 'jogo', 'resultados'];

let peer = null;
let ligacao = null;
let anfitriao = false; // quem criou a sala é o jogador 1
let adversario = null; // { nome, ronda, erros, resultado, pronto }
let eu = null; // { nome, resultado, pronto }
let ultimoSinal = 0;
let pulso = null;
let limite = null;
let contagem = null;

function mostrar(ecra) {
    for (const nome of ecras) $(nome).hidden = nome !== ecra;
    $('lobby').hidden = ecra === 'jogo'; // a jogar, o jogo ocupa o ecrã todo
}

function aviso(texto) {
    $('aviso').textContent = texto;
}

function limparCodigo(texto) {
    return texto.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, TAMANHO_CODIGO);
}

function novoCodigo() {
    const numeros = crypto.getRandomValues(new Uint32Array(TAMANHO_CODIGO));
    return Array.from(numeros, n => LETRAS[n % LETRAS.length]).join('');
}

// ---------- entrar e sair ----------
function meuNome() {
    const nome = $('nome').value.trim() || 'Jogador';
    guardarTexto('onlineName', nome);
    return nome;
}

function desligar() {
    clearInterval(pulso);
    clearInterval(contagem);
    clearTimeout(limite);
    clearInterval(jogador.relogio);
    clearInterval(jogador.contagem);
    jogador.ativo = false;
    const antigo = peer;
    peer = ligacao = adversario = null;
    antigo?.destroy();
}

function voltarAoInicio(texto = '') {
    desligar();
    ocupado(false);
    mostrar('entrada');
    aviso(texto);
}

function ocupado(sim, texto = '') {
    for (const botao of document.querySelectorAll('#entrada button')) botao.disabled = sim;
    aviso(texto);
}

const MENSAGENS_ERRO = {
    'peer-unavailable': 'Não encontrei essa sala. Confirma o código, ou pede um novo.',
    'browser-incompatible': 'Este browser não permite jogar online. Experimenta outro.'
};

function abrirPeer(id, aoAbrir, aoErro) {
    const este = peer = new Peer(id, window.PEER_OPCOES || {});
    este.on('open', () => { if (este === peer) aoAbrir(este); });
    este.on('error', erro => {
        if (este !== peer || aoErro?.(erro)) return;
        if (ligacao?.open) return; // já a jogar: o servidor deixou de fazer falta
        voltarAoInicio(MENSAGENS_ERRO[erro.type] || 'Não consegui ligar ao servidor. Verifica a internet e tenta outra vez.');
    });
    // O servidor pode cair enquanto se espera por alguém.
    este.on('disconnected', () => { if (este === peer && !ligacao && !este.destroyed) este.reconnect(); });
}

function criarSala(tentativas = 3) {
    desligar();
    anfitriao = true;
    eu = { nome: meuNome() };
    ocupado(true, 'A criar a sala…');
    const codigo = novoCodigo();
    abrirPeer(PREFIXO + codigo, este => {
        ocupado(false);
        $('codigo').textContent = codigo;
        const link = new URL(window.location.href);
        link.search = `?sala=${codigo}`;
        link.hash = '';
        $('link').value = link.href;
        mostrar('espera');
        este.on('connection', nova => {
            if (ligacao) { // só cabem dois
                nova.on('open', () => { nova.send({ tipo: 'cheia' }); setTimeout(() => nova.close(), 500); });
                return;
            }
            usarLigacao(nova);
        });
    }, erro => {
        if (erro.type !== 'unavailable-id' || tentativas <= 1) return false;
        criarSala(tentativas - 1);
        return true;
    });
}

function entrarNaSala() {
    const codigo = limparCodigo($('sala').value);
    if (codigo.length !== TAMANHO_CODIGO) return aviso(`O código tem ${TAMANHO_CODIGO} letras ou números.`);
    desligar();
    anfitriao = false;
    eu = { nome: meuNome() };
    ocupado(true, 'A entrar na sala…');
    abrirPeer(undefined, este => usarLigacao(este.connect(PREFIXO + codigo, { reliable: true, serialization: 'json' })));
}

function usarLigacao(nova) {
    ligacao = nova;
    const atual = () => nova === ligacao;
    limite = setTimeout(() => {
        if (!atual() || adversario) return;
        if (!anfitriao) return voltarAoInicio('Não consegui ligar-me ao teu adversário. Algumas redes, como as de escolas e empresas, bloqueiam estas ligações.');
        ligacao = null; // a sala continua aberta para outra tentativa
        nova.close();
    }, TEMPO_LIGACAO);
    nova.on('open', () => { if (atual()) nova.send({ tipo: 'ola', nome: eu.nome }); });
    nova.on('data', dados => { if (atual()) receber(dados); });
    nova.on('close', () => { if (atual()) adversarioSaiu(); });
    nova.on('error', () => { if (atual()) adversarioSaiu(); });
}

function enviar(dados) {
    if (ligacao?.open) ligacao.send(dados);
}

// ---------- mensagens do adversário ----------
const inteiro = (valor, min, max) => Number.isInteger(valor) && valor >= min && valor <= max;

function resultadoValido(r) {
    return r && Number.isFinite(r.time) && r.time > 0 && inteiro(r.attempts, TOTAL_RONDAS, 1e6) && inteiro(r.correct, 0, TOTAL_RONDAS);
}

function receber(dados) {
    if (!dados || typeof dados !== 'object') return;
    ultimoSinal = Date.now();
    if (dados.tipo === 'cheia') return voltarAoInicio('Essa sala já tem dois jogadores.');
    if (dados.tipo === 'ola' && !adversario) return comecarSala(dados.nome);
    if (!adversario) return;
    if (dados.tipo === 'sair') adversarioSaiu();
    if (dados.tipo === 'pronto') {
        adversario.pronto = true;
        prepararJogo();
    }
    if (dados.tipo === 'comecar' && !anfitriao) contar();
    if (dados.tipo === 'progresso' && inteiro(dados.ronda, 1, TOTAL_RONDAS) && inteiro(dados.erros, 0, 1e6)) {
        Object.assign(adversario, { ronda: dados.ronda, erros: dados.erros });
        mostrarAdversario();
    }
    if (dados.tipo === 'fim' && resultadoValido(dados.resultado) && !adversario.resultado) {
        const { time, attempts, correct } = dados.resultado;
        adversario.resultado = { time, attempts, correct, accuracy: precisao(correct, attempts) };
        mostrarAdversario();
        if (eu.resultado) mostrarResultados();
    }
}

function comecarSala(nome) {
    adversario = { nome: String(nome ?? '').trim().slice(0, 12) || 'Adversário' };
    clearTimeout(limite);
    ocupado(false);
    $('eu-nome').textContent = eu.nome;
    for (const el of document.querySelectorAll('[data-adversario]')) el.textContent = adversario.nome;
    pulso = setInterval(() => {
        enviar({ tipo: 'pulso' });
        if (Date.now() - ultimoSinal > SEM_RESPOSTA) adversarioSaiu();
    }, 2000);
    marcarPronto();
}

function adversarioSaiu() {
    if (!adversario) { // ainda nem tinha entrado
        if (anfitriao) ligacao = null;
        else voltarAoInicio('A ligação falhou. Tenta outra vez.');
        return;
    }
    const nome = adversario.nome;
    if (eu.resultado && adversario.resultado) { // o jogo já tinha acabado
        desligar();
        $('desforra').disabled = true;
        $('estado-desforra').textContent = `${nome} saiu.`;
        return;
    }
    voltarAoInicio(`${nome} saiu do jogo.`);
}

// ---------- jogo ----------
const jogador = new Jogador($('jogo'), TECLAS.jogador1, resultado => {
    eu.resultado = resultado;
    enviar({ tipo: 'fim', resultado });
    mostrarResultados();
});
jogador.aoMudar = () => enviar({ tipo: 'progresso', ronda: jogador.ronda, erros: jogador.tentativas - jogador.certas });

function marcarPronto() {
    carregarImagens().then(() => {
        if (!adversario) return;
        eu.pronto = true;
        enviar({ tipo: 'pronto' });
        prepararJogo();
    });
}

// Quem criou a sala dá a partida, quando os dois estiverem prontos.
function prepararJogo() {
    if (!anfitriao || !eu.pronto || !adversario.pronto) return;
    enviar({ tipo: 'comecar' });
    contar();
}

function contar() {
    eu.pronto = adversario.pronto = false;
    eu.resultado = adversario.resultado = null;
    adversario.ronda = 1;
    adversario.erros = 0;
    jogador.preparar();
    mostrarAdversario();
    mostrar('jogo');
    let restante = CONTAGEM;
    jogador.estado('waiting', `Começa em ${restante}`);
    clearInterval(contagem);
    contagem = setInterval(() => {
        restante--;
        if (restante > 0) return jogador.estado('waiting', `Começa em ${restante}`);
        clearInterval(contagem);
        jogador.comecar();
    }, 1000);
}

function mostrarAdversario() {
    const { ronda, erros, resultado } = adversario;
    const texto = resultado ? 'Terminou' : `Ronda ${ronda}/${TOTAL_RONDAS}, ${erros === 1 ? '1 erro' : `${erros} erros`}`;
    $('adversario-progresso').value = resultado ? TOTAL_RONDAS : ronda - 1;
    $('adversario-texto').textContent = texto;
    if (eu.resultado && !resultado) $('espera-adversario').textContent = `${adversario.nome} ainda está a jogar. ${texto}.`;
}

function preencher(painel, r) {
    painel.querySelector('[data-tempo]').textContent = r ? formatarTempo(r.time) : '…';
    painel.querySelector('[data-precisao]').textContent = r ? `${r.accuracy}%` : '…';
    painel.querySelector('[data-erros]').textContent = r ? r.attempts - r.correct : '…';
}

function mostrarResultados() {
    const terminado = Boolean(adversario.resultado);
    preencher($('meu-resultado'), eu.resultado);
    preencher($('resultado-adversario'), adversario.resultado);
    let ganhei = false;
    if (terminado) {
        // A mesma ordem nos dois lados, para darem sempre o mesmo vencedor.
        const ordem = anfitriao ? [eu.resultado, adversario.resultado] : [adversario.resultado, eu.resultado];
        ganhei = (vencedor(...ordem) === 1) === anfitriao;
    }
    $('titulo-resultados').textContent = !terminado ? 'Terminaste!' : ganhei ? 'Vitória!' : `${adversario.nome} venceu`;
    $('emblema').className = `icon i-${!terminado ? 'ampulheta' : ganhei ? 'louro' : 'partido'}`;
    $('meu-resultado').classList.toggle('winner', terminado && ganhei);
    $('resultado-adversario').classList.toggle('winner', terminado && !ganhei);
    $('espera-adversario').hidden = terminado;
    $('desforra').disabled = !terminado;
    $('estado-desforra').textContent = '';
    mostrarAdversario();
    if ($('resultados').hidden) {
        mostrar('resultados');
        $('titulo-resultados').focus();
    }
}

// ---------- botões ----------
function sair() {
    window.location.href = 'play.html';
}

$('criar').addEventListener('click', () => criarSala());
$('entrar').addEventListener('submit', event => { event.preventDefault(); entrarNaSala(); });
$('sala').addEventListener('input', event => { event.target.value = limparCodigo(event.target.value); });
$('cancelar').addEventListener('click', () => voltarAoInicio());
$('desforra').addEventListener('click', () => {
    $('desforra').disabled = true;
    $('estado-desforra').textContent = `À espera de ${adversario.nome}…`;
    marcarPronto();
});
$('copiar').addEventListener('click', async () => {
    try {
        await navigator.clipboard.writeText($('link').value);
        $('copiado').textContent = 'Link copiado. Envia-o ao teu amigo.';
    } catch {
        $('link').select();
        $('copiado').textContent = 'Copia o link que está selecionado.';
    }
});
window.addEventListener('pagehide', () => { enviar({ tipo: 'sair' }); desligar(); });
// Ao voltar atrás, o browser pode mostrar a página como ficou.
window.addEventListener('pageshow', event => { if (event.persisted) voltarAoInicio(); });
ligarTeclado([jogador], sair);

$('nome').value = lerTexto('onlineName') || '';
const convite = limparCodigo(new URLSearchParams(window.location.search).get('sala') || '');
if (convite) {
    $('sala').value = convite;
    aviso('Tens um convite. Escreve o teu nome e carrega em Entrar.');
}
$('nome').focus();
