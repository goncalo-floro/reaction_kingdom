// Classificação em direto: uma linha por jogador, que sobe e desce durante a partida.

/**
 * Quem terminou vem primeiro, pelo menor tempo. Depois, quem vai mais à frente;
 * na mesma ronda, quem lá chegou antes. Quem saiu fica no fim.
 */
function ordenar(jogadores) {
    const terminou = j => Number.isFinite(j.tempo);
    return [...jogadores].sort((a, b) =>
        (terminou(b) - terminou(a))
        || (terminou(a) ? a.tempo - b.tempo : 0)
        || (Boolean(a.saiu) - Boolean(b.saiu))
        || (b.ronda - a.ronda)
        || (a.chegou - b.chegou)
        || (a.erros - b.erros));
}

class Quadro {
    constructor(lista) {
        this.lista = lista;
        this.linhas = new Map();
        this.lugares = new Map();
    }

    limpar() {
        this.linhas.clear();
        this.lugares.clear();
        this.lista.replaceChildren();
    }

    criarLinha() {
        const linha = elemento('li');
        const partes = {
            lugar: elemento('span', 'place'),
            nome: elemento('strong', 'who'),
            barra: elemento('progress'),
            texto: elemento('span', 'where'),
            erros: elemento('span', 'errors')
        };
        partes.nome.translate = false;
        partes.barra.max = TOTAL_RONDAS;
        linha.append(...Object.values(partes));
        return { linha, partes };
    }

    mostrar(jogadores, meuId) {
        const ordem = ordenar(jogadores);
        const antes = new Map([...this.linhas].map(([id, { linha }]) => [id, linha.getBoundingClientRect()]));
        for (const id of this.linhas.keys()) {
            if (!ordem.some(j => j.id === id)) {
                this.linhas.get(id).linha.remove();
                this.linhas.delete(id);
                this.lugares.delete(id);
            }
        }
        ordem.forEach((j, i) => {
            if (!this.linhas.has(j.id)) this.linhas.set(j.id, this.criarLinha());
            const { linha, partes } = this.linhas.get(j.id);
            const acabou = Number.isFinite(j.tempo);
            linha.classList.toggle('me', j.id === meuId);
            linha.classList.toggle('done', acabou);
            linha.classList.toggle('gone', Boolean(j.saiu) && !acabou);
            partes.lugar.textContent = tr('{lugar}.º', { lugar: i + 1 });
            partes.nome.textContent = j.nome;
            partes.barra.value = acabou ? TOTAL_RONDAS : j.ronda - 1;
            partes.barra.setAttribute('aria-label', tr('Progresso de {nome}', { nome: j.nome }));
            partes.texto.textContent = acabou ? formatarTempo(j.tempo) : j.saiu ? tr('Saiu') : `${j.ronda}/${TOTAL_RONDAS}`;
            partes.erros.textContent = tr('{n} erro|{n} erros', { n: j.erros });
            if (this.lista.children[i] !== linha) this.lista.insertBefore(linha, this.lista.children[i] || null);
        });
        this.animar(ordem, antes);
    }

    // Cada linha desliza do sítio onde estava para o novo; verde se subiu, vermelho se desceu.
    animar(ordem, antes) {
        const parado = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        ordem.forEach((j, i) => {
            const { linha } = this.linhas.get(j.id);
            const lugar = this.lugares.get(j.id);
            this.lugares.set(j.id, i);
            if (lugar === undefined || lugar === i || parado) return;
            const de = antes.get(j.id);
            const para = linha.getBoundingClientRect();
            const cor = i < lugar ? '#3f9b57' : '#b8483f';
            linha.animate([
                { transform: `translate(${de.left - para.left}px, ${de.top - para.top}px)`, backgroundColor: cor },
                { transform: 'none', backgroundColor: cor, offset: 0.6 },
                { transform: 'none' }
            ], { duration: 600, easing: 'ease-out' });
        });
    }
}

if (typeof module !== 'undefined') module.exports = { ordenar };
