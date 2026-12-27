# Plano de testes: simulador de PvP

Situação em 27/12/2026: cálculo conferido com 32 partidas ranqueadas gravadas, 8 por conta. Desde a 2.2.0 o Simulador não pergunta nada ao jogo. Falta ver na tela com as contas reais (testes **R**).

## O que estava errado

O jogo só mostra a posição do adversário na gravação da partida. O simulador supunha a posição de fábrica, que quase ninguém usa, e por isso errava com certeza demais.

## Como deve ficar

- O app guarda a posição real dos dois times em cada ranqueada jogada com a conta aberta, no modo leve também.
- Adversário já enfrentado: vale a formação que ele usou. Adversário novo: média de 8 formações prováveis.
- Adversário sem ficha salva: a força é estimada pelo nível, pela vida, pelo shiny e pelo Z-Move da gravação. Nas 32 partidas, acerta o vencedor em 23, o mesmo que com a ficha completa, com um pouco menos de precisão na chance (erro de 0,18 contra 0,14). O ajuste foi feito nessas mesmas 32, então pode errar mais em outras.
- Seu time: o da última ranqueada gravada ou o que você guardou, o que for mais novo. Sem nenhum dos dois, os 5 mais fortes, com aviso.
- Posição geral: uma só para todas as partidas. Só muda se a nova for pelo menos 2 pontos melhor, também contra adversários que ficaram fora da busca.

## Testes

**A** automático (`npm test`). **R** no app real.

| # | Caso | Esperado | Tipo |
|---|---|---|---|
| 1 | Refazer as 32 partidas gravadas | Erro perto do que a sorte explica | A |
| 2 | Repetir a mesma conta | Mesma resposta | A |
| 3 | Trocar os lados | A chance se inverte | A |
| 4 | Time de 1; luta que ninguém vence | Termina no limite de tempo | A |
| 5 | Adversário novo | 8 formações válidas, sempre as mesmas | A |
| 6 | Adversário já enfrentado | Usa a formação dele | A, R |
| 7 | Ele trocou de time desde a última vez | Não usa a formação antiga | A |
| 8 | Procurar a posição geral | Válida, nunca pior que a atual | A, R |
| 9 | Procurar de novo sem nada novo | Mesma resposta | A, R |
| 10 | Trocar de conta ou parar no meio da busca | Para sem gravar | A, R |
| 11 | Mesma partida avisada duas vezes | Guardada uma vez por conta | A |
| 12 | Dado quebrado, de outra janela ou arquivo estragado | Ignora e continua | A |
| 13 | Muitas partidas | Ficam as últimas 800 e 60 gravações | A |
| 14 | Partida com a conta em modo leve | É gravada | R |
| 15 | Aba Acertos depois de novas partidas | Usa a posição real | R |
| 16 | Abrir, trocar de conta e usar as três abas | Nenhuma mensagem enviada ao jogo | A |
| 17 | Estimar pela vida: nível baixo, alto, shiny, vida fora do comum | Mesmo nível e mesma vida | A |
| 18 | Conta sem partidas gravadas | Mais fortes, com aviso, e explica como a lista enche | cópia |
| 19 | Mudar o time e guardar; voltar ao meu time | Fica depois de fechar; os botões somem quando não há mudança | cópia |
| 20 | Colar ficha boa, cortada, de espécie desconhecida e várias juntas | Entra na linha certa ou explica o motivo | cópia |
| 21 | Pokémon do time vendido ou evoluído | Usa os que restam, sem travar | R |
