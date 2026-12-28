# Pedrito

Jogo de cartas de memória, da família do Cabo/Cambio, para 2 a 5 pessoas pelo navegador. Para celular e tablet; no computador, a versão de tablet em landscape.

Pronto: as regras, as salas, a mesa com animações e som, e as telas de início, sala e avisos.

| Onde | O quê |
|---|---|
| [`packages/rules`](packages/rules) | As regras, sem rede nem tela |
| [`apps/web/src/room.ts`](apps/web/src/room.ts) | Liga as regras à lib [`@ribeirolabs/multiplayer`](https://github.com/ribeirolabs/multiplayer), que cuida de salas, códigos, reconexão e relógio |
| [`apps/web/src`](apps/web/src) | As telas. `main.tsx` é o jogo online; `teste.tsx` é a tela de teste, sem servidor: contra o computador (`bots.ts`) ou jogando por todos |
| [`Solo.tsx`](apps/web/src/Solo.tsx) | A partida contra o computador, no próprio aparelho. `useMatch.ts` faz a partida andar sem servidor, também na tela de teste; `kept.ts` guarda a partida e a última escolha no aparelho |
| [`newest.tsx`](apps/web/src/newest.tsx) | Na tela inicial e no lobby, avisa que há uma versão nova e atualiza com um toque |
| [`awake.ts`](apps/web/src/awake.ts) | Não deixa a tela do celular apagar na sala e durante a partida |
| [`sw.js`](apps/web/sw.js) | Faz o jogo abrir sem internet depois da primeira visita. O build (`vite.config.ts`) põe nele a página e a lista de arquivos |
| [`apps/web/src/table`](apps/web/src/table) | A mesa: `scene.ts` leva as cartas ao lugar conforme o que o servidor conta, `layout.ts` mede a tela, `feel.ts` tem as molas e os efeitos, `sound.ts` gera os sons e a música, sem arquivos |
| [`design/mesa`](design/mesa) | O protótipo da mesa, jogável contra o computador. Os desenhos das cartas especiais seguem [`ICONS.md`](ICONS.md) |
| [`apps/web/server`](apps/web/server) | O Worker da Cloudflare |
| [`apps/web/e2e`](apps/web/e2e) | Testes com vários navegadores ao mesmo tempo |

## Rodar

```
pnpm install
pnpm check                          # tipos, testes e build
pnpm e2e                            # navegadores de verdade no Worker local
pnpm build && pnpm --filter @pedrito/web run server   # o jogo em http://localhost:8787
pnpm dev                            # em outro terminal: a página, com recarga
```

A tela de teste fica em `/teste.html`. Para celulares no mesmo wifi, use o endereço do computador no lugar de `localhost`.

Se o estado, as ações ou a visão mudarem, aqui ou nas regras, aumente `version` em `room.ts`. As salas abertas nesse momento acabam.

## Publicar

Como no Scoop, a Cloudflare se conecta a este repositório (Workers & Pages > Create > Import a repository):

| Campo | Valor |
|---|---|
| Project name | `pedrito` |
| Root directory | `apps/web` |
| Build command | `pnpm build` |
| Deploy command | `pnpm exec wrangler deploy` |

De um computador: `pnpm --filter @pedrito/web exec wrangler login` e `pnpm run deploy`.

## Como o módulo de regras funciona

Uma partida é um JSON puro (`Game`), sem rede, relógio ou sorteio próprios: o servidor passa a hora e a função de sorteio.

| Função | Para quê |
|---|---|
| `createGame(jogadores, settings, env)` | Começa a partida |
| `step(game, event, env)` | A única forma de mudar a partida. Eventos: ação de um jogador, presença, relógio |
| `wakeAt(game)` | Quando o servidor deve mandar o próximo evento de relógio |
| `viewFor(game, jogador)` | O que aquele jogador pode ver. **É a única coisa que pode ir ao navegador** |
| `readAction`, `readSettings` | Validam o que chega de fora |

Aqui um jogador é só um número. A sala avisa quando ele fica ausente, volta ou é tirado da partida.

## Configurações do lobby

Padrões e limites em [`settings.ts`](packages/rules/src/settings.ts): baralhos, valor da dama de espadas e cartas vistas no início; tempo para escolher as cartas, para decorar, por jogada, do descarte rápido da carta errada à mostra e das cartas especiais; cartas especiais ligadas ou não; cartas extras por erro; penalidade do Pedrito errado; limite de pontos.

## Decisões que as regras deixavam em aberto

Podem mudar conforme os testes.

- O próximo jogador espera o tempo do descarte rápido antes de comprar, pegar ou chamar Pedrito, mesmo que alguém já tenha acertado.
- Depois de uma troca com o 9, o tempo do descarte rápido só começa quando as duas cartas chegam (1,2 s), para todos terem o tempo inteiro. Um toque antes disso não vale nem custa carta.
- A carta de um descarte rápido não abre outro nem dá mais tempo aos demais.
- São 2 baralhos sem curingas, a dama de espadas vale 0 (as outras, 10), valete e rei valem 10 e cada um vê só 2 das suas 4 cartas no início e escolhe quais. Elas abrem quando todos escolheram; quem não escolhe a tempo vê as de baixo, mais perto do jogador. Só o valor de valete, dama e rei e a falta de curinga não mudam no lobby.
- Rei combina com rei e dama com dama, de qualquer naipe.
- Chamou Pedrito, a rodada acaba ali: ninguém joga de novo e todos mostram as cartas. Quem tem a menor soma leva 0, tenha chamado ou não. Quem chamou e errou leva a própria soma mais a penalidade.
- No descarte rápido dá para descartar uma carta ou duas iguais a ela. Se uma das duas estiver errada, as duas voltam e a penalidade é uma só. Vários jogadores podem acertar na mesma carta, um descarte rápido cada, para a conexão mais lenta não decidir quem consegue.
- Dá para descartar um par (duas cartas suas de mesmo valor) a qualquer momento da rodada, na sua vez ou fora dela, e sem depender da carta do descarte. Não há limite de pares por vez, e o par não gasta a sua jogada. O par vai para baixo da carta do descarte: não abre descarte rápido nem atrapalha um que esteja aberto.
- Ninguém fica com menos de 2 cartas. A tentativa é bloqueada, sem penalidade e sem revelar nada. A rodada só acaba com Pedrito.
- Cartas especiais: descartar na sua vez um 7 deixa ver uma carta sua; 8, uma de outro jogador; 9, trocar uma sua com a de outro, sem ninguém ver. Vale tanto para a carta comprada quanto para uma sua que sai numa troca (pela comprada ou pela do descarte), mas não no descarte rápido, num par ou por tempo esgotado. É opcional. Enquanto a pessoa escolhe e olha, a mesa fica parada: ninguém joga, nem descarte rápido nem par. A vez passa quando ela termina de olhar, troca ou pula, e só aí abre o descarte rápido daquela carta.
- A primeira carta virada também vale para descarte rápido.
- A carta extra vai para o primeiro lugar vazio, ou para um novo no fim.
- Sem carta para comprar, o erro não custa nada.
- Quem começa é sorteado e depois roda. Exatamente o limite de pontos não encerra. Empate no menor total é vitória dividida.
- Acabou o tempo: a carta comprada é descartada, ou uma é comprada e descartada.
- Quem é tirado pelo anfitrião sai da partida de vez, e as cartas dele vão para o fundo do monte. Ninguém entra com a partida em andamento.
- Um ausente joga sozinho, assim, após 10 s (a sala espera 60 s sem sinal antes de contar alguém como ausente). Ele continua recebendo cartas, porque ficar de fora valeria 0 ponto. Com menos de dois presentes, a próxima rodada espera.
