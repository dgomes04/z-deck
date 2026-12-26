# Ferramentas

Tudo aqui é do Z Deck. O catálogo de espécies e o mapa de desenhos (`catalogo/especies.js` e `catalogo/sprites.js`) são
gerados por `npx electron scripts/catalogo.js` a partir dos arquivos públicos do PokeIdle; os desenhos (`sprites/`) são quadros
dos arquivos do próprio jogo. Para atualizar depois de uma novidade no jogo, rode com `--conferir --sprites`. Os atributos
(`catalogo/atributos.js`) usam a conta pública do jogo, e `js/ficha.js` lê a ficha do botão "Copiar p/ ChatGPT".

O Precificador (`precos/`) é do Z Deck, escrito do zero: `conta.js` escolhe as vendas parecidas e calcula o preço e
`precos.js` é a tela. As vendas dos últimos 30 dias e os anúncios vêm do Mercado do próprio jogo, lidos por uma conta
aberta (`src/app/dados/precos.js`), só leitura, e as vendas ficam guardadas por 2 horas. A nota usa a conta pública do jogo.

O Simulador de PvP (`pvp/`) é do Z Deck, escrito do zero: `motor.js` faz a luta, `conta.js` calcula os atributos, `geral.js`
procura a posição que rende bem contra muitos adversários (com um terço deles fora da busca, para a prova) e `pvp.js` é a tela. As regras (espécies, golpes, passivas, tabuleiro e tipos) vêm dos arquivos públicos do jogo, lidos por uma conta
aberta (`src/app/dados/pvp.js`) e guardados por um dia. O ritmo dos ataques, a escolha do alvo e do golpe e o movimento foram
medidos em lutas do Treino do próprio jogo.

A Calculadora de poder (`poder/`, `js/poder.js`) e o Comparar (`comparar/`, `js/comparar.js`) são do Z Deck.
