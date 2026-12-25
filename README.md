# Reaction Kingdom

Aparecem duas personagens. Qual é a resposta certa? Dez rondas, duas regras e um relógio que não para.

### [▶ Jogar](https://reaction-kingdom.netlify.app)

Joga-se no browser, no computador ou no telemóvel, sem instalar nada. Aparece na tua língua: português, inglês, espanhol, francês ou alemão.

## Como se joga

1. **Uma das personagens tem a sua cor original?** É ela a resposta.
2. **Nenhuma tem?** A resposta é a que não aparece, nem em forma nem em cor.

Se errares, ficas 3 segundos à espera. As [instruções](https://reaction-kingdom.netlify.app/instructions) têm exemplos com imagens.

## Modos

| | |
|---|---|
| **Single Player** | Contra o relógio, com os teus 5 melhores tempos guardados |
| **Split Screen** | Dois jogadores no mesmo teclado |
| **Salas online** | Até 8 amigos, com um código ou um link |
| **Rank** | Um contra um, com pontos como no xadrez. Aos 1000 és Grandmaster |

<details>
<summary><b>Teclas</b></summary>

| Personagem | Jogador 1 | Jogador 2 |
|---|---|---|
| Rei | A | ← |
| Princesa | S | ↑ |
| Bruxa | D | → |
| Lobo | W | ↓ |
| Aldeão | Espaço | Enter |

</details>

<details>
<summary><b>Como funciona o rank</b></summary>

- Todos começam com 0 pontos, e o máximo é 1000.
- A procura começa por quem está a menos de 200 pontos de ti e alarga mais 200 a cada 10 segundos.
- Se ninguém aparecer num minuto, jogas contra um bot.
- O Grandmaster só desce depois de perder 3 vezes seguidas.
- Os pontos ficam guardados só no teu browser.

</details>

<details>
<summary><b>Correr no computador</b></summary>

É HTML, CSS e JavaScript, sem nada para compilar. Abre `src/public/index.html` no browser, ou usa o Docker:

```bash
docker compose up -d
```

Fica em http://localhost:5500. Para correr os testes: `npm test`.

</details>

<details>
<summary><b>Como funciona o código</b></summary>

- `js/game.js` tem as regras e o motor. Cada página tem o seu ficheiro em `js/`.
- As traduções estão em `js/textos.js`.
- **Online:** os browsers ligam-se diretamente, por WebRTC. O servidor gratuito do [PeerJS](https://peerjs.com) só os apresenta. No rank há uma reserva, o [Trystero](https://github.com/dmotz/trystero), que podes experimentar sozinha em `ranked.html?reserva`.
- Algumas redes, como as de escolas e empresas, bloqueiam estas ligações.
- Para usar um servidor teu, define `window.PEER_OPCOES` com as [opções do PeerJS](https://peerjs.com/docs/#peer-options).
- `tests/browser.py` joga em Chrome, Firefox e Safari. A tarefa **A sério**, nas Actions, junta dois computadores numa sala do site verdadeiro.

</details>

## Créditos

Ícones de [game-icons.net](https://game-icons.net) (Lorc, Delapouite e outros), [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). PeerJS e Trystero, com licença MIT. Letras Cinzel e Alegreya, com licença SIL OFL.
