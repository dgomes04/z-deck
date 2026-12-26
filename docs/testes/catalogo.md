# Plano de testes: catálogo, atributos, ficha e estilo próprios

Automático: `node testes/catalogo.test.js`. Os itens marcados com * foram conferidos à mão contra a versão anterior.

| # | Situação | Esperado |
| --- | --- | --- |
| 1 | Espécie nova, repetida ou sem golpe no jogo | Nenhuma some, nenhuma fica incompleta |
| 2 | Evolução ramificada, Mega, forma e variante de Outland | Evolução aponta para espécie que existe; todas têm desenho |
| 3 | Desenho faltando ou sobrando na pasta | O teste acusa |
| 4 | Atributos de todas as espécies em quatro níveis * | Iguais aos da versão anterior (5.140 contas) |
| 5 | Nível, qualidade, potência ou IV fora do jogo | Sem conta e sem erro |
| 6 | Ficha em português, inglês e espanhol; com e sem refino, Z-Move, TM do Inicial e AoE | Lê tudo |
| 7 | Apelido que parece um campo ("Nível: 9") | Não engana a leitura |
| 8 | Texto vazio ou cortado no meio | Mensagem do que falta, sem erro |
| 9 | Ficha montada pelo Z Deck para as contas | Lida sem perder nada |
| 10 | Calculadora e Comparar em janela larga * | Mesmas medidas, cores e textos de antes |
| 11 | Janela de 420 px | A tabela cabe no cartão |
| 12 | Jogo fora do ar ao rodar `scripts/catalogo.js` | Avisa e não grava catálogo pela metade |
