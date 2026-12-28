# Vídeos do Pedrito

Filmam o jogo de verdade, em pé, 1080 × 1920 a 60 quadros por segundo. Os vídeos não ficam no repositório: dê uma pasta fora dele.

```
cd apps/web
node film/make.mjs /uma/pasta trailer            # tudo
node film/make.mjs /uma/pasta trailer snap win   # filma só essas cenas de novo
node film/make.mjs /uma/pasta trailer none       # só monta
DRAFT=1 node film/make.mjs /uma/pasta trailer    # rascunho, 30 quadros por segundo
node film/try.mjs /uma/pasta nine                # uma cena em miniaturas (nine.png)
```

Os vídeos são `trailer`, `tutorial` (com voz) e `tutorialSemVoz` (só texto). Os dois últimos usam as mesmas cenas: com o primeiro pronto, faça o outro com `none`, na mesma pasta.

A narração é do ElevenLabs, voz Ana Alice, modelo `eleven_v4`. Ela não fica no repositório: ponha na pasta como `ana.pcm` (`ffmpeg -i narracao.mp3 -ar 48000 -ac 1 -f s16le ana.pcm`). Uma narração nova pede tempos novos em `HEARD`, em `films.mjs`.

| Onde | O quê |
|---|---|
| `films.mjs` | Cada vídeo: as cenas, os textos e a voz |
| `shots.mjs` | As cenas: as cartas, quem faz o quê e quando, e a câmera |
| `stage.tsx` | A mesa do jogo com as cartas escolhidas. Tudo passa pelas regras de verdade, e uma jogada proibida interrompe a filmagem |
| `camera.mjs`, `clock.js` | Param o relógio do jogo e filmam quadro a quadro, com o som no mesmo relógio. Vieram do Scoop |
| `words.html`, `words.ts` | A faixa com os textos e o cartão do fim |
| `sound.mjs` | A batida e o vento nos cortes. A música e os efeitos são os do jogo |

A batida é a da música do jogo, 128 por minuto. Todo corte cai nela. O que importa fica longe das bordas de cima e de baixo, onde os aplicativos põem botões.
