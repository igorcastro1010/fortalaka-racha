# Integração financeira de penalidades — validação pendente

O valor de participação e as penalidades aceitas são guardados em centavos. O recebimento integral registra uma quitação e os itens correspondentes; a reversão retorna esses itens a pendente e registra o responsável. A confirmação repetida não cria outra quitação. Uma segunda rodada não pode quitar multas já recebidas. O painel separa as penalidades recebidas do restante arrecadado; pagamentos legados permanecem na categoria participação e outros.

## Ordem para banco isolado

Instalar as dependências existentes do projeto primeiro, incluindo os scripts de lista e avaliações, V1.2 e detalhes das avaliações. Conforme `docs/pagamentos.md`, executar `supabase/correcao-inscricao-lista.sql` antes de `supabase/pagamentos.sql`. Conforme `docs/presenca-rodada.md`, executar `supabase/presenca-rodada.sql` após avaliações, V1.2 e detalhes das avaliações. Em seguida executar, nesta ordem:

1. `supabase/penalidades.sql`;
2. `supabase/penalidades-datas.sql`;
3. `supabase/penalidades-financeiro.sql`.

Para os rascunhos de administração e isenção, instalar também `supabase/notificacoes.sql` e, em seguida, `supabase/penalidades-administracao.sql` e `supabase/penalidades-isencao.sql`. Eles seguem pendentes de homologação integrada e testes com conexões independentes; não aplicar remotamente nesta etapa.

O teste `tests/penalidades-financeiro.test.mjs` instala os scripts necessários em PostgreSQL isolado via PGlite e valida a sequência de aceitação, saída, reentrada, recebimento, tentativa duplicada e reversão. O histórico anterior não é modificado ao instalar. Não reaplicar scripts antigos que redefinem funções após os scripts novos.

## Limites da etapa financeira anterior

O SQL financeiro permanece em desenvolvimento e não deve ser aplicado em produção. Não foi possível comprovar concorrência entre conexões independentes: o Docker Desktop não estava disponível e não foram encontrados binários PostgreSQL locais no Windows ou Ubuntu WSL. O teste PGlite não substitui esse ensaio. O fluxo visual com penalidades reais e as condições de corrida ainda precisam de validação integrada antes da publicação.

## Homologação parcial — 29/11/2026

PostgreSQL 17.11 em container isolado, sem rede e com dados sintéticos: instalação e reaplicação dos scripts de penalidades concluídas. O ensaio `tests/penalidades-concorrencia.py` usa processos psql independentes e cobre aceites e inscrições simultâneos, notificações, confirmação duplicada, reversão, mesma multa em rodadas diferentes e isenção concorrente com pagamento. Encontrou aceite duplicado; `supabase/penalidades-idempotencia.sql` corrige a repetição sob o lock do jogador e deve ser instalado depois de `penalidades-isencao.sql`. Os demais cenários de corrida e o aplicativo real conectado ao banco isolado ainda precisam de homologação. As marcações de desenvolvimento permanecem.

Ordem testada em banco sintético novo: `schema.sql`, `sorteio-times.sql`, `validacao-sorteio-avatars.sql`, `partidas-estatisticas.sql`, `avaliacoes.sql`, `finalizar-rodada.sql`, `entrada-avaliacoes.sql`, `fluxo-principal.sql`, `fluxo-sem-posicoes.sql`, `avaliacoes-elegibilidade.sql`, `correcao-inscricao-lista.sql`, `pagamentos.sql`, `presenca-rodada.sql`, `penalidades.sql`, `penalidades-datas.sql`, `penalidades-financeiro.sql`, `notificacoes.sql`, `penalidades-administracao.sql`, `penalidades-isencao.sql`, `penalidades-idempotencia.sql`. A ordem é de teste, não autorização para reaplicar scripts antigos em produção: eles podem redefinir funções. Antes da publicação, comparar o histórico real de migrações e validar o caminho incremental num clone isolado.

Após isenção em lista fechada, a cobrança anterior fica bloqueada e o novo aceite depende de reabrir a lista. Proposta para decisão de produto: permitir somente ao participante já confirmado revisar e aceitar a redução, sem reabrir inscrições nem alterar sua posição, validando a proposta atual no servidor. A regra não foi alterada nesta homologação.

Publicação futura: após concluir os testes pendentes e obter autorização, confirmar backup restaurável do banco e testar restauração em ambiente isolado, comparar migrações já aplicadas, executar somente o incremento validado em janela coordenada com a aplicação e conferir permissões, recebimentos e auditoria. Para rollback, interromper novas operações, restaurar o backup em ambiente isolado, reconciliar transações ocorridas depois do backup e preparar uma reversão específica; não apagar tabelas nem substituir dados financeiros sem reconciliação. Não existe rollback automático validado, nem pacote consolidado seguro para produção.
