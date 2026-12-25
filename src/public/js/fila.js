// Fila do rank, sem servidor próprio. Quem procura ocupa um lugar com um nome combinado e liga-se a quem
// está nos lugares anteriores. Todos sabem os pontos uns dos outros, e dois jogadores só se defrontam
// quando a diferença cabe na procura de ambos, que vai alargando com o tempo.
const PROCURA_MAXIMA = 60000; // ms até entrar um bot
const ALCANCE_INICIAL = 200; // pontos de diferença
const ALCANCE_EXTRA = 200; // o que se soma...
const TEMPO_ALARGAR = 10000; // ...a cada 10 segundos
const LUGARES_FILA = 10;
const REVER_LUGARES = 5000; // de quanto em quanto tempo se procura gente nova nos lugares anteriores
const TEMPO_DESAFIO = 4000;
const TEMPO_SERVIDOR = 6000; // ms à espera do servidor do PeerJS
const ENTRAR_NA_RESERVA = 15000; // ms sem adversário até procurar também pela reserva

const alcance = espera => Math.min(PONTOS_MAXIMOS, ALCANCE_INICIAL + ALCANCE_EXTRA * Math.floor(espera / TEMPO_ALARGAR));
const combinam = (a, b) => Math.abs(a.pontos - b.pontos) <= Math.min(alcance(a.espera), alcance(b.espera));

/** Milissegundos até dois jogadores se poderem defrontar, ou null se antes disso um deles já está com um bot. */
function faltaParaCombinar(a, b) {
    for (let ms = 0; Math.max(a.espera, b.espera) + ms < PROCURA_MAXIMA; ms += 500) {
        if (combinam({ ...a, espera: a.espera + ms }, { ...b, espera: b.espera + ms })) return ms;
    }
    return null;
}

/** O que se mostra a quem está à procura. outros: [{ nome, pontos, espera }] */
function descreverProcura(pontos, espera, outros = []) {
    const diferenca = alcance(espera);
    const de = Math.max(PONTOS_MINIMOS, pontos - diferenca);
    const ate = Math.min(PONTOS_MAXIMOS, pontos + diferenca);
    const todos = de === PONTOS_MINIMOS && ate === PONTOS_MAXIMOS;
    const segundos = ms => Math.max(1, Math.ceil(ms / 1000));

    let texto = tr('Primeiro, alguém do teu nível: até {d} pontos de diferença.', { d: diferenca });
    if (todos) texto = tr('Agora serve qualquer adversário, com os pontos que tiver.');
    else if (espera >= TEMPO_ALARGAR) texto = tr('Ninguém tão próximo. Alargámos para {d} pontos de diferença.', { d: diferenca });

    const aSeguir = todos
        ? tr('Se ninguém aparecer, entra um bot daqui a {s} s.', { s: segundos(PROCURA_MAXIMA - espera) })
        : tr('Alarga daqui a {s} s.', { s: segundos(TEMPO_ALARGAR - espera % TEMPO_ALARGAR) });

    const proximo = outros
        .map(outro => ({ ...outro, falta: faltaParaCombinar({ pontos, espera }, outro) }))
        .filter(outro => outro.falta) // sem os que já podem jogar e os que não chegam a tempo
        .sort((a, b) => a.falta - b.falta)[0];
    const espreita = proximo ? tr('{nome}, com {pontos} pontos, também está à espera. Se não aparecer ninguém mais próximo, jogam daqui a {s} s.', { nome: proximo.nome, pontos: proximo.pontos, s: segundos(proximo.falta) }) : '';

    return { de, ate, faixa: todos ? tr('Todos os jogadores') : tr('De {de} a {ate} pontos', { de, ate }), texto, aSeguir, espreita };
}

class Fila {
    constructor(pontos, saudacao) {
        this.eu = pontos;
        this.saudacao = saudacao;
        this.inicio = Date.now();
        this.id = Math.random().toString(36).slice(2);
        this.ligacoes = new Map(); // ligação -> { lugar, id, rival, desde }
        this.semServidor = false; // o PeerJS não responde
        this.trancada = null; // a ligação com quem estou a combinar a partida
        this.acabou = false;
    }

    get espera() { return Date.now() - this.inicio; }
    get outros() {
        return [...this.ligacoes.values()].filter(o => o.rival).map(o => ({ ...o.rival, espera: Date.now() - o.desde }));
    }

    /** Devolve { ligacao, anfitriao, rival } quando houver adversário. */
    procurar() {
        return new Promise(resolve => {
            this.resolver = resolve;
            this.relogio = setInterval(() => {
                if (this.espera >= ENTRAR_NA_RESERVA) this.usarReserva();
                this.desafiar();
            }, 400);
            if (SO_RESERVA) this.usarReserva();
            else this.ocupar(1);
        });
    }

    cancelar() {
        if (this.acabou) return;
        this.parar();
        this.largar();
    }

    /** Desliga tudo, incluindo a ligação ao adversário. */
    largar() {
        destruirPeer(this.peer);
        this.reserva?.sair();
    }

    /** Procura também pela reserva. Quem está nas duas aparece uma vez em cada, mas só joga uma. */
    usarReserva() {
        if (this.reserva || this.acabou) return;
        this.reserva = new Reserva(conn => this.acabou ? conn.close() : this.ligar(conn, 'reserva'));
        this.reserva.entrar().catch(() => {}); // sem reserva, fica o PeerJS ou o bot
    }

    parar(escolhida) {
        this.acabou = true;
        clearInterval(this.relogio);
        clearInterval(this.revisao);
        clearTimeout(this.limite);
        clearTimeout(this.limiteServidor);
        for (const ligacao of [...this.ligacoes.keys()]) if (ligacao !== escolhida) ligacao.sair();
        this.ligacoes.clear();
    }

    ocupar(lugar) {
        if (this.acabou) return;
        clearTimeout(this.limiteServidor);
        if (lugar > LUGARES_FILA) return this.recomecar();
        const peer = this.peer = criarPeer(`${PREFIXO}fila-${lugar}`);
        const atual = () => peer === this.peer && !this.acabou;
        this.limiteServidor = setTimeout(() => { if (atual()) this.falhouServidor(); }, TEMPO_SERVIDOR);
        peer.on('open', () => {
            if (!atual()) return;
            clearTimeout(this.limiteServidor);
            this.semServidor = false;
            this.lugar = lugar;
            this.verAnteriores();
            this.revisao = setInterval(() => this.verAnteriores(), REVER_LUGARES);
        });
        peer.on('connection', conn => atual() ? this.ligar(conn, null) : conn.close());
        peer.on('disconnected', () => { if (atual() && this.lugar) this.falhouServidor(); });
        peer.on('error', erro => {
            if (!atual()) return;
            if (erro.type === 'unavailable-id') return this.ocupar(lugar + 1);
            if (erro.type === 'peer-unavailable') { // lugar vazio
                const vazio = Number(/fila-(\d+)/.exec(erro.message)?.[1]);
                for (const [ligacao, o] of this.ligacoes) if (o.lugar === vazio && !o.rival) ligacao.terminar('falhou');
                return;
            }
            this.falhouServidor();
        });
    }

    falhouServidor() {
        this.semServidor = true;
        this.recomecar();
    }

    /** Sem servidor ou sem lugares: vai para a reserva e continua a tentar, sem perder o tempo já esperado. */
    recomecar() {
        const antigo = this.peer;
        this.peer = this.lugar = null;
        clearInterval(this.revisao);
        clearTimeout(this.limiteServidor);
        for (const [ligacao, o] of [...this.ligacoes]) {
            if (o.lugar === 'reserva') continue;
            this.ligacoes.delete(ligacao);
            if (this.trancada === ligacao) this.destrancar();
            ligacao.sair();
        }
        destruirPeer(antigo);
        this.usarReserva();
        setTimeout(() => this.ocupar(1), 3000);
    }

    verAnteriores() {
        const ligados = new Set([...this.ligacoes.values()].map(o => o.lugar));
        for (let lugar = 1; lugar < this.lugar; lugar++) {
            if (ligados.has(lugar)) continue;
            const conn = this.peer.connect(`${PREFIXO}fila-${lugar}`, { reliable: true, serialization: 'json' });
            if (conn) this.ligar(conn, lugar);
        }
    }

    ligar(conn, lugar) {
        const ola = l => l.enviar({ ...this.saudacao(), id: this.id, espera: this.espera });
        const ligacao = new Ligacao(conn, {
            aoAbrir: ola,
            aoReceber: (dados, l) => this.acabou ? l.aoMensagem?.(dados) : this.receber(dados, l),
            aoFechar: (motivo, l) => {
                this.ligacoes.delete(l);
                if (this.trancada === l) this.destrancar();
                l.aoPerder?.(motivo);
            }
        });
        this.ligacoes.set(ligacao, { lugar });
    }

    receber(dados, ligacao) {
        const outro = this.ligacoes.get(ligacao);
        if (!outro) return;
        if (dados.tipo === 'ola') {
            outro.id = String(dados.id).slice(0, 20);
            outro.rival = rivalDe(dados);
            outro.desde = Date.now() - (inteiro(dados.espera, 0, PROCURA_MAXIMA) ? dados.espera : 0);
        }
        if (dados.tipo === 'desafio' && outro.rival) {
            if (this.trancada || !this.serve(outro, 1500)) return ligacao.enviar({ tipo: 'ocupado' });
            ligacao.enviar({ tipo: 'aceite' });
            this.concluir(ligacao, outro, true);
        }
        if (this.trancada !== ligacao) return;
        if (dados.tipo === 'aceite') this.concluir(ligacao, outro, false);
        if (dados.tipo === 'ocupado') this.destrancar();
    }

    /** folga: os relógios dos dois lados nunca batem certo ao milissegundo. */
    serve({ rival, desde }, folga = 0) {
        return combinam({ pontos: this.eu, espera: this.espera + folga }, { pontos: rival.pontos, espera: Date.now() - desde + folga });
    }

    /** Desafia o mais próximo em pontos. Só um dos dois desafia, para não o fazerem ao mesmo tempo. */
    desafiar() {
        if (this.trancada) return;
        const distancia = o => Math.abs(o.rival.pontos - this.eu);
        const [melhor] = [...this.ligacoes].filter(([, o]) => o.rival && this.id > o.id && this.serve(o)).sort(([, a], [, b]) => distancia(a) - distancia(b));
        if (!melhor) return;
        const [ligacao] = melhor;
        this.trancada = ligacao;
        this.limite = setTimeout(() => ligacao.terminar('falhou'), TEMPO_DESAFIO);
        ligacao.enviar({ tipo: 'desafio' });
    }

    destrancar() {
        clearTimeout(this.limite);
        this.trancada = null;
    }

    concluir(ligacao, { rival }, anfitriao) {
        this.parar(ligacao);
        this.peer?.disconnect(); // liberta o lugar; a ligação ao adversário continua
        this.reserva?.deixarDeProcurar();
        this.resolver({ ligacao, anfitriao, rival });
    }
}

if (typeof module !== 'undefined') module.exports = { alcance, combinam, faltaParaCombinar, descreverProcura };
