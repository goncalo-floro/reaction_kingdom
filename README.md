# Reaction Kingdom

Jogo medieval de reflexos e raciocínio rápido. O objetivo é responder corretamente a cada ronda no menor tempo possível.

**Joga em https://reaction-kingdom.netlify.app**

## Modos de jogo

- **Single Player:** 10 rondas contra o relógio. Os teus 5 melhores tempos ficam guardados no browser.
- **Split Screen:** dois jogadores no mesmo computador, cada um com as suas teclas.

| Personagem | Sozinho e Jogador 1 | Jogador 2 |
|---|---|---|
| Rei | A | ← |
| Princesa | S | ↑ |
| Bruxa | D | → |
| Lobo | W | ↓ |
| Aldeão | Espaço | Enter |

## Como correr

O jogo é HTML, CSS e JavaScript, sem build. Podes abrir `src/public/index.html` no browser ou usar o Docker:

```bash
git clone https://github.com/goncalo-floro/reaction_kingdom.git
cd reaction_kingdom
docker compose up -d
```

Depois abre http://localhost:5500. Para parar: `docker compose down`.

## Estrutura

```
src/public/
  *.html          páginas
  css/style.css   estilo de todo o jogo
  js/game.js      regras e motor, partilhados pelos dois modos
  js/*.js         o que é próprio de cada página
  assets/         personagens, cenário e música
tests/            testes das regras
```

## Testes

```bash
npm test
```

## Créditos

Ícones de [game-icons.net](https://game-icons.net) (Lorc, Delapouite e outros), com licença [CC BY 3.0](https://creativecommons.org/licenses/by/3.0/). Os tipos de letra Cinzel e Alegreya usam a licença SIL OFL (em `src/public/fonts/`).
