# Plano de testes: modo leve, Ultra Economia e ajustes prontos

Situação em 25/12/2026: **corrigido**. A coluna "Antes" mostra o resultado na versão antiga.

- Testes **A**: `npm test` (42 testes, uns 30 s). Passaram 9 vezes seguidas, com tempos sorteados. Na versão antiga, 27 deles falham.
- Testes **C**: feitos na cópia do app, com páginas reais do jogo e contas deslogadas.
- Testes **R**: faltam. Precisam das contas reais.

## Como funciona

São três coisas separadas, e é aí que elas se desencontram:

| O quê | Onde fica guardado | Quem muda |
|---|---|---|
| Modo leve | Em cada conta, no Z Deck | Botão da lua, "Todas em modo leve", "Leve fora da tela", login e verificação |
| Ultra no Z Deck | Uma chave só para todas as contas | "Ultra Economia do jogo", ajustes prontos |
| Ultra no jogo | Dentro do jogo, em cada conta, e continua depois de fechar | O Z Deck ou você, dentro do jogo |

Os ajustes prontos só apertam as chaves que mudaram:

| Ajuste | Todas em leve | Leve fora da tela | Ultra |
|---|---|---|---|
| Leve | sim | sim | sim |
| Equilibrado | não | sim | não |
| Bonito | não | não | não |

## Falhas encontradas

| # | Falha | Efeito | Como foi confirmada |
|---|---|---|---|
| 1 | Ao desligar o Ultra, a conta em modo leve é pulada. O jogo ainda tem o Ultra guardado e abre nele. | O problema relatado | Simulação |
| 2 | Se a conta não responde na hora de desligar, o app avisa "Tento de novo em instantes", mas só tenta de novo para ligar. | Conta presa no Ultra | Simulação |
| 3 | Conta fechada na hora da troca não recebe o "desligar". | Reabre no Ultra | Simulação |
| 4 | Sair do Leve antes de ele terminar deixa as duas trocas correndo juntas. | Todas terminam em modo leve | Simulação |
| 5 | Bonito só tira do modo leve se **todas** tiverem sido postas em leve à mão. Contas que foram sozinhas ("fora da tela"), ou só uma ou duas, ficam. | Contas continuam leves | Simulação |
| 6 | Conta aberta só para login ou verificação volta ao leve 1 min depois, mesmo que você tenha escolhido Bonito nesse meio tempo. | Conta volta ao leve sozinha | Simulação |
| 7 | Se a página do jogo não abrir após 4 tentativas, o app considera a conta aberta e não confere. | Conta marcada como aberta, mas ainda na página leve | Leitura do código |
| 8 | O selo ULTRA mostra a chave do app, não o que está na tela da conta. | O problema fica escondido | Leitura do código |

**Por que só às vezes:** ao escolher Leve, as contas entram uma de cada vez. A primeira já está fechando quando o Ultra é ligado, então escapa. As outras recebem o Ultra antes de fechar e ficam com ele guardado.

## Como deve ficar

- **Bonito e Equilibrado** valem para todas as contas, mesmo se o ajuste já estiver marcado.
- Vale sempre a **última escolha**. A troca anterior para no meio.
- Conta que não pôde sair do Ultra na hora (leve, fechada, deslogada, carregando) fica **pendente**, e sai assim que der. A pendência sobrevive a fechar o app.
- O app tira o Ultra **uma vez por escolha sua**. Se depois você ligar o Ultra por dentro do jogo, ele respeita.
- O selo ULTRA mostra o estado real de cada conta.

## Testes

Tipo: **A** automático, com páginas simuladas. **C** cópia de teste do app. **R** no app real, com contas logadas.

### 1. Troca entre ajustes prontos

| Teste | Passos | Esperado | Tipo | Antes |
|---|---|---|---|---|
| 1.1 | Leve, esperar todas, Bonito | 4 contas com o jogo aberto, sem Ultra | A, R | **falha** |
| 1.2 | Leve, esperar todas, Equilibrado | Conta na tela aberta e sem Ultra; as outras saem do Ultra ao abrir | A, R | não testado |
| 1.3 | Equilibrado, esperar 5 min no modo Foco, Bonito | Todas abertas | A, R | **falha** |
| 1.4 | Leve e, 2 s depois, Bonito | Todas abertas, sem Ultra | A, R | **falha** |
| 1.5 | Bonito e, 2 s depois, Leve | Todas em leve | A | não testado |
| 1.6 | Leve, Bonito, Leve, Bonito em 5 s | Vale o último: todas abertas | A | não testado |
| 1.7 | Bonito com Bonito já marcado e uma conta presa no Ultra | A conta sai do Ultra | A, R | não testado |
| 1.8 | Bonito para Leve | Todas em leve | A, C | não testado |

### 2. Chaves separadas

| Teste | Passos | Esperado | Tipo | Antes |
|---|---|---|---|---|
| 2.1 | Ligar e desligar só o Ultra, com os jogos abertos | Todas voltam ao normal | A, R | ok |
| 2.2 | Só uma conta em leve pela lua, depois Bonito | Essa conta também abre | A, C | **falha** |
| 2.3 | Ultra ligado, uma conta em leve, desligar o Ultra, abrir a conta pela lua | Abre sem Ultra | A, R | **falha** |
| 2.4 | Ultra ligado, uma conta em leve, abrir a conta pela lua | Abre e entra no Ultra | A, R | não testado |
| 2.5 | "Todas em modo leve" ligado e desligado rápido | Todas abertas | A | **falha** |
| 2.6 | Desligar "Leve fora da tela" com contas já leves por ela | Elas abrem ao serem vistas, como hoje | A | não testado |
| 2.8 | Clicar na lua de uma conta durante a troca de todas | Vale o clique, só naquela conta | A | **falha** |
| 2.7 | Mudar uma chave à mão depois de um ajuste pronto | O ajuste pronto deixa de aparecer marcado | C | não testado |

### 3. Estado da conta na hora da troca

| Teste | Conta está… | Esperado depois de Bonito | Tipo | Antes |
|---|---|---|---|---|
| 3.1 | Fechada no Z Deck | Reabre sem Ultra | A, R | **falha** |
| 3.2 | Carregando a página | Sai do Ultra quando carregar | A, R | **falha** |
| 3.3 | Deslogada | Entra sem Ultra depois do login | A | não testado |
| 3.4 | Aberta em outro lugar | Sai do Ultra quando voltar | A | não testado |
| 3.5 | Aberta só para login | Não volta ao leve | A | **falha** |
| 3.6 | Com verificação humana na tela | Nada é clicado; troca depois que você resolver | A | não testado |
| 3.7 | Reconectando ou sem internet | Fica pendente e troca quando voltar | A | não testado |
| 3.8 | Com a página caída | A página nova abre sem Ultra | A, C | não testado |

### 4. Junto com as automações

| Teste | Passos | Esperado | Tipo |
|---|---|---|---|
| 4.1 | Bonito enquanto a troca de hunt usa uma conta leve | A automação termina, o jogo fica aberto e sem Ultra | A |
| 4.2 | Bonito enquanto a automação saiu do Ultra por um instante | Não volta ao Ultra no fim | A |
| 4.3 | Leve enquanto uma automação usa a conta | A automação termina antes de fechar a página | A |
| 4.4 | Bonito perto da recarga programada | Depois da recarga, sem Ultra | A |
| 4.5 | Trocar de ajuste com voto, resgate ou ovo em andamento | Nada é interrompido nem repetido | A |

### 5. App e janela

| Teste | Passos | Esperado | Tipo |
|---|---|---|---|
| 5.1 | Leve, Bonito e fechar o app antes de terminar | Ao abrir de novo, todas sem Ultra | A, R |
| 5.2 | Abrir o app já em Leve, depois Bonito | Todas abertas, sem Ultra | A, R |
| 5.3 | Atualizar da versão atual com contas presas no Ultra | Um clique em Bonito resolve | A |
| 5.4 | Bonito e minimizar logo depois | Termina a troca minimizado | C |
| 5.5 | Bonito nos modos de tela Foco e Grade | Igual nos dois, inclusive nas contas escondidas | C |

### 6. O que não pode mudar

| Teste | Esperado | Tipo |
|---|---|---|
| 6.1 | Ultra ligado por você dentro do jogo, com a chave do app desligada: continua ligado | A, R |
| 6.2 | "Voltar ao jogo" clicado por você com a chave do app ligada: volta ao Ultra, como hoje | A |
| 6.3 | Nenhuma conta desloga em 10 trocas seguidas | R |
| 6.4 | A caça e os contadores da sessão continuam depois da troca | R |
| 6.5 | Um só aviso por conta que não deu certo, sem repetir a cada minuto | A |
| 6.7 | Com tudo parado, o app não clica no jogo nem recria páginas | A |
| 6.6 | Memória volta a cair ao entrar no Leve | R |

## Ordem usada

1. Transformar os testes **A** em um arquivo que roda sozinho e conferir que os marcados como falha falham antes da correção.
2. Corrigir e rodar todos os **A**, repetindo os de clique rápido com tempos variados.
3. Rodar os **C** na cópia de teste.
4. Rodar os **R** com você, em uma conta primeiro e depois nas quatro.

Está pronto quando todos os **A** e **C** passarem e o teste 1.1 passar 5 vezes seguidas no app real.
