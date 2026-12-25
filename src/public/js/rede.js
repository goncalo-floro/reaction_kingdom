// Ligações diretas entre browsers (WebRTC, com PeerJS), usadas pelas salas e pelo rank.
// O servidor público do PeerJS só ajuda os browsers a encontrarem-se.
const PREFIXO = 'reaction-kingdom-';
const TEMPO_LIGACAO = 20000; // ms até desistir de uma ligação que não abre
const INTERVALO_PULSO = 2000;
const SEM_RESPOSTA = 12000; // ms sem sinais do outro lado até o dar como desligado
const TAMANHO_NOME = 12;

function criarPeer(id) {
    return new Peer(id, window.PEER_OPCOES || {});
}

// Deixa sair as últimas mensagens antes de desligar.
function destruirPeer(peer) {
    if (peer) setTimeout(() => peer.destroy(), 300);
}

const inteiro = (valor, min, max) => Number.isInteger(valor) && valor >= min && valor <= max;
const limparNome = (nome, reserva) => String(nome ?? '').trim().slice(0, TAMANHO_NOME) || reserva;

function lerMeuNome(campo) {
    const nome = limparNome(campo.value, tr('Jogador'));
    guardarTexto('onlineName', nome);
    return nome;
}

/** Uma ligação a outro jogador. aoFechar recebe 'sair', 'perdida' ou 'falhou' (nunca abriu), uma só vez. */
class Ligacao {
    constructor(conn, { aoAbrir, aoReceber, aoFechar, tempo = TEMPO_LIGACAO }) {
        this.conn = conn;
        this.aoFechar = aoFechar;
        this.fechada = false;
        this.limite = setTimeout(() => this.terminar('falhou'), tempo);
        const abrir = () => {
            if (this.fechada) return;
            clearTimeout(this.limite);
            this.sinal = Date.now();
            this.pulso = setInterval(() => {
                this.enviar({ tipo: 'pulso' });
                if (Date.now() - this.sinal > SEM_RESPOSTA) this.terminar('perdida');
            }, INTERVALO_PULSO);
            aoAbrir?.(this);
        };
        conn.on('open', abrir);
        conn.on('data', dados => {
            if (this.fechada || !dados || typeof dados !== 'object') return;
            this.sinal = Date.now();
            if (dados.tipo === 'sair') return this.terminar('sair');
            if (dados.tipo !== 'pulso') aoReceber(dados, this);
        });
        const caiu = () => this.terminar(this.pulso ? 'perdida' : 'falhou');
        conn.on('close', caiu);
        conn.on('error', caiu);
    }

    enviar(dados) {
        if (!this.fechada && this.conn.open) this.conn.send(dados);
    }

    parar() {
        this.fechada = true;
        clearTimeout(this.limite);
        clearInterval(this.pulso);
        setTimeout(() => this.conn.close(), 300);
    }

    terminar(motivo) {
        if (this.fechada) return;
        this.parar();
        this.aoFechar?.(motivo, this);
    }

    /** Sair por vontade própria: avisa o outro lado. */
    sair() {
        if (this.fechada) return;
        this.enviar({ tipo: 'sair' });
        this.parar();
    }
}
