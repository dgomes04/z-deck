# Plano de testes: menu e ícone perto do relógio

O botão direito no ícone abre um menu com a situação das contas, atalhos e a pausa dos avisos. Regra: **sempre dá para sair do app por ele**, mesmo com o app travado.

| # | Caso | Esperado | Onde |
| --- | --- | --- | --- |
| 1 | Barra do Windows em cada lado, dois monitores, tela baixa | O menu cabe inteiro na tela | automático |
| 2 | Situação: jogando, com problema, tudo fechado, conectando | Texto certo, no singular e no plural | automático (telas) |
| 3 | Cada item, com a janela escondida | A janela volta na tela certa e o menu fecha | automático (telas) |
| 4 | Esc e clicar fora | Fecha | automático (telas) |
| 5 | Só com o teclado | Setas dão a volta; Enter escolhe | automático (telas) |
| 6 | Pausar e despausar os avisos | O computador fica quieto por 1 hora; Discord e Atividade continuam | automático (telas) |
| 7 | Versão nova durante a pausa | O aviso não se perde: chega depois | automático (telas) |
| 8 | Relógio do PC mudou durante a pausa | A pausa nunca passa de 1 hora | automático (telas) |
| 9 | Versão nova, baixando e pronta | O botão do topo acompanha | automático (telas) |
| 10 | Janela principal travada | O menu abre sem a situação ou, em 1,5 s, aparece o do Windows | automático (telas) |
| 11 | Abrir várias vezes seguidas | Um menu só; fechado, a janela dele não existe | automático (telas) |
| 12 | Menu com todos os itens; canto da janela | Nada cortado; o canto tem a cor do menu | automático (telas) |
| 13 | Botão direito e esquerdo no ícone de verdade, inclusive nos ícones ocultos | Menu e janela | app real |
| 14 | Iniciar com o Windows e Sair | Igual ao menu antigo | app real |

## Ponto vermelho no ícone

Acende quando uma conta fica 1 minuto seguido deslogada, aberta em outro lugar, pedindo verificação ou com a farm parada.

| # | Caso | Esperado | Onde |
| --- | --- | --- | --- |
| 15 | Queda rápida ou problema que vai e volta | Não acende antes de 1 minuto seguido | automático (telas) |
| 16 | Problema resolvido, conta fechada ou tirada do hub | Apaga | automático (telas) |
| 17 | Conta recarregando, ainda sem leitura | Fica como estava, sem piscar | automático (telas) |
| 18 | PC volta da suspensão ou muda de hora | O tempo parado não conta | conta voltas, não horas |
| 19 | Várias contas e nomes compridos | O texto ao passar o mouse não é cortado no meio | automático (telas) |
| 20 | Telas em 100% a 400% | Ponto nítido, vão transparente em volta | automático |
| 21 | Barra clara e escura, troca de escala com o app aberto | O ponto aparece nas duas e continua nítido | app real |
