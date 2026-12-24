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

    let texto = `Primeiro, alguém do teu nível: até ${diferenca} pontos de diferença.`;
    if (todos) texto = 'Agora serve qualquer adversário, com os pontos que tiver.';
    else if (espera >= TEMPO_ALARGAR) texto = `Ninguém tão próximo. Alargámos para ${diferenca} pontos de diferença.`;

    const aSeguir = todos
        ? `Se ninguém aparecer, entra um bot daqui a ${segundos(PROCURA_MAXIMA - espera)} s.`
        : `Alarga daqui a ${segundos(TEMPO_ALARGAR - espera % TEMPO_ALARGAR)} s.`;

    const proximo = outros
        .map(outro => ({ ...outro, falta: faltaParaCombinar({ pontos, espera }, outro) }))
        .filter(outro => outro.falta) // sem os que já podem jogar e os que não chegam a tempo
        .sort((a, b) => a.falta - b.falta)[0];
    const espreita = proximo ? `${proximo.nome}, com ${proximo.pontos} pontos, também está à espera. Se não aparecer ninguém mais próximo, jogam daqui a ${segundos(proximo.falta)} s.` : '';

    return { de, ate, faixa: todos ? 'Todos os jogadores' : `De ${de} a ${ate} pontos`, texto, aSeguir, espreita };
}

class Fila {
    constructor(pontos, saudacao) {
        this.eu = pontos;
        this.saudacao = saudacao;
        this.inicio = Date.now();
        this.ligacoes = new Map(); // ligação -> { lugar, rival, desde }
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
            this.relogio = setInterval(() => this.desafiar(), 400);
            this.ocupar(1);
        });
    }

    cancelar() {
        if (this.acabou) return;
        this.parar();
        destruirPeer(this.peer);
    }

    parar(escolhida) {
        this.acabou = true;
        clearInterval(this.relogio);
        clearInterval(this.revisao);
        clearTimeout(this.limite);
        for (const ligacao of [...this.ligacoes.keys()]) if (ligacao !== escolhida) ligacao.sair();
        this.ligacoes.clear();
    }

    ocupar(lugar) {
        if (this.acabou) return;
        if (lugar > LUGARES_FILA) return this.recomecar();
        const peer = this.peer = criarPeer(`${PREFIXO}fila-${lugar}`);
        const atual = () => peer === this.peer && !this.acabou;
        peer.on('open', () => {
            if (!atual()) return;
            this.lugar = lugar;
            this.verAnteriores();
            this.revisao = setInterval(() => this.verAnteriores(), REVER_LUGARES);
        });
        peer.on('connection', conn => atual() ? this.ligar(conn, null) : conn.close());
        peer.on('disconnected', () => { if (atual() && this.lugar) this.recomecar(); });
        peer.on('error', erro => {
            if (!atual()) return;
            if (erro.type === 'unavailable-id') return this.ocupar(lugar + 1);
            if (erro.type === 'peer-unavailable') { // lugar vazio
                const vazio = Number(/fila-(\d+)/.exec(erro.message)?.[1]);
                for (const [ligacao, o] of this.ligacoes) if (o.lugar === vazio && !o.rival) ligacao.terminar('falhou');
                return;
            }
            this.recomecar();
        });
    }

    /** Perdeu-se o servidor ou não há lugares: tenta outra vez, sem perder o tempo já esperado. */
    recomecar() {
        const antigo = this.peer;
        this.peer = this.lugar = this.trancada = null;
        clearInterval(this.revisao);
        clearTimeout(this.limite);
        for (const ligacao of [...this.ligacoes.keys()]) ligacao.sair();
        this.ligacoes.clear();
        destruirPeer(antigo);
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
        const ola = l => l.enviar({ ...this.saudacao(), espera: this.espera });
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

    /** Desafia o mais próximo em pontos. Só desafia quem se ligou, para não se desafiarem um ao outro. */
    desafiar() {
        if (this.trancada) return;
        const distancia = o => Math.abs(o.rival.pontos - this.eu);
        const [melhor] = [...this.ligacoes].filter(([, o]) => o.lugar && o.rival && this.serve(o)).sort(([, a], [, b]) => distancia(a) - distancia(b));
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
        this.peer.disconnect(); // liberta o lugar; a ligação ao adversário continua
        this.resolver({ ligacao, anfitriao, rival });
    }
}

if (typeof module !== 'undefined') module.exports = { alcance, combinam, faltaParaCombinar, descreverProcura };
