-- Executar apos penalidades-isencao.sql. Validacao integrada ainda pendente.
begin;
create or replace function public.aceitar_penalidades_e_inscrever(p_racha uuid,p_forma_pagamento text,p_aceito boolean,p_total_centavos bigint,p_penalidades jsonb)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare proposta jsonb; aceite uuid; anterior public.aceites_penalidade%rowtype; itens jsonb;
begin
  if p_aceito is distinct from true then raise exception 'Aceite obrigatorio.'; end if;
  if p_forma_pagamento is null or p_forma_pagamento not in ('pix','dinheiro') then raise exception 'Escolha Pix ou dinheiro.'; end if;
  perform 1 from public.profiles where id=auth.uid() and active for update;
  if not found then raise exception 'Entre para participar.'; end if;
  perform 1 from public.rachas where id=p_racha and estado='aberto' for update;
  if not found then raise exception 'A lista esta fechada.'; end if;
  proposta := public.consultar_penalidades_inscricao(p_racha);
  if p_total_centavos is distinct from (proposta->>'total_centavos')::bigint or p_penalidades is distinct from proposta->'penalidades' then
    raise exception 'Valores ou penalidades alterados; confira novamente.';
  end if;
  select * into anterior from public.aceites_penalidade
    where racha_id=p_racha and jogador_id=auth.uid() order by created_at desc,id desc limit 1;
  if found and exists(select 1 from public.racha_participantes where racha_id=p_racha and jogador_id=auth.uid() and status='confirmado' and forma_pagamento=p_forma_pagamento) then
    select coalesce(jsonb_agg(penalidade_id order by penalidade_id),'[]'::jsonb) into itens
      from public.aceites_penalidade_itens where aceite_id=anterior.id;
    if itens=proposta->'penalidades' and anterior.valor_racha_centavos=(proposta->>'valor_racha_centavos')::integer
      and anterior.valor_penalidades_centavos=(proposta->>'penalidade_centavos')::integer
      and not exists(select 1 from public.aceites_penalidade_itens i join public.penalidades_ausencia p on p.id=i.penalidade_id where i.aceite_id=anterior.id and i.valor_centavos<>p.valor_centavos) then
      return;
    end if;
  end if;
  insert into public.aceites_penalidade(racha_id,jogador_id,valor_racha_centavos,valor_penalidades_centavos)
    values(p_racha,auth.uid(),1500,(proposta->>'penalidade_centavos')::integer) returning id into aceite;
  insert into public.aceites_penalidade_itens(aceite_id,penalidade_id,valor_centavos)
    select aceite,id,valor_centavos from public.penalidades_ausencia where jogador_id=auth.uid() and status in ('pendente','aceita');
  perform public.inscricao_rodada(p_racha,null,true,p_forma_pagamento);
end; $$;
revoke all on function public.aceitar_penalidades_e_inscrever(uuid,text,boolean,bigint,jsonb) from public,anon;
grant execute on function public.aceitar_penalidades_e_inscrever(uuid,text,boolean,bigint,jsonb) to authenticated;
commit;
