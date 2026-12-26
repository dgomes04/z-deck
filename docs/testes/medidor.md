# Plano de testes: medidor de memória

Automático: `node testes/medidor.test.js`.

| # | Situação | Esperado |
| --- | --- | --- |
| 1 | Várias lives do mesmo site | Dividem o processo por igual, nenhuma com 0 |
| 2 | Uma live por site, ou conta sozinha | Fica com o processo inteiro |
| 3 | Página com quadro em processo próprio | O quadro soma só para a dona |
| 4 | Processo fecha durante a medição | Conta 0, sem erro |
| 5 | Ordem das páginas muda | Mesmo resultado |
| 6 | Janela do Z Deck com contas e lives dentro | Só o processo dela, sem pegar parte das outras (cópia do app) |
| 7 | Soma das linhas | Igual ao total do medidor (cópia do app) |
| 8 | Clique no medidor do topo e em Configurações, Ver detalhes | Abrem a mesma janela |
| 9 | Limpeza automática das lives | Usa a soma por plataforma, que não muda com a divisão |

Limite: o Chromium mede o processo, não cada live. Entre lives do mesmo site a divisão é igual, não medida.
