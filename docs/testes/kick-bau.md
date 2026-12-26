# Plano de testes: gaveta do baú da Kick por cima da live

Situação em 25/12/2026: **corrigido no código**, falta ver com a conta da Kick logada (testes **R**).

## O que acontece

Com o baú do dia pronto (renova às 21:00), a Kick abre sozinha uma gaveta por cima da live. Isso só ocorre em página estreita, como as lives do Z Deck, e com a conta logada. Com ela aberta, nenhum resgate funciona naquela live. A Kick só para de abrir quando a gaveta é fechada do jeito normal, e volta no baú seguinte.

## Como deve ficar

- O app confere as lives da Kick a cada 5 s e fecha a gaveta com Esc. O baú continua lá para você pegar.
- Se você clicou na página nos últimos 2 min, ele não fecha: você pode ter aberto de propósito.
- Antes de cada resgate, fecha qualquer janela por cima. Se não conseguir, avisa o que fazer.
- Não pega o baú por você.

## Testes

**A** automático (`npm test`). **K** na página real da Kick, sem login. **R** no app real, com a conta logada.

| # | Caso | Esperado | Tipo |
|---|---|---|---|
| 1 | Baú pronto, ninguém mexeu | Fecha sozinha | A, R |
| 2 | Baú já resgatado ou só o semanal | Fecha sozinha | A |
| 3 | Kick em inglês, espanhol ou outro idioma | Reconhece pelo texto ou pela arte | A |
| 4 | Nenhuma gaveta aberta | Não aperta nada | A |
| 5 | Você abriu o baú de propósito | Fica aberta até 2 min depois do seu último clique | A, R |
| 6 | Outra janela aberta por você (inscrição, por exemplo) | Fica aberta | A, K |
| 7 | Painel de pontos do canal | Nunca é fechado por isso | A |
| 8 | Baú abre por cima dos pontos no meio de um resgate | Fecha só o baú | A |
| 9 | Resgate com qualquer janela por cima | Fecha a janela e resgata | A, K, R |
| 10 | Janela de login, senha ou código | Nunca é fechada | A |
| 11 | Janela que não fecha | Tenta 4 vezes, para e explica | A |
| 12 | A conferência falha ou demora | O resgate segue como antes | A |
| 13 | Lives da Twitch | Nada muda | A |
| 14 | Duas ou mais lives da Kick com a gaveta | Cada uma fecha a sua | R |
| 15 | Recarregar a live no mesmo dia | A gaveta não volta | R |
| 16 | Virada das 21:00 com o app aberto | Se abrir de novo, fecha de novo | R |
