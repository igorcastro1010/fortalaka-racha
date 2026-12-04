begin;

create function public.ler_ranking_periodo(p_inicio date, p_fim date)
returns table(jogador_id uuid, nome text, avatar_url text, jogos bigint, gols bigint,
  assistencias bigint, vitorias bigint, nota_geral_100 integer, quantidade_avaliacoes bigint)
language plpgsql stable security definer set search_path = ''
as $$
begin
  if not exists (select 1 from public.profiles p where p.id = auth.uid() and p.active) then
    raise exception 'Entre para consultar o ranking.' using errcode = '42501';
  end if;
  if p_inicio is null or p_fim is null or p_fim <= p_inicio or p_fim - p_inicio > 366 then
    raise exception 'Período de ranking inválido.' using errcode = '22023';
  end if;

  return query
  with rodadas as (
    select r.id from public.rachas r where r.data >= p_inicio and r.data < p_fim
  ), participacoes as (
    select j.jogador_id, j.partida_id,
      (j.time_id = p.time_a_id and p.placar_a > p.placar_b)
      or (j.time_id = p.time_b_id and p.placar_b > p.placar_a) as venceu
    from rodadas r join public.partidas p on p.racha_id = r.id
    join public.partida_jogadores j on j.partida_id = p.id
    where p.status = 'finalizada' and j.participou and not public.faltou_rodada(r.id, j.jogador_id)
  ), jogos_periodo as (
    select j.jogador_id, count(*) as jogos, count(*) filter (where j.venceu) as vitorias
    from participacoes j group by j.jogador_id
  ), eventos as (
    select j.jogador_id, sum(e.quantidade) filter (where e.tipo = 'gol') as gols,
      sum(e.quantidade) filter (where e.tipo = 'assistencia') as assistencias
    from participacoes j join public.eventos_partida e
      on e.partida_id = j.partida_id and e.jogador_id = j.jogador_id
    group by j.jogador_id
  ), notas as (
    select a.avaliado_id, count(*) as avaliacoes,
      case when count(*) >= 2 then
        round(((avg(a.passe) + avg(a.chute) + avg(a.velocidade) + avg(a.defesa) + avg(a.fisico))/5)*20)::integer
      end as overall
    from rodadas r join public.avaliacoes a on a.racha_id = r.id group by a.avaliado_id
  )
  select p.id, p.name, p.avatar_url, coalesce(j.jogos, 0), coalesce(e.gols, 0)::bigint,
    coalesce(e.assistencias, 0)::bigint, coalesce(j.vitorias, 0), n.overall, coalesce(n.avaliacoes, 0)
  from public.profiles p left join jogos_periodo j on j.jogador_id = p.id
  left join eventos e on e.jogador_id = p.id left join notas n on n.avaliado_id = p.id
  where p.active and (j.jogador_id is not null or n.avaliado_id is not null);
end;
$$;

revoke all on function public.ler_ranking_periodo(date, date) from public, anon;
grant execute on function public.ler_ranking_periodo(date, date) to authenticated;
commit;
