-- Aplicar depois de penalidades.sql; mantem o contrato de identificadores do aceite.
begin;
create or replace function public.consultar_penalidades_inscricao(p_racha uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare ids jsonb; detalhes jsonb; soma bigint;
begin
  if not exists(select 1 from public.profiles where id=auth.uid() and active) then raise exception 'Entre para participar.'; end if;
  if not exists(select 1 from public.rachas where id=p_racha and estado='aberto') then raise exception 'A lista esta fechada.'; end if;
  select coalesce(jsonb_agg(p.id order by p.id),'[]'::jsonb),
    coalesce(jsonb_agg(jsonb_build_object('id',p.id,'data',r.data) order by p.id),'[]'::jsonb),
    coalesce(sum(p.valor_centavos),0)
    into ids,detalhes,soma from public.penalidades_ausencia p join public.rachas r on r.id=p.racha_origem_id
    where p.jogador_id=auth.uid() and p.status in ('pendente','aceita');
  return jsonb_build_object('penalidades',ids,'detalhes',detalhes,'valor_racha_centavos',1500,'penalidade_centavos',soma,'total_centavos',1500+soma);
end; $$;
revoke all on function public.consultar_penalidades_inscricao(uuid) from public,anon;
grant execute on function public.consultar_penalidades_inscricao(uuid) to authenticated;
commit;
