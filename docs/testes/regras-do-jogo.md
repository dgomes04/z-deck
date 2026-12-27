# Plano de testes: regras do PokeIdle

Os [Termos do jogo](https://pokeidle.io/terms), revisão de 27/12/2026, proíbem automação externa. No mesmo dia, a equipe do jogo avisou no chat Mundo que a troca de hunt e os resgates na Twitch e na Kick continuam permitidos, e que RMT, PvP, Torre e tudo o que prejudique outros jogadores não são.

Pergunta para toda função nova: **isso manda algo ao jogo no lugar da pessoa?** Se sim, só entra com liberação da equipe do jogo.

| Função | O que faz hoje |
| --- | --- |
| Troca de hunt e resgates da Twitch e da Kick | Continuam, e só funcionam se a pessoa ligar |
| Conferir os bônus | Lê o que o jogo já mandou, sem abrir janelas |
| Simulador de PvP | Não pergunta nada ao jogo |
| Precificador | Lê o Mercado só depois de um clique |
| Compras, ovos, luta no Treino e extensão de compras do Mercado | Não existem mais |

O modo leve não foi citado no aviso da equipe.

Automático: `node testes/regras-do-jogo.test.js`. "Cópia" = conferido na cópia do app, com dados de mentira.

| # | Caso | Esperado | Onde |
| --- | --- | --- | --- |
| 1 | Mensagens que o código sabe mandar ao jogo | Só as da lista do teste | automático |
| 2 | Procurar no código as funções que saíram | Nada | automático |
| 3 | Atualizar com compras, ovos e extensão ligados | Some o que era delas; o resto da configuração fica igual | automático |
| 4 | Configuração vazia, sem contas ou quebrada | Abre normal | automático |
| 5 | Extensão antiga guardada pelo app e nas contas | É apagada; /hunt, login e dados do jogo ficam | automático |
| 6 | Abrir o Precificador, trocar de conta ou de aba | Nenhuma leitura | automático e cópia |
| 7 | Procurar "ovos", "repor" ou "rotom" nas Configurações | Nada encontrado | automático (telas) |
| 8 | Conferir os bônus com a conta aberta, carregando e no modo leve | Lê ou diz que ainda não carregou; nenhuma janela abre | cópia |
| 9 | Atualizar por cima da versão anterior | Logins, pontos e histórico continuam | app real |
| 10 | Troca de hunt e resgate automático depois de atualizar | Funcionam como antes | app real |
