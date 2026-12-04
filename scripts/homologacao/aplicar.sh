#!/usr/bin/env bash
set -euo pipefail

# O nome é fixo e o contêiner nasce no runner, sem conexão ao projeto remoto.
db=supabase_db_fortalaka_homologacao
docker inspect --format '{{.State.Running}}' "$db" | grep -qx true
base=(
  schema sorteio-times validacao-sorteio-avatars partidas-estatisticas avaliacoes
  finalizar-rodada entrada-avaliacoes fluxo-principal fluxo-sem-posicoes
  avaliacoes-elegibilidade empates-e-correcoes correcao-inscricao-lista pagamentos
  migrations/20261117231523_player_evolution_v12
  presenca-rodada penalidades penalidades-datas penalidades-financeiro
  notificacoes penalidades-administracao penalidades-isencao penalidades-idempotencia
  penalidades-revisao-financeira seguranca-funcoes-pos-auditoria
  migrations/20261120012502_detalhes_avaliacoes_organizador
  migrations/20261203040013_cobertura_jogador
)
evolucao=(
  migrations/20261204180000_ranking_temporada
  migrations/20261204181000_caixa
  migrations/20261204182000_materiais
  migrations/20261204183000_relatorio_mensal
)
for file in "${base[@]}" "${evolucao[@]}"; do
  printf 'Aplicando %s\n' "$file"
  docker exec -i "$db" psql -X -q -v ON_ERROR_STOP=1 -U postgres -d postgres < "supabase/$file.sql"
done
docker exec "$db" psql -X -v ON_ERROR_STOP=1 -U postgres -d postgres \
  -c "notify pgrst, 'reload schema'"
