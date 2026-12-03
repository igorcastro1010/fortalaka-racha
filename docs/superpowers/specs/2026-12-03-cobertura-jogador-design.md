# Cobertura de jogador durante o racha

## Objetivo

Permitir que o organizador registre que um jogador de um time cobre um participante ausente de outro time pelo restante da rodada, mantendo sua presença no time original.

## Comportamento

- O organizador escolhe o jogador ausente e o jogador que vai cobrir. A cobertura fica visível como tal, sem alterar a composição original sorteada.
- Nas partidas seguintes, o substituto participa pelo seu time original quando este jogar e pelo time coberto quando este jogar.
- Quando os dois times se enfrentarem, ele participa somente pelo time original; o organizador escolhe outra pessoa disponível da rodada para cobrir o ausente apenas nessa partida.
- O confronto só pode ser finalizado após escolher essa pessoa. A escolha não altera a cobertura dos demais jogos, e será refeita em um novo confronto direto.
- Uma cobertura registrada durante uma partida aberta deve ser refletida na súmula dessa partida quando pertinente, sem apagar lançamentos anteriores. Se houver conflito com eventos existentes, impedir a mudança e apresentar orientação clara para resolver o conflito.
- O organizador pode encerrar ou corrigir a cobertura para partidas seguintes. Partidas já finalizadas e seus lançamentos não são alterados automaticamente.
- Gols e assistências são atribuídos ao jogador que atuou. Jogos e vitórias consideram o time pelo qual ele participou de cada partida, sem duplicar participações.
- Preservar a fila, o sorteio, a lista, a presença financeira e as avaliações existentes; não alterar resultados históricos silenciosamente.

## Implementação e proteção

Persistir o vínculo de cobertura por rodada e manter a identidade do jogador e o time efetivo em cada partida. Ajustar criação e leitura de partidas, validações e súmula para que a regra funcione também após recarregar. Apenas organizadores ativos podem alterar a cobertura; gravações concorrentes e alterações incompatíveis devem falhar sem perda de dados.

Criar migração incremental sem apagar dados. Validar em banco local isolado cenários com os dois times, partida aberta, conflitos de eventos, encerramento da cobertura, recarga, autorização, concorrência, estatísticas e preservação do histórico. Não aplicar SQL remoto ou publicar sem autorização específica.
