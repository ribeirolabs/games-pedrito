# Imagens do Pedrito para ribeirolabs.games

Desenhadas por `node art/site.mjs`, em `apps/web`, com as cartas do jogo e capturas do celular. Vão em `src/assets/jogos/pedrito/` do site, em WebP (o `icone` continua PNG, em 192 × 192).

| Arquivo | Uso | Texto alternativo |
| --- | --- | --- |
| `1.png` | Capa, 1920 × 1200 | O nome Pedrito em dourado, com cartas voando em volta |
| `2.png` | Ao lado de "Como se joga", 1920 × 1200 | Três celulares com a partida: a sua vez, o descarte rápido e as cartas abertas no fim |
| `3.png` | Galeria, 1920 × 1200 | As cartas especiais: 7, 8, 9 e a dama de espadas, com o que cada uma faz |
| `tela.png` | Capa da página inicial, 1560 × 1070, transparente | (vazio, como nos outros jogos) |
| `peca-verso.png`, `peca-dama.png`, `peca-nove.png` | Peças soltas, 365 × 447, já com a sombra | (vazio) |
| `icone.png` | Ícone, 512 × 512 | (o do site) |

`tela` e `peca-*` já estão prontas, sem inclinação: o site inclina e anima. Não passam por `art/capas.mjs`, porque são três celulares e não uma tela deitada.

Testado numa cópia do site, depois do Palavra Oculta:

```ts
// covers.ts
pedrito: {
  screen: pedritoScreen,
  pieces: [
    { src: verso, x: 250, y: 215, turn: -14 },
    { src: dama, x: 235, y: 850, turn: -11 },
    { src: nove, x: 1365, y: 850, turn: 11 },
  ],
},
// games.ts. Fonte: @fontsource-variable/rubik
lettering: { font: "'Rubik Variable', 'Arial Black', sans-serif", weight: 900, scale: 0.92 },
colors: { main: '#B0122E', ink: '#FFFFFF', soft: '#FFD3D3', button: '#FFD466', buttonInk: '#3A020B' },
```

O fundo é o vermelho do verso das cartas: destaca a mesa verde e não se confunde com o verde do Palavra Oculta.
