# Plano de testes: Precificador

Automático: `node testes/precos.test.js` (38 casos). "Cópia" = conferido na cópia do app, com um Mercado de mentira.

| Parte | Situação | Esperado | Onde |
| --- | --- | --- | --- |
| Preço | Muitas vendas parecidas | Meio delas, com faixa e três opções em ordem | automático |
| Preço | Venda absurda, muito acima ou abaixo | Quase não mexe | automático |
| Preço | Vendas de Pokémon bem diferentes, ou Shiny com comum | Não entram | automático |
| Preço | Parecido mais barato à venda | Fica logo abaixo, sem sair do que é comum | automático |
| Preço | Menos de 5 vendas, 1 ou nenhuma | "Comece por", ou nenhum preço com explicação | automático e cópia |
| Preço | Valores de 1 a 3 Gemas, todas iguais | Sem opção repetida nem zero | automático |
| Leitura | Páginas de qualquer tamanho, repetidas ou sem aviso de fim | Lê tudo uma vez e para | automático |
| Leitura | Vendas demais | Para no limite e diz que são as mais recentes | automático |
| Leitura | Leilão, conta banida, ouro, "Mew" achando Mewtwo | Fora | automático |
| Leitura | Conta cai antes, ou no meio | Motivo na tela com "Tentar de novo", ou usa o que veio | automático e cópia |
| Leitura | Anúncios não respondem | Preço só pelas vendas, avisando | automático e cópia |
| Leitura | Você com o Mercado aberto no jogo | Cada resposta vai para quem pediu | automático |
| Segurança | Mensagens enviadas ao jogo | Só as duas de leitura, uma por vez, com pausa | automático |
| Clique | Abrir, trocar de conta ou de aba | Não lê o Mercado e pede para escolher | automático e cópia |
| Clique | Clicar em um Pokémon, em "Avaliar estes" ou no "Avaliar" do Mercado | Lê só o que foi pedido | automático |
| Clique | Colar a ficha | Só lê depois de "Ver preço" | automático |
| Tela | Trocar de Pokémon ou de conta antes de terminar | Só o último aparece | cópia |
| Tela | Nome de vendedor com código HTML | Aparece como texto | cópia |
| Tela | "Avaliar" do Mercado, com a tela aberta ou fechada, em Gemas e em ouro | Compara, ou avisa que só compara Gemas | cópia |
| Tela | Pokémon que o Mercado não aceita | Avisa e fica fora da soma | cópia |
| Ficha colada | Qualquer Pokémon, em português, inglês ou espanhol | Avalia e mostra "Ficha colada do jogo" | automático e cópia |
| Ficha colada | Outland, em que o jogo escreve o número da espécie comum | O nome manda | automático e cópia |
| Ficha colada | Anúncio antigo sem os IVs, ou lendário sem nota | Usa o que veio | automático e cópia |
| Ficha colada | Vazia, cortada em qualquer ponto, outro texto ou espécie nova | Explica o motivo e não avalia | automático e cópia |
| Ficha colada | Colar outra logo em seguida, ou escolher um dos seus antes de terminar | Só a última escolha aparece | cópia |
| Tela | 400 px de largura | Sem rolagem para o lado | cópia |

## Falta conferir com uma conta de verdade
- Quantas vendas vêm por página e se o jogo recusa pedidos seguidos (`porPagina` e `paginas` em `precos-vendas.json`).
- Se a resposta dos anúncios vem com `aba: 'vitrine'`; se não vier, a lista "À venda agora" fica vazia com aviso.
- A nota mostrada igual à do jogo, em Pokémon evoluído e com refino.
- Quanto o preço sugerido erra nas vendas reais, para ajustar o que conta como parecido.

## Acerto com vendas de verdade (26/12/2026)

2.516 vendas reais de 12 espécies, tirando uma de cada vez e calculando o preço dela com as outras: o erro típico é de 1,6
vez (só a mediana da espécie erra 2,9 vezes). Espécies em que quase tudo é de nível baixo erram mais, porque o preço delas
varia muito mesmo entre Pokémon iguais. Espécie que passa de 9 páginas recentes é completada com as de maior nível e nota.
