# Ícones do Pedrito

Origem: ícones das cartas especiais (7, 8 e 9), pedidos pelo usuário. O peso e os cantos vêm da mesa em `design/mesa`: Rubik pesada, cartas e botões de cantos arredondados.

## Regras (viewBox 48)
- Área viva de 2 a 46. Formas sólidas em `currentColor`, um tom só, vistas de frente.
- Carta cheia = sua. Carta em contorno (parede de 3.5) = de outra pessoa. É o que diferencia o 7 do 8.
- Cantos das cartas: 4.5 a 5. Vãos e recortes: 2.5 no mínimo. Recortes por `evenodd`, sem máscaras.
- Olho = ver. Setas curvas com ponta triangular = trocar. Pessoa = cabeça de raio 8 e ombro cortado antes da carta.

- Avisos de saída (porta, janelas, ampulheta, carta com x): mesmas regras. Ficam em `NOTICES`, em `apps/web/src/screens.tsx`.

## Ícone do jogo
- `apps/web/public/icons/favicon.svg`: o P dourado do logo (contorno de Rubik itálica 900, sem depender da fonte) no verde da mesa. Escolhido pelo usuário. Os PNG saem dele: `apple-touch-icon` e `maskable` sem cantos, porque o aparelho corta; no `maskable`, o P a 80%.
- Imagem do link (`public/social.jpg`) e outras três, em `apps/web/art`: `pnpm exec vite art`, dentro de `apps/web`.

## Tamanhos
- Na face da carta, em branco sobre um quadrado da cor do naipe: de 14 px (adversário no celular) a 45 px. No anúncio: 64 px. Nos avisos de saída: 104 px, em preto ou vermelho sobre uma carta branca. Um desenho só para todos, porque são poucas formas e cheias.

## Vizinhos
`design/mesa/icones/ver-minha.svg`, `ver-de-outro.svg`, `trocar.svg`. O `index.html` tem as mesmas formas como `<symbol>` `i7`, `i8` e `i9`.
