// Reserva da fila do rank, para quando o servidor do PeerJS falha. O Trystero apresenta os browsers através
// de vários servidores públicos ao mesmo tempo, por isso continua a funcionar se um deles cair. A biblioteca só
// é descarregada quando faz falta. Para experimentar só a reserva: ranked.html?reserva
const SO_RESERVA = typeof location !== 'undefined' && new URLSearchParams(location.search).has('reserva');

/** Imita uma ligação do PeerJS, para a Ligacao funcionar da mesma forma nas duas. */
class ConexaoReserva {
    constructor(enviar) {
        this.open = true;
        this.enviar = enviar;
        this.ouvintes = {};
    }

    on(evento, funcao) {
        (this.ouvintes[evento] ||= []).push(funcao);
        if (evento === 'open') queueMicrotask(funcao); // já vem aberta
    }

    emitir(evento, dados) {
        if (evento === 'close') this.open = false;
        for (const funcao of this.ouvintes[evento] || []) funcao(dados);
    }

    send(dados) {
        if (this.open) this.enviar(dados);
    }

    close() {
        this.send({ tipo: 'fechar' });
        this.open = false;
    }
}

class Reserva {
    static saida = Promise.resolve(); // não se pode voltar a entrar antes de acabar de sair

    constructor(aoLigar) {
        this.aoLigar = aoLigar;
        this.conexoes = new Map();
        this.fechada = false;
    }

    async entrar() {
        const [{ joinRoom, setRelayConnectivity }] = await Promise.all([import('./vendor/trystero.min.js'), Reserva.saida]);
        if (this.fechada) return;
        this.ligarServidores = setRelayConnectivity;
        setRelayConnectivity('auto');
        this.sala = joinRoom({ appId: 'reaction-kingdom', identity: 'none', ...window.RESERVA_OPCOES }, 'fila');
        const mensagens = this.sala.makeAction('msg');
        const conexao = id => {
            if (!this.conexoes.has(id)) {
                const nova = new ConexaoReserva(dados => mensagens.send(dados, { target: id }).catch(() => {}));
                this.conexoes.set(id, nova);
                this.aoLigar(nova);
            }
            return this.conexoes.get(id);
        };
        const caiu = id => {
            this.conexoes.get(id)?.emitir('close');
            this.conexoes.delete(id);
        };
        this.sala.onPeerJoin(({ peerId }) => conexao(peerId));
        this.sala.onPeerLeave(({ peerId }) => caiu(peerId));
        mensagens.onMessage((dados, { peerId }) => {
            if (dados?.tipo === 'fechar') this.conexoes.get(peerId)?.emitir('close');
            else conexao(peerId).emitir('data', dados);
        });
    }

    /** Já há adversário: deixa de se apresentar a mais gente, sem cortar a ligação a ele. */
    deixarDeProcurar() {
        this.ligarServidores?.('offline');
    }

    sair() {
        if (this.fechada) return;
        this.fechada = true;
        const { sala } = this;
        // Deixa sair as últimas mensagens antes de desligar.
        if (sala) Reserva.saida = new Promise(resolve => setTimeout(resolve, 300)).then(() => sala.leave()).catch(() => {});
    }
}
