# Reaction Kingdom

Jogo medieval de reflexos e raciocínio rápido. O objetivo é responder corretamente a cada ronda no menor tempo possível.

**Joga em https://reaction-kingdom.netlify.app**

## Modos de jogo

- **Single Player:** 10 rondas contra o relógio. Os teus 5 melhores tempos ficam guardados no browser.
- **Split Screen:** dois jogadores no mesmo computador, cada um com as suas teclas.
- **Salas online:** até 8 amigos, com um código ou um link, e a classificação a mudar em direto.
- **Rank:** um contra um com alguém do teu nível. A procura começa em 200 pontos de diferença e alarga mais 200 a cada 10 segundos. Ganhas ou perdes pontos como no xadrez (Elo), entre 0 e 1000. Todos começam com 0, e quem chega aos 1000 é Grandmaster, até perder 3 vezes seguidas. Se ninguém aparecer num minuto, jogas contra um de três bots, que demoram 2:30, 1:40 ou 0:40.

| Personagem | Sozinho, online e Jogador 1 | Jogador 2 |
|---|---|---|
| Rei | A | ← |
| Princesa | S | ↑ |
| Bruxa | D | → |
| Lobo | W | ↓ |
| Aldeão | Espaço | Enter |

## Línguas

O jogo aparece na língua do browser: português, inglês, espanhol, francês ou alemão. Também se pode escolher no fundo da página. Noutras línguas aparece em inglês e, no Chrome e no Edge do computador, é traduzido pelo próprio browser. Os textos escrevem-se em português e as traduções estão em `js/textos.js`.

## Como correr

O jogo é HTML, CSS e JavaScript, sem build. Podes abrir `src/public/index.html` no browser ou usar o Docker:

```bash
git clone https://github.com/goncalo-floro/reaction_kingdom.git
cd reaction_kingdom
docker compose up -d
```

Depois abre http://localhost:5500. Para parar: `docker compose down`.

## Como funciona o online

Os browsers ligam-se diretamente por WebRTC, com o [PeerJS](https://peerjs.com). O servidor público e gratuito do PeerJS só os ajuda a encontrarem-se, por isso não há servidor próprio nem contas. No rank, se esse servidor falhar ou se ao fim de 15 segundos ainda não houver adversário, a procura passa também pelo [Trystero](https://github.com/dmotz/trystero), que usa vários servidores públicos (Nostr). Para experimentar só essa reserva, abre `ranked.html?reserva` nos dois lados. Numa sala, quem a cria recebe o progresso de todos e reenvia-o; se sair, a sala fecha. Os pontos do rank ficam guardados só no browser de cada jogador. Algumas redes, como as de escolas e empresas, podem bloquear a ligação.

Para usar um servidor teu, define `window.PEER_OPCOES` com as [opções do PeerJS](https://peerjs.com/docs/#peer-options) antes de carregar os scripts da página.

## Estrutura

```
src/public/
  *.html          páginas
  css/style.css   estilo de todo o jogo
  js/game.js      regras e motor, partilhados pelos dois modos
  js/textos.js    traduções; js/i18n.js escolhe a língua
  js/*.js         o que é próprio de cada página
  assets/         personagens, cenário e música
tests/            testes das regras
```

## Testes

```bash
npm test
```

O GitHub Actions corre também `tests/browser.py`, que joga em Chrome, Firefox e Safari, sozinho e online entre dois browsers. A tarefa **A sério** corre só à mão: junta dois computadores numa sala do site verdadeiro e experimenta o tradutor do Chrome.

## Créditos

PeerJS, com licença MIT (em `src/public/js/vendor/`). Ícones de [game-icons.net](https://game-icons.net) (Lorc, Delapouite e outros), com licença [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Os tipos de letra Cinzel e Alegreya usam a licença SIL OFL (em `src/public/fonts/`).
