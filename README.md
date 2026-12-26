# Pedrito

Jogo de cartas de memória, da família do Cabo/Cambio, para 2 a 6 pessoas pelo navegador. Para celular e tablet; no computador, a versão de tablet em landscape.

Pronto até aqui: as regras, em [`packages/rules`](packages/rules). Ainda não há rede nem telas.

```
npm install
npm run check   # tipos e testes
```

## Como o módulo de regras funciona

Uma partida é um JSON puro (`Game`), sem rede, relógio ou sorteio próprios: o servidor passa a hora e a função de sorteio.

| Função | Para quê |
|---|---|
| `createGame(jogadores, settings, env)` | Começa a partida |
| `step(game, event, env)` | A única forma de mudar a partida. Eventos: ação de um jogador, presença, relógio |
| `wakeAt(game)` | Quando o servidor deve mandar o próximo evento de relógio |
| `viewFor(game, jogador)` | O que aquele jogador pode ver. **É a única coisa que pode ir ao navegador** |
| `readAction`, `readSettings` | Validam o que chega de fora |

Salas, apelidos, códigos e reconexão ficam fora daqui: um jogador é só um número, e quem cuida da sala avisa quando ele sai ou volta.

## Configurações do lobby

Padrões e limites em [`settings.ts`](packages/rules/src/settings.ts): tempo para decorar, por jogada, do descarte rápido, do último descarte rápido e da carta errada à mostra; cartas extras por erro; penalidade do Pedrito errado; limite de pontos.

## Decisões que as regras deixavam em aberto

Podem mudar conforme os testes.

- O próximo jogador espera o tempo do descarte rápido antes de comprar ou pegar, a não ser que alguém já tenha acertado. Na última jogada da rodada há um tempo próprio.
- A carta de um descarte rápido não abre outro.
- Rei combina com rei, de qualquer cor; curinga, com curinga.
- Se alguém fica sem cartas depois de outro chamar Pedrito, quem chamou só acerta com soma 0.
- A primeira carta virada também vale para descarte rápido. Chamar Pedrito não fecha o descarte rápido aberto, mas quem chamou não participa mais.
- A carta extra vai para o primeiro lugar vazio, ou para um novo no fim.
- Sem carta para comprar, o erro não custa nada.
- Quem começa é sorteado e depois roda. Exatamente o limite de pontos não encerra. Empate no menor total é vitória dividida.
- Acabou o tempo: a carta comprada é descartada, ou uma é comprada e descartada.
- Um ausente joga sozinho, assim, após 10 s. Ele continua recebendo cartas, porque ficar de fora valeria 0 ponto. Com menos de dois presentes, a próxima rodada espera.
