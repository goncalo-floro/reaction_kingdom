const MAX_RECORDES = 5;
const ecraJogo = document.getElementById('jogo');
const ecraResultados = document.getElementById('resultados');

function sair() {
    window.location.href = 'play.html';
}

const jogador = new Jogador(ecraJogo, TECLAS.jogador1, resultado => {
    document.getElementById('tempo-final').textContent = resultado.timeString;
    document.getElementById('precisao').textContent = `${resultado.accuracy}%`;
    document.getElementById('tentativas').textContent = resultado.attempts;
    mostrarRecordes(resultado);
    ecraJogo.hidden = true;
    ecraResultados.hidden = false;
    document.getElementById('titulo-resultados').focus();
});

// Os melhores tempos ficam só neste browser.
function mostrarRecordes(resultado) {
    const guardados = ler('singlePlayerBest');
    const anteriores = (Array.isArray(guardados) ? guardados : []).filter(r => r && Number.isFinite(r.time) && Number.isFinite(r.errors));
    const novo = { time: resultado.time, errors: resultado.attempts - resultado.correct };
    const melhores = [...anteriores, novo].sort((a, b) => a.time - b.time).slice(0, MAX_RECORDES);
    guardar('singlePlayerBest', melhores);
    document.getElementById('titulo-resultados').textContent = melhores[0] === novo ? tr('Novo recorde!') : tr('Resultados');
    document.getElementById('recordes').replaceChildren(...melhores.map(r => {
        const linha = elemento('li', r === novo ? 'current' : '');
        linha.append(elemento('strong', '', formatarTempo(r.time)), elemento('span', '', tr('{n} erro|{n} erros', { n: r.errors })));
        return linha;
    }));
}

function jogar() {
    ecraResultados.hidden = true;
    ecraJogo.hidden = false;
    jogador.comecar();
}

document.getElementById('jogar-novamente').addEventListener('click', jogar);
ligarTeclado([jogador], sair);
carregarImagens().then(jogar);
