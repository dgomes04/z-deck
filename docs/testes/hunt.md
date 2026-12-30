# Plano de testes: Melhor hunt do jogo

Desde a versão 2.4.0, o Z Deck não troca mais de hunt. Os [Termos do PokeIdle](https://pokeidle.io/terms), revisão de 28/12/2026, só aceitam a automação do próprio jogo, e ele passou a ter uma: Automações, Melhor hunt (VIP). O Z Deck só mostra como ela está em cada conta.

## Como deve ficar

- O selo na barra da conta diz: **Melhor hunt** e o que ela procura, **Melhor hunt pausada** e o motivo, ou **Hunt manual**.
- Clicar no selo abre a conta. Quem liga e desliga é a pessoa, dentro do jogo.
- Funciona com o jogo aberto (com ou sem a extensão /hunt) e no modo leve.
- Quem usava a troca vê, uma vez só, o que escolher em cada conta.

## Testes

**A** automático (`testes/melhor-hunt.test.js`, `testes/regras-do-jogo.test.js`). **T** telas (`npm run test:telas`). **R** nas contas reais.

| # | Caso | Esperado | Tipo |
|---|---|---|---|
| 1 | Ligada por XP, Coins ou abates | Mostra qual | A, R |
| 2 | Pausada: saiu da hunt, Safari, Torre, boss, arena, sem hunt segura | Mostra o motivo | A, R |
| 3 | O jogo cria um motivo novo | "Veja o motivo no jogo", sem quebrar | A |
| 4 | Desligada | Hunt manual | A, R |
| 5 | Carregando, deslogada ou aberta em outro lugar | Sem selo | A |
| 6 | Conta que nunca mexeu nas automações | Hunt manual | A |
| 7 | Jogo aberto sem a /hunt | Junta as partes do estado na ordem | A, R |
| 8 | Jogo aberto com a /hunt | O estado continua vindo dela | A, R |
| 9 | Mensagem quebrada ou de outro tipo | Ignorada | A |
| 10 | O módulo do jogo não carrega na primeira vez | Tenta na mensagem seguinte | A |
| 11 | Ler o estado | Nada é mandado ao jogo | A |
| 12 | Colunas, grade, foco e janela estreita | O selo não sai da barra | T |
| 13 | Clicar no selo | Abre a conta | T |
| 14 | Atualizar com a troca ligada em algumas contas | Aviso só com elas; some o que era guardado | A, T |
| 15 | Esc, reabrir o app, nome de conta comprido ou com símbolos | O aviso espera o Entendi, não volta e não quebra | T |
| 16 | Procurar no código qualquer troca de hunt | Só o botão "Voltar à hunt" do modo leve, num clique da pessoa | A |
| 17 | Ligar e desligar a Melhor hunt no jogo, com o jogo aberto e no modo leve | O selo acompanha em até 15 s | R |
| 18 | Iniciar com o Windows com o app aberto pelo código | Nada é gravado; o app instalado conserta uma entrada que abra outro programa | A (`testes/anterior.test.js`), R |
