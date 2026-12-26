# Plano de testes: espera por pontos na Atividade

Situação em 26/12/2026: **pronto**. Os automáticos passam e a tela foi conferida numa cópia; falta ver um resgate de verdade.

## Como deve funcionar

- Cada bônus que não pôde ser renovado ocupa **uma linha só**, que muda no lugar: quanto cada canal tem, de quanto precisa e desde quando.
- Quando renova, a mesma linha fica verde, com o canal, o custo e quanto tempo esperou.
- Vermelho é só para o que não é falta de pontos, e a mesma falha não se repete.
- O app lê o saldo antes e só abre a recompensa se ele alcança o preço mais a reserva.
- Um aviso no computador e no Discord por espera.
- As repetições já gravadas viram uma linha por espera, com os saldos dentro dela.

## Testes

**A** automático (`npm test`, arquivo `testes/espera.test.js`). **C** cópia do app, sem dados reais.

| # | Caso | Esperado | Tipo |
|---|---|---|---|
| 1 | Três conferências seguidas sem pontos | Uma linha, um aviso, nenhuma recompensa aberta | A, C |
| 2 | Saldo igual entre conferências | Não repete no histórico de saldos | A |
| 3 | Juntou os pontos | Resgata, a linha fica verde e vai para a hora do resgate | A, C |
| 4 | Pontos guardados (reserva) | Espera o preço mais a reserva | A |
| 5 | Fechar o app no meio da espera | Ao reabrir continua na mesma linha, sem aviso novo | A |
| 6 | Conferir antes de o histórico ser lido | Fica uma linha só | A |
| 7 | Espera que vira o dia | Continua no dia em que começou; ao renovar, vai para hoje | A |
| 8 | Dois bônus esperando (Twitch e Kick) | Uma linha para cada, sem misturar | A |
| 9 | Canal sai do ar no meio | O último saldo dele continua na linha | A |
| 10 | Página ainda carregando ao abrir | Nada aparece nas duas primeiras vezes | A |
| 11 | Página que nunca mostra o saldo | Tenta do outro jeito na terceira e avisa uma vez | A |
| 12 | Saldo dá, mas o canal recusa ou não tem a recompensa | Vermelho uma vez só | A |
| 13 | Canal que só vende pacotes maiores | Conta como falta de pontos e descansa 30 min | A |
| 14 | Nenhuma live aberta | "Esperando uma live abrir" | A |
| 15 | Bônus voltou por fora (celular) | A linha fecha como "ativo de novo" | A |
| 16 | Resgate feito por você na tela Lives | Fecha a espera, sem segunda linha | A |
| 17 | Renovação desligada, bônus desmarcado ou Outland | A espera fecha, dizendo por quê | A |
| 18 | Conta principal ainda carregando | A espera não muda | A |
| 19 | Resgate que não aparece no jogo | A linha fica vermelha | A |
| 20 | Limpar e desfazer durante a espera | Não ficam duas linhas da mesma espera | A |
| 21 | Repetições já gravadas | Uma linha por espera, com todos os saldos; rodar de novo não muda nada | A |
| 22 | Avisos antigos de outro tipo no meio | Ficam como estão, na mesma ordem | A |
| 23 | Nome de canal com símbolos | Aparece como texto | A |
| 24 | Ver saldos: abrir, e a linha se atualizar | Continua aberta | A, C |
| 25 | Janela estreita | Sem cortes | C |

## Preço de cada canal

Cada canal define quanto cobra. O app lê a lista do canal, sem clicar em nada, guarda por 1 hora e resgata quando o saldo cobre
aquele preço mais a reserva. O que vale no fim é o preço escrito no cartão da recompensa.

| # | Caso | Esperado | Tipo |
|---|---|---|---|
| P1 | Canal cobra 200 e há 250 | Resgata | A |
| P2 | Dois canais com preços diferentes | A linha mostra o de cada um | A |
| P3 | Preço do canal com reserva | Espera os dois somados | A |
| P4 | Canal mais caro que o de costume | Não abre a recompensa à toa | A |
| P5 | Conferências seguidas | Lê o preço uma vez por hora | A |
| P6 | O canal sobe o preço depois da leitura | Não gasta, lê de novo e mostra o novo | A |
| P7 | A lista não carrega | Usa o último preço ou o de costume | A |
| P8 | Só há pacotes de 3h ou 5h | Usa o mais barato | A |
| P9 | Recompensa parecida, desligada ou em bits | Não conta como preço | A |
| P10 | Preços no resgate | Vão para a escolha da recompensa | A |
| P11 | Captura com preço próprio | Não usa o do XP | A |
| P12 | Reabrir o app na espera | O preço continua na linha | A |
| P13 | Kick sem preço lido | Usa 200, o de costume lá | A |
| P14 | Lista de preços dos sites de verdade | Lida em 3 lives abertas, Twitch e Kick | C |
