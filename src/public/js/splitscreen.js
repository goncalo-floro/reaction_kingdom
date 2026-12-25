const ESPERA_RESULTADOS = 5000; // ms

function sair() {
    window.location.href = 'play.html';
}

const jogadores = [1, 2].map(n => {
    const painel = document.getElementById(`player${n}`);
    const nome = lerTexto(`player${n}Name`) || tr(`Jogador ${n}`);
    painel.querySelector('[data-nome]').textContent = nome;
    return new Jogador(painel, TECLAS[`jogador${n}`], resultado => {
        guardar(`player${n}Results`, { name: nome, ...resultado });
        if (jogadores.every(j => !j.ativo)) {
            document.getElementById('fim').hidden = false;
            setTimeout(verResultados, ESPERA_RESULTADOS);
        }
    });
});

function verResultados() {
    window.location.href = 'splitscreen-results.html';
}

document.getElementById('ver-resultados').addEventListener('click', verResultados);
ligarTeclado(jogadores, sair);
carregarImagens().then(() => jogadores.forEach(j => j.comecar()));
