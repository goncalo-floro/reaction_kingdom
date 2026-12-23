const resultados = [ler('player1Results'), ler('player2Results')];

function jogarNovamente() {
    window.location.href = 'splitscreen.html';
}
function irParaMenu() {
    window.location.href = 'play.html';
}

if (resultados.every(r => r && Number.isFinite(r.time) && Number.isFinite(r.correct))) {
    const ganhou = vencedor(...resultados);
    document.getElementById('vencedor').textContent = resultados[ganhou - 1].name;
    resultados.forEach((r, i) => {
        const painel = document.getElementById(`player${i + 1}`);
        painel.classList.toggle('winner', i + 1 === ganhou);
        painel.querySelector('[data-nome]').textContent = r.name;
        painel.querySelector('[data-tempo]').textContent = formatarTempo(r.time);
        painel.querySelector('[data-precisao]').textContent = `${r.accuracy}%`;
        painel.querySelector('[data-erros]').textContent = r.attempts - r.correct;
    });
} else {
    irParaMenu();
}

document.getElementById('jogar-novamente').addEventListener('click', jogarNovamente);
document.addEventListener('keydown', event => {
    if (event.key === 'Escape') return irParaMenu();
    if (event.repeat || !['Enter', ' '].includes(event.key) || event.target.closest('a, button')) return;
    event.preventDefault();
    jogarNovamente();
});
