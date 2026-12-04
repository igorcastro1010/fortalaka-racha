begin;

create function public.resumir_mes_fortalaka(p_inicio date,p_fim date)
returns jsonb language sql stable set search_path = '' as $$
with rodadas as (
  select r.id,r.estado from public.rachas r where r.data >= p_inicio and r.data < p_fim
), jogos as (
  select p.id,p.racha_id,p.placar_a,p.placar_b,p.time_a_id,p.time_b_id
  from rodadas r join public.partidas p on p.racha_id=r.id where p.status='finalizada'
), presencas as (
  select count(*) filter(where p.presente) presentes,count(*) filter(where not p.presente) ausentes
  from rodadas r join public.presencas_rodada p on p.racha_id=r.id
), pessoas as (
  select g.racha_id,g.id as partida_id,j.jogador_id,
    (j.time_id=g.time_a_id and g.placar_a>g.placar_b) or (j.time_id=g.time_b_id and g.placar_b>g.placar_a) as venceu
  from jogos g join public.partida_jogadores j on j.partida_id=g.id
  where j.participou and not public.faltou_rodada(g.racha_id,j.jogador_id)
), ranking as materialized (
  select p.* from public.ler_ranking_periodo(p_inicio,p_fim) p
), caixa as (
  select public.ler_caixa(p_inicio,p_fim) as dados
), despesas as (
  select e->>'categoria' as categoria,sum((e->>'valor_centavos')::bigint) as total
  from caixa c cross join lateral jsonb_array_elements(coalesce(c.dados->'lancamentos','[]'::jsonb)) e
  where e->>'tipo'='despesa' group by e->>'categoria'
)
select jsonb_build_object(
  'inicio',p_inicio,
  'esporte',jsonb_build_object(
    'rachas',(select count(*) from rodadas where estado='finalizado'),
    'participantes',(select count(distinct p.jogador_id) from pessoas p),
    'participacoes',(select count(distinct (p.racha_id,p.jogador_id)) from pessoas p),
    'partidas',(select count(*) from jogos),
    'gols',coalesce((select sum(g.placar_a+g.placar_b) from jogos g),0),
    'assistencias',coalesce((select sum(e.quantidade) from public.eventos_partida e
      join pessoas j on j.partida_id=e.partida_id and j.jogador_id=e.jogador_id where e.tipo='assistencia'),0),
    'vitorias',(select count(*) from pessoas j where j.venceu),
    'artilheiro',(select jsonb_build_object('nome',nome,'valor',gols) from ranking where gols>0 order by gols desc,nota_geral_100 desc nulls last,nome,jogador_id limit 1),
    'lider_assistencias',(select jsonb_build_object('nome',nome,'valor',assistencias) from ranking where assistencias>0 order by assistencias desc,nota_geral_100 desc nulls last,nome,jogador_id limit 1),
    'destaques',coalesce((select jsonb_agg(to_jsonb(x) order by x.valor desc,x.nome) from (
      select nome,nota_geral_100 as valor from ranking where nota_geral_100 is not null
      order by nota_geral_100 desc,nome,jogador_id limit 3) x),'[]'::jsonb)
  ),
  'administracao',jsonb_build_object(
    'presencas',p.presentes,'ausencias',p.ausentes,
    'penalidades_geradas',(select count(*) from public.penalidades_ausencia f where
      f.created_at >= (p_inicio::timestamp at time zone 'America/Fortaleza') and f.created_at < (p_fim::timestamp at time zone 'America/Fortaleza')),
    'penalidades_quitadas',(select count(distinct i.penalidade_id) from public.historico_quitacoes_penalidade h
      join public.quitacoes_penalidade_itens i on i.quitacao_id=h.quitacao_id where h.acao='recebido'
      and h.created_at >= (p_inicio::timestamp at time zone 'America/Fortaleza') and h.created_at < (p_fim::timestamp at time zone 'America/Fortaleza')
      and not exists (select 1 from public.historico_quitacoes_penalidade reversao where reversao.quitacao_id=h.quitacao_id
        and reversao.acao='revertido' and reversao.created_at < (p_fim::timestamp at time zone 'America/Fortaleza'))),
    'penalidades_isentas',(select count(distinct i.penalidade_id) from public.historico_isencoes_penalidade i where
      i.created_at >= (p_inicio::timestamp at time zone 'America/Fortaleza') and i.created_at < (p_fim::timestamp at time zone 'America/Fortaleza')),
    'equipamentos_adquiridos',coalesce((select sum(m.quantidade) from public.materiais_movimentos m
      where m.data>=p_inicio and m.data<p_fim and m.tipo='compra'),0),
    'equipamentos_movimentados',coalesce((select sum(m.quantidade) from public.materiais_movimentos m
      where m.data>=p_inicio and m.data<p_fim and m.tipo not in ('inventario','conservacao')),0)
  ),
  'financeiro',case when c.dados->>'configurado'='true' and (c.dados->>'inicio')::date < p_fim then
    (c.dados - 'lancamentos') || jsonb_build_object('outras_receitas',(c.dados->>'receitas')::bigint -
      (c.dados->>'participacoes')::bigint - (c.dados->>'penalidades')::bigint,
      'despesas_por_categoria',coalesce((select jsonb_object_agg(d.categoria,d.total) from despesas d),'{}'::jsonb))
    else null end
) from presencas p cross join caixa c;
$$;
revoke all on function public.resumir_mes_fortalaka(date,date) from public,anon,authenticated;

create function public.ler_relatorio_mensal(p_mes date)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.exigir_organizador_ativo();
  if p_mes is null or extract(day from p_mes) <> 1 or p_mes < date '2000-01-01' or
    p_mes > date_trunc('month',now() at time zone 'America/Fortaleza')::date then
    raise exception 'Selecione o primeiro dia de um mês válido.';
  end if;
  return jsonb_build_object('atual',public.resumir_mes_fortalaka(p_mes,(p_mes+interval '1 month')::date),
    'anterior',public.resumir_mes_fortalaka((p_mes-interval '1 month')::date,p_mes));
end;
$$;
revoke all on function public.ler_relatorio_mensal(date) from public,anon;
grant execute on function public.ler_relatorio_mensal(date) to authenticated;
commit;
