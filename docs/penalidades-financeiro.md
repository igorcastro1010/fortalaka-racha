# Integração financeira de penalidades — validação pendente

O valor de participação e as penalidades aceitas são guardados em centavos. O recebimento integral registra uma quitação e os itens correspondentes; a reversão retorna esses itens a pendente e registra o responsável. A confirmação repetida não cria outra quitação. Uma segunda rodada não pode quitar multas já recebidas. O painel separa as penalidades recebidas do restante arrecadado; pagamentos legados permanecem na categoria participação e outros.

## Ordem para banco isolado

Instalar as dependências existentes do projeto primeiro, incluindo os scripts de lista e avaliações, V1.2 e detalhes das avaliações. Conforme `docs/pagamentos.md`, executar `supabase/correcao-inscricao-lista.sql` antes de `supabase/pagamentos.sql`. Conforme `docs/presenca-rodada.md`, executar `supabase/presenca-rodada.sql` após avaliações, V1.2 e detalhes das avaliações. Em seguida executar, nesta ordem:

1. `supabase/penalidades.sql`;
2. `supabase/penalidades-datas.sql`;
3. `supabase/penalidades-financeiro.sql`.

Para os rascunhos de administração e isenção, instalar também `supabase/notificacoes.sql` e, em seguida, `supabase/penalidades-administracao.sql` e `supabase/penalidades-isencao.sql`. Eles seguem pendentes de homologação integrada e testes com conexões independentes; não aplicar remotamente nesta etapa.

O teste `tests/penalidades-financeiro.test.mjs` instala os scripts necessários em PostgreSQL isolado via PGlite e valida a sequência de aceitação, saída, reentrada, recebimento, tentativa duplicada e reversão. O histórico anterior não é modificado ao instalar. Não reaplicar scripts antigos que redefinem funções após os scripts novos.

## Limites

O SQL financeiro permanece em desenvolvimento e não deve ser aplicado em produção. Não foi possível comprovar concorrência entre conexões independentes: o Docker Desktop não estava disponível e não foram encontrados binários PostgreSQL locais no Windows ou Ubuntu WSL. O teste PGlite não substitui esse ensaio. O fluxo visual com penalidades reais e as condições de corrida ainda precisam de validação integrada antes da publicação.
