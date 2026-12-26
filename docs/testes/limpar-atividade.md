# Plano de testes: limpar a Atividade

Situação em 26/12/2026: **pronto**, conferido na cópia de teste.

## Como deve funcionar

- **Limpar** fica ao lado de "O que aparece" e mostra quantos avisos cada opção apaga.
- **Mais antigos que 7 dias** e **Tudo** incluem os tipos ocultos. **Só a aba aberta** apaga só o que está à vista.
- **Desfazer** vale por 10 segundos. Depois disso, ou ao fechar o app, não há volta.
- O Relatório não muda.

## Testes

**A** automático (`npm test`, arquivo `testes/atividade.test.js`). **C** cópia do app, sem dados reais.

| # | Caso | Esperado | Tipo |
|---|---|---|---|
| 1 | Mais antigos que 7 dias | Ficam os da semana | A |
| 2 | Só a aba, com tipos ocultos | Os ocultos ficam | A, C |
| 3 | Só a aba, sem nada oculto | Apaga a aba toda | A |
| 4 | Tudo | Lista vazia, com os ocultos | A, C |
| 5 | Desfazer | Volta na mesma ordem e grava | A, C |
| 6 | Aviso novo durante os 10 s | Continua depois de desfazer | A |
| 7 | Passaram os 10 s | A barra some e não desfaz | A, C |
| 8 | Duas limpezas seguidas | Desfaz só a última | A |
| 9 | Desfazer duas vezes | Não duplica | A |
| 10 | Lista vazia | Opções apagadas | A |
| 11 | App abrindo, histórico ainda não lido | Não apaga nem grava por cima | A |
| 12 | Contagem no menu | Bate com o que é apagado | A, C |
| 13 | Reabrir o app depois de limpar | O que foi apagado não volta | A |
| 14 | Lista cheia, 3.000 avisos | Limpa e desfaz | A |
