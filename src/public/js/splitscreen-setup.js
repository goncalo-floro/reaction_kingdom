const campos = [1, 2].map(n => document.getElementById(`player${n}`));

campos.forEach((campo, i) => {
    campo.value = lerTexto(`player${i + 1}Name`) || campo.placeholder;
});

document.getElementById('setup').addEventListener('submit', event => {
    event.preventDefault();
    campos.forEach((campo, i) => guardarTexto(`player${i + 1}Name`, campo.value.trim() || campo.placeholder));
    window.location.href = 'splitscreen.html';
});

document.addEventListener('keydown', event => {
    if (event.key === 'Escape') window.location.href = 'play.html';
});

campos[0].focus();
campos[0].select();
