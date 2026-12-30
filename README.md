<p align="center"><img src="build/icon.png" width="128" height="128" alt="Ícone do Z Deck"></p>
<h1 align="center">Z Deck</h1>

<p align="center">App gratuito para Windows que cuida das suas contas do <b><a href="https://pokeidle.io">PokeIdle</a></b> num lugar só: até 4 contas lado a lado, as lives oficiais da Twitch e da Kick juntando pontos, os bônus do jogo renovados sozinhos, ferramentas de cálculo e avisos no computador e no Discord.</p>

<p align="center"><b><a href="https://github.com/dgomes04/z-deck/releases/latest">Baixar para Windows</a></b> · <a href="https://github.com/dgomes04/z-deck/releases/download/v2.1.0/z-deck-apresentacao.mp4">Baixar o vídeo com som</a> · <a href="https://livepix.gg/zeeqtae">Apoie o projeto</a></p>

<p align="center"><img src="docs/midia/apresentacao.webp" width="960" alt="Apresentação do Z Deck: as contas lado a lado, os pontos das lives virando XP, o Precificador e o Simulador de PvP"></p>

> Projeto da comunidade, **sem ligação** com o PokeIdle, a Twitch, a Kick ou a Nintendo/The Pokémon Company. Automatizar pode ir contra as regras desses sites e do jogo. Use por sua conta e risco.

## Baixar e instalar

1. Baixe o instalador na página de **[Releases](../../releases)**.
2. Abra o arquivo. O Windows pode mostrar "O Windows protegeu o computador" (o app não tem assinatura paga): clique em **Mais informações → Executar assim mesmo**.
3. Na primeira abertura, ele pede o nome da conta e pergunta o que pode fazer sozinho. **Tudo começa desligado.**

Para atualizar, clique em **Atualizar**, no alto do Z Deck, quando sair uma versão. Quem está na 2.2 ou antes precisa baixar o instalador mais uma vez e instalar por cima. Os logins e as configurações continuam.

Os logins ficam salvos na sessão de cada site, dentro do app. **Nenhuma senha é guardada pelo app.**

## O que ele faz

### Início
Uma carta por conta, com o Pokémon em campo, o XP e o ouro por hora e a sessão. Ao lado, o que precisa de você (conta caída, voto liberado, bônus que acabou), os pontos da semana, o uso do computador e o dia até agora.

### Contas
- Até 4 contas em **colunas**, **grade** ou **foco**. Fechar uma conta para o farm dela e libera a memória, sem perder o login.
- **Modo leve**: fecha a página do jogo e mantém só a conexão, com um painel de sessão, custos, mochila e drops.
- Mostra se a **Melhor hunt**, a automação do próprio jogo, está ligada, pausada ou manual em cada conta. Quem liga é você, dentro do jogo.
- A janela de voto abre sozinha, se você quiser, mas o clique é sempre seu.

### Lives
- Usa a **lista oficial do PokeIdle**, lida do próprio jogo. Não há canal para cadastrar.
- De 1 a 4 lives ao mesmo tempo, em qualidade baixa e sem som. A Twitch só conta pontos em 2 por conta.
- Pega o baú da Twitch, lê os saldos e mostra o histórico.
- Renova os bônus do jogo (XP, Captura e Shiny Boost) com os pontos dos canais, com um mínimo que ele nunca gasta.

### Guias
Um atalho no menu abre, no navegador, os guias do [pokeidleguide.io](https://pokeidleguide.io/#guias), site da comunidade feito por outras pessoas.

### Ferramentas
- **Simulador de PvP**, feito aqui: chance de vitória no tabuleiro contra quem você já enfrentou, contra uma ficha colada ou contra um time montado à mão, sugestões para melhorar o time e a comparação com as suas ranqueadas. As partidas são gravadas enquanto o app está aberto, e nada é perguntado ao jogo. As regras vêm dos arquivos públicos dele.
- **Precificador**, feito aqui: mostra por quanto anunciar cada Pokémon, pelas vendas parecidas dos últimos 30 dias e pelos anúncios de agora. Lê o Mercado pela sua conta aberta, só quando você clica, e não anuncia nem compra nada.
- **Calculadora de poder**: PvE e PvP em qualquer nível, com e sem Z-Move e AoE.
- **Comparar**: dois Pokémon no mesmo nível.

### Relatório e Atividade
O resumo de cada dia, com setas para os anteriores, e o histórico de tudo o que aconteceu, guardado no PC por 60 dias.

### Avisos
Cada tipo de aviso pode ir para o computador, para o Discord, para os dois ou para nenhum. No Discord, você clica em **Conectar com o Discord** e autoriza: os avisos chegam na sua DM. Eles passam por um serviço do Z Deck (o código está na pasta `servico`), que não guarda nada. Se preferir, escolha um canal de um servidor seu ou cole um link de webhook: nesse caso, os avisos vão direto para o Discord.

Os avisos só saem com o Z Deck aberto, mesmo minimizado.

## Extensão opcional

Em **Configurações, Extensão /hunt**, ou na primeira abertura, um clique adiciona. O Z Deck baixa da loja oficial do Chrome, confere a assinatura e atualiza sozinho. Quem já usa no Brave, Chrome ou Edge não precisa fazer nada.
- **/hunt for PokeIdle**: mostra as melhores hunts dentro do jogo, só para consulta. Nada no Z Deck depende dela.

É um projeto de outra pessoa, sem ligação com o Z Deck, e não vem junto com o app.

## Rodar pelo código

Precisa do [Node.js](https://nodejs.org) (LTS).

```bash
npm install
npm start          # abre o app
npm run dist       # gera o instalador em dist/
```

### Pastas

| Pasta | O que tem |
| --- | --- |
| `src/principal` | O processo principal do Electron: janela, Discord, extensões e medidor |
| `src/pontes` | A ligação entre as páginas e o app (preloads) |
| `src/app` | A janela do Z Deck: `base`, `contas`, `lives`, `historico`, `dados` e `ajustes` |
| `src/ferramentas` | Simulador de PvP, Precificador, Calculadora de poder e Comparar |
| `src/relatorio` | A janelinha do relatório |
| `servico` | O serviço que entrega os avisos na DM do Discord |
| `scripts` | Atalhos para abrir pelo código e o gerador do catálogo |
| `testes`, `docs/testes` | Os testes (`npm test` e `npm run test:telas`) e os planos de cada função |

## Avisos

- A Twitch e a Kick podem não gostar de pontos farmados com várias contas no mesmo IP.
- O PokeIdle permite até 4 contas por pessoa. Os [Termos do jogo](https://pokeidle.io/terms) proíbem automação externa: consultar pode, jogar ou mandar comandos no lugar da pessoa não. Por isso o Z Deck não troca de hunt. O modo leve não é citado pelo nome nos Termos: use por sua conta e risco. As regras podem mudar: confira antes de ligar qualquer automação.
- O Z Deck não compra, não vende, não anuncia, não luta e não troca de hunt por você.

## Apoie

O Z Deck é gratuito e continua completo para todo mundo. Quem quiser ajudar pode mandar um Pix de qualquer valor a partir de R$ 1,00 em **[livepix.gg/zeeqtae](https://livepix.gg/zeeqtae)**. O apoio não libera nada a mais no app nem no jogo.

## Licença

[MIT](LICENSE). A fonte [Inter](https://rsms.me/inter/) vem em `src/fontes/`, sob a SIL Open Font License.
