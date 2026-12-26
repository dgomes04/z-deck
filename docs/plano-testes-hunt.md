# Plano de testes: troca automática de hunt

Situação em 26/12/2026: **corrigido no código**, falta acompanhar nas contas reais (testes **R**).

## O que acontecia

A melhor hunt de XP, ouro, shiny ou Outland depende do Pokémon em campo. Quando outro Pokémon entrava em campo, mesmo por pouco tempo, o app notava o nível diferente, refazia a conta para ele e trocava a hunt. Quando o de sempre voltava, a conta já estava no lugar errado. A troca também podia ficar até 30 min na fila sem ninguém conferir se o Pokémon ainda era o mesmo.

O jogo troca sozinho quem está em campo quando um Pokémon desmaia: entra o próximo da equipe.

## Como deve ficar

- Cada conta lembra o seu Pokémon de sempre, mesmo depois de reabrir o app.
- Outro Pokémon só muda a hunt depois de 10 min seguidos em campo.
- "Conferir a hunt agora" vale na hora, para quem estiver em campo.
- Antes de trocar, o app confere se quem está em campo é o mesmo da conta feita.
- O registro diz para qual Pokémon a hunt foi escolhida.
- "Um Pokémon" e "Top Catch" não dependem de quem está em campo e seguem iguais.

## Testes

**A** automático (`npm test`, arquivo `testes/hunt.test.js`). **P** página que imita o mapa do jogo. **R** nas contas reais.

| # | Caso | Esperado | Tipo |
|---|---|---|---|
| 1 | Outro Pokémon em campo por 3 min | A hunt não muda | A, R |
| 2 | O mesmo no modo leve | A hunt não muda | A, R |
| 3 | Substituto em campo na hora da conferência | Espera | A |
| 4 | Substituto entra enquanto o jogo abre para ler | Descarta a leitura | A |
| 5 | Troca de verdade | Muda depois de 10 min | A, R |
| 6 | Troca de verdade no modo leve | Muda depois de 10 min | A |
| 7 | "Conferir a hunt agora" | Vale na hora | A, R |
| 8 | Subiu de nível | Confere na hora, como antes | A |
| 9 | Troca na fila e o Pokémon muda | Espera o certo voltar | A |
| 10 | Conferido na mão e o Pokémon sai antes da troca | Não leva o outro | A |
| 11 | App abre com o substituto em campo | Lembra do de sempre | A |
| 12 | Entra e sai várias vezes | O tempo recomeça | A |
| 13 | Ninguém em campo | Não decide nada | A |
| 14 | Quatro contas ao mesmo tempo | Cada uma só com a sua hunt | A |
| 15 | Registro | Diz o Pokémon e o nível | A |
| 16 | Hunt manual | Nunca troca | A |
| 17 | Tela larga, fora e em combate | Troca e não acusa time desmaiado | P, R |
| 18 | Tela estreita, fora e em combate | Troca pelo "Caçar aqui" | P |
