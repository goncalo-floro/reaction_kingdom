// Música de fundo e o botão que a liga e desliga. A escolha fica guardada.
(function () {
    const PAGINAS_DE_JOGO = ['singleplayer', 'splitscreen-setup', 'splitscreen', 'splitscreen-results'];
    // Funciona com e sem .html no endereço (o Netlify pode tirá-lo).
    const pagina = window.location.pathname.split('/').pop().replace(/\.html$/, '');
    const faixa = PAGINAS_DE_JOGO.includes(pagina) ? 'game' : 'lobby';

    const sessao = {
        ler(chave) { try { return sessionStorage.getItem(chave); } catch { return null; } },
        guardar(chave, valor) { try { sessionStorage.setItem(chave, valor); } catch { /* sem armazenamento */ } }
    };
    let ligada = true;
    try { ligada = localStorage.getItem('music') !== 'off'; } catch { /* sem armazenamento */ }

    const audio = new Audio(`assets/music/${faixa}.mp3`);
    audio.loop = true;
    audio.volume = 0.5;
    audio.preload = ligada ? 'auto' : 'none';

    // Continua onde ia ao mudar de página, em vez de recomeçar.
    const posicao = Number(sessao.ler(`music-${faixa}`));
    if (posicao) audio.addEventListener('loadedmetadata', () => { audio.currentTime = posicao % audio.duration; }, { once: true });
    window.addEventListener('pagehide', () => sessao.guardar(`music-${faixa}`, audio.currentTime));

    const botao = document.querySelector('[data-music]');
    const ICONE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/><path class="on" d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11"/><path class="off" d="M16.5 9.5l5 5M21.5 9.5l-5 5"/></svg>';
    function mostrar() {
        botao.setAttribute('aria-pressed', String(ligada));
        botao.setAttribute('aria-label', 'Música');
        botao.title = ligada ? 'Desligar a música' : 'Ligar a música';
    }

    // Os browsers só deixam tocar depois de a pessoa interagir com a página.
    const EVENTOS = ['pointerdown', 'keydown'];
    const aoInteragir = event => { if (!event.target.closest?.('[data-music]')) tocar(); };
    const largar = () => EVENTOS.forEach(e => document.removeEventListener(e, aoInteragir));
    function tocar() {
        if (ligada) audio.play().then(largar, () => { /* ainda bloqueado: tenta na próxima interação */ });
    }

    botao.innerHTML = ICONE;
    botao.addEventListener('click', () => {
        ligada = !ligada;
        try { localStorage.setItem('music', ligada ? 'on' : 'off'); } catch { /* sem armazenamento */ }
        if (ligada) tocar(); else { audio.pause(); largar(); }
        mostrar();
    });
    EVENTOS.forEach(e => document.addEventListener(e, aoInteragir));
    mostrar();
    tocar();
})();
