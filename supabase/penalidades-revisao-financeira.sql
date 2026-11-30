-- Incremental: aplicar somente depois da migracao de penalidades de 20261130025311.
begin;
create or replace function public.consultar_revisao_financeira(p_racha uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare ids jsonb; detalhes jsonb; soma bigint;
begin
  if not exists(select 1 from public.profiles where id=auth.uid() and active) then raise exception 'Entre para consultar.'; end if;
  if not exists(select 1 from public.racha_participantes rp where rp.racha_id=p_racha and rp.jogador_id=auth.uid() and rp.status='confirmado' and rp.status_pagamento='pendente')
     or not exists(select 1 from public.aceites_penalidade a where a.racha_id=p_racha and a.jogador_id=auth.uid()) then
    raise exception 'Inscricao confirmada com pagamento pendente e aceite anterior necessaria.';
  end if;
  select coalesce(jsonb_agg(p.id order by p.id),'[]'::jsonb),
    coalesce(jsonb_agg(jsonb_build_object('id',p.id,'data',r.data) order by p.id),'[]'::jsonb),coalesce(sum(p.valor_centavos),0)
    into ids,detalhes,soma from public.penalidades_ausencia p join public.rachas r on r.id=p.racha_origem_id
    where p.jogador_id=auth.uid() and p.status in ('pendente','aceita');
  return jsonb_build_object('penalidades',ids,'detalhes',detalhes,'valor_racha_centavos',1500,'penalidade_centavos',soma,'total_centavos',1500+soma);
end; $$;
revoke all on function public.consultar_revisao_financeira(uuid) from public,anon;
grant execute on function public.consultar_revisao_financeira(uuid) to authenticated;

create or replace function public.aceitar_revisao_financeira(p_racha uuid,p_aceito boolean,p_total_centavos bigint,p_penalidades jsonb)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare proposta jsonb; aceite uuid;
begin
  if p_aceito is distinct from true then raise exception 'Aceite obrigatorio.'; end if;
  perform 1 from public.profiles where id=auth.uid() and active for update;
  if not found then raise exception 'Entre para consultar.'; end if;
  perform 1 from public.rachas where id=p_racha for update;
  if not found then raise exception 'Rodada nao encontrada.'; end if;
  perform 1 from public.racha_participantes where racha_id=p_racha and jogador_id=auth.uid() and status='confirmado' and status_pagamento='pendente' for update;
  if not found then raise exception 'Inscricao confirmada com pagamento pendente necessaria.'; end if;
  proposta := public.consultar_revisao_financeira(p_racha);
  if p_total_centavos is distinct from (proposta->>'total_centavos')::bigint or p_penalidades is distinct from proposta->'penalidades' then raise exception 'Valores ou penalidades alterados; confira novamente.'; end if;
  if not public.precisa_reaceitar_penalidades(p_racha) then return; end if;
  insert into public.aceites_penalidade(racha_id,jogador_id,valor_racha_centavos,valor_penalidades_centavos)
    values(p_racha,auth.uid(),1500,(proposta->>'penalidade_centavos')::integer) returning id into aceite;
  insert into public.aceites_penalidade_itens(aceite_id,penalidade_id,valor_centavos)
    select aceite,id,valor_centavos from public.penalidades_ausencia where jogador_id=auth.uid() and status in ('pendente','aceita');
end; $$;
revoke all on function public.aceitar_revisao_financeira(uuid,boolean,bigint,jsonb) from public,anon;
grant execute on function public.aceitar_revisao_financeira(uuid,boolean,bigint,jsonb) to authenticated;
commit;
