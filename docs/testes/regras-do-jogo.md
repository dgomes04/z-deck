# Plano de testes: regras do PokeIdle

Os [Termos do jogo](https://pokeidle.io/terms), revisão de 28/12/2026, permitem consultar e proíbem que um programa jogue, clique ou mande comandos no lugar da pessoa. Eles valem mais que o aviso do dia anterior no chat, que ainda liberava a troca de hunt. Os resgates na Twitch e na Kick acontecem fora do jogo e não são citados.

Pergunta para toda função nova: **isso manda algo ao jogo no lugar da pessoa?** Se sim, só entra com liberação da equipe do jogo.

| Função | O que faz hoje |
| --- | --- |
| Troca de hunt | Não existe mais. O app só mostra a Melhor hunt do próprio jogo |
| Resgates da Twitch e da Kick | Continuam, e só funcionam se a pessoa ligar |
| Conferir os bônus | Lê o que o jogo já mandou, sem abrir janelas |
| Simulador de PvP | Não pergunta nada ao jogo |
| Precificador | Lê o Mercado só depois de um clique |
| Compras, ovos, luta no Treino e extensão de compras do Mercado | Não existem mais |

O modo leve não é citado pelo nome, mas os Termos dizem que o jogo mede programas que falam direto com o servidor. Falta uma resposta da equipe do jogo.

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
| 10 | Resgate automático depois de atualizar | Funciona como antes | app real |
| 11 | Trocar de hunt | Só no botão "Voltar à hunt" do modo leve, num clique da pessoa | automático |
