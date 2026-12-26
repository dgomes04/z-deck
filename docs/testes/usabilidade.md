# Teste geral de usabilidade

## Automático

`npm run test:telas` abre duas cópias do app com dados temporários (as suas contas não são usadas) e leva pouco mais de 1 minuto.
`npm test` confere o lugar e o tamanho da janela (`testes/janela.test.js`).

| Teste | O que garante |
| --- | --- |
| Primeira abertura (4 testes) | Nome pronto para digitar, passos legíveis, Voltar guarda o texto, nada vem ligado, termina no Início |
| Sem login | Lives e Ferramentas dizem o que falta |
| Janela | Reabre do tamanho em que ficou; no tamanho mínimo, cada conta tem 270 px e dá para rolar até a última |
| Menu | Cada item abre a tela certa e marca onde você está |
| 12 telas em 1440 × 800 e 760 × 560 | Contraste, letra de 12 px ou mais, texto cortado, botão sem nome, alvo de 24 px, sobra para o lado, id repetido |
| Vista Foco | Só a conta escolhida aparece |
| Teclado | Nada clicável só com o mouse; Ctrl K acha, abre e fecha devolvendo o foco |
| Perguntas | O foco não sai para trás; Esc ou clicar fora é "não" |
| Configurações | Procurar uma opção acha, e avisa quando não há |
| Memória, Créditos, Novidades e as 4 ferramentas | Abrem legíveis e cabem na janela |

## O que foi achado e corrigido em 26/12/2026

| Problema | Correção |
| --- | --- |
| Em janela estreita, as quatro contas ficavam com 100 px cada | Cada conta tem no mínimo 270 px e a tela rola para o lado |
| A janela podia encolher até quebrar o menu | Tamanho mínimo de 720 × 520 |
| O app sempre abria em 1600 × 950, mesmo em tela menor | Cabe na tela e volta no lugar e tamanho em que ficou |
| Com uma janela aberta, o Tab ia para os botões de trás | O foco fica preso nela até fechar |
| "0 de 1 conta conectadas" | "0 de 1 conta conectada" |
| Bônus do jogo falava em "chave geral", que não tem esse nome na tela | Fala em "Resgatar sozinho" |
| "Prefiro num canal do meu servidor" não parecia abrir | Ganhou a seta |
| "Ver todas", no Precificador, era baixo demais para clicar | Mais alto |
| Primeira abertura: era preciso apagar "Principal" para dar o nome | O texto já vem selecionado |

## Com uma pessoa (uns 15 minutos)

Alguém que nunca usou o app, sem ajuda. Peça para falar em voz alta e anote onde parou, voltou ou perguntou. Cada tarefa
passa se a pessoa termina sozinha; o tempo é só uma referência.

| # | Peça | Tempo | O que observar |
| --- | --- | --- | --- |
| 1 | "Instale e abra o app" | 3 min | O aviso do Windows assusta? Entende os quatro passos? |
| 2 | "Entre na sua conta do jogo" | 2 min | Acha o botão Entrar? Qual dos três ela usa? |
| 3 | "Coloque uma segunda conta" | 1 min | Acha Nova conta na tela Contas? |
| 4 | "Faça a conta gastar menos do computador" | 1 min | Entende a lua? Sabe voltar ao normal? |
| 5 | "Comece a farmar pontos na Twitch" | 2 min | Entende que as lives já vêm prontas? |
| 6 | "Descubra por quanto vender um Pokémon seu" | 1 min | Acha o Precificador? Confia no preço? |
| 7 | "Receba os avisos no Discord" | 2 min | Volta para o app depois de autorizar? |
| 8 | "O que aconteceu enquanto você estava fora?" | 1 min | Vai para Início, Relatório ou Atividade? |
| 9 | "Feche o app de vez" | 1 min | Percebe que ele continua perto do relógio? |

No fim, pergunte: o que foi mais difícil? O que você achou que ia acontecer e não aconteceu? Usaria amanhã?

Três pessoas já mostram quase tudo. Uma tarefa em que duas travam no mesmo ponto vira correção.

## Ficou de fora

As telas foram conferidas numa cópia sem login. Contas caçando, lives rendendo e a DM do Discord só dão para ver com contas de verdade.
