# Plano de testes: atualizar pelo app

O Z Deck baixa a versão nova do GitHub, confere o arquivo e instala. Três regras: nada baixa sem clique, nada reinicia sem clique, e um problema nunca tira a versão que a pessoa já tem.

Automático: `node testes/atualizar.test.js` (a lógica) e `npm run test:telas` (a tela). "Instalada" = conferido com duas versões de teste instaladas de verdade, com nome, pasta e dados próprios.

| # | Caso | Esperado | Onde |
| --- | --- | --- | --- |
| 1 | Sai uma versão e ninguém clica | Só o botão muda; nada baixa | automático |
| 2 | Clicar duas vezes em Atualizar | Um download só | automático |
| 3 | Cancelar antes, durante, e baixar de novo em seguida | Volta ao começo; o segundo download funciona | automático |
| 4 | Fechar o painel durante o download | Continua, com a porcentagem no botão | automático (telas) |
| 5 | Internet cai ou fica 1 minuto parada | Diz o motivo, com Tentar de novo e Baixar pelo site | automático e instalada |
| 6 | Internet lenta, mas andando | Não é cortado | automático |
| 7 | Arquivo com defeito ou trocado | Descartado; nada é instalado | automático e instalada |
| 8 | Disco cheio | Diz que o disco está cheio | automático |
| 9 | Versão anunciada antes de os arquivos subirem | Diz que ainda não está disponível | automático e instalada |
| 10 | Reiniciar agora | O app fecha inteiro, instala e reabre na versão nova | automático e instalada |
| 11 | Depois, e então sair do app | Instala ao sair, sem reabrir | automático e instalada |
| 12 | Logins e configurações depois de atualizar | Iguais | instalada |
| 13 | Pasta de instalação escolhida pela pessoa | Atualiza na mesma pasta | instalada |
| 14 | Aberto pelo código, sem instalador | Oferece o site | automático (telas) |
| 15 | Foco do teclado durante o progresso | Fica no Cancelar | automático (telas) |
| 16 | Janela pequena e grande | Legível, sem cortes | automático (telas) |
| 17 | Instalado para todos os usuários do PC | O Windows pede permissão; negar mantém a versão atual | à mão |
| 18 | Comandar o app instalado pela porta dos testes | Não existe no instalador | automático |
| 19 | App aberto por dias, ou escondido perto do relógio | Procura no prazo escolhido e avisa no computador, uma vez por versão | automático (telas) |
| 20 | Aviso desligado em Configurações, Avisos | Só o botão muda | automático (telas) |
| 21 | Depois, e o app nunca é fechado | O botão volta a lembrar no dia seguinte | automático (telas) |
| 22 | Todo dia e Toda semana | Só procura depois de 24 h ou 7 dias, mesmo fechando e abrindo | automático (telas) |
| 23 | Nunca | Só procura no clique | automático (telas) |
| 24 | Clicar várias vezes em Procurar agora | Uma procura só | automático (telas) |
| 25 | Sem internet na procura automática | Tenta de novo em 1 hora, sem incomodar | automático (telas) |
| 26 | Trocar de opção com a procura em dia, ou atrasada | Não procura à toa; atrasada, procura na hora | automático (telas) |
| 27 | Relógio do PC adiantado e depois corrigido | Não fica preso no futuro | automático (telas) |
| 28 | Reabrir depois de achar uma versão | O botão continua amarelo | automático (telas) |
| 29 | Da 2.3 publicada para a seguinte, pelo GitHub | Atualiza com as contas conectadas | app real |

Situação em 28/12/2026: conferidos com o app instalado 10, 12, 13 e 17 (permissão aceita), da 2.3.0 para uma 2.3.1 de teste: quatro contas conectadas e 2,9 MB baixados em vez de 84. Na versão empacotada, 3, 5, 7 e 9. Faltam 11 com instalação de verdade, 17 negando a permissão e 29.

Antivírus: o Kaspersky acusou `HEUR:Backdoor.Win32.Agent.gen` nos instaladores de teste, que têm outro nome e outra identificação, com e sem a porta de testes. O instalador com a configuração real passou. A causa não foi descoberta. Conferir o instalador final no antivírus antes de cada publicação.

## Ao publicar

Subir na mesma versão do GitHub os três arquivos da pasta `dist`: o instalador, o `.exe.blockmap` e o `latest.yml`. Sem o `latest.yml`, ninguém consegue atualizar pelo app. O nome do instalador não pode ser trocado.
